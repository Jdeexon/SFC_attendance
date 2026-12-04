import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { encryptQrToken, generateOpaqueQrToken, sha256Hex } from '../_shared/crypto.ts';
import { createAdminClient, createAnonClient } from '../_shared/supabase.ts';

interface ApproveStudentRequest {
  studentId?: string;
  decision?: 'approve' | 'reject';
  rejectionReason?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function sendApprovalEmail(params: {
  to: string;
  fullName: string;
  studentNumber: string;
  churchName: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  if (!apiKey) {
    return { sent: false, reason: 'RESEND_API_KEY is not configured.' };
  }

  const from = Deno.env.get('RESEND_FROM_EMAIL') ?? 'SFC Portal <onboarding@resend.dev>';
  const safeName = escapeHtml(params.fullName);
  const safeNumber = escapeHtml(params.studentNumber);
  const safeChurch = escapeHtml(params.churchName);

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [params.to],
      subject: `Your SFC Registration is Approved — Student ID: ${params.studentNumber}`,
      html: `
        <div style="font-family: sans-serif; color: #0b162c; line-height: 1.6;">
          <h2>Welcome to Students for Christ (SFC)</h2>
          <p>Hi ${safeName},</p>
          <p>Your registration for <strong>${safeChurch}</strong> has been approved.</p>
          <p>Your permanent SFC Student ID is:</p>
          <p style="font-size: 20px; font-weight: bold; letter-spacing: 0.08em; color: #0b162c;">
            ${safeNumber}
          </p>
          <p>You can now sign in on the SFC Student Portal using your Student ID and the password you set during registration to access your permanent QR code.</p>
        </div>
      `,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error('Resend API error:', response.status, errText);
    return { sent: false, reason: `Email provider returned HTTP ${response.status}.` };
  }

  return { sent: true };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return jsonResponse(req, { error: 'Authentication required.' }, 401);
    }

    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const supabaseCaller = createAnonClient(authHeader);
    const {
      data: { user: callerUser },
      error: callerAuthError,
    } = await supabaseCaller.auth.getUser(token);

    if (callerAuthError || !callerUser) {
      return jsonResponse(req, { error: 'Invalid or expired authentication token.' }, 401);
    }

    const supabaseAdmin = createAdminClient();

    const { data: callerProfile, error: callerProfileError } = await supabaseAdmin
      .from('profiles')
      .select('id, role, account_status')
      .eq('id', callerUser.id)
      .maybeSingle();

    if (
      callerProfileError ||
      !callerProfile ||
      callerProfile.role !== 'system_admin' ||
      callerProfile.account_status !== 'active'
    ) {
      return jsonResponse(req, { error: 'System Administrator permission required.' }, 403);
    }

    const body = (await req.json()) as ApproveStudentRequest;
    const studentId = body.studentId?.trim() ?? '';
    const decision = body.decision;

    if (!UUID_REGEX.test(studentId)) {
      return jsonResponse(req, { error: 'Valid studentId (UUID) is required.' }, 400);
    }

    if (decision !== 'approve' && decision !== 'reject') {
      return jsonResponse(req, { error: 'decision must be "approve" or "reject".' }, 400);
    }

    if (decision === 'reject') {
      const reason = body.rejectionReason?.trim() ?? null;
      const { data: existing, error: lookupError } = await supabaseAdmin
        .from('students')
        .select('id, approval_status')
        .eq('id', studentId)
        .maybeSingle();

      if (lookupError) {
        return jsonResponse(req, { error: 'Unable to look up student registration.' }, 500);
      }
      if (!existing) {
        return jsonResponse(req, { error: 'Student registration not found.' }, 404);
      }
      if (existing.approval_status !== 'pending') {
        return jsonResponse(
          req,
          { error: `Student registration is already ${existing.approval_status}.` },
          409,
        );
      }

      const { error: rejectError } = await supabaseAdmin
        .from('students')
        .update({
          approval_status: 'rejected',
          rejection_reason: reason,
        })
        .eq('id', studentId)
        .eq('approval_status', 'pending');

      if (rejectError) {
        console.error('Rejection update error:', rejectError);
        return jsonResponse(req, { error: 'Could not reject registration.' }, 500);
      }

      await supabaseAdmin.from('audit_logs').insert({
        actor_id: callerUser.id,
        action: 'student_rejected',
        entity_type: 'students',
        entity_id: studentId,
        metadata: { rejection_reason: reason },
      });

      return jsonResponse(req, { status: 'rejected', studentId }, 200);
    }

    // Approval path: issue opaque QR token and allocate Student ID atomically
    const qrSecret = Deno.env.get('QR_TOKEN_SECRET');
    if (!qrSecret || qrSecret.length < 16) {
      return jsonResponse(
        req,
        { error: 'Server configuration error: QR_TOKEN_SECRET is not set.' },
        500,
      );
    }

    const rawQrToken = generateOpaqueQrToken();
    const tokenHash = await sha256Hex(rawQrToken);
    const encryptedToken = await encryptQrToken(rawQrToken, qrSecret);

    const { data: approvedRows, error: rpcError } = await supabaseAdmin.rpc(
      'approve_student_and_issue_qr',
      {
        p_student_id: studentId,
        p_admin_profile_id: callerUser.id,
        p_token_hash: tokenHash,
        p_encrypted_token: encryptedToken,
      },
    );

    if (rpcError) {
      const msg = rpcError.message ?? '';
      if (msg.includes('already')) {
        return jsonResponse(req, { error: msg }, 409);
      }
      if (msg.includes('not found')) {
        return jsonResponse(req, { error: msg }, 404);
      }
      console.error('approve_student_and_issue_qr RPC error:', rpcError);
      return jsonResponse(req, { error: 'Failed to approve student registration.' }, 500);
    }

    const approved = Array.isArray(approvedRows) ? approvedRows[0] : approvedRows;
    if (!approved) {
      return jsonResponse(req, { error: 'Approval completed without record payload.' }, 500);
    }

    const { data: authUserData } = await supabaseAdmin.auth.admin.getUserById(approved.profile_id);
    const studentEmail = authUserData?.user?.email;

    let emailResult: { sent: boolean; reason?: string } = {
      sent: false,
      reason: 'Student email not found.',
    };

    if (studentEmail) {
      emailResult = await sendApprovalEmail({
        to: studentEmail,
        fullName: approved.full_name,
        studentNumber: approved.student_number,
        churchName: approved.church_name,
      });
    }

    return jsonResponse(
      req,
      {
        status: 'approved',
        studentId: approved.student_id,
        studentNumber: approved.student_number,
        churchName: approved.church_name,
        branchCode: approved.branch_code,
        approvedAt: approved.approved_at,
        emailSent: emailResult.sent,
        emailNote: emailResult.reason ?? null,
      },
      200,
    );
  } catch (err) {
    console.error('Unexpected approve-student error:', err);
    return jsonResponse(req, { error: 'Invalid request payload.' }, 400);
  }
});
