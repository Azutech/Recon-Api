import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import { AuditI } from '../interface/audit-trail.interface';
import { PrismaTransaction } from '../../../../prisma/prisma-transaction';
@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.AuditTrailUncheckedCreateInput) {
    return await this.prisma.auditTrail.create({ data });
  }

  async createT(
    data: Prisma.AuditTrailUncheckedCreateInput,
    tx?: PrismaTransaction,
  ) {
    const db = tx ?? this.prisma;

    return db.auditTrail.create({
      data,
    });
  }
}
