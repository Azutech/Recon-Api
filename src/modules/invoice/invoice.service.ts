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

    if (user.role !== 'ADMIN') {
      throw new BadRequestException('Only admins can create invoices');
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
      userId,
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

  // ── FIND ALL ───────────────────────────────────────────────────────────
  async findAll(companyId: string, status?: string) {
    const allInvoices = await this.invoiceRepository.findAll(companyId, status);

    if (allInvoices.length === 0) {
      return [];
    }

    return allInvoices;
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

    return `${datePart}-${String(count + 1).padStart(3, '0')}`;
  }
}

