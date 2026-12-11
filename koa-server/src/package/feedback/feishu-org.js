const { createHash } = require('node:crypto');
const { tenantToken } = require('./feishu-client');
const Account = require('../account/model');
const rosterLib = require('./roster');
const storage = require('./storage');
const { check } = require('./commands');

const ROOT = 'https://open.feishu.cn/open-apis';

async function api(path, init = {}) {
  const token = await tenantToken();
  let response, data;
  try {
    response = await fetch(ROOT + path, {
      ...init,
      headers: {
        Authorization: 'Bearer ' + token,
        ...(init.body ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
      },
      signal: AbortSignal.timeout(20000),
    });
    data = await response.json();
  } catch {
    check(false, '连接飞书通讯录超时，请重试', 502);
  }
  if (!response.ok || data.code !== 0) {
    const hint = data.code === 40004 || data.code === 99991672
      ? '，请确认应用可用范围覆盖这些部门，且已开通通讯录读取权限'
      : '';
    check(false, '飞书通讯录读取失败（' + (data.code || response.status) + '）' + hint, 502);
  }
  return data.data;
}
async function listDepartments(parent = '0') {
  const rows = [];
  let page = '';
  do {
    const params = new URLSearchParams({ parent_department_id: parent, page_size: '50', department_id_type: 'open_department_id' });
    if (page) params.set('page_token', page);
    const data = await api('/contact/v3/departments?' + params);
    rows.push(...(data.items || []));
    page = data.has_more ? data.page_token : '';
  } while (page);
  return rows;
}
async function allDepartments() {
  const seen = new Map();
  const walk = async (parent) => {
    for (const item of await listDepartments(parent)) {
      if (seen.has(item.open_department_id)) continue;
      seen.set(item.open_department_id, {
        id: item.open_department_id,
        name: item.name || '部门 ' + String(item.open_department_id).slice(-4),
        members: item.member_count || 0,
        parent,
      });
      await walk(item.open_department_id);
    }
  };
  await walk('0');
  return [...seen.values()];
}
async function usersOf(departmentId) {
  const rows = [];
  let page = '';
  do {
    const params = new URLSearchParams({
      department_id: departmentId,
      page_size: '50',
      user_id_type: 'open_id',
      department_id_type: 'open_department_id',
    });
    if (page) params.set('page_token', page);
    const data = await api('/contact/v3/users/find_by_department?' + params);
    rows.push(...(data.items || []).map((user) => ({
      openId: user.open_id,
      name: user.name,
      email: user.email || '',
      mobile: user.mobile || '',
      departments: user.department_ids || [],
      status: user.status?.is_activated === false ? 'inactive' : 'active',
    })));
    page = data.has_more ? data.page_token : '';
  } while (page);
  return rows;
}
function identity(appId, tenantKey, openId) {
  return createHash('sha256').update(JSON.stringify([appId, tenantKey, openId])).digest('hex');
}
async function collect(departmentIds) {
  const seen = new Map();
  for (const id of departmentIds) {
    for (const user of await usersOf(id)) if (!seen.has(user.openId)) seen.set(user.openId, user);
  }
  return [...seen.values()];
}
async function preview(departmentIds) {
  const departments = await allDepartments();
  const targets = departmentIds?.length ? departmentIds : departments.map((d) => d.id);
  const members = new Map();
  const counts = new Map();
  const groups = await Promise.all(targets.map(async (id) => ({ id, rows: await usersOf(id) })));
  for (const { id, rows } of groups) {
    counts.set(id, rows.length);
    for (const user of rows) if (!members.has(user.openId)) members.set(user.openId, user);
  }
  const list = [...members.values()];
  const existing = await Account.countDocuments({ feishuIdentity: { $exists: true, $ne: null } });
  return {
    departments: departments.map((item) => ({ ...item, members: counts.get(item.id) || item.members || 0 })),
    members: list.length,
    sample: list.slice(0, 10).map((m) => m.name),
    existing,
  };
}
async function importMembers(list) {
  const appId = String(process.env.FEISHU_APP_ID || '').trim();
  const tenant = String(process.env.FEISHU_TENANT_KEY || '').trim();
  check(appId && tenant, '工作台尚未配置飞书企业标识', 503);
  check(Array.isArray(list) && list.length > 0, '没有需要导入的成员', 400);
  check(list.length <= 500, '一次最多导入 500 人', 400);
  let created = 0;
  let skipped = 0;
  for (const item of list) {
    const openId = String(item?.openId || '').trim();
    const name = String(item?.name || '').trim();
    if (!openId || !name) {
      skipped += 1;
      continue;
    }
    const key = identity(appId, tenant, openId);
    if (await Account.findOne({ feishuIdentity: key })) {
      skipped += 1;
      continue;
    }
    // 通讯录预创建：先在名册里开户，再把账号绑上去。
    const person = await rosterLib.ensureMember(name);
    try {
      await Account.create({
        username: 'fs_' + key.slice(0, 24),
        name,
        email: String(item?.email || '').trim() || undefined,
        role: 'user',
        status: 'active',
        openid: openId,
        feishuIdentity: key,
        ...(person ? { feedbackStaffId: person.id } : {}),
      });
      created += 1;
    } catch (error) {
      if (error.code === 11000) skipped += 1;
      else throw error;
    }
  }
  return { created, skipped, total: list.length };
}
async function provision(departmentIds) {
  const appId = process.env.FEISHU_APP_ID;
  const tenant = process.env.FEISHU_TENANT_KEY;
  check(appId && tenant, '工作台尚未配置飞书企业标识', 503);
  const departments = await allDepartments();
  const targets = departmentIds?.length ? departmentIds : departments.map((d) => d.id);
  const members = await collect(targets);
  let created = 0;
  let skipped = 0;
  for (const member of members) {
    if (!member.openId || !member.name) {
      skipped += 1;
      continue;
    }
    const key = identity(appId, tenant, member.openId);
    if (await Account.findOne({ feishuIdentity: key })) {
      skipped += 1;
      continue;
    }
    const person = await rosterLib.ensureMember(member.name);
    try {
      await Account.create({
        username: 'fs_' + key.slice(0, 24),
        name: member.name,
        email: member.email || undefined,
        role: 'user',
        status: 'active',
        openid: member.openId,
        feishuIdentity: key,
        ...(person ? { feedbackStaffId: person.id } : {}),
      });
      created += 1;
    } catch (error) {
      if (error.code === 11000) skipped += 1;
      else throw error;
    }
  }
  return { created, skipped, total: members.length };
}
module.exports = { preview, provision, importMembers, allDepartments, identity };
