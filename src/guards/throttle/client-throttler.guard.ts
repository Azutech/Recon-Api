import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { timingSafeEqual } from 'crypto';

/**
 * Rate limits by the visitor's IP address.
 *
 * Direct requests: req.ip, the address nginx saw (main.ts trusts that one proxy hop).
 *
 * Requests through recon-web's /api/v1 proxy on Vercel all reach nginx from Vercel's
 * servers, so req.ip would put many visitors in one bucket. The proxy (recon-web
 * src/proxy.ts) sends the visitor's IP in x-recon-client-ip together with a shared
 * secret in x-recon-proxy-key. That IP is used only when the secret matches
 * TRUSTED_PROXY_KEY, so a direct caller can't pick its own IP to dodge the limit.
 */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    const forwarded = req.headers?.['x-recon-client-ip'];
    if (typeof forwarded === 'string' && forwarded && isTrustedProxy(req)) {
      return forwarded.split(',')[0].trim();
    }
    return req.ip;
  }
}

function isTrustedProxy(req: Record<string, any>): boolean {
  const expected = process.env.TRUSTED_PROXY_KEY;
  const given = req.headers?.['x-recon-proxy-key'];
  if (!expected || typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
