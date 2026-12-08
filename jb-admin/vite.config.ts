import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'

import { createHtmlPlugin } from 'vite-plugin-html'

process.env = { ...process.env, ...loadEnv(process.env.NODE_ENV || 'production', process.cwd()) };

// https://vitejs.dev/config/
export default defineConfig({
  server: { port: 5181, strictPort: true, fs: { allow: [process.cwd(), fileURLToPath(new URL('../shared/feedback', import.meta.url))] } },
  base: process.env.VITE_APP_BASE_URL,
  plugins: [
    vue(),
    vueJsx(),
    createHtmlPlugin({
      minify: true,
      inject: {
        data: {
          title: process.env.VITE_APP_TITLE
        }
      }
    })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  build: {
    rollupOptions: {
      output: {
        // 只把「没有别的库依赖它们」的重量级叶子库单独拆出来（表格导出相关），
        // 首屏不会加载它们。刻意不去拆 vue / element-plus / fast-crud ——
        // fast-crud 的 ui-element 包着 element-plus，硬拆容易踩到初始化顺序问题。
        //
        // Vite 8 起底层换成 Rolldown，manualChunks 只接受函数形式，对象形式会直接报
        // "manualChunks is not a function"。
        manualChunks(id: string) {
          const p = id.split('\\').join('/')
          if (p.includes('/node_modules/xlsx/') || p.includes('/node_modules/exceljs/')) {
            return 'vendor-sheet'
          }
          if (p.includes('/node_modules/vue-json-pretty/')) {
            return 'vendor-json-view'
          }
          return undefined
        }
      }
    }
  },
  css: {
    preprocessorOptions: {
      less: {
        javascriptEnabled: true,
        additionalData: `@import "@/assets/styles/variables.less";`
      }
    }
  }
})
