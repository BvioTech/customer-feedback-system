const { createHash } = require('node:crypto');
const Account = require('../../account/model');
const createSession = require('../../home/session');
const log = require('../../../../util/log');

function configuration() {
  const clean = (value) => String(value || '').trim();
  const { FEISHU_APP_ID: appId, FEISHU_APP_SECRET: secret, FEISHU_TENANT_KEY: tenant,
    FEISHU_REDIRECT_URI: redirectUri } = process.env;
  const config = {
    appId: clean(appId),
    secret: clean(secret),
    tenant: clean(tenant),
    redirectUri: clean(redirectUri),
  };
  return config.appId && config.secret && config.tenant && config.redirectUri ? config : null;
}

async function requestFeishu(stage, url, options) {
  let response;
  let data;
  try {
    response = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
    data = await response.json();
  } catch {
    throw new Error(stage + '时无法连接飞书或读取响应，请稍后重试');
  }
  if (!response.ok || (data.code !== undefined && data.code !== 0) || data.error) {
    const detail = Number.isInteger(data.code) ? '飞书错误码 ' + data.code : 'HTTP ' + response.status;
    throw new Error(stage + '失败（' + detail + '）');
  }
  return data;
}

async function feishuUser(config, code, verifier) {
  // The v1 authorization endpoint documents v2 token exchange for PKCE.
  const token = await requestFeishu('兑换授权码', 'https://open.feishu.cn/open-apis/authen/v2/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      grant_type: 'authorization_code', client_id: config.appId, client_secret: config.secret,
      redirect_uri: config.redirectUri, code, code_verifier: verifier,
    }),
  });
  if (!token.access_token) throw new Error('飞书未返回用户访问凭证');
  const profile = await requestFeishu('读取员工身份', 'https://open.feishu.cn/open-apis/authen/v1/user_info', {
    headers: { Authorization: 'Bearer ' + token.access_token },
  });
  if (!profile.data?.open_id || !profile.data.tenant_key) throw new Error('飞书返回的员工身份缺少用户或企业标识');
  return profile.data;
}

async function localAccount(config, profile) {
  const identity = createHash('sha256')
    .update(JSON.stringify([config.appId, profile.tenant_key, profile.open_id])).digest('hex');
  const existing = await Account.findOne({ feishuIdentity: identity });
  if (existing) return existing;
  try {
    return await Account.create({
      feishuIdentity: identity, username: 'fs_' + identity.slice(0, 24),
      name: profile.name || '飞书员工', role: 'user', status: 'active',
    });
  } catch (error) {
    // Two first logins can race on the identity or username unique index.
    if (error.code === 11000) {
      const concurrent = await Account.findOne({ feishuIdentity: identity });
      if (concurrent) return concurrent;
    }
    throw error;
  }
}

// 飞书登录即自动入册：登录成功后把账号绑到名册里的同名成员，没有就新建一条。
async function withRoster(account) {
  if (!account?._id) return account;
  try {
    const roster = require('../feedback/roster');
    const state = await require('../feedback/storage').read();
    const bound = account.feedbackStaffId && roster.findById(state, account.feedbackStaffId);
    const person = bound || (await roster.ensureMember(account.name));
    if (person && person.id !== account.feedbackStaffId) {
      await Account.updateOne({ _id: account._id }, { $set: { feedbackStaffId: person.id } });
      account.feedbackStaffId = person.id;
    }
  } catch (error) {
    log.warn('Feishu login roster: ' + error.message);
  }
  return account;
}

module.exports = {
  name: '飞书登录',
  '登录配置@GET /config': async (ctx) => {
    ctx.set('Cache-Control', 'no-store');
    const config = configuration();
    ctx.success(config ? { enabled: true, appId: config.appId, redirectUri: config.redirectUri } : { enabled: false });
  },
  '员工登录@POST /session': async (ctx) => {
    ctx.set('Cache-Control', 'no-store');
    const config = configuration();
    if (!config) return ctx.error(400, '飞书登录尚未配置');
    const { code, verifier } = ctx.request.body || {};
    if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{1,1024}$/.test(code)
      || typeof verifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) {
      return ctx.error(400, '登录请求无效，请重新使用飞书登录');
    }
    let profile;
    try {
      profile = await feishuUser(config, code, verifier);
    } catch (error) {
      log.warn('Feishu login: ' + error.message);
      return ctx.error(400, error.message);
    }
    if (profile.tenant_key !== config.tenant) return ctx.error(400, '请使用本企业的飞书账号登录');
    await createSession(ctx, await withRoster(await localAccount(config, profile)));
  },
};
