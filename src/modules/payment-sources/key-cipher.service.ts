import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

/**
 * AES-256-GCM for provider secret keys. PAYMENT_KEYS_SECRET must be 32 random
 * bytes, base64-encoded (generate with: openssl rand -base64 32). Changing it
 * makes every stored key unreadable, so companies would have to reconnect.
 */
@Injectable()
export class KeyCipherService {
  constructor(private readonly config: ConfigService) {}

  private key(): Buffer {
    const raw = this.config.get<string>('PAYMENT_KEYS_SECRET');
    const key = raw ? Buffer.from(raw, 'base64') : null;
    if (!key || key.length !== 32) {
      throw new InternalServerErrorException(
        'Payment sources are not configured on this server',
      );
    }
    return key;
  }

  /** Returns "iv.tag.ciphertext", each base64. */
  encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key(), iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return [iv, cipher.getAuthTag(), data]
      .map((b) => b.toString('base64'))
      .join('.');
  }

  decrypt(stored: string): string {
    const [iv, tag, data] = stored
      .split('.')
      .map((p) => Buffer.from(p, 'base64'));
    const decipher = createDecipheriv('aes-256-gcm', this.key(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString(
      'utf8',
    );
  }
}
