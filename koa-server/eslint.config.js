/**
 * ESLint 扁平配置（flat config）。
 *
 * ESLint 10 已经移除了 .eslintrc 的支持，所以这里从 .eslintrc.js 迁了过来。
 * airbnb-base 至今没有出 flat config 版本，用官方的 FlatCompat 把它原样桥接进来，
 * 这样规则集和迁移前完全一致 —— 只换配置格式，不改判定标准。
 */
const globals = require('globals');
const js = require('@eslint/js');
const { FlatCompat } = require('@eslint/eslintrc');

const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

module.exports = [
  {
    // 第三方内联产物和运行期目录不参与 lint
    ignores: [
      'node_modules/**',
      'logs/**',
      'public/**',
      'util/pdfmake/**',
    ],
  },

  ...compat.extends('airbnb-base'),

  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        ...globals.node,
        ...globals.commonjs,
        Atomics: 'readonly',
        SharedArrayBuffer: 'readonly',
      },
    },
    rules: {
      'linebreak-style': 0,
      'no-unused-vars': 0,
      'no-underscore-dangle': 0,
      'no-console': 0,
      'prefer-promise-reject-errors': 0,
      'no-restricted-syntax': 0,
      'import/no-dynamic-require': 0,
      'no-param-reassign': 0,
      'consistent-return': 0,
      'no-return-await': 0,
      camelcase: 0,
      // https-proxy-agent 之类的包只提供 exports 映射、没有 main 字段，
      // eslint-plugin-import 的 node 解析器读不了，会误报 unresolved。
      // 运行时没问题：Node 22+ 的 require(ESM) 能正常加载它们。
      'import/no-unresolved': ['error', { ignore: ['^https-proxy-agent$'] }],
    },
  },

  {
    // 冒烟测试跑在 Node 里，用的是 ESM 之外的现代 API（fetch / FormData 等）
    files: ['util/smokeTest.js'],
    languageOptions: {
      globals: {
        ...globals.node,
        fetch: 'readonly',
        FormData: 'readonly',
        Blob: 'readonly',
        AbortSignal: 'readonly',
      },
    },
  },
];
