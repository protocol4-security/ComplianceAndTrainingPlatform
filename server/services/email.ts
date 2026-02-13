import sgMail from "@sendgrid/mail";

if (process.env.SENDGRID_API_KEY) {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

const FROM_EMAIL = process.env.SENDGRID_FROM_EMAIL || "noreply@protocol4.io";
const BASE_URL = process.env.APP_BASE_URL || "http://localhost:5000";

function emailWrapper(subject: string, body: string): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f5;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background-color:#2563EB;padding:24px 32px;">
              <h1 style="margin:0;color:#ffffff;font-size:24px;font-weight:700;">Protocol4</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h2 style="margin:0 0 16px;color:#18181b;font-size:20px;font-weight:600;">${subject}</h2>
              ${body}
            </td>
          </tr>
          <tr>
            <td style="padding:24px 32px;background-color:#f9fafb;border-top:1px solid #e4e4e7;">
              <p style="margin:0;color:#71717a;font-size:12px;">This is an automated message from Protocol4. Please do not reply to this email.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function btn(url: string, label: string): string {
  return `<a href="${url}" style="display:inline-block;padding:12px 24px;background-color:#2563EB;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;font-size:14px;margin:16px 0;">${label}</a>`;
}

function p(text: string): string {
  return `<p style="margin:0 0 12px;color:#3f3f46;font-size:14px;line-height:1.6;">${text}</p>`;
}

function logSendGridError(context: string, err: any) {
  const details = err?.response?.body?.errors;
  if (details) {
    console.error(`${context} — SendGrid errors:`, JSON.stringify(details, null, 2));
  } else {
    console.error(`${context}:`, err?.message || err);
  }
}

export const emailService = {
  async sendInviteEmail(
    toEmail: string,
    userName: string,
    orgName: string,
    token: string,
    expiresAt: Date
  ): Promise<void> {
    try {
      const inviteUrl = `${BASE_URL}/accept-invite?token=${token}`;
      const expiresFormatted = expiresAt.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
      await sgMail.send({
        to: toEmail,
        from: FROM_EMAIL,
        subject: `You're invited to join ${orgName} on Protocol4`,
        html: emailWrapper(
          `You're Invited!`,
          `${p(`Hi ${userName},`)}
          ${p(`You've been invited to join <strong>${orgName}</strong> on Protocol4, the compliance training platform.`)}
          ${p(`Click the button below to set up your account:`)}
          ${btn(inviteUrl, "Accept Invitation")}
          ${p(`This invitation expires on <strong>${expiresFormatted}</strong>.`)}
          ${p(`If the button doesn't work, copy and paste this link into your browser:`)}
          <p style="margin:0 0 12px;color:#71717a;font-size:12px;word-break:break-all;">${inviteUrl}</p>`
        ),
      });
    } catch (err) {
      logSendGridError("Failed to send invite email", err);
    }
  },

  async sendTempPasswordEmail(
    toEmail: string,
    userName: string,
    orgName: string,
    tempPassword: string
  ): Promise<void> {
    try {
      const loginUrl = `${BASE_URL}/login`;
      await sgMail.send({
        to: toEmail,
        from: FROM_EMAIL,
        subject: `Your Protocol4 account for ${orgName}`,
        html: emailWrapper(
          "Your Account is Ready",
          `${p(`Hi ${userName},`)}
          ${p(`An account has been created for you at <strong>${orgName}</strong> on Protocol4.`)}
          ${p(`Use the following credentials to log in:`)}
          <table style="margin:16px 0;border:1px solid #e4e4e7;border-radius:6px;overflow:hidden;" cellpadding="0" cellspacing="0">
            <tr>
              <td style="padding:8px 16px;background-color:#f9fafb;font-weight:600;color:#3f3f46;font-size:14px;border-bottom:1px solid #e4e4e7;">Email</td>
              <td style="padding:8px 16px;color:#18181b;font-size:14px;border-bottom:1px solid #e4e4e7;">${toEmail}</td>
            </tr>
            <tr>
              <td style="padding:8px 16px;background-color:#f9fafb;font-weight:600;color:#3f3f46;font-size:14px;">Temporary Password</td>
              <td style="padding:8px 16px;color:#18181b;font-size:14px;font-family:monospace;">${tempPassword}</td>
            </tr>
          </table>
          ${btn(loginUrl, "Log In Now")}
          ${p(`You will be required to change your password upon first login.`)}`
        ),
      });
    } catch (err) {
      logSendGridError("Failed to send temp password email", err);
    }
  },

  async sendPasswordResetEmail(
    toEmail: string,
    userName: string,
    token: string,
    expiresAt: Date
  ): Promise<void> {
    try {
      const resetUrl = `${BASE_URL}/reset-password?token=${token}`;
      const expiresFormatted = expiresAt.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
      await sgMail.send({
        to: toEmail,
        from: FROM_EMAIL,
        subject: "Reset Your Protocol4 Password",
        html: emailWrapper(
          "Password Reset Request",
          `${p(`Hi ${userName},`)}
          ${p(`We received a request to reset your password. Click the button below to create a new password:`)}
          ${btn(resetUrl, "Reset Password")}
          ${p(`This link expires on <strong>${expiresFormatted}</strong>.`)}
          ${p(`If you didn't request this, you can safely ignore this email.`)}
          ${p(`If the button doesn't work, copy and paste this link into your browser:`)}
          <p style="margin:0 0 12px;color:#71717a;font-size:12px;word-break:break-all;">${resetUrl}</p>`
        ),
      });
    } catch (err) {
      logSendGridError("Failed to send password reset email", err);
    }
  },

  async sendVerificationEmail(
    toEmail: string,
    userName: string,
    token: string
  ): Promise<void> {
    try {
      const verifyUrl = `${BASE_URL}/verify-email?token=${token}`;
      await sgMail.send({
        to: toEmail,
        from: FROM_EMAIL,
        subject: "Verify Your Protocol4 Account",
        html: emailWrapper(
          "Verify Your Email",
          `${p(`Hi ${userName},`)}
          ${p(`Thanks for signing up for Protocol4! Please verify your email address by clicking the button below:`)}
          ${btn(verifyUrl, "Verify Email")}
          ${p(`This link expires in 24 hours.`)}
          ${p(`If you didn't create this account, you can safely ignore this email.`)}
          ${p(`If the button doesn't work, copy and paste this link into your browser:`)}
          <p style="margin:0 0 12px;color:#71717a;font-size:12px;word-break:break-all;">${verifyUrl}</p>`
        ),
      });
    } catch (err) {
      logSendGridError("Failed to send verification email", err);
      throw new Error("Failed to send verification email. Please try again.");
    }
  },

  async sendOtpEmail(
    toEmail: string,
    userName: string,
    code: string
  ): Promise<void> {
    if (!process.env.SENDGRID_API_KEY) {
      console.error("SENDGRID_API_KEY not configured — cannot send OTP email to", toEmail);
      throw new Error("Email service not configured. Please contact your administrator.");
    }
    try {
      await sgMail.send({
        to: toEmail,
        from: FROM_EMAIL,
        subject: "Your Protocol4 Verification Code",
        html: emailWrapper(
          "Verification Code",
          `${p(`Hi ${userName},`)}
          ${p(`Your verification code is:`)}
          <div style="margin:16px 0;padding:16px 24px;background-color:#f0f4ff;border-radius:8px;text-align:center;">
            <span style="font-size:32px;font-weight:700;color:#2563EB;letter-spacing:8px;">${code}</span>
          </div>
          ${p(`This code will expire in 10 minutes.`)}
          ${p(`If you didn't request this code, please ignore this email.`)}`
        ),
      });
    } catch (err) {
      logSendGridError("Failed to send OTP email", err);
      throw new Error("Failed to send verification code. Please try again.");
    }
  },

  async sendTrainingAssignedEmail(
    toEmail: string,
    userName: string,
    moduleName: string,
    dueDate: Date
  ): Promise<void> {
    if (!process.env.SENDGRID_API_KEY) {
      console.error("SENDGRID_API_KEY not configured — cannot send training assignment email to", toEmail);
      return;
    }
    try {
      console.log(`Sending training assignment email to ${toEmail} for module "${moduleName}"`);
      const dueDateFormatted = dueDate.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
      const trainingUrl = `${BASE_URL}/training`;
      await sgMail.send({
        to: toEmail,
        from: FROM_EMAIL,
        subject: `New Training Assigned: ${moduleName}`,
        html: emailWrapper(
          "New Training Assignment",
          `${p(`Hi ${userName},`)}
          ${p(`You have been assigned a new training module:`)}
          <table style="margin:16px 0;border:1px solid #e4e4e7;border-radius:6px;overflow:hidden;" cellpadding="0" cellspacing="0">
            <tr>
              <td style="padding:8px 16px;background-color:#f9fafb;font-weight:600;color:#3f3f46;font-size:14px;border-bottom:1px solid #e4e4e7;">Module</td>
              <td style="padding:8px 16px;color:#18181b;font-size:14px;border-bottom:1px solid #e4e4e7;">${moduleName}</td>
            </tr>
            <tr>
              <td style="padding:8px 16px;background-color:#f9fafb;font-weight:600;color:#3f3f46;font-size:14px;">Due Date</td>
              <td style="padding:8px 16px;color:#18181b;font-size:14px;">${dueDateFormatted}</td>
            </tr>
          </table>
          ${btn(trainingUrl, "Start Training")}
          ${p(`Please complete this training before the due date.`)}`
        ),
      });
    } catch (err) {
      logSendGridError("Failed to send training assigned email", err);
    }
  },

  async sendTrainingCompletedEmail(
    toEmail: string,
    userName: string,
    moduleName: string,
    score: number
  ): Promise<void> {
    try {
      const certsUrl = `${BASE_URL}/app/certificates`;
      await sgMail.send({
        to: toEmail,
        from: FROM_EMAIL,
        subject: `Training Completed: ${moduleName}`,
        html: emailWrapper(
          "Training Completed",
          `${p(`Hi ${userName},`)}
          ${p(`Congratulations! You have successfully completed the following training:`)}
          <table style="margin:16px 0;border:1px solid #e4e4e7;border-radius:6px;overflow:hidden;" cellpadding="0" cellspacing="0">
            <tr>
              <td style="padding:8px 16px;background-color:#f9fafb;font-weight:600;color:#3f3f46;font-size:14px;border-bottom:1px solid #e4e4e7;">Module</td>
              <td style="padding:8px 16px;color:#18181b;font-size:14px;border-bottom:1px solid #e4e4e7;">${moduleName}</td>
            </tr>
            <tr>
              <td style="padding:8px 16px;background-color:#f9fafb;font-weight:600;color:#3f3f46;font-size:14px;">Score</td>
              <td style="padding:8px 16px;color:#18181b;font-size:14px;">${score}%</td>
            </tr>
          </table>
          ${btn(certsUrl, "View Certificate")}
          ${p(`Your certificate has been generated and is available in your account.`)}`
        ),
      });
    } catch (err) {
      logSendGridError("Failed to send training completed email", err);
    }
  },

  async sendDocAssignedEmail(
    toEmail: string,
    userName: string,
    docTitle: string,
    dueDate: Date | null
  ): Promise<void> {
    if (!process.env.SENDGRID_API_KEY) {
      console.error("SENDGRID_API_KEY not configured — cannot send doc assignment email to", toEmail);
      return;
    }
    try {
      const policiesUrl = `${BASE_URL}/app/docs/assigned`;
      const duePart = dueDate
        ? p(`Please acknowledge this document by <strong>${dueDate.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</strong>.`)
        : p(`Please review and acknowledge this document at your earliest convenience.`);
      await sgMail.send({
        to: toEmail,
        from: FROM_EMAIL,
        subject: `Action Required: Acknowledge "${docTitle}"`,
        html: emailWrapper(
          "Document Acknowledgment Required",
          `${p(`Hi ${userName},`)}
          ${p(`You have been assigned a new compliance document to review and acknowledge:`)}
          <table style="margin:16px 0;border:1px solid #e4e4e7;border-radius:6px;overflow:hidden;" cellpadding="0" cellspacing="0">
            <tr>
              <td style="padding:8px 16px;background-color:#f9fafb;font-weight:600;color:#3f3f46;font-size:14px;">Document</td>
              <td style="padding:8px 16px;color:#18181b;font-size:14px;">${docTitle}</td>
            </tr>
          </table>
          ${duePart}
          ${btn(policiesUrl, "Review & Acknowledge")}
          ${p(`If you have any questions, please contact your office administrator.`)}`
        ),
      });
    } catch (err) {
      logSendGridError("Failed to send doc assignment email", err);
    }
  },

  async sendBulkInviteEmail(
    toEmail: string,
    userName: string,
    orgName: string,
    token: string,
    expiresAt: Date
  ): Promise<void> {
    try {
      const inviteUrl = `${BASE_URL}/accept-invite?token=${token}`;
      const expiresFormatted = expiresAt.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
      await sgMail.send({
        to: toEmail,
        from: FROM_EMAIL,
        subject: `You're invited to join ${orgName} on Protocol4`,
        html: emailWrapper(
          `You're Invited!`,
          `${p(`Hi ${userName},`)}
          ${p(`You've been invited to join <strong>${orgName}</strong> on Protocol4, the compliance training platform.`)}
          ${p(`Click the button below to set up your account:`)}
          ${btn(inviteUrl, "Accept Invitation")}
          ${p(`This invitation expires on <strong>${expiresFormatted}</strong>.`)}
          ${p(`If the button doesn't work, copy and paste this link into your browser:`)}
          <p style="margin:0 0 12px;color:#71717a;font-size:12px;word-break:break-all;">${inviteUrl}</p>`
        ),
      });
    } catch (err) {
      logSendGridError("Failed to send bulk invite email", err);
    }
  },
};
