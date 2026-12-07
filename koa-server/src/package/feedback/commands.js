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
  handoffRoute,
} = require('../../../../shared/feedback/prototype.ts');
const {
  attachMaterials,
  supplement,
} = require('../../../../shared/feedback/materials.ts');
const {
  staff,
  assign,
  members,
  operators,
} = require('../../../../shared/feedback/staff.ts');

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
function isStaff(name) {
  return staff.some((s) => s.name === name);
}
function emptyWorkspace() {
  return {
    revision: 0,
    productDirectory: defaultDirectory(),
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
  const actor = user.admin ? field(p.actor, 100) : user.staffName;
  check(
    operators(t, p.label).some((s) => s.name === actor),
    '当前账号不能办理此节点',
    403,
  );
  const a = availableActions(t, actor).find(
    (option) => option.label === p.label,
  );
  check(a, '该工单当前不能执行此操作');
  const note = field(p.note);
  let evidence = note;
  if (a.label === '批准进入研发')
    evidence += ' ｜ 验收标准 ' + field(p.criteria, 320);
  if (a.label === '确认解决') {
    check(
      ['版本修复', '配置调整', '操作指导'].includes(p.category),
      '请选择解决类别',
    );
    evidence += ' ｜ 解决类别 ' + p.category;
  }
  if (a.label === '登记发布')
    evidence +=
      ' ｜ 版本 ' +
      field(p.version, 80) +
      ' ｜ 生效范围 ' +
      field(p.scope, 200);
  if (a.label === '请求补充') check(isStaff(p.collector), '请选择材料跟进人');
  if (a.next === '待接单') {
    const route = handoffRoute(t.stage);
    check(route && Number.isFinite(Date.parse(p.due)), '请填写接单期限');
    check(
      !p.member ||
        members(route.team, route.job, route.grade).some(
          (s) => s.name === p.member,
        ),
      '接收人不符合接单条件',
    );
  }
  check(
    applyAction(t, a, actor, evidence, {
      due: p.due,
      member: p.member || undefined,
      expectedOutcome: field(p.expectedOutcome, 200, true),
      collector: p.collector,
      originalId: p.originalId,
      tickets: workspace.tickets,
    }),
    '请核对当前节点、原单和跟进时间',
  );
  const log = t.logs.at(-1);
  attachMaterials(
    t,
    log,
    files.length || a.label === '登记补充结果' ? note : '',
    files,
  );
  if (a.label === '登记发布') {
    t.release = { version: p.version.trim(), scope: p.scope.trim() };
    log.release = { ...t.release };
  }
  if (a.label === '批准进入研发')
    t.task = {
      id: t.task?.id || 'DEV-' + t.id.slice(3),
      criteria: p.criteria.trim(),
      approvedBy: actor,
    };
  if (a.label === '确认解决')
    t.resolution = { category: p.category, evidence: note, actor };
}

function execute(w, kind, p, files, user) {
  const operator = user.username;
  const roleActor = user.admin ? p.actor || operator : user.staffName;
  if (['addTag', 'removeTag', 'urgency'].includes(kind))
    check(
      roleActor === user.username ||
        roleActor === user.staffName ||
        isStaff(roleActor),
      '经手人员无效',
    );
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
    !files.length || ['create', 'action', 'materials'].includes(kind),
    '此操作不接受附件',
  );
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
    t.logs[0].actor = operator;
    t.logs[0].detail += ' · 原渠道跟进人：' + t.contactOwner;
    attachMaterials(t, t.logs[0], '', files);
    for (const name of names(p.tags || [])) {
      const tag = enabledTag(name);
      check(tag, '分类标签已停用');
      markTag(t, tag.name, operator);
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
        members('业务运营组').some((s) => s.name === user.staffName) ||
        members('技术支持组').some((s) => s.name === user.staffName),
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
    for (const id of target.ids)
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
    operators(t).some((s) => s.name === user.staffName);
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
      check(accountable, '无权指派此工单', 403);
      check(assign(t, p.member, operator), '当前无法指派给此成员');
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
      const error = markTag(t, tag.name, field(roleActor, 100));
      check(!error, error);
      break;
    }
    case 'removeTag':
      check(
        t.tags.some((x) => x.key === p.key && x.authors.includes(roleActor)),
        '只能撤回自己的标记',
      );
      withdrawTag(t, p.key, roleActor);
      break;
    case 'urgency':
      check(
        Object.hasOwn(urgencyNames, p.value) && t.urgency !== p.value,
        '紧急程度无效',
      );
      changeUrgency(t, p.value, roleActor, field(p.note, 240));
      break;
    default:
      check(false, '不支持此操作');
  }
  return t.id;
}
module.exports = { check, emptyWorkspace, execute };
