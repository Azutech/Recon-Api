import { Module } from '@nestjs/common';
import { InvoiceService } from './invoice.service';
import { InvoiceController } from './invoice.controller';
import { InvoiceRepository } from './repository/invoice.repository';
import { UploadService } from 'src/upload/upload.service';
import { CsvParserService } from 'src/upload/csv-parser.service';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';
import { PrismaService } from 'prisma/prisma.service';

@Module({
  controllers: [InvoiceController],
  providers: [
    InvoiceService,
    InvoiceRepository,
    UploadService,
    CsvParserService,
    AuditRepository,
    PrismaService,
  ],
})
export class InvoiceModule {}
