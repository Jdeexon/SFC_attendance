/**
 * SFC Localhost-Only Development Backend
 *
 * Mimics the Supabase REST & Edge Functions contracts locally without Docker/Supabase CLI
 * so Registration, Branch Confirmation, automatic Student ID issuance, and Student ID Login can be built
 * and tested on localhost before connecting to Supabase.
 *
 * NOT for production deployment. Production uses sfc_backend/supabase/ (PostgreSQL + RLS + Edge Functions).
 */

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 54321);
const DB_PATH = path.join(__dirname, '.local-dev-db.json');
const LOCAL_QR_SECRET = process.env.QR_TOKEN_SECRET || 'sfc-local-dev-qr-secret-change-in-prod';
const LOCAL_JWT_SECRET = process.env.LOCAL_JWT_SECRET || 'sfc-local-dev-session-secret-only';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STUDENT_ID_REGEX = /^[A-Z0-9]{2,12}-\d{5,}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const MAX_BODY_BYTES = 1024 * 1024;
const STUDENT_LOGIN_MAX_FAILURES = 4;
const STUDENT_LOGIN_COOLDOWN_MS = 15 * 60 * 1000;

function validatePassword(password, label = 'Password') {
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    return `${label} must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`;
  }
  return null;
}

function isValidIsoDate(value) {
  if (!DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

const SEED_CHURCHES = [
  { name: '1st LPC', branch_code: '1LAG' },
  { name: '2nd LPC', branch_code: '2LAG' },
  { name: '3rd LPC', branch_code: '3LAG' },
  { name: '4th LPC', branch_code: '4LAG' },
  { name: '5th LPC', branch_code: '5LAG' },
  { name: '6th LPC', branch_code: '6LAG' },
  { name: '7th LPC', branch_code: '7LAG' },
  { name: '8th LPC', branch_code: '8LAG' },
  { name: '9th LPC', branch_code: '9LAG' },
  { name: '10th LPC', branch_code: '10LAG' },
  { name: '11th LPC', branch_code: '11LAG' },
  { name: '12th LPC', branch_code: '12LAG' },
  { name: '13th LPC', branch_code: '13LAG' },
  { name: '14th LPC', branch_code: '14LAG' },
  { name: 'Alibago', branch_code: 'ALIB' },
  { name: 'Aparri', branch_code: 'APPR' },
  { name: 'Bayan', branch_code: 'BAYN' },
  { name: 'Baliuag', branch_code: 'BALG' },
  { name: 'Basi', branch_code: 'BASI' },
  { name: 'Bugatay', branch_code: 'BUGY' },
  { name: 'Cadaanan', branch_code: 'CADA' },
  { name: 'Callao', branch_code: 'CALL' },
  { name: 'Capstone', branch_code: 'CAPS' },
  { name: 'Cabasan', branch_code: 'CABA' },
  { name: 'Cordova', branch_code: 'CORV' },
  { name: 'Cunig', branch_code: 'CUNG' },
  { name: 'Dassun', branch_code: 'DASS' },
  { name: 'Iraga', branch_code: 'IRGA' },
  { name: 'Lanna', branch_code: 'LANA' },
  { name: 'Lannig', branch_code: 'LANN' },
  { name: 'Liwan', branch_code: 'LIWN' },
  { name: 'Natappian', branch_code: 'NATP' },
  { name: 'Parabba', branch_code: 'PARB' },
  { name: 'Roma', branch_code: 'ROMA' },
  { name: 'San Antonio', branch_code: 'SANT' },
  { name: 'San Pablo', branch_code: 'SPAB' },
  { name: 'Sisim', branch_code: 'SISM' },
  { name: 'Tuguegarao', branch_code: 'TPC' },
  { name: '1st Tabuk', branch_code: '1TABK' },
  { name: '2nd Tabuk', branch_code: '2TABK' },
];

// ---------------------------------------------------------------------------
// Crypto & Token Helpers
// ---------------------------------------------------------------------------

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function generateOpaqueQrToken() {
  return `sfc_qr_${crypto.randomBytes(32).toString('base64url')}`;
}

function encryptQrToken(rawToken) {
  const key = crypto.createHash('sha256').update(LOCAL_QR_SECRET).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(rawToken, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${Buffer.concat([ciphertext, tag]).toString('base64url')}`;
}

function decryptQrToken(encryptedPayload) {
  const [version, ivB64, payloadB64] = String(encryptedPayload || '').split('.');
  if (version !== 'v1' || !ivB64 || !payloadB64) {
    throw new Error('Unsupported encrypted QR token format.');
  }
  const key = crypto.createHash('sha256').update(LOCAL_QR_SECRET).digest();
  const iv = Buffer.from(ivB64, 'base64url');
  const combined = Buffer.from(payloadB64, 'base64url');
  const tag = combined.subarray(combined.length - 16);
  const ciphertext = combined.subarray(0, combined.length - 16);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

function signLocalSessionToken(userId, role) {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, role, exp: expiresAt, iss: 'sfc-local-dev' }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', LOCAL_JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return {
    access_token: `${header}.${payload}.${sig}`,
    refresh_token: `local_refresh_${crypto.randomBytes(24).toString('base64url')}`,
    expires_in: 3600,
    expires_at: expiresAt,
    token_type: 'bearer',
  };
}

function verifyLocalSessionToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', LOCAL_JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!decoded?.sub || decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Local JSON Store Persistence
// ---------------------------------------------------------------------------

function createInitialDb() {
  const now = new Date().toISOString();
  const adminId = crypto.randomUUID();
  return {
    users: [
      {
        id: adminId,
        email: 'admin@sfc.local',
        password_hash: hashPassword('Admin12345!'),
        created_at: now,
      },
    ],
    profiles: [
      {
        id: adminId,
        full_name: 'Local System Administrator',
        role: 'system_admin',
        account_status: 'active',
        created_at: now,
        updated_at: now,
      },
    ],
    churches: SEED_CHURCHES.map((c) => ({
      id: crypto.randomUUID(),
      name: c.name,
      branch_code: c.branch_code,
      address: null,
      is_active: true,
      next_sequence: 1,
      has_issued_ids: false,
      created_at: now,
      updated_at: now,
    })),
    students: [],
    student_login_attempts: [],
    qr_credentials: [],
    events: [],
    attendance: [],
    audit_logs: [],
  };
}

function loadDb() {
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialDb();
    saveDb(initial);
    return initial;
  }
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  if (!Array.isArray(db.student_login_attempts)) db.student_login_attempts = [];
  return db;
}

function saveDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

function studentLoginRetryAfter(db, studentNumber) {
  const attempt = db.student_login_attempts.find((row) => row.student_number === studentNumber);
  if (!attempt?.locked_until) return 0;
  return Math.max(0, Math.ceil((Date.parse(attempt.locked_until) - Date.now()) / 1000));
}

function recordStudentLoginFailure(db, studentNumber) {
  const now = Date.now();
  let attempt = db.student_login_attempts.find((row) => row.student_number === studentNumber);
  if (!attempt) {
    attempt = { student_number: studentNumber, failed_attempts: 0, window_started_at: new Date(now).toISOString() };
    db.student_login_attempts.push(attempt);
  }

  const windowStartedAt = Date.parse(attempt.window_started_at);
  if (now - windowStartedAt >= STUDENT_LOGIN_COOLDOWN_MS) {
    attempt.failed_attempts = 0;
    attempt.window_started_at = new Date(now).toISOString();
    attempt.locked_until = null;
  }

  attempt.failed_attempts += 1;
  if (attempt.failed_attempts >= STUDENT_LOGIN_MAX_FAILURES) {
    attempt.locked_until = new Date(now + STUDENT_LOGIN_COOLDOWN_MS).toISOString();
  }
}

function clearStudentLoginFailures(db, studentNumber) {
  db.student_login_attempts = db.student_login_attempts.filter(
    (row) => row.student_number !== studentNumber,
  );
}

// ---------------------------------------------------------------------------
// HTTP Helpers
// ---------------------------------------------------------------------------

function setCors(res, req) {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Headers', 'authorization, x-client-info, apikey, content-type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Vary', 'Origin');
}

function sendJson(res, req, status, body) {
  setCors(res, req);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new Error('Request body too large');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Request body must be a JSON object');
  }
  return parsed;
}

function getAuthenticatedCaller(req, db) {
  const claims = verifyLocalSessionToken(req.headers.authorization);
  if (!claims) return null;
  const profile = db.profiles.find((p) => p.id === claims.sub);
  const user = db.users.find((u) => u.id === claims.sub);
  if (!profile || !user || profile.account_status !== 'active') return null;
  return { user, profile };
}

function requireLocalRole(req, res, db, allowedRoles, forbiddenMessage) {
  const caller = getAuthenticatedCaller(req, db);
  if (!caller) {
    sendJson(res, req, 401, { error: 'Authentication required.' });
    return null;
  }
  if (!allowedRoles.includes(caller.profile.role)) {
    sendJson(res, req, 403, { error: forbiddenMessage });
    return null;
  }
  return caller;
}

// ---------------------------------------------------------------------------
// Route Handlers
// ---------------------------------------------------------------------------

async function handleGetChurches(req, res, url) {
  const db = loadDb();
  const caller = getAuthenticatedCaller(req, db);
  const isAdmin = caller?.profile.role === 'system_admin';
  const filterActive = url.searchParams.get('is_active') === 'eq.true' || !isAdmin;

  const rows = db.churches
    .filter((c) => (filterActive ? c.is_active : true))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => ({
      id: c.id,
      name: c.name,
      branch_code: c.branch_code,
      address: c.address,
      is_active: c.is_active,
      ...(isAdmin ? { next_sequence: c.next_sequence, has_issued_ids: c.has_issued_ids } : {}),
    }));

  return sendJson(res, req, 200, rows);
}

async function handleRegisterStudent(req, res) {
  let body;
  try { body = await readJsonBody(req); } catch {
    return sendJson(res, req, 400, { error: 'Invalid JSON request body.' });
  }
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const churchId = typeof body.churchId === 'string' ? body.churchId.trim() : '';
  if (fullName.length < 2 || fullName.length > 120) return sendJson(res, req, 400, { error: 'Full name must be between 2 and 120 characters.' });
  if (!EMAIL_REGEX.test(email) || email.length > 254) return sendJson(res, req, 400, { error: 'Enter a valid email address.' });
  const passwordError = validatePassword(password);
  if (passwordError) return sendJson(res, req, 400, { error: passwordError });
  if (!UUID_REGEX.test(churchId)) return sendJson(res, req, 400, { error: 'Please select a valid church branch.' });
  if (body.branchConfirmed !== true) return sendJson(res, req, 400, { error: 'Please confirm your selected church branch before submitting.' });
  if (body.privacyConsent !== true) return sendJson(res, req, 400, { error: 'You must agree to the Data Privacy Notice to register.' });

  const db = loadDb();
  const church = db.churches.find((item) => item.id === churchId && item.is_active);
  if (!church) return sendJson(res, req, 400, { error: 'Selected church branch is not available.' });
  if (db.users.some((user) => user.email === email)) {
    return sendJson(res, req, 409, { error: 'An account with this email address already exists.' });
  }

  const now = new Date().toISOString();
  const userId = crypto.randomUUID();
  const studentRecordId = crypto.randomUUID();
  const studentNumber = church.branch_code + '-' + String(church.next_sequence).padStart(5, '0');
  church.next_sequence += 1;
  church.has_issued_ids = true;
  church.updated_at = now;

  db.users.push({ id: userId, email, password_hash: hashPassword(password), created_at: now });
  db.profiles.push({
    id: userId, full_name: fullName, role: 'student', account_status: 'active',
    created_at: now, updated_at: now,
  });
  db.students.push({
    id: studentRecordId,
    profile_id: userId,
    church_id: church.id,
    student_number: studentNumber,
    approval_status: 'approved',
    privacy_consent_at: now,
    branch_confirmed_at: now,
    approved_at: now,
    approved_by: null,
    rejection_reason: null,
    phone_number: null,
    birthdate: null,
    school_name: null,
    year_level: null,
    emergency_contact_name: null,
    emergency_contact_phone: null,
    life_verse: null,
    created_at: now,
    updated_at: now,
  });
  const rawQrToken = generateOpaqueQrToken();
  db.qr_credentials.push({
    id: crypto.randomUUID(),
    student_id: studentRecordId,
    token_hash: sha256Hex(rawQrToken),
    encrypted_token: encryptQrToken(rawQrToken),
    status: 'active',
    issued_at: now,
    issued_by: null,
    revoked_at: null,
    revoked_by: null,
    revocation_reason: null,
  });
  db.audit_logs.push({
    id: crypto.randomUUID(),
    actor_id: userId,
    action: 'student_registered_and_issued',
    entity_type: 'students',
    entity_id: studentRecordId,
    metadata: { church_id: church.id, church_name: church.name, branch_code: church.branch_code, student_number: studentNumber },
    created_at: now,
  });
  saveDb(db);
  console.log('[Local Dev Email Preview] To: ' + email + ' | Name: ' + fullName + ' | Student ID: ' + studentNumber);
  return sendJson(res, req, 201, {
    status: 'approved',
    studentRecordId,
    studentNumber,
    churchName: church.name,
    message: 'Local development: email preview (including your Student ID) was written to the backend console for ' + email + '. Sign in with your Student ID and registration password.',
  });
}

async function handleLoginStudent(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, req, 400, { error: 'Invalid JSON request body.' });
  }

  const studentNumber = typeof body.studentId === 'string' ? body.studentId.trim().toUpperCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!STUDENT_ID_REGEX.test(studentNumber) || !password || password.length > PASSWORD_MAX_LENGTH) {
    return sendJson(res, req, 401, { error: 'Invalid Student ID or password.' });
  }

  const db = loadDb();
  const retryAfterSeconds = studentLoginRetryAfter(db, studentNumber);
  if (retryAfterSeconds > 0) {
    return sendJson(res, req, 429, {
      error: 'Too many incorrect sign-in attempts. Please try again later.',
      retryAfterSeconds,
    });
  }
  const student = db.students.find((s) => s.student_number === studentNumber);
  const profile = student ? db.profiles.find((p) => p.id === student.profile_id) : null;
  const user = student ? db.users.find((u) => u.id === student.profile_id) : null;
  if (!student || student.approval_status !== 'approved' || !profile || profile.role !== 'student' || !user) {
    recordStudentLoginFailure(db, studentNumber);
    saveDb(db);
    return sendJson(res, req, 401, { error: 'Invalid Student ID or password.' });
  }

  if (!verifyPassword(password, user.password_hash)) {
    recordStudentLoginFailure(db, studentNumber);
    saveDb(db);
    return sendJson(res, req, 401, { error: 'Invalid Student ID or password.' });
  }

  clearStudentLoginFailures(db, studentNumber);
  saveDb(db);

  if (profile.account_status !== 'active') {
    return sendJson(res, req, 403, {
      error: 'Your account is currently disabled. Please contact an SFC administrator.',
    });
  }

  const church = db.churches.find((c) => c.id === student.church_id);
  const session = signLocalSessionToken(user.id, profile.role);

  return sendJson(res, req, 200, {
    session,
    profile: {
      id: profile.id,
      fullName: profile.full_name,
      role: profile.role,
      accountStatus: profile.account_status,
    },
    student: {
      id: student.id,
      studentNumber: student.student_number,
      approvalStatus: student.approval_status,
      church: church
        ? { id: church.id, name: church.name, branch_code: church.branch_code }
        : null,
    },
  });
}

async function handleLoginStaffOrAdmin(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, req, 400, { error: 'Invalid JSON request body.' });
  }

  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  const db = loadDb();
  const user = db.users.find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return sendJson(res, req, 401, { error: 'Invalid login credentials.' });
  }

  const profile = db.profiles.find((p) => p.id === user.id);
  if (!profile || profile.account_status !== 'active') {
    return sendJson(res, req, 403, { error: 'Account is disabled.' });
  }

  if (profile.role === 'student') {
    return sendJson(res, req, 403, { error: 'Students must sign in using their Student ID.' });
  }
  if (!['system_admin', 'sfc_officer'].includes(profile.role)) {
    return sendJson(res, req, 403, { error: 'This account cannot access the SFC portal.' });
  }

  const session = signLocalSessionToken(user.id, profile.role);
  return sendJson(res, req, 200, {
    ...session,
    user: { id: user.id, email: user.email },
    profile: {
      id: profile.id,
      fullName: profile.full_name,
      role: profile.role,
      accountStatus: profile.account_status,
    },
  });
}

async function handleAccountSession(req, res) {
  const db = loadDb();
  const caller = requireLocalRole(
    req,
    res,
    db,
    ['student', 'sfc_officer', 'system_admin'],
    'This account does not have an SFC portal role.',
  );
  if (!caller) return;
  return sendJson(res, req, 200, {
    profile: {
      id: caller.profile.id,
      fullName: caller.profile.full_name,
      role: caller.profile.role,
      accountStatus: caller.profile.account_status,
    },
  });
}

async function handleOfficerAccounts(req, res) {
  const db = loadDb();
  const caller = requireLocalRole(req, res, db, ['system_admin'], 'System Administrator permission required.');
  if (!caller) return;

  if (req.method === 'GET') {
    const officerAccounts = db.profiles
      .filter((profile) => profile.role === 'sfc_officer')
      .map((profile) => ({
        id: profile.id,
        fullName: profile.full_name,
        email: db.users.find((user) => user.id === profile.id)?.email ?? '',
        accountStatus: profile.account_status,
        createdAt: profile.created_at,
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    return sendJson(res, req, 200, { officerAccounts });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, req, 400, { error: 'Invalid JSON request body.' });
  }
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (fullName.length < 2 || fullName.length > 120) {
    return sendJson(res, req, 400, { error: 'Full name must be between 2 and 120 characters.' });
  }
  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    return sendJson(res, req, 400, { error: 'Please provide a valid email address.' });
  }
  const passwordError = validatePassword(password);
  if (passwordError) {
    return sendJson(res, req, 400, { error: passwordError });
  }
  if (db.users.some((user) => user.email === email)) {
    return sendJson(res, req, 409, { error: 'An account with this email address already exists.' });
  }

  const now = new Date().toISOString();
  const userId = crypto.randomUUID();
  db.users.push({ id: userId, email, password_hash: hashPassword(password), created_at: now });
  db.profiles.push({
    id: userId,
    full_name: fullName,
    role: 'sfc_officer',
    account_status: 'active',
    created_at: now,
    updated_at: now,
  });
  db.audit_logs.push({
    id: crypto.randomUUID(),
    actor_id: caller.profile.id,
      action: 'officer_account_created',
    entity_type: 'profiles',
    entity_id: userId,
    metadata: { role: 'sfc_officer' },
    created_at: now,
  });
  saveDb(db);
  return sendJson(res, req, 201, {
    account: { id: userId, fullName, email, accountStatus: 'active', createdAt: now },
  });
}

async function handleAdminEvents(req, res) {
  const db = loadDb();
  const caller = requireLocalRole(req, res, db, ['system_admin'], 'System Administrator permission required.');
  if (!caller) return;
  const events = db.events || (db.events = []);

  if (req.method === 'GET') {
    return sendJson(res, req, 200, {
      events: [...events].sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map(mapLocalAdminEvent),
    });
  }

  let body;
  try { body = await readJsonBody(req); } catch {
    return sendJson(res, req, 400, { error: 'Invalid JSON request body.' });
  }
  if (req.method === 'PATCH') {
    const eventId = String(body.eventId || '');
    const status = body.status;
    if (!UUID_REGEX.test(eventId) || !['draft', 'published', 'cancelled'].includes(status)) {
      return sendJson(res, req, 400, { error: 'Choose a valid event and status.' });
    }
    const event = events.find((item) => item.id === eventId);
    if (!event) return sendJson(res, req, 404, { error: 'Event not found.' });
    event.status = status;
    event.updated_at = new Date().toISOString();
    db.audit_logs.push({
      id: crypto.randomUUID(), actor_id: caller.profile.id,
      action: status === 'published' ? 'event_published' : 'event_status_changed',
      entity_type: 'events', entity_id: event.id, metadata: { status }, created_at: event.updated_at,
    });
    saveDb(db);
    return sendJson(res, req, 200, { event: mapLocalAdminEvent(event) });
  }

  const title = String(body.title || '').trim();
  const description = String(body.description || '').trim();
  const category = String(body.category || 'Fellowship').trim();
  const location = String(body.location || '').trim();
  const startsAtDate = new Date(body.startsAt);
  const endsAtDate = body.endsAt ? new Date(body.endsAt) : null;
  const status = body.status === 'published' ? 'published' : 'draft';
  if (title.length < 2 || title.length > 160) return sendJson(res, req, 400, { error: 'Event title must be 2 to 160 characters.' });
  if (description.length > 4000) return sendJson(res, req, 400, { error: 'Event description must be 4,000 characters or fewer.' });
  if (category.length > 80 || location.length > 240) return sendJson(res, req, 400, { error: 'Category or location is too long.' });
  if (Number.isNaN(startsAtDate.getTime()) || (endsAtDate && Number.isNaN(endsAtDate.getTime()))) {
    return sendJson(res, req, 400, { error: 'Enter a valid event start and end date.' });
  }
  if (endsAtDate && endsAtDate < startsAtDate) return sendJson(res, req, 400, { error: 'Event end must be after its start.' });

  const now = new Date().toISOString();
  const event = {
    id: crypto.randomUUID(), title, description, category,
    starts_at: startsAtDate.toISOString(), ends_at: endsAtDate?.toISOString() ?? null,
    location, status, created_by: caller.profile.id, created_at: now, updated_at: now,
  };
  events.push(event);
  db.audit_logs.push({
    id: crypto.randomUUID(), actor_id: caller.profile.id,
    action: status === 'published' ? 'event_created_and_published' : 'event_created',
    entity_type: 'events', entity_id: event.id, metadata: { status }, created_at: now,
  });
  saveDb(db);
  return sendJson(res, req, 201, { event: mapLocalAdminEvent(event) });
}

async function handleAdminEventAttendance(req, res, url) {
  const db = loadDb();
  const caller = requireLocalRole(req, res, db, ['system_admin'], 'System Administrator permission required.');
  if (!caller) return;
  if (req.method !== 'GET') return sendJson(res, req, 405, { error: 'Method not allowed.' });

  const eventId = url.searchParams.get('eventId') || '';
  if (!UUID_REGEX.test(eventId)) return sendJson(res, req, 400, { error: 'Choose a valid event.' });
  const event = (db.events || []).find((item) => item.id === eventId);
  if (!event) return sendJson(res, req, 404, { error: 'Event not found.' });

  const attendance = (db.attendance || [])
    .filter((row) => row.event_id === eventId)
    .sort((a, b) => b.checked_in_at.localeCompare(a.checked_in_at))
    .map((row) => {
      const student = (db.students || []).find((item) => item.id === row.student_id);
      const studentProfile = (db.profiles || []).find((item) => item.id === student?.profile_id);
      const church = (db.churches || []).find((item) => item.id === student?.church_id);
      const officer = (db.profiles || []).find((item) => item.id === row.checker_id);
      return {
        id: row.id,
        studentName: studentProfile?.full_name || 'Unknown student',
        studentNumber: student?.student_number || '',
        churchName: church?.name || 'Unknown church',
        officerName: officer?.full_name || 'Unknown Officer',
        method: row.method,
        checkedInAt: row.checked_in_at,
        status: row.status,
      };
    });
  return sendJson(res, req, 200, { event: { id: event.id, title: event.title }, attendance });
}

function mapLocalAdminEvent(event) {
  return {
    id: event.id, title: event.title, description: event.description ?? '',
    category: event.category ?? 'Fellowship', startsAt: event.starts_at,
    endsAt: event.ends_at ?? null, location: event.location ?? '', status: event.status,
    createdAt: event.created_at,
  };
}

async function handleChangePassword(req, res) {
  const db = loadDb();
  const caller = requireLocalRole(req, res, db, ['system_admin'], 'System Administrator permission required.');
  if (!caller) return;
  let body;
  try { body = await readJsonBody(req); } catch {
    return sendJson(res, req, 400, { error: 'Invalid JSON request body.' });
  }
  const currentPassword = String(body.currentPassword || '');
  const newPassword = String(body.newPassword || '');
  if (!currentPassword) return sendJson(res, req, 400, { error: 'Enter your current password.' });
  if (newPassword.length < 8 || newPassword.length > 128) {
    return sendJson(res, req, 400, { error: 'New password must be between 8 and 128 characters.' });
  }
  if (newPassword === currentPassword) {
    return sendJson(res, req, 400, { error: 'Choose a password different from your current one.' });
  }
  if (!verifyPassword(currentPassword, caller.user.password_hash)) {
    return sendJson(res, req, 400, { error: 'Current password is incorrect.' });
  }
  caller.user.password_hash = hashPassword(newPassword);
  const now = new Date().toISOString();
  db.audit_logs.push({
    id: crypto.randomUUID(), actor_id: caller.profile.id,
    action: 'system_admin_password_changed', entity_type: 'profiles',
    entity_id: caller.profile.id, metadata: {}, created_at: now,
  });
  saveDb(db);
  return sendJson(res, req, 200, { message: 'Password updated successfully.' });
}

async function handleOfficerAttendance(req, res) {
  const db = loadDb();
  const caller = requireLocalRole(req, res, db, ['sfc_officer'], 'Active SFC Officer permission required.');
  if (!caller) return;

  if (req.method === 'GET') {
    const events = (db.events || [])
      .filter((event) => event.status === 'published')
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .map((event) => ({ id: event.id, title: event.title, startsAt: event.starts_at, location: event.location }));
    return sendJson(res, req, 200, { events });
  }

  let body;
  try { body = await readJsonBody(req); } catch {
    return sendJson(res, req, 400, { error: 'Invalid JSON request body.' });
  }
  const eventId = String(body.eventId || '');
  const method = body.method;
  if (!UUID_REGEX.test(eventId) || !['qr', 'manual'].includes(method)) {
    return sendJson(res, req, 400, { error: 'Choose a published event and a valid attendance method.' });
  }
  const event = (db.events || []).find((item) => item.id === eventId && item.status === 'published');
  if (!event) return sendJson(res, req, 404, { error: 'Published event not found.' });

  let student;
  if (method === 'qr') {
    const qrToken = String(body.qrToken || '').trim();
    if (qrToken.length < 20 || qrToken.length > 256) {
      return sendJson(res, req, 400, { error: 'The scanned QR code is invalid.' });
    }
    const credential = (db.qr_credentials || []).find(
      (item) => item.token_hash === sha256Hex(qrToken) && item.status === 'active',
    );
    if (!credential) return sendJson(res, req, 404, { error: 'QR pass is invalid or revoked.' });
    student = db.students.find((item) => item.id === credential.student_id);
  } else {
    const studentNumber = String(body.studentNumber || '').trim().toUpperCase();
    if (!STUDENT_ID_REGEX.test(studentNumber)) {
      return sendJson(res, req, 400, { error: 'Enter a valid Student ID.' });
    }
    student = db.students.find((item) => item.student_number === studentNumber);
  }

  if (!student || student.approval_status !== 'approved') {
    return sendJson(res, req, 404, { error: 'An active approved student was not found.' });
  }
  const studentProfile = db.profiles.find((item) => item.id === student.profile_id && item.account_status === 'active');
  const church = db.churches.find((item) => item.id === student.church_id);
  if (!studentProfile || studentProfile.role !== 'student') {
    return sendJson(res, req, 403, { error: 'Student account is not active.' });
  }

  const attendance = db.attendance || (db.attendance = []);
  const previous = attendance.find((row) => row.event_id === eventId && row.student_id === student.id && row.status === 'present');
  if (previous) {
    return sendJson(res, req, 200, {
      status: 'already_present',
      student: { fullName: studentProfile.full_name, studentNumber: student.student_number, churchName: church?.name ?? '' },
      eventTitle: event.title,
      checkedInAt: previous.checked_in_at,
    });
  }

  const checkedInAt = new Date().toISOString();
  const row = {
    id: crypto.randomUUID(),
    event_id: eventId,
    student_id: student.id,
    checker_id: caller.profile.id,
    checked_in_at: checkedInAt,
    method,
    status: 'present',
  };
  attendance.push(row);
  db.audit_logs.push({
    id: crypto.randomUUID(),
    actor_id: caller.profile.id,
    action: 'attendance_recorded',
    entity_type: 'attendance',
    entity_id: row.id,
    metadata: { event_id: eventId, student_id: student.id, method },
    created_at: checkedInAt,
  });
  saveDb(db);
  return sendJson(res, req, 200, {
    status: 'present',
    student: { fullName: studentProfile.full_name, studentNumber: student.student_number, churchName: church?.name ?? '' },
    eventTitle: event.title,
    checkedInAt,
  });
}

async function handleStudentPortal(req, res) {
  const db = loadDb();
  const caller = requireLocalRole(req, res, db, ['student'], 'Student account required.');
  if (!caller) return;

  const student = db.students.find((s) => s.profile_id === caller.profile.id);
  if (!student || student.approval_status !== 'approved') {
    return sendJson(res, req, 403, { error: 'Student account is not approved.' });
  }

  if (req.method === 'PATCH') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, req, 400, { error: 'Invalid JSON body.' });
    }
    const allowed = {
      phoneNumber: 'phone_number',
      birthdate: 'birthdate',
      schoolName: 'school_name',
      yearLevel: 'year_level',
      emergencyContactName: 'emergency_contact_name',
      emergencyContactPhone: 'emergency_contact_phone',
      lifeVerse: 'life_verse',
    };
    for (const [apiField, dbField] of Object.entries(allowed)) {
      if (body[apiField] === undefined) continue;
      if (body[apiField] !== null && typeof body[apiField] !== 'string') {
        return sendJson(res, req, 400, { error: `Invalid value for ${apiField}.` });
      }
      const value = typeof body[apiField] === 'string' ? body[apiField].trim() : null;
      if (value && value.length > 500) return sendJson(res, req, 400, { error: `${apiField} is too long.` });
      if (apiField === 'birthdate' && value && !isValidIsoDate(value)) {
        return sendJson(res, req, 400, { error: 'Enter a valid birthdate (YYYY-MM-DD).' });
      }
      student[dbField] = value || null;
    }
    student.updated_at = new Date().toISOString();
    saveDb(db);
  }

  const church = db.churches.find((c) => c.id === student.church_id);
  const activeQr = db.qr_credentials.find(
    (q) => q.student_id === student.id && q.status === 'active',
  );

  return sendJson(res, req, 200, {
    profile: {
      id: caller.profile.id,
      fullName: caller.profile.full_name,
      role: caller.profile.role,
    },
    student: {
      id: student.id,
      studentNumber: student.student_number,
      approvalStatus: student.approval_status,
      approvedAt: student.approved_at,
      phoneNumber: student.phone_number,
      birthdate: student.birthdate,
      schoolName: student.school_name,
      yearLevel: student.year_level,
      emergencyContactName: student.emergency_contact_name,
      emergencyContactPhone: student.emergency_contact_phone,
      lifeVerse: student.life_verse,
      church: church
        ? { id: church.id, name: church.name, branch_code: church.branch_code }
        : null,
    },
    qrToken: activeQr ? decryptQrToken(activeQr.encrypted_token) : null,
    upcomingEvents: (db.events || []).filter((event) => event.status === 'published')
      .sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at)).slice(0, 100).map((event) => ({
        id: event.id,
        title: event.title,
        description: event.description || '',
        category: event.category || 'Fellowship',
        dateLabel: new Date(event.starts_at).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }),
        timeLabel: event.ends_at
          ? `${new Date(event.starts_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} – ${new Date(event.ends_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
          : new Date(event.starts_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
        location: event.location || '',
      })),
    attendanceHistory: (db.attendance || [])
      .filter((row) => row.student_id === student.id && row.status === 'present')
      .sort((a, b) => b.checked_in_at.localeCompare(a.checked_in_at))
      .map((row) => {
        const event = (db.events || []).find((item) => item.id === row.event_id);
        return {
          id: row.id,
          eventName: event?.title ?? 'SFC Gathering',
          date: new Date(row.checked_in_at).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }),
          category: event?.category ?? 'Fellowship',
          status: 'Checked in',
          checkInTime: new Date(row.checked_in_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
          method: row.method,
        };
      }),
  });
}

// ---------------------------------------------------------------------------
// Server Setup
// ---------------------------------------------------------------------------

export async function handleLocalDevRequest(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(res, req);
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const { pathname } = url;

  try {
    if (req.method === 'GET' && pathname === '/health') {
      return sendJson(res, req, 200, { ok: true, mode: 'local-dev' });
    }
    if (req.method === 'GET' && pathname === '/rest/v1/churches') {
      return await handleGetChurches(req, res, url);
    }
    if (req.method === 'POST' && pathname === '/functions/v1/register-student') {
      return await handleRegisterStudent(req, res);
    }
    if (req.method === 'POST' && pathname === '/functions/v1/login-student') {
      return await handleLoginStudent(req, res);
    }
    if (req.method === 'POST' && pathname === '/auth/v1/token') {
      return await handleLoginStaffOrAdmin(req, res);
    }
    if (req.method === 'GET' && pathname === '/functions/v1/account-session') {
      return await handleAccountSession(req, res);
    }
    if ((req.method === 'GET' || req.method === 'POST') && pathname === '/functions/v1/officer-accounts') {
      return await handleOfficerAccounts(req, res);
    }
    if (['GET', 'POST', 'PATCH'].includes(req.method) && pathname === '/functions/v1/admin-events') {
      return await handleAdminEvents(req, res);
    }
    if (['GET', 'POST', 'PATCH'].includes(req.method) && pathname === '/functions/v1/admin-event-attendance') {
      return await handleAdminEventAttendance(req, res, url);
    }
    if (req.method === 'POST' && pathname === '/functions/v1/change-password') {
      return await handleChangePassword(req, res);
    }
    if ((req.method === 'GET' || req.method === 'POST') && pathname === '/functions/v1/officer-attendance') {
      return await handleOfficerAttendance(req, res);
    }
    if ((req.method === 'GET' || req.method === 'PATCH') && pathname === '/functions/v1/student-portal') {
      return await handleStudentPortal(req, res);
    }

    return sendJson(res, req, 404, { error: `Route not found: ${req.method} ${pathname}` });
  } catch (err) {
    console.error('Local dev server error:', err);
    return sendJson(res, req, 500, { error: 'Internal local dev server error.' });
  }
}

export function createLocalDevServer() {
  loadDb();
  return http.createServer(handleLocalDevRequest);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createLocalDevServer();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`SFC local dev backend listening on http://127.0.0.1:${PORT}`);
    console.log('Seeded local admin (dev only): admin@sfc.local / Admin12345!');
  });
}
