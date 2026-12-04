import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient } from '../_shared/supabase.ts';

interface RegisterStudentRequest {
  fullName?: string;
  email?: string;
  password?: string;
  churchId?: string;
  branchConfirmed?: boolean;
  privacyConsent?: boolean;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    const body = (await req.json()) as RegisterStudentRequest;

    const fullName = body.fullName?.trim() ?? '';
    const email = body.email?.trim().toLowerCase() ?? '';
    const password = body.password ?? '';
    const churchId = body.churchId?.trim() ?? '';

    if (fullName.length < 2 || fullName.length > 120) {
      return jsonResponse(req, { error: 'Full name must be between 2 and 120 characters.' }, 400);
    }

    if (!EMAIL_REGEX.test(email)) {
      return jsonResponse(req, { error: 'Please provide a valid email address.' }, 400);
    }

    if (password.length < 8) {
      return jsonResponse(req, { error: 'Password must be at least 8 characters long.' }, 400);
    }

    if (!UUID_REGEX.test(churchId)) {
      return jsonResponse(req, { error: 'Please select a valid church branch.' }, 400);
    }

    if (body.branchConfirmed !== true) {
      return jsonResponse(
        req,
        { error: 'Please confirm your selected church branch before submitting.' },
        400,
      );
    }

    if (body.privacyConsent !== true) {
      return jsonResponse(
        req,
        { error: 'You must agree to the Data Privacy Notice to register.' },
        400,
      );
    }

    const supabaseAdmin = createAdminClient();

    // Ensure church exists and is active
    const { data: church, error: churchError } = await supabaseAdmin
      .from('churches')
      .select('id, name, branch_code, is_active')
      .eq('id', churchId)
      .maybeSingle();

    if (churchError) {
      console.error('Church lookup error:', churchError);
      return jsonResponse(req, { error: 'Unable to validate church branch.' }, 500);
    }

    if (!church || !church.is_active) {
      return jsonResponse(req, { error: 'Selected church branch is not available.' }, 400);
    }

    // Create auth user; role is stored in app_metadata (never user-editable user_metadata)
    const { data: createdAuth, error: createAuthError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: 'student' },
      user_metadata: { full_name: fullName },
    });

    if (createAuthError || !createdAuth.user) {
      const msg = createAuthError?.message?.toLowerCase() ?? '';
      if (msg.includes('already') || msg.includes('exists') || msg.includes('registered')) {
        return jsonResponse(
          req,
          { error: 'An account with this email address already exists.' },
          409,
        );
      }
      console.error('Auth user creation error:', createAuthError);
      return jsonResponse(req, { error: 'Could not create registration account.' }, 400);
    }

    const userId = createdAuth.user.id;
    const nowIso = new Date().toISOString();

    try {
      const { error: profileError } = await supabaseAdmin.from('profiles').insert({
        id: userId,
        full_name: fullName,
        role: 'student',
        account_status: 'active',
      });

      if (profileError) {
        throw profileError;
      }

      const { data: studentRow, error: studentError } = await supabaseAdmin
        .from('students')
        .insert({
          profile_id: userId,
          church_id: church.id,
          approval_status: 'pending',
          privacy_consent_at: nowIso,
          branch_confirmed_at: nowIso,
        })
        .select('id, approval_status, created_at')
        .single();

      if (studentError || !studentRow) {
        throw studentError ?? new Error('Failed to create student record.');
      }

      await supabaseAdmin.from('audit_logs').insert({
        actor_id: userId,
        action: 'student_registered',
        entity_type: 'students',
        entity_id: studentRow.id,
        metadata: {
          church_id: church.id,
          church_name: church.name,
          branch_code: church.branch_code,
        },
      });

      return jsonResponse(
        req,
        {
          status: 'pending',
          studentRecordId: studentRow.id,
          churchName: church.name,
          message:
            'Registration submitted. An SFC administrator will review your request and email your Student ID once approved.',
        },
        201,
      );
    } catch (dbErr) {
      // Roll back Auth user so failed registrations do not leave orphan auth accounts
      await supabaseAdmin.auth.admin.deleteUser(userId);
      console.error('Registration DB rollback:', dbErr);
      return jsonResponse(req, { error: 'Registration failed while saving profile details.' }, 500);
    }
  } catch (err) {
    console.error('Unexpected register-student error:', err);
    return jsonResponse(req, { error: 'Invalid request payload.' }, 400);
  }
});
