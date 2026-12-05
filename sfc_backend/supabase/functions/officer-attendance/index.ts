import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { sha256Hex } from '../_shared/crypto.ts';
import { createAdminClient, createAnonClient } from '../_shared/supabase.ts';

interface CheckInRequest {
  eventId?: string;
  method?: 'qr' | 'manual';
  qrToken?: string;
  studentNumber?: string;
}

type OfficerAccessResult = Response | {
  admin: ReturnType<typeof createAdminClient>;
  officerId: string;
};

async function authenticateOfficer(req: Request): Promise<OfficerAccessResult> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return jsonResponse(req, { error: 'Authentication required.' }, 401);
  const caller = createAnonClient(authHeader);
  const { data: { user }, error: authError } = await caller.auth.getUser(authHeader.slice(7).trim());
  if (authError || !user) return jsonResponse(req, { error: 'Invalid or expired authentication token.' }, 401);
  const admin = createAdminClient();
  const { data: profile, error } = await admin.from('profiles')
    .select('id, role, account_status').eq('id', user.id).maybeSingle();
  if (error) throw error;
  if (!profile || profile.role !== 'sfc_officer' || profile.account_status !== 'active') {
    return jsonResponse(req, { error: 'Active SFC Officer permission required.' }, 403);
  }
  return { admin, officerId: profile.id };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method !== 'GET' && req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    const access = await authenticateOfficer(req);
    if (access instanceof Response) return access;
    const { admin, officerId } = access;

    if (req.method === 'GET') {
      const { data, error } = await admin.from('events')
        .select('id, title, starts_at, location')
        .eq('status', 'published').order('starts_at', { ascending: true }).limit(100);
      if (error) throw error;
      return jsonResponse(req, {
        events: (data ?? []).map((event) => ({
          id: event.id, title: event.title, startsAt: event.starts_at, location: event.location,
        })),
      });
    }

    let body: CheckInRequest;
    try { body = await req.json() as CheckInRequest; } catch {
      return jsonResponse(req, { error: 'Invalid JSON request body.' }, 400);
    }
    const eventId = body.eventId?.trim() ?? '';
    const method = body.method;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId)
      || (method !== 'qr' && method !== 'manual')) {
      return jsonResponse(req, { error: 'Choose a published event and a valid attendance method.' }, 400);
    }
    const { data: event, error: eventError } = await admin.from('events')
      .select('id, title, status').eq('id', eventId).eq('status', 'published').maybeSingle();
    if (eventError) throw eventError;
    if (!event) return jsonResponse(req, { error: 'Published event not found.' }, 404);

    let studentId = '';
    if (method === 'qr') {
      const qrToken = body.qrToken?.trim() ?? '';
      if (qrToken.length < 20 || qrToken.length > 256) {
        return jsonResponse(req, { error: 'The scanned QR code is invalid.' }, 400);
      }
      const { data: credential, error } = await admin.from('qr_credentials')
        .select('student_id').eq('token_hash', await sha256Hex(qrToken)).eq('status', 'active').maybeSingle();
      if (error) throw error;
      if (!credential) return jsonResponse(req, { error: 'QR pass is invalid or revoked.' }, 404);
      studentId = credential.student_id;
    } else {
      const studentNumber = body.studentNumber?.trim().toUpperCase() ?? '';
      if (!/^[A-Z0-9]{2,12}-\d{5,}$/.test(studentNumber)) {
        return jsonResponse(req, { error: 'Enter a valid Student ID.' }, 400);
      }
      const { data: student, error } = await admin.from('students')
        .select('id').eq('student_number', studentNumber).eq('approval_status', 'approved').maybeSingle();
      if (error) throw error;
      if (!student) return jsonResponse(req, { error: 'An active approved student was not found.' }, 404);
      studentId = student.id;
    }

    const { data: student, error: studentError } = await admin.from('students')
      .select('id, profile_id, student_number, approval_status, church_id')
      .eq('id', studentId).eq('approval_status', 'approved').maybeSingle();
    if (studentError) throw studentError;
    if (!student) return jsonResponse(req, { error: 'An active approved student was not found.' }, 404);
    const { data: profile, error: profileError } = await admin.from('profiles')
      .select('full_name, role, account_status').eq('id', student.profile_id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.role !== 'student' || profile.account_status !== 'active') {
      return jsonResponse(req, { error: 'Student account is not active.' }, 403);
    }
    const { data: church, error: churchError } = await admin.from('churches')
      .select('name').eq('id', student.church_id).maybeSingle();
    if (churchError) throw churchError;

    const { data: previous, error: previousError } = await admin.from('attendance')
      .select('id, checked_in_at').eq('event_id', eventId).eq('student_id', student.id)
      .eq('status', 'present').maybeSingle();
    if (previousError) throw previousError;
    if (previous) {
      return jsonResponse(req, {
        status: 'already_present',
        student: { fullName: profile.full_name, studentNumber: student.student_number, churchName: church?.name ?? '' },
        eventTitle: event.title,
        checkedInAt: previous.checked_in_at,
      });
    }

    const { data: record, error: insertError } = await admin.from('attendance')
      .insert({
        event_id: eventId,
        student_id: student.id,
        checker_id: officerId,
        method,
        status: 'present',
      })
      .select('id, checked_in_at')
      .single();
    if (insertError?.code === '23505') {
      return jsonResponse(req, { error: 'This student is already recorded for this event.' }, 409);
    }
    if (insertError || !record) throw insertError ?? new Error('Attendance record was not created.');

    const { error: auditError } = await admin.from('audit_logs').insert({
      actor_id: officerId,
      action: 'attendance_recorded',
      entity_type: 'attendance',
      entity_id: record.id,
      metadata: { event_id: eventId, student_id: student.id, method },
    });
    if (auditError) console.error('Attendance audit insert failed:', auditError);

    return jsonResponse(req, {
      status: 'present',
      student: { fullName: profile.full_name, studentNumber: student.student_number, churchName: church?.name ?? '' },
      eventTitle: event.title,
      checkedInAt: record.checked_in_at,
    });
  } catch (error) {
    console.error('officer-attendance error:', error);
    return jsonResponse(req, { error: 'Could not record attendance. Check the event and try again.' }, 500);
  }
});
