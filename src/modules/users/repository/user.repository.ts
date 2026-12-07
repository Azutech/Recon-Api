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
  async findCompanyId(companyId: string): Promise<User[]> {
    const users = await this.prisma.user.findMany({
      where: { companyId },
    });
    return users;
  }

  async updateUser(id: string, data: Partial<User>): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data,
    });
  }

  // ── Email verification codes (Tokens) ──────────────────────────────────

  async addTokenT(
    data: Prisma.TokensUncheckedCreateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? this.prisma;

    return client.tokens.create({ data });
  }

  /** The code sent most recently; older ones are deleted when a new one is made. */
  async latestToken(userId: string) {
    return this.prisma.tokens.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Uses up one guess. Atomic, so parallel guesses can't exceed the limit.
   * Returns false when the code has no guesses left.
   */
  async useTokenAttempt(id: string, maxAttempts: number): Promise<boolean> {
    const { count } = await this.prisma.tokens.updateMany({
      where: { id, attempts: { lt: maxAttempts } },
      data: { attempts: { increment: 1 } },
    });
    return count === 1;
  }

  async deleteTokens(userId: string, tx?: Prisma.TransactionClient) {
    const client = tx ?? this.prisma;

    return client.tokens.deleteMany({ where: { userId } });
  }
}
