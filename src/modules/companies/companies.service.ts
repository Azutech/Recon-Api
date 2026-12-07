import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { hash } from 'bcrypt';
import { CreateCompanyDto, CreateInviteDto } from './dto/company.dto';
import { PrismaService } from 'prisma/prisma.service';
import { UserRepository } from '../users/repository/user.repository';
import { CompanyRepository } from './repository/company.repository';
import { Status, UserRoles } from '../users/utils/enum/util.enum';
import { IClientMeta } from '../../common/decorators/client-meta.decorator';
import { CompanyStatus } from './utils/enum/util.enum';
import { EmailVerificationService } from '../users/email-verification.service';

@Injectable()
export class CompaniesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly companyRepository: CompanyRepository,
    private readonly userRepository: UserRepository,
    private readonly emailVerification: EmailVerificationService,
  ) {}
  async addCompany(
    createCompanyDto: CreateCompanyDto,
    clientMeta: IClientMeta,
  ) {
    const { avatar, companyName, email, password, confirmPassword } =
      createCompanyDto;

    const [existingCompany, existingUser] = await Promise.all([
      this.companyRepository.findName(companyName),
      this.userRepository.emailExists(email),
    ]);
    if (existingCompany) {
      throw new ConflictException('Company name already exists');
    }

    if (existingUser) {
      throw new ConflictException('Email already exists');
    }

    if (password !== confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    const hashed = await hash(password, 8);

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const company = await tx.company.create({
          data: {
            companyName: companyName,
            companySize: createCompanyDto.companySize,
            industry: createCompanyDto.industry,
          },
        });

        const user = await tx.user.create({
          data: {
            firstName: createCompanyDto.firstName,
            lastName: createCompanyDto.lastName,
            email: createCompanyDto.email,
            passwordHash: hashed,
            companyId: company.id,
            avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(email)}`,
            role: UserRoles.RWX_USER,
            isAdmin: true,
            // Stays pending, and can't sign in, until the emailed code is entered.
            status: Status.PENDING,
            isVerified: false,
          },
        });

        const code = await this.emailVerification.createToken(
          user.id,
          user.email,
          tx,
        );

        const companyVerification = await tx.companyVerification.create({
          data: {
            companyId: company.id,
            cacNumber: createCompanyDto.cacNumber,
            tinNumber: createCompanyDto.tinNumber,
            docType: createCompanyDto.docType,
            docUrl: createCompanyDto.docUrl,
            status: CompanyStatus.PROCESSING,
            submittedAt: new Date(),
          },
        });

        await tx.auditTrail.create({
          data: {
            companyId: company.id,
            userId: user.id,
            action: 'CREATE',
            entity: 'Company',
            entityId: company.id,
            before: null,
            after: {
              company: { id: company.id, companyName: company.companyName },
              user: { id: user.id, email: user.email, role: user.role },
              verification: { status: companyVerification.status },
            },
            ipAddress: clientMeta.ipAddress,
            userAgent: clientMeta.userAgent,
          },
        });

        return { company, user, companyVerification, code };
      });

      // After the transaction commits, so a code never goes out for a signup that
      // was rolled back. Not awaited: SMTP is slow and sendCode never throws.
      // The welcome email follows once the code is entered (UsersService.verifyEmail).
      const { code, user, ...rest } = result;
      void this.emailVerification.sendCode(user, code);

      // Never return the code (it would skip the email check) or the password hash.
      return {
        ...rest,
        user: { ...user, passwordHash: undefined, refreshToken: undefined },
        emailVerificationRequired: true,
      };
    } catch (err) {
      if (
        err instanceof ConflictException ||
        err instanceof BadRequestException
      ) {
        throw err;
      }
      throw new InternalServerErrorException(
        'Something went wrong, please try again',
      );
    }
  }

  async addUserInvite(
    createInviteDto: CreateInviteDto,
    clientMeta: IClientMeta,
  ) {}
}
