import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import { AuditI } from '../interface/audit-trail.interface';
@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.AuditTrailUncheckedCreateInput) {
    return await this.prisma.auditTrail.create({ data });
  }
}
