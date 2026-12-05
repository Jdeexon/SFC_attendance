/**
 * SFC Localhost-Only Development Backend
 *
 * Mimics the Supabase REST & Edge Functions contracts locally without Docker/Supabase CLI
 * so Registration, Branch Confirmation, Admin Approval, and Student ID Login can be built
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
  { name: 'Sisim', branch_code: 'SISM' },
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
  const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  if (!decoded.sub || decoded.exp < Math.floor(Date.now() / 1000)) return null;
  return decoded;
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
    qr_credentials: [],
    audit_logs: [],
  };
}

function loadDb() {
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialDb();
    saveDb(initial);
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}

function saveDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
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
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  return JSON.parse(raw);
}

function getAuthenticatedCaller(req, db) {
  const claims = verifyLocalSessionToken(req.headers.authorization);
  if (!claims) return null;
  const profile = db.profiles.find((p) => p.id === claims.sub);
  const user = db.users.find((u) => u.id === claims.sub);
  if (!profile || !user || profile.account_status !== 'active') return null;
  return { user, profile };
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
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, req, 400, { error: 'Invalid JSON request body.' });
  }

  const fullName = String(body.fullName || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const churchId = String(body.churchId || '').trim();

  if (fullName.length < 2 || fullName.length > 120) {
    return sendJson(res, req, 400, { error: 'Full name must be between 2 and 120 characters.' });
  }
  if (!EMAIL_REGEX.test(email)) {
    return sendJson(res, req, 400, { error: 'Please provide a valid email address.' });
  }
  if (password.length < 8) {
    return sendJson(res, req, 400, { error: 'Password must be at least 8 characters long.' });
  }
  if (!UUID_REGEX.test(churchId)) {
    return sendJson(res, req, 400, { error: 'Please select a valid church branch.' });
  }
  if (body.branchConfirmed !== true) {
    return sendJson(res, req, 400, {
      error: 'Please confirm your selected church branch before submitting.',
    });
  }
  if (body.privacyConsent !== true) {
    return sendJson(res, req, 400, {
      error: 'You must agree to the Data Privacy Notice to register.',
    });
  }

  const db = loadDb();
  const church = db.churches.find((c) => c.id === churchId);
  if (!church || !church.is_active) {
    return sendJson(res, req, 400, { error: 'Selected church branch is not available.' });
  }

  if (db.users.some((u) => u.email === email)) {
    return sendJson(res, req, 409, { error: 'An account with this email address already exists.' });
  }

  const now = new Date().toISOString();
  const userId = crypto.randomUUID();
  const studentRecordId = crypto.randomUUID();

  db.users.push({
    id: userId,
    email,
    password_hash: hashPassword(password),
    created_at: now,
  });

  db.profiles.push({
    id: userId,
    full_name: fullName,
    role: 'student',
    account_status: 'active',
    created_at: now,
    updated_at: now,
  });

  db.students.push({
    id: studentRecordId,
    profile_id: userId,
    church_id: church.id,
    student_number: null,
    approval_status: 'pending',
    privacy_consent_at: now,
    branch_confirmed_at: now,
    approved_at: null,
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

  db.audit_logs.push({
    id: crypto.randomUUID(),
    actor_id: userId,
    action: 'student_registered',
    entity_type: 'students',
    entity_id: studentRecordId,
    metadata: {
      church_id: church.id,
      church_name: church.name,
      branch_code: church.branch_code,
    },
    created_at: now,
  });

  saveDb(db);

  return sendJson(res, req, 201, {
    status: 'pending',
    studentRecordId,
    churchName: church.name,
    message:
      'Registration submitted. An SFC administrator will review your request and email your Student ID once approved.',
  });
}

async function handleLoginStudent(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, req, 400, { error: 'Invalid JSON request body.' });
  }

  const studentNumber = String(body.studentId || '').trim().toUpperCase();
  const password = String(body.password || '');

  if (!STUDENT_ID_REGEX.test(studentNumber) || !password) {
    return sendJson(res, req, 401, { error: 'Invalid Student ID or password.' });
  }

  const db = loadDb();
  const student = db.students.find((s) => s.student_number === studentNumber);
  if (!student || student.approval_status !== 'approved') {
    return sendJson(res, req, 401, { error: 'Invalid Student ID or password.' });
  }

  const profile = db.profiles.find((p) => p.id === student.profile_id);
  const user = db.users.find((u) => u.id === student.profile_id);
  if (!profile || !user) {
    return sendJson(res, req, 401, { error: 'Invalid Student ID or password.' });
  }

  if (profile.account_status !== 'active') {
    return sendJson(res, req, 403, {
      error: 'Your account is currently disabled. Please contact an SFC administrator.',
    });
  }

  if (!verifyPassword(password, user.password_hash)) {
    return sendJson(res, req, 401, { error: 'Invalid Student ID or password.' });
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
    return sendJson(res, req, 403, {
      error: 'Students must sign in using their Student ID.',
    });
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
  const caller = getAuthenticatedCaller(req, db);
  if (!caller) return sendJson(res, req, 401, { error: 'Authentication required.' });
  if (!['student', 'attendance_staff', 'system_admin'].includes(caller.profile.role)) {
    return sendJson(res, req, 403, { error: 'This account does not have an SFC portal role.' });
  }
  return sendJson(res, req, 200, {
    profile: {
      id: caller.profile.id,
      fullName: caller.profile.full_name,
      role: caller.profile.role,
      accountStatus: caller.profile.account_status,
    },
  });
}

async function handleStaffAccounts(req, res) {
  const db = loadDb();
  const caller = getAuthenticatedCaller(req, db);
  if (!caller) return sendJson(res, req, 401, { error: 'Authentication required.' });
  if (caller.profile.role !== 'system_admin') {
    return sendJson(res, req, 403, { error: 'System Administrator permission required.' });
  }

  if (req.method === 'GET') {
    const staffAccounts = db.profiles
      .filter((profile) => profile.role === 'attendance_staff')
      .map((profile) => ({
        id: profile.id,
        fullName: profile.full_name,
        email: db.users.find((user) => user.id === profile.id)?.email ?? '',
        accountStatus: profile.account_status,
        createdAt: profile.created_at,
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    return sendJson(res, req, 200, { staffAccounts });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, req, 400, { error: 'Invalid JSON request body.' });
  }
  const fullName = String(body.fullName || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (fullName.length < 2 || fullName.length > 120) {
    return sendJson(res, req, 400, { error: 'Full name must be between 2 and 120 characters.' });
  }
  if (!EMAIL_REGEX.test(email)) {
    return sendJson(res, req, 400, { error: 'Please provide a valid email address.' });
  }
  if (password.length < 8) {
    return sendJson(res, req, 400, { error: 'Password must be at least 8 characters long.' });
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
    role: 'attendance_staff',
    account_status: 'active',
    created_at: now,
    updated_at: now,
  });
  db.audit_logs.push({
    id: crypto.randomUUID(),
    actor_id: caller.profile.id,
    action: 'staff_account_created',
    entity_type: 'profiles',
    entity_id: userId,
    metadata: { role: 'attendance_staff' },
    created_at: now,
  });
  saveDb(db);
  return sendJson(res, req, 201, {
    account: { id: userId, fullName, email, accountStatus: 'active', createdAt: now },
  });
}

async function handleApproveStudent(req, res) {
  const db = loadDb();
  const caller = getAuthenticatedCaller(req, db);
  if (!caller) {
    return sendJson(res, req, 401, { error: 'Authentication required.' });
  }
  if (caller.profile.role !== 'system_admin') {
    return sendJson(res, req, 403, { error: 'System Administrator permission required.' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, req, 400, { error: 'Invalid JSON request body.' });
  }

  const studentId = String(body.studentId || '').trim();
  const decision = body.decision;

  if (!UUID_REGEX.test(studentId)) {
    return sendJson(res, req, 400, { error: 'Valid studentId (UUID) is required.' });
  }
  if (decision !== 'approve' && decision !== 'reject') {
    return sendJson(res, req, 400, { error: 'decision must be "approve" or "reject".' });
  }

  const student = db.students.find((s) => s.id === studentId);
  if (!student) {
    return sendJson(res, req, 404, { error: 'Student registration not found.' });
  }
  if (student.approval_status !== 'pending') {
    return sendJson(res, req, 409, {
      error: `Student registration is already ${student.approval_status}.`,
    });
  }

  const now = new Date().toISOString();

  if (decision === 'reject') {
    const reason = body.rejectionReason ? String(body.rejectionReason).trim() : null;
    student.approval_status = 'rejected';
    student.rejection_reason = reason;
    student.updated_at = now;

    db.audit_logs.push({
      id: crypto.randomUUID(),
      actor_id: caller.profile.id,
      action: 'student_rejected',
      entity_type: 'students',
      entity_id: student.id,
      metadata: { rejection_reason: reason },
      created_at: now,
    });

    saveDb(db);
    return sendJson(res, req, 200, { status: 'rejected', studentId: student.id });
  }

  const church = db.churches.find((c) => c.id === student.church_id);
  if (!church) {
    return sendJson(res, req, 500, { error: 'Associated church branch not found.' });
  }

  const studentNumber = `${church.branch_code}-${String(church.next_sequence).padStart(5, '0')}`;
  church.next_sequence += 1;
  church.has_issued_ids = true;
  church.updated_at = now;

  student.student_number = studentNumber;
  student.approval_status = 'approved';
  student.approved_at = now;
  student.approved_by = caller.profile.id;
  student.rejection_reason = null;
  student.updated_at = now;

  const rawQrToken = generateOpaqueQrToken();
  const tokenHash = sha256Hex(rawQrToken);
  const encryptedToken = encryptQrToken(rawQrToken);

  db.qr_credentials.push({
    id: crypto.randomUUID(),
    student_id: student.id,
    token_hash: tokenHash,
    encrypted_token: encryptedToken,
    status: 'active',
    issued_at: now,
    issued_by: caller.profile.id,
    revoked_at: null,
    revoked_by: null,
    revocation_reason: null,
  });

  db.audit_logs.push({
    id: crypto.randomUUID(),
    actor_id: caller.profile.id,
    action: 'student_approved',
    entity_type: 'students',
    entity_id: student.id,
    metadata: {
      student_number: studentNumber,
      church_id: church.id,
      branch_code: church.branch_code,
    },
    created_at: now,
  });

  saveDb(db);

  const studentUser = db.users.find((u) => u.id === student.profile_id);
  const studentProfile = db.profiles.find((p) => p.id === student.profile_id);
  console.log(
    `[Local Dev Email Preview] To: ${studentUser?.email} | Name: ${studentProfile?.full_name} | Student ID: ${studentNumber}`,
  );

  return sendJson(res, req, 200, {
    status: 'approved',
    studentId: student.id,
    studentNumber,
    churchName: church.name,
    branchCode: church.branch_code,
    approvedAt: now,
    emailSent: false,
    emailNote: 'Localhost dev mode: Student ID printed to server console.',
  });
}

async function handleAdminRegistrations(req, res) {
  const db = loadDb();
  const caller = getAuthenticatedCaller(req, db);
  if (!caller) {
    return sendJson(res, req, 401, { error: 'Authentication required.' });
  }
  if (caller.profile.role !== 'system_admin') {
    return sendJson(res, req, 403, { error: 'System Administrator permission required.' });
  }

  const rows = db.students.map((s) => {
    const profile = db.profiles.find((p) => p.id === s.profile_id);
    const user = db.users.find((u) => u.id === s.profile_id);
    const church = db.churches.find((c) => c.id === s.church_id);
    return {
      id: s.id,
      fullName: profile?.full_name ?? '',
      email: user?.email ?? '',
      studentNumber: s.student_number,
      approvalStatus: s.approval_status,
      church: church ? { id: church.id, name: church.name, branch_code: church.branch_code } : null,
      createdAt: s.created_at,
      approvedAt: s.approved_at,
    };
  });

  return sendJson(res, req, 200, { registrations: rows });
}

async function handleStudentPortal(req, res) {
  const db = loadDb();
  const caller = getAuthenticatedCaller(req, db);
  if (!caller) {
    return sendJson(res, req, 401, { error: 'Authentication required.' });
  }
  if (caller.profile.role !== 'student') {
    return sendJson(res, req, 403, { error: 'Student account required.' });
  }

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
    if (req.method === 'POST' && pathname === '/functions/v1/approve-student') {
      return await handleApproveStudent(req, res);
    }
    if (req.method === 'GET' && pathname === '/functions/v1/admin-registrations') {
      return await handleAdminRegistrations(req, res);
    }
    if (req.method === 'GET' && pathname === '/functions/v1/account-session') {
      return await handleAccountSession(req, res);
    }
    if ((req.method === 'GET' || req.method === 'POST') && pathname === '/functions/v1/staff-accounts') {
      return await handleStaffAccounts(req, res);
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
