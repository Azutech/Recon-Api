import { Module } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { CustomJwtModule } from 'src/guards/jwt/jwt.module';
import { CsvParserService } from 'src/upload/csv-parser.service';
import { UploadService } from 'src/upload/upload.service';
import { TransactionsController } from './transactions.controller';
import { TransactionsService } from './transactions.service';
import { TransactionRepository } from './repository/transaction.repository';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';

@Module({
  imports: [CustomJwtModule],
  controllers: [TransactionsController],
  providers: [
    TransactionRepository,
    AuditRepository,
    TransactionsService,
    PrismaService,
    CsvParserService,
    UploadService,
  ],
})
export class TransactionsModule {}
