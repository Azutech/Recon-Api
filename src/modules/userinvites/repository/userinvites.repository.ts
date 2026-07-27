import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';

@Injectable()
export class UserinvitesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async addUserInvite(data: Prisma.UserInviteUncheckedCreateInput) {
    return this.prisma.userInvite.create({ data });
  }

  async findById(id: string) {
    return this.prisma.userInvite.findFirst({
      where: { id },
    });
  }

  async findEmailUser(email: string) {
    return this.prisma.userInvite.findFirst({
      where: { email },
    });
  }

  async findToken(tokenHash: string) {
    return this.prisma.userInvite.findFirst({
      where: { tokenHash },
    });
  }
}
