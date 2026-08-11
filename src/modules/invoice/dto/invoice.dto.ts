// export class CreateInvoiceDto {}

// src/modules/invoices/dto/create-invoice.dto.ts
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const CreateInvoiceSchema = z.object({
  vendorName: z.string().trim().min(2, 'Vendor name is required'),
  reference: z.string().trim().min(1, 'Reference is required'),
   category: z
      .enum(['Light', 'Medium sized', 'Heavy appliances'])
      .optional(),
  amount: z
    .string()
    .or(z.number())
    .transform((val) => Number(val))
    .refine((val) => val > 0, 'Amount must be greater than 0'),
  currency: z.string().default('NGN'),
  dueDate: z
    .string()
    .refine((val) => !isNaN(Date.parse(val)), 'Invalid due date'),
});

export class CreateInvoiceDto extends createZodDto(CreateInvoiceSchema) {}
