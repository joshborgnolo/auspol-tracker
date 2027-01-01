/* The Dawn menu's colour theme switch. The build turns this into a plain
   inline script, as it does the page-number shortcuts. "auto" follows the
   device (the pages' prefers-color-scheme rules); "light" and "dark" set
   <html data-theme>, which those rules defer to. */
export const THEME_KEY = 'apt-theme';
export const themeHeadScript = `<script>try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}</script>`;
export function menuThemeSwitch(menu) {
  const doc = menu.ownerDocument, win = doc.defaultView, root = doc.documentElement;
  const read = () => { try { const t = win.localStorage.getItem('apt-theme'); return t === 'light' || t === 'dark' ? t : 'auto'; } catch (e) { return 'auto'; } };
  const box = doc.createElement('div');
  box.className = 'menu-theme';
  const label = doc.createElement('span');
  label.className = 'menu-theme-l';
  label.id = 'menu-theme-l';
  label.textContent = 'Theme';
  const group = doc.createElement('div');
  group.className = 'menu-theme-g';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', 'menu-theme-l');
  const buttons = [['auto', 'Auto', "Follow your device's setting"], ['light', 'Light'], ['dark', 'Dark']].map(([value, text, title]) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.dataset.theme = value;
    b.textContent = text;
    if (title) b.title = title;
    b.addEventListener('click', () => set(value, true));
    group.append(b);
    return b;
  });
  box.append(label, group);
  const foot = menu.querySelector('.menu-foot');
  if (foot) foot.prepend(box); else menu.append(box);

  function set(value, keep) {
    if (value === 'auto') delete root.dataset.theme; else root.dataset.theme = value;
    if (keep) { try { if (value === 'auto') win.localStorage.removeItem('apt-theme'); else win.localStorage.setItem('apt-theme', value); } catch (e) {} }
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.theme === value)));
    /* the browser's bar takes the page colour, unless the hero has tinted it */
    const meta = keep && doc.querySelector('meta[name=theme-color]');
    if (meta && !root.style.backgroundColor) meta.content = win.getComputedStyle(root).getPropertyValue('--bg').trim() || meta.content;
  }
  set(read(), false);
  /* another tab changed it */
  win.addEventListener('storage', (e) => { if (e.key === 'apt-theme' || e.key === null) set(read(), false); });
}
