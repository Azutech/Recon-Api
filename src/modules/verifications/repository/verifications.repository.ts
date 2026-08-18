import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import { CompanyVerification } from '../../../../generated/prisma/client';

@Injectable()
export class CompanyVerificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async addCompanyVerification(data: Prisma.CompanyVerificationUncheckedCreateInput) {
    return this.prisma.companyVerification.create({ data });
  }

//   async emailExists(email: string): Promise<CompanyVerification> | null {
//     const user = await this.prisma.companyVerification.findFirst({
//       where: { email },
//     });
//     return user;
//   }

}