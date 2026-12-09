/**
 * 后端冒烟 / 接口巡检：真的把服务跑起来，逐个模块走一遍。
 *
 *   yarn smoke
 *
 * - 用一个独立的临时库（MONGO_URL 的库名后加 _smoketest），跑完自动删掉，不碰你的数据
 * - 用临时端口（默认 16777，SMOKE_PORT 可改），不影响正在跑的 dev 服务
 * - 需要 MongoDB 已启动
 */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const ROOT = path.join(__dirname, '..');
require('dotenv').config({ path: path.join(ROOT, '.env.development') });

const PORT = process.env.SMOKE_PORT || 16777;
const BASE = `http://127.0.0.1:${PORT}`;
const MONGO_URL = `${(process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/jbskeleton').replace(/\/$/, '')}_smoketest`;

const results = [];
let section = '';
function group(name) {
  section = name;
  console.log(`\n--- ${name} ---`);
}
function check(name, ok, detail) {
  results.push({ section, name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -> ${String(detail).slice(0, 150)}` : ''}`);
}

let TOKEN = '';
async function call(method, url, { body, token = TOKEN, headers = {} } = {}) {
  const opt = { method, headers: { ...headers } };
  if (token) opt.headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) {
    opt.headers['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(body);
  }
  const res = await fetch(BASE + url, opt);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch (e) {
    return { code: res.status, message: text.slice(0, 200) };
  }
}
const GET = (u, o) => call('GET', u, o);
const POST = (u, body, o) => call('POST', u, { body, ...o });
const PUT = (u, body, o) => call('PUT', u, { body, ...o });
const DEL = (u, o) => call('DELETE', u, o);

const server = spawn(process.execPath, ['app.js'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), MONGO_URL },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d; });
server.stderr.on('data', (d) => { serverLog += d; });

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function waitUp(timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const res = await fetch(`${BASE}/healthz`, { signal: AbortSignal.timeout(2000) });
      if (res.status === 200 && (await res.json()).status === 'ok') return true;
    } catch { /* The listener may still be starting. */ }
    await sleep(400);
  }
  return false;
}

