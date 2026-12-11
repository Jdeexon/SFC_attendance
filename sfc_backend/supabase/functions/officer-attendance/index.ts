import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {
  parseJsonObject,
  requireAuthenticatedRole,
  STUDENT_ID_REGEX,
  UUID_REGEX,
} from '../_shared/auth.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { sha256Hex } from '../_shared/crypto.ts';

interface CheckInRequest {
  eventId?: string;
  method?: 'qr' | 'manual';
  qrToken?: string;
  studentNumber?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method !== 'GET' && req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    const access = await requireAuthenticatedRole(
      req,
      ['sfc_officer'],
      'Active SFC Officer permission required.',
    );
    if (access instanceof Response) return access;
    const { admin, profile: officerProfile } = access;
    const officerId = officerProfile.id;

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

    const body = await parseJsonObject<CheckInRequest>(req);
    if (body instanceof Response) return body;

    const eventId = typeof body.eventId === 'string' ? body.eventId.trim() : '';
    const method = body.method;
    if (!UUID_REGEX.test(eventId) || (method !== 'qr' && method !== 'manual')) {
      return jsonResponse(req, { error: 'Choose a published event and a valid attendance method.' }, 400);
    }
    const { data: event, error: eventError } = await admin.from('events')
      .select('id, title, status').eq('id', eventId).eq('status', 'published').maybeSingle();
    if (eventError) throw eventError;
    if (!event) return jsonResponse(req, { error: 'Published event not found.' }, 404);

    let student: {
      id: string;
      profile_id: string;
      student_number: string;
      approval_status: string;
      church_id: string;
    } | null = null;

    if (method === 'qr') {
      const qrToken = typeof body.qrToken === 'string' ? body.qrToken.trim() : '';
      if (qrToken.length < 20 || qrToken.length > 256) {
        return jsonResponse(req, { error: 'The scanned QR code is invalid.' }, 400);
      }
      const { data: credential, error } = await admin.from('qr_credentials')
        .select('student_id').eq('token_hash', await sha256Hex(qrToken)).eq('status', 'active').maybeSingle();
      if (error) throw error;
      if (!credential) return jsonResponse(req, { error: 'QR pass is invalid or revoked.' }, 404);

      const { data: foundStudent, error: studentError } = await admin.from('students')
        .select('id, profile_id, student_number, approval_status, church_id')
        .eq('id', credential.student_id).eq('approval_status', 'approved').maybeSingle();
      if (studentError) throw studentError;
      student = foundStudent;
    } else {
      const studentNumber = typeof body.studentNumber === 'string' ? body.studentNumber.trim().toUpperCase() : '';
      if (!STUDENT_ID_REGEX.test(studentNumber)) {
        return jsonResponse(req, { error: 'Enter a valid Student ID.' }, 400);
      }
      const { data: foundStudent, error: studentError } = await admin.from('students')
        .select('id, profile_id, student_number, approval_status, church_id')
        .eq('student_number', studentNumber).eq('approval_status', 'approved').maybeSingle();
      if (studentError) throw studentError;
      student = foundStudent;
    }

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
