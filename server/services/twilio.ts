import Twilio from "twilio";

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const serviceSid = process.env.TWILIO_VERIFY_SERVICE_SID;

let client: ReturnType<typeof Twilio> | null = null;
try {
  if (accountSid && authToken && accountSid.startsWith("AC")) {
    client = Twilio(accountSid, authToken);
  }
} catch (err: any) {
  console.warn("Twilio initialization failed:", err.message);
}

export const twilioService = {
  async sendEmailOTP(
    toEmail: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!client || !serviceSid) {
      console.warn("Twilio not configured — skipping OTP send for", toEmail);
      return { success: true };
    }

    try {
      await client.verify.v2
        .services(serviceSid)
        .verifications.create({ to: toEmail, channel: "email" });
      return { success: true };
    } catch (err: any) {
      console.error("Twilio sendEmailOTP error:", err.message);
      return { success: false, error: err.message };
    }
  },

  async verifyEmailOTP(
    toEmail: string,
    code: string
  ): Promise<{ valid: boolean; error?: string }> {
    if (!client || !serviceSid) {
      console.warn("Twilio not configured — auto-approving OTP for", toEmail);
      return { valid: true };
    }

    try {
      const check = await client.verify.v2
        .services(serviceSid)
        .verificationChecks.create({ to: toEmail, code });
      return { valid: check.status === "approved" };
    } catch (err: any) {
      console.error("Twilio verifyEmailOTP error:", err.message);
      return { valid: false, error: err.message };
    }
  },
};
