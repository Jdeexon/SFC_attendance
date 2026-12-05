import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, createAnonClient } from '../_shared/supabase.ts';

interface ChangePasswordRequest {
  currentPassword?: string;
  newPassword?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method !== 'POST') return jsonResponse(req, { error: 'Method not allowed.' }, 405);

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return jsonResponse(req, { error: 'Authentication required.' }, 401);
    const caller = createAnonClient(authHeader);
    const token = authHeader.slice(7).trim();
    const { data: { user }, error: authError } = await caller.auth.getUser(token);
    if (authError || !user?.email) return jsonResponse(req, { error: 'Invalid or expired authentication token.' }, 401);

    const admin = createAdminClient();
    const { data: profile, error: profileError } = await admin.from('profiles')
      .select('id, role, account_status').eq('id', user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.role !== 'system_admin' || profile.account_status !== 'active') {
      return jsonResponse(req, { error: 'System Administrator permission required.' }, 403);
    }

    let body: ChangePasswordRequest;
    try { body = await req.json() as ChangePasswordRequest; } catch {
      return jsonResponse(req, { error: 'Invalid JSON request body.' }, 400);
    }
    const currentPassword = body.currentPassword ?? '';
    const newPassword = body.newPassword ?? '';
    if (!currentPassword) return jsonResponse(req, { error: 'Enter your current password.' }, 400);
    if (newPassword.length < 8 || newPassword.length > 128) {
      return jsonResponse(req, { error: 'New password must be between 8 and 128 characters.' }, 400);
    }
    if (newPassword === currentPassword) return jsonResponse(req, { error: 'Choose a password different from your current one.' }, 400);

    const verifier = createAnonClient();
    const { error: verifyError } = await verifier.auth.signInWithPassword({ email: user.email, password: currentPassword });
    if (verifyError) return jsonResponse(req, { error: 'Current password is incorrect.' }, 400);

    const { error: updateError } = await admin.auth.admin.updateUserById(user.id, { password: newPassword });
    if (updateError) {
      console.error('System Admin password update failed:', updateError);
      return jsonResponse(req, { error: 'Could not update your password. Please retry.' }, 400);
    }

    const { error: auditError } = await admin.from('audit_logs').insert({
      actor_id: profile.id,
      action: 'system_admin_password_changed',
      entity_type: 'profiles',
      entity_id: profile.id,
      metadata: {},
    });
    if (auditError) console.error('password change audit failed:', auditError);
    return jsonResponse(req, { message: 'Password updated successfully.' });
  } catch (error) {
    console.error('change-password error:', error);
    return jsonResponse(req, { error: 'Could not update your password.' }, 500);
  }
});
