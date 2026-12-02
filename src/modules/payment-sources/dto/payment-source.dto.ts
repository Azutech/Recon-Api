import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/** Secret-key prefixes per provider (live and test). Anything else is likely a public key. */
export const KEY_PREFIXES = {
  PAYSTACK: ['sk_live_', 'sk_test_'],
  FLUTTERWAVE: ['FLWSECK-', 'FLWSECK_TEST-'],
} as const;

export const ProviderSchema = z.enum(['PAYSTACK', 'FLUTTERWAVE']);
export type Provider = z.infer<typeof ProviderSchema>;

const ConnectPaymentSourceSchema = z
  .object({
    provider: ProviderSchema,
    secretKey: z.string().trim().min(12, 'Secret key is too short').max(200),
  })
  .refine(
    (d) => KEY_PREFIXES[d.provider].some((p) => d.secretKey.startsWith(p)),
    {
      message: 'That is not a secret key for this provider',
      path: ['secretKey'],
    },
  );

export class ConnectPaymentSourceDto extends createZodDto(
  ConnectPaymentSourceSchema,
) {}
