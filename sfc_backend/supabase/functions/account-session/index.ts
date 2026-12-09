import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { requireAuthenticatedRole } from '../_shared/auth.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method !== 'GET') return jsonResponse(req, { error: 'Method not allowed.' }, 405);

  try {
    const access = await requireAuthenticatedRole(
      req,
      ['student', 'sfc_officer', 'system_admin'],
      'This account does not have an active SFC portal role.',
    );
    if (access instanceof Response) return access;

    const { profile } = access;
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
