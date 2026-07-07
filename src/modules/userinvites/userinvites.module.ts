import { Module } from '@nestjs/common';
import { UserinvitesService } from './userinvites.service';
import { UserinvitesController } from './userinvites.controller';

@Module({
  controllers: [UserinvitesController],
  providers: [UserinvitesService],
})
export class UserinvitesModule {}
