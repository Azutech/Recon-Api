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

  /** Invites not yet accepted or expired, newest first, with who sent them. */
  async findPending(companyId: string) {
    return this.prisma.userInvite.findMany({
      where: {
        companyId,
        acceptedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
      include: { inviter: { select: { firstName: true, lastName: true } } },
    });
  }

  /** Drops unaccepted invites for an email, so a re-invite leaves one live link. */
  async deletePending(companyId: string, email: string) {
    return this.prisma.userInvite.deleteMany({
      where: { companyId, email, acceptedAt: null },
    });
  }

  async findToken(tokenHash: string) {
    return this.prisma.userInvite.findFirst({
      where: { tokenHash },
    });
  }
}
