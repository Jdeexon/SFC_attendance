import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import SignInView from '@/views/SignInView.vue'
import RegisterView from '@/views/RegisterView.vue'
import StudentDashboardView from '@/views/StudentDashboardView.vue'
import AdminDashboardView from '@/views/AdminDashboardView.vue'
import StaffDashboardView from '@/views/StaffDashboardView.vue'
import { useSfcStore } from '@/stores/sfcStore'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
      meta: {
        title: 'Students for Christ (SFC) — Living a Life Centered on Christ.',
      },
    },
    {
      path: '/signin',
      name: 'signin',
      component: SignInView,
      meta: {
        title: 'SFC Portal Sign In — Students for Christ (SFC)',
      },
    },
    {
      path: '/register',
      name: 'register',
      component: RegisterView,
      meta: { title: 'Student Registration — Students for Christ (SFC)' },
    },
    {
      path: '/login',
      redirect: '/signin',
    },
    {
      path: '/student',
      name: 'student-dashboard',
      component: StudentDashboardView,
      meta: {
        title: 'Student Dashboard — Students for Christ (SFC)',
        requiresStudentAuth: true,
      },
    },
    {
      path: '/staff',
      name: 'staff-dashboard',
      component: StaffDashboardView,
      meta: { title: 'Staff Portal — Students for Christ (SFC)', requiresAttendanceStaff: true },
    },
    {
      path: '/admin',
      name: 'admin-dashboard',
      component: AdminDashboardView,
      meta: { title: 'Admin Dashboard — Students for Christ (SFC)', requiresSystemAdmin: true },
    },
  ],
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) {
      return savedPosition
    }
    if (to.hash) {
      return {
        el: to.hash,
        behavior: 'smooth',
        top: 76,
      }
    }
    return { top: 0, behavior: 'smooth' }
  },
})

router.beforeEach(async (to) => {
  const store = useSfcStore()
  if (localStorage.getItem('sfc_access_token') && !store.isAuthenticated) {
    await store.restoreSession()
  }
  if (to.meta.requiresStudentAuth && (!store.isAuthenticated || store.accountRole !== 'student')) {
    return { name: 'signin' }
  }
  if (to.meta.requiresSystemAdmin && (!store.isAuthenticated || store.accountRole !== 'system_admin')) {
    return { name: 'signin' }
  }
  if (to.meta.requiresAttendanceStaff && (!store.isAuthenticated || store.accountRole !== 'attendance_staff')) {
    return { name: 'signin' }
  }
  if (to.name === 'signin' && store.isAuthenticated) {
    if (store.accountRole === 'system_admin') return { name: 'admin-dashboard' }
    if (store.accountRole === 'attendance_staff') return { name: 'staff-dashboard' }
    return { name: 'student-dashboard' }
  }
  return true
})

router.afterEach((to) => {
  if (typeof to.meta.title === 'string') {
    document.title = to.meta.title
  }
})

export default router
