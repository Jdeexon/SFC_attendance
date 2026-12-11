export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

type EmailProvider = 'apps-script' | 'brevo' | 'resend' | 'sendgrid';

interface ParsedSender {
  name: string;
  email: string;
}

const HEADER_CONTROL_CHARS = /[\r\n\0]/;
const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeHeaderValue(value: string, label: string): string {
  if (HEADER_CONTROL_CHARS.test(value)) {
    throw new Error(`Invalid characters in email ${label}.`);
  }
  return value.trim();
}

function htmlToText(html: string): string {
  return html
    .replace(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gi, (_m, href: string, label: string) => {
      const cleanLabel = label.replace(/<[^>]+>/g, '').trim();
      return cleanLabel && cleanLabel !== href ? `${cleanLabel} (${href})` : href;
    })
    .replace(/<(?:br\s*\/?|\/(?:p|div|h[1-6]|li|tr))>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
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

function isProviderConfigured(provider: EmailProvider): boolean {
  switch (provider) {
    case 'apps-script':
      return Boolean(Deno.env.get('APPS_SCRIPT_URL')?.trim() && Deno.env.get('APPS_SCRIPT_SECRET')?.trim());
    case 'brevo':
      return Boolean(Deno.env.get('BREVO_API_KEY')?.trim() && Deno.env.get('BREVO_FROM_EMAIL')?.trim());
    case 'resend':
      return Boolean(Deno.env.get('RESEND_API_KEY')?.trim() && Deno.env.get('RESEND_FROM_EMAIL')?.trim());
    case 'sendgrid':
      return Boolean(Deno.env.get('SENDGRID_API_KEY')?.trim() && Deno.env.get('SENDGRID_FROM_EMAIL')?.trim());
  }
}

function resolveProvider(): EmailProvider | null {
  const explicit = Deno.env.get('EMAIL_PROVIDER')?.trim().toLowerCase();
  if (explicit) {
    if (explicit === 'apps-script' || explicit === 'brevo' || explicit === 'resend' || explicit === 'sendgrid') {
      return explicit;
    }
    return null;
  }

  const order: EmailProvider[] = ['brevo', 'resend', 'sendgrid', 'apps-script'];
  return order.find((p) => isProviderConfigured(p)) ?? null;
}

/** Returns true when the selected (or any fallback) email service credentials are configured. */
export function isEmailServiceConfigured(): boolean {
  const provider = resolveProvider();
  return provider !== null && isProviderConfigured(provider);
}

/** Sends a transactional email via Apps Script, Brevo, Resend, or SendGrid. */
export async function sendTransactionalEmail({ to, subject, html, text }: EmailMessage): Promise<void> {
  const safeTo = sanitizeHeaderValue(to, 'recipient');
  if (!SIMPLE_EMAIL_REGEX.test(safeTo)) {
    throw new Error('Invalid recipient email address.');
  }
  const safeSubject = sanitizeHeaderValue(subject, 'subject');
  const plainText = (text ?? htmlToText(html)).replace(/\0/g, '');

  const explicitProvider = Deno.env.get('EMAIL_PROVIDER')?.trim().toLowerCase();
  const provider = resolveProvider();
  if (!provider) {
    if (explicitProvider) {
      throw new Error(`Unsupported EMAIL_PROVIDER "${explicitProvider}".`);
    }
    throw new Error(
      'Email settings are missing (configure EMAIL_PROVIDER=apps-script with APPS_SCRIPT_URL + APPS_SCRIPT_SECRET, ' +
        'or BREVO_API_KEY + BREVO_FROM_EMAIL, RESEND_API_KEY + RESEND_FROM_EMAIL, or SENDGRID_API_KEY + SENDGRID_FROM_EMAIL).',
    );
  }

  if (provider === 'apps-script') {
    const appsScriptUrl = Deno.env.get('APPS_SCRIPT_URL')?.trim();
    const appsScriptSecret = Deno.env.get('APPS_SCRIPT_SECRET')?.trim();
    if (!appsScriptUrl || !appsScriptSecret) {
      throw new Error('APPS_SCRIPT_URL or APPS_SCRIPT_SECRET is not configured.');
    }

    const response = await fetch(appsScriptUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        secret: appsScriptSecret,
        to: safeTo,
        subject: safeSubject,
        text: plainText,
      }),
    });

    if (!response.ok) {
      console.error('Apps Script email failed:', response.status, await response.text());
      throw new Error(`Apps Script rejected the email (${response.status}).`);
    }

    let result: { ok?: boolean; error?: string } | null = null;
    try {
      result = await response.json();
    } catch {
      throw new Error('Apps Script returned a non-JSON response.');
    }

    if (!result || result.ok !== true) {
      throw new Error(
        result?.error
          ? `Apps Script email failed: ${result.error}`
          : 'Apps Script email failed (missing ok: true).',
      );
    }
    return;
  }

  if (provider === 'brevo') {
    const brevoKey = Deno.env.get('BREVO_API_KEY')?.trim();
    const brevoFromRaw = Deno.env.get('BREVO_FROM_EMAIL')?.trim();
    if (!brevoKey || !brevoFromRaw) {
      throw new Error('BREVO_API_KEY or BREVO_FROM_EMAIL is not configured.');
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
        to: [{ email: safeTo }],
        subject: safeSubject,
        htmlContent: html,
      }),
    });

    if (!response.ok) {
      console.error('Brevo email failed:', response.status, await response.text());
      throw new Error(`Brevo rejected the email (${response.status}).`);
    }
    return;
  }

  if (provider === 'resend') {
    const resendKey = Deno.env.get('RESEND_API_KEY')?.trim();
    const resendFrom = Deno.env.get('RESEND_FROM_EMAIL')?.trim();
    if (!resendKey || !resendFrom) {
      throw new Error('RESEND_API_KEY or RESEND_FROM_EMAIL is not configured.');
    }
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: resendFrom, to: [safeTo], subject: safeSubject, html }),
    });

    if (!response.ok) {
      console.error('Resend email failed:', response.status, await response.text());
      throw new Error(`Resend rejected the email (${response.status}).`);
    }
    return;
  }

  const sendgridKey = Deno.env.get('SENDGRID_API_KEY')?.trim();
  const sendgridFrom = Deno.env.get('SENDGRID_FROM_EMAIL')?.trim();
  if (!sendgridKey || !sendgridFrom) {
    throw new Error('SENDGRID_API_KEY or SENDGRID_FROM_EMAIL is not configured.');
  }
  const sender = parseSender(sendgridFrom, 'SFC Portal');
  const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sendgridKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: safeTo }], subject: safeSubject }],
      from: { email: sender.email, name: sender.name },
      content: [{ type: 'text/html', value: html }],
    }),
  });

  if (!response.ok) {
    console.error('SendGrid email failed:', response.status, await response.text());
    throw new Error(`SendGrid rejected the email (${response.status}).`);
  }
}
