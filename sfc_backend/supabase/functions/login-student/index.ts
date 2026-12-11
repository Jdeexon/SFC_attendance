import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { parseJsonObject, PASSWORD_MAX_LENGTH, STUDENT_ID_REGEX } from '../_shared/auth.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, createAnonClient } from '../_shared/supabase.ts';

interface LoginStudentRequest {
  studentId?: string;
  password?: string;
}

function tooManyAttemptsResponse(req: Request, retryAfterSeconds: number): Response {
  return new Response(JSON.stringify({
    error: 'Sign-in is temporarily throttled. Please try again later.',
    retryAfterSeconds,
  }), {
    status: 429,
    headers: {
      ...getCorsHeaders(req),
      'Content-Type': 'application/json',
      'Retry-After': String(retryAfterSeconds),
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  const body = await parseJsonObject<LoginStudentRequest>(req);
  if (body instanceof Response) return body;

  const studentNumber = typeof body.studentId === 'string' ? body.studentId.trim().toUpperCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!STUDENT_ID_REGEX.test(studentNumber) || !password || password.length > PASSWORD_MAX_LENGTH) {
    return jsonResponse(req, { error: 'Invalid Student ID or password.' }, 401);
  }

  try {
    const supabaseAdmin = createAdminClient();

    // Enforce the 4-attempt rate limit before looking up student/account state
    // so invalid Student IDs cannot bypass throttling or be enumerated.
    const { data: lockRows, error: lockError } = await supabaseAdmin.rpc('begin_student_login_attempt', {
      p_student_number: studentNumber,
    });
    if (lockError) throw lockError;
    const lockStatus = Array.isArray(lockRows) ? lockRows[0] : lockRows;
    if (!lockStatus) throw new Error('Student login rate-limit status was not returned.');
    if (lockStatus.is_locked) {
      return tooManyAttemptsResponse(req, lockStatus.retry_after_seconds);
    }

    const recordFailure = async () => {
      const { error } = await supabaseAdmin.rpc('record_student_login_failure', {
        p_student_number: studentNumber,
      });
      if (error) throw error;
    };

    const releaseAttempt = async () => {
      const { error } = await supabaseAdmin.rpc('release_student_login_attempt', {
        p_student_number: studentNumber,
      });
      if (error) throw error;
    };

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
      await releaseAttempt();
      console.error('Student lookup error:', studentError);
      return jsonResponse(req, { error: 'Unable to sign in right now. Please try again.' }, 500);
    }

    if (!student || student.approval_status !== 'approved') {
      await recordFailure();
      return jsonResponse(req, { error: 'Invalid Student ID or password.' }, 401);
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, role, account_status')
      .eq('id', student.profile_id)
      .maybeSingle();

    if (profileError) {
      await releaseAttempt();
      console.error('Student profile lookup error:', profileError);
      return jsonResponse(req, { error: 'Unable to sign in right now. Please try again.' }, 500);
    }

    if (!profile || profile.role !== 'student') {
      await recordFailure();
      return jsonResponse(req, { error: 'Invalid Student ID or password.' }, 401);
    }

    const { data: authUserResult, error: authUserError } = await supabaseAdmin.auth.admin.getUserById(
      student.profile_id,
    );

    if (authUserError) {
      await releaseAttempt();
      throw authUserError;
    }
    const email = authUserResult.user?.email;
    if (!email) {
      await recordFailure();
      return jsonResponse(req, { error: 'Invalid Student ID or password.' }, 401);
    }

    // Authenticate with anon client to mint standard Supabase Auth session tokens
    const supabaseAnon = createAnonClient();
    const signInResult = await supabaseAnon.auth.signInWithPassword({ email, password }).catch(async (error) => {
      await releaseAttempt();
      throw error;
    });
    const { data: signInData, error: signInError } = signInResult;

    if (signInError?.status === 400 || signInError?.status === 401) {
      await recordFailure();
      return jsonResponse(req, { error: 'Invalid Student ID or password.' }, 401);
    }
    if (signInError?.status === 429) {
      await releaseAttempt();
      return jsonResponse(req, { error: 'Too many sign-in requests. Please retry shortly.' }, 429);
    }
    if (signInError) {
      await releaseAttempt();
      console.error('Student password verification failed:', signInError);
      return jsonResponse(req, { error: 'Unable to sign in right now. Please try again.' }, 503);
    }
    if (!signInData.session) {
      await releaseAttempt();
      throw new Error('Student Auth did not return a session.');
    }

    const { error: clearAttemptsError } = await supabaseAdmin.rpc('clear_student_login_failures', {
      p_student_number: studentNumber,
    });
    if (clearAttemptsError) throw clearAttemptsError;

    // Check account status only after verifying the password so disabled accounts cannot be enumerated.
    if (profile.account_status !== 'active') {
      return jsonResponse(
        req,
        { error: 'Your account is currently disabled. Please contact an SFC administrator.' },
        403,
      );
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
    return jsonResponse(req, { error: 'Unable to sign in right now. Please try again.' }, 500);
  }
});
