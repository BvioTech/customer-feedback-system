/* eslint-disable no-console */
/**
 * 前端端到端冒烟：用真实浏览器把后台点一遍。
 *
 *   yarn e2e                                   # 默认测本地 dev（5173）
 *   BASE_URL=http://localhost:8088 yarn e2e    # 测 docker 部署出来的那份
 *
 * 要点：
 * - 用本机已安装的 Chrome（channel: 'chrome'），不下载 Playwright 自带浏览器
 * - 全程监听 console 报错和失败的接口请求，出现就算失败 ——
 *   「前端调了后端根本没有的接口」这类问题就是靠这条兜住的
 * - 需要的测试账号直接调接口创建，不去驱动表单（表单结构一变测试就碎）
 * - 截图落在 e2e/screenshots/
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(DIR, 'screenshots');
const BASE_URL = (process.env.BASE_URL || 'http://localhost:5181').replace(/\/$/, '');
// dev 模式下前端和后端不同源，接口要直接打到后端
const API_URL = (process.env.API_URL || (BASE_URL.includes('5181') ? 'http://localhost:16021' : BASE_URL)).replace(/\/$/, '');
const ADMIN_USER = process.env.E2E_USER || 'admin';
const ADMIN_PWD = process.env.E2E_PWD || 'JbAdmin@2026';

const results = [];
let section = '';
const group = (n) => { section = n; console.log(`\n--- ${n} ---`); };
function check(name, ok, detail) {
  results.push({ section, name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -> ${String(detail).replace(/\s+/g, ' ').slice(0, 150)}` : ''}`);
}

const consoleErrors = [];
const badRequests = [];

async function shot(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}

// ---------- 直接调接口准备测试数据 ----------
async function api(method, url, { token, body } = {}) {
  const res = await fetch(API_URL + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return res.json();
}

async function login(page, username, password) {
  await page.goto(`${BASE_URL}/admin/login`, { waitUntil: 'networkidle' });
  await page.fill('input[placeholder="用户名"]', username);
  await page.fill('input[placeholder="密码"]', password);
  await page.click('button:has-text("登录")');
  await page.waitForTimeout(3000);
}

/** 等 fast-crud 的表格渲染出至少一行 */
async function expectRows(page, label) {
  try {
    await page.waitForSelector('.el-table__row', { timeout: 15000 });
    const n = await page.locator('.el-table__row').count();
    check(`${label}：表格有数据`, n > 0, `${n} 行`);
  } catch {
    check(`${label}：表格有数据`, false, '等不到表格行');
  }
}

