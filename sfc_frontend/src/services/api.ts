import axios from 'axios'
import type {
  AnnouncementItem,
  LoginPayload,
  StudentProfile,
  UpcomingEvent,
} from '@/types/sfc'

/**
 * HTTP client configured for localhost dev server (http://127.0.0.1:54321)
 * and future Supabase Edge Functions / REST endpoints.
 */
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_SUPABASE_URL || import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:54321',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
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
}

export const sfcApi = {
  async loginStudent(payload: LoginPayload): Promise<{ profile: StudentProfile; token: string }> {
    const studentId = payload.identifier.trim().toUpperCase()
    const { data: loginData } = await apiClient.post<BackendLoginResponse>(
      '/functions/v1/login-student',
      {
        studentId,
        password: payload.password,
      },
    )

    const token = loginData.session.access_token
    localStorage.setItem('sfc_access_token', token)

    const { data: portalData } = await apiClient.get<BackendPortalResponse>(
      '/functions/v1/student-portal',
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    )

    const churchName = portalData.student.church?.name ?? 'SFC Member Church'
    const branchCode = portalData.student.church?.branch_code ?? ''

    return {
      token,
      profile: {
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
        gatheringsAttended: 0,
        phoneNumber: portalData.student.phoneNumber ?? '',
        birthdate: portalData.student.birthdate ?? '',
        schoolName: portalData.student.schoolName ?? '',
        yearLevel: portalData.student.yearLevel ?? '',
        emergencyContactName: portalData.student.emergencyContactName ?? '',
        emergencyContactPhone: portalData.student.emergencyContactPhone ?? '',
        lifeVerse: portalData.student.lifeVerse ?? '',
        recentRecords: [],
      },
    }
  },
}
