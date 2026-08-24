import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { CompanyRepository } from '../modules/companies/repository/company.repository';

@Injectable()
export class CompanyVerifiedGuard implements CanActivate {
  constructor(
    private readonly companyRepository: CompanyRepository,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    const user = request.user;

    if (!user) {
      throw new ForbiddenException('User not authenticated');
    }

    const companyId = user.companyId;

    if (!companyId) {
      throw new ForbiddenException(
        'User is not associated with a company',
      );
    }

    const company =
      await this.companyRepository.findById(companyId);

    if (!company) {
      throw new ForbiddenException(
        'Company not found',
      );
    }

    if (!company.verified) {
      throw new ForbiddenException(
        'Company verification is required to access this resource',
      );
    }

    return true;
  }
}