// src/common/decorators/client-meta.decorator.ts
import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';

export interface IClientMeta {
  ipAddress: string;
  userAgent: string;
}

export const ClientMeta = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): IClientMeta => {
    const req = ctx.switchToHttp().getRequest<Request>();

    const ipAddress =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      (req.headers['x-real-ip'] as string) ||
      req.socket.remoteAddress ||
      req.ip ||
      'unknown';

    const userAgent = req.headers['user-agent'] || 'unknown';

    return { ipAddress, userAgent };
  },
);
