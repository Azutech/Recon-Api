import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash, randomInt, timingSafeEqual } from 'crypto';
import { addMinutes, differenceInSeconds, isBefore } from 'date-fns';
import { Prisma } from '../../../generated/prisma/client';
import { MailService } from 'src/email/template/invite.template';
import { UserRepository } from './repository/user.repository';

const CODE_TTL_MINUTES = 15;
const MAX_ATTEMPTS = 5;
export const RESEND_COOLDOWN_SECONDS = 60;

/** The code is never stored; the hash is salted with the user id so equal codes hash differently. */
const hashCode = (userId: string, code: string) =>
  createHash('sha256').update(`${userId}:${code}`).digest('hex');

interface CodeRecipient {
  id: string;
  email: string;
  firstName: string;
}

/**
 * 6-digit email codes for new accounts. Used by signup (CompaniesService),
 * login and the verify/resend endpoints (UsersService).
 */
@Injectable()
export class EmailVerificationService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly mailService: MailService,
  ) {}

  /**
   * Replaces any earlier code with a new one and returns it, so the caller can
   * email it. Pass `tx` to create it inside the signup transaction.
   */
  async createToken(
    userId: string,
    email: string,
    tx?: Prisma.TransactionClient,
  ) {
    const code = this.generateCode();

    await this.userRepository.deleteTokens(userId, tx);
    await this.userRepository.addTokenT(
      {
        userId,
        email,
        token: hashCode(userId, code),
        expiresAt: addMinutes(new Date(), CODE_TTL_MINUTES),
      },
      tx,
    );

    return code;
  }

  /** Never throws: the user can always ask for another code. */
  sendCode(user: CodeRecipient, code: string) {
    return this.mailService.sendVerificationCode(
      user.email,
      user.firstName,
      code,
      CODE_TTL_MINUTES,
    );
  }

  /**
   * Seconds until another code may be sent; 0 when one can go now.
   * Stops someone with the password from flooding the inbox.
   */
  async cooldown(userId: string) {
    const latest = await this.userRepository.latestToken(userId);
    if (!latest) return 0;
    const age = differenceInSeconds(new Date(), latest.createdAt);
    return Math.max(0, RESEND_COOLDOWN_SECONDS - age);
  }

  /** Makes and emails a new code unless one went out within the cooldown. */
  async resend(user: CodeRecipient) {
    const wait = await this.cooldown(user.id);
    if (wait > 0) return { sent: false, retryAfter: wait };

    const code = await this.createToken(user.id, user.email);
    void this.sendCode(user, code);
    return { sent: true, retryAfter: RESEND_COOLDOWN_SECONDS };
  }

  /** Throws BadRequest unless `code` is the user's current, unexpired code. */
  async check(userId: string, code: string) {
    const latest = await this.userRepository.latestToken(userId);
    if (!latest?.token || !latest.expiresAt) {
      throw new BadRequestException('No code is active. Request a new one.');
    }
    if (isBefore(latest.expiresAt, new Date())) {
      throw new BadRequestException(
        'This code has expired. Request a new one.',
      );
    }

    // Spend the guess before comparing, so parallel requests can't skip the limit.
    if (!(await this.userRepository.useTokenAttempt(latest.id, MAX_ATTEMPTS))) {
      throw new BadRequestException('Too many wrong codes. Request a new one.');
    }

    const given = Buffer.from(hashCode(userId, code));
    const stored = Buffer.from(latest.token);
    if (given.length !== stored.length || !timingSafeEqual(given, stored)) {
      const left = MAX_ATTEMPTS - (latest.attempts + 1);
      throw new BadRequestException(
        left > 0
          ? `That code is incorrect. ${left} ${left === 1 ? 'try' : 'tries'} left.`
          : 'Too many wrong codes. Request a new one.',
      );
    }
  }

  private generateCode(): string {
    // 000000–999999; kept as a string so leading zeros survive.
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }
}
