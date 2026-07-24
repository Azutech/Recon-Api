import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import { AuditI } from '../interface/audit-trail.interface';

@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.AuditTrailCreateInput) {
    return await this.prisma.auditTrail.create({ data });
  }
  async findName(companyName: string) {
    return await this.prisma.company.findFirst({
      where: { companyName },
    });
  }

  async findById(id: string) {
    return await this.prisma.company.findUnique({
      where: { id },
    });
  }
}