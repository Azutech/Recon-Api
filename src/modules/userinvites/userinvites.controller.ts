import { Controller } from '@nestjs/common';
import { UserinvitesService } from './userinvites.service';

@Controller('userinvites')
export class UserinvitesController {
  constructor(private readonly userinvitesService: UserinvitesService) {}
}
