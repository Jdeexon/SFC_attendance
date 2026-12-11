import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { parseJsonObject, requireAuthenticatedRole } from '../_shared/auth.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { decryptQrToken } from '../_shared/crypto.ts';

const OPTIONAL_FIELDS = {
  phoneNumber: 'phone_number',
  birthdate: 'birthdate',
  schoolName: 'school_name',
  yearLevel: 'year_level',
  emergencyContactName: 'emergency_contact_name',
  emergencyContactPhone: 'emergency_contact_phone',
  lifeVerse: 'life_verse',
} as const;

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method !== 'GET' && req.method !== 'PATCH') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    const access = await requireAuthenticatedRole(
      req,
      ['student'],
      'Active student account required.',
    );
    if (access instanceof Response) return access;
    const { admin, user, profile } = access;

    const studentSelect =
      'id, profile_id, student_number, approval_status, approved_at, phone_number, birthdate, school_name, year_level, emergency_contact_name, emergency_contact_phone, life_verse, church:churches(id, name, branch_code)';

    const { data: initialStudent, error: studentError } = await admin
      .from('students')
      .select(studentSelect)
      .eq('profile_id', user.id).maybeSingle();
    if (studentError) throw studentError;
    if (!initialStudent || initialStudent.approval_status !== 'approved') {
      return jsonResponse(req, { error: 'Approved student account required.' }, 403);
    }

    let student = initialStudent;

    if (req.method === 'PATCH') {
      const body = await parseJsonObject<Record<string, unknown>>(req);
      if (body instanceof Response) return body;

      const updates: Record<string, string | null> = {};
      for (const [apiField, dbField] of Object.entries(OPTIONAL_FIELDS)) {
        const value = body[apiField];
        if (value === undefined) continue;
        if (value !== null && typeof value !== 'string') {
          return jsonResponse(req, { error: `Invalid value for ${apiField}.` }, 400);
        }
        const trimmed = typeof value === 'string' ? value.trim() : null;
        if (trimmed && trimmed.length > 500) return jsonResponse(req, { error: `${apiField} is too long.` }, 400);
        if (apiField === 'birthdate' && trimmed && !isValidIsoDate(trimmed)) {
          return jsonResponse(req, { error: 'Enter a valid birthdate (YYYY-MM-DD).' }, 400);
        }
        updates[dbField] = trimmed || null;
      }

      if (Object.keys(updates).length > 0) {
        const { data: updatedStudent, error } = await admin
          .from('students')
          .update(updates)
          .eq('id', student.id)
          .eq('profile_id', user.id)
          .eq('approval_status', 'approved')
          .select(studentSelect)
          .single();
        if (error) throw error;
        student = updatedStudent;
      }
    }

    const { data: qr, error: qrError } = await admin.from('qr_credentials')
      .select('encrypted_token').eq('student_id', student.id).eq('status', 'active').maybeSingle();
    if (qrError) throw qrError;
    const qrSecret = Deno.env.get('QR_TOKEN_SECRET');
    if (qr && !qrSecret) throw new Error('QR_TOKEN_SECRET is not configured.');

    const [eventsResult, attendanceResult] = await Promise.all([
      admin.from('events').select('id, title, description, category, starts_at, ends_at, location')
        .eq('status', 'published').order('updated_at', { ascending: false }).limit(100),
      admin.from('attendance')
        .select('id, checked_in_at, method, status, event:events(title, category)')
        .eq('student_id', student.id).eq('status', 'present')
        .order('checked_in_at', { ascending: false }),
    ]);
    if (eventsResult.error) throw eventsResult.error;
    if (attendanceResult.error) throw attendanceResult.error;

    const formatDate = (value: string) => new Intl.DateTimeFormat('en-US', {
      weekday: 'long', month: 'short', day: 'numeric', year: 'numeric',
    }).format(new Date(value));
    const formatTime = (value: string) => new Intl.DateTimeFormat('en-US', {
      hour: 'numeric', minute: '2-digit',
    }).format(new Date(value));
    const upcomingEvents = (eventsResult.data ?? []).map((event) => ({
      id: event.id,
      title: event.title,
      description: event.description,
      category: event.category,
      dateLabel: formatDate(event.starts_at),
      timeLabel: event.ends_at ? `${formatTime(event.starts_at)} – ${formatTime(event.ends_at)}` : formatTime(event.starts_at),
      location: event.location,
    }));
    const attendanceHistory = (attendanceResult.data ?? []).map((record) => {
      const event = Array.isArray(record.event) ? record.event[0] : record.event;
      return {
        id: record.id,
        eventName: event?.title ?? 'SFC Gathering',
        date: formatDate(record.checked_in_at),
        category: event?.category ?? 'Fellowship',
        status: 'Checked in',
        checkInTime: formatTime(record.checked_in_at),
        method: record.method,
      };
    });

    return jsonResponse(req, {
      profile: { id: profile.id, fullName: profile.full_name, role: profile.role },
      student: {
        id: student.id,
        studentNumber: student.student_number,
        approvalStatus: student.approval_status,
        approvedAt: student.approved_at,
        phoneNumber: student.phone_number,
        birthdate: student.birthdate,
        schoolName: student.school_name,
        yearLevel: student.year_level,
        emergencyContactName: student.emergency_contact_name,
        emergencyContactPhone: student.emergency_contact_phone,
        lifeVerse: student.life_verse,
        church: student.church,
      },
      qrToken: qr && qrSecret ? await decryptQrToken(qr.encrypted_token, qrSecret) : null,
      upcomingEvents,
      attendanceHistory,
    });
  } catch (error) {
    console.error('student-portal error:', error);
    return jsonResponse(req, { error: 'Could not load or save your student portal.' }, 500);
  }
});
