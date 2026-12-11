const { defaultWorkflow } = require('../../../../shared/feedback/workflow.ts');
const { isDeepStrictEqual } = require('node:util');
const {
  intakeChannels,
  blankProduct,
  productEnds,
  defaultDirectory,
  productTypes,
  feedbackKinds,
  productSummary,
  urgencyNames,
  tagKey,
  validateTagName,
  makeTicket,
  markTag,
  withdrawTag,
  changeUrgency,
  availableActions,
  applyAction,
  currentTier,
  eventTime,
} = require('../../../../shared/feedback/prototype.ts');
const {
  attachMaterials,
  supplement,
} = require('../../../../shared/feedback/materials.ts');
const {
  assign,
  operators,
  canGroupFeedback,
} = require('../../../../shared/feedback/staff.ts');
const roster = require('./roster');

function check(condition, message, code = 422) {
  if (!condition)
    throw Object.assign(new Error(message), { feedbackCode: code });
}
function field(value, limit = 1200, optional = false) {
  if (optional && value == null) return '';
  check(
    typeof value === 'string' &&
      value.length <= limit &&
      (optional || value.trim()),
    '缺少必填内容或内容超过长度限制',
  );
  return value.trim();
}
function readTargets(entries) {
  check(Array.isArray(entries) && entries.length <= productEnds.length, '涉及端无效');
  const ids = new Set();
  return entries.map((entry) => {
    check(entry && productEnds.some((end) => end.id === entry.id) && !ids.has(entry.id), '涉及端无效或重复');
    ids.add(entry.id);
    const hardwareVersion = field(entry.hardwareVersion, 80, true);
    check(!hardwareVersion || entry.id === 'device', '硬件版本仅适用于设备端');
    return { id: entry.id, system: field(entry.system, 100, true), softwareVersion: field(entry.softwareVersion, 80, true), hardwareVersion };
  });
}
function readProduct(p) {
  check(p && productTypes.includes(p.type) && feedbackKinds.includes(p.kind), '请选择有效的产品和反馈类型');
  return {
    ...(p.targets !== undefined && { targets: readTargets(p.targets) }),
    type: p.type, kind: p.kind, name: field(p.name, 100, true),
    softwareVersion: field(p.softwareVersion, 80, true),
    model: field(p.model, 80, true), firmware: field(p.firmware, 80, true),
  };
}
function names(value, max = 100) {
  check(
    Array.isArray(value) &&
      value.length <= max &&
      value.every((x) => typeof x === 'string'),
    '列表格式不正确',
  );
  return [...new Set(value)];
}
function emptyWorkspace() {
  return {
    revision: 0,
    workflow: defaultWorkflow(),
    productDirectory: defaultDirectory(),
    feishuSources: [],
    staff: roster.seed(),
    tickets: [],
    groups: [],
    channels: intakeChannels.map((c) => ({
      ...c,
      enabled: true,
      members: ['林悦', '陈禾'],
    })),
    catalog: ['账单对账', '数据导出', '操作体验'].map((name) => ({
      name,
      key: tagKey(name),
      enabled: true,
    })),
  };
}
function workflow(t, p, files, workspace, user) {
  const actor = user.staffName;
  check(
    user.admin || operators(t, p.label, workspace.staff).some((s) => s.name === actor),
    '当前账号不能办理此节点',
    403,
  );
  const action = availableActions(t).find(option => option.label === p.label);
  check(action, '该工单当前不能执行此操作');
  const note = field(p.note);
  const version = field(p.version, 80, true);
  check(applyAction(t, action, actor, note, workspace.workflow), '请核对当前节点和处理说明');
  const log = t.logs.at(-1);
  attachMaterials(t, log, files.length ? note : '', files);
  if (action.label === '批准进入研发') {
    t.task = { id: t.task?.id || 'DEV-' + t.id.slice(3), criteria: field(p.criteria, 320, true) || note, approvedBy: actor };
  }
  if (action.label === '完成并关闭' && version) {
    t.release = { version, scope: field(p.scope, 200, true) };
    log.release = { ...t.release };
  }
}

