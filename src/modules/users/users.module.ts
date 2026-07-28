import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { CustomJwtModule } from 'src/guards/jwt/jwt.module';
import { UserRepository } from './repository/user.repository';
import { CompanyRepository } from '../companies/repository/company.repository';
import { MailService } from 'src/email/template/invite.template';
import { PrismaService } from 'prisma/prisma.service';
import { UserinvitesRepository } from '../userinvites/repository/userinvites.repository';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';

@Module({
  imports: [CustomJwtModule],
  controllers: [UsersController],
  providers: [
    UsersService,
    UserRepository,
    CompanyRepository,
    AuditRepository,
    UserinvitesRepository,
    MailService,
    PrismaService,
  ],
})
export class UsersModule {}
