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
            // verified: false,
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
