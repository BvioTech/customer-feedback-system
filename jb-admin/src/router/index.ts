import { createRouter, createWebHistory } from 'vue-router'
import { usePageStore } from '@/stores/page'
import { useUserStore } from '@/stores/user'

import { routes as frameInRoutes } from './routes'

// import layout from '@/layout/AppLayout.vue'

const routes = [
  {
    path: '/',
    redirect: '/index',
    meta: {
      auth: true,
      title: '首页'
    },
    component: async () => await import('@/layout/AppLayout.vue'),
    children: frameInRoutes
  }
]

const router = createRouter({
  history: createWebHistory(import.meta.env.VITE_APP_BASE_URL),
  routes: [
    ...(routes as any),
    // login
    {
      path: '/login',
      name: 'LoginView',
      meta: {
        title: '登录'
      },
      component: async() => await import('@/views/system/login/LoginView.vue')
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/404',
      component: () => import('@/layout/AppLayout.vue'),
      children: [
        {
          path: '/404',
          name: 'NotFoundView',
          meta: {
            title: '404'
          },
          component: async() => await import('@/views/system/error/404/NotFoundView.vue')
        }
      ]
    }
  ]
})

router.afterEach((to: any) => {
  const pageStore = usePageStore()
  pageStore.open(to)
})

router.beforeEach((to: any, from: any, next: any) => {
  if (to.path === '/login') {
    next()
  } else if (to.path === '/404') {
    next()
  } else if (to.meta.auth) {
    const userStore = useUserStore()
    if (userStore.token) {
      next()
    } else {
      next({
        path: '/login',
        query: {
          redirect: to.fullPath
        }
      })
    }
  } else {
    next()
  }
})

export default router
