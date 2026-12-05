import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  DEMO_ANNOUNCEMENTS,
  DEMO_STUDENT_PROFILE,
  DEMO_UPCOMING_EVENTS,
  sfcApi,
} from '@/services/api'
import type {
  AccountRole,
  AnnouncementItem,
  LoginPayload,
  MissionPillar,
  MottoPillar,
  StudentOptionalDetails,
  StudentProfile,
  StudentRegistration,
  StaffAccount,
  UpcomingEvent,
} from '@/types/sfc'

export const useSfcStore = defineStore('sfc', () => {
  const isMobileMenuOpen = ref(false)
  const toastMessage = ref<string | null>(null)

  // Authentication & Student Dashboard State
  const isAuthenticated = ref(false)
  const accountRole = ref<AccountRole | null>(null)
  const accountName = ref('')
  const isDemoSession = ref(false)
  const isLoadingAuth = ref(false)
  const studentProfile = ref<StudentProfile>({ ...DEMO_STUDENT_PROFILE })
  const upcomingEvents = ref<UpcomingEvent[]>([...DEMO_UPCOMING_EVENTS])
  const announcements = ref<AnnouncementItem[]>([...DEMO_ANNOUNCEMENTS])
  const pendingRegistrations = ref<StudentRegistration[]>([])
  const staffAccounts = ref<StaffAccount[]>([])

  // Central Identity: Three-Fold Motto
  const mottoPillars = ref<MottoPillar[]>([
    {
      id: 'church',
      number: '01',
      title: 'Church Centered Life',
      headingDisplay: 'CHURCH CENTERED LIFE',
      subtitle: 'United in Fellowship & Service',
      description:
        'Growing together in authentic Christian fellowship, honoring the local church, and serving side by side as one body in Christ.',
      reflection:
        'God calls believers into a living spiritual family—encouraging one another, sharing life’s burdens, and worshipping together across generations.',
      scriptureQuote:
        'Let us consider how we may spur one another on toward love and good deeds, not giving up meeting together.',
      scriptureReference: 'Hebrews 10:24–25',
      image: '/images/motto-church.jpg',
      imageAlt: 'Christian students welcoming a friend with warmth in a sunlit church lobby',
      darkTheme: false,
    },
    {
      id: 'bible',
      number: '02',
      title: 'Bible Centered Life',
      headingDisplay: 'BIBLE CENTERED LIFE',
      subtitle: 'Grounded in the Word of God',
      description:
        'Building our convictions, character, and daily decisions upon the unchanging truth of Holy Scripture.',
      reflection:
        'Through faithful reading, honest study, and shared reflection, God’s Word illuminates our path and anchors our faith amid every season of student life.',
      scriptureQuote: 'Your word is a lamp for my feet, a light on my path.',
      scriptureReference: 'Psalm 119:105',
      image: '/images/motto-bible.jpg',
      imageAlt: 'Students gathered around a sunlit wooden table studying an open Bible together',
      darkTheme: true,
    },
    {
      id: 'christ',
      number: '03',
      title: 'Christ Centered Life',
      headingDisplay: 'CHRIST CENTERED LIFE',
      subtitle: 'All Things Held Together in Jesus',
      description:
        'Placing Jesus Christ at the center of our identity, purpose, relationships, and everyday obedience.',
      reflection:
        'Christianity is not merely a weekly gathering—it is a life surrendered to Christ, reflecting His grace, humility, and truth wherever God places us.',
      scriptureQuote:
        'He is before all things, and in him all things hold together... so that in everything he might have the supremacy.',
      scriptureReference: 'Colossians 1:17–18',
      image: '/images/motto-christ.jpg',
      imageAlt: 'Young believers bowed together in quiet prayer under golden light',
      darkTheme: false,
    },
  ])

  const visionStatement =
    "To see students growing in Christ, established in God's Word, united with the Church, and living out their faith in every aspect of life."

  const missionPillars = ref<MissionPillar[]>([
    {
      number: '01',
      title: 'Relationship with Jesus Christ',
      description: 'Encouraging students to grow in their relationship with Jesus Christ.',
      iconName: 'heart',
    },
    {
      number: '02',
      title: 'Bible-Centered Foundation',
      description: 'Establishing a Bible-centered foundation for everyday living.',
      iconName: 'book',
    },
    {
      number: '03',
      title: 'Fellowship & Church Life',
      description: 'Strengthening fellowship and participation in the Church.',
      iconName: 'church',
    },
    {
      number: '04',
      title: 'Equipping for Service',
      description: 'Equipping students to serve God and others.',
      iconName: 'hands',
    },
  ])

  const churchLocation = {
    churchName: 'Tuguegarao Presbyterian Church',
    streetAddress: '1 Puritan Street, San Gabriel',
    cityProvince: 'Tuguegarao City, Cagayan, Philippines',
    fullAddress:
      'Tuguegarao Presbyterian Church, 1 Puritan Street, San Gabriel, Tuguegarao City, Cagayan, Philippines',
    googleMapsEmbedUrl:
      'https://maps.google.com/maps?q=Tuguegarao+Presbyterian+Church,+1+Puritan+Street,+San+Gabriel,+Tuguegarao+City,+Cagayan,+Philippines&t=&z=16&ie=UTF8&iwloc=&output=embed',
    googleMapsDirectionsUrl:
      'https://www.google.com/maps/dir/?api=1&destination=Tuguegarao+Presbyterian+Church,+1+Puritan+Street,+San+Gabriel,+Tuguegarao+City,+Cagayan,+Philippines',
  }

  function showToast(message: string) {
    toastMessage.value = message
    window.setTimeout(() => {
      if (toastMessage.value === message) {
        toastMessage.value = null
      }
    }, 4500)
  }

  async function login(payload: LoginPayload) {
    isLoadingAuth.value = true
    try {
      if (payload.identifier.includes('@')) {
        const result = await sfcApi.loginEmailAccount(payload)
        accountRole.value = result.role
        accountName.value = result.fullName
        pendingRegistrations.value = result.registrations
        staffAccounts.value = result.staffAccounts
        isAuthenticated.value = true
        isDemoSession.value = false
        localStorage.setItem('sfc_account_role', result.role)
        if (payload.rememberMe) {
          localStorage.setItem('sfc_remembered_id', payload.identifier.trim())
        } else {
          localStorage.removeItem('sfc_remembered_id')
        }
        showToast('Signed in as ' + result.fullName)
        return
      }
      const result = await sfcApi.loginStudent(payload)
      studentProfile.value = result.profile
      upcomingEvents.value = result.events
      announcements.value = result.announcements
      isAuthenticated.value = true
      accountRole.value = 'student'
      accountName.value = result.profile.fullName
      isDemoSession.value = false
      localStorage.setItem('sfc_account_role', 'student')
      if (payload.rememberMe) {
        localStorage.setItem('sfc_remembered_id', payload.identifier.trim().toUpperCase())
      } else {
        localStorage.removeItem('sfc_remembered_id')
      }
      showToast(`Signed in as ${result.profile.fullName}`)
    } finally {
      isLoadingAuth.value = false
    }
  }

  async function restoreSession() {
    if (isAuthenticated.value) return true
    if (!localStorage.getItem('sfc_access_token')) return false
    isLoadingAuth.value = true
    try {
      const session = await sfcApi.getAccountSession()
      accountRole.value = session.profile.role
      accountName.value = session.profile.fullName
      isDemoSession.value = false

      if (session.profile.role === 'system_admin') {
        const [registrations, accounts] = await Promise.all([
          sfcApi.getAdminRegistrations(),
          sfcApi.getStaffAccounts(),
        ])
        pendingRegistrations.value = registrations
        staffAccounts.value = accounts
        isAuthenticated.value = true
        return true
      }
      if (session.profile.role === 'attendance_staff') {
        isAuthenticated.value = true
        return true
      }

      const result = await sfcApi.getStudentPortal()
      studentProfile.value = result.profile
      upcomingEvents.value = result.events
      announcements.value = result.announcements
      isAuthenticated.value = true
      accountRole.value = 'student'
      accountName.value = result.profile.fullName
      isDemoSession.value = false
      return true
    } catch {
      localStorage.removeItem('sfc_access_token')
      localStorage.removeItem('sfc_account_role')
      isAuthenticated.value = false
      accountRole.value = null
      accountName.value = ''
      staffAccounts.value = []
      pendingRegistrations.value = []
      return false
    } finally {
      isLoadingAuth.value = false
    }
  }

  function enterDemoPreview() {
    studentProfile.value = { ...DEMO_STUDENT_PROFILE }
    isAuthenticated.value = true
    accountRole.value = 'student'
    accountName.value = DEMO_STUDENT_PROFILE.fullName
    isDemoSession.value = true
    showToast('Opened Student Dashboard preview (demo data).')
  }

  async function updateOptionalProfile(details: StudentOptionalDetails) {
    if (!isDemoSession.value) await sfcApi.updateStudentProfile(details)
    studentProfile.value = { ...studentProfile.value, ...details }
    showToast(isDemoSession.value ? 'Profile details updated in preview mode.' : 'Profile details saved.')
  }

  async function createStaffAccount(payload: { fullName: string; email: string; password: string }) {
    await sfcApi.createStaffAccount(payload)
    staffAccounts.value = await sfcApi.getStaffAccounts()
    showToast('Attendance staff account created.')
  }

  async function decideRegistration(studentId: string, decision: 'approve' | 'reject') {
    await sfcApi.decideStudentRegistration(studentId, decision)
    pendingRegistrations.value = await sfcApi.getAdminRegistrations()
    showToast(decision === 'approve' ? 'Registration approved.' : 'Registration rejected.')
  }

  function logoutStudent() {
    localStorage.removeItem('sfc_access_token')
    localStorage.removeItem('sfc_account_role')
    isAuthenticated.value = false
    accountRole.value = null
    accountName.value = ''
    isDemoSession.value = false
    staffAccounts.value = []
    pendingRegistrations.value = []
    showToast('Signed out of the SFC Portal.')
  }

  return {
    isMobileMenuOpen,
    toastMessage,
    isAuthenticated,
    accountRole,
    accountName,
    isDemoSession,
    isLoadingAuth,
    studentProfile,
    upcomingEvents,
    announcements,
    pendingRegistrations,
    staffAccounts,
    mottoPillars,
    visionStatement,
    missionPillars,
    churchLocation,
    showToast,
    login,
    restoreSession,
    enterDemoPreview,
    updateOptionalProfile,
    decideRegistration,
    createStaffAccount,
    logoutStudent,
  }
})
