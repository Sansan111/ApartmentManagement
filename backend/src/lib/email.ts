export async function sendPasswordResetEmail(email: string, resetUrl: string): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[DEV] Password reset for ${email}: ${resetUrl}`);
    return;
  }
  // TODO: integrate an email provider (Resend, SendGrid, etc.)
  throw new Error('Email service not configured for production');
}
