import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InvoiceRepository } from './repository/invoice.repository';
import { UploadService } from '../../upload/upload.service';
import { CsvParserService } from '../../upload/csv-parser.service';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';
import { CreateInvoiceDto } from './dto/invoice.dto';
import { IClientMeta } from '../../common/decorators/client-meta.decorator';
import { isAfter, parseISO, format } from 'date-fns';
import { UserRepository } from '../users/repository/user.repository';

@Injectable()
export class InvoiceService {
  constructor(
    private readonly invoiceRepository: InvoiceRepository,
    private readonly uploadService: UploadService,
    private readonly csvParserService: CsvParserService,
    private readonly auditRepository: AuditRepository,
    private readonly userRepository: UserRepository,
  ) {}

  async createInvoice(
    dto: CreateInvoiceDto,
    companyId: string,
    userId: string,
    clientMeta: IClientMeta,
  ) {
    const user = await this.userRepository.findByIdCompanyId(userId, companyId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    const existing = await this.invoiceRepository.findByReference(
      dto.reference,
      companyId,
    );

    if (existing) {
      throw new ConflictException(
        `Invoice with reference ${dto.reference} already exists`,
      );
    }

    const reference = await this.generateInvoiceReference(companyId);

    const invoice = await this.invoiceRepository.create({
      companyId,
      vendorName: dto.vendorName,
      reference,
      amount: dto.amount,
      currency: dto.currency ?? 'NGN',
      dueDate: new Date(dto.dueDate),
      category: dto.category,
    });

    await this.auditRepository.create({
      companyId,
      userId: user.id,
      action: 'CREATE',
      entity: 'Invoice',
      entityId: invoice.id,
      before: null,
      after: {
        reference: invoice.reference,
        amount: invoice.amount,
        category: invoice.category,
      },
      ipAddress: clientMeta.ipAddress,
      userAgent: clientMeta.userAgent,
    });

    return invoice;
  }

  // ── UPLOAD CSV ─────────────────────────────────────────────────────────
  async uploadCsv(
    file: Express.Multer.File,
    // companyId: string,
    userId: string,
    clientMeta: IClientMeta,
  ) {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    const rows = await this.csvParserService.parseInvoiceCsv(file);

    if (rows.length === 0) {
      throw new BadRequestException('CSV file is empty');
    }

    if (rows.length > 1000) {
      throw new BadRequestException('CSV cannot exceed 1000 rows per upload');
    }

    // upload raw file to Backblaze for audit trail
    const { url, key } = await this.uploadService.uploadFile(file, {
      folder: 'invoices',
    });

    // deduplicate against existing references
    const incoming = rows.map((r) => r.reference);
    const duplicates: string[] = [];
    const valid: typeof rows = [];

    await Promise.all(
      rows.map(async (row) => {
        const exists = await this.invoiceRepository.findByReference(
          row.reference,
          user.companyId,
        );
        if (exists) {
          duplicates.push(row.reference);
        } else {
          valid.push(row);
        }
      }),
    );

    const created = await this.invoiceRepository.createMany(
      valid.map((row) => ({
        companyId: user.companyId,
        vendorName: row.vendorName,
        reference: row.reference,
        category: row.category,
        amount: parseFloat(row.amount),
        currency: row.currency ?? 'NGN',
        dueDate: new Date(row.dueDate),
      })),
    );

    await this.auditRepository.create({
      companyId: user.companyId,
      userId,
      action: 'CSV_UPLOAD',
      entity: 'Invoice',
      entityId: key,
      before: null,
      after: {
        fileUrl: url,
        totalRows: rows.length,
        created: created.length,
        duplicatesSkipped: duplicates.length,
        duplicateReferences: duplicates,
      },
      ipAddress: clientMeta.ipAddress,
      userAgent: clientMeta.userAgent,
    });

    return {
      total: rows.length,
      created: created.length,
      skipped: duplicates.length,
      duplicateReferences: duplicates,
      fileUrl: url,
    };
  }

  // ── FIND ALL ───────────────────────────────────────────────────────────
  async findAll(
    companyId: string,
    page = 1,
    limit = 10,
    status?: string,
    search?: string,
  ) {
    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));

    const { invoices, total } = await this.invoiceRepository.findAll(
      companyId,
      currentPage,
      pageSize,
      status,
      search,
    );

    const totalPages = Math.ceil(total / pageSize);

    return {
      data: invoices,
      pagination: {
        page: currentPage,
        limit: pageSize,
        total,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPreviousPage: currentPage > 1,
      },
    };
  }

  // ── FIND ONE ───────────────────────────────────────────────────────────
  async findOne(id: string, companyId: string) {
    const invoice = await this.invoiceRepository.findOne(id, companyId);
    if (!invoice) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  // ── DELETE ─────────────────────────────────────────────────────────────
  async delete(
    id: string,
    companyId: string,
    userId: string,
    clientMeta: IClientMeta,
  ) {
    const invoice = await this.findOne(id, companyId);

    await this.invoiceRepository.delete(id, companyId);

    await this.auditRepository.create({
      companyId,
      userId,
      action: 'DELETE',
      entity: 'Invoice',
      entityId: id,
      before: {
        reference: invoice.reference,
        amount: invoice.amount,
        category: invoice.category,
      },
      after: null,
      ipAddress: clientMeta.ipAddress,
      userAgent: clientMeta.userAgent,
    });

    return { message: 'Invoice deleted successfully' };
  }

  // ── REFERENCE GENERATION ───────────────────────────────────────────────
  private async generateInvoiceReference(companyId: string) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const count = await this.invoiceRepository.countByDateRange(
      companyId,
      startOfDay,
      endOfDay,
    );

    const datePart = format(new Date(), 'yyyy-MM-dd');

    return `INV-${datePart}-${String(count + 1).padStart(3, '0')}`;
  }
}
