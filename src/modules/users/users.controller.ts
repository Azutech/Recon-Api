import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Res,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import {
  AcceptInviteDto,
  ForgotPasswordDto,
  InviteUserDto,
  ResetPasswordDto,
  LoginDto,
  ResendCodeDto,
  VerifyEmailDto,
} from './dto/user.dto';
import { Response } from 'express';
import {
  ClientMeta,
  IClientMeta,
} from 'src/common/decorators/client-meta.decorator';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';

import { JwtRefreshGuard } from 'src/guards/jwt/jwt-refresh.guard';
import { JwtAuthGuard } from 'src/guards/jwt/jwt.guard';
import { THROTTLE } from '../../guards/throttle/limits';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // Public: the signup form checks the email on the account step.
  @THROTTLE.lookup
  @Get('email-available')
  async emailAvailable(@Query('email') email: string) {
    const available = await this.usersService.isEmailAvailable(email);
    return { success: true, data: { available } };
  }

  @THROTTLE.auth
  @Post('login')
  async userLogin(
    @Body() loginDto: LoginDto,
    @Res() res: Response,
    @ClientMeta() clientMeta: IClientMeta,
  ): Promise<Response> {
    const addUser = await this.usersService.login(loginDto, clientMeta, res);

    return res
      .status(HttpStatus.CREATED)
      .json({ msg: `User logged in`, addUser });
  }

  @THROTTLE.auth
  @Post('verify-email')
  async verifyEmail(
    @Body() dto: VerifyEmailDto,
    @Res() res: Response,
    @ClientMeta() clientMeta: IClientMeta,
  ): Promise<Response> {
    const addUser = await this.usersService.verifyEmail(dto, clientMeta, res);

    return res.status(HttpStatus.OK).json({ msg: `Email verified`, addUser });
  }

  @THROTTLE.sendsEmail
  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Res() res: Response) {
    const result = await this.usersService.forgotPassword(dto);
    return res.status(HttpStatus.OK).json(result);
  }

  @THROTTLE.auth
  @Post('reset-password')
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @ClientMeta() clientMeta: IClientMeta,
    @Res() res: Response,
  ) {
    const result = await this.usersService.resetPassword(dto, clientMeta);
    return res.status(HttpStatus.OK).json(result);
  }

  @THROTTLE.sendsEmail
  @Post('resend-code')
  async resendCode(@Body() dto: ResendCodeDto, @Res() res: Response) {
    const result = await this.usersService.resendCode(dto);
    return res.status(HttpStatus.OK).json(result);
  }

  @UseGuards(JwtAuthGuard)
  @Post('invite')
  async inviteUser(
    @Body() dto: InviteUserDto,
    @CurrentUser() user: any,
    @ClientMeta() clientMeta: IClientMeta,
    @Res() res: Response,
  ) {
    const result = await this.usersService.inviteUser(
      dto,
      user.sub,
      clientMeta,
    );
    return res.status(HttpStatus.CREATED).json(result);
  }

  @THROTTLE.auth
  @Post('accept-invite')
  async acceptInvite(
    @Body() dto: AcceptInviteDto,
    @ClientMeta() clientMeta: IClientMeta,
    @Res() res: Response,
  ) {
    const result = await this.usersService.acceptInvite(dto, clientMeta);
    return res.status(HttpStatus.CREATED).json(result);
  }

  @UseGuards(JwtRefreshGuard)
  @Post('refresh')
  async refresh(@CurrentUser() user: any, @Res() res: Response) {
    const result = await this.usersService.refreshTokens(
      user.sub,
      user.refreshToken,
      res,
    );
    return res.status(HttpStatus.OK).json(result);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  async dashboard(@CurrentUser() user: any, @Res() res: Response) {
    const result = await this.usersService.userDashboard(user.sub);
    return res
      .status(HttpStatus.OK)
      .json({ msg: `User Dsahboard viewed`, result });
  }

  @UseGuards(JwtAuthGuard)
  @Get('invites')
  async getPendingInvites(@CurrentUser() user: any, @Res() res: Response) {
    const result = await this.usersService.getPendingInvites(user.companyId);
    return res.status(HttpStatus.OK).json(result);
  }

  @UseGuards(JwtAuthGuard)
  @Get('userlist')
  async getUserlist(@CurrentUser() user: any, @Res() res: Response) {
    const result = await this.usersService.getUserlist(user.companyId);
    return res.status(HttpStatus.OK).json({ msg: `User list viewed`, result });
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  async logout(
    @CurrentUser() user: any,
    @Res() res: Response,
    @ClientMeta() clientMeta: IClientMeta,
  ): Promise<Response> {
    const result = await this.usersService.logout(user.sub, clientMeta, res);
    return res.status(HttpStatus.OK).json(result);
  }
}
