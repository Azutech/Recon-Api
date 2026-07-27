import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { UserRoles } from '../utils/enum/util.enum';

const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().trim().min(1, 'Password is required'),
});

export class LoginDto extends createZodDto(LoginSchema) {}

const InviteUserSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  role: z
    .enum([UserRoles.RWX_USER, UserRoles.RWX_ADMIN])
    .default(UserRoles.RWX_USER),
});

export class InviteUserDto extends createZodDto(InviteUserSchema) {}
