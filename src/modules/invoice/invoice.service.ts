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
import { isAfter, parseISO } from 'date-fns';

@Injectable()
export class InvoiceService {
  create(createInvoiceDto: CreateInvoiceDto) {
    return 'This action adds a new invoice';
  }

  findAll() {
    return `This action returns all invoice`;
  }

  findOne(id: number) {
    return `This action returns a #${id} invoice`;
  }

  remove(id: number) {
    return `This action removes a #${id} invoice`;
  }
}
