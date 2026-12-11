import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { parseJsonObject, requireAuthenticatedRole, validatePassword } from '../_shared/auth.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAnonClient } from '../_shared/supabase.ts';

interface ChangePasswordRequest {
  currentPassword?: string;
  newPassword?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method !== 'POST') return jsonResponse(req, { error: 'Method not allowed.' }, 405);

  try {
    const access = await requireAuthenticatedRole(
      req,
      ['system_admin'],
      'System Administrator permission required.',
    );
    if (access instanceof Response) return access;
    const { admin, user, profile } = access;
    if (!user.email) {
      return jsonResponse(req, { error: 'Invalid or expired authentication token.' }, 401);
    }

    const body = await parseJsonObject<ChangePasswordRequest>(req);
    if (body instanceof Response) return body;

    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (!currentPassword) return jsonResponse(req, { error: 'Enter your current password.' }, 400);

    const passwordError = validatePassword(newPassword, 'New password');
    if (passwordError) return jsonResponse(req, { error: passwordError }, 400);
    if (newPassword === currentPassword) {
      return jsonResponse(req, { error: 'Choose a password different from your current one.' }, 400);
    }

    const verifier = createAnonClient();
    const { error: verifyError } = await verifier.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });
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
