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

/** Returns true when either Brevo or Resend email credentials are configured. */
export function isEmailServiceConfigured(): boolean {
  const brevoKey = Deno.env.get('BREVO_API_KEY')?.trim();
  const brevoFrom = Deno.env.get('BREVO_FROM_EMAIL')?.trim();
  if (brevoKey && brevoFrom) return true;

  const resendKey = Deno.env.get('RESEND_API_KEY')?.trim();
  return Boolean(resendKey);
}

/** Sends a transactional HTML email via Brevo (preferred) or Resend. */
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
  if (!resendKey || !resendFrom) {
    throw new Error('Email settings are missing (configure BREVO_API_KEY + BREVO_FROM_EMAIL or RESEND_API_KEY + RESEND_FROM_EMAIL).');
  }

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
}
