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

export interface AttendanceEntry {
  id: string
  eventName: string
  date: string
  category: 'Fellowship' | 'Bible Study' | 'Worship Service' | 'Service'
  status: 'Present' | 'Served'
  checkInTime: string
}

export interface StudentProfile {
  studentId: string
  fullName: string
  fellowshipGroup: string
  memberSince: string
  qrToken: string
  attendanceRate: number
  gatheringsAttended: number
  lifeVerse: string
  recentRecords: AttendanceEntry[]
}

export interface LoginPayload {
  identifier: string
  password: string
  rememberMe: boolean
}
