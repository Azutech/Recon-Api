import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import { MailDispatcherDto } from './dto/mail.dto';

/**
 * Sends email over SMTP. Works with any provider; for Brevo set
 *   SMTP_HOST=smtp-relay.brevo.com  SMTP_PORT=587
 *   SMTP_USER=<your Brevo SMTP login>  SMTP_PASS=<a Brevo SMTP key>
 *   MAIL_FROM="Recon <no-reply@your-verified-domain>"
 * MAIL_FROM's address must be a sender (or domain) verified with the provider.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly transport: Transporter | null;
  private readonly from: string | undefined;

  constructor(config: ConfigService) {
    const host = config.get<string>('SMTP_HOST');
    const user = config.get<string>('SMTP_USER');
    const pass = config.get<string>('SMTP_PASS');
    const port = Number(config.get<string>('SMTP_PORT') ?? 587);
    this.from = config.get<string>('MAIL_FROM');

    // Missing settings shouldn't stop the API from booting; sending fails clearly instead.
    if (!host || !user || !pass || !this.from) {
      this.logger.warn(
        'Email is off: set SMTP_HOST, SMTP_USER, SMTP_PASS and MAIL_FROM to send email',
      );
      this.transport = null;
      return;
    }
    this.transport = createTransport({
      host,
      port,
      secure: port === 465, // 587 upgrades to TLS with STARTTLS
      auth: { user, pass },
    });
  }

  async emailDispatcher(mail: MailDispatcherDto) {
    if (!this.transport) {
      throw new Error('Email is not configured on this server');
    }
    try {
      const info = await this.transport.sendMail({
        from: mail.from || this.from,
        to: mail.to,
        cc: mail.cc,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        attachments: mail.attachments?.map((a) => ({
          content: a.content,
          encoding: 'base64',
          filename: a.filename,
          contentType: a.type,
          contentDisposition:
            a.disposition === 'inline' ? 'inline' : 'attachment',
          cid: a.contentId,
        })),
      });
      this.logger.log(`Email sent: "${mail.subject}" (${info.messageId})`);
      return info;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      // No recipients or body in logs; the subject and error are enough to debug delivery.
      this.logger.error(`Email failed: "${mail.subject}": ${message}`);
      throw new Error(`Failed to send email: ${message}`);
    }
  }
}
