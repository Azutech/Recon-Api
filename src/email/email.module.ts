import { Module } from '@nestjs/common';
import { EmailService } from './email.service';
import { MailService } from './template/invite.template';

@Module({
  providers: [EmailService, MailService],
  exports: [EmailService, MailService],
})
export class EmailModule {}
