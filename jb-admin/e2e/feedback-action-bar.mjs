export async function openTicketAction(page, label) {
  const bar = page.getByRole('region', { name: '工单操作' })
  await bar.waitFor()
  const primary = bar.getByRole('button', { name: label, exact: true })
  if (await primary.isVisible()) return primary.click()
  await bar.getByRole('button', { name: '更多操作' }).click()
  await page.getByRole('menuitem', { name: label, exact: true }).click()
}