async function main() {
  group('启动');
  const up = await waitUp();
  check('服务启动并监听端口', up, up ? BASE : serverLog.slice(-600));
  if (!up) return;
  check('匿名字典请求仍需鉴权', (await GET('/dict')).code === 401);

  // ============ 登录与鉴权 ============
  group('登录与鉴权');
  let j = await POST('/login', { username: 'admin', password: process.env.ADMIN_PASSWORD || 'JbAdmin@2026' }, { token: '' });
  TOKEN = j.data && j.data.token;
  check('admin 登录成功', j.code === 200 && !!TOKEN, j.code === 200 ? '' : JSON.stringify(j));
  if (!TOKEN) return;
  check('登录写入 loginIp', Object.prototype.hasOwnProperty.call(j.data, 'loginIp'), `loginIp=${j.data.loginIp}`);

  j = await GET('/account?pageSize=1');
  check('合法 token 可访问受保护接口', j.code === 200);

  const p = jwt.decode(TOKEN);
  const forged = jwt.sign({
    username: p.username,
    name: p.name,
    _id: p._id,
    role: p.role,
    exp: Math.floor(Date.now() / 1000) + 3600,
  }, 'totally-wrong-secret');
  j = await GET('/account?pageSize=1', { token: forged });
  check('伪造签名的 token 被拒绝', j.code === 401, JSON.stringify(j));

  j = await GET('/account?pageSize=1', { token: ' ' });
  check('无 token 访问被拒绝', j.code === 401);
  check('401 响应结构统一（有 message）', typeof j.message === 'string');

  j = await POST('/parseToken', { token: TOKEN });
  check('POST /parseToken 能解出 payload', j.code === 200 && j.data && j.data.username === 'admin', JSON.stringify(j.data));

  // ============ 账号 ============
  group('账号 account');
  j = await GET('/account/mine');
  const adminId = j.data && j.data._id;
  check('GET /account/mine 返回当前登录人', j.code === 200 && j.data.username === 'admin', JSON.stringify(j).slice(0, 120));

  j = await GET(`/account/${adminId}`);
  check('GET /account/:id', j.code === 200 && j.data._id === adminId);

  const testPhone = `139${Date.now()}`.slice(0, 11);
  const testPwd = 'Test@2026x';
  j = await POST('/register', {
    phone: testPhone, name: '冒烟测试账号', password: testPwd, role: 'user',
  });
  check('POST /register 创建账号', j.code === 200, JSON.stringify(j));

  // 不给密码时后端要随机生成一个并回传。
  // 原来默认成 '123456'，而它正好在登录的弱口令黑名单里 —— 这样建出来的账号永远登不进去
  const autoUser = `smoke_auto${Date.now()}`;
  const auto = await POST('/register', { username: autoUser, name: '自动密码', role: 'user' });
  const autoPwd = auto.data && auto.data.password;
  check('不给密码时自动生成并回传', auto.code === 200 && !!autoPwd && autoPwd.length >= 8, `password=${autoPwd}`);
  j = await POST('/login', { username: autoUser, password: autoPwd }, { token: '' });
  check('自动生成的密码可以直接登录', j.code === 200 && !!(j.data && j.data.token), JSON.stringify(j).slice(0, 120));

  j = await GET(`/account?username=${testPhone}`);
  const testUser = j.data.items.find((x) => x.username === testPhone);
  check('新账号能被列表查到', !!testUser, testUser ? `id=${testUser._id}` : `total=${j.data.totalNum}`);
  if (!testUser) return;

  // 关键回归：以前 PUT /account 改的是管理员自己，不是目标账号
  await PUT('/account', { _id: testUser._id, name: '改过的名字' });
  const after = await GET(`/account/${testUser._id}`);
  const me = await GET('/account/mine');
  check('PUT /account 改的是目标账号', after.data.name === '改过的名字', `name=${after.data.name}`);
  check('PUT /account 不会误改管理员自己', me.data.name === 'Admin', `admin.name=${me.data.name}`);

  j = await PUT('/account/mine', { name: 'Admin' });
  check('PUT /account/mine 更新自己的资料', j.code === 200 && j.data.name === 'Admin', JSON.stringify(j).slice(0, 120));

  await PUT('/account', { _id: testUser._id, password: 'plain-text-should-be-ignored' });
  const pwdCheck = await GET(`/account/${testUser._id}`);
  check('PUT /account 不接受明文改密码', pwdCheck.data.password === undefined);

  // 后台用户表单里没有手机号字段，只给账号也必须能建
  j = await POST('/register', { username: `smoke_u${Date.now()}`, name: '只给账号', password: 'Test@2026z' });
  check('POST /register 只给账号（不给手机号）也能建', j.code === 200, JSON.stringify(j));
  j = await POST('/register', { name: '两个都不给' });
  check('账号和手机号都不给时明确报错', j.code === 400 && /至少填一个/.test(j.message || ''), j.message);

  // 补声明的字段要能作为查询条件（searchQueryFormat 只认 schema 里声明过的）
  await PUT('/account', {
    _id: testUser._id, nickname: '小烟', gender: 'male', age: 28, email: 'smoke@example.com',
  });
  j = await GET('/account?nickname=小烟');
  check('新声明的 nickname 可作为查询条件', j.code === 200 && j.data.totalNum === 1, `total=${j.data.totalNum}`);
  j = await GET('/account?age=28');
  check('新声明的 age（数字）可作为查询条件', j.code === 200 && j.data.totalNum === 1, `total=${j.data.totalNum}`);
  j = await GET('/account?gender=male');
  check('新声明的 gender 可作为查询条件', j.code === 200 && j.data.totalNum >= 1, `total=${j.data.totalNum}`);

  j = await GET('/account/mine');
  check('GET /account/mine 刷新 lastActiveDate', !!j.data.lastActiveDate, `lastActiveDate=${j.data.lastActiveDate}`);

  // ============ 密码 ============
  group('密码 home');
  j = await POST('/login', { username: testPhone, password: testPwd }, { token: '' });
  const userToken = j.data && j.data.token;
  check('普通角色（role=user）可以登录', j.code === 200 && !!userToken, JSON.stringify(j).slice(0, 120));

  const newPwd = 'Test@2026y';
  j = await POST('/changePWD', { currentPassword: testPwd, newPassword: newPwd }, { token: userToken });
  check('POST /changePWD 修改密码', j.code === 200, JSON.stringify(j));

  j = await POST('/login', { username: testPhone, password: newPwd }, { token: '' });
  check('用新密码能登录', j.code === 200 && !!(j.data && j.data.token), JSON.stringify(j).slice(0, 120));

  j = await POST('/changePWD', { currentPassword: 'wrong-one', newPassword: 'Whatever@1' }, { token: userToken });
  check('旧密码不对时拒绝改密', j.code === 400, j.message);

  j = await POST('/resetPwd', { _id: testUser._id });
  const randomPwd = j.data;
  check('POST /resetPwd 返回新密码', j.code === 200 && typeof randomPwd === 'string' && randomPwd.length >= 6, `len=${randomPwd && randomPwd.length}`);
  j = await POST('/login', { username: testPhone, password: randomPwd }, { token: '' });
  check('重置后的密码可登录', j.code === 200, JSON.stringify(j).slice(0, 120));

  // ============ 角色 ============
  group('角色 role');
  j = await GET('/role?pageSize=100');
  const roles = (j.data && j.data.items) || [];
  check('内置角色 admin / user 已初始化', ['admin', 'user'].every((n) => roles.some((x) => x.name === n)), roles.map((x) => x.name).join(','));
  check('角色带 canLoginAdmin 字段', roles.every((x) => typeof x.canLoginAdmin === 'boolean'));

  j = await POST('/role', {
    name: 'smoke_role', title: '冒烟角色', permission: ['read'], canLoginAdmin: false,
  });
  const smokeRoleId = j.data && j.data._id;
  check('POST /role 新建角色', j.code === 200 && !!smokeRoleId, JSON.stringify(j).slice(0, 120));

  await PUT('/account', { _id: testUser._id, role: 'smoke_role' });
  j = await POST('/login', { username: testPhone, password: randomPwd }, { token: '' });
  check('canLoginAdmin=false 的角色被拒绝登录', j.code === 400 && /不允许登录/.test(j.message || ''), j.message);

  await PUT('/account', { _id: testUser._id, role: 'not_exists_role' });
  j = await POST('/login', { username: testPhone, password: randomPwd }, { token: '' });
  check('角色不在角色表里时报错明确', j.code === 400 && /未在角色表中定义/.test(j.message || ''), j.message);
  await PUT('/account', { _id: testUser._id, role: 'user' });

  j = await DEL(`/role?id=${smokeRoleId}`);
  check('DEL /role 删除角色', j.code === 200, JSON.stringify(j).slice(0, 100));

  // ============ 字典 + 分页 ============
  group('字典 dict / 分页');
  await POST('/dict', [...Array(15)].map((_, i) => ({ label: `L${i}`, value: `v${i}`, type: 'smoke' })));
  j = await GET('/dict?needPage=1&type=smoke&pageSize=10');
  check('默认分页只返回一页', j.data.items.length === 10 && j.data.totalNum >= 15, `items=${j.data.items.length} total=${j.data.totalNum}`);

  j = await GET('/dict?needPage=1&type=smoke&skipPaging=true');
  check('skipPaging=true 返回全部', j.data.items.length === j.data.totalNum, `items=${j.data.items.length}`);

  j = await GET('/dict?type=smoke');
  check('GET /dict 不带 needPage 时返回数组', Array.isArray(j.data), typeof j.data);

  const dictItems = (await GET('/dict?needPage=1&type=smoke&skipPaging=true')).data.items;
  await PUT('/dict', dictItems.slice(0, 5).map((x) => ({ _id: x._id, label: 'batched' })));
  j = await GET('/dict?needPage=1&type=smoke&label=batched&skipPaging=true');
  check('批量 PUT 返回时写入已完成', j.data.totalNum === 5, `已更新 ${j.data.totalNum} 条`);

  const one = dictItems[0];
  await PUT(`/dict?id=${one._id}`, { label: 'by-query' });
  j = await GET(`/dict/${one._id}`);
  check('PUT 的 id 放 query 也能更新', j.data && j.data.label === 'by-query', `label=${j.data && j.data.label}`);

  j = await DEL('/dict', { body: { id: one._id } });
  const delOneOk = j.code === 200;
  j = await GET(`/dict/${one._id}`);
  check('DEL 的 id 放 body 也能删除', delOneOk && !j.data);

  const rest = (await GET('/dict?needPage=1&type=smoke&skipPaging=true')).data.items.map((x) => x._id).join(',');
  await DEL(`/dict?id=${rest}`);
  j = await GET('/dict?needPage=1&type=smoke&skipPaging=true');
  check('批量删除生效', j.data.totalNum === 0, `剩余 ${j.data.totalNum} 条`);

  // ============ 通知 ============
  group('通知 notification');
  j = await POST('/notification', { user: adminId, title: '冒烟通知1', content: '正文' });
  check('POST /notification 发通知', j.code === 200, JSON.stringify(j).slice(0, 120));
  await POST('/notification', { user: [adminId, testUser._id], title: '冒烟通知2' });

  j = await GET('/notification/count/unread');
  check('GET /notification/count/unread 返回 count', j.code === 200 && j.data.count === 2, JSON.stringify(j.data));

  j = await GET('/notification?currentPage=1&pageSize=10');
  const notis = (j.data && j.data.items) || [];
  const mine = notis.every((n) => String((n.user && n.user._id) || n.user) === String(adminId));
  check('GET /notification 只返回自己的通知', j.code === 200 && notis.length === 2 && mine, `count=${notis.length}`);

  j = await PUT(`/notification/${notis[0]._id}/read`);
  check('PUT /notification/:id/read 标记单条已读', j.code === 200 && j.data.status === 'read', JSON.stringify(j).slice(0, 120));

  j = await PUT('/notification/read/all');
  check('PUT /notification/read/all 全部已读', j.code === 200, JSON.stringify(j.data));
  j = await GET('/notification/count/unread');
  check('全部已读后未读数归零', j.data.count === 0, `count=${j.data.count}`);

  j = await GET(`/notification/${notis[0]._id}`, { token: userToken });
  check('看不到别人的通知', j.code === 404, JSON.stringify(j).slice(0, 100));

  await DEL(`/notification?id=${notis.map((n) => n._id).join(',')}`);
  j = await GET('/notification');
  check('DEL /notification 删除通知', j.data.totalNum === 0, `剩余 ${j.data.totalNum}`);

  // ============ 表单 + PDF ============
  group('表单 form / PDF');
  j = await POST('/form', {
    title: '冒烟表单', form: { rows: 1 }, type: 'checklist', module: 'smoke', desc: '冒烟用',
  });
  const formId = j.data && j.data._id;
  check('POST /form 创建表单', j.code === 200 && !!formId, JSON.stringify(j).slice(0, 150));

  j = await GET('/form?type=checklist');
  check('新声明的 form.type 可作为查询条件', j.code === 200 && j.data.totalNum === 1, `total=${j.data.totalNum}`);
  j = await GET('/form?module=smoke');
  check('新声明的 form.module 可作为查询条件', j.code === 200 && j.data.totalNum === 1, `total=${j.data.totalNum}`);

  j = await GET('/form?pageSize=10');
  check('GET /form 列表', j.code === 200 && j.data.totalNum >= 1, `total=${j.data.totalNum}`);

  j = await GET(`/form/${formId}`);
  check(
    'GET /form/:id 详情（记录在顶层 + versionList）',
    j.code === 200 && j.data._id === formId && Array.isArray(j.data.versionList),
    JSON.stringify(j.data).slice(0, 120),
  );

  j = await PUT('/form', { _id: formId, title: '冒烟表单-改' });
  check('PUT /form 更新', j.code === 200, JSON.stringify(j).slice(0, 120));

  j = await POST(`/form/${formId}/copy`);
  check('POST /form/:id/copy 复制表单', j.code === 200, JSON.stringify(j).slice(0, 150));
  const copyId = j.data && j.data._id;

  // 单元格结构：{ attributes: { id, text, type, ... }, rows, cols, width, height }
  const cell = (id, text) => ({
    rows: 1,
    cols: 1,
    width: 200,
    height: 30,
    attributes: {
      id, text, type: 'text', align: 'center', valign: 'middle',
    },
  });
  const tBody = [[cell('c1', '项目'), cell('c2', '中文内容')]];
  j = await POST('/form/preview', { tBody, orientation: 'portrait' });
  const pdfPath = j.data;
  const pdfOk = j.code === 200 && typeof pdfPath === 'string' && pdfPath.endsWith('.pdf')
    && fs.existsSync(path.join(ROOT, 'public', pdfPath));
  check('POST /form/preview 生成 PDF', pdfOk, typeof pdfPath === 'string' ? pdfPath : JSON.stringify(j).slice(0, 200));
  if (pdfOk) fs.unlinkSync(path.join(ROOT, 'public', pdfPath));

  j = await POST('/form/preview', { tBody: [] });
  check('POST /form/preview 空 tBody 明确报错', j.code === 400, j.message);

  await DEL(`/form?id=${[formId, copyId].filter(Boolean).join(',')}`);

  // ============ 部门 ============
  group('部门 department');
  j = await POST('/department', { name: '总部', level: 1 });
  const deptId = j.data && j.data._id;
  check('POST /department 建部门', j.code === 200 && !!deptId, JSON.stringify(j).slice(0, 150));

  j = await POST('/department', { name: '研发部', parent: deptId, level: 2 });
  check('建子部门', j.code === 200 && !!(j.data && j.data._id), JSON.stringify(j).slice(0, 120));

  j = await GET('/department/tree');
  check('GET /department/tree 返回树', j.code === 200 && Array.isArray(j.data) && j.data.length >= 1, JSON.stringify(j.data).slice(0, 150));

  j = await POST(`/department/${deptId}/members`, { members: [testUser._id] });
  check('POST /department/:id/members 加成员', j.code === 200, JSON.stringify(j).slice(0, 120));

  j = await GET(`/department/${deptId}/members`);
  check('GET /department/:id/members 查成员', j.code === 200 && Array.isArray(j.data) && j.data.length === 1, JSON.stringify(j.data).slice(0, 120));

  j = await POST(`/department/${deptId}/leader`, { leader: testUser._id });
  check('POST /department/:id/leader 设负责人', j.code === 200, JSON.stringify(j).slice(0, 120));

  j = await DEL(`/department/members/${deptId}`, { body: { members: [testUser._id] } });
  check('DEL /department/members/:id 移除成员', j.code === 200, JSON.stringify(j).slice(0, 120));

  j = await DEL(`/department/node/${deptId}`);
  check('DEL /department/node/:id 删除节点及子节点', j.code === 200, JSON.stringify(j).slice(0, 120));
  j = await GET('/department?skipPaging=true');
  check('子部门被一并删除', j.data.totalNum === 0, `剩余 ${j.data.totalNum}`);

  // ============ 日志与系统表 ============
  group('日志与系统表');
  j = await GET('/log?pageSize=5');
  check('GET /log 有请求日志落库', j.code === 200 && j.data.totalNum > 0, `total=${j.data.totalNum}`);
  const logId = j.data.items[0] && j.data.items[0]._id;
  j = await GET(`/log/${logId}`);
  check('GET /log/:id 带出隐藏字段', j.code === 200 && j.data._id === logId);

  j = await GET('/api?pageSize=500');
  const apis = (j.data && j.data.items) || [];
  const orphans = apis.filter((a) => a.deprecated);
  check('Api 表已登记路由且无孤儿记录', apis.length > 20 && orphans.length === 0, `共 ${apis.length} 条，deprecated ${orphans.length} 条`);

  const apiRec = apis.find((a) => a.path === '/dict' && a.method === 'GET');
  check('Api 记录带上模块名与描述', !!apiRec.name && apiRec.actionName === '列表', `name=${apiRec.name} action=${apiRec.actionName}`);
  j = await GET('/api?model=dict');
  check('新声明的 Api.name 等字段可作为查询条件', j.code === 200 && j.data.totalNum >= 5, `total=${j.data.totalNum}`);
  j = await POST('/right', { api: apiRec._id, user: testUser._id, grantedBy: adminId });
  const rightId = j.data && j.data._id;
  check('POST /right 建授权记录', j.code === 200 && !!rightId, JSON.stringify(j).slice(0, 120));
  await DEL(`/right?id=${rightId}`);

  j = await GET('/token?pageSize=5');
  check('GET /token 登录写入了 token 记录', j.code === 200 && j.data.totalNum > 0, `total=${j.data.totalNum}`);
  check('token 记录带 expiredAt（原来 schema 拼成了 expierdAt）', !!(j.data.items[0] && j.data.items[0].expiredAt), JSON.stringify(j.data.items[0] || {}).slice(0, 120));
  j = await GET(`/token?expiredAt=${new Date().toISOString()}`);
  check('expiredAt 声明为 Date 后可按时间筛选', j.code === 200 && j.data.totalNum > 0, `total=${j.data.totalNum}`);

  // ============ 文件上传 ============
  group('文件 file');
  const form = new FormData();
  form.append('file', new Blob(['smoke test content'], { type: 'text/plain' }), 'smoke.txt');
  const res = await fetch(`${BASE}/file?type=local`, {
    method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: form,
  });
  j = await res.json();
  check('POST /file 本地上传', j.code === 200 && typeof j.data === 'string', JSON.stringify(j).slice(0, 200));

  // ============ 权限语义 ============
  group('权限语义');
  j = await GET('/account?pageSize=1', { token: userToken });
  check('非管理员访问账号列表返回 403 而不是 401', j.code === 403, JSON.stringify(j).slice(0, 120));

  j = await GET('/account/not-an-objectid');
  check('开发环境返回真实错误信息', j.code === 400 && j.message !== 'Invalid id', j.message);

  await DEL(`/account?id=${testUser._id}`);
}

main()
  .catch((e) => check('脚本异常', false, e.stack))
  .finally(async () => {
    server.kill();
    try {
      await mongoose.connect(MONGO_URL);
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
      console.log('\n临时库已清理');
    } catch (e) {
      console.log(`\n临时库清理失败（可手动删除 ${MONGO_URL}）：${e.message}`);
    }
    const failed = results.filter((x) => !x.ok);
    if (failed.length) {
      console.log(`\n失败项：\n${failed.map((f) => `  [${f.section}] ${f.name}`).join('\n')}`);
      console.log(`\n服务端日志尾部:\n${serverLog.slice(-1500)}`);
    }
    console.log(`\n===== ${results.length - failed.length}/${results.length} 通过 =====`);
    process.exit(failed.length ? 1 : 0);
  });
