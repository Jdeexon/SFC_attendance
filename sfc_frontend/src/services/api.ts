import axios from 'axios'
import type {
  AccountRole,
  AnnouncementItem,
  ChurchBranch,
  LoginPayload,
  RegisterStudentPayload,
  StudentOptionalDetails,
  StudentProfile,
  OfficerAccount,
  OfficerEvent,
  OfficerCheckInResult,
  AdminEvent,
  AdminEventAttendance,
  UpcomingEvent,
} from '@/types/sfc'

/**
 * HTTP client for the localhost contract server or Supabase REST/Edge Functions.
 */
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_SUPABASE_URL || import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:54321',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(import.meta.env.VITE_SUPABASE_ANON_KEY
      ? { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY }
      : {}),
  },
})

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('sfc_access_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export const DEMO_STUDENT_PROFILE: StudentProfile = {
  studentId: 'TPC-00001',
  fullName: 'Hannah Grace Morales',
  churchName: 'Tuguegarao',
  branchCode: 'TPC',
  approvalStatus: 'approved',
  fellowshipGroup: 'Tuguegarao (Provisional)',
  memberSince: 'August 2024',
  qrToken: 'sfc_qr_demo_8f4c2b9a1e7d',
  attendanceRate: 94,
  gatheringsAttended: 32,
  phoneNumber: '',
  birthdate: '',
  schoolName: '',
  yearLevel: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  lifeVerse: 'Colossians 3:23 — Whatever you do, work at it with all your heart, as working for the Lord.',
  recentRecords: [
    {
      id: 'att-101',
      eventName: 'SFC Weekly Fellowship & Word',
      date: 'Nov 27, 2026',
      category: 'Fellowship',
      status: 'Checked in',
      checkInTime: '5:24 PM',
      method: 'qr',
    },
    {
      id: 'att-102',
      eventName: 'Midweek Scripture Study',
      date: 'Nov 24, 2026',
      category: 'Bible Study',
      status: 'Checked in',
      checkInTime: '4:02 PM',
      method: 'qr',
    },
    {
      id: 'att-103',
      eventName: 'Lord’s Day Worship Service',
      date: 'Nov 22, 2026',
      category: 'Worship Service',
      status: 'Served',
      checkInTime: '9:15 AM',
      method: 'manual',
    },
  ],
}

export const DEMO_UPCOMING_EVENTS: UpcomingEvent[] = [
  {
    id: 'evt-201',
    title: 'SFC Weekly Fellowship & Word',
    dateLabel: 'Friday, Dec 11, 2026',
    timeLabel: '5:30 PM – 7:30 PM',
    location: 'Main Fellowship Hall (Provisional)',
    category: 'Fellowship',
    description: 'Worship, Scripture teaching, and small-group prayer across participating churches.',
  },
  {
    id: 'evt-202',
    title: 'Midweek Bible Study',
    dateLabel: 'Wednesday, Dec 16, 2026',
    timeLabel: '4:00 PM – 5:30 PM',
    location: 'Study Room B (Provisional)',
    category: 'Bible Study',
    description: 'Interactive study on Colossians 1–3. Bring your Bible and notebook.',
  },
  {
    id: 'evt-203',
    title: 'Year-End Student Thanksgiving Gathering',
    dateLabel: 'Saturday, Dec 19, 2026',
    timeLabel: '2:00 PM – 6:00 PM',
    location: 'To be announced',
    category: 'Conference',
    description: 'Joint fellowship and testimonies from all active SFC church branches.',
  },
]

export const DEMO_ANNOUNCEMENTS: AnnouncementItem[] = [
  {
    id: 'ann-101',
    title: 'Bring Your Permanent QR Pass to All Gatherings',
    publishedAt: 'Dec 4, 2026',
    summary:
      'Your single permanent QR code works across every SFC event. Save a copy to your phone or open the My QR tab at check-in.',
  },
  {
    id: 'ann-102',
    title: 'Complete Your Optional Student Profile Details',
    publishedAt: 'Dec 2, 2026',
    summary:
      'Update your contact number, school/year level, and emergency contact inside the Profile tab so coordinators can reach you.',
  },
]

