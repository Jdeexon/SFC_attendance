import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { parseJsonObject, requireAuthenticatedRole, UUID_REGEX } from '../_shared/auth.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';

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

function parseIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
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
    const access = await requireAuthenticatedRole(
      req,
      ['system_admin'],
      'System Administrator permission required.',
    );
    if (access instanceof Response) return access;
    const { admin, profile } = access;
    const profileId = profile.id;

    if (req.method === 'GET') {
      const { data, error } = await admin.from('events')
        .select('id, title, description, category, starts_at, ends_at, location, status, created_at')
        .order('starts_at', { ascending: true }).limit(500);
      if (error) throw error;
      return jsonResponse(req, { events: (data ?? []).map(mapEvent) });
    }

    const body = await parseJsonObject<EventRequest>(req);
    if (body instanceof Response) return body;

    if (req.method === 'PATCH') {
      const eventId = typeof body.eventId === 'string' ? body.eventId.trim() : '';
      const status = body.status;
      const validStatus = status === 'draft' || status === 'published' || status === 'cancelled';
      if (!UUID_REGEX.test(eventId) || !validStatus) {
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

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const category = typeof body.category === 'string' && body.category.trim() ? body.category.trim() : 'Fellowship';
    const startsAt = parseIso(body.startsAt);
    const endsAt = body.endsAt ? parseIso(body.endsAt) : null;
    const location = typeof body.location === 'string' ? body.location.trim() : '';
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
