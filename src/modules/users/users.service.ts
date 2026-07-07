import { Injectable } from '@nestjs/common';
import { LoginDto } from './dto/user.dto';

@Injectable()
export class UsersService {
  create(loginDto: LoginDto) {
    return 'This action adds a new user';
  }

  findAll() {
    return `This action returns all users`;
  }

  findOne(id: number) {
    return `This action returns a #${id} user`;
  }

  remove(id: number) {
    return `This action removes a #${id} user`;
  }
}
