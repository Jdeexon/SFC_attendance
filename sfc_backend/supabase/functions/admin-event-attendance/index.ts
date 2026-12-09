import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { requireAuthenticatedRole, UUID_REGEX } from '../_shared/auth.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method !== 'GET') return jsonResponse(req, { error: 'Method not allowed.' }, 405);

  try {
    const access = await requireAuthenticatedRole(
      req,
      ['system_admin'],
      'System Administrator permission required.',
    );
    if (access instanceof Response) return access;
    const { admin } = access;

    const eventId = new URL(req.url).searchParams.get('eventId')?.trim() ?? '';
    if (!UUID_REGEX.test(eventId)) return jsonResponse(req, { error: 'Choose a valid event.' }, 400);
    const { data: event, error: eventError } = await admin.from('events')
      .select('id, title').eq('id', eventId).maybeSingle();
    if (eventError) throw eventError;
    if (!event) return jsonResponse(req, { error: 'Event not found.' }, 404);

    const { data: rows, error: attendanceError } = await admin.from('attendance')
      .select('id, student_id, checker_id, checked_in_at, method, status')
      .eq('event_id', eventId).order('checked_in_at', { ascending: false }).limit(5000);
    if (attendanceError) throw attendanceError;
    const attendanceRows = rows ?? [];
    const studentIds = [...new Set(attendanceRows.map((row) => row.student_id))];
    const checkerIds = [...new Set(attendanceRows.map((row) => row.checker_id).filter((id): id is string => Boolean(id)))];
    const { data: students, error: studentsError } = studentIds.length
      ? await admin.from('students').select('id, profile_id, student_number, church_id').in('id', studentIds)
      : { data: [], error: null };
    if (studentsError) throw studentsError;
    const studentRows = students ?? [];
    const profileIds = [...new Set([...studentRows.map((row) => row.profile_id), ...checkerIds])];
    const { data: profiles, error: profilesError } = profileIds.length
      ? await admin.from('profiles').select('id, full_name').in('id', profileIds)
      : { data: [], error: null };
    if (profilesError) throw profilesError;
    const churchIds = [...new Set(studentRows.map((row) => row.church_id).filter((id): id is string => Boolean(id)))];
    const { data: churches, error: churchesError } = churchIds.length
      ? await admin.from('churches').select('id, name').in('id', churchIds)
      : { data: [], error: null };
    if (churchesError) throw churchesError;

    const studentById = new Map(studentRows.map((row) => [row.id, row]));
    const profileById = new Map((profiles ?? []).map((row) => [row.id, row]));
    const churchById = new Map((churches ?? []).map((row) => [row.id, row]));
    const result = attendanceRows.map((row) => {
      const student = studentById.get(row.student_id);
      return {
        id: row.id,
        studentName: profileById.get(student?.profile_id ?? '')?.full_name ?? 'Unknown student',
        studentNumber: student?.student_number ?? '',
        churchName: churchById.get(student?.church_id ?? '')?.name ?? 'Unknown church',
        officerName: profileById.get(row.checker_id ?? '')?.full_name ?? 'Unknown Officer',
        method: row.method,
        checkedInAt: row.checked_in_at,
        status: row.status,
      };
    });
    return jsonResponse(req, { event, attendance: result });
  } catch (error) {
    console.error('admin-event-attendance error:', error);
    return jsonResponse(req, { error: 'Could not load attendance for this event.' }, 500);
  }
});
