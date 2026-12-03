// Keep table semantics and a real detail link. Controls and text selection own their clicks.
export function openTicketRow(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || !(event.target instanceof Element)) return
  if (
    event.target.closest(
      'a, button, input, select, textarea, label, summary, [role="button"], [role="menuitem"]'
    )
  )
    return
  if (window.getSelection()?.toString()) return
  const row = event.currentTarget as HTMLElement
  const link = row.querySelector<HTMLAnchorElement>('a.ticket-link')
  if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) link.click()
}
