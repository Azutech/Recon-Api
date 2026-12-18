import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { UserRoles } from '../utils/enum/util.enum';

/** Same rules as signup and accept-invite. */
const passwordRule = z
  .string()
  .trim()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Must contain at least one lowercase letter')
  .regex(/\d/, 'Must contain at least one number')
  .regex(/[@$!%*?&.#^()_\-+=]/, 'Must contain at least one special character');

const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().trim().min(1, 'Password is required'),
});

export class LoginDto extends createZodDto(LoginSchema) {}

const VerifyEmailSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code from the email'),
});

export class VerifyEmailDto extends createZodDto(VerifyEmailSchema) {}

const ResendCodeSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
});

export class ResendCodeDto extends createZodDto(ResendCodeSchema) {}

const ForgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
});

export class ForgotPasswordDto extends createZodDto(ForgotPasswordSchema) {}

const ResetPasswordSchema = z.object({
  token: z.string().trim().min(1, 'Reset link is incomplete'),
  password: passwordRule,
});

export class ResetPasswordDto extends createZodDto(ResetPasswordSchema) {}

const InviteUserSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  role: z
    .enum([UserRoles.RWX_USER, UserRoles.RWX_ADMIN])
    .default(UserRoles.RWX_USER),
});

export class InviteUserDto extends createZodDto(InviteUserSchema) {}

const AcceptInviteSchema = z
  .object({
    token: z.string().trim().min(1, 'Token is required'),
    firstName: z.string().trim().min(2, 'First name is required'),
    lastName: z.string().trim().min(2, 'Last name is required'),
    password: z
      .string()
      .trim()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Must contain at least one lowercase letter')
      .regex(/\d/, 'Must contain at least one number')
      .regex(
        /[@$!%*?&.#^()_\-+=]/,
        'Must contain at least one special character',
      ),
    confirmPassword: z.string().trim().min(1, 'Please confirm your password'),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export class AcceptInviteDto extends createZodDto(AcceptInviteSchema) {}
