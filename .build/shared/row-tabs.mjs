/* Arrow keys along a row of buttons. Used by the public opinion catalogue on both designs, and by every
   tab row of the old one. */

/* left/right walking for a tab row: with one of its tabs focused, an arrow
   moves the selection and focus a tab at a time, wrapping around the ends
   (rightmost -> leftmost and back). RdTabs rows get it built in; a
   hand-rolled row attaches the factory to its role=group div. Options must
   sit in the buttons' DOM order. */
/* Safari and Firefox on macOS never focus a <button> on click (only Chrome
   does), which would leave the walk dead for a pointer user - a click lands
   the button's focus explicitly, without scrolling to do it: a pinned bar's
   button has its layout box somewhere up the page and a plain focus() would
   teleport the viewport there (the pin owns the scroll position). */
export function rdTabFocus(e) {
  const b = e.target && e.target.closest ? e.target.closest("button") : null;
  if (b) b.focus({ preventScroll: true });
}
export function rdTabsKey(options, onChange) {
  return (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const btn = e.target && e.target.closest ? e.target.closest("button") : null;
    if (!btn) return;
    e.preventDefault();
    const btns = [...e.currentTarget.querySelectorAll("button")];
    const j = (btns.indexOf(btn) + (e.key === "ArrowRight" ? 1 : -1) + btns.length) % btns.length;
    if (!btns[j] || !options[j]) return;
    onChange(options[j].id);
    btns[j].focus({ preventScroll: true });
  };
}
