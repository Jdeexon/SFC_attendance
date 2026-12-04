import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, createAnonClient } from '../_shared/supabase.ts';

interface LoginStudentRequest {
  studentId?: string;
  password?: string;
}

const STUDENT_ID_REGEX = /^[A-Z0-9]{2,12}-\d{5,}$/;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    const body = (await req.json()) as LoginStudentRequest;
    const studentNumber = body.studentId?.trim().toUpperCase() ?? '';
    const password = body.password ?? '';

    if (!STUDENT_ID_REGEX.test(studentNumber) || !password) {
      return jsonResponse(req, { error: 'Invalid Student ID or password.' }, 401);
    }

    const supabaseAdmin = createAdminClient();

    const { data: student, error: studentError } = await supabaseAdmin
      .from('students')
      .select(`
        id,
        profile_id,
        student_number,
        approval_status,
        church_id,
        churches ( id, name, branch_code )
      `)
      .eq('student_number', studentNumber)
      .maybeSingle();

    if (studentError) {
      console.error('Student lookup error:', studentError);
      return jsonResponse(req, { error: 'Unable to sign in right now. Please try again.' }, 500);
    }

    if (!student || student.approval_status !== 'approved') {
      return jsonResponse(req, { error: 'Invalid Student ID or password.' }, 401);
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, role, account_status')
      .eq('id', student.profile_id)
      .maybeSingle();

    if (profileError || !profile) {
      return jsonResponse(req, { error: 'Invalid Student ID or password.' }, 401);
    }

    if (profile.account_status !== 'active') {
      return jsonResponse(
        req,
        { error: 'Your account is currently disabled. Please contact an SFC administrator.' },
        403,
      );
    }

    const { data: authUserResult, error: authUserError } = await supabaseAdmin.auth.admin.getUserById(
      student.profile_id,
    );

    const email = authUserResult?.user?.email;
    if (authUserError || !email) {
      return jsonResponse(req, { error: 'Invalid Student ID or password.' }, 401);
    }

    // Authenticate with anon client to mint standard Supabase Auth session tokens
    const supabaseAnon = createAnonClient();
    const { data: signInData, error: signInError } = await supabaseAnon.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError || !signInData.session) {
      return jsonResponse(req, { error: 'Invalid Student ID or password.' }, 401);
    }

    return jsonResponse(
      req,
      {
        session: {
          access_token: signInData.session.access_token,
          refresh_token: signInData.session.refresh_token,
          expires_in: signInData.session.expires_in,
          expires_at: signInData.session.expires_at,
          token_type: signInData.session.token_type,
        },
        profile: {
          id: profile.id,
          fullName: profile.full_name,
          role: profile.role,
          accountStatus: profile.account_status,
        },
        student: {
          id: student.id,
          studentNumber: student.student_number,
          approvalStatus: student.approval_status,
          church: student.churches,
        },
      },
      200,
    );
  } catch (err) {
    console.error('Unexpected login-student error:', err);
    return jsonResponse(req, { error: 'Invalid request payload.' }, 400);
  }
});
