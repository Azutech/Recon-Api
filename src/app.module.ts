import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { UsersModule } from './modules/users/users.module';
import { CompaniesModule } from './modules/companies/companies.module';
import { EmailModule } from './email/email.module';
import { UserinvitesModule } from './modules/userinvites/userinvites.module';
import { AuditTrailModule } from './modules/audit-trail/audit-trail.module';
import { UploadModule } from './upload/upload.module';
import { InvoiceModule } from './modules/invoice/invoice.module';
import { VerificationsModule } from './modules/verifications/verifications.module';
import { PaymentSourcesModule } from './modules/payment-sources/payment-sources.module';
import { TransactionsModule } from './modules/transactions/transactions.module';
import { ReconciliationModule } from './modules/reconciliation/reconciliation.module';
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true, // <-- this makes ConfigService available everywhere
      envFilePath: '.env', // optional, defaults to process.env
    }),
    PrismaModule,
    UsersModule,
    CompaniesModule,
    EmailModule,
    UserinvitesModule,
    AuditTrailModule,
    UploadModule,
    InvoiceModule,
    VerificationsModule,
    PaymentSourcesModule,
    TransactionsModule,
    ReconciliationModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
