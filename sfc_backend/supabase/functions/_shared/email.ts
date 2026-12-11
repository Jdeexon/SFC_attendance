export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
}

interface ParsedSender {
  name: string;
  email: string;
}

function parseSender(raw: string, fallbackName = 'SFC Portal'): ParsedSender {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(.*?)\s*<([^<>]+)>$/);
  if (match) {
    return {
      name: match[1].trim().replace(/^["']|["']$/g, '') || fallbackName,
      email: match[2].trim(),
    };
  }
  return { name: fallbackName, email: trimmed };
}

/** Returns true when any supported email service credentials are configured. */
export function isEmailServiceConfigured(): boolean {
  const brevoKey = Deno.env.get('BREVO_API_KEY')?.trim();
  const brevoFrom = Deno.env.get('BREVO_FROM_EMAIL')?.trim();
  if (brevoKey && brevoFrom) return true;

  const resendKey = Deno.env.get('RESEND_API_KEY')?.trim();
  const resendFrom = Deno.env.get('RESEND_FROM_EMAIL')?.trim();
  if (resendKey && resendFrom) return true;

  const sendgridKey = Deno.env.get('SENDGRID_API_KEY')?.trim();
  const sendgridFrom = Deno.env.get('SENDGRID_FROM_EMAIL')?.trim();
  if (sendgridKey && sendgridFrom) return true;

  return false;
}

/** Sends a transactional HTML email via Brevo, Resend, or SendGrid. */
export async function sendTransactionalEmail({ to, subject, html }: EmailMessage): Promise<void> {
  const brevoKey = Deno.env.get('BREVO_API_KEY')?.trim();
  const brevoFromRaw = Deno.env.get('BREVO_FROM_EMAIL')?.trim();

  if (brevoKey) {
    if (!brevoFromRaw) {
      throw new Error('BREVO_FROM_EMAIL is not configured.');
    }
    const sender = parseSender(brevoFromRaw, Deno.env.get('BREVO_FROM_NAME')?.trim() || 'SFC Portal');
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: sender.name, email: sender.email },
        to: [{ email: to }],
        subject,
        htmlContent: html,
      }),
    });

    if (!response.ok) {
      console.error('Brevo email failed:', response.status, await response.text());
      throw new Error(`Brevo rejected the email (${response.status}).`);
    }
    return;
  }

  const resendKey = Deno.env.get('RESEND_API_KEY')?.trim();
  const resendFrom = Deno.env.get('RESEND_FROM_EMAIL')?.trim();
  if (resendKey && resendFrom) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: resendFrom, to: [to], subject, html }),
    });

    if (!response.ok) {
      console.error('Resend email failed:', response.status, await response.text());
      throw new Error(`Resend rejected the email (${response.status}).`);
    }
    return;
  }

  const sendgridKey = Deno.env.get('SENDGRID_API_KEY')?.trim();
  const sendgridFrom = Deno.env.get('SENDGRID_FROM_EMAIL')?.trim();
  if (sendgridKey && sendgridFrom) {
    const sender = parseSender(sendgridFrom, 'SFC Portal');
    const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sendgridKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: to }], subject }],
        from: { email: sender.email, name: sender.name },
        content: [{ type: 'text/html', value: html }],
      }),
    });

    if (!response.ok) {
      console.error('SendGrid email failed:', response.status, await response.text());
      throw new Error(`SendGrid rejected the email (${response.status}).`);
    }
    return;
  }

  throw new Error(
    'Email settings are missing (configure BREVO_API_KEY + BREVO_FROM_EMAIL, ' +
      'RESEND_API_KEY + RESEND_FROM_EMAIL, or SENDGRID_API_KEY + SENDGRID_FROM_EMAIL).',
  );
}
