/**
 * ESLint 扁平配置（flat config）。
 *
 * ESLint 10 已经移除 .eslintrc 支持，这份是从 .eslintrc.cjs 迁过来的。
 * eslint-plugin-vue 10 和 @vue/eslint-config-typescript 14 都原生支持 flat config，
 * 不需要 FlatCompat 桥接，`@rushstack/eslint-patch` 也不再需要了。
 *
 * 用 .mjs 而不是 .ts：ESLint 加载 TS 配置要额外装 jiti，没必要为一个配置文件多一个依赖。
 */
import globals from 'globals'
import pluginVue from 'eslint-plugin-vue'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import skipFormatting from '@vue/eslint-config-prettier/skip-formatting'

export default defineConfigWithVueTs(
  {
    // 构建产物、依赖、e2e 截图不参与 lint
    ignores: ['dist/**', 'node_modules/**', 'e2e/screenshots/**', 'public/**'],
  },

  pluginVue.configs['flat/essential'],
  vueTsConfigs.recommended,
  skipFormatting,

  {
    files: ['**/*.{ts,mts,tsx,vue}'],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: {
        ...globals.browser,
      },
    },
  },

  {
    // @vue/eslint-config-typescript 14 比 12 严了一档，这两条回调到原来的力度：
    //
    // - no-explicit-any：fast-crud 的回调签名（`({ row }: any)`、`crudOptions` 的各种钩子）
    //   本身就没有公开类型，全项目到处是 any。把它当 error 等于要求重写这些签名，
    //   超出「升级依赖」的范围，而且收益有限。
    // - no-unused-vars：crud.ts 统一导出 `function ({ crudExpose, context })` 的签名，
    //   多数页面只用其中一个，降级为警告并放过下划线前缀的参数。
    files: ['**/*.{ts,mts,tsx,vue}'],
    rules: {
      // JbUpload / JbExcel / Cell 三个组件用的是不带 lang 的 <script>（tsconfig 里
      // 对应开了 allowJs），这是有意保留的，不强制它们改成 TS。
      'vue/block-lang': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
    },
  },

  {
    // e2e 脚本和构建配置跑在 Node 里，不是浏览器环境
    files: ['e2e/**/*.mjs', 'vite.config.ts', 'vitest.config.ts', 'code_generator.js'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-console': 'off',
    },
  },
)
