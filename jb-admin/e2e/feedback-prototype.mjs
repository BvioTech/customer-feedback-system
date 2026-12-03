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
  await detail.waitFor();
  await page.getByRole('button', { name: /FB-102/ }).click();
  await detail.getByText('待 结算运营组 接单', { exact: false }).waitFor();
  if (process.env.PROTOTYPE_IMAGE) await page.screenshot({ path: process.env.PROTOTYPE_IMAGE });
  await page.getByRole('button', { name: '登记反馈', exact: true }).click();
  let form = page.getByRole('dialog');
  await form.getByLabel('反馈标题').fill('对账验证样本');
  await form.getByLabel('原始反馈').fill('三笔退款的日期错位');
  await form.getByRole('button', { name: '保存记录' }).click();
  await detail.getByRole('heading', { name: '对账验证样本' }).waitFor();

  async function act(label, note, handoff = false) {
    await detail.getByRole('button', { name: label, exact: true }).click();
    form = page.getByRole('dialog');
    await form.getByLabel('经手人（演练）').fill('演练人员');
    await form.locator('textarea').fill(note);
    if (handoff) {
      await form.getByLabel('接单期限').fill('2027-01-04T11:00');
      await form.getByLabel('期望接收方完成什么').fill('定位样本中日期差异的原因');
    }
    await form.getByRole('button', { name: '保存记录' }).click();
    await form.waitFor({ state: 'hidden' });
  }
  await act('升级到业务组', '核查对账记录', true);
  await act('接单', '核对业务流水');
  await act('发起专项核实', '需要核实跨日样本', true);
  await act('接单', '检查三个样本');
  await act('提交评估', '确定修复日期转换');
  await act('退回补证', '补一笔跨年记录');
  await act('提交评估', '跨年样本亦可复现');
  await act('批准进入研发', '三笔样本日期须正确');
  await act('提交复验', '已修正跨日边界');
  await act('退回研发', '一笔跨年样本仍失败');
  await act('提交复验', '修正跨年边界');
  await act('复验通过', '三笔样本均符合验收标准');
  await act('登记发布', '2.4.1 对试点环境生效');
  for (const department of ['产品评估组', '技术支持组', '业务运营组']) {
    assert.equal(await detail.locator('dd').first().innerText(), department);
    await act('回传下一节点', '已验证本节点负责的场景');
  }
  await act('仍有问题', '第三笔仍失败');
  await detail.getByRole('button', { name: '提交评估' }).waitFor();
  assert.equal(await detail.locator('dd').first().innerText(), '业务运营组');
  await page.getByRole('button', { name: /FB-101/ }).click();
  await act('登记处理办法', '原渠道给出操作办法');
  await act('确认解决', '原会话已确认');
  await detail.locator('.el-tag').getByText('已结案').waitFor();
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
