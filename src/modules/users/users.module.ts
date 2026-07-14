import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { CustomJwtModule } from 'src/guards/jwt/jwt.module';
import { UserRepository } from './repository/user.repository';
import { CompanyRepository } from '../companies/repository/company.repository';
import { MailService } from 'src/email/template/invite.template';
import { PrismaService } from 'prisma/prisma.service';

@Module({
  imports: [CustomJwtModule],
  controllers: [UsersController],
  providers: [
    UsersService,
    UserRepository,
    CompanyRepository,
    MailService,
    PrismaService,
  ],
})
export class UsersModule {}
