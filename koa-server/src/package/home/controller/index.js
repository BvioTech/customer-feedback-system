/*
 *  controller 自动注册
 * 除home文件之外的文件名为注册到router上的前缀路径
 * account 即为 '/account'
 */
// 引入表对象
const Account = require('../../account/model');
const Role = require('../../role/model');
const Token = require('../../token/model');
// 引入hash密码加密
const crypt = require('../../../../util/cryptPWD');
// 引入jwt
const jwt = require('../../../../util/jwt');

function getIp(ctx) {
  // get ip
  let ip = ctx.request.headers['x-forwarded-for'] || ctx.request.headers['x-real-ip'];
  // get ip from header
  if (!ip) {
    ip = ctx.request.ip;
  }
  // convert ip
  if (ip.indexOf('::ffff:') === 0) {
    ip = ip.substr(7);
  }
  return ip;
}

function randomPWD() {
  const strList = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%&*';
  return Array.from({
    length: 8,
  }, () => strList[Math.floor(Math.random() * strList.length)]).join('');
}

const SIMPLE_PWD = [
  'password',
  '123456',
  'qwerty',
  'abc123',
  'password123',
  '123456789',
  'admin',
  'letmein',
  '1234567',
  '123123',
  'football',
  'welcome',
  'monkey',
  'password1',
  'superman',
  '12345678',
  'iloveyou',
  'admin123',
];

/**
 * @api {POST} /login Login
 * @apiName Admin Login
 * @apiGroup Home
 * @apiVersion 1.0.0
 *
 * @apiBody {String} username Username
 * @apiBody {String} password Password
 *
 * @apiSuccess {String} id User id
 * @apiSuccess {String} username Username
 * @apiSuccess {String} email Email
 * @apiSuccess {String} role Role
 * @apiSuccess {String} token Token
 * @apiSuccess {Date} loginDate Last login date
 * @apiSuccess {String} loginIp Last login ip
 *
 * @apiError (Error 400) {String} message Error message
 */
async function login(ctx, next) {
  const {
    username,
    password,
  } = ctx.request.body;
  const account = await Account.findOne({
    $or: [{
      username,
    }, {
      phone: username,
    }],
  }).select('+password');
  if (!account) {
    ctx.error(400, '账号或密码错误');
    return;
  }
  await crypt.validatePWD(password, account.password).then(async () => {
    if (account.status === 'pending') {
      ctx.error(400, '账号等待审核中，请联系管理员');
      return;
    }
    if (account.status === 'inactive') {
      ctx.error(400, '账号已停用');
      return;
    }
    // 能不能登录后台由 Role 表说了算，不再维护一份硬编码白名单
    const roleRecord = await Role.findOne({ name: account.role });
    if (!roleRecord) {
      ctx.error(400, `账号角色 "${account.role}" 未在角色表中定义`);
      return;
    }
    if (roleRecord.canLoginAdmin === false) {
      ctx.error(400, '该角色不允许登录后台');
      return;
    }
    if (SIMPLE_PWD.indexOf(password) > -1) {
      ctx.error(400, '密码过于简单, 联系管理员重置');
      return;
    }
    const token = jwt.genToken({
      username,
      name: account.name,
      _id: account._id,
      role: account.role,
    });
    const ip = getIp(ctx);
    const obj = await Account.findByIdAndUpdate(account._id, {
      loginDate: new Date(),
      loginIp: ip,
      loginSource: 'web',
    }, { returnDocument: 'after' });
    // store token on redis
    if (ctx.state.redis) {
      const { redis } = ctx.state;
      const key = `__user_token__${account._id}`;
      await redis.set(key, token, 60 * 60 * 24 * 30);
    }
    // store token on db
    await Token.deleteMany({
      user: account._id,
    });
    const tokenModel = new Token({
      value: token,
      user: account._id,
      expiredAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
    });
    await tokenModel.save();
    ctx.success({
      ...obj.toObject(),
      token,
    });
  }).catch((err) => {
    ctx.error(400, '账号或密码错误');
  });
}

/**
 * @api {post} /register Register
 * @apiName Admin Register
 * @apiGroup Home
 * @apiVersion 1.0.0
 *
 * @apiBody {String} username username
 * @apiBody {String} name name
 * @apiBody {String} password password
 * @apiBody {String} role role
 * @apiSuccessExample {json} Success-Response:
 *     {
 *       "code": 200,
 *       "message": "Sign in successfully"
 *     }
 */
