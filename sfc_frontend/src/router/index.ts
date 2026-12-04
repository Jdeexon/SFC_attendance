import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import SignInView from '@/views/SignInView.vue'
import StudentDashboardView from '@/views/StudentDashboardView.vue'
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
        title: 'Student Sign In — Students for Christ (SFC)',
      },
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

router.beforeEach((to) => {
  const store = useSfcStore()
  if (to.meta.requiresStudentAuth && !store.isAuthenticated) {
    return { name: 'signin' }
  }
  if (to.name === 'signin' && store.isAuthenticated) {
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
