import {
  BadGatewayException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { Provider } from './dto/payment-source.dto';

const NAMES: Record<Provider, string> = {
  PAYSTACK: 'Paystack',
  FLUTTERWAVE: 'Flutterwave',
};

/**
 * Read-only calls to the providers. Only list endpoints are used here;
 * nothing in Recon may call a provider endpoint that moves money.
 */
@Injectable()
export class ProviderClientService {
  constructor(private readonly http: HttpService) {}

  /** Checks the key works and counts transactions from the last 30 days. */
  async testKey(provider: Provider, secretKey: string): Promise<number> {
    const from = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const day = (d: Date) => d.toISOString().slice(0, 10);
    const headers = { Authorization: `Bearer ${secretKey}` };

    try {
      if (provider === 'PAYSTACK') {
        const res = await firstValueFrom(
          this.http.get('https://api.paystack.co/transaction', {
            headers,
            params: { perPage: 1, from: from.toISOString() },
            timeout: 15000,
          }),
        );
        return Number(res.data?.meta?.total ?? 0);
      }
      const res = await firstValueFrom(
        this.http.get('https://api.flutterwave.com/v3/transactions', {
          headers,
          params: { from: day(from), to: day(new Date()) },
          timeout: 15000,
        }),
      );
      return Number(res.data?.meta?.page_info?.total ?? 0);
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        throw new BadRequestException(
          `${NAMES[provider]} rejected this key. Check you copied the secret key.`,
        );
      }
      // Never include the error body or request config: it can echo the key.
      throw new BadGatewayException(
        `Couldn't reach ${NAMES[provider]}. Try again in a moment.`,
      );
    }
  }
}
