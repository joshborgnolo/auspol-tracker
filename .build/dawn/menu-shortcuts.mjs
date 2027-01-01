/* Shared page-number shortcuts for the Dawn menu. The build turns this into a
   plain inline script, just as it does the filter controls. */
export function menuPageShortcuts(menu) {
  const doc = menu.ownerDocument, win = doc.defaultView;
  const pages = Array.from(menu.querySelectorAll('a[href]'));
  pages.forEach((a, i) => {
    const number = String(i + 1);
    a.setAttribute('aria-keyshortcuts', number);
    const badge = doc.createElement('span');
    badge.className = 'menu-page-number';
    badge.textContent = number;
    badge.setAttribute('aria-hidden', 'true');
    a.prepend(badge);
  });
  const hint = doc.createElement('p');
  hint.className = 'menu-shortcut-hint';
  hint.textContent = "Type a page's number to go there";
  (menu.querySelector?.('.menu-foot') || menu).append(hint);

  let pending = '', timer = null;
  function clear() {
    pending = '';
    win.clearTimeout(timer);
    timer = null;
  }
  function navigate() {
    const index = Number(pending);
    clear();
    if (index > 0 && index <= pages.length) pages[index - 1].click();
  }
  win.addEventListener('keydown', event => {
    if (event.key === 'Escape') { clear(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.repeat || event.isComposing) return;
    if (event.target?.isContentEditable || event.target?.closest?.('input,textarea,select,[contenteditable]')) return;
    if (!/^[0-9]$/.test(event.key) || !pages.length) return;
    const next = pending + event.key;
    if (!Number(next) || Number(next) > pages.length) { clear(); return; }
    event.preventDefault();
    pending = next;
    win.clearTimeout(timer);
    /* Let the first digit become a two-digit page number before navigating. */
    if (next.length >= String(pages.length).length) navigate();
    else timer = win.setTimeout(navigate, 600);
  }, true);
  win.addEventListener('blur', clear);
  return clear;
}
