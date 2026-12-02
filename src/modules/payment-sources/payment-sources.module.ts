import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { PrismaService } from 'prisma/prisma.service';
import { CustomJwtModule } from 'src/guards/jwt/jwt.module';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';
import { KeyCipherService } from './key-cipher.service';
import { PaymentSourcesController } from './payment-sources.controller';
import { PaymentSourcesService } from './payment-sources.service';
import { ProviderClientService } from './provider-client.service';

@Module({
  imports: [HttpModule, CustomJwtModule],
  controllers: [PaymentSourcesController],
  providers: [
    PaymentSourcesService,
    KeyCipherService,
    ProviderClientService,
    AuditRepository,
    PrismaService,
  ],
})
export class PaymentSourcesModule {}