function execute(w, kind, p, files, user) {
  const operator = user.username;
  const find = (id) => w.tickets.find((t) => t.id === id);
  const channel = (id) => w.channels.find((c) => c.id === id);
  const enabledTag = (name) =>
    w.catalog.find((c) => c.enabled && c.key === tagKey(name));
  const log = (t, action, detail) =>
    t.logs.push({
      at: eventTime(),
      tier: currentTier(t),
      action,
      actor: operator,
      detail,
    });
  check(
    !files.length || ['create', 'action', 'materials', 'importedTicket'].includes(kind),
    '此操作不接受附件',
  );
  if (kind === 'feishuSource') {
    check(user.admin, '需要管理员权限', 403);
    const { parseLink,sourceCatalog } = require('./feishu-client');
    const link = parseLink(p.url);
    const type = field(p.type, 10);
    check(['base','docx'].includes(type) && (link.type === 'wiki' || link.type === type), '来源类型与链接不符');
    const name = field(p.name,80);
    check(typeof p.enabled === 'boolean','请选择来源状态');
    const current = sourceCatalog(w.feishuSources).find(item => item.url === link.url);
    check(isDeepStrictEqual(current || null,p.original), '来源已存在或已经更新，请重新打开',409);
    const item = {
      type, name, url: link.url, enabled: p.enabled,
      // 同步开关：off 只做手动导入，in 自动接入新记录，both 另外回写工单进度。
      sync: type === 'base' && ['off', 'in', 'both'].includes(p.sync) ? p.sync : 'off',
    };
    w.feishuSources = [...w.feishuSources.filter(s => s.url !== item.url),item];
    return;
  }
  if (kind === 'staff' || kind === 'staffRemove') {
    check(user.admin, '需要管理员权限', 403);
    if (!Array.isArray(w.staff) || !w.staff.length) w.staff = roster.seed();
    const inUse = (name) =>
      w.tickets.some(
        (t) =>
          t.owner === name ||
          t.contactOwner === name ||
          t.target?.member === name ||
          t.awaitingInfo?.collector === name,
      );
    if (kind === 'staffRemove') {
      const person = w.staff.find((s) => s.id === String(p.id || ''));
      check(person, '成员不存在', 404);
      const touches = (t) =>
        t.owner === person.name ||
        t.contactOwner === person.name ||
        t.target?.member === person.name ||
        t.awaitingInfo?.collector === person.name;
      const transferTo = String(p.transferTo || '').trim();
      const affected = w.tickets.filter(touches);
      if (affected.length) {
        check(
          transferTo && w.staff.some((s) => s.name === transferTo && s.id !== person.id),
          '该成员还有工单在跟进，请指定交接人',
        );
        for (const t of affected) {
          if (t.owner === person.name) t.owner = transferTo;
          if (t.contactOwner === person.name) t.contactOwner = transferTo;
          if (t.target?.member === person.name) t.target.member = transferTo;
          if (t.awaitingInfo?.collector === person.name) t.awaitingInfo.collector = transferTo;
          log(t, '交接经办人', person.name + ' → ' + transferTo + '（原成员已从名册移除）');
        }
      }
      w.staff = w.staff.filter((s) => s.id !== person.id);
      return;
    }
    const name = field(p.name, 40);
    const team = field(p.team, 30);
    const job = field(p.job, 30, true);
    const grade = field(p.grade, 10, true) || '不限';
    check(['高级', '中级', '不限'].includes(grade), '请选择有效的等级');
    const current = p.original ? w.staff.find((s) => s.id === p.original.id) : null;
    if (p.original) check(current && isDeepStrictEqual(current, p.original), '名册已更新，请重新打开', 409);
    check(!w.staff.some((s) => s.name === name && s.id !== current?.id), '名册中已有同名成员');
    if (current) {
      check(current.name === name || !inUse(current.name), '该成员还有工单在跟进，不能改名');
      Object.assign(current, { name, team, job, grade });
      return;
    }
    check(w.staff.length < 200, '名册人数已达上限');
    w.staff.push({ id: roster.nextId(w), name, team, job, grade });
    return;
  }
  if (kind === 'notifySettings') {
    check(user.admin, '需要管理员权限', 403);
    const minutes = Number(p.dueMinutes);
    const next = {
      assign: !!p.assign,
      mention: !!p.mention,
      due: !!p.due,
      inapp: !!p.inapp,
      feishu: !!p.feishu,
      dueMinutes: minutes,
    };
    check(Number.isInteger(minutes) && minutes >= 15 && minutes <= 10080, '到期提醒需在 15 分钟到 7 天之间');
    check(!isDeepStrictEqual(next, w.notify), '提醒设置没有变化');
    w.notify = next;
    return;
  }
  if (kind === 'importedTicket') {
    const { row, origin } = p;
    const title = field(row?.title, 30000);
    const isDocument = origin.kind === 'docx';
    const {parseLink,allowedTypes} = require('./feishu-client');
    check(allowedTypes(parseLink(origin.url),w.feishuSources).includes(isDocument ? 'docx' : 'base'), '飞书来源已停用',403);
    const description = field(row.description, isDocument ? 100000 : 60000, true);
    const fingerprint = require('node:crypto').createHash('sha256').update(JSON.stringify([title, description])).digest('hex');
    const already = w.tickets.find(t => {
      const src = t.feishuSource;
      if (isDocument) return src?.kind === 'docx' && src.document === origin.document;
      return src && src.kind !== 'docx' && src.base === origin.base && src.table === origin.table &&
        (src.record && origin.record ? src.record === origin.record : src.fingerprint === fingerprint);
    });
    check(!already, '这条反馈已导入 ' + (already?.id || ''), 409);
    check(Array.isArray(row.details) && row.details.length <= 30, '来源字段无效');
    const quote = isDocument ? (description || title) : [title, description, ...row.details.map(d => field(d, 4000, true))].filter(Boolean).join('\n\n');
    const priority = field(row.priority, 80, true), kindName = field(row.kind, 80, true);
    const product = { ...blankProduct(), kind: /bug|缺陷/i.test(kindName) ? '缺陷（Bug）' : /新功能|新增/.test(kindName) ? '新增功能' : /优化|改进/.test(kindName) ? '功能改进' : '待判断' };
    const id = execute(w, 'create', { title: title.slice(0, 100), quote, product,
      priority: /^P[01]|^高/.test(priority) ? '高' : /^P[34]|^低/.test(priority) ? '低' : '中',
      urgency: 'unassessed', channelId: p.channelId, contactOwner: p.contactOwner }, files, user);
    const ticket = find(id);
    ticket.feishuSource = { ...origin, fingerprint };
    ticket.logs[0].detail += isDocument ? ' · 从飞书文档导入（版本 ' + origin.revision + '）' : ' · 从飞书多维表格' + (origin.record ? '导入' : '复制导入');
    return id;
  }
  if (kind === 'create') {
    const c = channel(p.channelId);
    check(
      c?.enabled && c.members.includes(p.contactOwner) && user.activeStaff.includes(p.contactOwner),
      '请选择启用的渠道及有效跟进人',
    );
    const quote = field(p.quote, 100000, true);
    check(quote || files.length, '请填写原始反馈或添加附件');
    const t = makeTicket(
      'FB-' + (101 + w.tickets.length),
      field(p.title, 200),
      c.name,
      quote,
      { id: c.id, owner: p.contactOwner },
      w.workflow,
    );
    check(
      ['高', '中', '低'].includes(p.priority) &&
        Object.hasOwn(urgencyNames, p.urgency),
      '优先级或紧急程度无效',
    );
    if (p.product !== undefined) t.product = readProduct(p.product);
    t.priority = p.priority;
    t.urgency = p.urgency;
    t.context = Object.fromEntries(
      ['impact', 'environment', 'expectation'].map((k) => [
        k,
        field(p.context?.[k], 10000, true),
      ]),
    );
    t.logs[0].actor = user.staffName;
    t.logs[0].flow.from.owner = user.staffName;
    t.logs[0].detail += ' · 原渠道跟进人：' + t.contactOwner;
    attachMaterials(t, t.logs[0], '', files);
    for (const name of names(p.tags || [])) {
      const tag = enabledTag(name);
      check(tag, '分类标签已停用');
      markTag(t, tag.name, user.staffName);
    }
    w.tickets.unshift(t);
    return t.id;
  }
  if (kind === 'importSettings') {
    check(user.admin, '需要管理员权限', 403);
    const defaults = emptyWorkspace();
    check(
      Array.isArray(p.channels) && Array.isArray(p.catalog),
      '旧配置格式无效',
    );
    for (const c of p.channels) {
      const current = channel(c.id);
      if (current) {
        const same = (item) =>
          item &&
          current.name === item.name &&
          current.owner === item.owner &&
          current.enabled === item.enabled &&
          current.members.join('|') === item.members.join('|');
        check(
          same(c) || same(defaults.channels.find((x) => x.id === c.id)),
          '渠道已被其他人修改，请在业务管理中核对',
        );
      }
      execute(w, 'channel', c, [], user);
    }
    for (const t of p.catalog) {
      const existing = w.catalog.find(
        (x) => x.key === tagKey(field(t.name, 32)),
      );
      if (existing) {
        check(
          existing.enabled === t.enabled ||
            defaults.catalog.some(
              (x) => x.key === existing.key && existing.enabled === x.enabled,
            ),
          '词表已被其他人修改',
        );
      }
      execute(
        w,
        'catalog',
        { name: t.name, enabled: t.enabled, existingKey: existing?.key },
        [],
        user,
      );
    }
    return;
  }
  if (kind === 'workflowPolicy') {
    check(user.admin, '需要管理员权限', 403);
    check(p.version === w.workflow.version, '流程规则已更新，请重新载入后再编辑', 409);
    const rules = p.rules;
    check(rules?.hours, '请填写办理时限');
    const hours = { ...w.workflow.hours };
    const handoffs = { ...w.workflow.handoffs };
    for (const stage of ['一线初筛', '业务分流']) {
      const team = String(rules.handoffs?.[stage]?.team || '').trim();
      if (!team) continue;
      check(team.length <= 40, '交接组名称过长');
      handoffs[stage] = {
        ...handoffs[stage],
        team,
        grade: ['高级', '中级', '不限'].includes(rules.handoffs[stage].grade) ? rules.handoffs[stage].grade : handoffs[stage].grade,
        expectedOutcome: String(rules.handoffs[stage].expectedOutcome || handoffs[stage].expectedOutcome || '').trim().slice(0, 200),
      };
    }
    for (const stage of ['待评估', '研发修改']) {
      const h = rules.hours[stage];
      check(typeof h === 'number' && Number.isInteger(h * 4) && h >= 0.25 && h <= 720, '办理时限须为 0.25 至 720 小时，按刻钟设置');
      hours[stage] = h;
    }
    const warningMinutes = rules.warningMinutes;
    check(Number.isInteger(warningMinutes) && warningMinutes >= 1 && warningMinutes <= 10080, '临期提醒须为 1 至 10080 分钟');
    const next = { ...w.workflow, hours, warningMinutes, handoffs };
    check(!isDeepStrictEqual(next, w.workflow), '流程规则没有变化');
    w.workflow = { ...next, version: next.version + 1, updatedAt: new Date().toISOString(), updatedBy: operator };
    return;
  }
  if (kind === 'productOptions') {
    check(user.admin, '需要管理员权限', 403);
    check(productEnds.some((end) => end.id === p.id), '请选择有效的产品端');
    const options = {};
    for (const key of ['systems', 'softwareVersions', 'hardwareVersions']) {
      options[key] = [...new Set(names(p[key]).map((v) => field(v, key === 'systems' ? 100 : 80)))];
    }
    check(p.id === 'device' || !options.hardwareVersions.length, '硬件版本仅适用于设备端');
    check(isDeepStrictEqual(w.productDirectory[p.id], p.original), '目录已更新，请重新打开', 409);
    w.productDirectory[p.id] = options;
    return;
  }
  if (kind === 'channel' || kind === 'catalog') {
    check(user.admin, '需要管理员权限', 403);
    const name = field(p.name, 32);
    check(typeof p.enabled === 'boolean', '请选择启用状态');
    if (kind === 'channel') {
      const id = field(p.id, 100),
        list = names(p.members);
      check(list.includes(p.owner) && list.every((name) => user.activeStaff.includes(name)), '请核对渠道跟进人');
      check(
        !w.channels.some((c) => c.id !== id && tagKey(c.name) === tagKey(name)),
        '渠道名称已存在',
      );
      const idx = w.channels.findIndex((c) => c.id === id);
      w.channels.splice(idx < 0 ? w.channels.length : idx, idx < 0 ? 0 : 1, {
        id,
        name,
        owner: p.owner,
        members: list,
        enabled: p.enabled,
      });
    } else {
      check(!validateTagName(name), '标签名称无效');
      const key = tagKey(name),
        entry = w.catalog.find((c) => c.key === key);
      if (p.existingKey) {
        check(entry && entry.key === p.existingKey, '标签不存在');
        entry.enabled = p.enabled;
      } else {
        check(!entry, '词表中已有这个名称');
        w.catalog.push({ name, key, enabled: p.enabled });
      }
    }
    return;
  }
  if (kind === 'group') {
    const ids = names(p.ids);
    const group = p.target && w.groups.find((g) => g.id === p.target);
    check(!p.target || group, '候选问题不存在');
    check(
      ids.length >= (group ? 1 : 2) &&
        ids.every(
          (id) =>
            find(id) &&
            !find(id).resolution?.duplicateOf &&
            !w.groups.some((g) => g.ids.includes(id)),
        ),
      '请选择尚未归并的独立工单',
    );
    check(
      user.admin ||
        canGroupFeedback(user.staffName, w.workflow.handoffs['一线初筛'].team, w.staff),
      '需要二级经办人',
      403,
    );
    const target = group || {
      id: 'P-' + String(w.groups.length + 1).padStart(2, '0'),
      title: field(p.title, 100),
      ids: [],
    };
    target.ids.push(...ids);
    if (!group) w.groups.push(target);
    for (const id of ids)
      log(
        find(id),
        '归并候选问题',
        target.id + ' · ' + target.title + ' ｜ 本次关联 ' + ids.join('、'),
      );
    return;
  }
  const t = find(p.id);
  check(t, '工单不存在', 404);
  const accountable =
    user.admin ||
    t.owner === user.staffName ||
    t.contactOwner === user.staffName ||
    operators(t, undefined, w.staff).some((s) => s.name === user.staffName);
  switch (kind) {
    case 'product': {
      check(accountable && t.stage !== '已结案', '当前账号或工单状态无法修改产品信息', 403);
      const product = readProduct(p.product);
      const current = t.product || blankProduct();
      const original = readProduct(p.original);
      check(isDeepStrictEqual(current, original), '产品信息已更新，请重新打开后核对', 409);
      if (isDeepStrictEqual(current, product)) break;
      const previous = productSummary(t.product) || '待确认';
      t.product = product;
      log(t, '更新产品反馈信息', previous + ' → ' + (productSummary(product) || '待确认'));
      break;
    }
    case 'action':
      workflow(t, p, files, w, user);
      break;
    case 'assign':
      check(user.admin || operators(t, undefined, w.staff).some(s => s.name === user.staffName), '无权指派此工单', 403);
      if (t.awaitingInfo) {
        check(!user.activeStaff.includes(t.awaitingInfo.collector) && user.activeStaff.includes(p.member),
          '请选择启用的成员接替已停用的材料跟进人');
        const previous = t.awaitingInfo.collector;
        t.awaitingInfo.collector = p.member;
        log(t, '重新指派材料跟进人', previous + ' → ' + p.member);
        break;
      }
      check(user.activeStaff.includes(p.member) && assign(t, p.member, operator, w.staff), '当前无法指派给此成员');
      break;
    case 'contact': {
      check(accountable, '无权移交此工单', 403);
      const reason = field(p.note);
      check(
        t.stage !== '已结案' &&
          t.contactOwner !== p.member &&
          channel(t.channelId)?.members.includes(p.member) && user.activeStaff.includes(p.member),
        '请选择有效的新跟进人',
      );
      const previous = t.contactOwner;
      t.contactOwner = p.member;
      if (!t.awaitingInfo && t.team === '渠道组' && t.owner === previous)
        t.owner = p.member;
      log(t, '移交渠道跟进人', previous + ' → ' + p.member + '。' + reason);
      break;
    }
    case 'note':
      log(t, '内部备注', field(p.note, 10000));
      break;
    case 'materials': {
      const note = field(p.note, 10000, true);
      check(
        !t.awaitingInfo && (note || files.length),
        '请从补充请求登记结果，或添加材料',
      );
      supplement(t, operator, note, files);
      break;
    }
    case 'addTag': {
      const tag = enabledTag(field(p.name, 32));
      check(tag, '请选择启用的标签');
      const error = markTag(t, tag.name, user.staffName);
      check(!error, error);
      break;
    }
    case 'removeTag':
      check(
        t.tags.some((x) => x.key === p.key && x.authors.includes(user.staffName)),
        '只能撤回自己的标记',
      );
      withdrawTag(t, p.key, user.staffName);
      break;
    case 'urgency':
      check(
        Object.hasOwn(urgencyNames, p.value) && t.urgency !== p.value,
        '紧急程度无效',
      );
      changeUrgency(t, p.value, user.staffName, field(p.note, 240));
      break;
    default:
      check(false, '不支持此操作');
  }
  return t.id;
}
module.exports = { check, emptyWorkspace, execute };
