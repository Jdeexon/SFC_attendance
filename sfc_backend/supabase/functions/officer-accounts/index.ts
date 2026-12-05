import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, createAnonClient } from '../_shared/supabase.ts';

interface CreateOfficerRequest {
  fullName?: string;
  email?: string;
  password?: string;
}

type AdminAccessResult = Response | {
  admin: ReturnType<typeof createAdminClient>;
  profile: { id: string; role: string; account_status: string };
};

async function requireSystemAdmin(req: Request): Promise<AdminAccessResult> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return jsonResponse(req, { error: 'Authentication required.' }, 401);
  }
  const caller = createAnonClient(authHeader);
  const token = authHeader.slice(7).trim();
  const { data: { user }, error: authError } = await caller.auth.getUser(token);
  if (authError || !user) {
    return jsonResponse(req, { error: 'Invalid or expired authentication token.' }, 401);
  }
  const admin = createAdminClient();
  const { data: profile, error } = await admin.from('profiles')
    .select('id, role, account_status').eq('id', user.id).maybeSingle();
  if (error) throw error;
  if (!profile || profile.role !== 'system_admin' || profile.account_status !== 'active') {
    return jsonResponse(req, { error: 'System Administrator permission required.' }, 403);
  }
  return { admin, profile };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method !== 'GET' && req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    const access = await requireSystemAdmin(req);
    if (access instanceof Response) return access;
    const admin = access.admin;

    if (req.method === 'GET') {
      const { data: profiles, error } = await admin.from('profiles')
        .select('id, full_name, account_status, created_at')
        .eq('role', 'sfc_officer').order('full_name', { ascending: true }).limit(1000);
      if (error) throw error;

      const emails = new Map<string, string>();
      for (let page = 1; ; page += 1) {
        const { data, error: usersError } = await admin.auth.admin.listUsers({ page, perPage: 100 });
        if (usersError) throw usersError;
        for (const user of data.users) emails.set(user.id, user.email ?? '');
        if (data.users.length < 100) break;
      }
      return jsonResponse(req, {
        officerAccounts: (profiles ?? []).map((profile) => ({
          id: profile.id,
          fullName: profile.full_name,
          email: emails.get(profile.id) ?? '',
          accountStatus: profile.account_status,
          createdAt: profile.created_at,
        })),
      });
    }

    let body: CreateOfficerRequest;
    try {
      body = await req.json() as CreateOfficerRequest;
    } catch {
      return jsonResponse(req, { error: 'Invalid JSON request body.' }, 400);
    }
    const fullName = body.fullName?.trim() ?? '';
    const email = body.email?.trim().toLowerCase() ?? '';
    const password = body.password ?? '';
    if (fullName.length < 2 || fullName.length > 120) {
      return jsonResponse(req, { error: 'Full name must be between 2 and 120 characters.' }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(req, { error: 'Please provide a valid email address.' }, 400);
    }
    if (password.length < 8) {
      return jsonResponse(req, { error: 'Password must be at least 8 characters long.' }, 400);
    }

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (createError || !created.user) {
      const duplicate = createError?.message.toLowerCase().includes('already')
        || createError?.message.toLowerCase().includes('registered');
      return jsonResponse(req, {
        error: duplicate
          ? 'An account with this email address already exists.'
          : 'Could not create the officer account. Check the email and try again.',
      }, duplicate ? 409 : 400);
    }

    const { error: profileError } = await admin.from('profiles').insert({
      id: created.user.id,
      full_name: fullName,
      role: 'sfc_officer',
      account_status: 'active',
    });
    if (profileError) {
      await admin.auth.admin.deleteUser(created.user.id);
      throw profileError;
    }

    const now = new Date().toISOString();
    const { error: auditError } = await admin.from('audit_logs').insert({
      actor_id: access.profile.id,
      action: 'officer_account_created',
      entity_type: 'profiles',
      entity_id: created.user.id,
      metadata: { role: 'sfc_officer' },
    });
    if (auditError) console.error('officer account audit log error:', auditError);

    return jsonResponse(req, {
      account: {
        id: created.user.id,
        fullName,
        email,
        accountStatus: 'active',
        createdAt: created.user.created_at ?? now,
      },
    }, 201);
  } catch (error) {
    console.error('officer-accounts error:', error);
    return jsonResponse(req, { error: 'Could not complete the officer account request.' }, 500);
  }
});
