import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import { User } from '../../../../generated/prisma/client';

@Injectable()
export class UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async addUser(data: Prisma.UserUncheckedCreateInput) {
    return this.prisma.user.create({ data });
  }

  async emailExists(email: string): Promise<User> | null {
    const user = await this.prisma.user.findFirst({
      where: { email },
    });
    return user;
  }

  async findById(id: string): Promise<User> | null {
    const user = await this.prisma.user.findFirst({
      where: { id },
    });
    return user;
  }
  async findByIdCompanyId(id: string, companyId: string): Promise<User> | null {
    const user = await this.prisma.user.findFirst({
      where: { id, companyId },
    });
    return user;
  }
  async findCompanyId(companyId: string): Promise<User> | null {
    const user = await this.prisma.user.findFirst({
      where: { companyId },
    });
    return user;
  }

  async updateUser(id: string, data: Partial<User>): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data,
    });
  }
}
