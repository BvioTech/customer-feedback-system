const mongoose = require('mongoose');
const Account = require('../account/model');
const Notification = require('../notification/model');
const { tenantToken } = require('./feishu-client');
const rosterLib = require('./roster');
const storage = require('./storage');
const log = require('../../../util/log');

const DEFAULTS = {
  assign: true,
  mention: true,
  due: true,
  inapp: true,
  feishu: true,
  dueMinutes: 120,
};

const db = () => mongoose.connection.db;
const outbox = () => db().collection('feedback_notify_outbox');
const dueMarks = () => db().collection('feedback_notify_due');

function settings(workspace) {
  const saved = workspace?.notify || {};
  return {
    ...DEFAULTS,
    ...saved,
    dueMinutes: Number(saved.dueMinutes) || DEFAULTS.dueMinutes,
  };
}
function staffId(name, list) {
  return list.find((person) => person.name === name)?.id || '';
}
async function accountFor(name) {
  const id = staffId(name, rosterLib.rosterOf(await storage.read()));
  return Account.findOne({ $or: [...(id ? [{ feedbackStaffId: id }] : []), { username: name }] }).lean();
}
async function dm(openId, text) {
  const token = await tenantToken();
  const response = await fetch('https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=open_id', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ receive_id: openId, msg_type: 'text', content: JSON.stringify({ text }) }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json();
  if (!response.ok || data.code !== 0) {
    throw new Error('飞书私信失败（' + (data.code || response.status) + '）：' + (data.msg || ''));
  }
}
function namesIn(text) {
  return [...String(text || '').matchAll(/@([\u4e00-\u9fa5A-Za-z][\u4e00-\u9fa5A-Za-z0-9]{0,9})/g)]
    .map((match) => match[1])
    .filter((name) => staff.some((person) => person.name === name));
}
function eventsFor(ticket) {
  const last = ticket?.logs?.at(-1);
  if (!last) return [];
  if (last.action === '人员指派') {
    const target = String(last.detail || '').split('→')[1]?.split('·')[0]?.trim();
    return target && target !== last.actor ? [{ kind: 'assign', staff: target, detail: last.detail }] : [];
  }
  if (last.action === '移交渠道跟进人' || last.action === '重新指派材料跟进人') {
    const target = String(last.detail || '').split('→')[1]?.split('。')[0]?.trim();
    return target && target !== last.actor ? [{ kind: 'assign', staff: target, detail: last.detail }] : [];
  }
  if (last.action === '内部备注') {
    return namesIn(last.detail)
      .filter((name) => name !== last.actor)
      .map((name) => ({ kind: 'mention', staff: name, detail: last.detail }));
  }
  return [];
}
async function enqueue(staffName, ticket, kind, detail) {
  if (!staffName || !ticket?.id) return;
  const title = kind === 'due' ? '工单即将到期' : kind === 'mention' ? '有人在工单里 @ 了你' : '有工单指派给你';
  const summary = (ticket.id + ' · ' + (ticket.title || '').slice(0, 60)).replace(/\s*·\s*$/, '');
  const extra = detail ? String(detail).replace(/\s*·\s*$/, '').slice(0, 200) : '';
  await outbox().insertOne({
    staffName,
    ticketId: ticket.id,
    title,
    content: summary + (extra ? '\n' + extra : ''),
    link: '/feedback/tickets/' + ticket.id,
    at: new Date(),
    nextAt: new Date(),
    status: 'pending',
    attempts: 0,
  });
}
async function afterCommit(workspace, ticketId) {
  if (!ticketId) return;
  const config = settings(workspace);
  const ticket = workspace.tickets.find((t) => t.id === ticketId);
  if (!ticket) return;
  for (const event of eventsFor(ticket)) {
    if (event.kind === 'assign' && !config.assign) continue;
    if (event.kind === 'mention' && !config.mention) continue;
    await enqueue(event.staff, ticket, event.kind, event.detail);
  }
}
async function flush(limit = 20) {
  const pending = await outbox()
    .find({ status: 'pending', nextAt: { $lte: new Date() } })
    .sort({ at: 1 })
    .limit(limit)
    .toArray();
  if (!pending.length) return 0;
  const config = settings((await require('./storage').read()));
  for (const job of pending) {
    try {
      const account = await accountFor(job.staffName);
      if (!account) {
        await outbox().updateOne({ _id: job._id }, { $set: { status: 'skipped', note: '没有对应账号' } });
        continue;
      }
      if (config.inapp) {
        await Notification.create({
          user: account._id,
          title: job.title,
          content: job.content,
          type: 'feedback',
          link: job.link,
          status: 'unread',
        });
      }
      if (config.feishu && account.openid) {
        await dm(account.openid, job.title + '\n' + job.content + '\nhttps://feedback.violoop.ai/admin' + job.link);
      }
      await outbox().updateOne(
        { _id: job._id },
        { $set: { status: 'done', doneAt: new Date(), error: '' }, $unset: { nextAt: '' } },
      );
    } catch (error) {
      const attempts = (job.attempts || 0) + 1;
      await outbox().updateOne(
        { _id: job._id },
        {
          $set: {
            attempts,
            status: attempts >= 5 ? 'failed' : 'pending',
            error: String(error.message).slice(0, 300),
            nextAt: new Date(Date.now() + Math.min(30, 2 ** attempts) * 60000),
          },
        },
      );
      log.error('Feedback notify ' + job.ticketId + ': ' + error.message);
    }
  }
  return pending.length;
}
async function dueScan() {
  const workspace = await require('./storage').read();
  const config = settings(workspace);
  if (!config.due) return 0;
  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  let sent = 0;
  for (const ticket of workspace.tickets) {
    if (!ticket.deadline || ['已结案'].includes(ticket.stage)) continue;
    if (ticket.deadline - now > config.dueMinutes * 60000 || ticket.deadline < now - 24 * 3600 * 1000) continue;
    const owner = ticket.owner;
    if (!owner || owner.includes('值班') || owner.includes('待分派')) continue;
    const mark = await dueMarks().findOne({ ticketId: ticket.id, date: today });
    if (mark) continue;
    await dueMarks().insertOne({ ticketId: ticket.id, date: today, at: new Date() });
    await enqueue(owner, ticket, 'due', '期限 ' + new Date(ticket.deadline).toLocaleString('zh-CN', { hour12: false }));
    sent += 1;
  }
  return sent;
}
function start() {
  const loop = async () => {
    try {
      await flush();
    } catch (error) {
      log.error('Feedback notify flush: ' + error.message);
    } finally {
      setTimeout(loop, 30000).unref();
    }
  };
  const due = async () => {
    try {
      await dueScan();
    } catch (error) {
      log.error('Feedback notify due: ' + error.message);
    } finally {
      setTimeout(due, 3600000).unref();
    }
  };
  setTimeout(loop, 15000).unref();
  setTimeout(due, 60000).unref();
}

module.exports = { afterCommit, flush, dueScan, start, settings, DEFAULTS };
