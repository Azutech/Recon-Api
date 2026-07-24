import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Res,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { LoginDto } from './dto/user.dto';
import { Response } from 'express';
import {
  ClientMeta,
  IClientMeta,
} from 'src/common/decorators/client-meta.decorator';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';

import { JwtRefreshGuard } from 'src/guards/jwt/jwt-refresh.guard';
import { JwtAuthGuard } from 'src/guards/jwt/jwt.guard';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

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