async function main() {
  // 先用接口准备一个普通角色账号，用来验证菜单过滤
  const adminLogin = await api('POST', '/login', { body: { username: ADMIN_USER, password: ADMIN_PWD } });
  const adminToken = adminLogin.data && adminLogin.data.token;
  if (!adminToken) {
    check('准备数据：管理员登录接口', false, JSON.stringify(adminLogin).slice(0, 200));
    return;
  }
  // 全新的库里字典表是空的，先塞一条，否则字典管理页没有行可断言
  await api('POST', '/dict', {
    token: adminToken,
    body: {
      label: 'E2E 示例', value: 'e2e', type: 'common', description: 'e2e 冒烟用',
    },
  });

  const plainUser = `e2e${Date.now()}`.slice(0, 15);
  const plainPwd = 'E2e@2026test';
  await api('POST', '/register', {
    token: adminToken,
    body: {
      username: plainUser, name: 'E2E 普通用户', password: plainPwd, role: 'user',
    },
  });

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 200));
  });
  page.on('response', (res) => {
    const u = res.url();
    if (!u.startsWith(BASE_URL) && !u.startsWith(API_URL)) return;
    if (u.includes('/@vite') || u.includes('/node_modules') || u.includes('/@fs')) return;
    if (res.status() >= 400) {
      badRequests.push(`${res.status()} ${res.request().method()} ${u.replace(API_URL, '').replace(BASE_URL, '')}`);
    }
  });

  try {
    group('登录');
    await page.goto(`${BASE_URL}/admin/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    check('未登录时被挡在登录页', page.url().includes('/login'), page.url());
    await shot(page, '01-login');

    await login(page, ADMIN_USER, ADMIN_PWD);
    check('admin 登录成功', !page.url().includes('/login'), page.url());
    await shot(page, '02-index');

    const loginToast = await page.locator('.el-message').innerText().catch(() => '');
    check('登录走的是真实接口（不是 mock）', !loginToast.includes('模拟数据'), loginToast || '(无提示)');

    group('管理员菜单');
    const bodyText = await page.locator('body').innerText();
    check('能看到「系统管理」', bodyText.includes('系统管理'), '');

    group('各页面加载');
    const pages = [
      ['用户管理', '/system/users'],
      ['角色管理', '/system/roles'],
      ['权限管理', '/system/permissions'],
      ['字典管理', '/system/dictionary'],
      ['系统日志', '/system/logs'],
    ];
    for (const [label, url] of pages) {
      // eslint-disable-next-line no-await-in-loop
      await page.goto(`${BASE_URL}/admin${url}`, { waitUntil: 'networkidle' });
      // eslint-disable-next-line no-await-in-loop
      await page.waitForTimeout(1500);
      // eslint-disable-next-line no-await-in-loop
      await expectRows(page, label);
      // eslint-disable-next-line no-await-in-loop
      await shot(page, `03-${url.split('/').pop()}`);
    }

    group('权限管理');
    await page.goto(`${BASE_URL}/admin/system/permissions`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    const tabs = (await page.locator('.el-tabs__item').allInnerTexts()).join(',');
    check('有「接口清单」和「用户授权」两个标签', tabs.includes('接口清单') && tabs.includes('用户授权'), tabs);
    await page.click('.el-tabs__item:has-text("用户授权")');
    await page.waitForTimeout(2000);
    await shot(page, '04-permission-right');

    group('顶栏功能');
    await page.goto(`${BASE_URL}/admin/index`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    await page.hover('.el-dropdown');
    await page.waitForTimeout(800);
    const pwdEntry = page.locator('.el-dropdown-menu__item:has-text("修改密码")').first();
    if (await pwdEntry.count()) {
      await pwdEntry.click({ force: true });
      await page.waitForTimeout(1000);
      const dialog = page.locator('.el-dialog:visible').first();
      const dialogText = await dialog.innerText().catch(() => '');
      const acct = await dialog.locator('input').first().inputValue().catch(() => '');
      check('修改密码弹窗打开', dialogText.includes('当前密码'), dialogText.slice(0, 60));
      check('账号已自动带出且只读', acct === ADMIN_USER, `账号=${acct}`);
      await shot(page, '05-changepwd');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(600);
    } else {
      check('修改密码入口存在', false, '找不到入口');
    }

    const bell = page.locator('.notify-badge').first();
    if (await bell.count()) {
      await bell.click({ force: true });
      await page.waitForTimeout(1500);
      const drawerVisible = await page.locator('.el-drawer:visible').count();
      check('通知抽屉能打开', drawerVisible > 0, `${drawerVisible} 个抽屉`);
      await shot(page, '06-notification');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(600);
    } else {
      check('通知入口存在', false, '找不到铃铛');
    }

    group('非管理员：菜单过滤');
    await context.clearCookies();
    await login(page, plainUser, plainPwd);
    check('普通角色能登录', !page.url().includes('/login'), page.url());
    const plainBody = await page.locator('body').innerText();
    check('看不到「系统管理」菜单', !plainBody.includes('系统管理'), plainBody.replace(/\s+/g, ' ').slice(0, 80));
    await shot(page, '07-plain-user');

    group('结果汇总');
    check('浏览器控制台无报错', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
    check('没有失败的接口请求', badRequests.length === 0, badRequests.slice(0, 5).join(' | '));
  } finally {
    await browser.close();
    // 清理测试账号
    const list = await api('GET', `/account?username=${plainUser}`, { token: adminToken });
    const found = list.data && list.data.items && list.data.items[0];
    if (found) await api('DELETE', `/account?id=${found._id}`, { token: adminToken });
  }
}

main()
  .catch((e) => check('脚本异常', false, e.stack))
  .finally(() => {
    const failed = results.filter((x) => !x.ok);
    if (failed.length) {
      console.log(`\n失败项：\n${failed.map((f) => `  [${f.section}] ${f.name}`).join('\n')}`);
      if (consoleErrors.length) console.log(`\n控制台报错：\n${consoleErrors.slice(0, 10).map((e) => `  ${e}`).join('\n')}`);
      if (badRequests.length) console.log(`\n失败请求：\n${badRequests.slice(0, 15).map((r) => `  ${r}`).join('\n')}`);
    }
    console.log(`\n截图目录: ${SHOTS}`);
    console.log(`\n===== ${results.length - failed.length}/${results.length} 通过 =====`);
    process.exit(failed.length ? 1 : 0);
  });
