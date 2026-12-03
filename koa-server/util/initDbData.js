const Account = require('../src/package/account/model');
const Role = require('../src/package/role/model');
// 引入hash密码加密
const crypt = require('./cryptPWD');
const log = require('./log');

// 内置角色。名字必须和 Account.role 存的值一致 —— Role 表是角色的唯一定义来源。
const DEFAULT_ROLES = [
  {
    name: 'admin',
    title: '系统管理员',
    permission: ['read', 'create', 'update', 'delete'],
    canLoginAdmin: true,
    default: 1,
  },
  {
    name: 'user',
    title: '普通用户',
    permission: [],
    canLoginAdmin: true,
    default: 1,
  },
];

async function initRole() {
  await Promise.all(DEFAULT_ROLES.map(async (role) => {
    const exist = await Role.findOne({ name: role.name });
    if (exist) return;
    const result = await new Role(role).save();
    log.info(`Init role [${role.name}] => ${result._id}`);
  }));
}

async function initAdmin() {
  const admin = await Account.findOne({ username: 'admin' });
  if (!admin) {
    // 脚手架默认口令，首次登录后立刻改。新项目可改这一处。
    const password = process.env.ADMIN_PASSWORD || 'JbAdmin@2026';
    const model = new Account({
      username: 'admin',
      password: crypt.hashPWD(password),
      name: 'Admin',
      role: 'admin',
    });
    const result = await model.save();
    log.info(`Init default account => admin:${password}`);
  }
}

module.exports = async () => {
  await initRole();
  await initAdmin();
};
