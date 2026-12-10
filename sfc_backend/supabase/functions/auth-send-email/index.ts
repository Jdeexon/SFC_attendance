import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0';
import { createAdminClient } from '../_shared/supabase.ts';

interface AuthEmailHookPayload {
  user: { id: string; email: string; new_email?: string };
  email_data: {
    token: string;
    token_hash: string;
    token_new?: string;
    token_hash_new?: string;
    redirect_to: string;
    email_action_type: string;
  };
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function makeConfirmationUrl(tokenHash: string, action: string, redirectTo: string): string {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  if (!supabaseUrl) throw new Error('Missing SUPABASE_URL.');
  const url = new URL('/auth/v1/verify', supabaseUrl);
  url.searchParams.set('token', tokenHash);
  url.searchParams.set('type', action);
  url.searchParams.set('redirect_to', redirectTo);
  return url.toString();
}

async function sendEmail(to: string, subject: string, heading: string, message: string, link?: string, code?: string) {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('RESEND_FROM_EMAIL');
  if (!apiKey || !from) throw new Error('Resend email settings are missing.');

  const safeLink = link ? escapeHtml(link) : '';
  const safeCode = code ? escapeHtml(code) : '';
  const html = `<div style="font-family:Arial,sans-serif;color:#0b162c;line-height:1.6"><h2>${heading}</h2><p>${message}</p>${link ? `<p><a href="${safeLink}" style="display:inline-block;padding:12px 18px;background:#0b162c;color:#fff;text-decoration:none">${heading}</a></p>` : ''}${code ? `<p style="font-size:24px;font-weight:bold;letter-spacing:0.15em">${safeCode}</p>` : ''}<p>If you did not request this, you can ignore this email.</p></div>`;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  if (!response.ok) throw new Error(`Resend rejected the auth email (${response.status}).`);
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('Method not allowed.', { status: 405 });

  const hookSecret = Deno.env.get('SEND_EMAIL_HOOK_SECRET');
  if (!hookSecret) return new Response('Email hook is not configured.', { status: 500 });

  let payload: AuthEmailHookPayload;
  try {
    const body = await req.text();
    const secret = hookSecret.replace(/^v1,whsec_/, '');
    const webhook = new Webhook(secret);
    payload = webhook.verify(body, Object.fromEntries(req.headers)) as AuthEmailHookPayload;
  } catch {
    return new Response('Invalid Auth hook signature.', { status: 401 });
  }

  const { user, email_data: emailData } = payload;
  if (!user?.id || !user.email || !emailData?.email_action_type) {
    return new Response('Invalid Auth email payload.', { status: 400 });
  }

  let resetSlotClaimed = false;
  const admin = createAdminClient();
  if (emailData.email_action_type === 'recovery') {
    const { data: allowed, error } = await admin.rpc('claim_password_reset_request', { p_user_id: user.id });
    if (error) {
      console.error('Password reset cooldown check failed:', error);
      return new Response(JSON.stringify({ error: { http_code: 500, message: 'Could not process auth email.' } }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (allowed !== true) {
      // A successful empty hook response suppresses delivery but keeps Auth's public response generic.
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    resetSlotClaimed = true;
  }

  try {
    const action = emailData.email_action_type;
    if (action === 'email_change' && emailData.token_hash_new && emailData.token_new && user.new_email) {
      await sendEmail(
        user.email,
        'Confirm your SFC email change',
        'Confirm email change',
        'Use the button below to confirm this change from your current email address.',
        makeConfirmationUrl(emailData.token_hash_new, action, emailData.redirect_to),
      );
      await sendEmail(
        user.new_email,
        'Confirm your SFC email change',
        'Confirm email change',
        'Use the button below to confirm this new email address.',
        makeConfirmationUrl(emailData.token_hash, action, emailData.redirect_to),
      );
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    const link = emailData.token_hash
      ? makeConfirmationUrl(emailData.token_hash, action, emailData.redirect_to)
      : undefined;
    const templates: Record<string, { subject: string; heading: string; message: string }> = {
      signup: { subject: 'Confirm your SFC email', heading: 'Confirm your email', message: 'Use the button below to confirm your email address.' },
      invite: { subject: 'Your SFC account invitation', heading: 'Accept invitation', message: 'Use the button below to continue to your SFC account.' },
      magiclink: { subject: 'Your SFC sign-in link', heading: 'Sign in to SFC', message: 'Use the button below to sign in. This link can only be used once.' },
      recovery: { subject: 'Reset your SFC password', heading: 'Reset password', message: 'Use the button below to choose a new password for your SFC account.' },
      email_change: { subject: 'Confirm your SFC email change', heading: 'Confirm email change', message: 'Use the button below to confirm this email change.' },
      email: { subject: 'Confirm your SFC email', heading: 'Confirm your email', message: 'Use the button below to confirm your email address.' },
      reauthentication: { subject: 'Your SFC verification code', heading: 'Verify your identity', message: 'Enter this verification code to continue.' },
      password_changed_notification: { subject: 'Your SFC password was changed', heading: 'Password changed', message: 'Your SFC account password was changed. If this was not you, contact your System Administrator.' },
      email_changed_notification: { subject: 'Your SFC email was changed', heading: 'Email changed', message: 'Your SFC account email address was changed.' },
      phone_changed_notification: { subject: 'Your SFC phone number was changed', heading: 'Phone number changed', message: 'Your SFC account phone number was changed.' },
      identity_linked_notification: { subject: 'An identity was linked to your SFC account', heading: 'Identity linked', message: 'A new sign-in identity was linked to your SFC account.' },
      identity_unlinked_notification: { subject: 'An identity was removed from your SFC account', heading: 'Identity removed', message: 'A sign-in identity was removed from your SFC account.' },
      mfa_factor_enrolled_notification: { subject: 'Multi-factor authentication enabled', heading: 'Security setting changed', message: 'A multi-factor authentication method was added to your SFC account.' },
      mfa_factor_unenrolled_notification: { subject: 'Multi-factor authentication removed', heading: 'Security setting changed', message: 'A multi-factor authentication method was removed from your SFC account.' },
    };
    const template = templates[action];
    if (!template) throw new Error(`Unsupported Auth email action: ${action}`);
    await sendEmail(user.email, template.subject, template.heading, template.message, link,
      action === 'reauthentication' ? emailData.token : undefined);
  } catch (error) {
    console.error('Resend Auth email failed:', error);
    if (resetSlotClaimed) {
      const { error: releaseError } = await admin.rpc('release_password_reset_request', { p_user_id: user.id });
      if (releaseError) console.error('Could not release failed password reset cooldown:', releaseError);
    }
    return new Response(JSON.stringify({ error: { http_code: 500, message: 'Could not send auth email.' } }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
});
