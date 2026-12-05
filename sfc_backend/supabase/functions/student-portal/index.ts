import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { decryptQrToken } from '../_shared/crypto.ts';
import { createAdminClient, createAnonClient } from '../_shared/supabase.ts';

const OPTIONAL_FIELDS = {
  phoneNumber: 'phone_number',
  birthdate: 'birthdate',
  schoolName: 'school_name',
  yearLevel: 'year_level',
  emergencyContactName: 'emergency_contact_name',
  emergencyContactPhone: 'emergency_contact_phone',
  lifeVerse: 'life_verse',
} as const;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method !== 'GET' && req.method !== 'PATCH') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return jsonResponse(req, { error: 'Authentication required.' }, 401);

    const token = authHeader.slice(7).trim();
    const callerClient = createAnonClient(authHeader);
    const { data: { user }, error: authError } = await callerClient.auth.getUser(token);
    if (authError || !user) return jsonResponse(req, { error: 'Invalid or expired authentication token.' }, 401);

    const admin = createAdminClient();
    const { data: profile, error: profileError } = await admin
      .from('profiles').select('id, full_name, role, account_status').eq('id', user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.role !== 'student' || profile.account_status !== 'active') {
      return jsonResponse(req, { error: 'Active student account required.' }, 403);
    }

    const { data: student, error: studentError } = await admin
      .from('students')
      .select('id, profile_id, student_number, approval_status, approved_at, phone_number, birthdate, school_name, year_level, emergency_contact_name, emergency_contact_phone, life_verse, church:churches(id, name, branch_code)')
      .eq('profile_id', user.id).maybeSingle();
    if (studentError) throw studentError;
    if (!student || student.approval_status !== 'approved') {
      return jsonResponse(req, { error: 'Approved student account required.' }, 403);
    }

    if (req.method === 'PATCH') {
      const body = await req.json();
      const updates: Record<string, string | null> = {};
      for (const [apiField, dbField] of Object.entries(OPTIONAL_FIELDS)) {
        const value = body[apiField];
        if (value === undefined) continue;
        if (value !== null && typeof value !== 'string') {
          return jsonResponse(req, { error: `Invalid value for ${apiField}.` }, 400);
        }
        const trimmed = typeof value === 'string' ? value.trim() : null;
        if (trimmed && trimmed.length > 500) return jsonResponse(req, { error: `${apiField} is too long.` }, 400);
        updates[dbField] = trimmed || null;
      }
      const { error } = await admin.from('students').update(updates)
        .eq('id', student.id).eq('profile_id', user.id).eq('approval_status', 'approved');
      if (error) throw error;
    }

    const { data: qr, error: qrError } = await admin.from('qr_credentials')
      .select('encrypted_token').eq('student_id', student.id).eq('status', 'active').maybeSingle();
    if (qrError) throw qrError;
    const qrSecret = Deno.env.get('QR_TOKEN_SECRET');
    if (qr && !qrSecret) throw new Error('QR_TOKEN_SECRET is not configured.');

    const now = new Date().toISOString();
    const [eventsResult, announcementsResult, attendanceResult] = await Promise.all([
      admin.from('events').select('id, title, description, category, starts_at, ends_at, location')
        .eq('status', 'published').gte('starts_at', now).order('starts_at', { ascending: true }),
      admin.from('announcements').select('id, title, body, published_at')
        .eq('status', 'published').order('published_at', { ascending: false }),
      admin.from('attendance')
        .select('id, checked_in_at, method, status, event:events(title, category)')
        .eq('student_id', student.id).eq('status', 'present')
        .order('checked_in_at', { ascending: false }),
    ]);
    if (eventsResult.error) throw eventsResult.error;
    if (announcementsResult.error) throw announcementsResult.error;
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
    const announcements = (announcementsResult.data ?? []).map((announcement) => ({
      id: announcement.id,
      title: announcement.title,
      summary: announcement.body,
      publishedAt: announcement.published_at ? formatDate(announcement.published_at) : '',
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
      announcements,
      attendanceHistory,
    });
  } catch (error) {
    console.error('student-portal error:', error);
    return jsonResponse(req, { error: 'Could not load or save your student portal.' }, 500);
  }
});
