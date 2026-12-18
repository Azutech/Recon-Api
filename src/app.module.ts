import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientThrottlerGuard } from './guards/throttle/client-throttler.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { UsersModule } from './modules/users/users.module';
import { CompaniesModule } from './modules/companies/companies.module';
import { EmailModule } from './email/email.module';
import { UserinvitesModule } from './modules/userinvites/userinvites.module';
import { AuditTrailModule } from './modules/audit-trail/audit-trail.module';
import { UploadModule } from './upload/upload.module';
import { InvoiceModule } from './modules/invoice/invoice.module';
import { VerificationsModule } from './modules/verifications/verifications.module';
import { TransactionsModule } from './modules/transactions/transactions.module';
import { ReconciliationModule } from './modules/reconciliation/reconciliation.module';
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true, // <-- this makes ConfigService available everywhere
      envFilePath: '.env', // optional, defaults to process.env
    }),
    // Every route: 120 requests a minute per visitor. Sensitive public routes set
    // tighter limits with @Throttle (see guards/throttle/limits.ts).
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
      errorMessage: 'Too many requests. Wait a minute and try again.',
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
    TransactionsModule,
    ReconciliationModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: ClientThrottlerGuard },
  ],
})
export class AppModule {}
