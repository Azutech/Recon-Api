// src/modules/mail/mail.service.ts
import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import * as SendGrid from '@sendgrid/mail';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor() {
    SendGrid.setApiKey(process.env.SENDGRID_API_KEY);
  }

  async sendInvite(
    to: string,
    inviterName: string,
    companyName: string,
    token: string,
  ) {
    const link = `${process.env.APP_URL}/accept-invite?token=${token}`;

    try {
      await SendGrid.send({
        to,
        from: {
          email: process.env.SENDGRID_FROM_EMAIL,
          name: process.env.SENDGRID_FROM_NAME,
        },
        subject: `You've been invited to join ${companyName} on Recon`,
        html: `
          <div style="font-family:sans-serif;max-width:480px;margin:auto;">
            <h2>You're invited</h2>
            <p>${inviterName} has invited you to join <strong>${companyName}</strong> on Recon.</p>
            <p>Click the button below to accept your invite and set up your account.</p>
            <a href="${link}"
               style="display:inline-block;padding:12px 24px;background:#0F6E56;
                      color:white;border-radius:6px;text-decoration:none;margin:16px 0;">
              Accept Invite
            </a>
            <p style="color:#666;font-size:12px;">
              This link expires in 24 hours. If you didn't expect this, ignore this email.
            </p>
          </div>
        `,
      });
    } catch (err) {
      this.logger.error('SendGrid error', err);
      throw new InternalServerErrorException('Failed to send invite email');
    }
  }
}
