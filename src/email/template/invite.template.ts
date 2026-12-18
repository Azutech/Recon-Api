import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { EmailService } from '../email.service';
import { RECON_LOGO_PNG_BASE64 } from './logo';

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
/** Names and company names come from users, so escape them before putting them in HTML. */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ENTITIES[c]);

/** Logo + wordmark at the top of every email. The image is attached inline (cid). */
const HEADER = `
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
    <tr>
      <td style="vertical-align:middle;padding-right:10px;">
        <img src="cid:recon-logo" width="32" height="32" alt="Recon" style="display:block;border:0;" />
      </td>
      <td style="vertical-align:middle;font-family:Inter,Arial,sans-serif;font-size:20px;font-weight:600;color:#0B1512;letter-spacing:-0.02em;">
        Recon
      </td>
    </tr>
  </table>`;

const LOGO_ATTACHMENT = {
  content: RECON_LOGO_PNG_BASE64,
  filename: 'recon-logo.png',
  type: 'image/png',
  disposition: 'inline',
  contentId: 'recon-logo',
};

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly email: EmailService) {}

  async sendInvite(
    to: string,
    inviterName: string,
    companyName: string,
    token: string,
  ) {
    const link = `${process.env.APP_URL}/accept-invite?token=${encodeURIComponent(token)}`;

    try {
      await this.email.emailDispatcher({
        to,
        subject: `${inviterName} invited you to ${companyName} on Recon`,
        // A plain-text part helps deliverability and covers text-only clients.
        text: [
          `${inviterName} invited you to join ${companyName} on Recon.`,
          '',
          'Accept the invite and set your password:',
          link,
          '',
          "The link expires in 24 hours. If you weren't expecting this, you can ignore it.",
        ].join('\n'),
        attachments: [LOGO_ATTACHMENT],
        html: `
          <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;color:#0B1512;">
            ${HEADER}
            <p style="font-size:16px;line-height:1.5;">
              <strong>${esc(inviterName)}</strong> invited you to join <strong>${esc(companyName)}</strong> on Recon.
            </p>
            <p style="font-size:15px;line-height:1.5;color:#55625E;">
              Recon matches the company's bank payments to vendor bills. Accept the invite to set your password.
            </p>
            <a href="${link}"
               style="display:inline-block;padding:12px 20px;background:#00C987;color:#04130E;
                      font-weight:600;border-radius:8px;text-decoration:none;margin:12px 0;">
              Accept invite
            </a>
            <p style="color:#8A9591;font-size:12px;line-height:1.5;">
              This link expires in 24 hours. If you weren't expecting it, you can ignore this email.
            </p>
          </div>
        `,
      });
    } catch (err) {
      this.logger.error(
        `Invite email failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw new InternalServerErrorException('Failed to send invite email');
    }
  }

  /**
   * Sent once a new workspace is created. Never throws: a failed welcome email
   * must not undo or fail a signup that already succeeded.
   */
  async sendWelcome(to: string, firstName: string, companyName: string) {
    const link = `${process.env.APP_URL}/login`;
    try {
      await this.email.emailDispatcher({
        to,
        subject: `Your Recon workspace for ${companyName} is ready`,
        text: [
          `Hi ${firstName},`,
          '',
          `Your Recon workspace for ${companyName} is set up, and you're its admin.`,
          'Next: upload a bank statement and your vendor bills, and Recon will match the payments to the bills they settled.',
          '',
          `Sign in: ${link}`,
          '',
          "We're checking your CAC registration; you can keep working while that finishes.",
        ].join('\n'),
        attachments: [LOGO_ATTACHMENT],
        html: `
          <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;color:#0B1512;">
            ${HEADER}
            <p style="font-size:16px;line-height:1.5;">Hi ${esc(firstName)},</p>
            <p style="font-size:15px;line-height:1.5;">
              Your Recon workspace for <strong>${esc(companyName)}</strong> is set up, and you're its admin.
            </p>
            <p style="font-size:15px;line-height:1.5;color:#55625E;">
              Next, upload a bank statement and your vendor bills. Recon matches each payment to the bill it settled.
            </p>
            <a href="${link}"
               style="display:inline-block;padding:12px 20px;background:#00C987;color:#04130E;
                      font-weight:600;border-radius:8px;text-decoration:none;margin:12px 0;">
              Sign in to Recon
            </a>
            <p style="color:#8A9591;font-size:12px;line-height:1.5;">
              We're checking your CAC registration. You can keep working while that finishes.
            </p>
          </div>
        `,
      });
    } catch (err) {
      this.logger.warn(
        `Welcome email failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  /** Password reset link. Never throws: the response never reveals whether an account exists. */
  async sendPasswordReset(
    to: string,
    firstName: string,
    token: string,
    ttlMinutes: number,
  ) {
    const link = `${process.env.APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
    try {
      await this.email.emailDispatcher({
        to,
        subject: 'Reset your Recon password',
        text: [
          `Hi ${firstName},`,
          '',
          'Someone asked to reset the password for your Recon account. Choose a new one here:',
          link,
          '',
          `The link expires in ${ttlMinutes} minutes and works once.`,
          "If you didn't ask for this, you can ignore this email; your password stays the same.",
        ].join('\n'),
        attachments: [LOGO_ATTACHMENT],
        html: `
          <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;color:#0B1512;">
            ${HEADER}
            <p style="font-size:16px;line-height:1.5;">Hi ${esc(firstName)},</p>
            <p style="font-size:15px;line-height:1.5;">
              Someone asked to reset the password for your Recon account.
            </p>
            <a href="${link}"
               style="display:inline-block;padding:12px 20px;background:#00C987;color:#04130E;
                      font-weight:600;border-radius:8px;text-decoration:none;margin:12px 0;">
              Choose a new password
            </a>
            <p style="font-size:14px;line-height:1.5;color:#55625E;">
              The link expires in ${ttlMinutes} minutes and works once.
            </p>
            <p style="color:#8A9591;font-size:12px;line-height:1.5;">
              If you didn't ask for this, you can ignore this email. Your password stays the same.
            </p>
          </div>
        `,
      });
    } catch (err) {
      this.logger.warn(
        `Password reset email failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  /**
   * The 6-digit code that confirms a new account's email. Never throws: the
   * user can request another code from the sign-in or signup screen.
   */
  async sendVerificationCode(
    to: string,
    firstName: string,
    code: string,
    ttlMinutes: number,
  ) {
    try {
      await this.email.emailDispatcher({
        to,
        // Code first, so it shows in the inbox preview and phone notifications.
        subject: `${code} is your Recon verification code`,
        text: [
          `Hi ${firstName},`,
          '',
          `Your Recon verification code is ${code}.`,
          `Enter it on the sign-up screen. It expires in ${ttlMinutes} minutes.`,
          '',
          "If you didn't try to create a Recon account, you can ignore this email.",
        ].join('\n'),
        attachments: [LOGO_ATTACHMENT],
        html: `
          <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;color:#0B1512;">
            ${HEADER}
            <p style="font-size:16px;line-height:1.5;">Hi ${esc(firstName)},</p>
            <p style="font-size:15px;line-height:1.5;">Enter this code to confirm your email address:</p>
            <p style="font-family:'JetBrains Mono',Menlo,Consolas,monospace;font-size:32px;font-weight:600;
                      letter-spacing:0.2em;margin:16px 0;padding:14px 20px;background:#F3F6F4;
                      border:1px solid #E6EAE8;border-radius:8px;display:inline-block;">
              ${code}
            </p>
            <p style="font-size:14px;line-height:1.5;color:#55625E;">It expires in ${ttlMinutes} minutes.</p>
            <p style="color:#8A9591;font-size:12px;line-height:1.5;">
              If you didn't try to create a Recon account, you can ignore this email.
            </p>
          </div>
        `,
      });
    } catch (err) {
      this.logger.warn(
        `Verification email failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
