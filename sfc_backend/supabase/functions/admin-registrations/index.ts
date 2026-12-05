import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, createAnonClient } from '../_shared/supabase.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method !== 'GET') return jsonResponse(req, { error: 'Method not allowed.' }, 405);

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return jsonResponse(req, { error: 'Authentication required.' }, 401);
    const token = authHeader.slice(7).trim();
    const caller = createAnonClient(authHeader);
    const { data: { user }, error: authError } = await caller.auth.getUser(token);
    if (authError || !user) return jsonResponse(req, { error: 'Invalid or expired authentication token.' }, 401);

    const admin = createAdminClient();
    const { data: profile, error: profileError } = await admin.from('profiles')
      .select('role, account_status').eq('id', user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.role !== 'system_admin' || profile.account_status !== 'active') {
      return jsonResponse(req, { error: 'System Administrator permission required.' }, 403);
    }

    const { data: rows, error } = await admin.from('students')
      .select('id, student_number, approval_status, created_at, approved_at, profile:profiles!inner(full_name), church:churches(name, branch_code)')
      .eq('approval_status', 'pending').order('created_at', { ascending: true }).limit(500);
    if (error) throw error;

    return jsonResponse(req, {
      registrations: (rows ?? []).map((row) => ({
        id: row.id,
        fullName: row.profile.full_name,
        studentNumber: row.student_number,
        approvalStatus: row.approval_status,
        church: row.church,
        createdAt: row.created_at,
        approvedAt: row.approved_at,
      })),
    });
  } catch (error) {
    console.error('admin-registrations error:', error);
    return jsonResponse(req, { error: 'Could not load pending registrations.' }, 500);
  }
});
