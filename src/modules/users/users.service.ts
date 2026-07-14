import { BadRequestException, Injectable } from '@nestjs/common';
import { hash, compare } from 'bcrypt';
import { Response } from 'express';
import { LoginDto } from './dto/user.dto';
import { IClientMeta } from 'src/common/decorators/client-meta.decorator';
import { JwtService } from 'src/guards/jwt/jwt.service';
import { UserRepository } from './repository/user.repository';
import { CompanyRepository } from '../companies/repository/company.repository';
import { MailService } from 'src/email/template/invite.template';

@Injectable()
export class UsersService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly companyRepository: CompanyRepository,
    private readonly userRepository: UserRepository,
    private readonly mailService: MailService,
  ) {}

  async login(loginDto: LoginDto, clientMeta: IClientMeta, res: Response) {
    const theUser = await this.userRepository.emailExists(loginDto.email);
    if (!theUser) {
      throw new BadRequestException('User not found');
    }

    const isPasswordValid = await compare(
      loginDto.password,
      theUser?.passwordHash,
    );
    if (!isPasswordValid) {
      throw new BadRequestException('Invalid password');
    }

    const tokens = await this.jwtService.generateTokens(theUser);
    await this.userRepository.updateUser(theUser.id, {
      refreshToken: tokens.refreshToken,
    });

    const authTokenParam = {
      userId: theUser?.id,
      role: theUser?.role,
      companyId: theUser.companyId,
    };

    const setAccessToken = this.jwtService.signAccessToken(authTokenParam)

    const setRefreshToken = res.cookie('refresh_token', tokens.refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return { 
      user: theUser.email,
      accesstoken: setAccessToken,
      refreshtoken: setRefreshToken,
     };
  }
}
