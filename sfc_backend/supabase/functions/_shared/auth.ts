import { jsonResponse } from './cors.ts';
import { createAdminClient, createAnonClient } from './supabase.ts';

export type AccountRole = 'student' | 'sfc_officer' | 'system_admin';

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const STUDENT_ID_REGEX = /^[A-Z0-9]{2,12}-\d{5,}$/;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export interface AuthenticatedProfile {
  id: string;
  full_name: string;
  role: AccountRole;
  account_status: string;
}

export type RoleAccessResult = Response | {
  admin: ReturnType<typeof createAdminClient>;
  user: { id: string; email?: string };
  profile: AuthenticatedProfile;
};

export function validatePassword(password: string, label = 'Password'): string | null {
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    return `${label} must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`;
  }
  return null;
}

export async function parseJsonObject<T extends Record<string, unknown>>(
  req: Request,
): Promise<T | Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(req, { error: 'Invalid JSON request body.' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse(req, { error: 'Invalid request payload.' }, 400);
  }
  return body as T;
}

export async function requireAuthenticatedRole(
  req: Request,
  allowedRoles: readonly AccountRole[],
  forbiddenMessage = 'You do not have permission to access this resource.',
): Promise<RoleAccessResult> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return jsonResponse(req, { error: 'Authentication required.' }, 401);
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return jsonResponse(req, { error: 'Authentication required.' }, 401);
  }

  const caller = createAnonClient(authHeader);
  const { data: { user }, error: authError } = await caller.auth.getUser(token);
  if (authError || !user) {
    return jsonResponse(req, { error: 'Invalid or expired authentication token.' }, 401);
  }

  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, full_name, role, account_status')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) throw profileError;

  if (
    !profile ||
    profile.account_status !== 'active' ||
    !allowedRoles.includes(profile.role as AccountRole)
  ) {
    return jsonResponse(req, { error: forbiddenMessage }, 403);
  }

  return {
    admin,
    user: { id: user.id, email: user.email },
    profile: profile as AuthenticatedProfile,
  };
}
