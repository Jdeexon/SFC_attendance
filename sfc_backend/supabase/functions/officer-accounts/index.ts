import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {
  EMAIL_REGEX,
  parseJsonObject,
  requireAuthenticatedRole,
  validatePassword,
} from '../_shared/auth.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';

interface CreateOfficerRequest {
  fullName?: string;
  email?: string;
  password?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method !== 'GET' && req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    const access = await requireAuthenticatedRole(
      req,
      ['system_admin'],
      'System Administrator permission required.',
    );
    if (access instanceof Response) return access;
    const { admin, profile: adminProfile } = access;

    if (req.method === 'GET') {
      const { data: profiles, error } = await admin.from('profiles')
        .select('id, full_name, account_status, created_at')
        .eq('role', 'sfc_officer').order('full_name', { ascending: true }).limit(1000);
      if (error) throw error;

      const officerProfiles = profiles ?? [];
      const emails = new Map<string, string>();
      if (officerProfiles.length <= 50) {
        const userLookups = await Promise.all(
          officerProfiles.map((p) => admin.auth.admin.getUserById(p.id)),
        );
        for (const result of userLookups) {
          if (result.error) throw result.error;
          if (result.data.user) emails.set(result.data.user.id, result.data.user.email ?? '');
        }
      } else {
        for (let page = 1; ; page += 1) {
          const { data, error: usersError } = await admin.auth.admin.listUsers({ page, perPage: 100 });
          if (usersError) throw usersError;
          for (const user of data.users) emails.set(user.id, user.email ?? '');
          if (data.users.length < 100) break;
        }
      }

      return jsonResponse(req, {
        officerAccounts: officerProfiles.map((profile) => ({
          id: profile.id,
          fullName: profile.full_name,
          email: emails.get(profile.id) ?? '',
          accountStatus: profile.account_status,
          createdAt: profile.created_at,
        })),
      });
    }

    const body = await parseJsonObject<CreateOfficerRequest>(req);
    if (body instanceof Response) return body;

    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (fullName.length < 2 || fullName.length > 120) {
      return jsonResponse(req, { error: 'Full name must be between 2 and 120 characters.' }, 400);
    }
    if (!EMAIL_REGEX.test(email) || email.length > 254) {
      return jsonResponse(req, { error: 'Please provide a valid email address.' }, 400);
    }
    const passwordError = validatePassword(password);
    if (passwordError) return jsonResponse(req, { error: passwordError }, 400);

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: 'sfc_officer' },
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
      actor_id: adminProfile.id,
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
