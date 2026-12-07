import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const CreateCompanySchema = z
  .object({
    firstName: z.string().trim().min(2, 'First name is required'),
    lastName: z.string().trim().min(2, 'Last name is required'),

    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Invalid email address')
      .refine(
        (email) => {
          const domain = email.split('@')[1]?.toLowerCase();
          return !blockedDomains.includes(domain);
        },
        { message: 'Temporary email addresses are not allowed' },
      ),

    password: z
      .string()
      .trim()
      .min(8, 'Password must be at least 8 characters long')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/\d/, 'Password must contain at least one number')
      .regex(
        /[@$!%*?&.#^()_\-+=]/,
        'Password must contain at least one special character',
      ),
    confirmPassword: z
      .string()
      .trim()
      .min(8, 'Password must be at least 8 characters long')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/\d/, 'Password must contain at least one number')
      .regex(
        /[@$!%*?&.#^()_\-+=]/,
        'Password must contain at least one special character',
      ),
    // Only the number for the chosen document (docType) is required; see the refine below.
    cacNumber: z.string().trim().min(2, 'RC number is too short').optional(),
    companyName: z.string().trim().min(2, 'Company name is required'),
    companySize: z.enum(['1-10', '11-50', '51-200', '201-500']),
    industry: z.enum(['Logistics', 'E-Commerce', 'Services', 'Manufacturing']),
    tinNumber: z.string().trim().min(2, 'TIN is too short').optional(),
    docType: z.enum(['CAC_NUMBER', 'TIN_NUMBER']),
    docUrl: z.string().trim().min(2, 'Document type is required'),
  })
  .superRefine((d, ctx) => {
    if (d.docType === 'CAC_NUMBER' && !d.cacNumber) {
      ctx.addIssue({
        code: 'custom',
        path: ['cacNumber'],
        message: 'RC number is required',
      });
    }
    if (d.docType === 'TIN_NUMBER' && !d.tinNumber) {
      ctx.addIssue({
        code: 'custom',
        path: ['tinNumber'],
        message: 'TIN is required',
      });
    }
  });

export class CreateCompanyDto extends createZodDto(CreateCompanySchema) {
  avatar: string;
}

const blockedDomains = [
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'yahoo.com',
  'ymail.com',
  'rocketmail.com',
  'aol.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'proton.me',
  'protonmail.com',
  'pm.me',
  'zoho.com',
  'gmx.com',
  'gmx.net',
  'mail.com',
  'yandex.com',
  'yandex.ru',
  'qq.com',
  '163.com',
  '126.com',
  'rediffmail.com',
  'fastmail.com',
  'hushmail.com',
  'tutanota.com',
  'tuta.io',

  // Temporary email providers
  'tempmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'mailinator.com',
  'temp-mail.org',
  'throwawaymail.com',
  'fakeinbox.com',
  'sharklasers.com',
  'trashmail.com',
  'getnada.com',
  'dispostable.com',
  'maildrop.cc',
  'yopmail.com',
  'burnermail.io',
];

const createInviteSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Invalid email address')
    .refine(
      (email) => {
        const domain = email.split('@')[1]?.toLowerCase();
        return !blockedDomains.includes(domain);
      },
      { message: 'Temporary email addresses are not allowed' },
    ),
});

export class CreateInviteDto extends createZodDto(createInviteSchema) {
  companyId: string;
  inviterBy: string;
  role: string;
  tokenHash: string;
  expiresAt: Date;
}