interface BackendLoginResponse {
  session: { access_token: string }
  profile: { id: string; fullName: string; role: string }
  student: {
    id: string
    studentNumber: string
    approvalStatus: 'pending' | 'approved' | 'rejected'
    church: { id: string; name: string; branch_code: string } | null
  }
}

interface BackendPortalResponse {
  profile: { id: string; fullName: string; role: string }
  student: {
    id: string
    studentNumber: string
    approvalStatus: 'pending' | 'approved' | 'rejected'
    approvedAt: string | null
    phoneNumber: string | null
    birthdate: string | null
    schoolName: string | null
    yearLevel: string | null
    emergencyContactName: string | null
    emergencyContactPhone: string | null
    lifeVerse: string | null
    church: { id: string; name: string; branch_code: string } | null
  }
  qrToken: string | null
  upcomingEvents?: UpcomingEvent[]
  announcements?: AnnouncementItem[]
  attendanceHistory?: StudentProfile['recentRecords']
}

interface BackendAccountSession {
  profile: {
    id: string
    fullName: string
    role: AccountRole
    accountStatus: 'active' | 'disabled'
  }
}

export const sfcApi = {
  async loginEmailAccount(payload: LoginPayload): Promise<{
    fullName: string
    role: Exclude<AccountRole, 'student'>
    officerAccounts: OfficerAccount[]
  }> {
    const { data } = await apiClient.post<{
      access_token?: string
      session?: { access_token: string }
    }>('/auth/v1/token?grant_type=password', {
      email: payload.identifier.trim().toLowerCase(),
      password: payload.password,
    })
    const token = data.access_token ?? data.session?.access_token
    if (!token) throw new Error('Login response did not contain an access token.')
    localStorage.setItem('sfc_access_token', token)
    try {
      const { data: accountData } = await apiClient.get<BackendAccountSession>('/functions/v1/account-session')
      if (accountData.profile.role === 'student') {
        throw new Error('Students must sign in using their Student ID.')
      }
      if (accountData.profile.role !== 'system_admin' && accountData.profile.role !== 'sfc_officer') {
        throw new Error('This account cannot access the SFC portal.')
      }
      let officerAccounts: OfficerAccount[] = []
      if (accountData.profile.role === 'system_admin') {
        officerAccounts = await sfcApi.getOfficerAccounts()
      }
      return {
        fullName: accountData.profile.fullName,
        role: accountData.profile.role,
        officerAccounts,
      }
    } catch (error) {
      localStorage.removeItem('sfc_access_token')
      throw error
    }
  },

  async getAccountSession(): Promise<BackendAccountSession> {
    const { data } = await apiClient.get<BackendAccountSession>('/functions/v1/account-session')
    return data
  },

  async getOfficerAccounts(): Promise<OfficerAccount[]> {
    const { data } = await apiClient.get<{ officerAccounts: OfficerAccount[] }>('/functions/v1/officer-accounts')
    return data.officerAccounts
  },

  async createOfficerAccount(payload: { fullName: string; email: string; password: string }): Promise<void> {
    await apiClient.post('/functions/v1/officer-accounts', payload)
  },

  async getAdminEventAttendance(eventId: string): Promise<AdminEventAttendance[]> {
    const { data } = await apiClient.get<{ attendance: AdminEventAttendance[] }>(
      '/functions/v1/admin-event-attendance', { params: { eventId } },
    )
    return data.attendance
  },
  async getAdminEvents(): Promise<AdminEvent[]> {
    const { data } = await apiClient.get<{ events: AdminEvent[] }>('/functions/v1/admin-events')
    return data.events
  },

  async createAdminEvent(payload: {
    title: string
    description: string
    category: string
    startsAt: string
    endsAt: string | null
    location: string
    status: 'draft' | 'published'
  }): Promise<void> {
    await apiClient.post('/functions/v1/admin-events', payload)
  },

  async setAdminEventStatus(eventId: string, status: 'draft' | 'published' | 'cancelled'): Promise<void> {
    await apiClient.patch('/functions/v1/admin-events', { eventId, status })
  },

  async changeSystemAdminPassword(payload: { currentPassword: string; newPassword: string }): Promise<void> {
    await apiClient.post('/functions/v1/change-password', payload)
  },

  async getOfficerEvents(): Promise<OfficerEvent[]> {
    const { data } = await apiClient.get<{ events: OfficerEvent[] }>('/functions/v1/officer-attendance')
    return data.events
  },

  async recordOfficerAttendance(payload: { eventId: string; method: 'qr' | 'manual'; qrToken?: string; studentNumber?: string }): Promise<OfficerCheckInResult> {
    const { data } = await apiClient.post<OfficerCheckInResult>('/functions/v1/officer-attendance', payload)
    return data
  },

  async getActiveChurches(): Promise<ChurchBranch[]> {
    const { data } = await apiClient.get<ChurchBranch[]>('/rest/v1/churches', {
      params: { select: 'id,name,branch_code', is_active: 'eq.true', order: 'name.asc' },
    })
    return data
  },

  async registerStudent(payload: RegisterStudentPayload): Promise<{ message: string }> {
    const { data } = await apiClient.post<{ message?: string }>('/functions/v1/register-student', payload)
    return {
      message: data.message ?? 'Your Student ID was sent to your email address.',
    }
  },

  async loginStudent(payload: LoginPayload): Promise<{
    profile: StudentProfile
    token: string
    events: UpcomingEvent[]
    announcements: AnnouncementItem[]
  }> {
    const studentId = payload.identifier.trim().toUpperCase()
    const { data: loginData } = await apiClient.post<BackendLoginResponse>(
      '/functions/v1/login-student',
      {
        studentId,
        password: payload.password,
      },
    )

    const token = loginData.session.access_token
    const { data: portalData } = await apiClient.get<BackendPortalResponse>(
      '/functions/v1/student-portal',
      { headers: { Authorization: `Bearer ${token}` } },
    )
    localStorage.setItem('sfc_access_token', token)

    return {
      token,
      profile: mapStudentPortal(portalData),
      events: portalData.upcomingEvents ?? [],
      announcements: portalData.announcements ?? [],
    }
  },

  async getStudentPortal(): Promise<{ profile: StudentProfile; events: UpcomingEvent[]; announcements: AnnouncementItem[] }> {
    const { data } = await apiClient.get<BackendPortalResponse>('/functions/v1/student-portal')
    return {
      profile: mapStudentPortal(data),
      events: data.upcomingEvents ?? [],
      announcements: data.announcements ?? [],
    }
  },

  async updateStudentProfile(details: StudentOptionalDetails): Promise<void> {
    await apiClient.patch('/functions/v1/student-portal', {
      phoneNumber: details.phoneNumber,
      birthdate: details.birthdate || null,
      schoolName: details.schoolName,
      yearLevel: details.yearLevel,
      emergencyContactName: details.emergencyContactName,
      emergencyContactPhone: details.emergencyContactPhone,
      lifeVerse: details.lifeVerse,
    })
  },
}

function mapStudentPortal(portalData: BackendPortalResponse): StudentProfile {
  const churchName = portalData.student.church?.name ?? 'SFC Member Church'
  const branchCode = portalData.student.church?.branch_code ?? ''

  return {
    studentId: portalData.student.studentNumber,
    fullName: portalData.profile.fullName,
    churchName,
    branchCode,
    approvalStatus: portalData.student.approvalStatus,
    fellowshipGroup: `${churchName} Branch`,
    memberSince: portalData.student.approvedAt
      ? new Date(portalData.student.approvedAt).toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
        })
      : 'Recently Approved',
    qrToken: portalData.qrToken ?? '',
    attendanceRate: 0,
    phoneNumber: portalData.student.phoneNumber ?? '',
    birthdate: portalData.student.birthdate ?? '',
    schoolName: portalData.student.schoolName ?? '',
    yearLevel: portalData.student.yearLevel ?? '',
    emergencyContactName: portalData.student.emergencyContactName ?? '',
    emergencyContactPhone: portalData.student.emergencyContactPhone ?? '',
    lifeVerse: portalData.student.lifeVerse ?? '',
    recentRecords: portalData.attendanceHistory ?? [],
    gatheringsAttended: (portalData.attendanceHistory ?? []).length,
  }
}
