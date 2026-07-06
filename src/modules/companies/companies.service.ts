import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { hash } from 'bcrypt';
import { CreateCompanyDto } from './dto/company.dto';
import { PrismaService } from 'prisma/prisma.service';
import { UserRepository } from '../users/repository/user.repository';
import { CompanyRepository } from './repository/company.repository';
import { Status, UserRoles } from '../users/utils/enum/util.enum';
import { stat } from 'fs';
import { CompanyStatus } from './utils/enum/util.enum';

@Injectable()
export class CompaniesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly companyRepository: CompanyRepository,
    private readonly userRepository: UserRepository,
  ) {}
  async addCompany(createCompanyDto: CreateCompanyDto) {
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
            passwordHash: createCompanyDto.password,
            companyId: company.id,
            avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(email)}`,
            role: UserRoles.RWX_USER,
            isAdmin: true,
            status: Status.PENDING,
          },
        });

        const companyVerification = await tx.companyVerification.create({
          data: {
            companyId: company.id,
            cacNumber: createCompanyDto.cacNumber,
            tinNumber: createCompanyDto.tinNumber,
            docType: createCompanyDto.docType,
            docUrl: createCompanyDto.docUrl,
            status: CompanyStatus.PROCESSING,
          },
        });
      });
    } catch (err) {}
  }

  findAll() {
    return `This action returns all companies`;
  }

  findOne(id: number) {
    return `This action returns a #${id} company`;
  }

  remove(id: number) {
    return `This action removes a #${id} company`;
  }
}
