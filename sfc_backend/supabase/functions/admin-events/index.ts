import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, createAnonClient } from '../_shared/supabase.ts';

interface EventRequest {
  eventId?: string;
  title?: string;
  description?: string;
  category?: string;
  startsAt?: string;
  endsAt?: string | null;
  location?: string;
  status?: 'draft' | 'published' | 'cancelled';
}

type AdminAccess = Response | {
  admin: ReturnType<typeof createAdminClient>;
  profileId: string;
};

async function requireSystemAdmin(req: Request): Promise<AdminAccess> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return jsonResponse(req, { error: 'Authentication required.' }, 401);
  const caller = createAnonClient(authHeader);
  const token = authHeader.slice(7).trim();
  const { data: { user }, error: authError } = await caller.auth.getUser(token);
  if (authError || !user) return jsonResponse(req, { error: 'Invalid or expired authentication token.' }, 401);

  const admin = createAdminClient();
  const { data: profile, error } = await admin.from('profiles')
    .select('id, role, account_status').eq('id', user.id).maybeSingle();
  if (error) throw error;
  if (!profile || profile.role !== 'system_admin' || profile.account_status !== 'active') {
    return jsonResponse(req, { error: 'System Administrator permission required.' }, 403);
  }
  return { admin, profileId: profile.id };
}

function parseIso(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function mapEvent(event: Record<string, unknown>) {
  return {
    id: event.id,
    title: event.title,
    description: event.description ?? '',
    category: event.category ?? 'Fellowship',
    startsAt: event.starts_at,
    endsAt: event.ends_at,
    location: event.location ?? '',
    status: event.status,
    createdAt: event.created_at,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (!['GET', 'POST', 'PATCH'].includes(req.method)) return jsonResponse(req, { error: 'Method not allowed.' }, 405);

  try {
    const access = await requireSystemAdmin(req);
    if (access instanceof Response) return access;
    const { admin, profileId } = access;

    if (req.method === 'GET') {
      const { data, error } = await admin.from('events')
        .select('id, title, description, category, starts_at, ends_at, location, status, created_at')
        .order('starts_at', { ascending: true }).limit(500);
      if (error) throw error;
      return jsonResponse(req, { events: (data ?? []).map(mapEvent) });
    }

    let body: EventRequest;
    try { body = await req.json() as EventRequest; } catch {
      return jsonResponse(req, { error: 'Invalid JSON request body.' }, 400);
    }

    if (req.method === 'PATCH') {
      const eventId = body.eventId?.trim() ?? '';
      const status = body.status;
      const validStatus = status === 'draft' || status === 'published' || status === 'cancelled';
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId)
        || !validStatus) {
        return jsonResponse(req, { error: 'Choose a valid event and status.' }, 400);
      }
      const { data, error } = await admin.from('events').update({ status, updated_at: new Date().toISOString() })
        .eq('id', eventId).select('id, title, status').maybeSingle();
      if (error) throw error;
      if (!data) return jsonResponse(req, { error: 'Event not found.' }, 404);
      const { error: auditError } = await admin.from('audit_logs').insert({
        actor_id: profileId,
        action: status === 'published' ? 'event_published' : 'event_status_changed',
        entity_type: 'events',
        entity_id: data.id,
        metadata: { status },
      });
      if (auditError) console.error('event status audit failed:', auditError);
      return jsonResponse(req, { event: data });
    }

    const title = body.title?.trim() ?? '';
    const description = body.description?.trim() ?? '';
    const category = body.category?.trim() || 'Fellowship';
    const startsAt = parseIso(body.startsAt);
    const endsAt = body.endsAt ? parseIso(body.endsAt) : null;
    const location = body.location?.trim() ?? '';
    const status = body.status === 'published' ? 'published' : 'draft';
    if (title.length < 2 || title.length > 160) return jsonResponse(req, { error: 'Event title must be 2 to 160 characters.' }, 400);
    if (description.length > 4000) return jsonResponse(req, { error: 'Event description must be 4,000 characters or fewer.' }, 400);
    if (category.length > 80 || location.length > 240) return jsonResponse(req, { error: 'Category or location is too long.' }, 400);
    if (!startsAt || (body.endsAt && !endsAt)) return jsonResponse(req, { error: 'Enter a valid event start and end date.' }, 400);
    if (endsAt && new Date(endsAt) < new Date(startsAt)) return jsonResponse(req, { error: 'Event end must be after its start.' }, 400);

    const { data, error } = await admin.from('events').insert({
      title, description, category, starts_at: startsAt, ends_at: endsAt, location,
      status, created_by: profileId,
    }).select('id, title, description, category, starts_at, ends_at, location, status, created_at').single();
    if (error) throw error;
    const { error: auditError } = await admin.from('audit_logs').insert({
      actor_id: profileId,
      action: status === 'published' ? 'event_created_and_published' : 'event_created',
      entity_type: 'events',
      entity_id: data.id,
      metadata: { status },
    });
    if (auditError) console.error('event creation audit failed:', auditError);
    return jsonResponse(req, { event: mapEvent(data) }, 201);
  } catch (error) {
    console.error('admin-events error:', error);
    return jsonResponse(req, { error: 'Could not complete the event request.' }, 500);
  }
});
