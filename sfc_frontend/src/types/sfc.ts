export interface MottoPillar {
  id: 'church' | 'bible' | 'christ'
  number: string
  title: string
  headingDisplay: string
  subtitle: string
  description: string
  reflection: string
  scriptureQuote: string
  scriptureReference: string
  image: string
  imageAlt: string
  darkTheme?: boolean
}

export interface MissionPillar {
  number: string
  title: string
  description: string
  iconName: 'heart' | 'book' | 'church' | 'hands'
}

export type StudentDashboardTab = 'qr' | 'events' | 'history' | 'profile'

export interface AttendanceEntry {
  id: string
  eventName: string
  date: string
  category: 'Fellowship' | 'Bible Study' | 'Worship Service' | 'Service'
  status: 'Checked in' | 'Present' | 'Served'
  checkInTime: string
  method?: 'qr' | 'manual'
}

export interface UpcomingEvent {
  id: string
  title: string
  dateLabel: string
  timeLabel: string
  location: string
  category: 'Fellowship' | 'Bible Study' | 'Worship Service' | 'Conference'
  description: string
}

export interface AnnouncementItem {
  id: string
  title: string
  publishedAt: string
  summary: string
}

export interface StudentOptionalDetails {
  phoneNumber: string
  birthdate: string
  schoolName: string
  yearLevel: string
  emergencyContactName: string
  emergencyContactPhone: string
  lifeVerse: string
}

export interface StudentProfile extends StudentOptionalDetails {
  studentId: string
  fullName: string
  churchName: string
  branchCode: string
  approvalStatus: 'pending' | 'approved' | 'rejected'
  fellowshipGroup: string
  memberSince: string
  qrToken: string
  attendanceRate: number
  gatheringsAttended: number
  recentRecords: AttendanceEntry[]
}

export type AccountRole = 'student' | 'sfc_officer' | 'system_admin'

export interface OfficerAccount {
  id: string
  fullName: string
  email: string
  accountStatus: 'active' | 'disabled'
  createdAt: string
}

export interface LoginPayload {
  identifier: string
  password: string
  rememberMe: boolean
}

export interface ChurchBranch {
  id: string
  name: string
  branch_code: string
}

export interface RegisterStudentPayload {
  fullName: string
  email: string
  password: string
  churchId: string
  branchConfirmed: boolean
  privacyConsent: boolean
}

export interface OfficerEvent {
  id: string
  title: string
  startsAt: string
  location: string | null
}

export interface OfficerCheckInResult {
  status: 'present' | 'already_present'
  student: { fullName: string; studentNumber: string; churchName: string }
  eventTitle: string
  checkedInAt: string
}

export interface AdminEventAttendance {
  id: string
  studentName: string
  studentNumber: string
  churchName: string
  officerName: string
  method: 'qr' | 'manual'
  checkedInAt: string
  status: 'present' | 'voided'
}
export interface AdminEvent {
  id: string
  title: string
  description: string
  category: string
  startsAt: string
  endsAt: string | null
  location: string
  status: 'draft' | 'published' | 'cancelled' | 'completed'
  createdAt: string
}
