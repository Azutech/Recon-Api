import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { IClientMeta } from 'src/common/decorators/client-meta.decorator';
import { IJwtPayload } from 'src/guards/guard.interface';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';
import {
  ConnectPaymentSourceDto,
  KEY_PREFIXES,
  Provider,
} from './dto/payment-source.dto';
import { KeyCipherService } from './key-cipher.service';
import { ProviderClientService } from './provider-client.service';

const mask = (provider: Provider, key: string) => {
  const prefix = KEY_PREFIXES[provider].find((p) => key.startsWith(p)) ?? '';
  return `${prefix}${'•'.repeat(12)}${key.slice(-4)}`;
};

// Shape returned to clients. The encrypted key never leaves this service.
const toView = (
  s: { provider: string; maskedKey: string; createdAt: Date },
  transactionsFound?: number,
) => ({
  provider: s.provider,
  maskedKey: s.maskedKey,
  connectedAt: s.createdAt.toISOString(),
  ...(transactionsFound !== undefined && { transactionsFound }),
});

@Injectable()
export class PaymentSourcesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: KeyCipherService,
    private readonly providers: ProviderClientService,
    private readonly audit: AuditRepository,
  ) {}

  private requireAdmin(user: IJwtPayload) {
    if (!user.isAdmin) {
      throw new ForbiddenException(
        'Only workspace admins can manage payment sources',
      );
    }
  }

  async list(companyId: string) {
    const sources = await this.prisma.paymentSource.findMany({
      where: { companyId },
      select: { provider: true, maskedKey: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    return sources.map((s) => toView(s));
  }

  async connect(
    dto: ConnectPaymentSourceDto,
    user: IJwtPayload,
    meta: IClientMeta,
  ) {
    this.requireAdmin(user);
    // Test before storing, so a bad key is never saved.
    const transactionsFound = await this.providers.testKey(
      dto.provider,
      dto.secretKey,
    );
    const data = {
      encryptedKey: this.cipher.encrypt(dto.secretKey),
      maskedKey: mask(dto.provider, dto.secretKey),
      connectedBy: user.sub,
    };

    const source = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.paymentSource.upsert({
        where: {
          companyId_provider: {
            companyId: user.companyId,
            provider: dto.provider,
          },
        },
        create: { companyId: user.companyId, provider: dto.provider, ...data },
        update: data,
      });
      await tx.auditTrail.create({
        data: {
          companyId: user.companyId,
          userId: user.sub,
          action: 'PAYMENT_SOURCE_CONNECTED',
          entity: 'PaymentSource',
          entityId: saved.id,
          after: { provider: saved.provider, maskedKey: saved.maskedKey },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
      return saved;
    });

    return toView(source, transactionsFound);
  }

  async remove(provider: Provider, user: IJwtPayload, meta: IClientMeta) {
    this.requireAdmin(user);
    const existing = await this.prisma.paymentSource.findUnique({
      where: { companyId_provider: { companyId: user.companyId, provider } },
    });
    if (!existing)
      throw new NotFoundException('That payment source is not connected');

    await this.prisma.$transaction([
      this.prisma.paymentSource.delete({ where: { id: existing.id } }),
      this.prisma.auditTrail.create({
        data: {
          companyId: user.companyId,
          userId: user.sub,
          action: 'PAYMENT_SOURCE_REMOVED',
          entity: 'PaymentSource',
          entityId: existing.id,
          before: {
            provider: existing.provider,
            maskedKey: existing.maskedKey,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      }),
    ]);
    return { provider, removed: true };
  }
}
