import axios from 'axios'
import type { LoginPayload, StudentProfile } from '@/types/sfc'

/**
 * Axios client pre-configured for future Django + Django REST Framework backend.
 * Currently uses graceful placeholder data for frontend presentation.
 */
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1',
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
  studentId: 'SFC-2026-0418',
  fullName: 'Hannah Grace Morales',
  fellowshipGroup: 'Anchored in Grace Fellowship',
  memberSince: 'August 2024',
  qrToken: 'SFC:TPC:SFC-2026-0418:VERIFIED',
  attendanceRate: 94,
  gatheringsAttended: 32,
  lifeVerse: 'Colossians 3:23 — Whatever you do, work at it with all your heart, as working for the Lord.',
  recentRecords: [
    {
      id: 'att-101',
      eventName: 'SFC Weekly Fellowship & Word',
      date: 'Nov 27, 2026',
      category: 'Fellowship',
      status: 'Present',
      checkInTime: '5:24 PM',
    },
    {
      id: 'att-102',
      eventName: 'Midweek Scripture Study',
      date: 'Nov 24, 2026',
      category: 'Bible Study',
      status: 'Present',
      checkInTime: '4:02 PM',
    },
    {
      id: 'att-103',
      eventName: 'Lord’s Day Worship Service',
      date: 'Nov 22, 2026',
      category: 'Worship Service',
      status: 'Served',
      checkInTime: '9:15 AM',
    },
  ],
}

export const sfcApi = {
  async loginStudent(payload: LoginPayload): Promise<{ profile: StudentProfile; token: string }> {
    // Future Django DRF + SimpleJWT endpoint: POST /api/v1/auth/token/
    await new Promise((resolve) => setTimeout(resolve, 650))
    const trimmed = payload.identifier.trim()
    const isCode = trimmed.toUpperCase().startsWith('SFC-')
    return {
      token: 'demo-sfc-preview-jwt-token',
      profile: {
        ...DEMO_STUDENT_PROFILE,
        studentId: isCode ? trimmed.toUpperCase() : DEMO_STUDENT_PROFILE.studentId,
      },
    }
  },
}
