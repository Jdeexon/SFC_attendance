import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { EMAIL_REGEX, parseJsonObject, UUID_REGEX, validatePassword } from '../_shared/auth.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { encryptQrToken, generateOpaqueQrToken, sha256Hex } from '../_shared/crypto.ts';
import { isEmailServiceConfigured, sendTransactionalEmail } from '../_shared/email.ts';
import { createAdminClient } from '../_shared/supabase.ts';

interface RegisterStudentRequest {
  fullName?: string;
  email?: string;
  password?: string;
  churchId?: string;
  branchConfirmed?: boolean;
  privacyConsent?: boolean;
}

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function sanitizePlainText(value: string): string {
  return value.replace(/[\r\n\0]+/g, ' ').trim();
}

async function emailStudentId(to: string, fullName: string, studentNumber: string, churchName: string) {
  const safeName = sanitizePlainText(fullName);
  const safeChurch = sanitizePlainText(churchName);
  const safeStudentNumber = sanitizePlainText(studentNumber);

  await sendTransactionalEmail({
    to,
    subject: 'Your SFC Student ID: ' + safeStudentNumber,
    text: `Welcome to Students for Christ\n\nHi ${safeName},\n\n`
      + `Your registration for ${safeChurch} is complete.\n\n`
      + `Your permanent Student ID is: ${safeStudentNumber}\n\n`
      + 'Sign in to the SFC portal with this Student ID and the password you chose during registration.',
    html: '<div style="font-family:sans-serif;color:#0b162c;line-height:1.6">'
      + '<h2>Welcome to Students for Christ</h2><p>Hi ' + escapeHtml(safeName) + ',</p>'
      + '<p>Your registration for ' + escapeHtml(safeChurch) + ' is complete.</p>'
      + '<p>Your permanent Student ID is:</p><p style="font-size:22px;font-weight:bold">'
      + escapeHtml(safeStudentNumber) + '</p>'
      + '<p>Sign in to the SFC portal with this Student ID and the password you chose during registration.</p></div>',
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method !== 'POST') return jsonResponse(req, { error: 'Method not allowed.' }, 405);

  const body = await parseJsonObject<RegisterStudentRequest>(req);
  if (body instanceof Response) return body;

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const churchId = typeof body.churchId === 'string' ? body.churchId.trim() : '';

  if (fullName.length < 2 || fullName.length > 120) {
    return jsonResponse(req, { error: 'Full name must be between 2 and 120 characters.' }, 400);
  }
  if (/[\r\n\0]/.test(fullName)) {
    return jsonResponse(req, { error: 'Full name contains invalid characters.' }, 400);
  }
  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    return jsonResponse(req, { error: 'Enter a valid email address.' }, 400);
  }
  const passwordError = validatePassword(password);
  if (passwordError) return jsonResponse(req, { error: passwordError }, 400);
  if (!UUID_REGEX.test(churchId)) return jsonResponse(req, { error: 'Please select a valid church branch.' }, 400);
  if (body.branchConfirmed !== true) {
    return jsonResponse(req, { error: 'Please confirm your selected church branch before submitting.' }, 400);
  }
  if (body.privacyConsent !== true) {
    return jsonResponse(req, { error: 'You must agree to the Data Privacy Notice to register.' }, 400);
  }

  const qrSecret = Deno.env.get('QR_TOKEN_SECRET');
  if (!qrSecret || qrSecret.length < 16) {
    return jsonResponse(req, { error: 'Student registration email and QR services are not configured.' }, 503);
  }
  if (!isEmailServiceConfigured()) {
    return jsonResponse(req, { error: 'Student ID email service is not configured yet.' }, 503);
  }

  const admin = createAdminClient();
  const { data: church, error: churchError } = await admin.from('churches')
    .select('id, name, branch_code, is_active').eq('id', churchId).maybeSingle();
  if (churchError) {
    console.error('Church lookup failed:', churchError);
    return jsonResponse(req, { error: 'Unable to validate church branch.' }, 500);
  }
  if (!church || !church.is_active) {
    return jsonResponse(req, { error: 'Selected church branch is not available.' }, 400);
  }

  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: 'student' },
    user_metadata: { full_name: fullName },
  });
  if (authError || !created.user) {
    const reason = authError?.message.toLowerCase() ?? '';
    if (reason.includes('already') || reason.includes('exists') || reason.includes('registered')) {
      return jsonResponse(req, { error: 'An account with this email address already exists.' }, 409);
    }
    console.error('Student Auth creation failed:', authError);
    return jsonResponse(req, { error: 'Could not create the student account.' }, 400);
  }

  const userId = created.user.id;
  try {
    const { error: profileError } = await admin.from('profiles').insert({
      id: userId, full_name: fullName, role: 'student', account_status: 'active',
    });
    if (profileError) throw profileError;

    const now = new Date().toISOString();
    const { data: student, error: studentError } = await admin.from('students')
      .insert({
        profile_id: userId,
        church_id: church.id,
        approval_status: 'pending',
        privacy_consent_at: now,
        branch_confirmed_at: now,
      })
      .select('id')
      .single();
    if (studentError || !student) throw studentError ?? new Error('Student record was not created.');

    const rawQrToken = generateOpaqueQrToken();
    const [tokenHash, encryptedToken] = await Promise.all([
      sha256Hex(rawQrToken),
      encryptQrToken(rawQrToken, qrSecret),
    ]);
    const { data: issuance, error: issueError } = await admin.rpc('issue_student_id_and_qr', {
      p_student_id: student.id,
      p_token_hash: tokenHash,
      p_encrypted_token: encryptedToken,
    });
    if (issueError) throw issueError;
    const issued = Array.isArray(issuance) ? issuance[0] : issuance;
    if (!issued?.student_number) throw new Error('Student ID allocation did not return a number.');

    const { error: auditError } = await admin.from('audit_logs').insert({
      actor_id: userId,
      action: 'student_registered_and_issued',
      entity_type: 'students',
      entity_id: student.id,
      metadata: { church_id: church.id, branch_code: church.branch_code, student_number: issued.student_number },
    });
    if (auditError) console.error('Student registration audit failed:', auditError);

    let emailSent = true;
    try {
      await emailStudentId(email, fullName, issued.student_number, church.name);
    } catch (emailError) {
      emailSent = false;
      console.error('Student ID email delivery failed:', emailError);
    }

    return jsonResponse(req, {
      status: 'approved',
      studentRecordId: student.id,
      studentNumber: issued.student_number,
      churchName: church.name,
      email,
      emailSent,
      message: emailSent
        ? 'Your Student ID was sent to ' + email + '. Sign in with your Student ID and registration password.'
        : 'Registration complete! We could not send the email right now, so please save your Student ID: ' + issued.student_number,
    }, 201);
  } catch (error) {
    console.error('Automatic student issuance failed:', error);
    await admin.auth.admin.deleteUser(userId);
    return jsonResponse(req, { error: 'Registration could not be completed. Please retry.' }, 503);
  }
});
