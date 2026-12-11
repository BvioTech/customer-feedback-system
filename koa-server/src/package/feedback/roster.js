const { randomUUID } = require('node:crypto');
const { staff: seedRoster, defaultStaff } = require('../../../../shared/feedback/staff.ts');

// The workbench keeps its roster in workspace state. Older workspaces were created
// before the roster became configurable, so fall back to the seed list once.
function rosterOf(state) {
  const list = state?.staff;
  return Array.isArray(list) && list.length ? list : seedRoster;
}

function seed() {
  return defaultStaff();
}

function ids(state) {
  return new Map(rosterOf(state).map((person) => [person.name, person.id]));
}

function findById(state, id) {
  return rosterOf(state).find((person) => person.id === id);
}

function findByName(state, name) {
  const target = String(name || '').trim().toLowerCase();
  if (!target) return undefined;
  return rosterOf(state).find((person) => person.name.trim().toLowerCase() === target);
}

function nextId(state) {
  const used = new Set(rosterOf(state).map((person) => person.id));
  let index = rosterOf(state).length + 1;
  while (used.has('staff-' + String(index).padStart(3, '0'))) index += 1;
  return 'staff-' + String(index).padStart(3, '0');
}

// 成员来自飞书：登录或从通讯录导入时自动入册，管理员再补组/岗位/等级。
async function ensureMember(name, options = {}) {
  const clean = String(name || '').trim();
  if (!clean) return null;
  const store = require('./storage');
  const known = findByName(await store.read(), clean);
  if (known) return known;
  const user = {
    id: 'system:roster',
    username: 'roster-sync',
    staffName: '名册同步',
    admin: true,
    activeStaff: [],
  };
  const payload = {
    name: clean,
    team: String(options.team || '').trim() || '未分组',
    job: String(options.job || '').trim(),
    grade: ['高级', '中级', '不限'].includes(options.grade) ? options.grade : '不限',
  };
  try {
    const state = await store.read();
    await store.write('staff', payload, [], state.revision, randomUUID(), user);
  } catch (error) {
    // 并发入册时后到的一次会撞版本号；再读一次通常就已经有这条成员了。
    const again = findByName(await store.read(), clean);
    if (again) return again;
    throw error;
  }
  return findByName(await store.read(), clean);
}

module.exports = { rosterOf, seed, ids, findById, findByName, nextId, ensureMember };
