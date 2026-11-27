/**
 * EduFlow / CampusConnect Branded Email Verification Template
 * Generates responsive HTML and plain-text fallback for 6-digit OTP email verification
 */

const escapeHtml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/**
 * Generates responsive HTML email for verification code
 * @param {object} params
 * @param {string} params.name Recipient's display name
 * @param {string} params.otp 6-digit numeric verification code
 * @param {number} params.expiresInMinutes Expiration in minutes (default: 10)
 * @returns {string} HTML markup
 */
export const generateVerificationEmailHTML = ({
  name = "Student",
  otp,
  expiresInMinutes = 10,
}) => {
  const safeName = escapeHtml(name || "Student");
  const safeOtp = escapeHtml(otp);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>Verify Your EduFlow Account</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0b0f19; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f8fafc; -webkit-font-smoothing: antialiased;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #0b0f19; padding: 40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 540px; background-color: #0f172a; border-radius: 16px; border: 1px solid #1e293b; overflow: hidden; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.45);">

          <!-- Header Bar -->
          <tr>
            <td style="padding: 36px 36px 24px; text-align: center; border-bottom: 1px solid #1e293b; background: linear-gradient(180deg, #1e293b 0%, #0f172a 100%);">
              <div style="display: inline-block; width: 52px; height: 52px; line-height: 52px; background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); border-radius: 14px; font-weight: 800; font-size: 24px; color: #ffffff; text-align: center; box-shadow: 0 4px 14px rgba(37, 99, 235, 0.45);">
                E
              </div>
              <h1 style="margin: 14px 0 2px; font-size: 22px; font-weight: 800; color: #ffffff; letter-spacing: -0.5px;">EduFlow</h1>
              <p style="margin: 0; font-size: 11px; font-weight: 600; color: #94a3b8; letter-spacing: 1.5px; text-transform: uppercase;">CampusConnect Smart Platform</p>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 32px 36px;">
              <h2 style="margin: 0 0 16px; font-size: 19px; font-weight: 700; color: #ffffff;">Verify Your Email Address</h2>
              <p style="margin: 0 0 14px; font-size: 15px; line-height: 1.6; color: #cbd5e1;">
                Hello <strong style="color: #f8fafc;">${safeName}</strong>,
              </p>
              <p style="margin: 0 0 24px; font-size: 14px; line-height: 1.6; color: #94a3b8;">
                Welcome to EduFlow! Please enter the six-digit verification code below to verify your email address and activate your account:
              </p>

              <!-- OTP Code Display Card -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 24px 0;">
                <tr>
                  <td align="center" style="background: rgba(15, 23, 42, 0.9); border: 2px dashed rgba(37, 99, 235, 0.5); border-radius: 12px; padding: 22px 16px;">
                    <span style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 1.2px; color: #94a3b8; display: block; margin-bottom: 8px;">Your 6-Digit Verification Code</span>
                    <div style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, Courier, monospace; font-size: 38px; font-weight: 800; letter-spacing: 10px; color: #38bdf8; text-indent: 10px; padding: 6px 0;">
                      ${safeOtp}
                    </div>
                    <span style="font-size: 12px; color: #f59e0b; font-weight: 500; display: inline-block; margin-top: 8px;">
                      Expires in ${expiresInMinutes} minutes (Single use only)
                    </span>
                  </td>
                </tr>
              </table>

              <!-- Security Warning -->
              <div style="background-color: #1e293b; border-left: 3px solid #2563eb; border-radius: 6px; padding: 14px 16px; margin-bottom: 24px;">
                <p style="margin: 0; font-size: 13px; line-height: 1.5; color: #cbd5e1;">
                  <strong>Security Notice:</strong> Do not share this verification code with anyone. EduFlow staff will never ask for your code or password.
                </p>
              </div>

              <p style="margin: 0; font-size: 13px; line-height: 1.5; color: #64748b;">
                If you did not request this verification, you can safely ignore this email. No account will be activated without this code.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px 36px; background-color: #0b0f19; border-top: 1px solid #1e293b; text-align: center;">
              <p style="margin: 0 0 6px; font-size: 12px; color: #64748b;">
                Regards, EduFlow Team • Smart Campus Management
              </p>
              <p style="margin: 0; font-size: 11px; color: #475569;">
                This is an automated security notification. Please do not reply directly to this email.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

/**
 * Generates plain-text fallback for email verification
 * @param {object} params
 * @param {string} params.name Recipient's display name
 * @param {string} params.otp 6-digit numeric verification code
 * @param {number} params.expiresInMinutes Expiration in minutes (default: 10)
 * @returns {string} Plain-text message
 */
export const generateVerificationEmailText = ({
  name = "Student",
  otp,
  expiresInMinutes = 10,
}) => {
  return `Hello ${name},

Welcome to EduFlow!

Your email verification code is:

${otp}

This code expires in ${expiresInMinutes} minutes and can only be used once.

Security Notice: Do not share this code with anyone. EduFlow staff will never ask for your verification code or password.

If you did not request this verification, please ignore this email.

Regards,
EduFlow Team`;
};
