import { defineStore } from 'pinia'
import { useMediaQuery } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { menu, type MenuItem } from '@/menu'
import { usePageStore } from './page'
import { useUserStore } from './user'

/**
 * 按角色过滤菜单。没写 roles 的菜单项对所有登录用户可见；
 * 子项被过滤光的父项也会一并隐藏，避免点进去是空的。
 */
function filterByRole(items: MenuItem[], role: string): MenuItem[] {
  const ret: MenuItem[] = []
  items.forEach((item) => {
    if (item.roles && !item.roles.includes(role)) return
    if (item.child) {
      const child = filterByRole(item.child, role)
      if (!child.length) return
      ret.push({ ...item, child })
    } else {
      ret.push(item)
    }
  })
  return ret
}

export const useLayoutStore = defineStore('layout', () => {
  const title = ref(import.meta.env.VITE_APP_TITLE || 'Admin')
  const isDark = ref(
    localStorage.getItem('isDark') === 'true' ||
      window.matchMedia('(prefers-color-scheme: dark)').matches
  )
  const narrowScreen = useMediaQuery('(max-width: 640px)')
  const desktopCollapsed = ref(false)
  const mobileCollapsed = ref(true)
  const collapsed = computed(() => narrowScreen.value ? mobileCollapsed.value : desktopCollapsed.value)
  watch(
    isDark,
    (v) => {
      localStorage.setItem('isDark', v.toString())
      const html = document.body.parentElement
      if (!html) return
      if (v) {
        html.classList.add('dark')
      } else {
        html.classList.remove('dark')
      }
    },
    { immediate: true }
  )
  function toggleCollapse() {
    const preference = narrowScreen.value ? mobileCollapsed : desktopCollapsed
    preference.value = !preference.value
  }
  const pageStore = usePageStore()
  const userStore = useUserStore()

  // 当前用户能看到的菜单
  const visibleMenu = computed(() => filterByRole(menu, userStore.role))

  const sideMenu = computed(() => {
    const currentPage = pageStore.current
    const currentModulePath = currentPage.split('/').filter(Boolean).slice(0, 1).join('/')
    // 根据当前路由找到对应的一级菜单模块
    const currentModule = visibleMenu.value.find((menuItem) => menuItem.module === currentModulePath)
    // 如果找到对应模块，返回该模块的所有子菜单，否则返回空数组
    return currentModule ? currentModule.child : []
  })
  return { title, isDark, menu: visibleMenu, sideMenu, collapsed, toggleCollapse }
})
