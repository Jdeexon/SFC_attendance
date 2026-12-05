import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, createAnonClient } from '../_shared/supabase.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method !== 'GET') return jsonResponse(req, { error: 'Method not allowed.' }, 405);

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return jsonResponse(req, { error: 'Authentication required.' }, 401);
    const caller = createAnonClient(authHeader);
    const token = authHeader.slice(7).trim();
    const { data: { user }, error: authError } = await caller.auth.getUser(token);
    if (authError || !user) return jsonResponse(req, { error: 'Invalid or expired authentication token.' }, 401);

    const admin = createAdminClient();
    const { data: profile, error } = await admin.from('profiles')
      .select('id, full_name, role, account_status').eq('id', user.id).maybeSingle();
    if (error) throw error;
    if (!profile || profile.account_status !== 'active'
      || !['student', 'attendance_staff', 'system_admin'].includes(profile.role)) {
      return jsonResponse(req, { error: 'This account does not have an active SFC portal role.' }, 403);
    }

    return jsonResponse(req, {
      profile: {
        id: profile.id,
        fullName: profile.full_name,
        role: profile.role,
        accountStatus: profile.account_status,
      },
    });
  } catch (error) {
    console.error('account-session error:', error);
    return jsonResponse(req, { error: 'Could not load account access.' }, 500);
  }
});
