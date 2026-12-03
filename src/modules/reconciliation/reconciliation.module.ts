import { Module } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { CustomJwtModule } from 'src/guards/jwt/jwt.module';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';
import { ReconciliationController } from './reconciliation.controller';
import { ReconciliationService } from './reconciliation.service';
import { ReconciliationRepository } from './repository/reconciliation.repository';

@Module({
  imports: [CustomJwtModule],
  controllers: [ReconciliationController],
  providers: [
    ReconciliationRepository,
    AuditRepository,
    ReconciliationService,
    PrismaService,
  ],
})
export class ReconciliationModule {}
