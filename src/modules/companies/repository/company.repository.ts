import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';

@Injectable()
export class UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.UserCreateInput) {
    return await this.prisma.user.create({ data });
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
