import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = process.env.BASE_URL || 'http://localhost:5181';
if (!process.env.E2E_PWD) throw new Error('Set E2E_PWD to the test employee password.');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 940 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(base + '/admin/feedback/workbench');
  await page.waitForURL('**/login**');
  await page.getByPlaceholder('用户名').fill(process.env.E2E_USER || 'admin');
  await page.getByPlaceholder('密码', { exact: true }).fill(process.env.E2E_PWD);
  await page.getByRole('button', { name: '登录' }).click();
  await page.getByText('反馈工作台', { exact: true }).first().click();
  const detail = page.getByRole('article', { name: '反馈详情' });
  const board = page.getByRole('region', { name: '工单列表' });
  await board.waitFor();
  if (process.env.PROTOTYPE_IMAGE) await page.screenshot({ path: process.env.PROTOTYPE_IMAGE });
  await board.getByRole('button',{name:/导出的门店编码/}).click();
  const progress = detail.getByRole('region',{name:'闭环进度'});
  await progress.locator('.track [aria-current="step"]').getByText('二级 · 交付验收').waitFor();
  assert.equal(await progress.locator('.return-route li').count(),3);
  const levels = detail.getByRole('region',{name:'分级处置'});
  assert.equal(await levels.locator('.level').count(),3);
  if(process.env.DETAIL_IMAGE) await page.screenshot({path:process.env.DETAIL_IMAGE});
  const development = levels.locator('.level').nth(2);
  await development.getByRole('button',{name:/查看本级/}).click();
  await levels.locator('.level-events').getByText('退回研发',{exact:true}).waitFor();
  const sampleTimes = await levels.locator('.level-events time').allTextContents();
  assert.equal(new Set(sampleTimes).size,sampleTimes.length);
  await detail.getByRole('button',{name:'流转历史',exact:true}).click();
  await detail.getByLabel('经办层级').selectOption('3');
  await detail.getByLabel('记录类型').selectOption('退回与重开');
  assert.equal(await detail.locator('.timeline li').count(),1);
  await detail.getByText(/重新导入导出文件时/).waitFor();
  await page.setViewportSize({width:650,height:800});
  assert.ok(await page.locator('.bench').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.setViewportSize({width:1400,height:940});
  await detail.getByRole('button',{name:/返回工单队列/}).click();
  const side = page.locator('.side_menu');
  async function goToModule(name) {
    await side.getByRole('menuitem', {name, exact:true}).click();
    await page.locator('.module').getByRole('heading', {name, exact:true}).waitFor();
  }
  for (const name of ['我的待办','一级收件箱','二级分析分流','准入评估','三级研发与测试','发布中心','验收与回访','运营看板','渠道与组织配置']) {
    await goToModule(name);
    assert.ok(await page.locator('.module tbody tr, .module .task').count(), name);
  }
  await page.getByRole('button',{name:'调整负责人'}).first().click();
  await page.getByRole('dialog').locator('select').selectOption('陈禾');
  await page.getByRole('button',{name:'保存配置'}).click();
  await goToModule('一级收件箱');
  await page.getByRole('button',{name:'登记反馈'}).click();
  await page.getByLabel('反馈标题').fill('渠道负责人联动样例');
  await page.getByLabel('原始反馈').fill('核对新工单渠道跟进人');
  await page.getByRole('button',{name:'保存记录'}).click();
  await detail.waitFor();
  assert.equal(await detail.locator('dd').nth(2).innerText(),'陈禾');
  await detail.getByRole('button',{name:/返回一级收件箱/}).click();
  await goToModule('二级分析分流');
  await page.getByRole('button',{name:'归并候选问题'}).click();
  const grouping = page.getByRole('dialog');
  await grouping.getByLabel('候选问题名称').fill('关联演练样例');
  await grouping.getByRole('checkbox').nth(0).check();
  await grouping.getByRole('checkbox').nth(1).check();
  await grouping.getByRole('button',{name:'保存归并'}).click();
  await page.getByText(/P-02 · 关联演练样例/).waitFor();
  await page.locator('.summary').filter({hasText:'关联演练样例'}).getByRole('button').first().click();
  await detail.getByRole('button',{name:'流转历史'}).click();
  await detail.locator('.timeline').getByText('归并候选问题',{exact:true}).waitFor();
  await side.getByRole('menuitem',{name:'工单总览',exact:true}).click();
  await board.waitFor();
  await page.getByRole('button', { name: /^待接单/ }).click();
  assert.equal(await board.locator('tbody tr').count(),1);
  await page.getByRole('button', { name: '指派 FB-102' }).click();
  await page.getByLabel('指派给').selectOption('张宁');
  await page.getByRole('button', { name: '确认指派' }).click();
  await board.getByRole('button', { name: /月底对账时/ }).click();
  await detail.getByText('待 结算运营组 接单', { exact: false }).waitFor();
  await detail.getByRole('button', {name:'接单',exact:true}).click();
  assert.equal(await page.getByLabel('操作人员（演练）').locator('option').count(),1);
  assert.equal(await page.getByLabel('操作人员（演练）').inputValue(),'张宁');
  await page.getByRole('button',{name:'取消',exact:true}).click();
  await detail.getByRole('button', { name: '内部协作' }).click();
  await detail.getByLabel('调查记录或待核事项').fill('核对原渠道凭证');
  await detail.getByRole('button', {name:'记录备注'}).click();
  await detail.locator('.timeline').getByText('核对原渠道凭证').waitFor();
  await detail.getByRole('button', {name:'返回工单队列',exact:false}).click();
  await page.getByRole('button', { name: '登记反馈', exact: true }).click();
  let form = page.getByRole('dialog');
  await form.getByLabel('反馈标题').fill('对账验证样本');
  await form.getByLabel('原始反馈').fill('三笔退款的日期错位');
  await form.getByRole('button', { name: '保存记录' }).click();
  await detail.getByRole('heading', { name: '对账验证样本' }).waitFor();

  async function act(label, note, handoff = false) {
    await detail.getByRole('button', { name: label, exact: true }).click();
    form = page.getByRole('dialog');
    assert.ok(await form.getByLabel('操作人员（演练）').inputValue());
    await form.locator('textarea').fill(note);
    if (handoff) {
      await form.getByLabel('接单期限').fill('2027-01-04T11:00');
      await form.getByLabel('期望接收方完成什么').fill('定位样本中日期差异的原因');
    }
    if(label==='批准进入研发') await form.getByLabel('可验证的验收标准').fill('三个跨日样本与原账期一致');
    if(label==='登记发布') {
      await form.getByLabel('发布版本').fill(note.split(' ')[0]);
      await form.getByLabel('生效范围').fill('试点环境');
    }
    await form.getByRole('button', { name: '保存记录' }).click();
    await form.waitFor({ state: 'hidden' });
  }
  await act('升级到业务组', '核查对账记录', true);
  await detail.locator('.detail-head').getByText(/一级初筛/).waitFor();
  await act('接单', '核对业务流水');
  await detail.locator('.detail-head').getByText(/二级分析评估/).waitFor();
  await act('请二级专项协查', '需要核实跨日样本', true);
  await act('接单', '检查三个样本');
  await detail.locator('.detail-head').getByText(/二级分析评估/).waitFor();
  await act('提交评估', '确定修复日期转换');
  await act('退回补证', '补一笔跨年记录');
  await act('提交评估', '跨年样本亦可复现');
  await act('批准进入研发', '三笔样本日期须正确');
  await detail.locator('.detail-head').getByText(/三级研发/).waitFor();
  await detail.getByText('验收标准　三个跨日样本与原账期一致', {exact:true}).waitFor();
  await act('提交复验', '已修正跨日边界');
  await act('退回研发', '一笔跨年样本仍失败');
  await act('提交复验', '修正跨年边界');
  await act('复验通过', '三笔样本均符合验收标准');
  await act('登记发布', '2.4.1 对试点环境生效');
  await detail.locator('.detail-head').getByText(/二级分析评估/).waitFor();
  await act('原范围退回研发', '二级验收发现一个已批准场景仍失败');
  await progress.locator('.track li').nth(3).getByText('前轮已办理').waitFor();
  await detail.locator('.detail-head').getByText(/三级研发/).waitFor();
  await act('提交复验', '已修复原验收场景');
  await act('复验通过', '二级反馈的样本通过');
  await act('登记发布', '2.4.2 已覆盖原环境');
  await goToModule('发布中心');
  const releaseRow = page.locator('.module tbody tr').filter({hasText:'对账验证样本'});
  await releaseRow.getByText('2.4.2 · 试点环境',{exact:true}).waitFor();
  await goToModule('验收与回访');
  await page.locator('.module tbody tr').filter({hasText:'对账验证样本'}).getByRole('button',{name:'办理验收'}).click();
  for (const department of ['产品评估组', '技术支持组', '业务运营组']) {
    assert.equal(await detail.locator('dd').first().innerText(), department);
    await act('回传下一节点', '已验证本节点负责的场景');
  }
  await detail.locator('.detail-head').getByText(/一级初筛/).waitFor();
  assert.equal(await detail.locator('dd').nth(1).innerText(), await detail.locator('dd').nth(2).innerText());
  await act('仍有问题', '第三笔仍失败');
  await detail.getByRole('button', { name: '提交评估' }).waitFor();
  assert.equal(await detail.locator('dd').first().innerText(), '业务运营组');
  await side.getByRole('menuitem',{name:'工单总览',exact:true}).click();
  await page.getByRole('button', { name: /^全部工单/ }).click();
  await board.getByRole('button', { name: /批量导出后/ }).click();
  await act('登记处理办法', '原渠道给出操作办法');
  await act('确认解决', '原会话已确认');
  assert.equal(await progress.locator('.track li').filter({hasText:'未经过'}).count(),3);
  await detail.locator('.el-tag').getByText('已结案').waitFor();
  await detail.getByText('关闭依据 · 操作指导').waitFor();
  await goToModule('运营看板');
  await page.getByRole('button',{name:/已关闭/}).click();
  await page.locator('.module tbody tr').filter({hasText:'批量导出后'}).getByText('操作指导',{exact:true}).waitFor();
  await side.getByRole('menuitem',{name:'工单总览',exact:true}).click();
  await page.getByRole('textbox', { name: '搜索反馈' }).fill('无此反馈编号');
  await page.getByText('没有匹配的反馈').waitFor();
  await page.getByRole('textbox', { name: '搜索反馈' }).fill('');
  await page.setViewportSize({ width: 650, height: 800 });
  assert.ok(await page.locator('.bench').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  assert.deepEqual(errors, []);
  console.log('Verified authenticated entry, intake, three-stage routing, evidence return, approval, QA retry, reverse handoffs, reopening and closure.');
} finally {
  await browser.close();
}