async function register(ctx, next) {
  const { user } = ctx;
  if (user.role !== 'admin') {
    ctx.error(403, '无权限');
    return;
  }
  const {
    phone,
    name,
  } = ctx.request.body;
  let {
    username,
    password,
  } = ctx.request.body;
  // 账号和手机号至少要有一个：原来硬性要求 phone，而后台用户管理的表单里
  // 根本没有手机号字段，导致后台新建用户必然失败
  if (!username && !phone) {
    ctx.error(400, '账号和手机号至少填一个');
    return;
  }
  if (!username) username = phone;
  // 注意不能直接写 $or: [{ username }, { phone }] —— phone 为 undefined 时
  // 该条件会被 mongoose 清成 {}，等于匹配所有文档，永远报「用户已存在」
  const duplicateConditions = [{ username }];
  if (phone) duplicateConditions.push({ phone });
  let account = await Account.findOne({ $or: duplicateConditions });
  if (account) {
    ctx.error(400, '用户已存在');
    return;
  }
  // 没给密码就随机生成一个，并在返回里带回去。
  // 原来默认成 '123456'，而它正好在登录的弱口令黑名单里 —— 这样建出来的账号永远登不进去。
  let generatedPwd = '';
  if (!password) {
    password = randomPWD();
    generatedPwd = password;
  }
  // let roleRecord = await Role.findById(role);
  // if (!roleRecord) {
  //   roleRecord = await Role.findOne({ name: 'default' });
  // }
  delete ctx.request.body.confirmPassword;
  account = new Account({
    ...ctx.request.body,
    username,
    phone,
    name: name || username,
    password: crypt.hashPWD(password),
    createdBy: ctx.user._id,
    updatedBy: ctx.user._id,
    // role: roleRecord._id,
  });
  account = await account.save();
  ctx.success({
    message: 'Sign in successfully',
    // 调用方自己给了密码时这里是空串
    password: generatedPwd,
  });
}

/**
 * @api {post} /changePWD Change password
 * @apiName Change password
 * @apiGroup Home
 * @apiVersion 1.0.0
 *
 * @apiBody {String} currentPassword Current password
 * @apiBody {String} newPassword New password
 * @apiSuccessExample {json} Success-Response:
 *    {
 *     "code": 200,
 *     "message": "Reset password successfully"
 *   }
 */
async function changePWD(ctx, next) {
  const {
    currentPassword,
    newPassword,
  } = ctx.request.body;
  const { _id } = ctx.user;

  if (!currentPassword || !newPassword) {
    ctx.error(400, '当前密码和新密码不能为空');
    return;
  }

  let account = await Account.findOne({
    _id,
  }).select('+password');

  if (!account) {
    ctx.error(400, '账号不存在');
    return;
  }

  // 验证当前密码
  try {
    await crypt.validatePWD(currentPassword, account.password);
  } catch (e) {
    ctx.error(400, '当前密码错误');
    return;
  }

  // 验证新密码不能与当前密码相同
  try {
    await crypt.validatePWD(newPassword, account.password);
    ctx.error(400, '新密码不能与当前密码相同');
    return;
  } catch (e) {
    // 新密码与当前密码不同，继续
  }

  if (SIMPLE_PWD.indexOf(newPassword) > -1) {
    ctx.error(400, '密码过于简单');
    return;
  }
  if (newPassword.length < 6) {
    ctx.error(400, '密码长度不能小于6位');
    return;
  }
  account.password = crypt.hashPWD(newPassword);
  account = await account.save();
  ctx.success('Reset password successfully');
}

/**
 * @api {post} /resetPwd reset password
 * @apiName reset password
 * @apiGroup Home
 * @apiVersion 1.0.0
 *
 * @apiBody {String} _id Account id
 */
async function resetPwd(ctx, next) {
  const {
    _id,
  } = ctx.request.body;
  let account = await Account.findOne({
    _id,
  });
  if (!account) {
    ctx.error(400, 'Invalid account');
  }
  const newPwd = randomPWD();
  account.password = crypt.hashPWD(newPwd);
  account = await account.save();
  ctx.success(newPwd);
}

/**
 * @api {post} /parseToken Parse token
 * @apiName Parse token
 * @apiGroup Home
 * @apiVersion 1.0.0
 *
 * @apiBody {String} token Token
 * @apiSuccessExample {json} Success-Response:
 *   {
 *    "code": 200,
 *    "data": {
 *    "username": "admin",
 *    "role": "5c9e1b5b0b5b8c0b8c0b8c0b",
 *    "iat": 1555555555,
 *    "exp": 1555555555
 * }
 */
async function parseToken(ctx, next) {
  const {
    token,
  } = ctx.request.body;
  ctx.success(jwt.decodeToken(token));
}

module.exports = {
  // 实体描述
  name: '系统账号操作',
  description: '系统账号操作',
  // 实体接口 [[name]:[method] [path]]: [Function]
  '登录@POST /login': login,
  '注册@POST /register': register,
  '重置密码@POST /resetPwd': resetPwd,
  '修改密码@POST /changePWD': changePWD,
  '获取认证@POST /parseToken': parseToken,
};
