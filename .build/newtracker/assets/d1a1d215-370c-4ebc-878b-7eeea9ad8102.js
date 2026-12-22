/* auspol tracker – tabbed views: Tabs nav (with docked 2PP score), Past cycles overlay, All polls archive */

/* History writes get the same try/catch wrapper as the header bundle's
   urlWrite - its own copy, not a shared top-level const: the assets land as
   separate <script> blocks and two same-named top-level consts across
   classic scripts are a duplicate global lexical declaration that kills the
   second script outright. Under file:// a path write throws SecurityError
   and, unwrapped, took the whole view down through ViewBoundary. The URL is
   a nicety layered over the view state; a refused write must never veto it. */
const writeUrl = (verb, to) => { try { history[verb](null, "", to); } catch {} };

// ---- CSV export plumbing, shared by the archive and the past-cycles download ----
const csvCell = (v) => {
  if (v == null) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
// rows = array of arrays, first row the header. Leading BOM so Excel opens
// UTF-8 without mangling the en dashes in fieldwork labels.
const csvText = (rows) => "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
const downloadCsv = (filename, rows) => {
  const blob = new Blob([csvText(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const DownloadIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12M12 15l-4-4M12 15l4-4M4 19h16"></path>
  </svg>
);

// ====================================================================
// TabScore – compact 2PP readout docked at the right of the tab bar.
// Appears once the bar pins to the viewport top, on EVERY tab – the
// national score travels with you. Click = jump to the Snapshot hero.
// The contest shown FOLLOWS the hero's 2PP switch (App owns that state and
// hands it down): the same definitions and the same nowcast accessor as the
// hero readout, so the two figures can never disagree.
// ====================================================================
/* ====================================================================
   TmFlowCell - one editable share in the More menu's flows explainer row.
   The row's six numbers are the two flow tables every implied two-party
   figure is read through (menu-lines.js flowsExplainedFig). A reader can
   type their own share over any of them: pv-agg.js setFlows re-reads every
   implied figure through the new table, and App remounts the views on it.
   Commits on Enter, on leaving the field, or once typing pauses; arrow
   keys step it one point (Shift: five) and commit at once; Escape puts the
   draft back. A number typed back to the site's own rounded share restores
   the site's exact cell (88 is 88.19, not 88.00). The keys stay inside the
   field: the menu's own Tab, Space, arrows and digits would otherwise act
   on the row.
   ==================================================================== */
const TM_FLOW_WHO = { grn: "Greens", onp: "One Nation", lnp: "Coalition", oth: "Other" };
function TmFlowCell({ table, k, tone }) {
  const AP = window.AP;
  const cur = AP.D.flowTables[table][k], site = AP.flowsSite()[table][k];
  const shown = String(Math.round(cur * 100));
  const [draft, setDraft] = React.useState(null);
  const timer = React.useRef(0);
  React.useEffect(() => () => clearTimeout(timer.current), []);
  const commit = (txt) => {
    clearTimeout(timer.current);
    setDraft(null);
    const v = parseInt(txt, 10);
    if (!Number.isFinite(v)) return;
    const x = Math.max(0, Math.min(100, v));
    if (x === Math.round(cur * 100)) return;
    const U = AP.flowsUser || {};
    const share = x === Math.round(site * 100) ? site : x / 100;
    AP.setFlows({ lnp: { ...(U.lnp || {}) }, onp: { ...(U.onp || {}) }, [table]: { ...(U[table] || {}), [k]: share } });
  };
  const val = draft != null ? draft : shown;
  const rival = table === "lnp" ? "the Coalition" : "One Nation";
  return (
    <input className={"tm-in tm-" + tone + (cur !== site ? " tm-ed" : "")} type="text" inputMode="numeric" pattern="[0-9]*"
           autoComplete="off" spellCheck={false} maxLength={3}
           style={{ width: Math.max(1, val.length) + 0.25 + "ch" }}
           value={val}
           title={"Change the share of " + TM_FLOW_WHO[k] + " voters’ preferences reaching Labor against " + rival}
           aria-label={TM_FLOW_WHO[k] + " voters’ preferences to Labor against " + rival + ", per cent"
             + (cur !== site ? " (yours; the site uses " + Math.round(site * 100) + ")" : "")}
           onFocus={(e) => e.target.select()}
           onChange={(e) => {
             const d = e.target.value.replace(/[^0-9]/g, "").slice(0, 3);
             setDraft(d);
             clearTimeout(timer.current);
             if (d) timer.current = setTimeout(() => commit(d), 700);
           }}
           onBlur={() => { if (draft != null) commit(draft); }}
           onKeyDown={(e) => {
             if (e.key === "Enter") { e.preventDefault(); commit(val); }
             else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
               e.preventDefault();
               const base = parseInt(val, 10);
               commit(String((Number.isFinite(base) ? base : Math.round(cur * 100)) + (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 5 : 1)));
             } else if (e.key === "Escape") {
               if (draft == null) return;           // nothing typed: the menu's Escape closes it
               e.preventDefault(); clearTimeout(timer.current); setDraft(null);
             }
             e.stopPropagation();
           }} />
  );
}

function TabScore({ onGoHero, matchup, tppBasis = "imp" }) {
  const MM = window.AP.tppMatchups;
  // the 2PP basis (respondent-allocated vs implied) comes down as a prop
  // alongside the matchup so the docked figure can never disagree with
  // the hero readout
  const tppNow = (id) => window.AP.tppLatest(id, tppBasis);
  // anything unrecognised (or a matchup with no current figure) falls back
  // to the headline contest – the hero itself never offers one without data
  const id = MM && MM[matchup] && tppNow(matchup) ? matchup : "alp_lnp";
  const M = MM[id], v = tppNow(id);
  return (
    <button className="tab-score" onClick={onGoHero}
            title={"Latest " + M.label + " two-party preferred – go to Now"}>
      <span className="ts-eyebrow">2PP</span>
      <span className="ts-party">
        <span className="ts-abbr">{M.a.abbr}</span>
        <span className="ts-num" style={{ color: inkOf(M.a.color) }}>{v.a.toFixed(1)}</span>
      </span>
      <span className="ts-sep" aria-hidden="true"></span>
      <span className="ts-party">
        <span className="ts-num" style={{ color: inkOf(M.b.color) }}>{v.b.toFixed(1)}</span>
        <span className="ts-abbr">{M.b.abbr}</span>
      </span>
    </button>
  );
}

// ====================================================================
// NextPollTicker – how long until this week's expected polls land
// ====================================================================
/* Runs the panel's own projection (window.AP.nextPolls, lifted out of
   NextPollsPanel for this) rather than a second guess at the same thing, so
   the bar and the panel can never disagree about when a poll is due.

   It counts to the EARLIEST the wave could land, not to the middle of the
   window, and says "(maybe)" when a genuinely ALTERNATIVE future day is
   still in play: a window wide enough to hold two of the house's slots, a
   shown slot rolled more than one slot-week past the projected one, or a
   loose cadence. A weekday house rolled to its next slot inside its old
   window is NOT hedged - the doubt there points backwards, to days the
   poll did not come. (The hedge rule lives in the items map; keep them in
   step.)

   A projection is a moment, not a date, and an unrecorded release is not
   rolled forward past it: a slot whose tolerance has run out unpublished
   leaves the countdown and leads the bar, red, counting the days it is
   late - the same claim the panel's red row makes. It used to roll silently
   onto the next slot-week instead, which read exactly like a fresh,
   unmissed forecast. The count clears itself the moment the real release
   is recorded - the projection re-anchors, and this bar and the panel fall
   back to guessing about the future.

   The roll itself is one slot per house, nearest first, and how much of it
   shows is a SPACE decision, not a set number: a fit pass below seats as
   many items as clear the tab set and the docked score on the live bar,
   and parks the rest (still rendered, still measurable) until room
   returns. The old machinery - a 7-day window, then a hard count of three
   - pretended to know the budget without ever measuring it. */
/* TN_DAY and tnUntil live in np-project.js with the roll they serve. */

/* The pin's condense is a COMPOSITED transform on .tabs-set, so a live
   getBoundingClientRect during the glide returns a mid-animation edge and a
   budget read off it is wrong for ~400ms (the too-many/few count flashes,
   then the settle pass rescues it). The END-STATE set edge is recoverable
   without disturbing the glide: the scale's origin is the left edge, so
   rect.left + offsetWidth * endScale lands exactly on the edge the glide is
   heading to; offsetWidth ignores transforms, and rect.left is the
   origin-fixed left edge. The end scale itself comes from
   a parked offscreen pinned bar, so the scale values in template.html stay
   the single source of truth. */
let pinScaleProbe = null;
function pinnedSetScale() {
  if (!pinScaleProbe) {
    const nav = document.createElement("div");
    nav.className = "tabs pinned";
    nav.setAttribute("aria-hidden", "true");
    nav.style.cssText = "position:absolute;left:-9999px;top:-9999px;"
      + "visibility:hidden;pointer-events:none";
    nav.innerHTML = '<div class="tabs-inner"><div class="tabs-set"></div></div>';
    document.body.appendChild(nav);
    pinScaleProbe = nav.firstChild.firstChild;
  }
  const t = getComputedStyle(pinScaleProbe).transform;
  if (!t || t === "none") return 1;
  const m = new DOMMatrixReadOnly(t);
  return m.a || 1;
}

function NextPollTicker({ showScore }) {
  /* A minute is finer than the answer ever is - the tightest projection here
     is to the day - but it keeps "59 mins" from sitting there after it has
     become "in 2 mins". */
  const [, tick] = React.useState(0);
  React.useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 60000);
    return () => clearInterval(id);
  }, []);
  const [fit, setFit] = React.useState(0);
  const rootRef = React.useRef(null);
  const proj = window.AP.nextPolls ? window.AP.nextPolls() : null;
  /* the roll itself - overdue first, then each house's nearest slot, then
     open windows - is np-project.js's npTickerItems, so the satellites' bar
     runs the same code */
  const items = window.AP.nextPollItems ? window.AP.nextPollItems(proj) : [];
  const itemsKey = items.map((it) => it.firm + it.when).join("");

  /* ---- fit pass: as many items as the bar has room for -----------------
     The ticker is absolutely seated in both bar states, so anything parked
     inside it can never move the bar's own layout (the pinned-mechanics
     invariant). Every candidate renders; items past the measured budget
     get .tn-park (out of flow + hidden, but still laid out and measurable,
     so a later pass with more room can show them again). The budget is
     read off geometry and follows the SEAT, not the pin: right-seated
     (unpinned, or pinned while the hero's 2PP block is still on screen) it
     is the gap between the tab set and the bar's right edge the ticker
     docks to; centred (show-score) it is twice the shorter run from the
     bar's centre to the tab set and to the docked 2PP score.
     The tab set the edge is read off is NOT always the live-rendered one.
     Right-seated it is always the UNCONDENSED set: the pin's condense
     frees its ~60px for only the few hundred px of scroll between the pin
     and the score docking (pinned-with-hero is a real, dwellable state -
     the pin and hero observers are two IntersectionObservers and can flip
     hundreds of scroll px apart) - so budgeting against it grows the count
     for that band and shrinks it straight back, the momentary
     too-many-polls flash. Centred, the set IS condensed, and the read must
     be the glide's END state (see pinnedSetScale): a mid-transition rect
     leaves a budget - and with it an item count - that only the settle
     pass corrects, the same flash on the other side of the seat swap.
     The pass runs pre-paint (an over-filled bar never reaches the screen),
     on row resize and on seat flips, once webfonts settle, and once more
     ~400ms after a flip to mop up any geometry the prediction could not
     see (fonts settling mid-glide, a viewport resize racing the flip). The
     state is a prefix count: the most urgent items (overdue first) are
     always the ones kept. */
  React.useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el || !items.length) return;
    const SAFE = 56;
    const compute = () => {
      if (!el.isConnected) return;
      const inner = el.parentElement;
      if (!inner) return;
      const innerR = inner.getBoundingClientRect();
      if (innerR.width < 1) return;
      const setEl = inner.querySelector(".tabs-set");
      let budget;
      /* the set edge in the geometry the budget is keyed to: the
         UNCONDENSED set for the right seat (the pin condense is brief
         chrome and must not grow this seat's count), the condensed END
         state for the centred seat (a mid-glide rect is wrong for ~400ms
         - see pinnedSetScale). The scale's origin is the fixed left edge,
         so rect.left + offsetWidth * endScale lands exactly on the edge
         the glide is heading to. */
      let setRight = innerR.left;
      if (setEl) {
        setRight = setEl.getBoundingClientRect().left
          + setEl.offsetWidth * (showScore ? pinnedSetScale() : 1);
      }
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      const kids = el.children;
      let shift = 0;
      if (showScore) {
        const scoreEl = inner.querySelector(".tab-score");
        const scoreR = scoreEl ? scoreEl.getBoundingClientRect() : null;
        const centre = (innerR.left + innerR.right) / 2;
        const scoreLeft = scoreR && scoreR.width ? scoreR.left : innerR.right;
        if (window.AP && window.AP.rd) {
          /* The redesign centres the strip in the GAP between the tab set
             and the docked score, not on the bar: centred on the bar, the
             short run to the tab set capped it at one house below 1200px,
             and the reader should always have at least the next two. The
             offset rides the same single transform (--tn-shift). */
          const SAFE_RD = 24;
          shift = (setRight + scoreLeft) / 2 - centre;
          budget = Math.max(0, scoreLeft - setRight - 2 * SAFE_RD);
        } else {
          const leftRoom = centre - setRight;
          const rightRoom = scoreLeft - centre;
          budget = 2 * Math.max(0, Math.min(leftRoom, rightRoom) - SAFE);
        }
      } else {
        budget = innerR.right - setRight - SAFE;
      }
      let used = kids[0].offsetWidth, k = 0;
      for (let i = 1; i < kids.length; i++) {
        if (used + gap + kids[i].offsetWidth > budget) break;
        used += gap + kids[i].offsetWidth;
        k++;
      }
      el.style.setProperty("--tn-shift", shift.toFixed(1) + "px");
      setFit(k);
    };
    /* The first pass goes in a frame, not the commit: geometry reads
       mid-commit force a full synchronous layout of the whole document,
       inside the app's first-commit long task - it measured ~50ms of the
       refresh-time static-summary window, all to park items the tn-none
       start state already hides. The bar simply stands empty for the one
       frame instead; an over-filled one still never reaches the screen. */
    const raf = requestAnimationFrame(compute);
    const settle = setTimeout(compute, 420);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(compute) : null;
    if (ro && el.parentElement) ro.observe(el.parentElement);
    /* the tab set itself: a ☰ menu page opened by its number key or the
       menu joins the set as a tab of its own ("Preference flows explained"
       is ~190px), which moves the set's edge without resizing the row -
       the strip kept its old count and drew over the new tab (user report
       2026-10-23). The pin's condense is a transform, so it never fires
       this; only real width changes do. */
    const setEl = el.parentElement && el.parentElement.querySelector(".tabs-set");
    if (ro && setEl) ro.observe(setEl);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(compute);
    return () => { cancelAnimationFrame(raf); clearTimeout(settle); if (ro) ro.disconnect(); };
  }, [itemsKey, showScore]);

  if (!items.length) return null;

  const title = "Projected from each house's recent publication intervals"
    + " – the earliest each wave could land, not the likeliest."
    + " A dated slot that passes unrecorded counts up as overdue for two days,"
    + " then the expectation moves on to the house's next plausible date";
  return (
    /* with room for no house at all, the label alone would announce an
       empty list: the strip hides (still laid out, so the next fit pass can
       measure its way back when the bar has room again) */
    <div ref={rootRef} className={"tab-next" + (fit === 0 ? " tn-none" : "")} title={title}>
      {/* the label itself is the way DOWN to the full panel on the snapshot -
          same trick as the house names being the way OUT to the publisher */}
      <button type="button" className="tn-lab tn-jump"
              title="Jump to the Next expected polls panel"
              onClick={() => window.AP.gotoNextPolls && window.AP.gotoNextPolls()}>
        {window.AP.rd ? "Next polls" : "Next"}
      </button>
      {items.map((it, i) => (
        <span className={"tn-item" + (i >= fit ? " tn-park" : "")} key={i}>
          {/* the name carries the house's publication link, the same one the
              panel attaches to the pollster name */}
          <span className="tn-firm">
            {it.site
              ? <a className="tn-link" href={it.site} target="_blank" rel="noopener noreferrer"
                   title={`Where ${it.firm} publishes`}>
                  {it.firm}<span className="plink-mark" aria-hidden="true">↗</span>
                </a>
              : it.firm}
          </span>
          <span className={"tn-when" + (it.overdue ? " tn-overdue" : "")}>
            {it.when}
            {it.maybe && <span className="tn-maybe"> (maybe)</span>}
          </span>
        </span>
      ))}
    </div>
  );
}

// ====================================================================
// Tabs – editorial underlined nav beneath the header
// ====================================================================
/* A box inside the tab set, through the set's pin glide: where it sat when
   the glide began (a), where it will rest (b), and how far along it is (t).
   The set scales about its left edge (transform-origin left bottom), so a
   box's x is linear in the scale: at scale k it sits at x0 + (x - x0)·k/s.
   The ends are the running transition's first and last keyframes; null
   when nothing is gliding (the box is at rest). Only x - the bottom is the
   origin's line. */
const menuGlide = (r, set) => {
  if (!set || !set.getAnimations) return null;
  try {
    const run = set.getAnimations().find((a) => a.transitionProperty === "transform");
    const ks = run && run.effect ? run.effect.getKeyframes() : null;
    if (!ks || ks.length < 2) return null;
    const sc = (v) => new DOMMatrix(v || "none").a || 1;
    const s = sc(getComputedStyle(set).transform), sa = sc(ks[0].transform), sb = sc(ks[ks.length - 1].transform);
    if (Math.abs(sb - sa) < 1e-4) return null;
    const x0 = set.getBoundingClientRect().left;
    const at = (k) => ({ left: x0 + (r.left - x0) * k / s, right: x0 + (r.right - x0) * k / s });
    return { a: at(sa), b: at(sb), t: Math.min(1, Math.max(0, (s - sa) / (sb - sa))) };
  } catch (e) { return null; }
};

function Tabs({ tabs, active, onChange, tppMatchup, tppBasis }) {
  // Sticky on every view. Once the bar is pinned AND the hero's 2PP figures
  // have scrolled out of view, a compact score docks into the right side of
  // the bar – it is a stand-in for the hero, so it never shares the screen
  // with it. On the other tabs the hero is not mounted at all, so the score
  // travels with the bar as soon as it pins.
  const [pinned, setPinned] = React.useState(false);
  const [heroGone, setHeroGone] = React.useState(false);
  const sentRef = React.useRef(null);
  const btnRefs = React.useRef({});
  /* The bar carries the tabs; TABS' menu pages ride the ☰ beside them. A
     menu page has no tab of its own, so while one is up no tab is selected
     and the menu button wears the active underline instead. */
  const barTabs = tabs.filter((t) => !t.menu);
  const menuTabs = tabs.filter((t) => t.menu);
  const barActive = barTabs.some((t) => t.id === active);
  const menuActive = menuTabs.find((t) => t.id === active) || null;
  const pinHideTab = barTabs.find((t) => t.pinHide);
  const [menuOpen, setMenuOpen] = React.useState(false);
  /* the sheet's seat is written straight onto it (seatMenu), not held in
     state: it has to follow the tab on every frame of the pin's condense,
     and a re-render of the bar per frame was the stutter. Only the column
     count (a rung, not a position) re-renders */
  const [menuTwo, setMenuTwo] = React.useState(false);
  const navRef = React.useRef(null);
  const menuBtn = React.useRef(null);
  const menuRef = React.useRef(null);
  const menuWrap = React.useRef(null);
  menuWrap.current = { contains: (n) => !!((menuRef.current && menuRef.current.contains(n)) || (menuBtn.current && menuBtn.current.contains(n))) };
  window.useDismissOutside(menuWrap, menuOpen, () => setMenuOpen(false));
  /* the visible items, in order - Info is in the DOM at every width but
     shown only where the bar has hidden its tab (CSS: .tab-menu-info) */
  const menuItems = () => menuRef.current
    ? [...menuRef.current.querySelectorAll('[role="menuitem"]')].filter((el) => el.offsetParent !== null) : [];
  const placeMenu = () => {
    const b = menuBtn.current, n = navRef.current;
    if (!b || !n) return;
    const br = b.getBoundingClientRect(), nr = n.getBoundingClientRect();
    const vw = window.innerWidth;
    const m = menuRef.current;
    if (!window.AP.rd) {
      /* its right edge under the button's, kept 8px inside the screen: on a
         phone the button sits left of the menu's own width */
      const w = Math.min(280, vw - 24);
      const x = Math.min(Math.max(br.right - w, 8), vw - 8 - w);
      if (m) Object.assign(m.style, { top: Math.round(br.bottom - nr.top) + "px", left: Math.round(x - nr.left) + "px", right: "auto" });
      return;
    }
    /* The redesign's folder (2026-10-18): the open button becomes a paper
       tab - its own .tab-menu-paper, which rides the bar's pinned condense
       with the label - and the sheet hangs from the bar's rule, its top edge
       left open under the tab so the two read as one piece of paper. The
       sheet starts at the tab's left edge, kept 8px inside the screen, and
       takes the screen less 8px a side where its own width doesn't fit. A
       sheet that would end within a corner's reach of the tab's edge (16px)
       ends with the tab instead, square there: a rounded corner just past
       the tab's side read as a jog in the paper. gapA/gapB are where the tab
       meets the sheet's top edge (inside the tab's side borders). On a bar
       stuck to the top of the screen the rows scroll inside what the screen
       has room for (maxH); an unpinned bar's sheet scrolls with the page */
    const pp = b.querySelector(".tab-menu-paper");
    const pr = pp ? pp.getBoundingClientRect() : br;
    /* two columns from 1060px (2026-10-25): seven pages in one column ran
       past the foot of a laptop screen; the wider sheet keeps to the page's
       own frame (the bar's inner box) */
    const two = vw >= 1060;
    const fr = two && n.querySelector(".tabs-inner") ? n.querySelector(".tabs-inner").getBoundingClientRect() : null;
    const lo = fr ? fr.left : 8, hi = fr ? fr.right : vw - 8;
    const w0 = Math.min(two ? 968 : 492, vw - 16, Math.round(hi - lo));
    /* the sheet for a tab at q - unrounded where it ends with the tab, so
       the two sides meet to the sub-pixel */
    const seatAt = (q) => {
      let L = Math.round(Math.min(Math.max(q.left, lo), hi - w0)), R = L + w0;
      const tied = q.left - L < 16, ends = R - q.right < 16;
      if (tied) L = q.left;
      if (ends) R = q.right;
      return { L, R, tied, ends };
    };
    /* Through the pin's glide the sheet's edges run from its seat for the
       tab where the glide began to its seat for the tab at rest, in step
       with the glide: an edge tied to the tab tracks it exactly (x is linear
       in the scale), one the screen's margin holds goes straight to its new
       place, and none overshoots. Seated off the moving tab instead, the
       16px reach flipped mid-glide: an unpinning phone sheet held the
       screen's edge until the growing tab came within reach, snapped in past
       where the tab would stop and rode back out with it (user report
       2026-10-27: "goes inwards a little too far and then ... back out").
       The opening under the tab follows the tab itself (pr) */
    const g = menuGlide(pr, n.querySelector(".tabs-set"));
    const A = seatAt(g ? g.a : pr), B = g ? seatAt(g.b) : A, t = g ? g.t : 1;
    const L = A.L + (B.L - A.L) * t, R = A.R + (B.R - A.R) * t, w = R - L;
    const tied = B.tied, ends = B.ends;
    const stuck = n.classList.contains("pinned") && getComputedStyle(n).position === "sticky";
    setMenuTwo(two);
    if (!m) return;
    /* the tab's sides to the sub-pixel: mid-condense the tab is scaled, and
       a rounded opening left a sliver of the sheet's edge showing under it */
    const gapA = Math.max(0, pr.left - L + 1), gapB = Math.max(gapA, Math.min(w, pr.right - L - 1));
    /* the corners square where the tab will sit, so it glides into a square one */
    Object.assign(m.style, { top: Math.round(br.bottom - nr.top) + "px", left: L - nr.left + "px", right: "auto", width: w + "px",
                             borderTopLeftRadius: tied ? "0px" : "", borderTopRightRadius: ends ? "0px" : "" });
    m.style.setProperty("--gap-a", gapA + "px");
    m.style.setProperty("--gap-b", gapB + "px");
    const list = m.querySelector(".tab-menu-list");
    /* the 12px clearance under the sheet is measured to the pop's own bottom
       border, so the pop's two border pixels come off the list's share */
    if (list) list.style.maxHeight = stuck ? Math.max(160, Math.floor(window.innerHeight - br.bottom - 12 - (m.offsetHeight - list.offsetHeight || 2))) + "px" : "";
  };
  const openMenu = (focusAt) => {
    placeMenu();
    setMenuOpen(true);
    if (focusAt != null) requestAnimationFrame(() => {
      const els = menuItems();
      const el = focusAt < 0 ? els[els.length - 1] : els[focusAt];
      if (el) el.focus();
    });
  };
  const closeMenu = (refocus) => {
    setMenuOpen(false);
    if (refocus && menuBtn.current) menuBtn.current.focus();
  };
  /* The menu hangs off the button, so it follows the tab on every frame the
     tab moves. Pinning or unpinning the bar condenses it in a .38s glide
     that runs on after the scroll that set it off has stopped (and on a
     phone the tabs close up at the left in the same commit), so re-seating
     on scroll alone froze the sheet wherever the last scroll caught it -
     12-18px off the tab pinned, 24-40px unpinned (user report 2026-10-27,
     probe menu-join.mjs). A scroll, a resize or any transition in the bar
     wakes a frame loop that seats the sheet before each paint and sleeps
     once the tab has held still for a few frames; the layout effect below
     seats it in the very commit that flips the pin, before it paints */
  const follow = React.useRef(null);
  React.useLayoutEffect(() => {
    if (!menuOpen) return undefined;
    placeMenu();
    const f = follow.current = { raf: 0, still: 0, last: "" };
    const tick = () => {
      f.raf = 0;
      placeMenu();
      const b = menuBtn.current, pp = b && (b.querySelector(".tab-menu-paper") || b);
      const r = pp ? pp.getBoundingClientRect() : null;
      const key = r ? [r.left, r.right, r.bottom].join() : "";
      f.still = key === f.last ? f.still + 1 : 0;
      f.last = key;
      if (f.still < 4) f.raf = requestAnimationFrame(tick);
    };
    const wake = f.wake = () => { f.still = 0; if (!f.raf) f.raf = requestAnimationFrame(tick); };
    const n = navRef.current;
    window.addEventListener("resize", wake);
    window.addEventListener("scroll", wake, { passive: true });
    if (n) { n.addEventListener("transitionrun", wake); n.addEventListener("transitionend", wake); }
    wake();
    return () => {
      if (f.raf) cancelAnimationFrame(f.raf);
      follow.current = null;
      window.removeEventListener("resize", wake); window.removeEventListener("scroll", wake);
      if (n) { n.removeEventListener("transitionrun", wake); n.removeEventListener("transitionend", wake); }
    };
  }, [menuOpen, menuTwo]);
  React.useLayoutEffect(() => {
    if (!follow.current) return;
    placeMenu();
    follow.current.wake();
  }, [pinned, heroGone]);
  /* the ledger's numbers are keys: while the menu is open a digit goes
     straight to that numbered row, by the count on screen (Info's #7 joins
     on a phone bar once the score docks). Document-level, so it fires from
     the button, a row, or nowhere, the way the pointer leaves it; a
     modified chord (Cmd-1's tab switch) and a key typed into a field pass
     through. Capture phase, ahead of the hover/viewport digit claims (the
     All-polls split picker and the chips rows, which honour
     e.defaultPrevented) - an open menu owns the digit keys alone */
  React.useEffect(() => {
    if (!menuOpen) return;
    const onDigit = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!(e.key >= "1" && e.key <= "9")) return;
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const el = menuItems()[Number(e.key) - 1];
      if (el) { e.preventDefault(); el.click(); }
    };
    window.addEventListener("keydown", onDigit, true);
    return () => window.removeEventListener("keydown", onDigit, true);
  }, [menuOpen]);
  const onMenuBtnKey = (e) => {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " " || e.key === "Spacebar") { e.preventDefault(); openMenu(0); }
    else if (e.key === "ArrowUp") { e.preventDefault(); openMenu(-1); }
    else if (e.key === "Escape" && menuOpen) { e.preventDefault(); closeMenu(true); }
  };
  const onMenuKey = (e) => {
    const els = menuItems();
    const i = els.indexOf(document.activeElement);
    let to = null;
    if (e.key === "ArrowDown") to = els[(i + 1) % els.length];
    else if (e.key === "ArrowUp") to = els[(i - 1 + els.length) % els.length];
    else if (e.key === "Home") to = els[0];
    else if (e.key === "End") to = els[els.length - 1];
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeMenu(true); return; }
    else if (e.key === "Tab") { setMenuOpen(false); return; }
    else if (e.key === " " || e.key === "Spacebar") { e.preventDefault(); if (document.activeElement) document.activeElement.click(); return; }
    if (to) { e.preventDefault(); to.focus(); }
  };
  /* The redesign's menu lists each page under its own headline and the
     figure that headline stands on (menu-lines.js, the same findings the
     pages head themselves with), on the state each page opens in: Pollster
     leans on its two-party tab, on the reader's basis. Worked out only
     while the menu is open; a page whose finding can't be read keeps its
     tip */
  const rdMenu = !!window.AP.rd;
  /* a reader's own flow table (TmFlowCell, pv-agg.js setFlows) moves the
     explainer's figure and the implied basis under the other lines */
  const [flowsTick, setFlowsTick] = useState(0);
  React.useEffect(() => {
    const on = () => setFlowsTick((n) => n + 1);
    window.addEventListener("ap:flows", on);
    return () => window.removeEventListener("ap:flows", on);
  }, []);
  const menuLines = React.useMemo(() => (menuOpen && rdMenu && window.AP.menuLines
    ? window.AP.menuLines({ pub: tppBasis === "resp" }) : null), [menuOpen, rdMenu, tppBasis, flowsTick]);
  /* a menu page swaps in place like a tab; a modified click opens its document.
     An ext entry (the Election map, a page outside this build) is a plain
     link: the browser follows its href */
  const menuHref = (t) => (t.ext ? t.href || "/" + t.id + "/" : window.AP.tabToPath ? window.AP.tabToPath(t.id) : "#" + t.id);
  const menuPick = (id) => (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if ((tabs.find((t) => t.id === id) || {}).ext) { setMenuOpen(false); return; }
    e.preventDefault();
    setMenuOpen(false);
    onChange(id);
    if (!e.detail && menuBtn.current) menuBtn.current.focus();
  };

  /* Arrow-key navigation. Without it the role="tab" markup was a promise the
     widget didn't keep: a screen reader announced "tab, 1 of 3" and then the
     arrow keys – the only way the pattern says to move between tabs – did
     nothing. Selection follows focus, which is the right call here because
     switching views is instant and has no side effects. */
  const onTabKeyDown = (e) => {
    const ids = barTabs.map((t) => t.id);
    const i = ids.indexOf(active);
    /* Space: the tabs became real links (they are also each a page), and a
       link activates on Enter natively but not on Space the way the buttons
       they replaced did – keep the key the pattern promises. */
    if (e.key === " " || e.key === "Spacebar") {
      const hit = barTabs.find((t) => btnRefs.current[t.id] === e.target);
      if (hit) { e.preventDefault(); onChange(hit.id); }
      return;
    }
    let next = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = ids[(i + 1) % ids.length];
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = ids[(i - 1 + ids.length) % ids.length];
    else if (e.key === "Home") next = ids[0];
    else if (e.key === "End") next = ids[ids.length - 1];
    if (next == null) return;
    e.preventDefault();
    onChange(next);
    const el = btnRefs.current[next];
    if (el) el.focus();
  };

  /* The bar's hover claim: pointing at the nav arms its own arrow walk, so
     ←/→ step the VISIBLE tabs while the pointer rests there (the page-level
     walk owns the menu pages too). Focus never moves - the claim flips a
     ref, and real keyboard focus still wins (the activeElement guard). The
     stepper is rebound every render so the once-registered listener never
     goes stale; while the ☰ menu is open it owns the keys alone. */
  const navHover = React.useRef(false);
  const navWalkLive = React.useRef(null);
  navWalkLive.current = (dir) => {
    const ids = barTabs.map((t) => t.id);
    const n = ids.length;
    if (n < 2) return false;
    const i = ids.indexOf(active);
    /* on a menu page no bar tab is active: the ☰ sits at the bar's right
       end, so right wraps to the first tab and left to the last */
    const next = i < 0 ? (dir > 0 ? ids[0] : ids[n - 1]) : ids[(i + dir + n) % n];
    if (next == null || next === active) return false;
    onChange(next);
    return true;
  };
  React.useEffect(() => {
    const nav = navRef.current;
    if (!nav) return undefined;
    const enter = () => { navHover.current = true; };
    const leave = () => { navHover.current = false; };
    navHover.current = nav.matches(":hover");
    nav.addEventListener("pointerenter", enter);
    nav.addEventListener("pointerleave", leave);
    const key = (e) => {
      if (!navHover.current || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (menuOpen) return;
      const a = document.activeElement;
      if (a && a.tagName !== "BODY" && a.tagName !== "HTML") return;
      const sel = window.getSelection && window.getSelection();
      if (sel && !sel.isCollapsed) return;
      if (!navWalkLive.current(e.key === "ArrowRight" ? 1 : -1)) return;
      e.preventDefault();
    };
    document.addEventListener("keydown", key, true);
    return () => {
      nav.removeEventListener("pointerenter", enter);
      nav.removeEventListener("pointerleave", leave);
      document.removeEventListener("keydown", key, true);
    };
  }, [menuOpen]);

  /* The ledger's numbers work before the sheet opens: a digit pressed with
     the pointer resting anywhere on the bar, or the focus anywhere inside
     it, jumps straight to the menu page the ledger numbers it (user ask
     2026-10-23 - the digits used to wait for the menu to open). The list is
     the open sheet's: the menu pages, then Info wherever the bar has hidden
     its tab (the .tab-menu-info gate, which .tab-pinhide's hide mirrors).
     The guards are the arrow walk's - an open menu owns the digits alone,
     a modifier chord or a key typed into a field passes through, and a
     digit with no page at that number keeps its day job. Window capture,
     as the open menu's handler registers it, so the hover claims on the
     rows below (which honour e.defaultPrevented) yield while the pointer
     is on the bar. The stepper is rebound every render so the
     once-registered listener never goes stale. */
  const menuDigitLive = React.useRef(null);
  menuDigitLive.current = (key) => {
    if (!window.AP.rd || menuOpen) return false;
    const infoOut = pinHideTab && btnRefs.current[pinHideTab.id]
      && btnRefs.current[pinHideTab.id].offsetParent === null;
    const t = (infoOut ? [...menuTabs, pinHideTab] : menuTabs)[Number(key) - 1];
    if (!t) return false;
    onChange(t.id);
    return true;
  };
  React.useEffect(() => {
    const key = (e) => {
      if (!(e.key >= "1" && e.key <= "9")) return;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const nav = navRef.current;
      if (!nav) return;
      const a = document.activeElement;
      const inside = !!(a && nav.contains(a));
      if (!inside) {
        if (!navHover.current) return;
        if (a && a.tagName !== "BODY" && a.tagName !== "HTML") return;
        const sel = window.getSelection && window.getSelection();
        if (sel && !sel.isCollapsed) return;
      }
      if (!menuDigitLive.current(e.key)) return;
      e.preventDefault();
      if (inside && menuBtn.current) menuBtn.current.focus();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);

  // The docked score is a shortcut home: switch to Snapshot (where the 2PP
  // hero lives) and ride to the top. If already on Snapshot, just glide up.
  const goHero = () => {
    if (active !== "now") onChange("now");
    else window.scrollTo({ top: 0, behavior: SM });
  };
  // A zero-height sentinel sits at the tab bar's natural flow position. When it
  // scrolls above the viewport top, the sticky bar has caught the top edge –
  // flip pinned so it can condense and lift off the content.
  React.useEffect(() => {
    const el = sentRef.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      ([e]) => setPinned(!e.isIntersecting),
      { threshold: 0, rootMargin: "0px 0px 0px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  /* The swap in the bar – docked 2PP score in, ticker to the middle – is one
     move, gated on the hero, not the pin: it waits until the hero's 2PP block
     (the readout figures AND the gauge bar under them) has scrolled off. The
     ticker's seat change lives in CSS on the same show-score class, so score
     and seat always move together. The hero unmounts with the snapshot view,
     so the target is (re)acquired whenever the active tab changes;
     off-snapshot there is nothing to wait for and the bar swaps as soon as
     it pins. The gauge IS the trigger element (it sits directly under the
     figures and spans the block's width); if it is somehow absent the
     readout itself is the fallback. */
  React.useEffect(() => {
    if (!("IntersectionObserver" in window)) { setHeroGone(true); return; }
    if (active !== "now") { setHeroGone(true); return; }
    const el = document.querySelector(".hero-gauge, .rd-lg")
            || document.querySelector(".hero-readout");
    if (!el) { setHeroGone(true); return; }
    setHeroGone(false);
    const io = new IntersectionObserver(
      ([e]) => setHeroGone(!e.isIntersecting),
      { threshold: 0, rootMargin: "0px 0px 0px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [active]);
  return (
    <React.Fragment>
      <div ref={sentRef} className="tabs-sentinel" aria-hidden="true"></div>
      {/* role="tablist" belongs on the element that actually OWNS the tabs. It
          used to sit on the <nav>, two wrappers up, which both broke the
          ownership the pattern requires and overwrote the nav's landmark. */}
      <nav className={"tabs sticky" + (pinned ? " pinned" : "")
                      + (pinned && heroGone ? " show-score" : "")}
           aria-label="Views" ref={navRef}>
        <div className="tabs-inner">
          <div className="tabs-set">
          <div className="tabs-list" role="tablist" aria-label="Views"
               onKeyDown={onTabKeyDown}>
            {barTabs.map((t, ti) => (
              /* Each tab is also a page of its own (build.mjs emits them), so
                 the tab IS its link: a plain press swaps the view in place,
                 a modified one opens the real document. The path map lives in
                 the header bundle (window.AP.tabToPath); the fallback keeps a
                 bar rendered before that bundle has run merely local. */
              <a key={t.id} role="tab" aria-selected={active === t.id}
                      href={window.AP.tabToPath ? window.AP.tabToPath(t.id) : "#" + t.id}
                      id={"tab-" + t.id} aria-controls={"panel-" + t.id}
                      /* a tab's title is its hover caption; only Info carries
                         one today, so undefined just renders no attribute */
                      title={t.tip}
                      /* roving tabindex: the tab strip is ONE tab stop and the
                         arrow keys move within it, per the ARIA tabs pattern */
                      tabIndex={active === t.id || (!barActive && ti === 0) ? 0 : -1}
                      ref={(el) => { btnRefs.current[t.id] = el; }}
                      className={"tab" + (active === t.id ? " active" : "")
                                 + (t.pinHide ? " tab-pinhide" : "")}
                      /* Pointer-click navigation must not leave focus on the
                         nav tab: Chrome focuses links on click, and the
                         leftover focus then eats arrows as page turns and
                         vetoes every hover claim (their activeElement
                         guard). e.detail is 0 only for keyboard-activated
                         clicks, so Enter/Space activation keeps focus per
                         the ARIA tabs pattern. */
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                        e.preventDefault();
                        onChange(t.id);
                        if (e.detail) e.currentTarget.blur();
                      }}>
                {/* the active tab label goes 600 in the redesign - its bold twin holds the width */}
                <span className="tab-label">{window.RdTabW && typeof t.label === "string" ? <window.RdTabW t={t.label} /> : t.label}</span>
                {t.note != null && <span className="tab-note">{t.note}</span>}
              </a>
            ))}
          </div>
          {menuTabs.length > 0 && (
            /* the ☰: the menu pages, and Info wherever the bar has had to
               drop its tab. It is the bar's last item, so it rides the
               pinned condense with the tabs. On a menu page it carries the
               active underline. Where the bar has room (≥641px, CSS) the
               icon gives way to the word "More" and a chevron that flips
               while the menu is open; on a menu page the word names the
               page instead. */
            <button type="button" ref={menuBtn}
                    className={"tab tab-menu" + (menuActive ? " active" : "") + (menuOpen ? " open" : "")}
                    aria-haspopup="menu" aria-expanded={menuOpen} aria-controls="tab-menu-pop"
                    aria-label={menuActive ? "More pages – on " + menuActive.label : "More pages"}
                    title="More pages"
                    onKeyDown={onMenuBtnKey}
                    onClick={(e) => {
                      /* a pointer close leaves no focus behind (the tabs' rule) */
                      if (menuOpen) { closeMenu(false); if (e.detail) e.currentTarget.blur(); }
                      else openMenu(e.detail ? null : 0);
                    }}>
              {/* the folder's tab (redesign): laid out always, shown while
                  the menu is open, so placeMenu can measure it first */}
              {rdMenu && <span className="tab-menu-paper" aria-hidden="true"></span>}
              <svg className="tab-menu-ic" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                <path d="M3 5.5h14M3 10h14M3 14.5h14" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" fill="none"></path>
              </svg>
              <span className="tab-label tab-menu-lab">{menuActive ? menuActive.label : "More"}</span>
              <svg className="tab-menu-chev" viewBox="0 0 10 6" width="9" height="6" aria-hidden="true">
                <path d="M1.4 1.3l3.6 3.4 3.6-3.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"></path>
              </svg>
            </button>
          )}
          </div>
          {/* the ticker's fit budget is keyed to the SEAT, and the seat is
              show-score's (score docked => centred), not the pin's - a bare
              pin flip changes nothing the ticker measures (see the fit pass
              in NextPollTicker) */}
          <NextPollTicker showScore={pinned && heroGone} />
          {/* phone stand-in: while the bar is pinned but the hero's 2PP
              is still on screen, the score's seat is empty - the masthead's
              own dial holds it until the score docks (CSS: .tab-glyph joins
              and leaves on the same .show-score gate as .tab-score, so the
              swap is one move). Tapping it opens the dial's story through
              the header's second door, window.AP.openStory, with this
              button's own rect as the FLIP origin - the lockup's dial has
              scrolled off by the time this stand-in shows. */}
          <button type="button" className="tab-glyph"
                  title="Wind the dial back through the term"
                  aria-label="Wind the dial back through the term"
                  aria-describedby="wm-action"
                  onClick={(e) => { if (window.AP.openStory) window.AP.openStory(e, e.currentTarget); }}>
            <GlyphDial width="34" height="23.8" />
          </button>
          <TabScore onGoHero={goHero} matchup={tppMatchup} tppBasis={tppBasis} />
        </div>
        {menuOpen && (
          /* outside .tabs-inner, which clips to the bar's height */
          rdMenu ? (
          /* the redesign's folder: a numbered ledger, each page under its
             headline with the figure the headline stands on (or its kind,
             for the explainer), Info last where the phone bar has dropped
             its tab. The rows scroll inside the sheet on a short screen,
             so the sheet's own edges - the open top under the tab - stay put */
          <div className={"tab-menu-pop" + (menuTwo ? " tab-menu-two" : "")} id="tab-menu-pop" role="menu" aria-label="More pages" ref={menuRef}
               onKeyDown={onMenuKey}>
            <div className="tab-menu-list">
              {((rowEls) => {
                /* on a wide screen the pages sit in two columns, read down the
                   first and then the second (the numbers and the arrow keys
                   both run that way), each column a sheet of its own so the
                   menu takes the shape of its pages; Info, hidden at these
                   widths, rides the second column's foot */
                if (!menuTwo) return rowEls;
                const k = Math.ceil(menuTabs.length / 2);
                return <>
                  <div className="tab-menu-col">{rowEls.slice(0, k)}</div>
                  <div className="tab-menu-col">{rowEls.slice(k)}</div>
                </>;
              })([...menuTabs, ...(pinHideTab ? [pinHideTab] : [])].map((t, i) => {
                const ln = menuLines && menuLines[t.id];
                const fig = ln && ln.fig;
                /* the flows explainer's twin-row figure (menu-lines.js): a
                   wider column than the single-figure rows, taken out of the
                   text cell, so each trio's caption holds one line */
                const rows = fig && fig.rows;
                /* the explainer's numbers are fields (TmFlowCell) once the
                   editor has loaded: the row becomes a link over the
                   numeral and line, stretched across the row, with the
                   figure beside it rather than inside it (a field inside a
                   link would follow it on every click) */
                const editable = rows && !(ln && ln.chip) && rows.every((r) => r.table) && window.AP.flowsEditable && window.AP.flowsEditable();
                if (editable) return (
                  <div key={t.id} role="none" data-id={t.id}
                       className={"tab-menu-item tab-menu-wide tab-menu-split" + (active === t.id ? " on" : "")}>
                    <a role="menuitem" tabIndex={-1} className="tab-menu-link" href={menuHref(t)}
                       aria-current={active === t.id ? "page" : undefined}
                       onClick={menuPick(t.id)}>
                      <span className="tab-menu-n" aria-hidden="true">{i + 1}</span>
                      <span className="tab-menu-txt">
                        <span className="tab-menu-t">{t.label}</span>
                        <span className="tab-menu-d">{ln.head}</span>
                      </span>
                    </a>
                    <span className="tab-menu-f" role="group" aria-label="Preference flows to Labor, per cent: change any number">
                      {fig.rows.map((r) => (
                        <span className="tab-menu-fr" key={r.table}>
                          <span className="tab-menu-fv">
                            {r.cells.map((c) => <TmFlowCell key={c.k} table={r.table} k={c.k} tone={c.tone} />)}
                          </span>
                          <span className="tab-menu-fc">{r.cap}</span>
                        </span>
                      ))}
                      {window.AP.flowsUser && (
                        <span className="tab-menu-fc tm-yours">Your flows · <button type="button" className="tm-reset"
                          onClick={() => window.AP.setFlows(null)}>Reset</button></span>
                      )}
                    </span>
                  </div>
                );
                return (
                  <a key={t.id} role="menuitem" tabIndex={-1}
                     className={"tab-menu-item" + (rows ? " tab-menu-wide" : "") + (t === pinHideTab ? " tab-menu-info" : "") + (active === t.id ? " on" : "")}
                     href={menuHref(t)}
                     aria-current={active === t.id ? "page" : undefined}
                     onClick={menuPick(t.id)}>
                    <span className="tab-menu-n" aria-hidden="true">{i + 1}</span>
                    <span className="tab-menu-txt">
                      <span className="tab-menu-t">{t.label}</span>
                      {(ln ? ln.head : t.tip) && <span className="tab-menu-d">{ln ? ln.head : t.tip}</span>}
                    </span>
                    <span className="tab-menu-f">
                      {ln && ln.chip ? <span className="tab-menu-chip">{ln.chip}</span>
                        : rows ? fig.rows.map((r, ri) => (
                          <span className="tab-menu-fr" key={ri}>
                            <span className="tab-menu-fv">
                              {r.cells.map((c, ci) => <span key={ci} className={"tm-" + c.tone}>{c.v}</span>)}
                            </span>
                            <span className="tab-menu-fc">{r.cap}</span>
                          </span>
                        ))
                        : fig ? <>
                          <span className={"tab-menu-v" + (fig.tone ? " tm-" + fig.tone : "")}>{fig.v}</span>
                          {/* "RedBridge/Accent" may break after its slash */}
                          <span className="tab-menu-c">{fig.cap.replace("/", "/\u200b")}</span>
                        </> : null}
                    </span>
                  </a>
                );
              }))}
            </div>
          </div>
          ) : (
          <div className="tab-menu-pop" id="tab-menu-pop" role="menu" aria-label="More pages" ref={menuRef}
               onKeyDown={onMenuKey}>
            {pinHideTab && (
              <a role="menuitem" tabIndex={-1} className={"tab-menu-item tab-menu-info" + (active === pinHideTab.id ? " on" : "")}
                 href={window.AP.tabToPath ? window.AP.tabToPath(pinHideTab.id) : "#" + pinHideTab.id}
                 aria-current={active === pinHideTab.id ? "page" : undefined}
                 onClick={menuPick(pinHideTab.id)}>{pinHideTab.label}</a>
            )}
            {menuTabs.map((t) => (
              <a key={t.id} role="menuitem" tabIndex={-1} className={"tab-menu-item" + (active === t.id ? " on" : "")}
                 href={menuHref(t)}
                 aria-current={active === t.id ? "page" : undefined}
                 onClick={menuPick(t.id)}>
                <span className="tab-menu-t">{t.label}</span>
                {t.tip && <span className="tab-menu-d">{t.tip}</span>}
              </a>
            ))}
          </div>
          )
        )}
      </nav>
    </React.Fragment>
  );
}

/* @late-split - everything below loads after the first paint (build.mjs
   LATE_SPLIT): the first screen runs only the code above this line */
// ====================================================================
// PAST CYCLES – every term aligned to its election day
// ====================================================================
/* Signed measures (leader nets, the preferred-PM lead) to one decimal, as
   every aggregate on the site is; a figure that rounds to zero takes no sign. */
const fmtSigned1 = (v) => { const r = +v.toFixed(1); return (r > 0 ? "+" : "") + r.toFixed(1); };
// y-windows are fitted to the real data per metric+mode (see cycDomain) –
// fixed windows clip real history (e.g. net approval spans −44…+41)
const CYC_METRICS = [
  /* ORDER: the outcome, then what drives it, then what explains it.
     The 2PP leads because it is the measure that decides elections, the one
     the site's own headline quotes, and the one whose fan is deepest - the
     vote charts reach back to 1972 while approval and preferred-PM start at
     1987, so the first chart a reader meets carries the most history. The two
     primary-vote charts sit together as the pair they are; they used to be
     split by the 2PP with the opposition's tacked on last. Preferred PM
     bridges the vote block and the approval block, which is what it measures,
     and government/opposition stay adjacent inside each pair. */
  { key: "tpp", title: "Government two-party preferred", sub: "Governing-party 2PP",
    unit: "%", fmt: (v) => v.toFixed(1),
    step: 5, refAbs: 50, refAbsLabel: "50 – tie",
    /* One basis for every term, the site's default: each poll's primaries at
       the flows counted at the election that opened its term (FLOW_LEF /
       FLOW_ERAS). The sitting term follows the hero's rival ruling month by
       month and draws each contest as its own run (tppEras). */
    /* the gist stays under the chart; the why folds (noteMore, HowTo) */
    note: <>Every line is the <strong>implied</strong> two-party figure: each poll’s primary
      votes read through the preferences counted at the election that opened its term –
      {" "}<button type="button" className="hi-term"
        onClick={() => window.AP.openTerm && window.AP.openTerm("last-election-flows", "Past cycles")}>last-election
        flows</button>.</>,
    noteMore: [
      <>That is the only table anyone could have used at the time. So a line moves when voting
      intentions move, not when pollsters change how they allocate preferences, and every term
      back to 1972 is on the same footing as today’s.</>,
      <>The sitting term follows Labor’s main rival, as the headline does, and marks where that
      changed: the rival running Labor clearly closer after preferences or, when the two are too
      close to call, the one clearly ahead on first preferences. How the final polls have done, below,
      still scores what the pollsters published.</>,
    ] },
  /* primaryIs marks the two primary charts: it draws the sitting term's
     Others sum (Greens + One Nation + Others as one line) on either and
     offers its box, where onp keeps the L/NP overlays opposition-only. */
  { key: "primary", title: "Government primary vote", sub: "First-preference support for the governing party",
    primaryIs: true, unit: "%", fmt: (v) => v.toFixed(1),
    step: 5, refAbs: null },
  /* The opposition chart reads the same terms from the losing side of them:
     the opposition party's own primary line. leader:"opp" makes the line and
     dot labels name the opposition leader; the insight sentence keys its
     subject off M.key, so this gets "the Coalition … the average opposition".
     There is no opposition-2PP chart – 2PP sums to 100, so it would be an
     exact mirror of the government 2PP chart above. */
  { key: "oppr", title: "Opposition primary vote", sub: "First-preference support for the opposition party",
    leader: "opp", primaryIs: true, onp: true, unit: "%", fmt: (v) => v.toFixed(1),
    step: 5, refAbs: null },
  /* One line per term: the PM's lead in the preferred-PM question, pmPpm
     minus oppPpm. The pairing names itself per segment (e.ppmEras, or
     c.raw.ppmPair when it never changed), the fallback label for an
     unsegmented term is that pairing, not a lone office – "Hawke v Peacock",
     not "Hawke". Leading nulls stay null, so sparse terms open mid-term
     (1990's first ppm reading is 1991-07); the change-since anchor is
     therefore the first READING, never election day, and the zero line is
     labelled for that. */
  { key: "ppmm", title: "Preferred prime minister",
    /* on the leadership model (federal) the lead is among those who chose
       one of the two, the leadership chart's basis */
    get sub() { return window.AP && window.AP.D && window.AP.D.leaderModel ? "PM’s lead on the preferred-PM question, among those who chose one of the two" : "PM’s lead on the preferred-PM question"; },
    unit: "", fmt: fmtSigned1,
    step: 10, refAbs: 0, refAbsLabel: "even", chgRefLabel: "First reading" },
  /* The tap-to-define "net approval" link is composed into the card title at
     render time – keeping it in the string here would leave it as dead text. */
  { key: "net", title: "Prime minister net approval", sub: "Sitting prime minister",
    unit: "", fmt: fmtSigned1,
    step: 20, refAbs: 0, refAbsLabel: "even" },
  { key: "oppnet", title: "Opposition leader net approval", sub: "Sitting opposition leader",
    leader: "opp", unit: "", fmt: fmtSigned1,
    step: 10, refAbs: 0, refAbsLabel: "even", han: true },
];

// domain over ALL cycles (not just visible ones) so toggling a cycle off
// never rescales the chart under the pointer
// a cycle's baseline for "change since" mode: its election-day anchor where it
// has one, else its first actual reading – measures that start late (leader
// approval) have no month-0 value to subtract
const cycBase = (c, key) => {
  const v = c.base[key];
  if (v != null) return v;
  const first = c.raw[key].find((x) => x != null);
  return first != null ? first : 0;
};

function cycDomain(cycles, M, chg) {
  const vals = cycles.flatMap((c) => c.raw[M.key]
    .filter((v) => v != null)
    .map((v) => (chg ? v - cycBase(c, M.key) : v)));
  // Hanson joins the domain whether or not her box is ticked, for the same
  // reason hidden cycles do: ticking a box should reveal a line, not rescale
  // the axis under the pointer.
  if (M.han) vals.push(...cycles.flatMap((c) => (c.raw.han || [])
    .filter((v) => v != null)
    .map((v) => (chg ? v - cycBase(c, "han") : v))));
  // The combined L/NP+One Nation overlay follows the same rule on the
  // opposition primary chart: its months are the current term's where both
  // parties were measured, and its change anchor is the two results summed.
  if (M.onp) {
    const c = cycles.find((x) => x.current);
    if (c) {
      const cBase = cycBase(c, "oppr") + cycBase(c, "onp");
      vals.push(...c.raw.months
        .map((m, i) => (c.raw.oppr[i] != null && (c.raw.onp || [])[i] != null ? c.raw.oppr[i] + c.raw.onp[i] : null))
        .filter((v) => v != null)
        .map((v) => (chg ? v - cBase : v)));
    }
    // One Nation's own overlay follows the same rule.
    vals.push(...cycles.flatMap((c) => (c.raw.onp || [])
      .filter((v) => v != null)
      .map((v) => (chg ? v - cycBase(c, "onp") : v))));
  }
  const ref = chg ? 0 : M.refAbs;
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (ref != null) { lo = Math.min(lo, ref); hi = Math.max(hi, ref); }
  /* The measure's step, doubled until the axis carries seven labels or
     fewer: the opposition primary, which reaches down to One Nation's 6%,
     printed thirteen at 5-point steps */
  let step = M.step, d0, d1, ticks;
  for (;;) {
    d0 = Math.floor((lo - step * 0.3) / step) * step;
    d1 = Math.ceil((hi + step * 0.3) / step) * step;
    ticks = [];
    for (let v = d0 + step; v < d1 - 1e-9; v += step) ticks.push(v);
    if (ticks.length <= 7) break;
    step *= 2;
  }
  return { domain: [d0, d1], ticks };
}

const CYC_XDOMAIN = [-1.6, 37.6];
const CYC_XTICKS = [
  { x: 0, label: "Election" }, { x: 12, label: "1 yr" },
  { x: 24, label: "2 yrs" }, { x: 36, label: "3 yrs" },
];
const CYC_SPINE = [];
for (let m = 0; m <= 36; m++) CYC_SPINE.push({ x: m });

function cycMonthLabel(m) {
  if (m <= 0) return "Election day";
  if (m % 12 === 0) return (m / 12) + (m === 12 ? " year in" : " years in");
  return m + " months in";
}

/* The calendar month a cycle month lands on. Only ever shown when one line
   carries the chart: a lone cycle on the board, or one past term brought
   forward of the ribbon. With six terms overlaid, "month 11" is the whole
   point of the alignment and a date would belong to only one of them; but
   when the reader is looking at one term and counting forward from an
   election date they have to remember, that is work the tooltip can just do.
   Named from the election month rather than by adding days, because the
   buckets behind the line are averaged months (365.25/12) - this is the month
   the bucket sits in, not an exact date. */
function cycMonthOf(eDate, m) {
  const [y, mo] = eDate.split("-").map(Number);
  const t = (mo - 1) + Math.max(0, m);
  return window.AP.D.monthNameFull((t % 12) + 1) + " " + (y + Math.floor(t / 12));
}

/* Events pinned to one term, drawn only while that term stands alone on the
   chart: overlaid with five other cycles a date belongs to no single line.
   x is derived from the cycle's election date at render, in the same
   months-since-election units as the cycles themselves. An optional metrics
   whitelist pins the event to those chart measures alone. */
const cycEventMonth = (iso, eDate) => (Date.parse(iso) - Date.parse(eDate)) / 86400000 / MS_MONTH_C;
const CYC_EVENTS = {
  1943: [
    {
      date: "1945-07-13", short: "Chifley sworn in",
      label: "Chifley becomes prime minister",
      desc: "Ben Chifley takes office after John Curtin’s death and Frank Forde’s eight days as caretaker prime minister.",
      major: true,
    },
  ],
  1946: [
    {
      date: "1947-08-16", short: "Bank nationalisation",
      label: "Chifley announces bank nationalisation",
      desc: "Ben Chifley announces plans to bring the private banks into public ownership.",
      major: true,
    },
  ],
  1949: [
    {
      date: "1951-03-09", short: "Communist Party ban struck down",
      label: "High Court overturns the Communist Party ban",
      desc: "The High Court strikes down the Menzies government’s law dissolving the Communist Party.",
      major: true,
    },
  ],
  1951: [
    {
      date: "1951-09-22", short: "Communism referendum defeated",
      label: "Voters reject new powers over communism",
      desc: "A narrow majority votes against giving the Commonwealth express power to legislate against communism.",
      major: true,
    },
    {
      date: "1954-04-13", short: "Petrov affair",
      label: "Menzies announces Petrov’s defection",
      desc: "Robert Menzies tells Parliament that Soviet diplomat Vladimir Petrov has defected and announces a royal commission into espionage.",
      major: true,
    },
  ],
  1954: [
    {
      date: "1955-04-07", short: "Labor split",
      label: "Victorian expulsions divide Labor",
      desc: "Labor expels Victorian members associated with the anti-communist Movement. The breakaway party later becomes the Democratic Labor Party.",
      major: true,
    },
  ],
  1955: [
    {
      date: "1957-07-06", short: "Japan trade agreement",
      label: "Australia signs a trade agreement with Japan",
      desc: "Trade minister John McEwen signs an agreement with Japan that opens the way for closer postwar trade.",
      major: true,
    },
  ],
  1958: [
    {
      date: "1960-03-07", short: "Evatt → Calwell",
      label: "Calwell becomes opposition leader",
      desc: "Arthur Calwell succeeds H. V. Evatt as federal Labor leader.",
      major: true,
    },
  ],
  1961: [
    {
      date: "1962-08-03", short: "Advisers reach Vietnam",
      label: "Australian Army advisers arrive in South Vietnam",
      desc: "Thirty Australian Army advisers arrive in Saigon to join their commander and train South Vietnamese forces.",
      major: true,
    },
  ],
  1963: [
    {
      date: "1965-04-29", short: "Vietnam troop commitment",
      label: "Menzies commits a battalion to Vietnam",
      desc: "Robert Menzies tells Parliament that Australia will send an infantry battalion to South Vietnam.",
      major: true,
    },
  ],
  1966: [
    {
      date: "1967-05-27", short: "1967 referendum",
      label: "Voters approve the Aboriginal affairs amendment",
      desc: "Voters remove the constitutional exclusion of Aboriginal people from population counts and give the Commonwealth power to make special laws for them.",
      major: true,
    },
    {
      date: "1967-12-17", short: "Holt disappears",
      label: "Harold Holt disappears at Cheviot Beach",
      desc: "Prime minister Harold Holt disappears while swimming near Portsea, Victoria.",
      major: true,
    },
  ],
  1969: [
    {
      date: "1970-05-08", short: "Vietnam Moratorium",
      label: "First national Vietnam Moratorium",
      desc: "Australians march against the Vietnam War in coordinated demonstrations across the country.",
      major: true,
    },
  ],
  /* Pre-1987 terms: the leadership handovers the Morgan Gallup lines splice
     on (CYC_META in gen-data), dated to the day the party room decided or
     the office changed hands. Two handovers fall in the fortnight after an
     election and are listed the way 2001's Beazley → Crean and 2016's
     Shorten → Albanese are: at the start of the term they open, and at the
     tail of the term whose line they end.
     Beside the leadership changes, each term carries the events most liable
     to have moved its lines – crises, shocks, budgets, scandals and splits,
     not ceremonies – checked against the record for their dates. Events a
     few days apart share one marker (2010's ETS and mining tax). */
  1972: [
    {
      date: "1972-12-20", short: "McMahon → Snedden",
      label: "Snedden replaces McMahon as opposition leader",
      desc: "Billy Snedden defeats Nigel Bowen 30–29 for the Liberal leadership after William McMahon stands down following the 1972 election defeat, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1974-04-11", short: "Double dissolution",
      label: "Whitlam calls a double dissolution election",
      desc: "With the Senate threatening to block supply, both houses are dissolved on Gough Whitlam’s advice, sending the government to an early election on 18 May.",
      major: true,
    },
  ],
  1974: [
    {
      date: "1975-03-21", short: "Snedden → Fraser",
      label: "Fraser replaces Snedden as opposition leader",
      desc: "Malcolm Fraser defeats Billy Snedden 37–27 in a Liberal leadership spill, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1975-10-16", short: "Supply blocked",
      label: "The Senate blocks supply",
      desc: "Two days after the Loans Affair forces Rex Connor’s resignation, the Coalition-controlled Senate defers the budget bills, starting the crisis that ends in the Dismissal.",
      major: true,
    },
    {
      date: "1975-11-11", short: "The Dismissal",
      label: "Kerr dismisses Whitlam; Fraser caretaker prime minister",
      desc: "Governor-General Sir John Kerr dismisses the Whitlam government after the Senate blocks supply and commissions Malcolm Fraser as caretaker prime minister pending the 13 December election; Whitlam leads the opposition through the campaign.",
      major: true,
    },
  ],
  1975: [
    {
      date: "1976-11-28", short: "Dollar devalued",
      label: "The dollar is devalued 17.5%",
      desc: "The Fraser government devalues the Australian dollar by 17.5 per cent as foreign reserves drain away.",
      major: true,
    },
    {
      date: "1977-05-15", short: "Democrats launched",
      label: "Don Chipp launches the Australian Democrats",
      desc: "Former Liberal minister Don Chipp launches the Australian Democrats at Melbourne Town Hall, a new home for voters leaving both major parties.",
      major: true,
    },
    {
      date: "1977-12-22", short: "Whitlam → Hayden",
      label: "Hayden replaces Whitlam as opposition leader",
      desc: "Bill Hayden defeats Lionel Bowen 36–28 for the Labor leadership after Gough Whitlam resigns following the 1977 election defeat, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
  ],
  1977: [
    {
      date: "1977-12-22", short: "Whitlam → Hayden",
      label: "Hayden replaces Whitlam as opposition leader",
      desc: "Bill Hayden defeats Lionel Bowen 36–28 for the Labor leadership after Gough Whitlam resigns following the 1977 election defeat, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1978-08-15", short: "Tax surcharge budget",
      label: "Howard’s first budget adds a tax surcharge",
      desc: "Treasurer John Howard’s first budget imposes a temporary income tax surcharge, months after the Coalition won the 1977 election promising tax cuts.",
      major: true,
    },
  ],
  1980: [
    {
      date: "1981-04-30", short: "Razor Gang cuts",
      label: "The Razor Gang’s spending cuts",
      desc: "The Fraser government’s Review of Commonwealth Functions – the Razor Gang – announces cuts to public services and programs.",
      major: true,
    },
    {
      date: "1982-04-08", short: "Peacock challenges Fraser",
      label: "Peacock mounts a leadership challenge",
      desc: "Andrew Peacock, having resigned from cabinet a year earlier, challenges Malcolm Fraser for the Liberal leadership and loses the ballot 54 votes to 27.",
      major: true,
    },
    {
      date: "1982-07-16", short: "Hawke challenges Hayden",
      label: "Hawke challenges Hayden for the Labor leadership",
      desc: "Bob Hawke challenges Bill Hayden for the Labor leadership and loses the ballot 42 votes to 37.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1983-02-03", short: "Hayden → Hawke",
      label: "Hawke replaces Hayden as opposition leader",
      desc: "Bill Hayden resigns the Labor leadership and Bob Hawke is elected unopposed as his replacement on the morning Malcolm Fraser calls the March 1983 election.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
  ],
  1983: [
    {
      date: "1983-03-11", short: "Fraser → Peacock",
      label: "Peacock replaces Fraser as opposition leader",
      desc: "Andrew Peacock defeats John Howard 36–20 for the Liberal leadership after Malcolm Fraser resigns following the 1983 election defeat, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1983-12-12", short: "Dollar floated",
      label: "The Australian dollar floats",
      desc: "The Hawke government lets the foreign exchange market set the value of the Australian dollar.",
      major: true,
    },
    {
      date: "1984-02-01", short: "Medicare begins",
      label: "Medicare comes into effect",
      desc: "The Hawke government introduces Medicare, Australia’s universal health insurance scheme.",
      major: true,
    },
  ],
  1984: [
    {
      date: "1985-09-05", short: "Peacock → Howard",
      label: "Howard replaces Peacock as opposition leader",
      desc: "Andrew Peacock resigns the Liberal leadership after the party room refuses to remove John Howard as his deputy; Howard is elected leader 57 votes to 6, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1986-05-14", short: "Banana republic",
      label: "Keating’s “banana republic” warning",
      desc: "Treasurer Paul Keating warns that Australia risks becoming a banana republic without economic reform, and the dollar falls sharply.",
      major: true,
    },
    {
      date: "1987-02-28", short: "Joh for Canberra",
      label: "Queensland Nationals quit the Coalition",
      desc: "Backing Premier Joh Bjelke-Petersen’s bid for Canberra, the Queensland National Party decides to pull its 12 federal MPs out of the Coalition, splitting the conservative vote before the July election.",
      major: true,
    },
  ],
  1987: [
    {
      date: "1987-10-20", short: "Share market crash",
      label: "The Black Monday share market crash",
      desc: "The global crash reaches Australia and the All Ordinaries falls 25% in a day, its biggest one-day drop.",
      major: true,
    },
    {
      date: "1989-05-09", short: "Howard → Peacock",
      label: "Peacock replaces Howard as opposition leader",
      desc: "Andrew Peacock defeats John Howard in a Liberal leadership spill, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1989-08-18", short: "Pilots’ dispute",
      label: "The pilots’ dispute grounds domestic flights",
      desc: "Domestic airline pilots begin a campaign for a 29.5% pay rise and resign en masse; the Hawke government brings in the RAAF to keep planes flying.",
      major: true,
    },
  ],
  1990: [
    {
      date: "1990-11-29", short: "Recession we had to have",
      label: "Keating: “the recession Australia had to have”",
      desc: "Treasurer Paul Keating announces that Australia is in recession, calling it “a recession that Australia had to have”.",
      major: true,
    },
    {
      date: "1991-06-03", short: "Keating’s first challenge",
      label: "Keating challenges Hawke and loses",
      desc: "Paul Keating challenges Bob Hawke for the Labor leadership, loses the ballot 66 votes to 44, and goes to the backbench.",
      major: true,
    },
    {
      date: "1991-11-21", short: "Fightback!",
      label: "Hewson releases Fightback!",
      desc: "Opposition leader John Hewson releases Fightback!, the Coalition’s platform built around a 15% goods and services tax.",
      major: true,
    },
    {
      date: "1991-12-20", short: "Hawke → Keating",
      label: "Keating replaces Hawke as prime minister",
      desc: "Paul Keating defeats Bob Hawke in a Labor leadership spill at his second attempt and is sworn in as prime minister.",
      major: true,
    },
    {
      date: "1992-02-26", short: "One Nation statement",
      label: "Keating’s One Nation statement",
      desc: "Prime Minister Paul Keating answers Fightback! with One Nation, an economic statement of infrastructure spending and promised income tax cuts.",
      major: true,
    },
  ],
  1993: [
    {
      date: "1993-08-17", short: "L-A-W tax cuts deferred",
      label: "The budget defers the promised tax cuts",
      desc: "Months after Labor won the 1993 election promising tax cuts that were “L-A-W law”, the Dawkins budget raises indirect taxes and defers the second round of cuts.",
      major: true,
    },
    {
      date: "1994-05-23", short: "Hewson → Downer",
      label: "Downer replaces Hewson as opposition leader",
      desc: "Alexander Downer defeats John Hewson in a Liberal leadership spill, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1995-01-30", short: "Downer → Howard",
      label: "Howard replaces Downer as opposition leader",
      desc: "John Howard replaces Alexander Downer as Liberal leader and opposition leader after Downer resigns.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
  ],
  1996: [
    {
      date: "1996-04-28", short: "Port Arthur massacre",
      label: "The Port Arthur massacre",
      desc: "A gunman kills 35 people at Port Arthur in Tasmania; within weeks the Howard government and the states agree on national gun laws.",
      major: true,
    },
    {
      date: "1996-09-10", short: "Hanson’s maiden speech",
      label: "Pauline Hanson’s maiden speech",
      desc: "Independent MP Pauline Hanson’s first speech in parliament, on immigration and Indigenous policy, draws national attention; she founds One Nation the following April.",
      major: true,
    },
    {
      date: "1998-06-13", short: "One Nation’s Qld breakthrough",
      label: "One Nation wins 11 seats in Queensland",
      desc: "One Nation takes 22.7% of the vote and 11 seats at the Queensland state election.",
      major: true,
    },
    {
      date: "1998-08-13", short: "GST unveiled",
      label: "Howard unveils the GST",
      desc: "The Howard government releases A New Tax System, its tax package built on a 10% goods and services tax, and takes it to an election weeks later.",
      major: true,
    },
  ],
  1998: [
    {
      date: "2000-07-01", short: "GST begins",
      label: "The GST starts",
      desc: "The 10% goods and services tax comes into force.",
      major: true,
    },
    {
      date: "2001-08-26", short: "Tampa",
      label: "The Tampa affair",
      desc: "The Norwegian freighter Tampa rescues 433 asylum seekers; the Howard government refuses to let them land, and SAS troops board the ship three days later.",
      major: true,
    },
    {
      date: "2001-09-11", short: "September 11",
      label: "The September 11 attacks",
      desc: "Terrorist attacks on New York and Washington; John Howard, in Washington at the time, invokes the ANZUS treaty.",
      major: true,
    },
  ],
  2001: [
    {
      date: "2001-11-22", short: "Beazley → Crean",
      label: "Crean replaces Beazley as opposition leader",
      desc: "Kim Beazley resigns after Labor’s 2001 election defeat and Simon Crean is elected unopposed as Labor leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "2002-10-12", short: "Bali bombings",
      label: "The Bali bombings",
      desc: "Terrorist bombings in Kuta, Bali, kill 202 people, 88 of them Australians.",
      major: true,
    },
    {
      date: "2003-03-20", short: "Iraq war",
      label: "Australia joins the invasion of Iraq",
      desc: "Australian forces join the US-led invasion of Iraq.",
      major: true,
    },
    {
      date: "2003-12-02", short: "Crean → Latham",
      label: "Latham replaces Crean as opposition leader",
      desc: "Mark Latham defeats Kim Beazley 47–45 in a Labor leadership ballot after Simon Crean resigns, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
  ],
  2004: [
    {
      date: "2005-01-28", short: "Latham → Beazley",
      label: "Beazley replaces Latham as opposition leader",
      desc: "Mark Latham resigns the Labor leadership and leaves parliament; Kim Beazley is elected unopposed as his replacement.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "2006-03-27", short: "WorkChoices",
      label: "WorkChoices comes into force",
      desc: "The Howard government’s WorkChoices industrial relations laws take effect; the unions’ campaign against them runs through to the 2007 election.",
      major: true,
    },
    {
      date: "2006-12-04", short: "Beazley → Rudd",
      label: "Rudd replaces Beazley as opposition leader",
      desc: "Kevin Rudd defeats Kim Beazley 49–39 in a Labor leadership spill, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "2007-11-07", short: "Campaign rate rise",
      label: "The Reserve Bank raises rates mid-campaign",
      desc: "The Reserve Bank raises the cash rate to 6.75% seventeen days before the election – the first rate rise during a federal election campaign.",
      major: true,
    },
  ],
  2007: [
    {
      date: "2008-02-13", short: "The Apology",
      label: "The Apology to the Stolen Generations",
      desc: "Prime Minister Kevin Rudd apologises in parliament to the Stolen Generations.",
      major: true,
    },
    {
      date: "2008-09-15", short: "Global financial crisis",
      label: "Lehman Brothers collapses",
      desc: "The collapse of Lehman Brothers turns the credit crunch into a global financial crisis; the Rudd government answers with bank guarantees and stimulus payments.",
      major: true,
    },
    {
      date: "2008-09-16", short: "Nelson → Turnbull",
      label: "Turnbull replaces Nelson as opposition leader",
      desc: "Malcolm Turnbull defeats Brendan Nelson 45–41 in a Liberal leadership spill, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "2009-12-01", short: "Turnbull → Abbott",
      label: "Abbott replaces Turnbull as opposition leader",
      desc: "Tony Abbott defeats Malcolm Turnbull 42–41 in a Liberal leadership spill over emissions trading, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "2010-04-27", short: "ETS shelved, mining tax",
      label: "Rudd shelves the ETS and targets miners",
      desc: "Kevin Rudd shelves the emissions trading scheme until at least 2013, and on 2 May announces a resource super profits tax on mining.",
      major: true,
    },
    {
      date: "2010-06-24", short: "Rudd → Gillard",
      label: "Gillard replaces Rudd as prime minister",
      desc: "Kevin Rudd stands down rather than contest a Labor leadership spill and Julia Gillard is sworn in as prime minister.",
      major: true,
    },
  ],
  2010: [
    {
      date: "2010-12-15", short: "Refugee tragedy",
      label: "Boat sinks off Christmas Island",
      desc: "A boat carrying refugees sinks off Christmas Island, killing 48 people aboard and provoking criticism of the Gillard government’s refugee policy.",
      major: true,
    },
    {
      date: "2011-02-24", short: "Carbon pricing scheme",
      label: "Gillard announces a carbon pricing scheme",
      desc: "Prime Minister Julia Gillard announces a fixed price on carbon pollution from 1 July 2012 to combat climate change; the Clean Energy Act 2011 is enacted on 18 November.",
      major: true,
    },
    {
      date: "2012-02-27", short: "Rudd challenge fails",
      label: "Gillard defeats Rudd’s challenge",
      desc: "Julia Gillard defeats Kevin Rudd’s challenge for the Labor leadership 71 votes to 31.",
      major: true,
    },
    {
      date: "2013-06-27", short: "Gillard → Rudd",
      label: "Rudd replaces Gillard as prime minister",
      desc: "Kevin Rudd defeats Julia Gillard in a Labor leadership spill and is sworn in as prime minister.",
      major: true,
    },
  ],
  2013: [
    {
      date: "2013-11-18", short: "Indonesia spy row",
      label: "Indonesia recalls ambassador over spying revelations",
      desc: "Indonesia recalls its ambassador after leaked documents reveal Australia spied on president Susilo Bambang Yudhoyono.",
      major: true,
    },
    {
      date: "2014-05-13", short: "Hockey’s first budget",
      label: "Joe Hockey delivers the 2014 federal budget",
      desc: "Treasurer Joe Hockey delivers the Abbott government’s first federal budget with deep cuts to health, education, and welfare.",
      major: true,
    },
    {
      date: "2015-01-26", short: "Prince Philip knighted",
      label: "Abbott announces knighthood for Prince Philip",
      desc: "Prime Minister Tony Abbott awards Prince Philip a knighthood in the Order of Australia, drawing widespread ridicule.",
      major: true,
    },
    {
      date: "2015-09-15", short: "Abbott → Turnbull",
      label: "Turnbull replaces Abbott as prime minister",
      desc: "Malcolm Turnbull defeats Tony Abbott in a Liberal leadership spill and is sworn in as prime minister.",
      major: true,
    },
  ],
  2016: [
    {
      date: "2017-10-17", short: "Clean Energy Target dumped",
      label: "Coalition dumps the Clean Energy Target",
      desc: "The Coalition dumps the Clean Energy Target in favour of Malcolm Turnbull’s new plan, a National Energy Guarantee.",
      major: true,
    },
    {
      date: "2017-11-15", short: "Marriage survey Yes vote",
      label: "Marriage postal survey returns a Yes vote",
      desc: "The Australian Marriage Law Postal Survey delivers a national Yes vote for same-sex marriage.",
      major: true,
    },
    {
      date: "2018-07-28", short: "Super Saturday by-elections",
      label: "Super Saturday by-elections return every incumbent",
      desc: "Five federal by-elections return every incumbent – Labor holds Braddon, Fremantle, Longman, and Perth, and Centre Alliance holds Mayo, with the Coalition winning none.",
      major: true,
    },
    {
      date: "2018-08-21", short: "Dutton challenges Turnbull",
      label: "Dutton mounts a leadership challenge",
      desc: "Home Affairs minister Peter Dutton challenges Malcolm Turnbull for the Liberal leadership, losing the spill 48 votes to 35.",
      major: true,
    },
    {
      date: "2018-08-24", short: "Turnbull → Morrison",
      label: "Morrison replaces Turnbull as prime minister",
      desc: "Malcolm Turnbull resigns and Scott Morrison defeats Peter Dutton in the Liberal leadership spill, becoming prime minister.",
      major: true,
    },
    {
      date: "2019-05-27", short: "Shorten → Albanese",
      label: "Albanese replaces Shorten as opposition leader",
      desc: "Anthony Albanese is elected unopposed as Labor leader, after Bill Shorten resigns in the wake of the 2019 federal election defeat.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
  ],
  2019: [
    {
      date: "2019-11-09", short: "Bushfire emergency",
      label: "Queensland declares a state of emergency",
      desc: "Queensland declares a state of emergency amid catastrophic bushfire conditions – two days before NSW follows.",
      major: true,
    },
    {
      date: "2020-03-11", short: "COVID-19 pandemic",
      label: "WHO declares COVID-19 a pandemic",
      desc: "The World Health Organization declares the COVID-19 outbreak a pandemic.",
      major: true,
    },
    {
      date: "2021-02-15", short: "Higgins allegations",
      label: "Brittany Higgins goes public",
      desc: "Former Liberal staffer Brittany Higgins goes public with allegations that she was raped inside Parliament House.",
      major: true,
    },
  ],
  2022: [
    {
      date: "2023-10-14", short: "Voice referendum defeated",
      label: "Voice to Parliament referendum defeated",
      desc: "Australians vote No to enshrining an Aboriginal and Torres Strait Islander Voice to Parliament in the Constitution – the proposal fails nationally and in every state.",
      major: true,
    },
    {
      date: "2023-11-07", short: "RBA cash rate hits 4.35%",
      label: "RBA hikes the cash rate to a 12-year high",
      desc: "The RBA board hikes the cash rate 25 basis points to 4.35% – the central bank’s 13th rate rise since May 2022, widely anticipated by economists.",
      major: true,
    },
    {
      date: "2025-03-28", short: "Election called",
      label: "Albanese announces the federal election",
      desc: "Albanese announces the federal election, kicking off a campaign that produced a dramatic rise in Labor support.",
      major: true,
    },
  ],
};

function cycleChartEvents(cycle, D) {
  if (cycle.current) return rdChartEvents(D.events, -Infinity, Infinity);
  return window.JUR ? [] : CYC_EVENTS[cycle.year] || [];
}

/* ---- the readings behind a cycle's line --------------------------------
   These charts are estimates from polls (vote lines monthly averages, leader
   lines the leadership model's), a claim about polls the reader cannot see. Narrow the board to three terms or fewer and they
   appear: the cloud under a line is what the line is made of, and how much
   it is scattering is half of what a term's trajectory means.

   Three and not more, because a cloud is a much heavier mark than a line.
   Two lines cross and stay legible; a board of clouds occupies the same
   space and becomes one, and the reader has to decode which points belong
   to which term before they can read either. Three is where that decode
   still has an answer: colour splits the parties, and the circle /
   triangle / diamond rotation (see cycShapes) names up to three terms of
   one party. Past three the shapes run out and the clouds are back to one
   unjoinable mass, so three shown terms is also the cap on the cloud.

   Same rule as the line it sits under, in both directions: a favourability
   net never joins an approve-minus-disapprove cloud, and the election-day row
   is not a poll, so neither is a dot. */
const CYC_DOT_MAX = 3;
const MS_MONTH_C = 365.25 / 12;

/* The same month-bucket test cycleSeries applies when it builds the line, not
   a lookalike: the cloud is meant to BE what the line is made of, so a poll
   the line counts and the dot drops (or the reverse) is a contradiction on
   one chart. No row disagrees today; expressing it twice is how that stops
   being true later. */
const inCycleRange = (m) => { const k = Math.round(m); return k >= 0 && k <= 36; };

// approx "month": the archive dates the wave only to its month (the 15th
// is a placeholder), so the label names the month alone
function cycDotDate(iso, approx) {
  const [y, m, d] = iso.split("-").map(Number);
  return (approx === "month" ? "" : d + " ") + window.AP.D.monthName(m) + " " + y;
}

/* Which rival the sitting term's 2PP is read against in a given month – the
   hero's margin-gated ruling, walked month by month in gen-data. A month before
   the walk starts (or an older payload without it) is Labor v Coalition. */
function rivalOfMonth(D, ym) {
  let who = "alp_lnp";
  for (const r of D.rivalWalk || []) { if (r.ym > ym) break; who = r.who; }
  return who;
}

function cycleReadings(c, M, D) {
  const out = [];
  const key = M.key, isOpp = M.leader === "opp";
  const LM = !window.JUR && D.leaderModel && D.leaderModel.ratings ? D.leaderModel : null;
  if (c.current) {
    const mOf = (iso) => (Date.parse(iso) - Date.parse(c.eDate)) / 86400000 / MS_MONTH_C;
    for (const p of D.individualPolls) {
      const mb = (p.appr && p.appr.metricBy) || {};
      let y = null;
      if (key === "primary") y = p.p ? p.p[c.gov] : null;
      else if (key === "oppr") y = p.p ? p.p[c.opp] : null;
      /* the dot is what the line is made of: the wave's implied 2PP against
         the rival the ruling names for its month (D.rivalWalk) */
      else if (key === "tpp") {
        const on = rivalOfMonth(D, p.ym) === "alp_on";
        const a = on ? p.alpOnImp : p.alpImp;
        y = a == null ? null : (c.gov === "alp" ? a : +(100 - a).toFixed(1));
      }
      else if (key === "net") y = (mb.alb || "approval") === "fav" ? null : (p.appr ? p.appr.albNet : null);
      else if (key === "oppnet") y = (mb.taylor || "approval") === "fav" ? null : (p.appr ? p.appr.taylorNet : null);
      /* the lead is the pair's difference in the same wave - a wave that
         measures either office only as favourability, or neither office,
         has no lead dot. Hanson enters the max only where she herself is
         rated on the same share-the-dissatisfied basis. */
      else if (key === "pmlead") {
        if ((mb.alb || "approval") === "fav" || (mb.taylor || "approval") === "fav") continue;
        if (!p.appr || p.appr.albNet == null || p.appr.taylorNet == null) continue;
        const hn = (mb.hanson || "approval") !== "fav" ? p.appr.hansonNet : null;
        y = +(p.appr.albNet - Math.max(p.appr.taylorNet, hn != null ? hn : -Infinity)).toFixed(2);
      }
      /* the ppm line's margin, from the wave's MAIN pairing (sets[0] is
         always the published main row; the Albanese-v-Hanson H2 is appended
         last). The opponent's key varies with the leader (ley, taylor…), so
         find it as the one dynamic key among alb/unc/hanson. */
      else if (key === "ppmm") {
        const s = p.ppmSets ? p.ppmSets[0] : p.ppm;
        const ok = s && Object.keys(s).find((k) => !["alb", "unc", "hanson"].includes(k));
        if (ok == null || s[ok] == null || s.alb == null) continue;
        /* on the leadership model the line is the lead among those who
           chose one of the two, so the dot is too; a head-to-head offering
           "Neither" (D.leaderModel.neither) isn't that number and isn't drawn */
        if (LM) { if ((LM.neither || []).includes(p.pollster) || !(s.alb + s[ok] > 0)) continue; y = +(100 * (s.alb - s[ok]) / (s.alb + s[ok])).toFixed(2); }
        else y = s.alb - s[ok];
      }
      if (y == null) continue;
      out.push({ x: mOf(p.released), y, iso: p.released,
                 meta: { pollster: p.pollster, dateLabel: p.dateLabel, sample: p.sample, released: p.released } });
    }
    return out;
  }
  const src = (D.cycleSource || {})[c.year];
  if (!src) return out;
  if (key === "primary" || key === "oppr" || key === "tpp") {
    // 2PP dots read the implied figure the line is built from (imp_alp,
    // gen-data's cycleTppImp; the Coalition's is 100 minus it); the house's
    // published pair is in the download
    const f = key === "tpp" ? "imp_alp"
            : key === "oppr" ? c.opp
            : c.gov;
    for (const p of src.polls) {
      if (p[f] == null || p.firm === "Election" || !inCycleRange(p.m)) continue;
      const y = key === "tpp" && c.gov !== "alp" ? +(100 - p[f]).toFixed(1) : p[f];
      out.push({ x: p.m, y, iso: p.date, meta: { pollster: p.firm, dateLabel: cycDotDate(p.date, p.dateApprox) } });
    }
  } else if (key === "ppmm") {
    // margin per wave, PM minus opponent. Pairing-neutral, so the
    // favourability gate below does not apply (gen-data says why: a firm
    // can report approval as favourability while its ppm readings stand)
    for (const r of src.approval) {
      if (r.pmPpm == null || r.oppPpm == null || !inCycleRange(r.m)) continue;
      if (LM && !(r.pmPpm + r.oppPpm > 0)) continue;
      out.push({ x: r.m, y: LM ? +(100 * (r.pmPpm - r.oppPpm) / (r.pmPpm + r.oppPpm)).toFixed(2) : r.pmPpm - r.oppPpm, iso: r.date, meta: { pollster: r.firm, dateLabel: cycDotDate(r.date) } });
    }
  } else if (key === "pmlead") {
    /* past terms rated nobody but the two offices, so the wave's strongest
       rival is the opposition leader and the dot is the pair's difference */
    for (const r of src.approval) {
      if (r.pmNet == null || r.oppNet == null || r.metric === "fav" || !inCycleRange(r.m)) continue;
      out.push({ x: r.m, y: +(r.pmNet - r.oppNet).toFixed(2), iso: r.date, meta: { pollster: r.firm, dateLabel: cycDotDate(r.date) } });
    }
  } else {
    const f = isOpp ? "oppNet" : "pmNet";
    for (const r of src.approval) {
      if (r[f] == null || r.metric === "fav" || !inCycleRange(r.m)) continue;
      out.push({ x: r.m, y: r[f], iso: r.date, meta: { pollster: r.firm, dateLabel: cycDotDate(r.date) } });
    }
  }
  return out;
}

/* ---- where the line runs between readings, not through them -------------
   cycleSeries interpolates a month nothing was polled in, and a solid line
   through that point claims a measurement that was never taken. Rare - four
   single months across every past cycle and metric - which is exactly why it
   is worth marking: a dash here is a real signal about those four months,
   not a caveat smeared over the whole chart.

   The line is split into runs and handed over as several series, because
   `dashed` applies to a whole stroke. Consecutive runs SHARE their boundary
   point so the line stays visually continuous across the change, and every
   run keeps the cycle's own label - the tooltip collapses them back into the
   one row the reader thinks they are hovering.

   A segment is dashed when EITHER end is an unpolled month: both the approach
   to an invented point and the departure from it are drawn between readings,
   and dashing only one side would point at the wrong half. */
function obsRuns(pts, observed) {
  if (pts.length < 2) return [{ dashed: false, points: pts }];
  const runs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const dashed = !(observed(pts[i].x) && observed(pts[i + 1].x));
    const last = runs[runs.length - 1];
    if (last && last.dashed === dashed) last.points.push(pts[i + 1]);
    else runs.push({ dashed, points: [pts[i], pts[i + 1]] });
  }
  return runs;
}

/* The office-HOLDER at the end of a leader list: CYC_META writes mid-term
   handovers as "Ley → Taylor", and the insight sentence names the person
   sitting in the office now. The primary/2PP charts keep the party, because
   they still measure parties – but a leader chart averages the holders of an
   office, so its subject is a person and its peer is a prime minister or
   opposition leader, not a "government". */
const sitting = (s) => s.split(" → ").pop();

/* Shape is assigned WITHIN a colour, not across the board: the point is to
   separate two Coalition terms from each other, and giving the lone Labor
   term beside them a triangle would be decoration standing in for a
   distinction that colour already makes. So the first term of each party
   keeps circles and only a second and third need a shape of their own.

   Live from CYC_DOT_MAX = 3: the three named shapes are exactly the budget
   of three terms - two Coalition terms on the board are triangle and
   circle, three add the diamond, and a lone Labor term beside them keeps
   circles because colour already says it is the odd one out. */
const CYC_SHAPES = ["circle", "triangle", "diamond"];
function cycShapes(shown) {
  const seen = {}, out = {};
  for (const c of shown) {
    const n = (seen[c.color] = (seen[c.color] || 0) + 1);
    out[c.year] = CYC_SHAPES[n - 1] || "circle";
  }
  return out;
}

// linear-interpolate quarterly (or monthly) anchors onto a 0..maxM month grid.
// Only KNOWN anchors are interpolated between: a measure can start late (the
// Morrison term's first reading is month 2, and its 2016 predecessor's opens
// on the election), and those months stay null rather than borrowing the
// first reading.
/* Memoised on the source arrays: Past cycles asks for the same term's grid
   once per month per row (rdCycPeers takes one month of it each time), 40ms
   of a 4x-throttled first visit spent rebuilding identical grids. Every
   caller only reads the result. A series built fresh per call (the
   combined Coalition+ON line) simply misses the cache. */
const toMonthlyMemo = new WeakMap();
function toMonthly(months, vals, maxM) {
  if (!vals || typeof vals !== "object" || !months || typeof months !== "object") return toMonthlyGrid(months, vals, maxM);
  let byMonths = toMonthlyMemo.get(vals);
  const hit = byMonths && byMonths.get(months);
  if (hit && hit.maxM === maxM) return hit.out;
  const out = toMonthlyGrid(months, vals, maxM);
  if (!byMonths) toMonthlyMemo.set(vals, (byMonths = new WeakMap()));
  byMonths.set(months, { maxM, out });
  return out;
}
/* "3 May 2025". One formatter for every call: toLocaleDateString with
   options builds a fresh Intl formatter each time (the final-polls table
   formats a date per row per render). Same output - toLocaleDateString IS
   a DateTimeFormat's format() with these arguments. */
let cycLongDayF = null;
const cycLongDay = (iso) => (cycLongDayF || (cycLongDayF = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric" })))
  .format(new Date(iso + "T00:00:00"));
function toMonthlyGrid(months, vals, maxM) {
  const anchors = [];
  for (let i = 0; i < months.length; i++) {
    if (vals[i] != null) anchors.push({ m: months[i], v: vals[i] });
  }
  const out = [];
  for (let m = 0; m <= maxM; m++) {
    if (!anchors.length || m < anchors[0].m || m > anchors[anchors.length - 1].m) {
      out.push({ x: m, y: null });
      continue;
    }
    let k = 0;
    while (k < anchors.length - 1 && anchors[k + 1].m <= m) k++;
    const a = anchors[k], b = anchors[Math.min(k + 1, anchors.length - 1)];
    const t = b.m === a.m ? 0 : (m - a.m) / (b.m - a.m);
    out.push({ x: m, y: +(a.v + (b.v - a.v) * t).toFixed(2) });
  }
  return out;
}

// rank-based percentile, linear between neighbouring ranks: the quartile
// edges of eleven or so terms should not pretend to be integers
function pctOf(sorted, p) {
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

/* Who the line on THIS chart belongs to. The legend above the tab names every
   term for its prime minister, which on the two opposition charts is the wrong
   person entirely – the 2013 line there is Shorten, not Abbott – and with one
   legend serving six charts there is nowhere for it to say so. The per-chart
   strip can, so it asks the measure. Same rule the drawn line labels use: the
   measure's own eras where the office changed hands, both holders joined "–",
   and the plain officeholder otherwise. */
function cycHolders(c, M) {
  /* Preferred PM is a PAIRING, and its eras are already whole pairings – so
     joining them the way the single-office measures join theirs produced
     "Rudd v Nelson–Rudd v Turnbull–Rudd v Abbott–Gillard v Abbott". The two
     sides are collapsed separately instead: "Rudd–Gillard v Nelson–Turnbull–
     Abbott". ppmPair alone would not do either – it is the term's FIRST
     pairing, so the current term would answer "Albanese v Ley" months after
     Taylor took the job. */
  if (M.key === "ppmm") {
    /* A term with no preferred-PM waves at all (the 1972–84 era buckets)
       holds neither pairing eras nor a first pairing, and String(undefined)
       would name them "undefined v". Fall back to the office roll-call. */
    if (!c.raw.ppmPair && !(c.raw.ppmEras && c.raw.ppmEras.length))
      return c.lead + " v " + c.oppLead;
    const pairs = c.raw.ppmEras && c.raw.ppmEras.length > 1
      ? c.raw.ppmEras.map((e) => e.name) : [c.raw.ppmPair];
    const side = (i) => {
      const seen = [];
      for (const pr of pairs) {
        const nm = String(pr).split(" v ")[i];
        if (nm && seen[seen.length - 1] !== nm) seen.push(nm);
      }
      return seen.join("\u2013");
    };
    return side(0) + " v " + side(1);
  }
  /* Everything else is one office. The CYC_META display string is the whole
     succession for that side of the term – "Rudd → Gillard", "Nelson → Turnbull
     → Abbott" – and the same string on both sides, which the eras are not: the
     share charts have no eras of their own, and an approval era only exists
     where a holder was rated. It agrees with the legend chip's netEras join on
     every term on the board; where it would not, it is the more complete of the
     two, and the two must not disagree about who led a term. */
  return String(M.leader === "opp" ? c.oppLead : c.pm)
    .split(/\s*\u2192\s*/).join("\u2013");
}

/* The name one term contributes at one month of this chart, for the
   boundary sentence that says who the current term stands beside. It keys
   off the SAME side of the chart the insight sentence's subject came
   from: the office-holder on the leader charts and the vote charts alike
   (era-aware across mid-term handovers, so the 1990 term answers "Hawke"
   in April and "Keating" from December), and the PM side of the pair on
   preferred PM. A term with no era list answers its only holder. */
function cycHolderAt(c, M, m) {
  const eras = M.key === "ppmm" ? (c.raw.ppmEras || null)
    : (c.raw[M.leader === "opp" ? "oppEras" : "netEras"] || null);
  if (eras && eras.length) {
    let pick = eras[0];
    for (const e of eras) {
      if (e.from && cycEventMonth(e.from, c.eDate) <= m) pick = e;
    }
    let nm = String(pick.name);
    if (M.key === "ppmm") nm = nm.split(" v ")[0];
    return sitting(nm);
  }
  if (M.key === "ppmm") {
    const pair = c.raw.ppmPair ? String(c.raw.ppmPair)
      : sitting(String(c.pm)) + " v " + sitting(String(c.oppLead));
    return sitting(pair.split(" v ")[0]);
  }
  return sitting(String(M.leader === "opp" ? c.oppLead : c.pm));
}

function CycleChart({ metric, cycles, mode, hidden, hi, setHi, lifted, unlift, chipClick, toggle,
                     showAll, hideAll, showOutcome, showHan, setHan, showOnp, setOnp, showComb, setComb, shapes,
                     outcomeShown, rdHalf, rdEvents, evtOut, onEvtOut }) {
  const { D } = window.AP;
  const narrow = useNarrow();
  const M = metric;
  const chg = mode === "chg";
  const isOpp = M.leader === "opp";

  /* Hanson is available only where the data is: the current cycle, and only
     from rows whose metric is approval. hanAvail gates both the line and the
     tickbox, so if the readings are ever removed the control disappears with
     them rather than offering an empty line. */
  const HAN_COLOR = D.PARTIES.onp.color;
  const hanCycle = M.han ? cycles.find((c) => c.current) : null;
  const hanRaw = (hanCycle && hanCycle.raw.han) || null;
  const hanAvail = !!(hanRaw && hanRaw.some((v) => v != null));
  /* Name the first READING, not the first month bucket it lands in: the
     earliest rating is 19 Feb 2026, which rounds into the month-10 bucket
     centred on early March, and a provenance note that says "March" about a
     February poll is exactly the kind of small lie this page tries not to
     tell. */
  const hanFrom = hanAvail ? (() => {
    const dates = D.individualPolls
      .filter((p) => p.appr && p.appr.hansonNet != null &&
                     (!p.appr.metricBy || p.appr.metricBy.hanson !== "fav"))
      .map((p) => p.released)
      .sort();
    if (!dates.length) return null;
    return cycLongDay(dates[0]);
  })() : null;

  // build a monthly series per drawn cycle. Past cycles that DO draw
  // (a thin board, or one lifted out of the band by a chip hover) sit
  // behind at reduced opacity unless highlighted, and carry a year label
  // at the line's end. The tint follows the party being MEASURED (red
  // Labor / blue Coalition): the term's government on its own charts, its
  // opposition on the opposition charts, so a Coalition line never wears
  // Labor red. (The legend chips keep term colours – a chip toggles a
  // parliament, and a parliament is named for its government.)
  const colorOf = (c) => (isOpp ? D.PARTIES[c.opp].color : c.color);
  const shown = cycles.filter((c) => !hidden.has(c.year));
  /* The fan's membership is per-MEASURE, not per-chip: the legend chips are
     one shared set across all six charts, but the 1972–84 era buckets carry
     primary and implied-2PP series only – no approval waves, no preferred-
     PM pairings – so a term that never recorded this measure earns no seat
     in its band, moves no start year, and names no strip entry. */
  const hasData = (c) => (c.raw[M.key] || []).some((v) => v != null);
  const pastShown = shown.filter((c) => !c.current && hasData(c));
  /* One gate for the band decision, shared by the chart (which draws it) and
     the caption (which counts it): three or more DATA-BEARING past terms. */
  const banded = pastShown.length >= 3;
  /* The band's membership is data; what still gets its own line is the sitting
     term, whatever terms the reader has LIFTED out of the band, and whatever a
     chip hover is previewing. The lift is the durable one: it survives the
     pointer leaving the legend, which is the whole point of it, since the
     legend sits above six charts and scrolls out of reach after the first. */
  const drawnCycles = banded
    ? shown.filter((c) => c.current
        || (hasData(c) && (lifted.has(c.year) || hi === c.year)))
    : shown;
  /* One cycle left on the chart: the year on every readout row is then drawing
     a distinction against nothing, so the row keeps the leader alone and the
     title takes the calendar month instead. */
  const solo = shown.length === 1 ? shown[0] : null;
  /* Events belong to a term's own line, so they display once the chart is
     about ONE term - however it was narrowed. Solo is the no-ribbon case.
     With the ribbon running, exactly one past term brought forward of the
     band (lifted, or the hover preview) is again a single line the dates
     can attach to: the band itself is background, not a competing line.
     And the sitting term is that single line whenever nothing has been
     brought forward - it cannot be lifted, it is simply always drawn, so
     the resting ribbon state is where its own events live. */
  const pastForward = drawnCycles.filter((c) => !c.current);
  const eventCycle = solo
    || (pastForward.length === 1
        ? pastForward[0]
        : (pastForward.length === 0 ? drawnCycles.find((c) => c.current) || null : null));
  /* The tooltip's calendar month attaches for exactly the same reason events
     do: a date belongs to a single line's count-forward. Solo is the
     no-ribbon case; with the ribbon running, one past term brought forward
     of the band is again a single line the date can follow. The resting
     ribbon state keeps the bare month-in count – the sitting term was never
     brought forward, it simply always draws – and two lifted terms share
     no calendar, so the suffix vanishes there the way the events do. */
  const tipCycle = solo
    || (banded && pastForward.length === 1 ? pastForward[0] : null);
  /* The sitting term's 2PP changes contest where the rival ruling did
     (tppEras): the break in its line is a new question, not a fall, so the
     month it happens carries a marker that says which rival the line follows
     from there. */
  const contestEvents = eventCycle && eventCycle.current && M.key === "tpp" && eventCycle.raw.tppEras
    ? eventCycle.raw.tppEras.filter((e) => e.from).map((e) => {
        const rival = e.rival === "alp_on" ? "One Nation" : "the Coalition";
        const other = e.rival === "alp_on" ? "the Coalition" : "One Nation";
        return {
          date: e.from, short: "Now " + (e.rival === "alp_on" ? "v One Nation" : "v Coalition"),
          label: "Labor’s main rival becomes " + rival,
          /* why: the rival ruling's test that handed over the spot (gen-data §8) */
          desc: "From here the line is Labor’s implied two-party vote against " + rival + ". "
            + (e.why === "primary"
              ? "The two contests were too close to call after preferences, and " + rival
                + " was clearly ahead of " + other + " on first preferences: the same ruling the headline follows."
              : rival.charAt(0).toUpperCase() + rival.slice(1) + " ran Labor clearly closer after preferences: the same ruling the headline follows."),
          major: true, x: cycEventMonth(e.from, eventCycle.eDate),
        };
      })
    : [];
  const cycleEvents = eventCycle
    ? cycleChartEvents(eventCycle, D)
        .filter((e) => !e.metrics || e.metrics.includes(M.key))
        .map((e) => ({ ...e, x: cycEventMonth(e.date, eventCycle.eDate) }))
        .concat(contestEvents)
    : [];
  /* Six cards caption what the fan behind the singled-out line is made
     of. The lead-in names the measure – the approval charts say it in
     words ("Approval minus disapproval") since their static subtitles name
     an office instead; the ppmm/primary/oppr/tpp cards lead with their own
     subtitle, which already names the measure. Then the fan's
     composition: "all" when every past term from the shown start is on
     the board, "selected" when some later term is off too (front-trims
     alone just move the start year), and – when the board has been cut
     to one outcome – "all terms", since the outcome clause itself is
     the selection (what remains on the board is exactly every term of
     that kind), and the static subtitle alone when the board is so thin
     there is no fan at all. The start year tracks the earliest term
     left on the board. */
  const cardSub = (() => {
    const fanned = M.key === "net" || M.key === "oppnet"
      || M.key === "ppmm" || M.key === "primary" || M.key === "tpp"
      || M.key === "oppr" || M.key === "pmlead";
    if (!fanned || !banded) return M.sub;
    const lead = M.key === "net" || M.key === "oppnet"
      ? "Approval minus disapproval"
      : M.sub;
    const firstYear = Math.min(...pastShown.map((c) => c.year));
    if (outcomeShown === "returned")
      return lead + ", with a historical fan chart for all terms since "
        + firstYear + " that ended in a returned government";
    if (outcomeShown === "ousted")
      return lead + ", with a historical fan chart for all terms since "
        + firstYear + " that ended in an ousted government";
    /* "Selected" means a DATA-BEARING term is off the board – a hidden chip
       whose term never held this measure took no seat in the fan to lose. */
    const gapped = cycles.some((c) => !c.current && hasData(c) && c.year >= firstYear && hidden.has(c.year));
    return lead + ", with a historical fan chart for " + (gapped ? "selected" : "all")
      + " previous terms since " + firstYear;
  })();
  /* Hanson's tickbox follows her data, not the board: her series belongs to
     the current term, but she is a person-toggle, not a property of the 2025
     chip – she is the one line that can stand alone with every cycle chip
     off, since no past term holds a counterpart to align her against. The
     control is offered whenever her readings exist, including when 2025
     itself is hidden. */
  const hanCtl = M.han && hanAvail && hanCycle;
  /* The vote cards ring each drawn term's two counts against its line: the
     election that opened it at month 0, the one that closed it at the line's
     end. Collected in the line-building pass so a ring takes its line's
     exact colour and weight - a dimmed term's rings go quiet with it. */
  const ringTerms = M.key === "tpp" || M.key === "primary" || M.key === "oppr" ? [] : null;
  const built = drawnCycles.flatMap((c) => {
    const base = cycBase(c, M.key);
    /* An office that changed hands mid-term draws one run per person, in the
       cycle's single colour: the spliced-out leader's run ends uncapped and
       answers to its own name, so the handover month lists both readings
       rather than letting one office row average two people. The pooled
       series still carries terms that never changed leaders. */
    const eras = (M.key === "net" && c.raw.netEras) || (M.key === "oppnet" && c.raw.oppEras) || (M.key === "ppmm" && c.raw.ppmEras) || (M.key === "tpp" && c.raw.tppEras) || (M.key === "pmlead" && c.raw.pmleadEras) || null;
    const seriesIn = eras
      ? eras.map((e) => ({ name: e.name, months: e.months, vals: e.vals, obs: e.obs }))
      : [{ name: null, months: c.raw.months, vals: c.raw[M.key], obs: (c.raw.obs || {})[M.key] }];
    const isHi = hi === c.year;
    /* Lifted and hovered draw the same: one is the reader asking to keep the
       line, the other is asking to see it, and a line that changed weight when
       the pointer left would read as two different readings of the term. */
    const out = isHi || lifted.has(c.year);
    /* Something is being pointed at, so the rest of the board steps back. Only
       bites once the ribbon has given way – a banded board draws nothing else
       to step back. */
    const dim = !out && !c.current && (hi != null || lifted.size > 0);
    let width, weight, opacity, labOp;
    if (c.current) { width = isHi ? 4 : 3.6; weight = 3; opacity = 1; labOp = 1; }
    else if (out) { width = 3; weight = 2; opacity = 1; labOp = 1; }
    else { width = 1.7; weight = dim ? 0 : 1; opacity = dim ? 0.13 : 0.42; labOp = dim ? 0.2 : 0.75; }
    if (ringTerms) ringTerms.push({ yr: c.year, color: colorOf(c), opacity, base, close: c.endRes || null });
    return seriesIn.flatMap((s, si) => {
      const monthly = toMonthly(s.months, s.vals, c.span);
      // months with no reading are dropped, so the line begins where the polling
      // does instead of running flat out of a value that was never measured
      const pts = monthly.filter((p) => p.y != null)
        .map((p) => ({ x: p.x, y: chg ? +(p.y - base).toFixed(2) : p.y }));
      // an unsegmented ppm line names its single pairing, never a lone office –
      // the net-approval LEAD is the same kind of pairing measure
      const leadName = s.name || (M.key === "ppmm" ? c.raw.ppmPair : M.key === "pmlead" ? c.raw.pmleadPair : (isOpp ? c.oppLead : c.lead));
      const label = solo ? leadName : c.year + ", " + leadName;
      /* Months are the x values, and `months` is 0..n, but look the index up
         rather than assume it: the flags have to describe the same month the
         point does or the dash lands on the wrong segment. Absent obs data
         (an older payload) marks nothing, so the line just stays solid. */
      const flags = s.obs;
      const observed = (m) => {
        if (!flags) return true;
        const i = s.months.indexOf(m);
        return i < 0 ? true : !!flags[i];
      };
      /* The dash says the line is crossing a gap; this says what the number in
         the readout is. Without it the tooltip hands back a flat figure for a
         month nobody polled, which is the whole thing being marked. Only the
         unpolled month itself is annotated - the readings either side of it are
         real, and the dedupe hands each boundary month to its solid run first. */
      if (flags) pts.forEach((p) => { if (!observed(p.x)) p.note = "no poll, Interpolated"; });
      const runs = obsRuns(pts, observed);
      const termEnd = si === seriesIn.length - 1;
      /* The closing ring keeps the election's exact date, but poll votes
         snap to a month boundary - the 2007 term's election-day polls fold
         into month 33 (= 24 Aug 2010) and drew 3 days PAST the 21 Aug ring.
         When the ring rounds into the line's final bucket and sits earlier
         than its boundary, pull that vertex back onto the ring's x: a vote
         line never draws beyond the count it leads to. The vertex keeps
         its own figure and lands beside the ring, so the lead-out below
         still fires: a two-point dotted run straight down (or up) from the
         vertex onto the ring - the same connector a term with a trailing
         ring gets, collapsed onto the vertical. Mutation reaches `runs`
         (shared points). */
      let clampedToRing = false;
      if (termEnd && ringTerms != null && c.endRes) {
        const lastPt = pts[pts.length - 1];
        if (lastPt && Math.round(c.endRes.x) === lastPt.x && c.endRes.x < lastPt.x - 1e-6) {
          lastPt.x = c.endRes.x;
          clampedToRing = true;
        }
      }
      const rows = runs.map((run, i) => ({
        id: "c" + c.year + (si ? "-e" + si : "") + (i ? "-" + i : ""), label, color: colorOf(c), width,
        points: run.points, weight, current: c.current, opacity, dashed: run.dashed,
        /* a dashed run anchored at month 0 bridges the election result to the
           term's first poll - interpolation out of a counted figure, not a
           gap nobody polled. rd-cycles draws it dotted, distinct from the
           interior-gap dash. Vote cards only: a leader line starts at its
           first reading, not the counted result, so its leftmost stretch is
           just another gap. */
        lead: ringTerms != null && run.dashed && run.points[0].x === 0,
        // the end label and the end-cap dot belong to the LINE, so only the
        // final era's last run carries them – otherwise a split line grows a
        // dot and a year at every run boundary
        ...(termEnd && i === runs.length - 1
          ? { endLabel: "’" + String(c.year).slice(2), endLabelOpacity: labOp }
          : { endCap: false }),
      }));
      /* The lead-in run, turned to face the other way: a past term's line
         ends where its polling does, but the closing election owns a counted
         result the line never drew (the ring marks it but joins nothing) -
         so bridge from the final poll to the ring with a dotted run of its
         own, the by-state and by-location panels' lead-in walked back the
         other direction. Two points and no more: the months between stay
         unclaimed, which is what the dots say. Vote cards only - the leader
         measures have no closing count to join - and never the sitting
         term, whose result is not yet counted (c.endRes is null). The
         endpoint rides the drawn basis, so in change mode the run lands
         where the ring's unseen change-basis position already sits. When
         the clamp above pulled the terminal vertex onto the ring's own x,
         the connector fires from exactly there: both points share the
         ring's x, so the run draws straight up or down from the vertex's
         figure to the count instead of trailing off to the right. */
      if (termEnd && ringTerms != null && c.endRes && c.endRes[M.key] != null) {
        const lastPt = pts[pts.length - 1];
        const ringY = chg ? +(c.endRes[M.key] - base).toFixed(2) : c.endRes[M.key];
        if (lastPt && (c.endRes.x > lastPt.x + 1e-6
            || (clampedToRing && Math.abs(ringY - lastPt.y) > 0.005)))
          rows.push({
            id: "c" + c.year + (si ? "-e" + si : "") + "-tail", label,
            color: colorOf(c), width, weight, current: c.current, opacity,
            dashed: true, tail: true, endCap: false,
            points: [{ x: lastPt.x, y: lastPt.y },
                     { x: c.endRes.x, y: ringY }],
          });
      }
      return rows;
    });
  });
  /* ---- the past terms, pooled once -------------------------------------------
     ONE peer set for the whole card: the past terms on the board, month by
     month. The ribbon draws it and the insight sentence summarises it, so the
     two are the same computation – a chip that reshapes the band has to
     reshape the sentence above it, or the card prints two figures both called
     "the average" and neither can be checked against the other.
     Pooled by TERM, never by era. A handover splits a line for DRAWING, but a
     term that changed prime minister is still one term, and pooling its eras
     as separate rows entered it twice in the month the two overlap – which is
     how a board of thirteen terms came to report fourteen of them.
     `polled` counts how many of the month's values are readings rather than
     interpolations: a line dashes itself across a month nobody polled, a
     filled band cannot, so the readout says it in words instead. */
  const bandN = pastShown.length;
  /* Memoised on what actually moves a row – which terms are on the board, the
     measure, and absolute-vs-change. Hovering a chip re-renders all six charts
     to lift ONE line, and the pooled set it lifts out of has not changed;
     keyed on the years for the same reason the dot cloud is, since `pastShown`
     is a fresh array every render and the years are what decide it. */
  const pastKey = pastShown.map((c) => c.year).join(",");
  const bandRows = React.useMemo(() => {
    const rows = [];
    if (!bandN) return rows;
    const pooled = pastShown.map((c) => {
      const base = cycBase(c, M.key);
      const flags = (c.raw.obs || {})[M.key];
      /* The month grid is dense and `months` is 0..n, but look the index up
         rather than assume it – the observed flag has to describe the same
         month the value does, exactly as the drawn lines do it. */
      return toMonthly(c.raw.months, c.raw[M.key], c.span).map((p, m) => {
        if (p.y == null) return null;
        const i = c.raw.months.indexOf(m);
        return { v: chg ? +(p.y - base).toFixed(2) : p.y, obs: !flags || i < 0 || !!flags[i],
                 who: cycHolderAt(c, M, m), yr: c.year };
      });
    });
    for (let m = 0; m < CYC_SPINE.length; m++) {
      const vs = [];
      let polled = 0;
      for (let k = 0; k < pooled.length; k++) {
        const p = pooled[k][m];
        if (!p) continue;
        vs.push(p);
        if (p.obs) polled++;
      }
      if (!vs.length) continue;
      vs.sort((a, b) => a.v - b.v);
      const nums = vs.map((p) => p.v);
      /* vals travels with the row so the insight sentence can name the
         terms at either end of the crowd, not just where its middle sat */
      rows.push({
        m, n: vs.length, polled,
        mean: +(nums.reduce((s, v) => s + v, 0) / nums.length).toFixed(2),
        p10: +pctOf(nums, 0.1).toFixed(2), p90: +pctOf(nums, 0.9).toFixed(2),
        q1: +pctOf(nums, 0.25).toFixed(2), q3: +pctOf(nums, 0.75).toFixed(2),
        vals: vs.map((p) => ({ v: p.v, who: p.who, yr: p.yr })),
      });
    }
    return rows;
  }, [pastKey, bandN, M.key, chg]);
  /* ---- the ribbon ------------------------------------------------------------
     With three or more past terms on the board the per-term lines collapse
     into this band – a dozen near-identical lines read as weather, not as
     data. Hovering a legend chip LIFTS its term's own line back out of the
     band in full colour; thinning the board below three past terms (or
     isolating one) falls back to plain lines, since a ribbon of two is as
     tall as the lines it replaces.
     The outer fill is the middle 80%, not the full spread. Min–max is drawn
     entirely by whichever single term happened to be most extreme that month,
     so it lurched five points from one month to the next and covered half the
     plot – the loudest mark on the chart carrying the least information, with
     the interquartile half that actually says something hidden inside it.
     Membership is not constant along the axis either: no house was asking the
     approval question in the first months of the older terms, and only the
     longest parliaments reach month 36. Where the headcount drops below
     three-quarters of the board the fills go fainter, so a stretch built from
     half the terms cannot pass for the full set. */
  let bandAreas = null;
  if (banded && bandRows.length > 1) {
    const floor = Math.max(3, Math.ceil(bandN * 0.75));
    /* Neighbouring stretches meet on a SHARED vertex instead of overlapping:
       two fills that overlapped even slightly would double their tint and draw
       a seam exactly where the band is meant to be growing quieter. */
    const segs = [];
    bandRows.forEach((r, i) => {
      const thin = r.n < floor;
      const last = segs[segs.length - 1];
      if (!last || last.thin !== thin) segs.push({ thin, pts: i ? [bandRows[i - 1], r] : [r] });
      else last.pts.push(r);
    });
    /* Weight is CSS's, not ours: `opacity` here is a presentation attribute and
       any `.cyc-band` rule beats it, which is how the fills carry a heavier
       tint in dark without this component knowing the theme. So a thinned
       stretch asks for it by CLASS – setting a fainter number here would have
       been silently overruled – and the inline values stay as the unstyled
       fallback. */
    bandAreas = segs.filter((s) => s.pts.length > 1).flatMap((s, i) => [
      { id: "cyc-band-lo" + i, className: "cyc-band lo" + (s.thin ? " thin" : ""),
        color: "var(--cyc-fill)", opacity: 0.07, edge: false,
        points: s.pts.map((r) => ({ x: r.m, y0: r.p10, y1: r.p90 })) },
      { id: "cyc-band-hi" + i, className: "cyc-band hi" + (s.thin ? " thin" : ""),
        color: "var(--cyc-fill)", opacity: 0.13, edge: false,
        points: s.pts.map((r) => ({ x: r.m, y0: r.q1, y1: r.q3 })) },
    ]);
    /* One mean line over all of it, not one per stretch: two segments sharing
       a boundary month would hand the readout that month twice, under the same
       name. The headcount rides in the note instead, where a thinning set is
       stated rather than implied. */
    built.push({
      id: "cyc-band-mean", label: "Mean of past terms", color: "var(--ink-2)",
      width: 1.9, weight: 0.5, opacity: 0.85, dash: "2 3.4", smooth: false, endCap: false,
      points: bandRows.map((r) => ({
        x: r.m, y: r.mean,
        note: r.n + " of " + bandN + " terms" + (r.polled < r.n ? " \u00b7 " + r.polled + " polled" : ""),
      })),
    });
  }
  /* The polls the lines are averages of, once the board is narrow enough to
     read them. Each cloud takes its line's colour and shape, and follows it
     into "change since election" mode - a cloud left on absolute levels under
     a line drawn as change would agree with it nowhere. Dimming a cycle takes
     its dots down with it, or a faded line ends up with a louder cloud than
     the one being pointed at. */
  const dotsOn = !!shapes && shown.length > 0 && shown.length <= CYC_DOT_MAX;
  /* Memoised on the things that actually move a dot. The 2010 term alone is
     402 points of primary vote on one chart, still well past the ~240 this
     scatter was built for, and a fresh array on every unrelated render - a
     tooltip opening, a sibling chart re-rendering - hands React 402 new
     elements to reconcile each time. The key is the shown years rather than
     the array, since `shown`, `shapes` and `solo` are all rebuilt every
     render and all three are decided by exactly that list. */
  const shownKey = shown.map((c) => c.year).join(",");
  /* Same reason as shownKey: `lifted` is a Set the panel replaces wholesale on
     every toggle, so the memo needs the years, not the identity. */
  const liftKey = [...lifted].sort((a, b) => a - b).join(",");
  /* The past terms' dots come from the lazily fetched cycle-source file, and
     PastCyclesView redraws when it lands – but a redraw alone re-reads this
     memo's cached, pre-load answer. Keying on how many terms the file holds
     makes its arrival a change the memo can see. */
  const srcTerms = Object.keys(D.cycleSource || {}).length;
  const scatter = React.useMemo(() => (!dotsOn ? [] : shown.flatMap((c) => {
    const base = cycBase(c, M.key);
    const leadName = M.key === "ppmm" ? c.raw.ppmPair : M.key === "pmlead" ? c.raw.pmleadPair : (isOpp ? c.oppLead : c.lead);
    const label = solo ? leadName : c.year + ", " + leadName;
    // a term that changed holders names the holder at the dot's own date,
    // matching the per-person runs drawn under it
    const eras = (M.key === "net" && c.raw.netEras) || (M.key === "oppnet" && c.raw.oppEras) || (M.key === "ppmm" && c.raw.ppmEras) || (M.key === "tpp" && c.raw.tppEras) || (M.key === "pmlead" && c.raw.pmleadEras) || null;
    const nameAt = (iso) => {
      if (!eras || !iso) return null;
      let n = eras[0].name;
      for (const e of eras) if (e.from && iso >= e.from) n = e.name;
      return n;
    };
    const dim = !c.current && hi !== c.year && !lifted.has(c.year) && (hi != null || lifted.size > 0);
    return cycleReadings(c, M, D).map((p) => {
      const n = nameAt(p.iso);
      return {
        x: p.x, y: chg ? +(p.y - base).toFixed(2) : p.y,
        color: colorOf(c), shape: shapes[c.year],
        label: n ? (solo ? n : c.year + ", " + n) : label, meta: p.meta, op: dim ? 0.3 : 1,
      };
    });
  })), [dotsOn, shownKey, M.key, isOpp, chg, hi, liftKey, srcTerms]);
  /* Hanson – one line, not one per cycle. She has been rated for part of the
     current term and in no term before it, so there is no past-cycle
     counterpart to draw and nothing to align her against. Points come straight
     off the sparse series: a month with no reading contributes no vertex, so
     the line spans the gap without the tooltip claiming a value there. Straight
     segments rather than the usual spline – with this few readings a curve
     invents motion between them. */
  if (hanCtl && showHan) {
    const hBase = cycBase(hanCycle, "han");
    const pts = hanCycle.raw.months
      .map((m, i) => ({ x: m, y: hanRaw[i] }))
      .filter((p) => p.y != null)
      .map((p) => ({ x: p.x, y: chg ? +(p.y - hBase).toFixed(2) : p.y }));
    const dimmed = hi != null && !hanCycle.current;
    built.push({
      id: "cyc-han", label: "Hanson, One Nation", color: HAN_COLOR,
      width: 2.2, points: pts, weight: 2.5, smooth: false, dashed: true,
      opacity: dimmed ? 0.2 : 0.9,
      endLabel: "PH", endLabelOpacity: dimmed ? 0.2 : 0.85,
    });
  }

  /* L/NP + One Nation – a single dotted line tracking the SUM of the two
     parties' first-preference votes over the CURRENT term only, drawn when
     "Combine L/NP and ON" is ticked. It sits beside the plain One Nation
     overlay (one block down, on its own box): the combined reading is the
     one the chart can say something with. A month joins the line only where
     BOTH parties were measured, so a gap where one went unpolled never
     invents a partial total. Points skip null months as Hanson's do, and
     the line stays thin and light – an overlay on the opposition chart,
     not a rival to its own lines. Its ink is the chart's neutral, since no
     one party owns a sum of two. */
  if (M.onp && showComb) {
    const c = shown.find((x) => x.current);
    if (c) {
      const cBase = cycBase(c, "oppr") + cycBase(c, "onp");
      const pts = c.raw.months
        .map((m, i) => ({ x: m, y: c.raw.oppr[i] != null && c.raw.onp[i] != null ? +(c.raw.oppr[i] + c.raw.onp[i]).toFixed(2) : null }))
        .filter((p) => p.y != null)
        .map((p) => ({ x: p.x, y: chg ? +(p.y - cBase).toFixed(2) : p.y }));
      if (pts.length) {
        built.push({
          id: "cyc-comb", label: "L/NP + One Nation",
          color: "var(--ink-2)", width: 2.2, points: pts, weight: 2.5,
          smooth: false, dash: "1 3",
          opacity: 0.85,
          /* No year: this line is only ever the CURRENT term (c is found by
             .find(x => x.current) above), so a year suffix here never
             distinguished one reading from another - it only repeated what
             "Combine L/NP and ON" already says on the checkbox that draws
             it. */
          endLabel: "L/NP+ON",
          endLabelOpacity: 0.8,
        });
      }
    }
  }

  /* One Nation – a single dotted line tracking the party's first-
     preference vote over the CURRENT term only. Past terms carried one
     dotted line each, but they crowded the chart without adding context,
     so only the current cycle is drawn. Points skip null months as
     Hanson's do, and the line stays thin and light – an overlay on the
     opposition chart, not a rival to its own lines. */
  if (M.onp && showOnp) {
    const c = shown.find((x) => x.current);
    if (c) {
      const oBase = cycBase(c, "onp");
      const pts = c.raw.months
        .map((m, i) => ({ x: m, y: c.raw.onp[i] }))
        .filter((p) => p.y != null)
        .map((p) => ({ x: p.x, y: chg ? +(p.y - oBase).toFixed(2) : p.y }));
      if (pts.length) {
        built.push({
          id: "cyc-onp", label: "One Nation",
          color: HAN_COLOR, width: 2.2, points: pts, weight: 2.5,
          smooth: false, dash: "1 3",
          opacity: 0.85,
          /* No year: this line is only ever the CURRENT term (c is found by
             .find(x => x.current) above), so a year suffix here never
             distinguished one reading from another - it only repeated what
             "One Nation" already says on the checkbox that draws it. */
          endLabel: "ON",
          endLabelOpacity: 0.8,
        });
      }
    }
  }

  // draw muted first, highlighted, current last (on top)
  built.sort((a, b) => a.weight - b.weight);

  const { domain, ticks } = cycDomain(cycles, M, chg);
  const refY = chg ? 0 : M.refAbs;
  // measures with no election-day anchor (ppm margin opens at its first
  // reading) must not have the zero line claim one
  const refLabel = chg ? (M.chgRefLabel || "Election result") : M.refAbsLabel;
  const refLines = refY != null ? [{ y: refY, label: refLabel, color: "var(--ink-faint)", align: "left" }] : [];

  /* insight: the sitting term against the SAME peer set the ribbon draws, read
     straight off the month's pooled row. It used to run its own pass over every
     past cycle whatever the chips said, so hiding a term moved the band and
     left the sentence directly above it quoting an average of terms no longer
     on the board – narrow the board to the 2010s and the ribbon's mean and the
     sentence's "average" stood more than five points apart on one card.
     A month with no row is a month no past term on the board reached, and
     there is nothing to compare against: the sentence stands down rather than
     inventing a peer. */
  /* The strip's own list: the sitting term plus whatever has been lifted, or –
     once the ribbon has given way – simply everything drawn. Sorted with the
     sitting term first and the rest by year, so the row reads the way the
     legend above it does. */
  const stripCycles = solo ? []
    : (banded ? shown.filter((c) => c.current || lifted.has(c.year)) : shown.slice())
        .filter((c) => c.current || hasData(c))
        .sort((a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0) || a.year - b.year);

  /* The two person/party overlays are drawn lines too, so the strip names
     them in the same pill grammar — "One Nation in 2025–26" — with the
     span derived from the actual polls, exactly the readings the line itself
     uses (Hanson's approve-minus-disapprove set, every wave's ON primary),
     never a year assumed from the term's start. Each entry is gated on the
     same condition that draws its line: Hanson whenever she is ticked and
     rated, One Nation only while the sitting term is on the board, since
     that line cannot draw without it. */
  const overlayYears = (keep) => {
    const dates = D.individualPolls.filter(keep).map((p) => p.released).sort();
    if (!dates.length) return null;
    const y0 = dates[0].slice(0, 4), y1 = dates[dates.length - 1].slice(0, 4);
    // same compression as copy-chart's spanFmt: two-digit tail inside a
    // century, full year across the boundary ("2025–26", not "2025–2026")
    const tail = y0.slice(0, 2) === y1.slice(0, 2) ? y1.slice(2) : y1;
    return y0 + (y1 === y0 ? "" : "–" + tail);
  };
  const hanYears = (hanCtl && showHan) ? overlayYears((p) =>
    p.appr && p.appr.hansonNet != null &&
    (!p.appr.metricBy || p.appr.metricBy.hanson !== "fav")) : null;
  const onpYears = (M.onp && showOnp && shown.some((c) => c.current))
    ? overlayYears((p) => p.p && p.p.onp != null) : null;
  const combYears = (M.onp && showComb && shown.some((c) => c.current))
    ? overlayYears((p) => p.p && p.p.onp != null && p.p.lnp != null) : null;

  const cur = cycles.find((c) => c.current);
  let insight = null;
  if (cur && !hidden.has(cur.year)) {
    const mNow = cur.span;
    const curVal = chg ? cur.end[M.key] - cycBase(cur, M.key) : cur.end[M.key];
    const peerRow = bandRows.find((r) => r.m === mNow);
    if (peerRow) {
      const d = curVal - peerRow.mean;
      const better = d >= 0;
      /* Leader charts compare people, so the subject is the sitting holder
         (Albanese, Taylor) and the peer is the office's past holders. The
         primary/2PP charts measure the party machine itself, so they keep
         the party name – "Labor … the average government", "the Coalition …
         the average opposition". */
      const subjParty = M.key === "net" || M.key === "oppnet" || M.key === "ppmm" ? null : (isOpp ? cur.opp : cur.gov);
      const subjLabel = M.key === "net" ? sitting(cur.pm)
        : M.key === "oppnet" ? sitting(cur.oppLead)
        : M.key === "ppmm" ? sitting(cur.pm)
        : (subjParty === "lnp" ? "the " : "") + D.PARTIES[subjParty].name;
      const peerNoun = M.key === "net" ? "prime minister"
        : M.key === "oppnet" ? "opposition leader"
        : M.key === "ppmm" ? "prime minister"
        : isOpp ? "opposition" : "government";
      /* The sentence claims a gap or a rank; bracket the raw reading straight
         after the subject so the reader never has to solve back for it.
         One decimal, shares and nets alike, as every aggregate on the site
         is, and the sign appears exactly when the basis is signed (net
         measures, or anything in change-since mode) – a figure that rounds to
         zero takes no sign, same rule the rank peers' labels follow. */
      const curMag = Math.abs(curVal).toFixed(1);
      const curSign = (chg || !M.unit) && parseFloat(curMag) !== 0 ? (curVal < 0 ? "−" : "+") : "";
      /* A 2PP that has changed contest names the rival it is now against –
         every past term's figure is against the other party of government,
         so only an unusual rival needs saying. */
      const tppEraNow = M.key === "tpp" && cur.raw.tppEras ? cur.raw.tppEras[cur.raw.tppEras.length - 1] : null;
      const rivalNote = tppEraNow && tppEraNow.rival === "alp_on" ? " against One Nation" : "";
      insight = { d: Math.abs(d), better, mNow, subjLabel, peerNoun, rank: null,
        curFmt: curSign + curMag + M.unit + rivalNote };
      /* Boundary company. A bare gap from the mean hides the shape of the
         crowd behind it: 23 points below a floor of −30 is company, 23
         below a floor of −5 is a record. When the current reading ranks
         among the first five of either end of the pooled set, say whose
         company it is keeping, named and valued on the chart's own basis.
         The crowd must be deep enough for a boundary rank to mean
         anything – five pooled peers at the least, fewer fellows beyond
         than within, so a four-name company fires only for a reading
         pinned to the edge of a double-figure field. A straddled median
         says nothing at all, and equal values flatter nobody: they
         simply do not rank. */
      const cand = peerRow.vals || [];
      if (cand.length >= 5) {
        const below = cand.filter((p) => p.v < curVal);
        const above = cand.filter((p) => p.v > curVal);
        const side = below.length <= 4 && below.length < above.length ? "low"
          : above.length <= 4 && above.length < below.length ? "high" : null;
        if (side) {
          /* A name can recur across terms (Hawke carried three, Howard
             four); qualify the repeats with their year, or two different
             terms would pretend to be one person at the boundary. */
          const counts = {};
          for (const p of cand) counts[p.who] = (counts[p.who] || 0) + 1;
          const fmtPeer = (p) => {
            const r = +p.v.toFixed(1);
            /* Signed measures (net, preferred-PM lead) and every change-
               since figure need their sign; an absolute share does not –
               "Gillard (+34%)" would read as a change number. */
            const sgn = chg || !M.unit;
            const val = (sgn && r > 0 ? "+" : sgn && r < 0 ? "\u2212" : "") +
              Math.abs(r).toFixed(1) + (M.unit || "");
            return counts[p.who] > 1 ? p.who + " (" + p.yr + ", " + val + ")"
              : p.who + " (" + val + ")";
          };
          const near = side === "low" ? below : above.slice().reverse();
          /* Every name the sentence mentions is a way INTO the term it
             names: the sentence keeps its prose form, but the names are
             buttons wired like a click on the term's legend chip, so the
             reader who learns "only Whitlam sat lower" can see Whitlam's
             line drawn at once. Rank therefore travels structured – lead,
             the formatted refs, tail – and the render interleaves the
             commas and the "and" between the buttons. */
          const refsOf = (ps) => ps.map((p) => ({ yr: p.yr, label: fmtPeer(p) }));
          /* The company this sentence names is readings from past terms,
             so it runs past tense – "Only … sat lower", "were Gillard and
             Albanese" – while the lead sentence keeps the present ("sits N
             below"): the sitting term's gap is the live fact. */
          insight.rank = near.length
            ? { lead: "Only ", refs: refsOf(near),
                tail: " sat " +
                      (side === "low" ? "lower" : "higher") + " at this point." }
            : { lead: "The second and third " + (side === "low" ? "lowest" : "highest") +
                      " at this point were ",
                refs: refsOf(side === "low" ? cand.slice(0, 2) : cand.slice(-2).reverse()),
                tail: "." };
        }
      }
    }
  }

  /* The redesign draws the same series, band and readings in its own frame:
     a chart title over the plot, the sitting term's figure written at "Now"
     against the band's average, and the tab's controls kept once, above. */
  if (window.AP.rd) return (
    <RdCycleChart M={M} chg={chg} built={built} bandAreas={bandAreas} bandRows={bandRows} scatter={scatter}
      events={rdEvents || cycleEvents} badged={!!rdEvents} domain={domain} ticks={ticks} cur={cur} hidden={hidden} liftedN={lifted.size} narrow={narrow} half={!!rdHalf}
      hanCtl={hanCtl} showHan={showHan} setHan={setHan} showOnp={showOnp} setOnp={setOnp} showComb={showComb} setComb={setComb} tipCycle={tipCycle}
      banded={banded} bandN={bandN} isOpp={isOpp} terms={shown.filter(hasData).map((c) => c.year)} outcomeShown={outcomeShown} rings={ringTerms}
      evtOut={evtOut} onEvtOut={onEvtOut} />
  );
  return (
    <section className="card cycle-card">
      <div className="card-head cycle-head">
        <div>
          <h2 className="card-title">{M.key === "net" || M.key === "oppnet" ? (
            <>{M.title.replace("net approval", "")}
              <button type="button" className="hi-term"
                      title="What the approval question asks"
                      onClick={() => window.AP.openTerm &&
                        window.AP.openTerm("approval", M.title)}>net approval</button></>
          ) : M.title}</h2>
          <p className="card-sub">{cardSub}</p>
          {/* The board sits under the card it governs, on every card. One
              shared strip at the top of the tab could only serve the first
              chart: the other five are a scroll away from it, and a reader
              who has scrolled to the 2PP card to ask "what did Howard do
              here" had to climb back up to say so. Each copy reads the same
              state and reports its OWN band - a term that never held this
              measure takes no seat in this chart's fan, so the key beside the
              button is true of the chart under it rather than of the tab. */}
          <CycleLegend cycles={cycles} hidden={hidden} lifted={lifted} hi={hi} setHi={setHi}
                       chipClick={chipClick} toggle={toggle} showAll={showAll} hideAll={hideAll}
                       showOutcome={showOutcome} outcomeShown={outcomeShown} shapes={shapes}
                       banded={banded} hasData={hasData} />
          {hanCtl && (
            <label className={"pg-check cyc-han" + (showHan ? " on" : "")}
                   title={"Pauline Hanson, on the same approve-minus-disapprove basis. " +
                          "Rated in the current term only, from " + hanFrom + " – no past cycle asked about her, " +
                          "and favourability ratings are left out, so the line is short."}>
              <input type="checkbox" checked={!!showHan}
                     onChange={(e) => setHan(e.target.checked)} />
              Pauline Hanson this term
            </label>
          )}
          {M.onp && (
            <label className={"pg-check cyc-comb" + (showComb ? " on" : "")}
                   title={"The Coalition's and One Nation's first-preference votes summed, " +
                          "drawn as one dotted line over the current term only. The parties' " +
                          "past terms are left off – they crowd the chart without adding context."}>
              <input type="checkbox" checked={!!showComb}
                     onChange={(e) => setComb(e.target.checked)} />
              Combine L/NP and ON
            </label>
          )}
          {M.onp && (
            <label className={"pg-check cyc-onp" + (showOnp ? " on" : "")}
                   title={"One Nation first-preference support, drawn as one dotted line " +
                          "over the current term only. The party's past terms are left off – " +
                          "they crowd the chart without adding context."}>
              <input type="checkbox" checked={!!showOnp}
                     onChange={(e) => setOnp(e.target.checked)} />
              One Nation this term
            </label>
          )}
        </div>
        {insight && (() => {
          /* Prose, not a table cell: a gap of exactly nine points reads as
             "9 points", not "9.0 points", and the sign is dropped because the
             "above"/"below" that follows already carries the direction
             (M.fmt keeps its decimal for the chart's tooltips). */
          const shown = M.fmt(insight.d).replace(/^[+−-]/, "").replace(/\.0+$/, "");
          /* A gap that ROUNDS AWAY has to change the sentence, not just the
             number: "sits 0 above the average" states a difference and denies
             it in the same breath. Tested on the rendered string rather than
             on d, because rounding is what the reader sees – 0.4 points prints
             as 0, and "in line with" is what 0.4 points means. */
          const level = parseFloat(shown) === 0;
          /* The rank tail's names are clickable terms: same click the
             chip would take – a hidden term comes back onto the board, a
             boarded one is lifted out of the band as its own line. The
             button resets to the sentence's type, so the sentence keeps
             one typography and only the faint mention underline marks the
             affordance. */
          const rankJsx = insight.rank && <>
            {" "}{insight.rank.lead}
            {insight.rank.refs.map((r, i, a) => (
              <React.Fragment key={r.yr}>
                {i > 0 && (i === a.length - 1 ? (a.length > 2 ? ", and " : " and ") : ", ")}
                <button type="button" className="ci-peer"
                        title={hidden.has(r.yr)
                          ? "Put the " + r.yr + " term back on the chart"
                          : "Draw the " + r.yr + " term's own line"}
                        onClick={() => chipClick(r.yr)}>{r.label}</button>
              </React.Fragment>
            ))}
            {insight.rank.tail}
          </>;
          if (level) return (
            <p className="cycle-insight">
              {cycMonthLabel(insight.mNow)}, {insight.subjLabel}{" "}
              ({insight.curFmt}) is{" "}
              <span className="ci-delta level">in line with</span>{" "}
              the average {insight.peerNoun} at this point.{rankJsx}
            </p>
          );
          /* The gap between two shares is a difference in POINTS, never a
             percent: Labor on 26.8% against an average of 41.3% sits 14.5
             points below it, not 14.5% below (that would be 6 points). So
             every measure takes the word, shares and net ratings alike –
             "point" singularised for a one-point gap. */
          return (
            <p className="cycle-insight">
              {cycMonthLabel(insight.mNow)}, {insight.subjLabel}{" "}
              ({insight.curFmt}) sits{" "}
              <span className={"ci-delta " + (insight.better ? "pos" : "neg")}>
                {shown}{parseFloat(shown) === 1 ? " point" : " points"}
              </span>{" "}
              {insight.better ? "above" : "below"} the average {insight.peerNoun} at this point.{rankJsx}
            </p>
          );
        })()}
      </div>
      {/* What this chart is drawing, named for this chart. Absent on a solo
          board, where the readouts already carry the leader and there is no
          second term to tell it apart from – unless a ticked overlay still
          needs naming, which it does however thin the board is. The hover
          preview is deliberately NOT listed: a strip that rewrote itself as
          the pointer crossed the legend would be a flicker, not a caption. */}
      {(stripCycles.length > 0 || hanYears || onpYears) && (
        <div className="cyc-drawn">
          <span className="cyc-drawn-label">Drawn here</span>
          {stripCycles.map((c) => (
            <span key={c.year} className={"cyc-drawn-item" + (lifted.has(c.year) ? "" : " fixed")}
                  style={{ "--cyc": colorOf(c) }}>
              <span className="cyc-drawn-rule" aria-hidden="true"></span>
              <span className="cyc-drawn-year">{c.year}</span>
              <span className="cyc-drawn-who">{cycHolders(c, M)}</span>
              {/* The ✕ here means one thing only: put this term back in the
                  band. So it is offered on exactly the terms that were lifted
                  out of it – never on the sitting term, which was never in the
                  band, and never on a term drawn only because the board is too
                  thin for a band at all. Both of those are removed from the
                  legend instead, and a ✕ that did nothing would be worse than
                  no ✕ at all. */}
              {lifted.has(c.year) && !c.current && (
                <button type="button" className="cyc-drawn-x"
                        title={"Return " + c.year + " to the band"}
                        aria-label={"Return " + c.year + " to the band"}
                        onClick={() => unlift(c.year)}>×</button>
              )}
            </span>
          ))}
          {/* No ✕ and no year-pill: an overlay is not a term membership, so
              the rule wears the overlay's own party colour, the name leads,
              and it leaves the strip the way it came in – via its tickbox
              under the chart title. */}
          {hanYears && (
            <span className="cyc-drawn-item fixed" style={{ "--cyc": HAN_COLOR }}>
              <span className="cyc-drawn-rule" aria-hidden="true"></span>
              <span className="cyc-drawn-who">{"Pauline Hanson in " + hanYears}</span>
            </span>
          )}
          {onpYears && (
            <span className="cyc-drawn-item fixed" style={{ "--cyc": HAN_COLOR }}>
              <span className="cyc-drawn-rule" aria-hidden="true"></span>
              <span className="cyc-drawn-who">{"One Nation in " + onpYears}</span>
            </span>
          )}
          {combYears && (
            <span className="cyc-drawn-item fixed" style={{ "--cyc": "var(--ink-2)" }}>
              <span className="cyc-drawn-rule" aria-hidden="true"></span>
              <span className="cyc-drawn-who">{"L/NP + One Nation in " + combYears}</span>
            </span>
          )}
        </div>
      )}
      <TrendChart
        key={"cyc-" + M.key + "-" + mode}
        height={narrow ? 500 : 300} xDomain={CYC_XDOMAIN} yDomain={domain} yTicks={ticks}
        unit={M.unit} axisFont={narrow ? 28 : 20}
        pad={{ l: 56, r: 44, t: 16, b: 40 }}
        xTicks={CYC_XTICKS} refLines={refLines}
        series={built} spine={CYC_SPINE} scatter={scatter} events={cycleEvents}
        areas={bandAreas || undefined}
        tooltipTitle={(i) => cycMonthLabel(CYC_SPINE[i].x)
                             + (tipCycle ? " – " + cycMonthOf(tipCycle.eDate, CYC_SPINE[i].x) : "")}
        fmt={M.fmt}
      />
      {/* one solo term in the frame: how thick its newspaper record is, when the
          Trove harvest reaches it (cycleSource sidecar; absent for uncovered
          terms and before the sidecar resolves, so nothing paints early).
          M-keyed so it appears once — under the primary vote panel — instead
          of repeating identical text under every measure's chart. */}
      {solo && M.key === "primary" && ((D.cycleSource || {})[solo.year] || {}).trove && (() => {
        const t = (D.cycleSource || {})[solo.year].trove;
        return (
          <p className="cycle-insight">
            Newspapers mentioned a poll in {t.articles.toLocaleString()} articles over this term
            ({t.pollArticles.toLocaleString()} poll reports) —{" "}
            <a href={"/archives/trove/#y" + solo.year}>Trove newspaper archive</a>.
          </p>
        );
      })()}
      {/* The basis note. Only the 2PP card carries one, because only the 2PP
          has a basis: a primary vote is counted, not allocated. It says the
          two things a reader comparing this tab against the hero needs and
          cannot otherwise get — why the oldest terms are a different kind of
          figure from the rest, and why the sitting line is drawn on the basis
          the headline does NOT quote. */}
      {M.note && <p className="cycle-basis">{M.note}</p>}
      {M.noteMore && <HowTo cls="cycle-basis" paras={M.noteMore} />}
    </section>
  );
}

/* ---- the board ---------------------------------------------------------
   Thirty-two federal terms, three states each, and until now thirty-two pills
   standing open on the page: four rows deep in a desktop column and eleven on
   a phone. Half a screen of chrome whose usual job was to say "all of them
   are on" - and at that size the one thing it could not do at a glance was
   tell you which ones were.

   So it makes the turn the archive's filter bar made. The CONTROL folds into
   one button that says what it is holding, and the board opens underneath it.
   Nothing in it is given up: the two questions each term answers are the same
   two controls in the same order, the hover preview still runs every chart
   below, and the outcome cuts - which used to be a single button whose label
   flipped, so returned and ousted could never be read as a pair - are four
   named shortcuts, all four visible.

   The KEY does not go with the pills, because the pills were never where it
   lived: every chart already carries its own "Drawn here" strip, which names
   the holder THAT measure follows (the 2013 line is Shorten on an opposition
   chart) and draws its rule in the colour the line is actually in. One shared
   row of prime ministers above six charts could do neither. */
function CycleLegend({ cycles, hidden, lifted, hi, setHi, chipClick, toggle, showAll, hideAll,
                      showOutcome, outcomeShown, shapes, banded, hasData }) {
  const [pop, setPop] = useState(null);
  /* `hi` is cleared by PastCyclesView, not here: there are six of these
     strips, and a per-strip dismiss meant a tap inside one fired the other
     five's "you tapped outside me" and put the highlight straight back out. */

  const total = cycles.length;
  const onBoard = total - hidden.size;
  /* LINES ON THE CHART, which is not the same as terms the reader lifted: the
     sitting term is always drawn and is in no band, so with 1996 lifted the
     chart carries two lines and the button used to say "1 drawn". Once the
     ribbon has given way every shown term draws its own line instead, and the
     count is simply the board. */
  const cur = cycles.find((c) => c.current);
  const drawnN = banded
    ? lifted.size + (cur && !hidden.has(cur.year) ? 1 : 0)
    : onBoard;
  /* The button has to earn the room the pills were spending, so at rest it
     carries the sweep they showed simply by existing - "32 terms since 1943"
     is a row of years in one line. The moment the reader has cut the board or
     drawn a line it says THAT instead: the flourish is the first thing to go,
     because a control that is doing something should say what. */
  const summary = (hidden.size ? onBoard + " of " + total + " terms"
                   : lifted.size ? total + " terms"
                   : (() => {
                       /* terms that hold this measure: preferred PM starts in
                          1984, and "32 terms since 1943" above a subtitle
                          saying "since 1984" contradicted it */
                       const withData = hasData ? cycles.filter((c) => c.current || hasData(c)) : cycles;
                       return withData.length + " terms since " + withData[0].year;
                     })())
                  + (lifted.size ? ", " + drawnN + " drawn" : "");

  /* The board cut by what each government did at its own election - the
     comparison the tab exists for, and one nobody can assemble by eye from
     thirty-two rows. It used to be one button offering the set you were NOT
     looking at, so the two cuts could never be compared as choices and the
     way back to everything was a second control that only existed once you
     had used the first. Four shortcuts instead, and which one is in effect is
     DERIVED (`outcomeShown` already was), so a board picked apart by hand
     simply lights none of them. */
  const OUTCOME_NOTE = " at the election that ended it. The sitting term has not"
                     + " faced its election, so it is in neither set.";
  const QUICK = [
    { id: "all", label: "All", run: showAll, title: "Every term on the board" },
    { id: "none", label: "None", run: hideAll,
      title: "Clear the board – no term left in the band, the mean, or the download" },
    { id: "returned", label: "Returned", run: () => showOutcome("returned"),
      title: "Only terms whose government was returned" + OUTCOME_NOTE },
    { id: "ousted", label: "Ousted", run: () => showOutcome("ousted"),
      title: "Only terms whose government was ousted" + OUTCOME_NOTE },
  ];
  const quick = hidden.size === 0 ? "all" : hidden.size === total ? "none" : outcomeShown;

  return (
    <div className={"cyc-legend" + (banded ? " banded" : "")}
         onMouseLeave={() => setHi(null)}>
      <div className="cyc-legend-bar">
        <FilterPop id="board" label="Cycles" summary={summary} open={pop} setOpen={setPop} inline
                   on={hidden.size > 0 || lifted.size > 0}>
          <div className="ap-pop-head">
            <span>On the board</span>
            <div className="pop-quick" role="group" aria-label="Board shortcuts">
              {QUICK.map((q) => (
                <button key={q.id} type="button" title={q.title} aria-pressed={quick === q.id}
                        className={"pop-quick-opt" + (quick === q.id ? " active" : "")}
                        onClick={q.run}>{q.label}</button>
              ))}
            </div>
          </div>
          <div className="cyc-board" role="group" aria-label="Federal terms">
            {cycles.map((c) => {
              const off = hidden.has(c.year);
              /* Two states, not one, and they answer different questions: whether
                 the term is on the board at all (in the band, the mean and the
                 download) and whether it is DRAWN as its own line over the band.
                 The sitting term is always drawn and so is never "lifted" - it has
                 no band to be lifted out of. */
              const lift = lifted.has(c.year) && !off;
              const drawn = lift || c.current;
              /* A term that changed PM names both of them: "2007 Rudd" alone says
                 Gillard never governed. netEras lists the officeholders in order,
                 so a term that kept one PM keeps its single lead. */
              const pmNames = c.raw.netEras && c.raw.netEras.length > 1
                ? c.raw.netEras.map((e) => e.name).join("–")
                : c.lead;
              const label = c.year + " " + pmNames;
              return (
                /* The row is a WRAPPER, not a button: it carries two controls and
                   a button may not contain a button. The row's own chrome - the
                   tint that says which state it is in - stays here so the pair
                   still reads as one object. */
                <span key={c.year}
                      className={"cyc-row" + (off ? " off" : "") + (c.current ? " current" : "")
                                 + (lift ? " lifted" : "") + (drawn ? " drawn" : "")}
                      /* --cyc paints the row's tint; --cyc-text is the same party
                         at the text threshold, for the "now" badge */
                      style={{ "--cyc": c.color, "--cyc-text": inkOf(c.color) }}
                      onMouseEnter={() => setHi(c.year)}>
                  <button type="button" className="cyc-main"
                          aria-pressed={drawn}
                          aria-label={off ? label + " – off the board, put it back"
                                    : c.current ? label + " – the sitting term, always drawn"
                                    : lift ? label + " – drawn as its own line, return it to the band"
                                    : label + " – pooled into the band, draw its own line"}
                          onFocus={() => setHi(c.year)}
                          onClick={() => chipClick(c.year)}>
                    {/* the swatch takes the same shape as the term's dots, or the
                        cloud under two same-coloured lines is undecodable. Its FILL
                        is the state: filled means there is a line of this colour on
                        the chart, hollow means the term is in the band instead. */}
                    <span className={"cyc-swatch" + (shapes && shapes[c.year] && shapes[c.year] !== "circle"
                                                     ? " sw-" + shapes[c.year] : "")}></span>
                    <span className="cyc-year">{c.year}</span>
                    <span className="cyc-lead">{pmNames}</span>
                    {c.current && <span className="cyc-now">Now</span>}
                  </button>
                  <button type="button" className="cyc-x"
                          title={off ? "Put " + c.year + " back on the board"
                                     : "Take " + c.year + " off the board – out of the band, the mean, and the download"}
                          aria-label={off ? "Put " + label + " back on the board"
                                          : "Take " + label + " off the board"}
                          onClick={() => toggle(c.year)}>{off ? "+" : "×"}</button>
                </span>
              );
            })}
          </div>
          {/* The two controls, explained where they are. This used to be a
              sentence in the lede, two hundred pixels above the chips it was
              about. */}
          <p className="ap-pop-foot">
            Click a term to draw its own line over the band, and again to put it
            back. The × takes it off the board altogether – out of the band, the
            mean, and the download.
          </p>
        </FilterPop>
        {/* A caption, not a control: the band is derived from the board, so it
            has no term of its own to toggle and rides beside the button with the
            two band tints and the mean's dash for a key. */}
        {banded && (
          <div className="cyc-band-note" aria-hidden="true">
            <svg className="cyc-band-key" viewBox="0 0 30 12">
              {/* the same two classes the chart's fills wear, so the key is not a
                  hand-matched approximation that drifts when the band is retuned
                  - or sits at light-theme weights on a dark page */}
              <rect className="cyc-band lo" x="4" y="0" width="22" height="12" fill="var(--cyc-fill)" />
              <rect className="cyc-band hi" x="4" y="2.5" width="22" height="7" fill="var(--cyc-fill)" />
              <line x1="4" y1="6" x2="26" y2="6" stroke="var(--ink-2)" strokeWidth="1.9" strokeDasharray="2 3.4" opacity="0.85" />
            </svg>
            <span>Past terms: mean of the set, middle half, and middle 80%</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---- Past-cycles download ---------------------------------------------
   The charts here are monthly aggregates of polls taken up to sixteen years
   ago; this is the file of readings underneath them. Keyed by CYCLE year –
   the election that STARTED the term, which is what the legend calls each
   line. That matters: internally the voting-intention rows are stored under
   the election that ENDED the term, so exporting the storage keys would
   misalign the two halves by a full parliament. */

/* One label for a row that can carry two or three leaders on two different
   questions. Collapses to the plain metric name when they agree, which is the
   usual case, and names the exception when they do not. */
function apprMetricLabel(a) {
  const by = a.metricBy || {};
  const parts = [];
  if (a.albNet != null) parts.push(["Albanese", by.alb]);
  if (a.taylorNet != null) parts.push(["opposition leader", by.taylor]);
  if (a.hansonNet != null) parts.push(["Hanson", by.hanson]);
  const name = (m) => (m === "fav" ? "net favourability" : "net approval");
  if (!parts.length) return null;
  const kinds = new Set(parts.map(([, m]) => m));
  if (kinds.size === 1) return name(parts[0][1]);
  return parts.map(([who, m]) => who + ": " + name(m)).join("; ");
}

function cycleSourceRows(cycles, D) {
  /* month-placeholder eras ride the file verbatim in `date_approx`: the
     mirror dated those waves only to their month (the 15th is a placeholder,
     never a fieldwork day), so "month" here says the day is conventional.
     Rows dated for real carry nothing. */
  const rows = [[
    "cycle", "series", "date", "date_approx", "months_since_election", "pollster",
    "primary_alp", "primary_lnp", "primary_grn", "primary_onp", "primary_oth",
    "tpp_alp", "tpp_lnp", "pm_net", "opp_leader_net", "hanson_net", "leader_metric",
    "pm_preferred", "opp_leader_preferred",
    // the figure the 2PP chart draws: primaries at the opening election's
    // flows, against the contest named (the sitting term follows its rival)
    "implied_tpp_alp", "implied_tpp_contest",
    /* what each voting-intention row's shares are of (2026-11-20), at the end
       so a reader parsing by position keeps every older column where it was:
       the DLP's and Democrats' own lanes (1955–87 Morgan printed them apart,
       so without them those rows read short of 100); the undecided share
       left unprinted in the base, where the data declares one – with it the
       row adds to 100; and a note wherever the shares are of all respondents
       or don't add to 100, saying why. A blank note on a row that adds up
       means the shares are of those who named a party. source_note and
       source_url preserve the archived historical report and its basis;
       und_basis=raw means primary_undecided is read with raw, not the
       canonical allocated primaries, which can themselves total 100. */
    "primary_dlp", "primary_dem", "primary_undecided", "primary_note",
    "source_note", "source_url", "und_basis",
  ]];
  const pastNote = (p, src) => {
    if (p.firm === "Election") return null;
    const declared = src.notes && src.notes[p.firm];
    if (p.und != null) return p.sourceNote || declared || "Undecided respondents are in the base but not printed; primary_undecided is the rest of 100.";
    if (p.sum != null) return declared || `The shares add to ${p.sum} in the source, which doesn't say why.`;
    return null;
  };
  const curNote = (p) => p.sumNote
    || (p.undIn != null ? "Undecided respondents are in the base: these shares are of all respondents, and primary_undecided is the printed undecided share (the row adds to 100 with it)." : null);
  /* Preferred PM is its own series rather than two more columns on the
     leader-rating row: it is a different question, asked of the same wave,
     and one row per question is what lets a reader filter the file by
     `series` and get a clean set. Shares only - the uncommitted remainder is
     the rest of 100 and is not stored either side of the split.
     The opposition leader's key inside a ppm set is that leader's own name
     ("ley" before the February 2026 handover, "taylor" after), so it is found
     by elimination rather than looked up. */
  const ppmOpp = (s) => {
    const k = Object.keys(s).find((x) => x !== "alb" && x !== "hanson" && x !== "unc");
    return k ? s[k] : null;
  };
  const mainPpm = (p) => p.ppm || (p.ppmSets && p.ppmSets[0]) || null;
  const byYear = new Map(cycles.map((c) => [c.year, c]));
  Object.entries(D.cycleSource || {}).forEach(([year, src]) => {
    const c = byYear.get(Number(year));
    if (!c) return;
    src.polls.forEach((p) => rows.push([
      year, "voting_intention", p.date, p.dateApprox ?? null, p.m, p.firm,
      p.alp, p.lnp, p.grn, p.onp, p.oth, p.tpp_alp, p.tpp_lnp, null, null, null, null,
      null, null, p.imp_alp ?? null, p.imp_alp != null ? "ALP v L/NP" : null,
      p.dlp ?? null, p.dem ?? null, p.und ?? null, pastNote(p, src),
      p.sourceNote ?? null, p.url ?? null, p.undBasis ?? null,
    ]));
    src.approval.forEach((a) => {
      if (a.pmNet != null || a.oppNet != null) rows.push([
        year, "leader_rating", a.date, null, a.m, a.firm,
        null, null, null, null, null, null, null, a.pmNet, a.oppNet, null,
        a.metric === "fav" ? "net favourability" : "net approval", null, null,
      ]);
      if (a.pmPpm != null || a.oppPpm != null) rows.push([
        year, "preferred_pm", a.date, null, a.m, a.firm,
        null, null, null, null, null, null, null, null, null, null, null,
        a.pmPpm ?? null, a.oppPpm ?? null,
      ]);
    });
  });
  /* The current cycle's source rows are individualPolls, already in the payload
     – read them from there rather than shipping a second copy. */
  const cur = cycles.find((c) => c.current);
  if (cur) {
    const eDate = Date.parse(cur.eDate);
    const mo = (iso) => Math.round(((Date.parse(iso) - eDate) / 86400000 / 30.436875) * 10) / 10;
    D.individualPolls.forEach((p) => {
      const onRival = rivalOfMonth(D, p.ym) === "alp_on";
      const imp = onRival ? p.alpOnImp : p.alpImp;
      rows.push([cur.year, "voting_intention", p.released, null, mo(p.released), p.pollster,
        p.p.alp, p.p.lnp, p.p.grn, p.p.onp, p.p.oth, p.alp, p.lnp, null, null, null, null,
        null, null, imp ?? null, imp != null ? (onRival ? "ALP v ON" : "ALP v L/NP") : null,
        null, null, p.undIn ?? null, curNote(p)]);
      /* The MAIN contest only. A wave may also publish a two-way where the
         headline is three-way, and those are separate measures that would be
         nonsense stacked in one column - they stay in the payload for the
         charts that keep them apart. */
      const mp = mainPpm(p);
      if (mp) rows.push([cur.year, "preferred_pm", p.released, null, mo(p.released), p.pollster,
        null, null, null, null, null, null, null, null, null, null, null,
        mp.alb ?? null, ppmOpp(mp)]);
      const a = p.appr;
      if (a && (a.albNet != null || a.taylorNet != null || a.hansonNet != null))
        rows.push([cur.year, "leader_rating", p.released, null, mo(p.released), p.pollster,
          null, null, null, null, null, null, null, a.albNet, a.taylorNet, a.hansonNet ?? null,
          /* buildAppr reports a metric PER LEADER (metricBy), never a single
             row-level one – a house can ask approval about the PM and
             favourability about Hanson in the same wave. This column read a
             non-existent a.metric and so labelled every row "net approval",
             including the favourability rows the charts deliberately exclude.
             Name the leaders separately where they disagree. */
          apprMetricLabel(a), null, null]);
    });
  }
  // rows that carry no 2PP (ratings, preferred PM) end short of the implied
  // columns; pad them so every row has the header's width
  const width = rows[0].length;
  rows.forEach((r) => { while (r.length < width) r.push(null); });
  return rows.slice(0, 1).concat(
    rows.slice(1).sort((x, y) => (x[0] - y[0]) || String(x[2]).localeCompare(String(y[2]))));
}

/* ---- How the final polls have done ------------------------------------------
   Everywhere else the page can only describe how far the polls disagree with
   EACH OTHER. Twenty-four past elections are the one place a poll can be checked
   against the thing it was estimating, so this is the only honest answer to
   "should I believe the number at the top of this page".
   Pre-1993 rows score Morgan's implied last-election-flows 2PP (FLOW_ERAS),
   not a published TPP — single-house era, so the miss folds together poll
   error and the flow constants' own drift.

   The measure is one poll per house - its last with a 2PP inside the window -
   equally weighted, because what matters is how many separate attempts missed
   the same way, not how many people each rang. */
function AccuracyPanel() {
  const { D } = window.AP;
  const A = D.accuracy;
  /* The dots used to carry a title="" – the browser's own tooltip, which
     arrives a second late, in a font that appears nowhere else on the page,
     and cannot say "+1.2" in the colour that means Labor. Every other hover
     on this page is the chart readout, so these dots get it too. Declared
     above the early return: a hook that runs only on some renders is a hook
     React cannot keep in order. */
  const [hov, setHov] = useState(null);
  /* Houses that missed by the SAME amount are drawn on top of one another, so
     the row shows one dot where there are four - 2025 has four houses all out
     by exactly 2.2, and every election here has at least one exact tie.
     Magnifying the scale cannot pull those apart: they are not near each
     other, they are identical. A second axis can, so this steps each
     colliding dot into a lane of its own and leaves its place on the scale
     exactly where it was - the shared scale is the point of the panel. */
  const [spread, setSpread] = useState(false);
  /* The scoring basis: the two-party figure each house printed (what the
     pollsters said), or their primaries re-read through the previous
     election's flows (what their votes implied – every final poll on the one
     table, so a respondent-flows house and a last-election-flows house can be
     compared like for like). A local toggle of the redesign panel; the classic
     branch never renders the control, so "pub" is all it ever shows. */
  const [basis, setBasis] = useState("pub");
  /* Whether two dots collide is a question in PIXELS, not in points: the same
     0.1 gap is 8px of track on a desktop and under 2px on a phone. So the
     track is measured rather than assumed, and the lanes re-pack when it
     changes. */
  const rowsRef = useRef(null);
  const [trackW, setTrackW] = useState(0);
  React.useEffect(() => {
    const el = rowsRef.current && rowsRef.current.querySelector(".acc-track");
    if (!el || typeof ResizeObserver === "undefined") return;
    // 0 = a parked (hidden) tab, not a zero track: keep the lanes as packed
    const measure = () => { if (el.clientWidth) setTrackW(el.clientWidth); };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    // a skipped section's track is measured by the observer on approach (cvSkipped)
    if (!cvSkipped(el)) measure();
    return () => ro.disconnect();
  }, []);
  /* These dots are read by tapping them, and a tap has no leave event - so a
     readout opened on a phone stayed on the row until another dot replaced
     it. The next gesture outside the rows puts it away. */
  window.useDismissOutside(rowsRef, !!hov, () => setHov(null));
  if (!A || !A.cycles.length) return null;
  const SPAN = 5;                                   // points either side of the result
  const pct = (err) => 50 + (Math.max(-SPAN, Math.min(SPAN, err)) / SPAN) * 50;
  const LANE_SEP = 20;            // px of track a dot needs to keep a lane to itself
  const LANE_H = 20;              // px between lane centres once they are separated
  /* Greedy packing, left to right: a dot takes the first lane whose last dot
     is far enough away, so a row only grows by as many lanes as it must.
     Lanes alternate above and below the centre line, which keeps the row
     balanced around the average dot rather than drifting downwards. */
  const laneOffset = (i) => (i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * LANE_H);
  const lanesFor = (houses, errF = (h) => h.err) => {
    const lane = {};
    if (!trackW) { houses.forEach((h) => { lane[h.firm] = 0; }); return { lane, n: 1 }; }
    const pts = houses.map((h) => ({ firm: h.firm, x: (pct(errF(h)) / 100) * trackW }))
                      .sort((a, b) => a.x - b.x);
    const last = [];
    for (const p of pts) {
      let i = 0;
      while (i < last.length && p.x - last[i] < LANE_SEP) i++;
      last[i] = p.x;
      lane[p.firm] = i;
    }
    return { lane, n: Math.max(1, last.length) };
  };
  /* How many dots are hidden behind another at this very moment - the number
     the reader cannot see, and the whole reason the control is offered. */
  // A primary-only cycle has primary figures, not a zero two-party miss.
  const scoredCycles = A.cycles.filter((c) => c.err != null);
  const stacked = scoredCycles.reduce((n, c) => {
    const seen = {};
    return n + c.houses.filter((h) => {
      const k = h.err.toFixed(2); const had = seen[k]; seen[k] = 1; return had;
    }).length;
  }, 0);
  const col = (err) => (err > 0 ? "var(--alp)" : "var(--lnp)");
  const oneSided = [...scoredCycles].filter((c) => c.sameSide).sort((a, b) => a.year - b.year);
  const numWord = (n) => ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] ?? String(n);
  const listJoin = (a) => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + (a.length > 2 ? ", and " : " and ") + a[a.length - 1];

  const TIP_W = 184;                                // matches .acc-tip's width
  const sgn = (v) => (v > 0 ? "+" : "") + v.toFixed(1);
  const lean = (err) => (err > 0 ? "Labor overstated" :
                         err < 0 ? "Labor understated" : "Exactly on the result");
  const fmtDay = cycLongDay;
  /* Clamp to the dot's OWN track, the way the chart clamps its readout to the
     plot: a house four points out sits against the rail, and an unclamped
     panel would hang over the error column beside it. The flip is for the
     first row only, whose upward readout would otherwise leave the card. */
  const open = (e, raw, tip) => {
    const w = (e.currentTarget.parentElement || {}).clientWidth || 1;
    const half = (Math.min(TIP_W, w) / 2 / w) * 100;
    setHov({ ...tip, left: Math.min(100 - half, Math.max(half, raw)) });
  };
  const close = () => setHov(null);
  const bothWays = oneSided.length > 1
    && oneSided.some((c) => c.err > 0) && oneSided.some((c) => c.err < 0);
  /* Recency order, most recent first, in two blocks: the elections a reader
     remembers voting in get their own labelled run up top, and the longer
     historical record continues below. Splitting on position, never on year,
     so a newly added election slides in without touching this panel. */
  const byRecency = [...scoredCycles].sort((a, b) => b.year - a.year);
  const recent = byRecency.slice(0, 5);
  const earlier = byRecency.slice(5);

  if (window.AP.rd) {
    /* the redesign: the same rows, lanes and readouts, with the finding
       written out and the pollsters ranked closest first */
    const nw = (n) => ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
                       "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"][n] ?? String(n);
    /* Every pick below runs through these, so the basis toggle never forks
       the render – era rows carry identical bases, so the ?? fallbacks only
       guard the (today impossible) null imp cell. */
    const imp = basis === "imp";
    const alpOf = (h) => imp ? (h.alp2ppImp ?? h.alp2pp) : h.alp2pp;
    const errOf = (h) => imp ? (h.errImp ?? h.err) : h.err;
    /* the modelled waves of gen-data's ACC_EXCLUDED never reach c.houses –
       they are excluded over there, where the count happens, so this panel
       needs no filter of its own */
    const hh = (c) => imp ? c.houses.filter((h) => h.errImp != null) : c.houses;
    const cMean = (c) => imp ? (c.meanImp ?? c.mean) : c.mean;
    const cErr = (c) => imp ? (c.errImp ?? c.err) : c.err;
    const cSide = (c) => imp ? c.sameSideImp : c.sameSide;
    const firmsSrc = imp ? (A.firmsImp || A.firms) : A.firms;
    const meanAbsX = imp && A.meanAbsImp != null ? A.meanAbsImp : A.meanAbs;
    const stackedX = scoredCycles.reduce((n, c) => {
      const seen = {};
      return n + hh(c).filter((h) => { const k = errOf(h).toFixed(2); const had = seen[k]; seen[k] = 1; return had; }).length;
    }, 0);
    const oneSidedX = [...scoredCycles].filter((c) => cSide(c)).sort((a, b) => a.year - b.year);
    const bothWaysX = oneSidedX.length > 1
      && oneSidedX.some((c) => cErr(c) > 0) && oneSidedX.some((c) => cErr(c) < 0);
    const last = byRecency[0];
    const opp = last && cSide(last) ? byRecency.slice(1).find((c) => cSide(c) && Math.sign(cErr(c)) !== Math.sign(cErr(last))) : null;
    const head = "The final polls have missed the result by " + meanAbsX.toFixed(1) + " points on average" + (imp ? " on the flows of the last election" : "") + (bothWaysX ? ", and not always the same way" : "");
    let dek = "";
    if (last && cSide(last)) dek += "In " + last.year + " all " + nw(hh(last).length) + " pollsters " + (cErr(last) < 0 ? "understated" : "overstated") + " Labor, by " + Math.abs(cErr(last)).toFixed(1) + " points on average";
    if (opp) dek += "; in " + opp.year + " all " + nw(hh(opp).length) + " " + (cErr(opp) < 0 ? "understated" : "overstated") + " it";
    if (dek) dek += ".";
    if (bothWaysX) dek += (dek ? " " : "") + "Because misses run both ways, what carries over to today’s figures is their size, not their direction.";
    const firms = firmsSrc.filter((f) => f.n > 1).slice().sort((a, b) => a.meanAbs - b.meanAbs);
    const longest = firmsSrc.slice().sort((a, b) => b.n - a.n);
    const fHead = firms.length >= 3 ? firms[0].firm + " and " + firms[1].firm + " have come closest; " + firms[firms.length - 1].firm + " has missed by most" : "How each pollster has done";
    const fDek = (imp
      ? "Average miss ignoring direction, closest first – with every final poll re-scored on its primaries through the previous election’s preference flows, not the two-party figure it printed – for pollsters with more than one election to judge on."
      : "Average miss ignoring direction, closest first, for pollsters with more than one election to judge on.")
      + " A pollster only counts against the elections it published a final poll for"
      + (longest[0] && longest[1] && longest[0].n >= 1.5 * longest[1].n ? ", and " + longest[0].firm + "’s " + nw(longest[0].n) + " are the longest record by far." : ".");
    /* the summary beneath the basis chips: four figures in the pollster
       board's idiom (the miss, how often a poll had the wrong side ahead,
       the closest and furthest elections), then the last election's
       pollsters over their whole record on the measures the board below
       does not carry – lean and wrong-side calls. Best and worst only rank
       elections with more than one pollster: a lone Morgan poll exactly on
       the 1972 result is luck, not a field that did well. Every figure
       derives from the basis-selected rows, so the chips move all of it. */
    const allH = byRecency.flatMap((c) => hh(c).map((h) => ({ c, h })));
    const hiN = allH.filter(({ h }) => errOf(h) > 0).length;
    const loN = allH.filter(({ h }) => errOf(h) < 0).length;
    const wrongSide = (c, h) => (alpOf(h) - 50) * (c.result - 50) < 0;
    const wrongN = allH.filter(({ c, h }) => wrongSide(c, h)).length;
    const levelN = allH.filter(({ h }) => alpOf(h) === 50).length;
    const devMean = byRecency.reduce((t, c) => t + Math.abs(c.result - 50), 0) / byRecency.length;
    const cMiss = (c) => { const es = hh(c).map(errOf); return es.reduce((t, e) => t + Math.abs(e), 0) / es.length; };
    const multi = byRecency.filter((c) => hh(c).length > 1).sort((a, b) => cMiss(a) - cMiss(b));
    const bestCyc = multi[0], worstCyc = multi[multi.length - 1];
    const lastFirms = new Set(last ? hh(last).map((h) => h.firm) : []);
    /* the last election's pollsters over their whole record – Ipsos stays out
       (no longer a current house) while YouGov, on its one final poll, comes
       in beside the houses with a repeat record: user call 2026-10-23 */
    const statHouses = firmsSrc.filter((f) => f.firm !== "Ipsos" && (f.n > 1 || f.firm === "YouGov") && lastFirms.has(f.firm)).map((f) => {
      const hs = allH.filter(({ h }) => h.firm === f.firm);
      const es = hs.map(({ h }) => errOf(h));
      return { name: f.firm, n: es.length,
               miss: es.reduce((t, e) => t + Math.abs(e), 0) / es.length,
               lean: es.reduce((t, e) => t + e, 0) / es.length,
               wrong: hs.filter(({ c, h }) => wrongSide(c, h)).length };
    }).sort((a, b) => a.miss - b.miss);
    const leanTxt = (v) => Math.abs(v) < 0.05 ? "Even" : Math.abs(v).toFixed(1) + (v > 0 ? " Labor" : " Coalition");
    const ticks = [-SPAN, -SPAN / 2, 0, SPAN / 2, SPAN];
    return (
      <RdSec id="final-polls" cls="rd-acc" title="How the final polls have done"
             meta={imp
               ? "Each final poll’s primaries put through the previous election’s preference flows, against the result"
               : "Each pollster’s last two-party figure in the " + A.windowDays + " days before polling day, against the result"}>
        <RdHed head={head} dek={dek} />
        <div className="rd-acc-basis" role="group" aria-label="How the final polls are scored">
          <button type="button" className="rd-chip" aria-pressed={!imp} onClick={() => setBasis("pub")}
            title="The two-party figure each pollster actually printed – houses that used respondent flows kept them">Published two-party</button>
          <button type="button" className="rd-chip" aria-pressed={imp} onClick={() => setBasis("imp")}
            title="Every final poll’s primaries put through the one preference-flow table – the flows counted at the previous election">Primaries on last-election flows</button>
        </div>
        <div className="rd-acc-sum">
          <div className="rd-acc-firm"><b>Average miss</b><span className="rd-acc-fv">{meanAbsX.toFixed(1)}<small> pts</small></span>
            <span>{hiN} polls too high on Labor, {loN} too low</span></div>
          <div className="rd-acc-firm"><b>Wrong side ahead</b><span className="rd-acc-fv">{wrongN}<small> of {allH.length} polls</small></span>
            <span>Put the loser of the two-party vote in front</span></div>
          {bestCyc && <div className="rd-acc-firm"><b>Closest election</b><span className="rd-acc-fv">{bestCyc.year}</span>
            <span>{nw(hh(bestCyc).length)[0].toUpperCase() + nw(hh(bestCyc).length).slice(1)} pollsters, {cMiss(bestCyc).toFixed(1)} pts off on average</span></div>}
          {worstCyc && worstCyc !== bestCyc && <div className="rd-acc-firm"><b>Furthest election</b><span className="rd-acc-fv">{worstCyc.year}</span>
            <span>{nw(hh(worstCyc).length)[0].toUpperCase() + nw(hh(worstCyc).length).slice(1)} pollsters, {cMiss(worstCyc).toFixed(1)} pts off on average</span></div>}
        </div>
        {statHouses.length > 0 && (
          <table className="rd-acc-stats">
            <caption>{last.year}’s pollsters over their whole record</caption>
            <thead>
              <tr><th scope="col">Pollster</th><th scope="col" className="num">Elections</th><th scope="col" className="num">Average miss</th>
                <th scope="col" className="num">Average lean</th><th scope="col" className="num">Wrong side ahead</th></tr>
            </thead>
            <tbody>
              {statHouses.map((s) => (
                <tr key={s.name}>
                  <th scope="row">{s.name}</th>
                  <td>{s.n}</td>
                  <td>{s.miss.toFixed(1)}<span className="rd-acc-u"> pts</span></td>
                  <td style={Math.abs(s.lean) < 0.5 ? null : { color: inkOf(col(s.lean)) }}>{leanTxt(s.lean)}</td>
                  <td>{s.wrong} of {s.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="rd-acc-stats-note">The average miss counts each election once; a pollster’s figures count its own final polls. Lean is the average miss with its direction kept, coloured from half a point. Wrong side ahead means the two-party vote, not the seats{levelN ? "; the " + nw(levelN) + " poll" + (levelN === 1 ? "" : "s") + " at exactly 50–50 count" + (levelN === 1 ? "s" : "") + " neither way" : ""}. Closest and furthest rank only elections with more than one pollster. Results themselves have sat {devMean.toFixed(1)} points from 50–50 on average.</p>
        <div className="card rd-card rd-acc-card">
          <div className="rd-chead"><span className="rd-chead-t">Labor’s final {imp && "implied "}two-party figure in the polls, minus the result, points</span>
            {stackedX > 0 && <button type="button" className="rd-chip" aria-pressed={spread} onClick={() => setSpread(!spread)}
              title="Dots at the same miss are drawn on top of one another. This steps them into their own lanes, keeping each one exactly where it sits on the scale."><window.RdTabW t="Separate overlapping dots" /></button>}
          </div>
          <div className="rd-acc-head" aria-hidden="true">
            <span>Election</span>
            <span className="rd-acc-scale">
              <em className="rd-acc-l">◀ <span className="rd-acc-long">Labor </span>understated</em><em className="rd-acc-r"><span className="rd-acc-long">Labor </span>overstated ▶</em>
              {ticks.map((v) => <i key={v} className={Math.abs(v) === SPAN ? (v < 0 ? "first" : "last") : v !== 0 ? "half" : ""} style={{ left: pct(v) + "%" }}>{v === 0 ? "Result" : (v > 0 ? "+" : "−") + Math.abs(v) + (Math.abs(v) === SPAN ? " pts" : "")}</i>)}
            </span>
            <span className="rd-acc-mh">Miss</span><span>Final polls</span>
          </div>
          <div className={"acc-rows rd-acc-rows" + (spread ? " acc-spread-on" : "")} ref={rowsRef}>
            {[["Last five elections", recent], ["Earlier elections", earlier]].filter(([, l]) => l.length).map(([label, list], gi) => (
              <React.Fragment key={label}>
                <div className="rd-acc-group">{label}</div>
                {list.map((c, rj) => {
                  const ri = (gi ? recent.length : 0) + rj;
                  const cc = hh(c);
                  const { lane, n: nLanes } = lanesFor(cc, errOf);
                  const maxOff = Math.ceil((nLanes - 1) / 2) * LANE_H;
                  const solo = cc.length === 1 ? cc[0] : null;
                  const accErr = solo ? errOf(solo) : cErr(c);
                  return (
                    <div className="rd-acc-row" key={c.year}>
                      <span className="rd-acc-lab"><b>{c.year}</b><span>{cMean(c).toFixed(1)} v {c.result.toFixed(1)}</span></span>
                      <div className="acc-track rd-acc-track" style={spread && maxOff ? { height: (26 + maxOff * 2) + "px" } : null}>
                        <span className="acc-zero"></span>
                        {[-SPAN / 2, SPAN / 2].map((v) => <span key={v} className="acc-tick" style={{ left: pct(v) + "%" }}></span>)}
                        {!solo && cc.map((h) => {
                          const off = spread ? laneOffset(lane[h.firm] || 0) : 0;
                          return (
                            <span key={h.firm} className="acc-dot" role="img" style={{ left: pct(errOf(h)) + "%", background: col(errOf(h)), top: off ? `calc(50% + ${off}px)` : null }}
                                  aria-label={`${h.firm}, ${fmtDay(h.date)}: Labor ${alpOf(h).toFixed(1)} against a result of ${c.result.toFixed(1)}, a miss of ${sgn(errOf(h))}`}
                                  onMouseEnter={(e) => open(e, pct(errOf(h)), { year: c.year, flip: ri === 0, off, title: h.firm, date: fmtDay(h.date),
                                    rows: [{ label: imp ? "Implied" : "Poll", value: alpOf(h).toFixed(1), color: col(errOf(h)) }, { label: "Result", value: c.result.toFixed(1) }, { label: "Miss", value: sgn(errOf(h)), strong: col(errOf(h)) }],
                                    sub: lean(errOf(h)) })}
                                  onMouseLeave={close}></span>
                          );
                        })}
                        <span className="acc-mean" role="img" style={{ left: pct(accErr) + "%", background: col(accErr) }}
                              aria-label={solo ? `${solo.firm}: a miss of ${sgn(errOf(solo))}` : `Average of the ${cc.length} final polls of ${c.year}: a miss of ${sgn(cErr(c))}`}
                              onMouseEnter={(e) => open(e, pct(accErr), { year: c.year, flip: ri === 0, title: solo ? solo.firm : `Average of ${cc.length} final polls`,
                                date: solo ? fmtDay(solo.date) : fmtDay(c.eDate),
                                rows: [{ label: solo ? (imp ? "Implied" : "Poll") : (imp ? "Implied average" : "Poll average"), value: (solo ? alpOf(solo) : cMean(c)).toFixed(1), color: col(accErr) }, { label: "Result", value: c.result.toFixed(1) }, { label: "Miss", value: sgn(accErr), strong: col(accErr) }],
                                sub: lean(accErr) })}
                              onMouseLeave={close}></span>
                        {hov && hov.year === c.year && (
                          <div className={"tip acc-tip" + (hov.flip ? " acc-tip-below" : "")} style={{ left: hov.left + "%", top: hov.off ? `calc(50% + ${hov.off}px)` : null }}>
                            <div className="tip-title">{hov.title}</div>
                            <div className="tip-date">{hov.date}</div>
                            {hov.rows.map((r, i) => (
                              <div className="tip-row" key={i}><span className="tip-swatch" style={{ background: r.color || "transparent" }}></span>
                                <span className="tip-label">{r.label}</span><span className="tip-val" style={r.strong ? { color: r.strong } : null}>{r.value}</span></div>
                            ))}
                            <div className="tip-sub">{hov.sub}</div>
                          </div>
                        )}
                      </div>
                      <span className="rd-acc-err" style={{ color: inkOf(col(cErr(c))) }}>{cErr(c) > 0 ? "+" : cErr(c) < 0 ? "−" : ""}{Math.abs(cErr(c)).toFixed(1)}</span>
                      <span className="rd-acc-n">{cc.length} pollster{cc.length === 1 ? "" : "s"}{cSide(c) && cc.length > 1 && <b className="rd-acc-flag">All one way</b>}</span>
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
          <div className="rd-key rd-ckey">
            <span className="rd-key-item"><RdSwatch kind="dot" color="var(--ink-3)" />One pollster’s final poll</span>
            <span className="rd-key-item"><RdSwatch kind="dot-solid" color="var(--ink-2)" />Their average</span>
            <span className="rd-key-item"><RdSwatch kind="dot-solid" color="var(--alp)" />Overstated Labor</span>
            <span className="rd-key-item"><RdSwatch kind="dot-solid" color="var(--lnp)" />Understated Labor</span>
            <span className="rd-key-item"><b className="rd-acc-flag">All one way</b>Every pollster missed in the same direction</span>
          </div>
        </div>
        <RdSub head={fHead} dek={fDek} />
        <div className="rd-acc-firms">
          {firms.map((f) => (
            <div className="rd-acc-firm" key={f.firm}><b>{f.firm}</b><span className="rd-acc-fv">{f.meanAbs.toFixed(1)}<small> pts</small></span><span>{f.n} elections</span></div>
          ))}
        </div>
        <RdFoot how={{ term: "how-wrong-are-the-polls", from: "How the final polls have done" }}>
          Exit polls are left out, and a pollster that publishes an undecided-inclusive pair is normalised first, so its arithmetic is not scored as a miss. Before 1993 Morgan was the only pollster in the field, and its figure is read through the last election’s flows, so the miss folds in drift in the flows too. YouGov MRP’s modelled 2025 wave is left off entirely – a model is not a poll, and YouGov’s later conventional poll stands as that house’s final word. Published two-party scores each final poll against the two-party figure it printed; Primaries on last-election flows re-derives a figure from the poll’s primaries and the preference flows of the previous election instead.
        </RdFoot>
      </RdSec>
    );
  }
  return (
    <section className="card acc-card" id="final-polls">
      <div className="card-head">
        <div>
          <h2 className="card-title">How the final polls have done</h2>
          <p className="card-sub">
            Each house’s last two-party figure in the {A.windowDays} days before polling day,
            against the result, One row per election
          </p>
        </div>
        <div className="dir-net">
          <span className="dir-net-label">Average miss</span>
          <span className="dir-net-val">{A.meanAbs.toFixed(1)}<span className="pct"> pts</span></span>
        </div>
      </div>

      {stacked > 0 && (
        <div className="acc-tools">
          <button className="acc-spread" aria-pressed={spread}
                  onClick={() => setSpread(!spread)}
                  title="Dots at the same miss are drawn on top of one another. This steps them into their own lanes, keeping each one exactly where it sits on the scale, so all of them can be seen and tapped.">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor"
                 strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <circle cx="7" cy="12" r="2.4" /><circle cx="17" cy="6.5" r="2.4" /><circle cx="17" cy="17.5" r="2.4" />
              <path d="M9.6 10.9 14.6 8M9.6 13.1l5 2.9" />
            </svg>
            Separate overlapping dots
          </button>
        </div>
      )}

      <div className="acc-scale" aria-hidden="true">
        <span className="acc-scale-l" style={{ color: "var(--lnp)" }}>← Labor understated</span>
        <span className="acc-scale-c">Result</span>
        <span className="acc-scale-r" style={{ color: "var(--alp)" }}>Labor overstated →</span>
      </div>
      {/* the gridlines' values, which the rows never said: a reader could see
          a miss was "past the tick" without knowing the tick was 2.5 points */}
      <div className="acc-axis" aria-hidden="true">
        {[-SPAN / 2, SPAN / 2].map((t) => (
          <span key={t} style={{ left: pct(t) + "%" }}>{t > 0 ? "+" : "−"}{Math.abs(t)} pts</span>
        ))}
      </div>

      <div className={"acc-rows" + (spread ? " acc-spread-on" : "")} ref={rowsRef}>
        {[
          ["Last five elections", recent],
          ["More elections", earlier],
        ].filter(([, list]) => list.length).map(([label, list], gi) => (
          <React.Fragment key={label}>
            <div className={"acc-group-h" + (gi ? " acc-group-more" : "")}>{label}</div>
            {list.map((c, rj) => {
          const ri = (gi ? recent.length : 0) + rj;
          const { lane, n: nLanes } = lanesFor(c.houses);
          const maxOff = Math.ceil((nLanes - 1) / 2) * LANE_H;
          /* One house in the field: an average of one IS the poll, so the
             row draws that poll AS the big dot – firm, date and miss under
             its own name – rather than an identical mean dot stacked on its
             only member's small one. */
          const solo = c.n === 1 ? c.houses[0] : null;
          const accErr = solo ? solo.err : c.err;
          return (
          <div className="acc-row" key={c.year}>
            <div className="acc-label">
              <span className="acc-year">{c.year}</span>
              {/* results are carried at the precision the AEC published them
                  (2019 is 48.47); one decimal is the precision every other
                  figure on the page is read at */}
              <span className="acc-detail">{c.mean.toFixed(1)} v {c.result.toFixed(1)}</span>
            </div>
            <div className="acc-track"
                 style={spread && maxOff ? { height: (26 + maxOff * 2) + "px" } : null}>
              <span className="acc-zero"></span>
              {[-SPAN / 2, SPAN / 2].map((t) => (
                <span key={t} className="acc-tick" style={{ left: pct(t) + "%" }}></span>
              ))}
              {!solo && c.houses.map((h) => {
                const off = spread ? laneOffset(lane[h.firm] || 0) : 0;
                return (
                <span key={h.firm} className="acc-dot" role="img"
                      style={{ left: pct(h.err) + "%", background: col(h.err),
                               top: off ? `calc(50% + ${off}px)` : null }}
                      aria-label={`${h.firm}, ${fmtDay(h.date)}: Labor ${h.alp2pp.toFixed(1)} against a result of ${c.result.toFixed(1)}, a miss of ${sgn(h.err)}`}
                      onMouseEnter={(e) => open(e, pct(h.err), {
                        year: c.year, flip: ri === 0, off, title: h.firm, date: fmtDay(h.date),
                        rows: [
                          { label: "Poll", value: h.alp2pp.toFixed(1), color: col(h.err) },
                          { label: "Result", value: c.result.toFixed(1) },
                          { label: "Miss", value: sgn(h.err), strong: col(h.err) },
                        ],
                        sub: lean(h.err),
                      })}
                      onMouseLeave={close}></span>
                );
              })}
              <span className="acc-mean" role="img"
                    style={{ left: pct(accErr) + "%", background: col(accErr) }}
                    aria-label={solo
                      ? `${solo.firm}, ${fmtDay(solo.date)}: Labor ${solo.alp2pp.toFixed(1)} against a result of ${c.result.toFixed(1)}, a miss of ${sgn(solo.err)}`
                      : `Average of the ${c.n} final polls of ${c.year}: ${c.mean.toFixed(1)} against a result of ${c.result.toFixed(1)}, a miss of ${sgn(c.err)}`}
                    onMouseEnter={(e) => open(e, pct(accErr), {
                      year: c.year, flip: ri === 0,
                      title: solo ? solo.firm : `Average of ${c.n} final polls`,
                      date: solo ? fmtDay(solo.date) : fmtDay(c.eDate),
                      rows: [
                        { label: solo ? "Poll" : "Poll average",
                          value: (solo ? solo.alp2pp : c.mean).toFixed(1), color: col(accErr) },
                        { label: "Result", value: c.result.toFixed(1) },
                        { label: "Miss", value: sgn(accErr), strong: col(accErr) },
                      ],
                      sub: lean(accErr),
                    })}
                    onMouseLeave={close}></span>
              {hov && hov.year === c.year && (
                <div className={"tip acc-tip" + (hov.flip ? " acc-tip-below" : "")}
                     style={{ left: hov.left + "%",
                              top: hov.off ? `calc(50% + ${hov.off}px)` : null }}>
                  <div className="tip-title">{hov.title}</div>
                  <div className="tip-date">{hov.date}</div>
                  {hov.rows.map((r, i) => (
                    <div className="tip-row" key={i}>
                      {/* every row carries a swatch, the unswatched ones an
                          invisible one, so three short labels start on one
                          left edge instead of stepping in and out */}
                      <span className="tip-swatch" style={{ background: r.color || "transparent" }}></span>
                      <span className="tip-label">{r.label}</span>
                      <span className="tip-val" style={r.strong ? { color: r.strong } : null}>{r.value}</span>
                    </div>
                  ))}
                  <div className="tip-sub">{hov.sub}</div>
                </div>
              )}
            </div>
            <div className="acc-err" style={{ color: col(c.err) }}>
              {c.err > 0 ? "+" : ""}{c.err}
            </div>
            <div className="acc-note">
              {c.n} house{c.n === 1 ? "" : "s"}
              {c.sameSide && <span className="acc-flag" title="Every house missed the same way – the signature of an industry-wide problem rather than one firm's noise">All one way</span>}
            </div>
          </div>
          );
            })}
          </React.Fragment>
        ))}
      </div>

      <p className="table-hint">
        Big dots are each election’s average final poll; small dots are the individual houses
        – {CANT_HOVER ? "tap" : "hover"} one for its figure.
        {bothWays && (
          <> Of the {numWord(oneSided.length)} elections where every house missed the same way
          ({listJoin(oneSided.map((c) => c.year))}), {numWord(oneSided.filter((c) => c.err > 0).length)} overstated
          Labor and {numWord(oneSided.filter((c) => c.err < 0).length)} understated it. They missed
          in <strong>opposite directions</strong>, so this is not a standing lean that
          today’s figures could be corrected for. It is the size of the error, not its direction,
          that carries.</>
        )}
      </p>
      <HowTo paras={[
        <>Where only one house was in the field, its own figure stands alone.</>,
        stacked > 0 && <>{stacked} dots missed by exactly the same amount as another house, so they
        are drawn on top of each other – <strong>Separate overlapping dots</strong> steps those into
        their own lanes without moving any of them along the scale.</>,
        <>Exit polls are excluded, and a house that publishes an undecided-inclusive pair is
        normalised first, so its arithmetic isn’t scored as a miss.</>,
      ]} />

      <div className="acc-firms">
        <div className="acc-firms-h">By house, where there is more than one election to judge on</div>
        <div className="acc-firms-grid">
          {A.firms.filter((f) => f.n > 1).map((f) => (
            <div className="acc-firm" key={f.firm}>
              <span className="acc-firm-n">{f.firm}</span>
              <span className="acc-firm-v" title="Average size of the miss, ignoring direction">
                {f.meanAbs.toFixed(1)}<span className="pct"> pts</span>
              </span>
              <span className="acc-firm-c">{f.n} elections</span>
            </div>
          ))}
        </div>
        <p className="table-hint">
          Average miss ignoring direction. Houses are not merged across renames of
          different operations, so a firm only appears against the elections it
          actually published a final poll for.
        </p>
      </div>
    </section>
  );
}

/* Hover-to-highlight needs a mouse. On a touch-only device the lede must
   not promise it – the chips there toggle, they do not hover. Checked as a
   media query (the primary input), not a touchscreen sniff, so a phone with
   a paired pointer gets the mouse wording it can actually use. */
const CANT_HOVER = typeof window !== "undefined" && window.matchMedia
  ? window.matchMedia("(hover: none)").matches
  : false;

function PastCyclesView() {
  const { D } = window.AP;
  const cycles = D.cycles;
  const [mode, setMode] = useState("abs");
  /* The individual polls behind each term are ~240KB and are read by this tab
     alone, so they are fetched when it opens rather than shipped to everyone.
     The chart draws immediately from the aggregates it already has; the dots
     arrive with the file. */
  const [, redrawWithSource] = useState(0);   // a re-render trigger, not a value
  /* loadCycleSource resolves {} when the file will not land (both tries
     failed); a failed load can therefore tell itself apart from a load that
     came back legitimately empty. True means "the dots are absent because
     the fetch died" - the note below offers to try again, and the promise
     reset in gen-data makes the retry a real refetch rather than the same
     settled {} coming straight back. */
  const [srcFailed, setSrcFailed] = useState(false);
  React.useEffect(() => {
    let live = true;
    D.loadCycleSource().then((j) => {
      if (!live) return;
      setSrcFailed(!Object.keys(j || {}).length);
      redrawWithSource((n) => n + 1);
    });
    return () => { live = false; };
  }, []);
  /* Which terms are hidden rides in the URL too, so "the 2019 term" stays
     comparable when the link is passed around. Hidden years – not shown
     ones, since "Show all" is the ordinary state and keeps the bar clean –
     ride in one param as a bitmask over the site term list (bit i = i-th
     term, term order), rendered in base 36: ?c=b1z hides the terms those
     bits name. Terms only ever append (an election adds a NEW high bit),
     so an old link can never decode to different terms; bits above the
     list are dropped, never trusted, same rule as the old format. Lifted
     terms tack on after a dash: ?c=b1z-o. */
  const cycBits = (set) => {
    let m = 0;
    cycles.forEach((c, i) => { if (set.has(c.year)) m += 2 ** i; });
    return m;
  };
  /* One parse for both masks' worth of state; returns null when `raw` is
     not the bitmask form, so the legacy year list below still restores
     every link written before this shipped. */
  const cycUnpack = (raw) => {
    const m = /^b(?:([0-9a-z]{1,6}))?(?:-([0-9a-z]{1,6}))?$/.exec(raw || "");
    if (!m) return null;
    const bits = cycles.map(() => 0).map((_, i) => 2 ** i);
    const toSet = (tok) => {
      if (!tok) return new Set();
      const v = parseInt(tok, 36);
      const s = new Set();
      cycles.forEach((c, i) => { if (v % 2 ** (i + 1) >= bits[i]) s.add(c.year); });
      return s;
    };
    return { hidden: toSet(m[1]), lifted: toSet(m[2]) };
  };
  const cycPack = (hidden, lifted) => {
    const h = cycBits(hidden), l = cycBits(lifted);
    if (!h && !l) return null;
    return "b" + (h ? h.toString(36) : "") + (l ? "-" + l.toString(36) : "");
  };
  /* Legacy reader: one parser for the old dotted-year params. Two-digit
     tokens are this century, so the pre-2000 terms wrote themselves out in
     full. Tokens naming no known term are dropped, never trusted. */
  const cycYears = (raw) => {
    const years = new Set(cycles.map((c) => c.year));
    if (!raw) return new Set();
    return new Set(raw.split(/[.,]/).map((t) => {
      if (/^\d{4}$/.test(t)) return +t;
      if (/^\d{2}$/.test(t)) return 2000 + +t;
      return null;
    }).filter((y) => y != null && years.has(y)));
  };
  /* The sitting term has no band to be lifted OUT of - it is always drawn -
     so it can never be "lifted", and two things downstream are written on
     that assumption: the ✕ in each chart's "Drawn here" strip is offered
     only on lifted terms, and `lifted.size > 0` dims every term that is not
     one. Nothing stopped the sitting term's own chip putting it in the set,
     so both misfired: a ✕ that removed nothing (the term is drawn either
     way, so the row stayed exactly where it was), and a whole board dimmed
     for a lift that had not happened. */
  const currentYear = (cycles.find((c) => c.current) || {}).year;
  /* URL state is read once, at mount: the bitmask param if that's what's
     there, the legacy year lists otherwise. One read keeps the two states
     consistent (the new form carries BOTH in `c`; the legacy form splits
     them across `c` and `l`). */
  const urlCyc = (() => {
    const p = new URLSearchParams(window.location.search);
    const packed = cycUnpack(p.get("c"));
    if (packed) return packed;
    return { hidden: cycYears(p.get("c")), lifted: cycYears(p.get("l")) };
  })();
  const [hidden, setHidden] = useState(() => urlCyc.hidden);
  /* Terms drawn as their own line over the band. A separate question from
     membership: a lifted term is still IN the band, the mean and the download –
     it is being compared against its own peer set, which is the comparison the
     card is for, and a band that moved when you drew a line over it would shift
     the baseline under the reading. */
  const [lifted, setLifted] = useState(() => {
    const s = urlCyc.lifted;
    /* a shared ?c=/l= carrying the sitting term (every link copied while the bug
       was live does) must not restore the state it could not legally reach */
    s.delete(currentYear);
    return s;
  });
  const [hi, setHi] = useState(null);
  /* Clearing the highlight belongs HERE, not in the strip. onMouseLeave covers
     a pointer and a finger never fires it, so a term raised by a tap stayed
     lit until another row happened to replace it - the next gesture starting
     outside puts it back, the way the chart readouts and accuracy dots do.
     With one strip per chart the test has to be "outside EVERY strip": six
     copies each asking "was that outside ME" would have five of them firing
     on a tap inside the sixth. */
  React.useEffect(() => {
    if (hi == null) return;
    const onDown = (e) => {
      const t = e.target;
      if (t && t.closest && t.closest(".cyc-legend")) return;
      setHi(null);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [hi]);
  const [showHan, setShowHan] = useState(false);
  const [showOnp, setShowOnp] = useState(false);
  const [showComb, setShowComb] = useState(false);

  /* Same contract as the archive writer: replaceState, foreign params
     (the archive's q/w/t/…) parsed out and left alone, vanished when the
     board is back to every term. */
  React.useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    p.delete("c");
    /* "l" belongs to the All-polls view now (its lead filter); the board
       owned it once, for legacy lifted-year lists. Scrub ONLY that legacy
       shape – a lead letter is not ours to touch. */
    const l = p.get("l");
    if (l != null && /^[0-9.,]+$/.test(l)) p.delete("l");
    const packed = cycPack(hidden, lifted);
    if (packed) p.set("c", packed);
    const qs = p.toString();
    const L = window.location;
    const next = L.pathname + (qs ? "?" + qs : "") + L.hash;
    if (next !== L.pathname + L.search + L.hash) writeUrl("replaceState", next);
  }, [hidden, lifted]);

  /* The copy-as-image card needs the board twice over – for the "Past terms
     (1972–98, 2007–13)" line under its band swatch, and for the year span in
     its title. It used to read that off the legend chips, which were always
     standing in the page; the board is a popover now and is usually shut, so
     the state is published rather than scraped back out of a rendering of
     itself. copy-chart.js is a plain script with no React to ask, and it
     clears on unmount so no other tab can find a board here to believe. */
  React.useEffect(() => {
    window.AP_CYC_BOARD = { off: [...hidden] };
    return () => { window.AP_CYC_BOARD = null; };
  }, [hidden]);

  /* A chip may now turn off the last line. It used to refuse, on the grounds
     that an empty chart is useless – but the way back is one button away and
     sits right under the chips, and refusing a click that was plainly meant
     reads as the page being broken rather than careful. */
  const toggle = (year) => {
    setHidden((h) => {
      const n = new Set(h);
      n.has(year) ? n.delete(year) : n.add(year);
      return n;
    });
    /* A term taken off the board takes its line with it – there is nothing left
       to have lifted it out of. Coming back, it comes back pooled. */
    setLifted((l) => {
      if (!l.has(year)) return l;
      const n = new Set(l); n.delete(year); return n;
    });
  };
  const lift = (year) => {
    if (year === currentYear) return;   // nothing to lift it out of
    setLifted((l) => {
      const n = new Set(l);
      n.has(year) ? n.delete(year) : n.add(year);
      return n;
    });
  };
  const unlift = (year) => setLifted((l) => {
    if (!l.has(year)) return l;
    const n = new Set(l); n.delete(year); return n;
  });
  /* The chip's own click draws the line, because with the band in place that is
     the common thing to want; taking a term off the board is the rarer, larger
     act and lives on the ✕ beside it. An off term has no line to draw, so its
     chip does the only useful thing instead and puts the term back. */
  const chipClick = (year) => (hidden.has(year) ? toggle(year) : lift(year));
  /* Shapes are a property of what is CURRENTLY on the board, so they are
     worked out once here and handed to the legend and all four charts – a
     chip and the dots it explains must never disagree about which term is
     the triangle. */
  const shownCycles = cycles.filter((c) => !hidden.has(c.year));
  const shapes = shownCycles.length <= CYC_DOT_MAX ? cycShapes(shownCycles) : null;

  const showAll = () => setHidden(new Set());
  const hideAll = () => { setHidden(new Set(cycles.map((c) => c.year))); setLifted(new Set()); };

  /* ---- the board by what the term's government did at its own election ----
     A term's outcome is not stored anywhere, and should not be: the outcome
     of a term IS the start of the one after it, so a flag would be a second
     copy free to disagree with the run of CYCLE_DEFS. A government was
     RETURNED when the next term is governed by the same party and TURNED OUT
     when it is not. The sitting term has no next term and so no outcome - it
     belongs to neither set, and "only" is taken to mean only. */
  const outcomeOf = (i) => {
    const next = cycles[i + 1];
    if (!next) return null;
    return next.gov === cycles[i].gov ? "returned" : "ousted";
  };
  const yearsWith = (which) =>
    new Set(cycles.filter((c, i) => outcomeOf(i) === which).map((c) => c.year));
  const showOutcome = (which) => {
    const keep = yearsWith(which);
    setHidden(new Set(cycles.filter((c) => !keep.has(c.year)).map((c) => c.year)));
    setLifted(new Set());
  };
  /* DERIVED, not stored: which filter the board is showing is a fact about
     `hidden`, so it survives a shared ?c= link and cannot fall out of step
     when a chip is picked off by hand afterwards. The sitting term stands
     outside the comparison on both sides – it has no outcome to filter by
     and never feeds the fan, so toggling its chip must not read as a change
     of filter. */
  const sameYears = (a, b) => a.size === b.size && [...a].every((y) => b.has(y));
  const onBoard = new Set(cycles.filter((c) => !hidden.has(c.year) && !c.current).map((c) => c.year));
  const outcomeShown = sameYears(onBoard, yearsWith("returned")) ? "returned"
                     : sameYears(onBoard, yearsWith("ousted")) ? "ousted" : null;

  /* The source-polls file respects the chips: it is built from the terms on
     the board, so a hidden term's polls stay out of the download just as
     its line is out of the chart. (The row-fetch inside cycleSourceRows
     already skips any term not in the list it is given.) */
  // the rows may not have landed yet on a fast click, so wait for them rather
  // than handing over a file with nothing in it
  const exportSource = () => D.loadCycleSource().then(() => downloadCsv(
    `auspol-tracker-cycles-source-polls-${D.latest.updatedISO}.csv`, cycleSourceRows(shownCycles, D)));

  /* Always simply scroll: the accuracy card mounts with the view, so unlike
     the archive's house-lean jump there is no facet to switch first. */
  const jumpToAcc = () => {
    const el = document.getElementById("final-polls");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /* Retry is a fresh fetch: loadCycleSource clears a rejected promise, so
     this call does not come back as the same settled {}. */
  const retrySource = () => D.loadCycleSource()
    .then((j) => setSrcFailed(!Object.keys(j || {}).length));

  if (window.AP.rd) return (
    <RdPastCycles cycles={cycles} mode={mode} setMode={setMode} hidden={hidden} lifted={lifted} hi={hi} setHi={setHi}
      toggle={toggle} lift={lift} unlift={unlift} chipClick={chipClick} showAll={showAll} hideAll={hideAll}
      showOutcome={showOutcome} outcomeShown={outcomeShown} shapes={shapes} showHan={showHan} setShowHan={setShowHan}
      showOnp={showOnp} setShowOnp={setShowOnp} showComb={showComb} setShowComb={setShowComb}
      exportSource={exportSource} srcFailed={srcFailed} retrySource={retrySource} />
  );
  return (
    <div className="view view-cycles">
      <div className="view-intro">
        {/* The point in one sentence; the reading instructions fold. All of it
            ran fourteen lines on a phone, and the first chart started ~850px
            down, below the fold, under a paragraph of how-to. */}
        <p className="view-lede">
          Every federal term since 1972, lined up on its election day so each government’s
          run can be read off the same clock.
        </p>
        <details className="view-how">
          <summary>How to read these charts</summary>
          <p className="view-lede">
          The past terms stand together as a band –
          outer edge the middle 80% of them, darker half the middle 50%, dotted line their
          mean – drawn over the months each term was actually in office, and going fainter
          where fewer of them were.{" "}
          {/* One sentence for pointer and finger alike. It used to fork on
              CANT_HOVER, because the only way out of the band was a hover and a
              finger cannot hover – so a phone reader was told to thin the board
              until the ribbon gave way, which is a workaround described as a
              feature. Drawing a line is a click now, so both inputs get the
              same instruction and it is the true one.

              It names the control rather than describing the gesture, because
              the control is one button now: what each half of a row does is
              said inside the panel, next to the halves. */}
          Open <strong>Cycles</strong> below to draw any term’s own line over the band, to
          take terms off the board, or to cut the board to the governments that were
          returned or ousted at their next election. Leave three or fewer terms on
          the board to see the individual polls under each line.
          </p>
        </details>
        {srcFailed && (
          <p className="cyc-src-note">
            The individual polls behind the past terms didn’t load – the monthly
            lines are unaffected.{" "}
            <button type="button" onClick={retrySource}>Try again</button>
          </p>
        )}
        {/* the .ap-jump pill shape is global, so the cycles intro reuses it
            directly – the archive-only .ap-jumps wrapper is not */}
        <div className="cyc-jumps">
          <button className="ap-jump" onClick={jumpToAcc}
                  title="Scroll down to the how-the-final-polls-did panel">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
                 strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 4v13M12 17l-5-5M12 17l5-5"></path>
            </svg>
            Jump to how the final polls have done
          </button>
        </div>
        <div className="cyc-controls">
          <TextToggle value={mode} onChange={setMode} ariaLabel="Measure"
            options={[{ id: "abs", label: "Absolute level" }, { id: "chg", label: "Change since election" }]} />
          <div className="cyc-export">
            <span className="cyc-export-label">Download</span>
            <button className="ap-export" onClick={exportSource}
              title={hidden.size
                ? "The individual polls the monthly averages are built from – hidden terms left out, to match the board"
                : "The individual polls the monthly averages are built from"}>
              <DownloadIcon />Source polls
            </button>
          </div>
        </div>
      </div>

      <div className="cyc-charts">
        {CYC_METRICS.map((m) => (
          <CycleChart key={m.key} metric={m} cycles={cycles} mode={mode} hidden={hidden} hi={hi}
                      setHi={setHi} lifted={lifted} unlift={unlift}
                      chipClick={chipClick} toggle={toggle}
                      showAll={showAll} hideAll={hideAll} showOutcome={showOutcome}
                      showHan={showHan} setHan={setShowHan}
                      showOnp={showOnp} setOnp={setShowOnp} showComb={showComb} setComb={setShowComb}
                      shapes={shapes}
                      outcomeShown={outcomeShown} />
        ))}
      </div>

      <AccuracyPanel />

      {/* the tab's method notes, folded like every chart's: the download
          pointer stays in view, the construction waits behind the toggle */}
      <details className="view-how hint-how">
        <summary>How these charts are built</summary>
        <p className="cyc-foot">
        The individual polls behind the plotted series are downloadable above
        {hidden.size > 0 && ", the file leaving the hidden terms out just as the charts do"}.{" "}
        Past cycles run the full ~3-year term to the next election. The current term stops at the
        latest poll, and its last point is the figure the site quotes now, as in the headline,
        rather than the month so far. Every term’s months are averaged as the current term’s are: a pollster with
        several polls in a month counts for the square root of their number, and from 1987, when
        Newspoll joined Morgan, each poll is first corrected for its pollster’s lean within that
        term. Where the band runs faint, fewer than three-quarters of the terms on the
        board were in office that month – the oldest terms open before any house asked about
        approval, and only the longest parliaments reach three years – and the readout on its
        mean names the headcount, and how many of them were polled rather than interpolated,
        month by month.{" "}
        {showHan && (
          <span>
            Hanson is drawn on the opposition chart from {"“"}approve minus disapprove{"”"} readings only,
            which is why her line is short: most houses rate her on favourability, a different
            question that is never blended into these lines, and no past cycle asked about her
            at all.{" "}
          </span>
        )}
        {showOnp && (
          <span>
            The One Nation line tracks the party’s first-preference vote over
            the current term only; past cycles are left undrawn.{" "}
          </span>
        )}
        {showComb && (
          <span>
            The combined line sums the Coalition’s and One Nation’s first-preference
            votes over the current term only, counting only months where both
            parties were polled; past cycles are left undrawn.{" "}
          </span>
        )}
        {mode === "chg"
          ? "Lines show movement relative to each party’s own election result."
          : "Approval lines splice the sitting prime minister – and opposition leader – where a term changed leaders mid-stream."}
        </p>
      </details>
    </div>
  );
}

// ====================================================================
// ALL POLLS – full sortable / filterable archive
// ====================================================================
// archive sortable header = the shared SortTh (panels.jsx), via its `k` alias
const ArchSortTh = window.SortTh;

// archive facet helpers ----------------------------------------------
// leadership facet cell – the sortable net stays the headline figure, with
// the same approve / don't-know / disapprove split the snapshot's approval
// bars use rendered at micro scale beneath it. Ragged-tolerant: a leader the
// pollster didn't ask about shows a dash; a net-only reading shows just the net.
// right-track / wrong-track for one poll, mirroring ArchApprCell: the net, then
// a bar carrying the three shares so the split behind it is visible at a glance.
function ArchDirCell({ d }) {
  const { NetVal } = window;
  if (!d) return <span className="dash" title="This poll didn’t ask the direction question">—</span>;
  return (
    <div className="arch-appr"
         title={`Right direction ${d.right}, Unsure ${d.unsure}, Wrong track ${d.wrong}`}>
      <span><NetVal v={d.net} /></span>
      <div className="arch-appr-bar" aria-hidden="true">
        <span className="arch-dir-right" style={{ width: d.right + "%" }}></span>
        <span className="arch-appr-dk" style={{ width: d.unsure + "%" }}></span>
        <span className="arch-dir-wrong" style={{ width: d.wrong + "%" }}></span>
      </div>
    </div>
  );
}

// issues facet – the two row-level readouts, shared by the archive table's
// cells and the CSV export. `top` quotes whichever what-matters question the
// wave asked: the forced top-three salience list first (every house but SEC
// Newgate), else SEC's unprompted most-mentioned concern (a mention share,
// not a top-three share – the two never mix in the same cell without a say).
function issTopOf(iss) {
  if (!iss) return null;
  if (iss.sal && iss.sal.length) return [iss.sal[0][0], iss.sal[0][1], iss.sal[0][2] ?? null];
  if (iss.conc && iss.conc.length) return [iss.conc[0][0], iss.conc[0][1], null];
  return null;
}
/* …and `best` answers "who do voters trust with it", in confidence order:
   the pool's lean-adjusted verdict (iss.plus.lead, quoted at the wave's own
   share), then the wave's own printed three-way figures at its top issue,
   then SEC Newgate's printed best-party table (its one standing issue
   question). The cell titles say which tier the number came from. */
const ISS_PARTY_META = {
  alp: ["Labor", "ALP", "var(--alp-text)"],
  lnp: ["the Coalition", "L/NP", "var(--lnp-text)"],
  onp: ["One Nation", "ON", "var(--onp-text)"],
  grn: ["the Greens", "GRN", "var(--grn-text)"],
  rest: ["the rest", "rest", null],
  oth: ["the rest", "rest", null],
};
function issBestOf(iss) {
  if (!iss) return null;
  const argmax = (sh, keys) => {
    let best = null;
    for (const k of keys) if (sh && sh[k] != null && (!best || sh[k] > best.v)) best = { k, v: sh[k] };
    return best;
  };
  if (iss.plus && iss.plus.lead && iss.own && iss.own[iss.top] && iss.own[iss.top][iss.plus.lead] != null)
    return { who: iss.plus.lead, v: iss.own[iss.top][iss.plus.lead], src: "plus", lean: iss.plus.lean ?? null };
  const own = iss.own && iss.own[iss.top] ? argmax(iss.own[iss.top], ["alp", "lnp", "onp", "grn"]) : null;
  if (own) return { who: own.k, v: own.v, src: "own" };
  const g4 = iss.bp ? argmax(iss.bp, ["alp", "lnp", "onp", "grn", "rest"]) : null;
  if (g4) return { who: g4.k, v: g4.v, src: "g4" };
  return null;
}

/* demographics facet – the splits its rows can draw. Each compares two of a
   poll's own groups, the first the one a positive gap favours, and the pairs
   are tried in order: the pooled panel's own groups first, then the nearest
   pair the house printed (YouGov's early age bands stop at 65+, DemosAU folds
   provincial and rural voters together), so every row names the pair it
   used. Figures are each poll's as printed; only RedBridge's two school rows
   come merged, as the pooling merges them (gen-data's grp.v). */
const DEM_SPLITS = [
  { id: "age", label: "Age", lo: "Older", hi: "Younger", scope: "With an age breakdown",
    pairs: [["18–34", "55+", "18–34 v 55+"], ["Gen Z", "Boomers", "Gen Z v boomers"], ["18–34", "65+", "18–34 v 65+"], ["18–34", "50+", "18–34 v 50+"]] },
  { id: "gender", label: "Gender", lo: "Men", hi: "Women", scope: "With a gender breakdown",
    pairs: [["Women", "Men", "Women v men"]] },
  { id: "education", label: "Education", lo: "No tertiary", hi: "University", scope: "With an education breakdown",
    pairs: [["University", "School", "Uni v school"], ["University", "Year 12 or less", "Uni v Year 12"],
            ["University", "No tertiary", "Uni v no tertiary"], ["University", "High School", "Uni v high school"]] },
  { id: "place", label: "Place", lo: "Rural", hi: "Inner metro", scope: "With a city and country breakdown",
    pairs: [["Inner metro", "Rural", "Inner metro v rural"], ["Inner metro", "Regional or rural", "Inner metro v regional"],
            /* Roy Morgan's city/country table (in print since finding 10363)
               files its two groups under our sentence-case labels */
            ["Capital cities", "Regional/rural areas", "Capital v regional/rural"]] },
  { id: "home", label: "Home", lo: "Owners", hi: "Renters", scope: "With a housing breakdown",
    pairs: [["Renting", "Own outright", "Renters v owners"], ["Renting and other", "Own outright", "Renters v owners"]] },
  /* Income is the odd one out in this list: the houses don't just slip on
     bracket widths (age) or name the same groups two ways (education) -
     they disagree on the quantity. YouGov's brackets are HOUSEHOLD income,
     DemosAU's personal, RedBridge/Accent's weekly household, so a paper
     "low v high" contrast would pool people grouped by different
     yardsticks and the section excludes it from the pooling. The pairs
     below stay named within-poll contrasts (YouGov's two splits of its
     household brackets, DemosAU's personal-income split, RedBridge/
     Accent's one-off weekly bands from the October 2025 report); the row
     and its Where-it-sits note say whose pair it is. */
  { id: "income", label: "Income", lo: "Lower income", hi: "Higher income", scope: "With an income breakdown",
    pairs: [["$150k+", "Under $50k", "$150k+ v <$50k"], ["$125k+", "Under $45k", "$125k+ v <$45k"], ["$100k or more", "Under $100k", "$100k+ v <$100k"], ["$3,000+ a week", "Under $1,000 a week", "$3k+ v <$1k a week"]] },
  /* Offcuts: the home for contrasts no shared axis can hold
     (generalised from the Birth country split the same day it shipped,
     user call 2026-10-09; grown into five cut FAMILIES 2026-10-10 on the
     user's "actually no, put it in other cuts … one under the other"
     call; a sixth, electorate, joined the same day for EMRS's Tasmanian
     seats; occupation (seventh) and financial stress (eighth) joined
     2026-10-13 out of RedBridge/Accent's one-off October 2025 report,
     whose religion table also joined the religion family; renamed
     Offcuts on the user's 2026-10-13 call). The families,
     `fams`, stack one table under the other in the view, newest rows
     first in each:
       birth     Roy Morgan finding 10341: seven months of Single Source
                 interviewing (Jan–Jul 2026, n=26,418) pooled into the 13
                 birth-country groups its release charts, another special
                 release beside the weekly series
       religion  Newspoll's pooled quarterly tables: Christian v no
                 religion (six waves, Sep 2025 on), joined by
                 RedBridge/Accent's one-off Protestant table from its
                 October 2025 report
       working   working status - Newspoll's pooled Full time v Retired
                 joins YouGov's weekly crosstabs (2 Jun 2026 on), the one
                 family two houses share on the same endpoints
       children  YouGov's children-under-18-at-home cut (24 Mar 2026 on)
       class     YouGov's self-assessed class cut (10 Feb 2026 on)
       electorate EMRS's one-off cut of its February 2026 federal wave by
                 Tasmania's five seats - the omnibus's only demographic
                 crosstab, and no common group spans state electorates
       occupation RedBridge/Accent's one-off three-band cut from the
                 October 2025 report (managerial v blue collar)
       stress    the same report's one-off financial-stress ladder
                 (no stress at all v a great deal of stress)
     Nothing here pools across waves (working is the one family two
     houses share; each of the rest is one house's habit), so each pair
     stays a within-poll contrast, as income's are.
     THE CONVENTIONS: the split's lo/hi stay as the empty-view fallback
     only; every pair carries its own scale caps as [3] (name of the ◀
     group) and [4] (name of the ▶ group); the def-level `pairs` list is
     the families flattened in order, so the no-family walk (detail,
     story, admission) tries birth first, exactly as before; and
     rd-allpolls shows caps beside each family's own heading, hiding the
     pinned head's when the visible rows mix pairs. */
  { id: "country", label: "Offcuts", lo: "Australia-born", hi: "Overseas-born", scope: "With a one-off breakdown",
    pairs: [["Vietnam", "Australia", "Vietnam-born v Australia-born", "Australia-born", "Overseas-born"],
            ["Mainland China", "Australia", "China-born v Australia-born", "Australia-born", "Overseas-born"],
            ["South Africa", "Australia", "South Africa-born v Australia-born", "Australia-born", "Overseas-born"],
            ["United Kingdom", "Australia", "UK-born v Australia-born", "Australia-born", "Overseas-born"],
            ["Christian", "No religion", "Christian v no religion", "No religion", "Christian"],
            ["Protestant", "No religion", "Protestant v no religion", "No religion", "Protestant"],
            ["Full time", "Retired", "Full time v retired", "Retired", "Full time"],
            ["Children under 18", "No children", "Children at home v none", "No children", "Children at home"],
            ["Working class", "Well off", "Working class v well off", "Well off", "Working class"],
            ["Braddon", "Clark", "Braddon v Clark", "Clark", "Braddon"],
            ["Professional and managerial", "Blue collar", "Managerial v blue collar", "Blue collar", "Professional and managerial"],
            ["No stress at all", "A great deal of stress", "No stress v a great deal of stress", "A great deal of stress", "No stress at all"]],
    fams: [
      { id: "birth", lab: "Birth country",
        sub: "Seven months of Roy Morgan interviews pooled, Jan–Jul 2026",
        pairs: [["Vietnam", "Australia", "Vietnam-born v Australia-born", "Australia-born", "Overseas-born"],
                ["Mainland China", "Australia", "China-born v Australia-born", "Australia-born", "Overseas-born"],
                ["South Africa", "Australia", "South Africa-born v Australia-born", "Australia-born", "Overseas-born"],
                ["United Kingdom", "Australia", "UK-born v Australia-born", "Australia-born", "Overseas-born"]] },
      { id: "religion", lab: "Religion", sub: "Newspoll’s pooled quarterly polls and RedBridge/Accent’s one-off cut",
        pairs: [["Christian", "No religion", "Christian v no religion", "No religion", "Christian"], ["Protestant", "No religion", "Protestant v no religion", "No religion", "Protestant"]] },
      { id: "working", lab: "Working status", sub: "Newspoll’s pooled quarterly polls and YouGov’s own weekly cut",
        pairs: [["Full time", "Retired", "Full time v retired", "Retired", "Full time"]] },
      { id: "children", lab: "Children at home", sub: "YouGov’s weekly cut, 24 Mar 2026 on",
        pairs: [["Children under 18", "No children", "Children at home v none", "No children", "Children at home"]] },
      { id: "class", lab: "Self-assessed class", sub: "YouGov’s weekly cut, 10 Feb 2026 on",
        pairs: [["Working class", "Well off", "Working class v well off", "Well off", "Working class"]] },
      { id: "electorate", lab: "Tasmanian electorates", sub: "EMRS’s one-off seat cut from the February 2026 federal wave",
        pairs: [["Braddon", "Clark", "Braddon v Clark", "Clark", "Braddon"]] },
      { id: "occupation", lab: "Occupation", sub: "RedBridge/Accent’s one-off cut from the October 2025 report",
        pairs: [["Professional and managerial", "Blue collar", "Managerial v blue collar", "Blue collar", "Professional and managerial"]] },
      { id: "stress", lab: "Financial stress", sub: "RedBridge/Accent’s one-off cut from the October 2025 report",
        pairs: [["No stress at all", "A great deal of stress", "No stress v a great deal of stress", "A great deal of stress", "No stress at all"]] },
    ] },
];
const DEM_KEYS = ["alp", "lnp", "grn", "onp", "oth"];   // grp's party order
// a poll's groups by label: its printed table, with the pooled groups
// filling what the table spells another way
function demGroupsOf(p) {
  const g = p && p.grp;
  if (!g) return null;
  const m = {};
  for (const rows of Object.values(g.d || {})) for (const [lab, v] of rows) m[lab] = Object.fromEntries(DEM_KEYS.map((k, i) => [k, v[i]]));
  const G = window.AUSPOL.demoGroups || [];
  // an age group read off the house's own bands (g.ar, gen-data §7g-age) is no printed pair
  (g.v || []).forEach((v, i) => { if (v && !m[G[i]] && !(g.ar || []).includes(G[i])) m[G[i]] = Object.fromEntries(DEM_KEYS.map((k, j) => [k, v[j]])); });
  return m;
}
/* the split a row draws: { a, b, lab, loCap, hiCap, A, B, gap }, gap = A − B
   per party in points, or null where the poll printed neither pair (loCap/
   hiCap ride along only on splits whose pairs carry their own scale caps).
   `famId` (a cuts family's id, the d1a1-convention def's `fams`) confines
   the walk to that family's pairs, so a wave with several families' cuts
   draws each family's own pair in its own table */
function demPairOf(p, split, famId) {
  const sp = DEM_SPLITS.find((s) => s.id === split);
  const m = sp ? demGroupsOf(p) : null;
  if (!m) return null;
  const pairs = famId ? ((sp.fams || []).find((f) => f.id === famId) || { pairs: [] }).pairs : sp.pairs;
  for (const [a, b, lab, loCap, hiCap] of pairs) if (m[a] && m[b]) {
    const gap = Object.fromEntries(DEM_KEYS.map((k) => [k, m[a][k] != null && m[b][k] != null ? +(m[a][k] - m[b][k]).toFixed(1) : null]));
    return { a, b, lab, loCap, hiCap, A: m[a], B: m[b], gap };
  }
  return null;
}

/* issues facet - who leads on what (user call 2026-10-04, design B of three
   mocked). Every issues wave says which party voters rate best on at least
   one issue (Resolve 18 issues a month, RedBridge up to 10, Ipsos the
   month's five), while only Ipsos and RedBridge rank which issues matter -
   so the row leads with the ownership every wave has. ISS_MAP is the six
   issues the most waves ask it on (cost of living 42, housing 35,
   immigration 32, economy 31, health 30, crime 29 at launch), in the pooled
   panel's salience order. A wave's shares are its own as printed, of all
   respondents; SEC Newgate's best-party table stands in for its cost of
   living. */
const ISS_MAP = ["col", "housing", "health", "immigration", "crime", "economy"];
const ISS_MAP_LAB = { col: "Cost of living", housing: "Housing", health: "Health", immigration: "Immigration", crime: "Crime", economy: "Economy" };
// salience labels as each house prints them -> issue ids
const ISS_ALIAS = { "Cost of living": "col", "Housing": "housing", "Housing affordability": "housing", "Health": "health", "Healthcare": "health",
  "Hospitals": "health", "Immigration": "immigration", "Immigration & population": "immigration", "Crime": "crime", "Economic management": "economy",
  "The economy": "economy", "Climate change": "climate", "National security": "security" };
function issOwnOf(p, id) {
  const iss = p && p.iss;
  if (!iss) return null;
  if (iss.own && iss.own[id]) return iss.own[id];
  if (id === "col" && iss.bp) return { alp: iss.bp.alp, lnp: iss.bp.lnp, onp: iss.bp.onp, grn: iss.bp.grn, oth: iss.bp.rest };
  return null;
}
/* the party rated best and its lead on the runner-up among the four
   parties; a lead under half a point is level - Resolve's decimals can put
   two parties 0.08 apart */
function issLeadOf(own) {
  if (!own) return null;
  const ps = ["alp", "lnp", "onp", "grn"].filter((k) => own[k] != null).map((k) => [k, +own[k]]).sort((a, b) => b[1] - a[1]);
  if (!ps.length) return null;
  const lead = ps.length > 1 ? ps[0][1] - ps[1][1] : null;
  return { who: ps[0][0], v: ps[0][1], lead, level: lead != null && lead < 0.5 };
}

// the top-issue cell: the issue most voters name first, and the share naming
// it. SEC's unprompted concern reading is flagged, since its answer set
// ("any mention") isn't the pooled question's.
function ArchIssTop({ iss }) {
  const t = issTopOf(iss);
  if (!t) return <span className="dash" title="No issues questions this wave">—</span>;
  const unprompted = !(iss && iss.sal);
  return <span className="arch-iss-top" title={unprompted ? "SEC Newgate's unprompted most-mentioned concern – shares of any mentions, not a forced top three" : null}>{t[0]} <b>{t[1]}</b></span>;
}

// best-on-it: a party-tinted chip plus the share, so the verdict reads
// without expanding the row. `rest` waves (SEC's early printed eras) keep
// the site-neutral ink rather than a party's.
function ArchIssBest({ iss }) {
  const b = issBestOf(iss);
  if (!b) return <span className="dash" title="No best-party question this wave">—</span>;
  const meta = ISS_PARTY_META[b.who] || [b.who, b.who, null];
  const title = b.src === "plus"
    ? "Best party on " + ((iss && iss.top) || "the issue") + ", house-lean-adjusted (this house's own share quoted)"
    : b.src === "g4"
      ? "SEC Newgate's printed best-party-on-the-cost-of-living figures"
      : "This wave's own printed best-party figures";
  return <span className="arch-iss-best" title={title}><b style={meta[2] ? { color: meta[2] } : undefined}>{meta[1]}</b>{" "}{b.v}</span>;
}

function ArchApprCell({ s, net, metric }) {
  const { NetVal, FavMark } = window;
  if (net == null) return <span className="dash" title="Not asked by this pollster">—</span>;
  const dk = s ? Math.max(0, 100 - s.app - s.dis) : 0;
  const fav = metric === "fav";
  return (
    <div className="arch-appr"
         title={s ? (fav ? `Positive ${s.app}, Neutral ${dk}, Negative ${s.dis}` : `Approve ${s.app}, Don't know / never heard of ${dk}, Disapprove ${s.dis}`) : undefined}>
      <span><NetVal v={net} /><FavMark metric={metric} /></span>
      {s && (
        <div className="arch-appr-bar" aria-hidden="true">
          <span className="arch-appr-app" style={{ width: s.app + "%" }}></span>
          <span className="arch-appr-dk" style={{ width: dk + "%" }}></span>
          <span className="arch-appr-dis" style={{ width: s.dis + "%" }}></span>
        </div>
      )}
    </div>
  );
}

// "Implied 2PP" – this poll's primaries read at the 2025 election's flow
// table, gen-data's alpImp field (one fixed table for every house, so the
// column compares like with like in a way the houses' mixed published bases
// can't). As plain dot-coded numerals, the same idiom the "As published"
// column this replaced used: at archive scale every 53/47 bar looks
// identical, so the ink would carry nothing – the figures are the record.
// The wave's own published 2PP lives in its expanded breakdown (and drives
// the Lead column); this cell is the implied basis only, L/NP completed as
// 100 minus ALP the way the poll-detail implied line completes it.
// alpImp is absent where a poll never filed a full primary set – and where
// the filed set misses 100 with no documented explanation (gen-data's
// impShow rule; a bad row keeps the table's sum tripwire lit). A documented
// anomaly still shows, rebased to the electorate, while the implied
// estimator keeps its clean waves. No figure at all gets a dash with the
// reason.
// The cell follows the table's MATCHUP as well as its basis: on ALP v ON it
// prints the same primaries through the site's ALP–ON flow set (alpOnImp),
// the pairing's own implied reading, so a table opened on the rival Labor
// is doing worst against shows that contest in every column, not just the
// lead. Matchups the site prices no implied series for (L/NP v ON,
// 3-cornered) fall back to the classic pair.
function ArchImplied({ p, measure }) {
  const on = measure === "onp";
  const alp = on ? p.alpOnImp : p.alpImp;
  if (alp == null) {
    return <span className="dash" title="No implied 2PP – this poll never filed a full primary set the flow table can read">—</span>;
  }
  const b = +(100 - alp).toFixed(1);
  const bLab = on ? "ON" : "L/NP", bColor = on ? "var(--onp)" : "var(--lnp)";
  return (
    <div className="apub" aria-label={on
           ? `Implied ALP v One Nation at the site's ALP–ON flow set: ALP ${alp.toFixed(1)}, ON ${b.toFixed(1)}`
           : `Implied 2PP at 2025-election preference flows: ALP ${alp.toFixed(1)}, L/NP ${b.toFixed(1)}`}
         title={on
           ? "This poll's primaries at the site's ALP–ON flow set – one fixed table for every house"
           : "This poll's primaries at the 2025 election's preference flows – one fixed table for every house"}>
      <span className="apub-seg" title="ALP, implied">
        <span className="apub-dot" style={{ background: "var(--alp)" }}></span>
        {alp.toFixed(1)}
      </span>
      <span className="apub-seg" title={bLab + ", implied"}>
        <span className="apub-dot" style={{ background: bColor }}></span>
        {b.toFixed(1)}
      </span>
    </div>
  );
}

// "As published" – the poll's headline figures exactly as the pollster released
// them, as plain numerals (dot-coded by party) with any shape-flags inline.
// Numerals, not a 0–100 bar: at archive scale every 53/47 bar looks identical,
// so the ink carries nothing – the figures themselves are the record.
// A poll with NO after-preferences figure published only its primaries – and
// those are the record too, so they print here under a Primary flag rather
// than leaving the cell a bare dash.
// On ALP v ON the cell leads with the house's own ALP v ON head-to-head
// where it filed one; a wave without one shows what it DID publish, the
// classic pair with its flags, rather than a bare dash.
function ArchPublished({ p, measure }) {
  const { tppContests, tppFlag, primarySegs } = window;
  const cs = tppContests(p);
  const c0 = (measure === "onp" && cs.find((c) => c.kind === "alt")) || cs[0];
  if (!c0) {
    const pSegs = p.p ? primarySegs(p) : [];
    if (!pSegs.length) return <span className="dash" title="No voting-intention figures published with this poll">—</span>;
    return (
      <div className="apub" aria-label={"Primary votes: " + pSegs.map((s) => `${s.label} ${s.value}`).join(", ")}
           title="No two-party or head-to-head figure in this poll – these are the primary votes">
        {pSegs.map((s, i) => (
          <span key={i} className="apub-seg" title={s.label}>
            <span className="apub-dot" style={{ background: s.color }}></span>
            {s.value.toFixed(1)}
          </span>
        ))}
        <span className="facet-flag">Primary</span>
      </div>
    );
  }
  const flag = tppFlag(p);
  return (
    <div className="apub" aria-label={c0.segs.map((s) => `${s.label} ${s.value}`).join(", ")}>
      {c0.segs.map((s, i) => (
        <span key={i} className="apub-seg" title={s.label}>
          <span className="apub-dot" style={{ background: s.color }}></span>
          {s.value.toFixed(1)}
        </span>
      ))}
      {flag && <span className="facet-flag">{flag}</span>}
    </div>
  );
}

// The 2PP column's basis switch renders one of these two – same cell slot,
// same .apub ink, so flipping bases changes the figures and never the layout.
function ArchTpp({ p, basis, measure }) {
  return basis === "resp" ? <ArchPublished p={p} measure={measure} /> : <ArchImplied p={p} measure={measure} />;
}

// One lead-info helper drives the cell, the held-by filter and the sort, so
// they can never disagree. Returns null when the poll has no figure on the
// selected measure's basis. m is signed: + = first-named party of the
// matchup leads. segs hold the matchup's shares in a FIXED party order for
// the split bar – deliberately not sorted by leader, so a row-to-row scan
// never has the colours swapping places.
// Basis follows the table itself: on the implied basis the implied-priced
// matchups read the implied series (alpImp / alpOnImp); on the published
// basis they read the pollsters' own figures, and the matchups the site
// prices no implied series for (L/NP v ON, 3-cornered) show published
// figures either way.
function archLeadInfo(p, measure, basis) {
  const pub = basis === "resp";
  if (measure === "onp") {
    // the ALP v ON lead follows the table's basis: implied prices every wave
    // through the frozen ALP–ON flow set (the pairing's standing basis
    // everywhere else on the page); published shows the head-to-head only
    // where the house filed one of its own
    if (pub) {
      if (!p.tppAlt) return null;
      const m = +(p.tppAlt.alp - p.tppAlt.onp).toFixed(1);
      return { m, who: m >= 0 ? "alp" : "onp", lab: m >= 0 ? "ALP" : "ON",
               color: m >= 0 ? "var(--alp)" : "var(--onp)",
               segs: [{ v: p.tppAlt.alp, color: "var(--alp)" }, { v: p.tppAlt.onp, color: "var(--onp)" }],
               note: " on the published ALP v One Nation matchup" };
    }
    if (p.alpOnImp == null) return null;
    const on = +(100 - p.alpOnImp).toFixed(1);
    const m = +(p.alpOnImp - on).toFixed(1);
    return { m, who: m >= 0 ? "alp" : "onp", lab: m >= 0 ? "ALP" : "ON",
             color: m >= 0 ? "var(--alp)" : "var(--onp)",
             segs: [{ v: p.alpOnImp, color: "var(--alp)" }, { v: on, color: "var(--onp)" }],
             note: " on the implied ALP v One Nation basis (primaries at the site’s ALP–ON flow set)" };
  }
  if (measure === "lnponp") {
    if (!p.tppAlt2) return null;
    const m = +(p.tppAlt2.lnp - p.tppAlt2.onp).toFixed(1);
    return { m, who: m >= 0 ? "lnp" : "onp", lab: m >= 0 ? "L/NP" : "ON",
             color: m >= 0 ? "var(--lnp)" : "var(--onp)",
             segs: [{ v: p.tppAlt2.lnp, color: "var(--lnp)" }, { v: p.tppAlt2.onp, color: "var(--onp)" }],
             note: " on the published L/NP v One Nation matchup" };
  }
  if (measure === "3cp") {
    if (!p.tpp3) return null;
    const e = [["alp", "ALP", p.tpp3.alp, "var(--alp)"], ["lnp", "L/NP", p.tpp3.lnp, "var(--lnp)"], ["onp", "ON", p.tpp3.onp, "var(--onp)"]]
      .sort((a, b) => b[2] - a[2]);
    const margin = +(e[0][2] - e[1][2]).toFixed(1);
    return { m: e[0][0] === "alp" ? margin : -margin, who: e[0][0], lab: e[0][1], color: e[0][3],
             segs: [{ v: p.tpp3.alp, color: "var(--alp)" }, { v: p.tpp3.lnp, color: "var(--lnp)" }, { v: p.tpp3.onp, color: "var(--onp)" }],
             note: ` over ${e[1][1]} on the published 3-cornered figures` };
  }
  // ALP v L/NP follows the table's basis too. Published shows the pollster's
  // own pair (undecided-inclusive where that is how the house releases it;
  // latest-table rows name the same fields alp2pp/lnp2pp) – a missing half
  // completes the pair rather than leaving the lead blank.
  if (pub) {
    if (p.alp == null && p.alp2pp == null) return null;   // no published 2PP this wave
    const alp = p.alp2pp != null ? p.alp2pp : p.alp;
    const lnp = p.lnp2pp != null ? p.lnp2pp : p.lnp;
    const lnpV = lnp != null ? lnp : 100 - alp;
    const m = +(alp - lnpV).toFixed(1);
    return { m, who: m >= 0 ? "alp" : "lnp", lab: m >= 0 ? "ALP" : "L/NP",
             color: m >= 0 ? "var(--alp)" : "var(--lnp)",
             segs: [{ v: alp, color: "var(--alp)" }, { v: lnpV, color: "var(--lnp)" }],
             note: " on the two-party ALP v L/NP measure" };
  }
  // implied 2PP in margin form – the same figure the Implied 2PP column
  // beside it shows, so the two columns can never disagree about the basis
  // (alpImp rides both row shapes: the archive's and the Latest table's).
  // A pair computed from one table always sums to 100, so there's no
  // undecided-inclusive remainder to complete.
  if (p.alpImp == null) return null;
  const alp = p.alpImp, lnpV = +(100 - p.alpImp).toFixed(1);
  const m = +(alp - lnpV).toFixed(1);
  return { m, who: m >= 0 ? "alp" : "lnp", lab: m >= 0 ? "ALP" : "L/NP",
           color: m >= 0 ? "var(--alp)" : "var(--lnp)",
           segs: [{ v: alp, color: "var(--alp)" }, { v: lnpV, color: "var(--lnp)" }],
           note: " on the implied 2PP (the poll’s primaries at 2025-election preference flows)" };
}

// the table's after-preferences cell, in the shape the direction and approval
// cells set: the signed margin (inked in the leader's party colour) over a
// micro split bar of the matchup shares, so the row reads figure-over-split
// whatever the measure. The wrapper and bar reuse .arch-appr's geometry
// rather than a parallel set of lead rules. A pair published
// undecided-inclusive doesn't sum to 100 – the bar's base shows through as
// the remainder, exactly like an approval cell's don't-know gap.
// A primary-vote margin to stand in for the missing 2PP, where a caller asks
// for it: the Latest table passes primaryFallback so a row with no
// after-preferences figure still shows what the poll DID publish, flagged as
// primary so it can't be read as a two-party lead. The archive never passes
// it – its held-by filter and sort run off archLeadInfo directly, and a
// primary margin must not leak into that ordering. Display-only, same opt-in
// principle as the 3cp derivation this file already notes inline.
// The margin runs against the poll's STRONGEST rival, not always the
// Coalition: One Nation's primary now tops the L/NP vote in some waves, so an
// "ALP +10" vs a third-placed Coalition would hide that Labor actually
// trails One Nation. The note names the rival so the margin can't be misread.
function primaryLeadInfo(p) {
  if (!p.p || p.p.alp == null || p.p.lnp == null) return null;
  const opp = [["lnp", "L/NP", p.p.lnp, "var(--lnp)"], ["onp", "ON", p.p.onp, "var(--onp)"], ["grn", "GRN", p.p.grn, "var(--grn)"]]
    .filter((e) => e[2] != null)
    .sort((a, b) => b[2] - a[2])[0];
  const m = +(p.p.alp - opp[2]).toFixed(1);
  const alpWins = m >= 0;
  return { m, primary: true, who: alpWins ? "alp" : opp[0],
           lab: alpWins ? "ALP" : opp[1],
           color: alpWins ? "var(--alp)" : opp[3],
           segs: [{ v: p.p.alp, color: "var(--alp)" }, { v: opp[2], color: opp[3] }],
           note: ` over ${alpWins ? opp[1] : "ALP"} on primary votes – the poll published no after-preferences figure` };
}
function ArchLead({ p, measure, primaryFallback, basis }) {
  const li = archLeadInfo(p, measure, basis) ||
             (primaryFallback && measure === "lnp" ? primaryLeadInfo(p) : null);
  if (!li) return <span className="dash"
    title={measure === "lnponp" || measure === "3cp"
      ? "This pollster didn’t publish the selected matchup this wave"
      : basis === "resp"
        ? (measure === "onp"
          ? "This pollster didn’t publish the selected matchup this wave"
          : "This pollster published no two-party figure this wave")
        : "No implied figure – this poll never filed a full primary set the flow tables can read"}>—</span>;
  return (
    <div className="arch-appr"
         title={`${li.lab} leads by ${Math.abs(li.m).toFixed(1)}${li.note}`}>
      {/* who leads is SAID, not left to the colour: "ALP +2.8", "ON +0.4" */}
      <span className="netv" style={{ color: inkOf(li.color) }}>
        <span className="lead-who">{li.lab}</span>{" "}+{Math.abs(li.m).toFixed(1)}
        {li.primary && <>{" "}<span className="facet-flag">primary</span></>}
      </span>
      {/* The margin drawn out from a centre tie line, the first-named party to
          the left: the old bar split 52px by the two shares, so +0.8 and +9.8
          were the same picture. Full half-width is an 8-point lead - the
          span where polls actually disagree; anything wider pins. */}
      <div className="lead-bar" aria-hidden="true">
        <span className={"lead-bar-fill " + (li.m >= 0 ? "from-r" : "from-l")} style={{ background: li.color,
          width: Math.min(50, Math.abs(li.m) * 6.25) + "%",
          [li.m >= 0 ? "right" : "left"]: "50%" }}></span>
      </div>
    </div>
  );
}
// full per-poll breakdown for an ARCHIVE poll – mirrors the Latest-polls
// detail, but driven off the archive row shape (alp/lnp 2PP, p primary, ppm,
// appr). The archive row prints no client and no published DATE in any
// column at any width, so the meta line owns both outright – left untagged,
// never width-hidden.
/* a zero is signed "+0.0" like the 2PP agg. effect row beside it: these are
   measured moves that rounded to nothing, and a bare 0.0 in a column of
   signed figures looked like a different kind of number */
const signed1 = (v) => { const d = Math.round(v * 10) / 10; return (d < 0 ? "\u2212" : "+") + Math.abs(d).toFixed(1); };
function ArchPollDetail({ p, onBack, backLabel }) {
  const { PollLedger, pubStamp, releaseMetaRows, EffLines, soloNote } = window;
  /* The archive stores the unsure share and its change; the Latest table
     derives the residual instead. Same reading, two shapes – so the ledger
     takes the segments already built rather than guessing which it has. */
  const dirSegments = p.dir ? [
    { label: "Right direction", value: p.dir.right, color: "var(--mood-pos)",
      delta: p.dir.chg ? { v: p.dir.chg.right, refDate: p.dir.ref } : null },
    { label: "Unsure", value: p.dir.unsure, resid: true },
    { label: "Wrong track", value: p.dir.wrong, color: "var(--mood-neg)",
      delta: p.dir.chg ? { v: p.dir.chg.wrong, refDate: p.dir.ref } : null },
  ] : null;

  /* The meta items as a list rather than loose children, so the controls
     bracketed to the right of the band sit clear of them. */
  const metaItems = [
    p.client && <span className="pd-meta-i" key="client"><span className="pd-meta-k">{p.conf ? "Gauge" : "Commissioned by"}</span>
      <span className="pd-meta-v">{p.client}</span></span>,
    <span className="pd-meta-i" key="field"><span className="pd-meta-k">Fieldwork</span>
      <span className="pd-meta-v">{p.fieldPending ? rdFieldTbc(p) : p.field}</span></span>,
    /* The date the poll came OUT, and the hour where the release recorded
       one. This line has always been labelled "Published" and has always
       printed `fullDate`, which is the last day of FIELDWORK - the same
       substitution the Latest-polls column was corrected for, still being
       made one tab across. Where no publication date was recorded the
       fieldwork end still stands in, but now says that it is doing so. */
    <span className="pd-meta-i" key="pub"><span className="pd-meta-k">Published</span>
      <span className="pd-meta-v">
        {pubStamp(p.published, { year: true })
          || <span className="pd-est"
                   title="Publication date not recorded for this poll – showing the last day of fieldwork">
               {p.fullDate}
             </span>}
      </span>
    </span>,
    /* one row: the raw count and what it is worth after weighting are one
       fact about one sample (builder shared with Latest polls) */
    <span className="pd-meta-i" key="sample"><span className="pd-meta-k">Sample</span>
      <span className="pd-meta-v">{window.sampleValue(p)}</span></span>,
    /* the single-territory readings the wave also carries (sentence built
       beside sampleValue so every band voices it the one way) */
    p.solo && soloNote && <span className="pd-meta-i" key="solo"><span className="pd-meta-k">Territory readings</span>
      <span className="pd-meta-v">{soloNote(p)}</span></span>,
    /* signed to one decimal, with a true minus (U+2212) rather than a hyphen -
       these read as figures, not as a range dash or a word break. One clause
       per contest the wave can be held against, in the 2PP agg. effect row's
       shape ("+0.6 for ALP vs L/NP; −0.4 for ALP vs ON"): the rows used to
       read the classic pair alone whatever the page was showing, and a
       house can sit on the field for ALP v L/NP while two points off it on
       ALP v ON. Basis follows the table – implied (the default) or the
       pollsters' published figures – and the wording says which. */
    (p.leanLnp != null || p.leanOn != null) && <span className="pd-meta-i" key="lean"><span className="pd-meta-k">Poll lean</span>
      <span className="pd-meta-v">
        {[p.leanLnp != null && <React.Fragment key="l">{signed1(p.leanLnp)} for ALP vs L/NP</React.Fragment>,
          p.leanOn != null && <React.Fragment key="o">{signed1(p.leanOn)} for ALP vs ON</React.Fragment>]
          .filter(Boolean).reduce((acc, x, i) => (i ? [...acc, "; ", x] : [x]), [])}
        <span className="pd-s-note">, against the {p.pubBasis ? "published" : "implied"} average of the other polls fielded around it</span>
      </span></span>,
    (p.hfxLnp != null || p.hfxOn != null) && <span className="pd-meta-i" key="hfx"><span className="pd-meta-k">House effect</span>
      <span className="pd-meta-v">
        {[p.hfxLnp != null && <React.Fragment key="l">{signed1(p.hfxLnp.v)} for ALP vs L/NP</React.Fragment>,
          p.hfxOn != null && <React.Fragment key="o">{signed1(p.hfxOn.v)} for ALP vs ON</React.Fragment>]
          .filter(Boolean).reduce((acc, x, i) => (i ? [...acc, "; ", x] : [x]), [])}
        <span className="pd-s-note">, against the {p.pubBasis ? "published" : "implied"}-basis consensus</span>
      </span></span>,
    /* the pollster's own pages, in the same grid so their values sit on
       the band's axis (builder shared with Latest polls) */
    ...(releaseMetaRows ? releaseMetaRows(p) : []),
    /* the wave's pull on the standing aggregates closes the band – the last
       rows of the same grid as the provenance above */
    EffLines && p.eff && <EffLines key="aggEff" eff={p.eff} />,
  ].filter(Boolean);

  const controls = [
    /* the way back rides the line that already describes this poll, rather
       than inventing a band of its own above the panel */
    onBack && (
      <button className="back-to-chart" key="back" onClick={(e) => { e.stopPropagation(); onBack(); }}>
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor"
             strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M19 12H5M11 18l-6-6 6-6" />
        </svg>
        Back to {backLabel || "the chart"}
      </button>
    ),
    /* Corrections are nearly always about ONE poll, and the reader who has a
       row open is looking at the figure they doubt. The form lives on
       /feedback/ now (a standalone page; it used to be the footer's form,
       seeded through window.AP.reportPoll), so this deep link carries the
       seed there as ?msg= instead - the pollster and field dates, the two
       things that identify a row in data/polls.json, arrive already written
       rather than being retyped from memory.

       "YouGov, 18-24 Aug 2026 – ". The year is the point of the difference:
       the seeded line is what identifies a row in data/polls.json, and a
       fieldwork range without one stops doing that the moment the archive
       holds a second August. Taken from the row's own year where it carries
       one, and off the ISO fieldwork-end date otherwise, because the two
       tables this is opened from have different row shapes and only one of
       them names the year. "Fielded" is dropped: everything after the comma
       is a date, so the word was only telling the reader which kind, and the
       form's own label already asks for the pollster and field dates. */
    (() => {
      const yr = p.year != null ? p.year
        : /^\d{4}-/.test(p.released || "") ? Number(p.released.slice(0, 4))
        : null;
      const when = p.fieldPending ? "TBC" : p.field ? p.field + (yr ? " " + yr : "")
        : p.fullDate ? p.fullDate : "";
      return (
        <a className="back-to-chart pd-report" key="report"
           href={`/old/feedback/?msg=${encodeURIComponent(`${p.pollster}${when ? ", " + when : ""} – `)}`}
           title="Report an error in this poll" aria-label="Report an error in this poll"
           onClick={(e) => e.stopPropagation()}>
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor"
               strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
          </svg>
          <span className="pd-report-lbl">Report an error</span>
        </a>
      );
    })(),
  ].filter(Boolean);

  /* The band's split: what the poll IS occupies the left region and wraps on
     itself; what the reader can DO is docked to the band's top-right corner,
     on the first line beside published and sample, however many lines the
     metadata runs to. The pair stays together under nowrap; where even the
     pair doesn't fit, the container query drops the button's label and
     leaves the icon. */

  return (
    <div className="poll-detail">
      <div className="pd-meta pd-meta-split">
        <span className="pd-meta-items">{metaItems}</span>
        {controls.length > 0 && <span className="pd-meta-tail">{controls}</span>}
      </div>
      <PollLedger r={p} dirSegments={dirSegments} />
    </div>
  );
}

// data-content tags – shown on each archive row and used as filters, so you can
// see (and select for) what a poll actually measures without expanding it.
const POLL_TAGS = [
  { id: "2pp",   label: "2PP",   title: "Two-party preferred – one matchup (ALP v L/NP)" },
  { id: "2x2pp", label: "2×2PP", title: "Two 2PP matchups – e.g. ALP v L/NP and ALP v ON" },
  { id: "3x2pp", label: "3×2PP", title: "Three 2PP matchups – ALP v L/NP, ALP v ON, and L/NP v ON" },
  { id: "3pp",   label: "3PP",   title: "Three-way party-preferred – ALP / L/NP / ON in one distribution" },
  { id: "ppm",   label: "PPM",   title: "Preferred prime minister" },
  { id: "aprv",  label: "Aprv",  title: "Leader approval (approve − disapprove)" },
  { id: "fav",   label: "Fav",   title: "Leader favourability (positive − negative)" },
  { id: "seats", label: "Seats", title: "Modelled seat projection with range – MRP polls only" },
  { id: "dir",   label: "Dir",   title: "National direction – right direction / wrong track" },
  { id: "iss",   label: "Iss",   title: "Issues – what voters say matters, and the party rated best on it" },
  { id: "conf",  label: "Conf",  title: "Confidence – an economic-confidence gauge's published release" },
];
const POLL_TAG_META = Object.fromEntries(POLL_TAGS.map((t) => [t.id, t]));
/* a client's name as a reader is likelier to type it, for the names that
   abbreviate themselves: the haystack carries the alias beside the printed
   name, so "australian financial review" finds AFR's polls too */
const AP_CLIENT_ALIASES = {
  "afr": "australian financial review",
  "smh/age": "sydney morning herald the age",
  "australia inst.": "australia institute",
};
/* the confidence facet's ⇄ flip: the four gauges are two PUBLISHER pairs
   (gen-data's CONF_LANES names), and the table lists one pair at a time –
   consumer (ANZ–Roy Morgan, Westpac–MI) by default, business (Roy Morgan,
   NAB) after the flip. Present off this set means consumer */
const CONF_BUS_LANES = new Set(["business", "nabBusiness"]);
/* URL state for the archive's two multi-selects (pollsters w=, tags h=) rides
   as a bitmask, same scheme as the cycles tab's ?c=: bit i = order[i]
   selected, rendered in base 36 and prefixed "b" – a shape no legacy value
   can take (every house name carries a space or "&", and no tag id is b
   followed by base36 digits), so old comma-joined links and mask links parse
   under one param. The orderings are FROZEN and append-only: a house or tag
   that arrives later takes a NEW high bit at the end, and bits naming things
   no longer in the archive are dropped, never trusted – an old link can
   never re-decode to different selections. Future houses APPEND to
   URL_HOUSES, in arrival order, never a re-sort. */
const URL_HOUSES = [
  "Agenda C Synesis", "DemosAU", "Essential", "Fox & Hedgehog", "Freshwater",
  "Newspoll", "RedBridge/Accent", "Resolve", "Roy Morgan", "Spectre Strategy",
  "Wolf & Smith", "YouGov", "SEC Newgate", "Ipsos",
  // the confidence facet's gauges are publishers, not pollsters – Roy
  // Morgan's business index reuses "Roy Morgan" above, so only the three
  // new names take fresh bits
  "ANZ–Roy Morgan", "Westpac–MI", "NAB",
  // display-only no-aggregate houses still get bits so their archive links survive
  "EMRS (Tas)",
];
const archMask = (order, set) => {
  let m = 0;
  order.forEach((name, i) => { if (set.has(name)) m += 2 ** i; });
  return "b" + m.toString(36);
};
/* Returns null when raw is not the mask form, so the caller falls back to
   the legacy comma-list path; bits beyond a frozen order decode to nothing. */
const archUnpack = (raw, order) => {
  if (!/^b[0-9a-z]+$/.test(raw || "")) return null;
  const v = parseInt(raw.slice(1), 36);
  const s = new Set();
  order.forEach((name, i) => { if (v % 2 ** (i + 1) >= 2 ** i) s.add(name); });
  return s;
};
function pollTagIds(p) {
  const a = p.appr || {};
  const hasNet = a.albNet != null || a.taylorNet != null || a.hansonNet != null;
  const t = [];
  // count of two-party head-to-head matchups published: ALP v L/NP, ALP v ON,
  // L/NP v ON. One → 2pp, two → 2×2pp, three → 3×3pp (tiered, not additive).
  const nMatch = (p.alp != null ? 1 : 0) + (p.tppAlt ? 1 : 0) + (p.tppAlt2 ? 1 : 0);
  if (nMatch >= 3) t.push("3x2pp");
  else if (nMatch === 2) t.push("2x2pp");
  else if (nMatch === 1) t.push("2pp");
  if (p.tpp3) t.push("3pp");          // a genuine three-cornered party-preferred (3CP)
  if (window.ppmContests(p).length) t.push("ppm");
  // metric is per leader, so one poll can carry BOTH tags (e.g. Resolve:
  // approval for the majors, favourability/likeability for Hanson)
  const mb = a.metricBy || {};
  let anyAprv = false, anyFav = false;
  for (const [id, nk] of [["alb", "albNet"], ["taylor", "taylorNet"], ["hanson", "hansonNet"]]) {
    // a leader can carry BOTH measures in one wave, so each is tagged on its own
    const alt = a.alt && a.alt[id];
    if (alt) { if (alt.metric === "fav") anyFav = true; else anyAprv = true; }
    if (a[nk] == null) continue;
    if (mb[id] === "fav") anyFav = true; else anyAprv = true;
  }
  if (anyAprv) t.push("aprv");
  if (anyFav) t.push("fav");
  if (p.seats && p.seats.p) t.push("seats");
  if (p.dir) t.push("dir");
  if (p.iss) t.push("iss");
  if (p.conf) t.push("conf");
  return t;
}

/* ---- filter bar ----------------------------------------------------------
   The archive is the most multifaceted thing here: 149 polls from 17 houses,
   each publishing a different subset of nine measures. The controls for that
   used to sit on screen ALL AT ONCE – a search box, seventeen pollster chips
   over two rows, four time buttons, nine data-type chips, three matchups and
   three lead-holders: thirty-six controls stacked four rows deep before the
   first poll. Everything was reachable and nothing was findable, and the one
   thing you could never see was which of the thirty-six were actually on.

   So the surface is inverted. One row at rest – search, and a button per
   FACET of the question ("who ran it", "when", "what's in it"). Each opens a
   panel with the options and, beside each option, how many polls it would
   leave given everything else already set. What IS on shows underneath as
   removable pills, which is the only state a reader has to keep in their head.

   A popover is a listbox, not a dialog: click outside or press Escape to
   close, and focus goes back to the button that opened it. */
/* `on` is the lit state - "something is applied here". It normally follows
   the summary, because in the filter bar a summary IS what is applied. The
   past-cycles board carries a summary at rest too ("32 terms since 1943" is
   the roll its chips used to show by existing), so it says outright whether
   the reader has actually done anything; a button that looked pressed in
   from the first paint would be saying the same word for both. */
/* `inline` opens the panel IN THE FLOW, below the whole bar it sits in,
   instead of floating over what follows. The past-cycles board is the case:
   what follows is the very chart it filters, and a floating board ~450px
   deep hid that chart entirely - so every click drew or dropped a line the
   reader could not see, and the row-hover highlight lit a chart under the
   panel. In the flow the chart moves down and stays in view. Because opening
   it shifts the page, a click elsewhere does not close it: the page would
   jump out from under the pointer mid-click. The button and Escape do. */
function FilterPop({ id, label, summary, on, open, setOpen, inline, children }) {
  const box = useRef(null), panel = useRef(null);
  const isOpen = open === id;
  const [flip, setFlip] = useState(false);
  React.useEffect(() => {
    if (!isOpen) { setFlip(false); return; }
    const onDown = (e) => { if (!inline && box.current && !box.current.contains(e.target)) setOpen(null); };
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(null);
      const b = box.current && box.current.querySelector(".ap-popbtn");
      if (b) b.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [isOpen]);
  // a panel that would hang off the right edge hangs off its button's right
  // edge instead – measured, because which button that is depends on the width
  React.useLayoutEffect(() => {
    if (inline || !isOpen || !panel.current) return;
    const r = panel.current.getBoundingClientRect();
    if (r.right > window.innerWidth - 8) setFlip(true);
  }, [isOpen]);
  const panelEl = isOpen && (
    <div className={"ap-panel" + (inline ? " ap-panel-inline" : flip ? " flip" : "")}
         ref={panel} role="group" aria-label={label}>{children}</div>
  );
  const button = (
    <button type="button" className={"ap-popbtn" + ((on == null ? !!summary : on) ? " on" : "")
                                     + (isOpen ? " open" : "")}
            aria-expanded={isOpen} aria-haspopup={inline ? undefined : "true"}
            onClick={() => setOpen(isOpen ? null : id)}>
      <span className="ap-popbtn-lab">{label}</span>
      {summary && <span className="ap-popbtn-val">{summary}</span>}
      <svg className="ap-caret" viewBox="0 0 24 24" width="11" height="11" fill="none"
           stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  );
  // inline: the panel is the bar's sibling item, so it can take the bar's
  // full width on a line of its own (.ap-panel-inline)
  if (inline) return <><div className="ap-pop" ref={box}>{button}</div>{panelEl}</>;
  return <div className="ap-pop" ref={box}>{button}{panelEl}</div>;
}
/* One option row, whether it behaves as a checkbox (pollsters, data types) or
   a radio (time). The count is what makes the panel worth opening: it is
   computed against every OTHER active filter, so it answers "how many polls
   would this leave", not "how many exist somewhere". */
function PopRow({ on, radio, label, note, n, onClick }) {
  return (
    <button type="button" className={"ap-check" + (on ? " on" : "") + (radio ? " radio" : "")}
            role={radio ? "radio" : "checkbox"} aria-checked={on} onClick={onClick}>
      <span className="ap-tick" aria-hidden="true"></span>
      <span className="ap-check-lab">{label}{note && <span className="ap-check-note">{note}</span>}</span>
      {n != null && <span className="ap-check-n">{n}</span>}
    </button>
  );
}

// ====================================================================
// VariancePanel – how far apart the polls sit, against the spread that
// sampling error alone would produce.  Primaries are the default measure
// set even on the 2PP facet (the poll table below defaults to the 2PP, so
// the panel opens on the set a reader can't see in it); the in-panel
// 2PP | Primaries toggle flips between them (leadership keeps its own
// set, untoggled).
//
// Deliberately computed over EVERY poll in the archive, never the
// filtered subset: "how much do pollsters disagree" is a property of the
// industry, and filtering to one house would make it meaningless.  The
// date range still moves the chart window, because that's just framing.
// ====================================================================
/* the in-panel choice between the two voting views – the 2PP matchups, or
   the ALP / L/NP / ON primaries (the same trio the archive table offers) */
const VAR_VOTE_VIEWS = [{ id: "twopp", label: "2PP" }, { id: "primary", label: "Primaries" }];

function VariancePanel({ facet, rangeId }) {
  const { D, discord, discordFacet, discordRead, rangeDomain, buildXTicks, monthLabelFull } = window.AP;
  const narrow = useNarrow();
  const [hidden, setHidden] = useState({});
  // primaries lead even on the 2PP facet – the poll table below already
  // defaults to the 2PP, so defaulting the panel to it too would chart the
  // same set a reader just scrolled past (the parent remounts this panel
  // per facet, so a facet switch re-seeds); the in-panel toggle flips back
  const [view, setView] = useState(facet === "twopp" ? "primary" : facet);

  // a measure with no computable window anywhere (e.g. Hanson's net, polled
  // by too few houses at a time) is dropped rather than shown as a flat gap
  /* The two Labor contests list in the order the hero uses — the rival Labor
     is doing worst against first (latest.rivalLead), each contest's implied
     reading (the page's default basis) ahead of its published one. A reader
     who has just seen the headline open on ALP v ON should not meet a legend
     here leading with the other one. Facets without a ranked pair are
     untouched. */
  const rivalFirst = (D.latest && D.latest.rivalLead) || "alp_lnp";
  const RIVAL_ORDER = rivalFirst === "alp_on"
    ? ["tpp_alpon_imp", "tpp_alpon", "tpp_alp_imp", "tpp_alp"]
    : ["tpp_alp_imp", "tpp_alp", "tpp_alpon_imp", "tpp_alpon"];
  const rank = (id) => { const i = RIVAL_ORDER.indexOf(id); return i < 0 ? RIVAL_ORDER.length : i; };
  const rows = discordFacet(view).slice()
    .sort((a, b) => rank(a.id) - rank(b.id))
    .map((m) => ({ m, pts: discord(m.id) }))
    .filter((r) => r.pts.some((d) => d.sigma != null));
  if (!rows.length) return null;

  const xDomain = rangeDomain(rangeId);
  const inWin = (d) => d.x >= xDomain[0] - 0.02 && d.x <= xDomain[1];
  const shown = rows.filter((r) => !hidden[r.m.id]);
  const vis = shown.length ? shown : rows;      // never blank the chart entirely

  const chartSeries = rows.map((r) => ({
    id: r.m.id, label: r.m.label, color: r.m.color, width: 3, dashed: !!r.m.dashed,
    opacity: hidden[r.m.id] ? 0 : 1, endLabel: r.m.label,
    points: r.pts.filter((d) => d.sigma != null && inWin(d))
      .map((d) => ({ x: d.x, y: d.sigma, note: d.R.toFixed(2) + "×" })),
  })).filter((s) => s.points.length > 1);

  // Within a facet every measure's sampling floor is near enough the same
  // curve (similar shares, similar samples), so ONE band carries it – a line
  // dipping into the shaded region is tighter than chance allows.
  const floorPts = D.MONTHS.map((ym, i) => {
    const fs = vis.map((r) => r.pts[i]).filter((d) => d && d.floor != null).map((d) => d.floor);
    return fs.length ? { x: D.mx(ym), y0: 0, y1: fs.reduce((s, v) => s + v, 0) / fs.length } : null;
  }).filter((d) => d && inWin(d));

  const spine = D.MONTHS.map((ym) => ({ x: D.mx(ym), y: 0 })).filter(inWin);
  const spineYm = D.MONTHS.filter((ym) => inWin({ x: D.mx(ym) }));

  const vals = [];
  chartSeries.forEach((s) => { if (s.opacity !== 0) s.points.forEach((p) => vals.push(p.y)); });
  floorPts.forEach((d) => vals.push(d.y1));
  const step = Math.max(...vals) > 6 ? 2 : 1;
  const { domain, ticks } = fitDomain(vals.length ? vals : [0, 1], step, 0);

  // latest computable reading per measure – the pollsters' current standing
  const latest = rows.map((r) => {
    const pts = r.pts.filter((d) => d.sigma != null);
    return { m: r.m, d: pts[pts.length - 1] };
  });
  const unitNote = view === "leadership" ? "net approval points" : "percentage points";

  return (
    <section className="ap-var" id="poll-disagreement">
      <div className="ap-var-head">
        <div>
          <h3 className="ap-var-title">Poll disagreement</h3>
          <p className="card-sub">
            How far apart the polls sit, against the spread sampling error alone would produce.
            The shading is that chance floor – a line inside it means the houses are running tighter
            than random sampling permits. Measured across all {D.individualPolls.length} polls.
            {view === "twopp" && <>{" "}Each two-party contest is drawn on both bases. The
            {" "}<em>as published</em> line (dashed) spreads the figure each house prints – its own
            allocation, which is where herding lives – and so covers only the waves that publish a pair;
            the <em>implied</em> line spreads every full-primary wave read through one shared flow
            table, so it is the houses disagreeing about the primaries, in two-party units.</>}
          </p>
        </div>
        <div className="legend">
          {latest.map(({ m, d }) => {
            const read = discordRead(d.R);
            return (
              <button key={m.id} type="button"
                      className={"legend-chip" + (hidden[m.id] ? " off" : "") + (m.dashed ? " dashed" : "")}
                      aria-pressed={!hidden[m.id]}
                      title={m.label + " – " + d.sigma.toFixed(2) + "pp spread vs a " + d.floor.toFixed(2) + "pp floor, " + read.label.replace(/^./, (ch) => ch.toUpperCase())}
                      onClick={() => setHidden((h) => ({ ...h, [m.id]: !h[m.id] }))}>
                {/* a dashed series gets a dashed swatch, in its own colour */}
                <span className="legend-swatch" style={m.dashed ? { borderTopColor: m.color } : { background: m.color }}></span>
                <span className="legend-name">{m.label}</span>
                <span className={"legend-val vr-" + read.id}>{d.R.toFixed(2)}×</span>
              </button>
            );
          })}
        </div>
      </div>

      {(facet === "twopp" || facet === "primary") && (
        <div className="ap-var-ctl">
          <TextToggle value={view === "primary" ? "primary" : "twopp"} onChange={setView}
                      options={VAR_VOTE_VIEWS} ariaLabel="Disagreement measure" />
        </div>
      )}

      <TrendChart
        key={"var-" + view + "-" + rangeId}
        height={narrow ? 500 : 300} xDomain={xDomain} yDomain={domain} yTicks={ticks}
        unit="pp" axisFont={narrow ? 28 : 15} pad={{ l: 54, r: 20, t: 18, b: 40 }}
        xTicks={buildXTicks(xDomain[0], xDomain[1])}
        areas={[{ id: "floor", color: "var(--ink-faint)", opacity: 0.14, points: floorPts }]}
        series={chartSeries} spine={spine}
        tooltipTitle={(i) => monthLabelFull(spineYm[i])}
        extraRows={(i) => {
          const f = floorPts.filter((d) => d.x === (spine[i] || {}).x)[0];
          return f ? [{ label: "Chance floor", value: f.y1.toFixed(2) + "pp" }] : [];
        }}
        fmt={(v) => v.toFixed(2)}
      />

      <div className="ap-var-read">
        {latest.map(({ m, d }) => {
          const read = discordRead(d.R);
          const readTerm = { chance: "chance-consistent", mild: "mild-divergence", wide: "real-disagreement" }[read.id];
          return (
            <div key={m.id} className={"vr-tile" + (hidden[m.id] ? " off" : "")}>
              <span className="vr-name" style={{ color: inkOf(m.color) }}>{m.label}</span>
              <span className="vr-sigma">{d.sigma.toFixed(2)}<em>pp</em></span>
              {readTerm ? (
                <button type="button"
                  className={"vr-pill vr-" + read.id + " hi-term"}
                  title={"What " + read.label + " means"}
                  onClick={() => window.AP.openTerm && window.AP.openTerm(readTerm, "Poll disagreement")}>
                  {read.label}
                </button>
              ) : (
                <span className={"vr-pill vr-" + read.id}>{read.label}</span>
              )}
              <span className="vr-sub">
                {d.R.toFixed(2)}× the {d.floor.toFixed(2)}pp floor
                {d.excess > 0.05 && <>, {d.excess.toFixed(2)}pp unexplained</>}
              </span>
            </div>
          );
        })}
      </div>

      <p className="table-hint ap-var-note">
        The ratio of spread to floor reads: under 0.80× herded, around 1× as close as sampling
        allows, over 1.20× genuinely apart.
      </p>
      <HowTo cls="table-hint ap-var-note" paras={[
        <>Spread is the recency-weighted standard deviation of each poll’s distance from {view !== "leadership" && D.latest.primaryModel && !(D.latest.method && D.latest.method.kind === "kalman") ? "the site’s estimate at its fieldwork" : "a local trend"},
        in {unitNote} – recency-weighted only, because weighting by sample size would mute exactly the
        small divergent polls being measured.</>,
        <>The floor is what a design effect of {window.AP.DISC.DEFF} and each poll’s own sample size predict.</>,
        view === "leadership" && <>Leadership residuals are pooled within each leader-era and metric, so the Ley → Taylor handover and the approval/favourability mix aren’t counted as pollsters disagreeing.</>,
      ]} />
    </section>
  );
}

// ====================================================================
// HOUSE LEAN – each pollster's house effect, traced month by month
// ====================================================================
/* Poll disagreement measures spread ACROSS houses; this panel traces the
   lean each house carries against the rest – the same estimate the
   aggregates subtract (federally the models' drifting leans, gen-data §2m/§2t;
   elsewhere the ±28-day consensus window with a 90-day evidence half-life),
   read as a monthly time series. A line settling
   onto zero is a house tracking the pack; one fading to zero is a house
   whose evidence has gone stale.

   Colours: a house is not a party, and on a chart ABOUT lean a red line
   shouts "Labor" before the legend is read. So the palette is a fixed
   categorical ladder of oklch slots, held off every party hue (ALP 27,
   ONP/OTH 58-70, GRN 150, LNP 250), assigned alphabetically so a new build
   can't reshuffle them under the reader. A house not yet catalogued falls
   back to a deterministic name-hash slot. The party colours the lines give
   up are spent on the GROUND instead – the chart's halves carry the ALP/LNP
   hues as a faint wash (lean-band-*, themed in template.html) so which side
   of zero a house walks on never needs reading off the axis. */
const HOUSE_LEAN_COLOURS = {
  "DemosAU":            "oklch(0.63 0.145 90)",
  "Essential":          "oklch(0.63 0.145 110)",
  "Fox & Hedgehog":     "oklch(0.63 0.145 128)",
  "Freshwater":         "oklch(0.63 0.145 165)",
  "Newspoll":           "oklch(0.63 0.145 185)",
  "RedBridge/Accent": "oklch(0.63 0.145 205)",
  "Resolve":            "oklch(0.63 0.145 225)",
  "Roy Morgan":         "oklch(0.63 0.145 268)",
  "Spectre Strategy":   "oklch(0.63 0.145 290)",
  "YouGov":             "oklch(0.63 0.145 312)",
};
function houseLeanColour(firm) {
  if (HOUSE_LEAN_COLOURS[firm]) return HOUSE_LEAN_COLOURS[firm];
  let h = 0;
  for (let i = 0; i < firm.length; i++) h = (h * 31 + firm.charCodeAt(i)) % 997;
  return "oklch(0.63 0.145 " + (99 + (h % 9) * 29) + ")";
}

/* House lean over time, keyed by measure: the 2PP trace gets the classic
   two-party ground (Labor above the line, Coalition below); a primary trace
   tints above-zero with its own party's wash and leaves below-zero neutral.
   Offered measures mirror the Poll-disagreement trio plus the 2PP. */
/* Two axes, not one. A "2PP lean" is under-specified twice over: on WHICH
   contest (Labor against the Coalition, or against One Nation) and on which
   BASIS (each house's published figure, or its primaries read through one
   frozen flow table). The panel used to offer a single "2PP" and mean the
   published Labor-v-Coalition one, which is now neither the site's headline
   contest nor its headline basis.

   So the measure picks the contest and a second control picks the basis,
   shown only for the two contests where basis means anything - a primary
   vote is a primary vote and nobody allocates it. The contests order
   themselves by latest.rivalLead, the rule the hero opens on. */
const LEAN_CONTESTS = {
  alp_on:  { imp: "onimp", pub: "onpub", label: "ALP v ON",
             phrase: { imp: "the implied ALP-v-One Nation share", pub: "the published ALP-v-One Nation share" },
             above: "lean-band-alp", below: "lean-band-onp",
             ground: "The ground is Labor red / One Nation orange around zero: a house inside the orange band runs ahead of the consensus on One Nation\u2019s share of the pairing, inside the red band ahead on Labor\u2019s." },
  alp_lnp: { imp: "imp", pub: "tpp", label: "ALP v L/NP",
             phrase: { imp: "the implied 2PP", pub: "the published 2PP" },
             above: "lean-band-alp", below: "lean-band-lnp",
             ground: "The ground is Labor red / Coalition blue around zero: a house inside the blue band runs ahead of the consensus on the Coalition\u2019s 2PP, inside the red band ahead on Labor\u2019s." },
};
const LEAN_PRIMARIES_LIST = [
  { id: "alp", label: "ALP" }, { id: "lnp", label: "L/NP" }, { id: "onp", label: "ON" },
];
const LEAN_BASES = [{ id: "imp", label: "implied" }, { id: "pub", label: "published" }];
const LEAN_BASIS_NOTE = {
  imp: "A lean here is a house\u2019s primaries running high or low \u2014 never its allocation method, which one frozen flow table holds identical for everyone.",
  pub: "A lean here mixes how a house\u2019s respondents answered with how it chose to allocate their preferences \u2014 the two are not separable on this basis.",
};
const LEAN_MEASURE_META = {
  alp: { phrase: "Labor’s primary vote", above: "lean-band-alp", below: "lean-band-ink",
         ground: "The ground colours the side of zero a house sits on: inside the red band it runs ahead of the consensus on Labor’s primary vote, below zero it trails it." },
  lnp: { phrase: "the Coalition’s primary vote", above: "lean-band-lnp", below: "lean-band-ink",
         ground: "The ground colours the side of zero a house sits on: inside the blue band it runs ahead of the consensus on the Coalition’s primary vote, below zero it trails it." },
  onp: { phrase: "One Nation’s primary vote", above: "lean-band-onp", below: "lean-band-ink",
         ground: "The ground colours the side of zero a house sits on: inside the tinted band it runs ahead of the consensus on One Nation’s primary vote, below zero it trails it." },
};

const LEAN_SURFACE = 1.0;   // pp — the lean chart's first gridline
function HouseLeanPanel({ rangeId }) {
  const { D, rangeDomain, buildXTicks, monthLabelFull } = window.AP;
  const narrow = useNarrow();
  const [hidden, setHidden] = useState({});
  /* Contests first, ordered by the same rivalLead the hero opens on, then the
     primaries. `measure` is a CONTEST id or a primary id; `basis` only bites
     on the former. */
  const rivalFirst = (D.latest && D.latest.rivalLead) || "alp_lnp";
  const contestIds = Object.keys(LEAN_CONTESTS)
    .sort((x, y) => (x === rivalFirst ? -1 : y === rivalFirst ? 1 : 0));
  const [measure, setMeasure] = useState(contestIds[0]);
  const [basis, setBasis] = useState("imp");
  /* What the copy-as-image composer needs and cannot read off the page: the
     houses live in a popover that is usually shut, and the measure and basis
     are toggles. Published as window.AP_LEAN_BOARD the way PastCyclesView
     publishes AP_CYC_BOARD – set after every render (the ref is filled below,
     once the rows exist), cleared on unmount. Hooks sit ahead of the early
     returns so their order never changes. */
  const boardRef = React.useRef(null);
  React.useEffect(() => { window.AP_LEAN_BOARD = boardRef.current; });
  React.useEffect(() => () => { window.AP_LEAN_BOARD = null; }, []);
  const contest = LEAN_CONTESTS[measure] || null;
  const leanKey = contest ? contest[basis] : measure;
  const meta = contest
    ? { phrase: contest.phrase[basis], above: contest.above, below: contest.below,
        ground: contest.ground, basis: LEAN_BASIS_NOTE[basis] }
    : (LEAN_MEASURE_META[measure] || LEAN_MEASURE_META.alp);
  const LEAN_MEASURES = [
    ...contestIds.map((id) => ({ id, label: LEAN_CONTESTS[id].label })),
    ...LEAN_PRIMARIES_LIST,
  ];
  // older dataset builds carry houseLean 2PP-only (flat) or not at all –
  // absence is never zero, so a measure with no emitted map folds the panel
  const leanMap = D.houseLean && D.houseLean[leanKey];
  if (!leanMap) return null;

  // gen-data emits only houses with >=3 polls of evidence – nobody is drawn
  // wobbling on nearly nothing
  const houses = Object.keys(leanMap).sort();
  if (!houses.length) return null;

  const xDomain = rangeDomain(rangeId);
  const inWin = (d) => d.x >= xDomain[0] - 0.02 && d.x <= xDomain[1];
  const rows = houses.map((firm) => {
    const all = leanMap[firm].map((d) => ({ x: D.mx(d.ym), y: d.v }));
    return { firm, color: houseLeanColour(firm), all, pts: all.filter(inWin) };
  });

  /* Eleven houses in near-neighbour hues were a tangle nobody could read by
     colour. With more than four on the chart, the houses leaning furthest
     stay at full strength and carry their names at the line's end; the rest
     recede to context. Four or fewer (a reader's own pick) are all named. */
  const shownN = rows.filter((r) => !hidden[r.firm]).length;
  /* past the first gridline, or failing three of those, the three furthest
     out - a quiet month still names its edges rather than fading every line */
  const byLean = rows.filter((r) => !hidden[r.firm])
    .sort((a, b) => Math.abs(b.all[b.all.length - 1].y) - Math.abs(a.all[a.all.length - 1].y));
  const named = new Set(byLean.filter((r, i) => i < 3 || Math.abs(r.all[r.all.length - 1].y) >= LEAN_SURFACE).map((r) => r.firm));
  const standsOut = (r) => named.has(r.firm);
  const chartSeries = rows.map((r) => ({
    id: r.firm, label: r.firm, color: r.color, width: 3,
    opacity: hidden[r.firm] ? 0 : (shownN > 4 && !standsOut(r) ? 0.35 : 1),
    endLabel: shownN <= 4 || standsOut(r) ? r.firm : undefined,
    points: r.pts,
  })).filter((s) => s.points.length > 1);
  if (!chartSeries.length) return null;

  const spine = D.MONTHS.map((ym) => ({ x: D.mx(ym), y: 0 })).filter(inWin);
  const spineYm = D.MONTHS.filter((ym) => inWin({ x: D.mx(ym) }));

  const step = 1;
  const vals = [step, -step];
  rows.forEach((r) => { if (!hidden[r.firm]) r.pts.forEach((p) => vals.push(p.y)); });
  const { domain, ticks } = fitDomain(vals, Math.max(...vals.map(Math.abs)) > 4 ? 2 : step, 0);

  // the standing each row wears comes from the FULL series, not the window
  const latest = rows.map((r) => ({ firm: r.firm, color: r.color, v: r.all[r.all.length - 1].y }));
  const leanStr = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "pp";
  /* The threshold is the chart's own first gridline (step = 1 above), so
     "surfaced" means "visibly outside the band" rather than a cutoff invented
     for the pill. Sorted by size: if the panel is going to name houses, it
     names the biggest lean first. */
  const leaners = latest.filter((e) => Math.abs(e.v) >= LEAN_SURFACE)
    .sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
  boardRef.current = {
    title: "House lean, " + (contest ? contest.label + ", " + (basis === "imp" ? "implied" : "published")
                                          : LEAN_MEASURES.find((m) => m.id === measure).label + " primary"),
    items: latest.map((e) => ({ name: e.firm, color: e.color, value: leanStr(e.v), off: !!hidden[e.firm] })),
    caption: meta.ground,
  };

  return (
    <section className="ap-lean" id="house-lean">
      <div className="ap-var-head">
        <div>
          <h3 className="ap-var-title">House lean</h3>
          <p className="card-sub">
            How far each pollster sits from the consensus of the houses polling around it{" "}
            {"on " + meta.phrase}, estimated month by month – the same{" "}
            <button type="button" className="hi-term"
              onClick={() => window.AP.openTerm && window.AP.openTerm("house-effect", "House lean")}>house effect</button>{" "}
            the aggregates subtract, shown as it has walked. The chart above spreads the houses
            against chance; this one tracks where each one stands.
            {meta.basis && <> {meta.basis}</>}
          </p>
        </div>
      </div>
      {/* Eleven houses is eleven chips over two rows before the chart starts,
          and on this panel every one of them is a chip saying "0.1pp" —
          nothing. The board folds them, and what stays on the surface is a
          house whose line has left the ±1pp band the chart draws its first
          gridline at: a lean past that is the only kind a reader can see on
          the chart without hunting for it, so it is the only kind worth
          spending surface on. Unlike the drift panels there is no pooled line
          to be outside of — the consensus IS the zero rule — so the threshold
          is the chart's own scale rather than an interval. */}
      <SeriesBoard id={"lean-" + measure} label="Houses" hidden={hidden} setHidden={setHidden}
        items={latest.map((e) => ({
          id: e.firm, color: e.color, name: e.firm, value: leanStr(e.v),
          note: Math.abs(e.v) >= LEAN_SURFACE ? "past ±1pp" : null,
        }))}
        quick={[
          { id: "all", label: "All", title: "Every house on the chart",
            on: latest.every((e) => !hidden[e.firm]), run: () => setHidden({}) },
          { id: "none", label: "None", title: "Clear the chart",
            on: latest.every((e) => hidden[e.firm]),
            run: () => setHidden(Object.fromEntries(latest.map((e) => [e.firm, true]))) },
        ].concat(leaners.length ? [{ id: "lean", label: "Past ±1pp",
            title: "Only the houses whose lean has left the band the chart's first gridline draws",
            on: latest.every((e) => !!hidden[e.firm] !== (Math.abs(e.v) >= LEAN_SURFACE)),
            run: () => setHidden(Object.fromEntries(latest.map((e) => [e.firm, Math.abs(e.v) < LEAN_SURFACE]))) }] : [])}
        surfaced={leaners.map((e) => ({ id: e.firm, color: e.color, name: e.firm, value: leanStr(e.v),
          title: e.firm + " is " + leanStr(e.v).replace("−", "-") + " against the consensus on "
                 + meta.phrase + " — click to clear its line" }))}
        foot={<>Click a house to draw or clear its line. Zero is the consensus of the
              houses polling around it, not a neutral the site defines &mdash; a house at zero
              agrees with its contemporaries, which is not the same as being right.</>} />

      <div className="ap-var-ctl">
        <TextToggle value={measure} onChange={setMeasure} options={LEAN_MEASURES}
                    ariaLabel="House-lean measure" />
        {/* Only the contests have a basis. A primary vote is a primary vote.
            The word "basis" is carried, not implied: without it the two
            toggles read as one seven-item list and "ON | implied" looks like
            two more measures rather than a different question. */}
        {contest && (
          <span className="ap-ctl-group">
            <span className="ap-ctl-lab">Basis</span>
            <TextToggle value={basis} onChange={setBasis} options={LEAN_BASES}
                        ariaLabel="House-lean basis" caps />
          </span>
        )}
      </div>

      <TrendChart
        key={"lean-" + measure + "-" + rangeId}
        height={narrow ? 500 : 300} xDomain={xDomain} yDomain={domain} yTicks={ticks}
        unit="pp" axisFont={narrow ? 28 : 15} pad={{ l: 54, r: 20, t: 18, b: 40 }}
        xTicks={buildXTicks(xDomain[0], xDomain[1])}
        bands={[
          { y0: 0, y1: domain[1], className: meta.above },
          { y0: domain[0], y1: 0, className: meta.below },
        ]}
        refLines={[{ y: 0, color: "var(--ink-3)" }]}
        series={chartSeries} spine={spine}
        tooltipTitle={(i) => monthLabelFull(spineYm[i])}
        ariaLabel={"Pollster house lean over time on " + meta.phrase + " – how far each pollster sits from the cross-house consensus"}
        fmt={(v) => (v > 0 ? "+" : "") + v.toFixed(1)}
      />

      <p className="table-hint ap-var-note">{meta.ground}</p>
      <HowTo cls="table-hint ap-var-note" paras={[
        ...(window.AUSPOL.latest.method && window.AUSPOL.latest.method.kind === "model" ? [
        <>Each point is the model’s estimate of the lean in that month. A lean may drift slowly, so a
        house’s current method outranks its history; the right-hand edge is the lean the All-polls
        table’s House-effect column shows.</>] : [
        <>Each point reads the lean as of that month, with the 90-day half-life on the evidence, so a
        house’s current method outranks its history.</>,
        <>The All-polls table’s House-effect column instead pools each pollster’s whole history into
        one standing figure, which is why its numbers won’t match the right-hand edge here.</>]),
      ]} />
    </section>
  );
}

// ====================================================================
// FLOW DRIFT – published 2PPs against the frozen election flow table
// ====================================================================
/* Sits under House lean on the 2PP facet. House lean asks where each HOUSE
   stands against the others polling around it; this panel asks whether
   PREFERENCES still behave the way the anchored election's ballots did.
   gen-data §7c reads every poll two ways – its published 2PP, and what the
   same poll's primaries imply under the fixed flow table in flows.mjs – and
   tracks the residual. A house's residual carries its fixed method offset
   (allocation basis, undecided handling), so only the CHANGE within a
   house is read: each firm's baseline is its own polls in the anchor
   window after the election (late-starting houses anchor on their first
   waves instead, which the note declares), and the pooled line is the
   sample-weighted aggregate of the anomalies since, on the same
   monthly/nowcast machinery as the aggregates.

   DIAGNOSTIC ONLY: nothing else on the page consumes the series, and the
   note says so. The aggregate line is ink, not a party colour – the zero
   line is the story, and the party hues are spent on the ground halves
   instead (above zero the published numbers run Labor-friendlier than the
   table's implication). Houses ride faint behind the aggregate, same
   hidden-chip convention as the lean panel, on the lean panel's own
   palette – a house here is the same house there. */
/* ---- series board -------------------------------------------------------
   One control for every chart on this tab that draws a line per pollster.
   Each of them opened as a row of chips — one per house, each doubling as
   that house's current readout — which is a wall at nine or ten houses and
   buries whichever line the panel is actually about.

   So: the houses fold into a FilterPop (the same one the past-cycles board
   uses), and anything the panel wants kept on the surface is named beside
   the button as a pill in its own colour. What counts as "kept" is the
   caller's judgement and differs per panel — the drift panels surface a
   house sitting outside the pooled interval, house lean surfaces one past
   the chart's own first gridline — so `surfaced` arrives decided, with the
   reason it was surfaced in `note`. */
function SeriesBoard({ id, label, items, hidden, setHidden, quick, surfaced = [], foot, countIds }) {
  const [pop, setPop] = useState(null);
  /* The summary counts what the LABEL names, which is not always every row:
     the drift board carries a pooled line above its nine houses, and a button
     reading "Houses, all 10" would be counting the thing the houses are
     pooled into as one of them. */
  const counted = countIds ? items.filter((i) => countIds.includes(i.id)) : items;
  const shown = counted.filter((i) => !hidden[i.id]).length;
  const surfacedIds = new Set(surfaced.map((s) => s.id));
  const toggle = (k) => setHidden((h) => ({ ...h, [k]: !h[k] }));
  return (
    <div className="sb-bar">
      <FilterPop id={id} label={label} open={pop} setOpen={setPop}
                 on={shown !== counted.length}
                 summary={shown === counted.length ? "all " + counted.length : shown + " of " + counted.length}>
        <div className="ap-pop-head">
          <span>On the chart</span>
          {quick && quick.length > 0 && (
            <div className="pop-quick" role="group" aria-label="Series shortcuts">
              {quick.map((q) => (
                <button key={q.id} type="button" title={q.title} aria-pressed={!!q.on}
                        className={"pop-quick-opt" + (q.on ? " active" : "")}
                        onClick={q.run}>{q.label}</button>
              ))}
            </div>
          )}
        </div>
        <div className="sb-board" role="group" aria-label={label}>
          {items.map((i) => (
            <button key={i.id} type="button"
                    className={"sb-row" + (hidden[i.id] ? " off" : "") + (surfacedIds.has(i.id) ? " out" : "")}
                    aria-pressed={!hidden[i.id]}
                    title={(hidden[i.id] ? "Draw " : "Take ") + i.name + (hidden[i.id] ? " on the chart" : " off the chart")}
                    onClick={() => toggle(i.id)}>
              <span className="sb-swatch" style={{ background: i.color }}></span>
              <span className="sb-row-name">{i.name}</span>
              {i.note && <span className="sb-row-note">{i.note}</span>}
              <span className="sb-row-val">{i.value}</span>
            </button>
          ))}
        </div>
        {foot && <p className="ap-pop-foot">{foot}</p>}
      </FilterPop>
      {surfaced.map((sfc) => (
        <button key={sfc.id} type="button"
                className={"sb-out" + (hidden[sfc.id] ? " off" : "")}
                style={{ "--fl": sfc.color }}
                aria-pressed={!hidden[sfc.id]}
                title={sfc.title}
                onClick={() => toggle(sfc.id)}>
          <span className="sb-swatch" style={{ background: sfc.color }}></span>
          <span className="sb-out-name">{sfc.name}</span>
          <span className="sb-out-val">{sfc.value}</span>
        </button>
      ))}
    </div>
  );
}

/* ---- the drift panels' legend ------------------------------------------
   The answer, then the board. The pooled figure is what this panel exists to
   report, so it is a readout rather than the eleventh chip in a row of ten;
   the houses are a control, and controls fold. A house whose own drift sits
   OUTSIDE the pooled interval is making a claim the pooled line is not, so it
   stays on the surface — the rest agreed with the pooled read to within its
   own error and were never news. */
function FlowLegend({ pooledId, pooled, houseRows, hidden, setHidden, sgn, kind }) {
  const total = houseRows.length;
  const pooledOn = !hidden[pooledId];
  const band = pooled && pooled.ci95 != null ? pooled.ci95 : null;
  /* the copy composer's board for this panel (see HouseLeanPanel) – keyed by
     the section id, since the classic and ALP-v-ON panels can both be up */
  const sectionId = kind === "alp-on" ? "flow-drift-on" : "flow-drift";
  React.useEffect(() => {
    window.AP_FLOW_BOARD = Object.assign(window.AP_FLOW_BOARD || {}, { [sectionId]: {
      title: "Preference-flow drift" + (kind === "alp-on" ? ", ALP v ON" : ", ALP v L/NP"),
      pooled: { name: "Pooled, " + total + " houses",
                value: band != null ? sgn(pooled.v) + " ± " + pooled.ci95.toFixed(1) + "pp" : "",
                off: !pooledOn, interval: band != null },
      items: houseRows.map((r) => ({ name: r.f, color: r.color,
        value: r.latest == null ? "" : sgn(r.latest) + "pp", off: !!hidden[r.f] })),
    } });
  });
  React.useEffect(() => () => { if (window.AP_FLOW_BOARD) delete window.AP_FLOW_BOARD[sectionId]; }, [sectionId]);
  const outliers = band == null ? []
    : houseRows.filter((r) => r.latest != null && Math.abs(r.latest) > band);
  const outSet = new Set(outliers.map((r) => r.f));
  const setAll = (v) => setHidden(Object.fromEntries(houseRows.map((r) => [r.f, v])));
  const shownHouses = houseRows.filter((r) => !hidden[r.f]).length;
  const items = [{ id: pooledId, color: "var(--ink)", name: "Pooled, " + total + " houses",
                   value: band != null ? sgn(pooled.v) + " ± " + pooled.ci95.toFixed(1) : "–" }]
    .concat(houseRows.map((r) => ({ id: r.f, color: r.color, name: r.f,
      value: r.latest == null ? "–" : sgn(r.latest) + "pp",
      note: outSet.has(r.f) ? "outside the interval" : null })));
  const quick = [
    { id: "all", label: "All", title: "Every house on the chart",
      on: shownHouses === total && pooledOn, run: () => setHidden({}) },
    { id: "pooled", label: "Pooled only", title: "The cross-house line alone, with its interval",
      on: shownHouses === 0 && pooledOn, run: () => setAll(true) },
  ];
  if (outliers.length) quick.push({ id: "out", label: "Off the table",
    title: "Only the houses whose own drift sits outside the pooled interval",
    on: pooledOn && shownHouses === outliers.length && houseRows.every((r) => !!hidden[r.f] !== outSet.has(r.f)),
    run: () => setHidden(Object.fromEntries(houseRows.map((r) => [r.f, !outSet.has(r.f)]))) });

  return (
    <div className="sb-legend">
      {band != null && (
        <div className="flow-readout">
          <span className="flow-readout-v">{sgn(pooled.v)}
            <span className="flow-readout-ci"> ± {pooled.ci95.toFixed(1)}</span>
            <span className="flow-readout-u">pp</span></span>
          <span className="flow-readout-lab">
            {Math.abs(pooled.v) <= pooled.ci95
              ? <>Pooled across {total} houses &mdash; <strong>no drift the interval can separate from zero</strong></>
              : <>Pooled across {total} houses &mdash; running <strong>{pooled.v > 0 ? "friendlier to Labor" : "friendlier to the Coalition"}</strong> than the table reads their primaries</>}
          </span>
        </div>
      )}
      <SeriesBoard id={"flow-" + kind} label="Houses" items={items} hidden={hidden}
        setHidden={setHidden} quick={quick} countIds={houseRows.map((r) => r.f)}
        surfaced={outliers.map((r) => ({ id: r.f, color: r.color, name: r.f,
          value: sgn(r.latest) + "pp",
          title: r.f + " sits outside the pooled interval \u2014 click to clear its line" }))}
        foot={<>Click a house to draw or clear its line. Each is measured against its own
              baseline, so a house sitting at zero is behaving as its own first waves did &mdash;
              not as the election did.</>} />
    </div>
  );
}

function FlowDriftPanel({ rangeId }) {
  const { D, rangeDomain, buildXTicks, monthLabelFull } = window.AP;
  const narrow = useNarrow();
  const [hidden, setHidden] = useState({});
  const fd = D.flowDrift;
  if (!fd || !fd.months || !fd.meta) return null;
  const firms = fd.meta.houses || [];
  const POOLED = "Pooled, all houses";
  const KIND = "classic";

  const xDomain = rangeDomain(rangeId);
  const inWin = (d) => d.x >= xDomain[0] - 0.02 && d.x <= xDomain[1];
  const vals = [1, -1];
  const ptsOf = (firm) => (fd.houses[firm] || []).map((d) => ({ x: D.mx(d.ym), y: d.v }));

  const pooledPts = fd.months.map((m) => ({ x: m.x, y: m.v })).filter(inWin);
  if (pooledPts.length < 2) return null;
  const ciArea = fd.months
    .filter((m) => m.ci95 != null)
    .map((m) => ({ x: m.x, y0: m.v - m.ci95, y1: m.v + m.ci95 }))
    .filter(inWin);

  const houseRows = firms.map((f) => ({ f, color: houseLeanColour(f), pts: ptsOf(f), latest: null }));
  for (const r of houseRows) {
    const all = ptsOf(r.f);
    r.latest = all.length ? all[all.length - 1].y : null;
    if (!hidden[r.f]) r.pts.forEach((p) => vals.push(p.y));
  }
  pooledPts.forEach((p) => vals.push(p.y));
  if (!hidden[POOLED]) ciArea.forEach((a) => vals.push(a.y0, a.y1));

  /* One dot per published wave, as every other chart's poll cloud reports:
     the wave's OWN gap (published minus implied, its house baseline off it)
     at its fieldwork end, in its house's colour – hover reads the wave and a
     click opens it in All polls. Dots ride the same hidden state as the
     house lines. */
  const dots = (fd.polls || [])
    .filter((d) => !hidden[d.pollster] && d.x >= xDomain[0] - 0.02 && d.x <= xDomain[1])
    .map((d) => ({ x: d.x, y: d.v, color: houseLeanColour(d.pollster), label: "Drift", meta: d }));
  dots.forEach((p) => vals.push(p.y));

  const series = [];
  if (pooledPts.length > 1) {
    series.push({ id: POOLED, label: POOLED, color: "var(--ink)", width: 3,
                  opacity: hidden[POOLED] ? 0 : 1, points: pooledPts });
  }
  for (const r of houseRows) {
    if (r.pts.length > 1) {
      series.push({ id: r.f, label: r.f, color: r.color, width: 1.5,
                    opacity: hidden[r.f] ? 0 : 0.4, points: r.pts });
    }
  }
  if (!series.length) return null;

  const { domain, ticks } = fitDomain(vals, Math.max(...vals.map(Math.abs)) > 4 ? 2 : 1, 0);
  const spine = D.MONTHS.map((ym) => ({ x: D.mx(ym), y: 0 })).filter(inWin);
  const spineYm = D.MONTHS.filter((ym) => inWin({ x: D.mx(ym) }));
  const sgn = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
  const lateFirms = firms.filter((f) => fd.meta.baseFrom && fd.meta.baseFrom[f] && fd.meta.baseFrom[f] !== fd.meta.anchor);

  return (
    <section className="ap-flow" id="flow-drift">
      <div className="ap-var-head">
        <div>
          <h3 className="ap-var-title">Preference-flow drift</h3>
          <p className="card-sub">
            How far published 2PPs sit from what the same polls’ primary votes would read as under
            {" "}{fd.meta.table} – a pooled read on whether{" "}
            <button type="button" className="hi-term"
              onClick={() => window.AP.openTerm && window.AP.openTerm("preference-flows", "Preference-flow drift")}>preferences</button>{" "}
            are still moving the way the election’s ballots did, with every house measured against
            its own baseline back then.
          </p>
        </div>
      </div>
      <FlowLegend pooledId={POOLED} pooled={fd.now} houseRows={houseRows}
                  hidden={hidden} setHidden={setHidden} sgn={sgn} kind={KIND} />

      <TrendChart
        key={"flow-" + rangeId}
        height={narrow ? 500 : 300} xDomain={xDomain} yDomain={domain} yTicks={ticks}
        unit="pp" axisFont={narrow ? 28 : 15} pad={{ l: 54, r: 20, t: 18, b: 40 }}
        xTicks={buildXTicks(xDomain[0], xDomain[1])}
        bands={[
          { y0: 0, y1: domain[1], className: "flow-band-alp" },
          { y0: domain[0], y1: 0, className: "flow-band-lnp" },
        ]}
        areas={hidden[POOLED] ? undefined : [{ id: "ci", color: "var(--ink-faint)", opacity: 0.18, points: ciArea }]}
        refLines={[{ y: 0, color: "var(--ink-3)" }]}
        series={series} spine={spine} scatter={dots} pollFacet="twopp"
        tooltipTitle={(i) => monthLabelFull(spineYm[i])}
        ariaLabel="Preference-flow drift over time – how far published 2PPs sit from what the same polls’ primaries imply under the frozen election flow table, above zero friendlier to Labor"
        fmt={(v) => (v === 0 ? "" : sgn(v))}
      />

      {/* The by-house implied-flow table is deleted (2026-09-19). It was built
          on the premise that each house's preference allocation is recoverable
          from its own published 2PP and primary swings, and it is not: the
          ridge's standard errors ran +/-4 to +/-9.5 on shares whose whole
          range of interest is perhaps fifteen points. Against the election row
          exactly two of fifteen fitted cells cleared 1.96*se, both Roy
          Morgan's, and on the Labor-v-One-Nation pairing not one of six did.
          A table whose cells cannot be told apart from the assumption they
          were shrunk toward is not a diagnostic.

          The drift chart above is the part that always worked and is
          untouched: each house against its OWN baseline needs no per-bucket
          split, and carries no such error. gen-data's fitter went with it. */}
      <p className="table-hint ap-var-note">
        Above zero – the red ground – the published 2PPs are running friendlier to Labor than the
        frozen table reads their own primaries; below it, friendlier to the Coalition.
      </p>
      <HowTo cls="table-hint ap-var-note" paras={[
        <>Each house’s gap against the table is centred on its own polls in the {fd.meta.baseDays} days
        after the election – the one moment the electorate’s actual flows are counted, and a house’s
        fixed allocation habits absorbed into the zero
        {lateFirms.length > 0 && <> – {lateFirms.join(", ")} began polling later and anchor on
          {" "}their own first waves instead, so their lines read only the drift since they started</>}.</>,
        <>The pooled line and its band are the cross-house aggregate with the same sample weighting
        as the aggregates above. Each dot is one published wave’s own gap, in its house’s colour – hover
        it to read the wave. A wave that publishes no two-party figure carries no gap, so a
        house that reports a 2PP only irregularly reads through a thinner line.</>,
        <>The whole panel is a diagnostic read on published figures: it corrects no other number on
        this page.</>,
      ]} />
    </section>
  );
}

// ====================================================================
// FLOW DRIFT, Labor vs One Nation – the same diagnostic on the head-to-head
// ====================================================================
/* The panel above re-run on the ALP-v-ON totals the same publication
   (gen-data §7d → D.flowDriftOn). Every piece of the machinery is §7c's
   untouched – join, within-house rebasing, pooled monthly/nowcast, ridge
   fits – and the two deliberate differences are the ones the data forces:
   no election ever counts a Labor-v-One-Nation pairing, so the frozen
   table is the first-principles set §7f quotes the pairing's figure on
   (AEC Senate ballot counts re-anchored on the counted lower-house
   contests where One Nation made the final two), and every house anchors
   on its own first waves, which the note states outright rather than as a
   conditional clause. Nothing renders if §7d's data isn't in the payload,
   so the panel is absent-not-empty like the other diagnostics. */
function FlowDriftOnPanel({ rangeId }) {
  const { D, rangeDomain, buildXTicks, monthLabelFull } = window.AP;
  const narrow = useNarrow();
  const [hidden, setHidden] = useState({});
  const fd = D.flowDriftOn;
  if (!fd || !fd.months || !fd.meta) return null;
  const firms = fd.meta.houses || [];
  const POOLED = "Pooled, all houses";
  const KIND = "alp-on";

  const xDomain = rangeDomain(rangeId);
  const inWin = (d) => d.x >= xDomain[0] - 0.02 && d.x <= xDomain[1];
  const vals = [1, -1];
  const ptsOf = (firm) => (fd.houses[firm] || []).map((d) => ({ x: D.mx(d.ym), y: d.v }));

  const pooledPts = fd.months.map((m) => ({ x: m.x, y: m.v })).filter(inWin);
  if (pooledPts.length < 2) return null;
  const ciArea = fd.months
    .filter((m) => m.ci95 != null)
    .map((m) => ({ x: m.x, y0: m.v - m.ci95, y1: m.v + m.ci95 }))
    .filter(inWin);

  const houseRows = firms.map((f) => ({ f, color: houseLeanColour(f), pts: ptsOf(f), latest: null }));
  for (const r of houseRows) {
    const all = ptsOf(r.f);
    r.latest = all.length ? all[all.length - 1].y : null;
    if (!hidden[r.f]) r.pts.forEach((p) => vals.push(p.y));
  }
  pooledPts.forEach((p) => vals.push(p.y));
  if (!hidden[POOLED]) ciArea.forEach((a) => vals.push(a.y0, a.y1));

  const dots = (fd.polls || [])
    .filter((d) => !hidden[d.pollster] && d.x >= xDomain[0] - 0.02 && d.x <= xDomain[1])
    .map((d) => ({ x: d.x, y: d.v, color: houseLeanColour(d.pollster), label: "Drift", meta: d }));
  dots.forEach((p) => vals.push(p.y));

  const series = [];
  if (pooledPts.length > 1) {
    series.push({ id: POOLED, label: POOLED, color: "var(--ink)", width: 3,
                  opacity: hidden[POOLED] ? 0 : 1, points: pooledPts });
  }
  for (const r of houseRows) {
    if (r.pts.length > 1) {
      series.push({ id: r.f, label: r.f, color: r.color, width: 1.5,
                    opacity: hidden[r.f] ? 0 : 0.4, points: r.pts });
    }
  }
  if (!series.length) return null;

  const { domain, ticks } = fitDomain(vals, Math.max(...vals.map(Math.abs)) > 4 ? 2 : 1, 0);
  const spine = D.MONTHS.map((ym) => ({ x: D.mx(ym), y: 0 })).filter(inWin);
  const spineYm = D.MONTHS.filter((ym) => inWin({ x: D.mx(ym) }));
  const sgn = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);

  return (
    <section className="ap-flow" id="flow-drift-on">
      <div className="ap-var-head">
        <div>
          <h3 className="ap-var-title">Preference-flow drift, Labor vs One Nation</h3>
          <p className="card-sub">
            The same read on the Labor–One Nation head-to-heads: how far published shares sit
            from what the same polls’ primaries would read as under a
            {" "}<button type="button" className="hi-term"
              onClick={() => window.AP.openTerm && window.AP.openTerm("preference-flows", "Preference flows")}>preference</button>{" "}
            table frozen at the site&rsquo;s estimated Labor v One Nation flows – 2025 Senate
            ballots, read through the 2026 lower-house contests where One Nation made the
            final two.
          </p>
        </div>
      </div>
      <FlowLegend pooledId={POOLED} pooled={fd.now} houseRows={houseRows}
                  hidden={hidden} setHidden={setHidden} sgn={sgn} kind={KIND} />

      <TrendChart
        key={"flowon-" + rangeId}
        height={narrow ? 500 : 300} xDomain={xDomain} yDomain={domain} yTicks={ticks}
        unit="pp" axisFont={narrow ? 28 : 15} pad={{ l: 54, r: 20, t: 18, b: 40 }}
        xTicks={buildXTicks(xDomain[0], xDomain[1])}
        bands={[
          { y0: 0, y1: domain[1], className: "flow-band-alp" },
          { y0: domain[0], y1: 0, className: "flow-band-on" },
        ]}
        areas={hidden[POOLED] ? undefined : [{ id: "ci", color: "var(--ink-faint)", opacity: 0.18, points: ciArea }]}
        refLines={[{ y: 0, color: "var(--ink-3)" }]}
        series={series} spine={spine} scatter={dots} pollFacet="twopp"
        tooltipTitle={(i) => monthLabelFull(spineYm[i])}
        ariaLabel="Preference-flow drift on Labor-v-One Nation head-to-heads over time – how far published head-to-head shares sit from frozen preference flows, above zero friendlier to Labor"
        fmt={(v) => (v === 0 ? "" : sgn(v))}
      />

      {/* The by-house flow table is GONE from this pairing, and the reason is
          the table's own arithmetic. Two houses publish enough Labor-v-One
          Nation waves to fit (Roy Morgan 18, YouGov 17), which buys standard
          errors of ±5.7 to ±9.6 on cells whose whole range of interest is
          maybe fifteen points. Tested against the reference row, NOT ONE of
          the six fitted cells clears 1.96×se — the largest is YouGov's
          "other" at t = 1.36 — and no pair of houses separates either. A
          table where nothing can be distinguished from the assumption it was
          shrunk toward is not a diagnostic; it is six numbers and an implied
          claim none of them support.

          It is underpowered by construction rather than by bad luck, so it
          does not come back on more waves from these two: it comes back when
          more houses publish the pairing. The classic table keeps its own
          because it has something that survives the same test — Roy Morgan,
          on two cells. The drift chart above is unaffected: it measures each
          house against its own baseline and needs no per-bucket split. */}
      <p className="table-hint ap-var-note">
        Above zero – the red ground – the published head-to-heads are running friendlier to
        Labor than the frozen table reads their own primaries; below it, friendlier to One
        Nation.
      </p>
      <HowTo cls="table-hint ap-var-note" paras={[
        <>Each house’s gap against the table is centred on its own first waves – the classic
        pairing on the panel above can be read at the election, but no count of this pairing
        exists, so the chart speaks only about drift since each house began.</>,
        <>The pooled line and its band are the cross-house aggregate with the same sample weighting
        as the aggregates above. Each dot is one published wave’s own gap, in its house’s colour – hover
        it to read the wave. A wave that publishes no head-to-head carries no gap.</>,
        <>The whole panel is a diagnostic read on published figures: it corrects no other number on
        this page.</>,
      ]} />
    </section>
  );
}

/* The effective-sample tag gates live HERE, their ONE home (moved from
   rd-allpolls.jsx 2026-10-20 so the search haystack below can match on
   them - this layer loads earlier in build.mjs's JSX list, and every
   rd-allpolls.jsx caller sees them as window globals). The badges
   themselves still draw in rd-allpolls.jsx (sampleCell, the expanded
   poll's head, rdEffNote). */
/* the effective sample is still to come: the house filed one for a poll
   released in the 90 days before this one (its filing habit — looked for
   past unfiled waves, since a statement lag can outrun the wave cadence, as
   YouGov's did in Sept-Oct 2026; the previous-poll version went dark for
   both unfiled waves once one statement lagged) and this wave is inside
   three weeks of release. The 90-day bound
   retires the promise for a house that stops filing, rather than marking
   every new wave TBC indefinitely. Ipsos's whole catalogue lives apart as
   issuesOnlyPolls, so the habit look-back scans it too. One rule for the
   header and the table's Sample column, so they agree. */
function rdEffTbc(p) {
  // confidence releases print their sample ON the release; an effective
  // sample isn't a confidence concept, and the habit look-back scans the
  // POLL houses ('Roy Morgan' the confidence lane borrowing Roy Morgan
  // the poll house's filing habit shows why p.conf must bail first)
  if (p.conf || p.sampleEff != null || !p.published) return false;
  if (Date.now() - Date.parse(p.published.slice(0, 10)) >= 21 * 86400000) return false;
  const since = Date.parse(p.released) - 90 * 86400000;
  const A = window.AUSPOL;
  return (A.individualPolls || []).concat(A.issuesOnlyPolls || []).some((q) => q.pollster === p.pollster && q.sampleEff != null
    && q.released < p.released && Date.parse(q.released) >= since);
}
/* the same wave once its three weeks' grace is up, under the Australian
   Polling Council code it should have filed by now: "eff. missing"
   forever, never silent (user call 2026-10-20). Widened past TBC's
   look-back only: the house filed for a poll within 120 days EITHER side
   (a house can hole a whole quarter - RedBridge filed no Jun-2025
   statement, its next being Sep-Oct's, 99 days on) and goes no wider,
   so waves from an era the house never filed say nothing at all -
   verified 2026-10-20: this gates exactly RedBridge's five, YouGov's
   three (incl. the Australia Institute client poll of Oct 2025) and
   DemosAU's one statement-less wave of the time (was six RB waves at
   first verify; 7-13 Nov 2025's statement backfiled as sampleEff 855
   hours later, and the gate let it go). One of the five wears
   "Redbridge" in polls.json and only gets its habit match because
   gen-data unifies it into individualPolls as "RedBridge/Accent" - scanning
   the raw file for this gate's result misses it. MRP rows sit under
   "(MRP)" pollster names, so the exact-match habit never tags them
   (their statements print "n/a for MRP" - sampleCell says so instead). */
function rdEffMissing(p) {
  if (p.conf || p.sampleEff != null || !p.published) return false;
  if (Date.now() - Date.parse(p.published.slice(0, 10)) < 21 * 86400000) return false;
  const rel = Date.parse(p.released);
  const A = window.AUSPOL;
  return (A.individualPolls || []).concat(A.issuesOnlyPolls || []).some((q) => q.pollster === p.pollster && q.sampleEff != null
    && Math.abs(Date.parse(q.released) - rel) < 120 * 86400000);
}

/* These houses publish no effective sample. Show the same derived n their
   row margins use, rounded to ten and marked approximate; sampleEff remains
   reserved for a house-published figure. Confidence releases are out even
   when their byline shares Roy Morgan's name. */
const RD_APPROX_EFF_HOUSES = new Set(["Roy Morgan", "Spectre Strategy", "Resolve", "EMRS (Tas)"]);
function rdEffEstimate(p) {
  if (p.conf || p.sampleEff != null || !p.sample || !RD_APPROX_EFF_HOUSES.has(p.pollster)) return null;
  const L = window.AUSPOL.latest;
  const deff = (L && L.method && L.method.deff) || 1.6;
  return Math.round(p.sample / deff / 10) * 10;
}

function AllPollsView({ focus, onBack, backLabel, tppBasis, setTppBasis }) {
  const { D } = window.AP;
  const { ShareBar, NetVal, tppContests, tppFlag, ppmContests, ppmContestSegs, ppmFlag } = window;
  const cycleOptions = !window.JUR && window.rdApCycleOptions ? window.rdApCycleOptions(D) : [];
  const pubBasis = tppBasis === "resp";
  /* "YouGov (MRP)" is YouGov: a parenthetical method tag names a product,
     never another pollster, and both the filter panel and the pollster
     count speak in houses. The table rows themselves keep the full name, so
     an MRP, SMS or pooled release is still labelled as one. */
  const baseHouse = (h) => h.replace(/ \((MRP|SMS|pooled)\)$/, "");
  /* The house lists are memoised behind stable identities: the row build
     and the filter pipeline below key their own memos on these arrays, so
     re-deriving them per render would make every one of those memos miss. */
  const { houses, housesDir, housesIss, housesConf, housesAll, dirOnlyAll, issOnlyAll, confOnlyAll } = React.useMemo(() => {
    const houses = [];
    D.individualPolls.forEach((p) => { const b = baseHouse(p.pollster); if (!houses.includes(b)) houses.push(b); });
    houses.sort();
    /* SEC Newgate asks the direction question and nothing else, so its waves
       carry no row in individualPolls – gen-data files them as
       directionOnlyPolls, shaped for this table. They join the row set (and
       the house joins the Pollster panel and the URL's valid-who set) on the
       direction facet ONLY: off it a SEC row is a row of dashes, and an
       "SEC Newgate" chip would select an empty table. */
    const dirOnlyAll = D.directionOnlyPolls || [];
    const housesDir = [...houses];
    dirOnlyAll.forEach((p) => { const b = baseHouse(p.pollster); if (!housesDir.includes(b)) housesDir.push(b); });
    housesDir.sort();
    /* Ipsos is the direction-only case one question further still: it asks
       issues and nothing else, so its waves come as issuesOnlyPolls and join
       the row set (and its house the panel and URL set) on the issues facet
       only. SEC Newgate's direction-only rows ride there too – they carry the
       wave's concerns and best-party readings in their iss payload. */
    const issOnlyAll = D.issuesOnlyPolls || [];
    const housesIss = [...housesDir];
    issOnlyAll.forEach((p) => { const b = baseHouse(p.pollster); if (!housesIss.includes(b)) housesIss.push(b); });
    housesIss.sort();
    /* The mood panel's four gauges publish on their own rhythm, unrelated to
       any poll (gen-data §5j): confidenceOnlyPolls shapes their releases for
       this table, and they join the row set (and their publishers the panel
       and the URL's valid-who set) on the confidence facet only. They are
       releases, not polls – no sample, no voting figures, and never a count
       added to a poll total. */
    const confOnlyAll = D.confidenceOnlyPolls || [];
    const housesConf = [...housesIss];
    confOnlyAll.forEach((p) => { const b = baseHouse(p.pollster); if (!housesConf.includes(b)) housesConf.push(b); });
    housesConf.sort();
    /* every house appearing on ANY facet – the "of N pollsters" tallies count
       the archive's full house list, not the facet the reader is standing on */
    return { houses, housesDir, housesIss, housesConf, housesAll: [...housesConf],
      dirOnlyAll, issOnlyAll, confOnlyAll };
  }, []);

  /* What each view needs a poll to have published. Primary vote is on every
     poll in the archive, so it has nothing to scope and gets no pill. It sits
     ABOVE the state declarations because the URL restore consults it. */
  const FACET_SCOPE = {
    /* the scope keys on whichever basis the table's 2PP column shows: on the
       implied basis a wave whose primaries price an implied 2PP fills every
       column, so THAT is the test; the published basis keys on the pair the
       house printed. A published alternate matchup (3-cornered or
       head-to-head) satisfies the scope either way */
    twopp: { has: (p) => (pubBasis ? p.alp != null : p.alpImp != null) || p.tppAlt || p.tppAlt2 || p.tpp3, label: "With a 2PP" },
    /* ...and it is armed by DEFAULT only where it earns the pill. On the
       published basis it removes 34 of 160 rows — a third of the archive
       prints no two-party pair, and a 2PP facet listing them blank is the
       noise the scope exists to cut. On the implied basis it removes three:
       two waves whose primaries fail the sum check and one that published
       only the majors. A filter that is on by default while doing nothing
       visible is worse than none, because the reader sees a scope pill and a
       reduced count and cannot tell what it did. So the 2PP facet seeds its
       scope from the basis; every other facet keeps the plain default, and an
       explicit ?s= still wins over both. */
    primary: null,
    leadership: { has: (p) => window.ppmContests(p).length > 0 || (p.appr && (p.appr.albNet != null || p.appr.taylorNet != null || p.appr.hansonNet != null)), label: "With leadership numbers" },
    direction: { has: (p) => !!p.dir, label: "With a direction reading" },
    issues: { has: (p) => !!p.iss, label: "With issues figures" },
    /* keyed on the split in view – a poll that printed ages but no
       education cut leaves the table when it splits by education. demSplit
       is declared further down; the tests only run once it is */
    demographics: { has: (p) => !!demPairOf(p, demSplit),
                    get label() { const s = DEM_SPLITS.find((x) => x.id === demSplit); return s ? s.scope : "With a breakdown by group"; } },
  };
  /* The two published-only matchups are measured by almost no wave – five
     waves print an L/NP v ON figure, four a three-cornered one – so
     picking either from the Contest control would line up ~160 rows of
     dashes around the handful the reader asked for. The matchup scopes the
     table itself the moment it is picked, armed by default and shown as
     the same removable auto-pill. While it is up it REPLACES the facet
     scope (a wave carrying the matchup passes the twopp scope by
     construction – its `|| p.tppAlt2 || p.tpp3` clause), and it only ever
     engages on the 2PP facet – the Contest control exists nowhere else. */
  const CONTEST_SCOPE = {
    lnponp: { has: (p) => !!p.tppAlt2, label: "With an L/NP v ON 2PP" },
    "3cp": { has: (p) => !!p.tpp3, label: "With a 3-cornered figure" },
  };
  /* The primary facet's CONSIDERATION mode (consM – the table's party
     columns read a wave's "would consider voting for X" shares instead of
     its first preferences) is measured by a handful of waves, exactly the
     published-only-matchup case above: unscoped it would line up the whole
     archive around seven rows. So the mode carries its own scope, armed by
     the same default and removed by the same auto-pill. */
  const CONS_SCOPE = { has: (p) => !!p.cons, label: "With consideration figures" };
  /* The scope a facet ARMS ITSELF with. Facets with nothing to scope get
     false; the 2PP facet follows the basis (see the note on twopp above)
     unless the matchup is a published-only one, which always self-arms;
     the primary facet arms while its consideration mode is on; everything
     else keeps the long-standing "on". */
  const defaultScopeFor = (f, m, cons) =>
    (f === "primary" && cons ? true :
     !FACET_SCOPE[f] ? false : f === "twopp" ? Boolean(CONTEST_SCOPE[m]) || pubBasis : true);

  /* this design's six-tab menu fits from ~610px up (measured 2026-10-07
     on the 320–820px sweep); below that Confidence drops out of it. The
     redesign keeps the tab at every width - its row scrolls on a phone
     (rd-allpolls' .ovf effect, 2026-10-08) - so the veto is this design's
     alone (confWide stays true under window.AP.rd) */
  const confNarrow = useNarrow("(max-width: 600px)");
  const confWide = !confNarrow || !!(window.AP && window.AP.rd);
  const FACETS = [
    { id: "primary", label: "Primary" },
    { id: "twopp", label: "2PP" },
    { id: "leadership", label: "Leadership" },
    { id: "direction", label: "Direction" },
    { id: "issues", label: "Issues" },
    /* the confidence releases exist only on the federal page (gen-data
       files none for a jurisdiction), so a data-gated append doubles as
       the /vic/ filter the redesign's own FACETS hand-writes */
    ...((D.confidenceOnlyPolls || []).length ? [{ id: "confidence", label: "Confidence" }] : []),
  ].filter((f) => f.id !== "confidence" || confWide);
  /* Party columns rank by the aggregate (gen-data's latest.primaryOrder –
     highest leftmost, a party only overtaking once it leads by a full point,
     a fixed deadband). Presentation travels
     with the column, so everything keys off party id. A copy of this def
     map lives in the Latest-polls renderer – the two move together. */
  const pOrder = (D.latest && D.latest.primaryOrder) || ["alp", "lnp", "grn", "onp", "oth"];
  const PCOLS = {
    alp: { label: "ALP", k: "p.alp", style: { color: "var(--alp-text)", fontWeight: 600 } },
    lnp: { label: "L/NP", k: "p.lnp", style: { color: "var(--lnp-text)", fontWeight: 600 } },
    // GRN is the primary facet's .hide-sm tier: it goes at ≤430px, and the
    // row detail still carries the figure one tap away
    grn: { label: "GRN", k: "p.grn", cls: " hide-sm", style: { color: "var(--grn-text)" } },
    onp: { label: "ON", k: "p.onp", style: { color: "var(--onp-text)" } },
    oth: { label: "OTH", k: "p.oth", cls: " muted hide-md" },
  };
  /* The filtered table is a page in its own right, so its filters ride in
     the URL: every non-default selection sits in the query string beside
     the #allpolls hash (?w=bw&t=12#allpolls), and "Newspoll's year"
     becomes a link one reader can paste to another – who lands on exactly
     that table, not on the raw archive. Keys are one letter and enum VALUES
     one letter or two (the maps below); the two multi-selects (pollsters w=,
     tags h=) ride as b-prefixed base36 bitmasks over the frozen orderings
     declared beside POLL_TAGS, so a fully-dressed link stays short enough
     to survive a chat window. Restored here, once per mount
     (the view remounts on every tab switch); the write-back further down
     keeps the address bar current as the filters change. Values that have
     gone stale – a pollster no longer in the archive, a tag that never
     existed – are dropped, never trusted.

     Backwards compatibility: links written before the short scheme used
     verbose keys (who=/when=/has=/vs=/lead=/view=/scope=) and long enum
     values; links written before the bitmask scheme spelled the pollster
     and tag values out as comma-joined names. All spellings are still read
     here, the short key winning if a hand-edited URL carries both; only
     the short keys and mask values are ever written. */
  /* the primary facet is the default (2026-11-21; the 2PP was until then):
     a bare link opens Primary, f=2 the 2PP. f=p is still read, so links
     written before the switch keep their facet; bare links written then
     meant the 2PP and now open Primary - the one cost of the switch */
  const FACET_BY_URL = { "2": "twopp", twopp: "twopp", p: "primary", l: "leadership", d: "direction", i: "issues", c: "confidence", primary: "primary", leadership: "leadership", direction: "direction", issues: "issues", confidence: "confidence",
                         ...(window.AP.rd ? { g: "demographics", demographics: "demographics" } : {}) };
  // the demographics facet's split → URL letter's inverse; age, the default, rides no letter
  const DEM_BY_URL = { a: "age", g: "gender", e: "education", p: "place", h: "home", n: "income", b: "country" };
  const MEAS_BY_URL = { o: "onp", lo: "lnponp", "3": "3cp", c: "lnp", onp: "onp", lnponp: "lnponp", "3cp": "3cp", lnp: "lnp" };
  /* The lead column opens on Labor's main rival – the hero's own ruling
     (latest.rivalLead, margin-gated in gen-data so it doesn't flip month to
     month) – not on the traditional pairing. A URL
     names the matchup only when it departs from that default, so a shared
     link keeps meaning what it meant if the ruling later moves. */
  const DEFAULT_MEASURE = window.AP.measureOfMatchup((D.latest || {}).rivalLead);
  const LEAD_BY_URL = { a: "alp", l: "lnp", o: "onp", alp: "alp", lnp: "lnp", onp: "onp" };
  const urlInit = (() => {
    const p = new URLSearchParams(window.location.search);
    /* new short key first, then each legacy key the value once had */
    const get = (...keys) => { for (const k of keys) { const v = p.get(k); if (v != null) return v; } return null; };
    const view = FACET_BY_URL[get("f", "view")] || "primary";
    const sExplicit = get("s", "scope") != null;
    /* the matchup is lifted out ahead of the literal so the scope seed can
       see it – a published-only matchup self-arms its contest scope */
    const meas = MEAS_BY_URL[get("v", "vs")] || DEFAULT_MEASURE;
    /* the primary facet's consideration mode – k=1. Restored only on the
       primary facet; anywhere else the letter normalises away on the first
       URL write (the mode's figures read nowhere else, and an invisible
       flag would keep writing itself into unrelated links) */
    const consIn = view === "primary" && get("k") === "1";
    /* the confidence facet's lane pair – b=1 picks the business gauges.
       Restored only on the confidence facet; anywhere else the letter
       normalises away on the first URL write (the consIn rule above) */
    const confBusIn = view === "confidence" && get("b") === "1";
    return {
      q: get("q") || "",
      who: (() => {
        const raw = get("w", "who") || "";
        const mask = archUnpack(raw, URL_HOUSES);
        /* the valid set follows the facet the link restores: a direction-only
           house's rows exist only on the direction facet (an issues-only one
           likewise on the issues facet), so its selection is stale anywhere
           else */
        const known = view === "direction" || view === "leadership" ? housesDir : view === "issues" || view === "demographics" ? housesIss : view === "confidence" ? housesConf : houses;
        return (mask ? [...mask] : raw.split(",").map(baseHouse)).filter((h) => known.includes(h));
      })(),
      has: (() => {
        const raw = get("h", "has") || "";
        const mask = archUnpack(raw, POLL_TAGS.map((t) => t.id));
        return (mask ? [...mask] : raw.split(",")).filter((t) => POLL_TAGS.some((pt) => pt.id === t));
      })(),
      // the ahead filter belongs to the 2PP lead column (onFacet clears it elsewhere)
      lead: (view === "twopp" && LEAD_BY_URL[get("l", "lead")]) || "all",
      measure: meas,
      cons: consIn,
      confBus: confBusIn,
      range: ["12", "6", "3"].includes(get("t", "when")) ? get("t", "when") : "all",
      facet: view,
      split: DEM_BY_URL[get("g")] || "age",
      cycle: (() => {
        const cy = get("cy");
        return cy === "all" || D.cycles.some((c) => !c.current && String(c.year) === cy) ? cy : "current";
      })(),
      /* "explicit" means the reader (or a shared link) said something about
         the scope. Absent that, the facet seeds it and keeps seeding it as
         the basis moves. */
      scope: sExplicit
        ? (get("s") !== "0" && get("s", "scope") !== "off")
        : defaultScopeFor(view, meas, consIn),
      scopeExplicit: sExplicit,
    };
  })();

  const [cycle, setCycle] = useState(urlInit.cycle);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [historyStatus, setHistoryStatus] = useState(() => Object.keys(D.cycleSource || {}).length ? "ready" : "idle");
  React.useEffect(() => {
    if (cycle === "current" || !cycleOptions.length) return undefined;
    let live = true;
    setHistoryStatus("loading");
    D.loadCycleSource().then((j) => { if (live) setHistoryStatus(Object.keys(j || {}).length ? "ready" : "failed"); });
    return () => { live = false; };
  }, [cycle, historyAttempt]);
  const chooseCycle = (id) => {
    if (id === cycle) return;
    setCycle(id); setOpen(null); setPop(null); setQ(""); setSel(new Set()); setLead("all");
    setMeasure(DEFAULT_MEASURE); setConsM(false); setConfBus(false); setRange("all"); setTagSel(new Set());
    setFacet("primary"); setSort({ key: "pub", dir: -1 }); setScopeSet(false); setScope(false);
  };

  /* Whether the reader has said anything about the scope. Until they have,
     it follows the basis on the 2PP facet — flip the table to published and
     the scope arms itself, flip back and it stands down. Once they touch it,
     it stays where they put it. */
  const [scopeSet, setScopeSet] = useState(urlInit.scopeExplicit);
  const chooseScope = (v) => { setScopeSet(true); setScope(v); };
  const [q, setQ] = useState(urlInit.q);
  const [sel, setSel] = useState(new Set(urlInit.who)); // pollster filter; empty = all
  const [lead, setLead] = useState(urlInit.lead);        // all | alp | lnp/onp (per matchup)
  const [measure, setMeasure] = useState(urlInit.measure); // lead matchup: lnp = ALP v L/NP, onp = ALP v ON
  /* the primary facet's consideration mode (its own flag, not a matchup –
     it swaps which published numbers the party columns print, not which
     contest the table is keyed on). Only ever true while the primary facet
     is up: onFacet clears it everywhere else. */
  const [consM, setConsM] = useState(urlInit.cons);
  /* the confidence facet's lane pair: business gauges on true. Only the
     redesign reads it (the classic archive lists all four gauges), and it
     rides ?b=1 only while the confidence facet is up, exactly like the
     consM flag it sits beside */
  const [confBus, setConfBus] = useState(urlInit.confBus);
  const [range, setRange] = useState(urlInit.range);    // all | 12 | 6 | 3
  const [tagSel, setTagSel] = useState(new Set(urlInit.has)); // data-content tags; empty = all
  /* the archive's default sort is the PUBLISHED day, newest first (user
     call 2026-10-15: "put pub first, before fieldwork, and call it
     'PUBLISHED' and have it selected by default" - two days after the
     fieldwork default it reverses; publication had outranked fieldwork
     for half a day before that, reversed 2026-10-13). The split head's
     Published half carries the live sort; facet hops reset to the same
     default (onFacet below). */
  const [sort, setSort] = useState({ key: "pub", dir: -1 });
  const [facet, setFacet] = useState(urlInit.cycle === "current" ? urlInit.facet : "primary");
  const [demSplit, setDemSplit] = useState(urlInit.split);   // the demographics facet's split
  const [open, setOpen] = useState(null);     // expanded ROW
  const [pop, setPop] = useState(null);       // open filter popover
  /* Each view hides the columns it can't fill; it should hide the ROWS it
     can't fill too. Two thirds of the archive publishes no direction reading,
     and the old table answered "Direction" with 95 rows of dashes and left the
     reader to discover the Contains filter. So the view arms that filter
     itself – as a visible, removable pill, not a hidden default. */
  const [scope, setScope] = useState(urlInit.scope);
  React.useEffect(() => {
    if (!scopeSet) setScope(defaultScopeFor(facet, measure, consM));
  }, [pubBasis, facet, measure, consM, scopeSet]);

  /* Arriving from a dot on a chart. The filters ride in the URL now, so they
     survive the remount this trip causes - and any of them could hide the
     poll being asked for, not just the scope, so ALL of them go. The facet
     comes from the chart that was clicked, so a leadership dot lands on the
     leadership columns rather than on 2PP. */
  React.useEffect(() => {
    if (!focus) return;
    setCycle("current");
    setScope(false); setQ(""); setSel(new Set()); setLead("all"); setMeasure(DEFAULT_MEASURE);
    setConsM(false);
    setRange("all"); setTagSel(new Set());
    if (focus.facet) setFacet(focus.facet);
    /* a Who votes for whom dot names its tab's split; where the poll can't
       draw that pair (a Resolve dot from By state: it prints no city and
       country cut), it opens on the first split it can, so its row still
       carries figures - the opened table shows every cut either way. A
       demographics trip that names no split (the Latest table's "Also in
       this poll" line crosses here) is the same test against the split the
       facet happens to be sitting on */
    if (focus.split || focus.facet === "demographics") {
      const want = focus.split || demSplit;
      const fp = D.individualPolls.find((q) => q.pollster + "|" + q.released === focus.key);
      const can = (s) => !!(fp && demPairOf(fp, s));
      setDemSplit(can(want) ? want : DEM_SPLITS.map((s) => s.id).find(can) || want);
    }
    /* and a confidence release lands on its own lane pair: sitting on the
       consumer gauges while a business release is asked for hides the row,
       so the lane follows the opened release (the demSplit trip's shape) */
    if (focus.facet === "confidence") {
      const fp = confOnlyAll.find((q) => q.pollster + "|" + q.released === focus.key);
      if (fp && fp.conf) setConfBus(CONF_BUS_LANES.has(fp.conf.k));
    }
    setOpen(focus.key);
  }, [focus]);
  // this design's menu drops Confidence on narrow viewports (confWide); a
  // reader sitting on the facet as the window shrinks re-seats on Primary
  // rather than viewing a facet whose tab is no longer on offer
  React.useEffect(() => {
    if (!confWide && facet === "confidence") onFacet("primary");
  }, [confWide, facet]);
  // …and once the row is actually on the page, put it under the reader's eye.
  // The row and its open detail are centred as one block - centring the
  // skinny summary row alone leaves the whole breakdown hanging below the
  // middle of the screen; a pair taller than the viewport tucks the row just
  // under the pinned tab bar instead.
  const bodyRef = useRef(null);
  React.useEffect(() => {
    if (!focus || open !== focus.key || !bodyRef.current) return;
    // one placement pass: centred inside the usable viewport below the pinned
    // chrome; a pair taller than that tucks the row just under it
    const place = () => {
      if (!bodyRef.current) return;
      const row = bodyRef.current.querySelector("tr.arch-row.open, .rd-ap-row.open, .rd-ap-card.open");
      if (!row) return;
      const d = row.nextElementSibling;
      const pair = d && (d.classList.contains("rd-ap-open") || d.classList.contains("detail-row")) ? d : null;
      const top = row.getBoundingClientRect().top + window.scrollY;
      const h = (pair || row).getBoundingClientRect().bottom + window.scrollY - top;
      // the bar's own height, not its viewport bottom: on a hash-trip landing
      // at the top of the page the un-pinned bar could sit anywhere in flow.
      // The archive's own pinned chrome rides with it - once the table is
      // scrolled the .rd-ap-headwrap (column headings or the phone scale) sticks
      // just under the tab bar, so the row has to clear that too. read the
      // sticky top straight off the headwrap (it's already --rd-pin + 46/44,
      // the tab-bar height plus the rung's gutter) and add its own height.
      const bar = document.querySelector(".tabs.sticky");
      const hw = document.querySelector(".rd-ap-headwrap");
      const barH = bar ? bar.getBoundingClientRect().height : 0;
      const hwTop = hw ? (parseFloat(getComputedStyle(hw).top) || 0) : 0;
      const hwH = hw ? hw.offsetHeight : 0;
      // hwTop already includes the tab-bar height (it reads calc(var(--rd-pin)+N)),
      // so don't add barH again; the max() is a paranoia floor for the un-built
      // case where the headwrap isn't mounted yet
      const clear = Math.max(barH, hwTop + hwH) + 10;
      // centred inside the usable viewport below the pinned chrome …
      let y = top - (window.innerHeight + clear - h) / 2;
      // … but a group taller than that tucks the row just under it
      if (y > top - clear) y = top - clear;
      window.scrollTo({ top: Math.max(0, y), behavior: "auto" });
    };
    // the filters, facet and dem-split the focus trip just set re-render the
    // table in stages - the row's page position and its open detail keep
    // moving after the first commit (bumped month groups, arriving details).
    // Re-place on each animation frame until the row's anchor holds still,
    // so the landing isn't measured against a transient layout.
    let raf = 0, last = -1, still = 0;
    const t0 = Date.now();
    const tick = () => {
      raf = 0;
      const row = bodyRef.current && bodyRef.current.querySelector("tr.arch-row.open, .rd-ap-row.open, .rd-ap-card.open");
      const top = row ? row.getBoundingClientRect().top + window.scrollY : -1;
      if (top >= 0 && top !== last) { last = top; still = 0; } else still++;
      place();
      if (still < 2 && Date.now() - t0 < 900) raf = requestAnimationFrame(tick);
    };
    place();
    raf = requestAnimationFrame(tick);
    return () => { if (raf) cancelAnimationFrame(raf); };
  }, [focus, open, facet]);
  /* A filter pick re-filters the archive and re-renders the table in one
     commit - the heaviest render in the view. As a transition, the commit is
     interruptible (concurrent root): between chunks React yields, so the
     menu the reader just pressed stays alive while the table catches up. */
  const toggleTag = (id) => React.startTransition(() => setTagSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; }));
  const setRangeT = (v) => React.startTransition(() => setRange(v));
  const setSelT = (v) => React.startTransition(() => setSel(v));
  const setTagSelT = (v) => React.startTransition(() => setTagSel(v));
  /* useCallback, so a filter pick's re-render doesn't hand RdHouseLean a new
     prop identity and defeat its memo (the window export in rd-allpolls) */
  const onMeasure = React.useCallback((mv) => { setMeasure(mv); setLead("all"); }, []);
  const onFacet = (f) => {
    setFacet(f); setSort({ key: "pub", dir: -1 }); setPop(null);
    /* the consideration mode is the primary facet's; landing on the facet
       keeps it, leaving drops it (and drops its scope with it, via the
       seed below) */
    if (f !== "primary" && consM) setConsM(false);
    // the matchup survives the hop only if the 2PP facet is where we land –
    // every other facet resets it below – so seed the scope from the
    // matchup that will actually be in force
    setScopeSet(false); setScope(defaultScopeFor(f, f === "twopp" ? measure : DEFAULT_MEASURE, f === "primary" && consM));
    // the expanded row STAYS expanded: `open` keys the poll itself, and the
    // detail panel shows every measure whatever the facet. If the new facet's
    // scope hides that poll it simply isn't rendered, and it resurfaces –
    // still open – where the poll is listed again.
    // the matchup/ahead pair describes the 2PP lead column – it is hidden
    // outside that facet, so its filter must not keep biting invisibly
    if (f !== "twopp") { setLead("all"); setMeasure(DEFAULT_MEASURE); }
  };

  const onSort = (key) => setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: -1 }));
  const toggleHouse = (h) => React.startTransition(() => setSel((s) => { const n = new Set(s); n.has(h) ? n.delete(h) : n.add(h); return n; }));

  /* Auxiliary-measure rows merge only into facets whose fields they own:
     direction waves there, leadership waves under Leadership, never a
     stand-in primary/2PP row because no such question was asked. */
  const rows = React.useMemo(() => {
    const dirOnly = facet === "direction" ? dirOnlyAll.filter((p) => p.dir)
      : facet === "leadership" ? dirOnlyAll.filter((p) => p.appr && ["albNet", "taylorNet", "hansonNet"].some((k) => p.appr[k] != null) || p.ppm || p.ppmSets)
      : facet === "issues" ? dirOnlyAll.filter((p) => p.iss) : [];
    /* issuesOnlyPolls supplements, not an issues-house roster: the AES shared
       study also owns recalled primary and implied-2PP readings. Its noAgg flag
       keeps those readings out of every aggregate input. */
    const issOnly = facet === "issues" ? issOnlyAll
      : facet === "demographics" ? issOnlyAll.filter((p) => demPairOf(p, demSplit))
      : facet === "primary" || facet === "twopp" ? issOnlyAll.filter((p) => p.family === "aes" && p.alpImp != null) : [];
    const confOnly = facet === "confidence"
      ? (window.AP.rd ? confOnlyAll.filter((p) => p.conf && CONF_BUS_LANES.has(p.conf.k) === confBus) : confOnlyAll)
      : [];
    /* the fieldwork label carries no year (gen-data's fwLabel is a day–month
       range), so a row from a previous year can read as this year's – an old
       "25–30 Sep" looks like next week. Rows outside the current calendar
       year get a two-digit suffix ("… ’25"); current-year rows stay clean. */
    const NOW_YEAR = new Date().getFullYear();
    return (facet === "confidence" ? confOnly : [...D.individualPolls, ...dirOnly, ...issOnly]).map((p) => {
      const [y, mo] = p.ym.split("-").map(Number);
      const fullDate = `${p.day} ${D.monthName(mo)} ${String(y).slice(2)}`;
      const fieldLabel = p.fieldPending ? "TBC" : y === NOW_YEAR ? p.field : `${p.field} ’${String(y).slice(2)}`;
      const tags = pollTagIds(p);
      /* poll lean follows the basis: the implied 2PP minus the implied
         average of the OTHER polls fielded around it, or the NORMALISED
         published share (alpN) minus the published one – normalised so
         undecided-inclusive pairs compare fairly. The average is gen-data's
         §3c yardstick (p.yd): the headline's estimator read at the wave's
         fieldwork midpoint, the wave left out. It was the calendar month's
         average, which early in a month could be the wave itself. A wave with
         no figure on that basis, or no other poll within three weeks, has no
         lean at all. */
      const ydv = (k) => (p.yd && p.yd[k] ? p.yd[k].v : null);
      // on the average as printed (one decimal), so the detail's sentences add up
      const leanOf = (x, k) => (x != null && ydv(k) != null ? +(x - Math.round(ydv(k) * 10) / 10).toFixed(1) : null);
      const leanLnp = pubBasis ? leanOf(p.alpN, "lnp") : leanOf(p.alpImp, "imp");
      /* the same lean on ALP v ON: the house's own head-to-head against the
         pooled published ones, or its implied ALP–ON reading against the
         implied ALP–ON average – a genuinely separate quantity, carried by
         the One Nation primary rather than the Coalition's */
      const leanOn = pubBasis ? leanOf(p.tppAlt ? p.tppAlt.alp : null, "onp") : leanOf(p.alpOnImp, "onimp");
      /* house effect is the emitted all-history snapshot per pollster ON THE
         TABLE'S BASIS (gen-data runs the same estimator over tppRowsSynth as
         houseEffects.synth and over the published series as houseEffects.tpp –
         a house's implied bias is a different thing from its published-2PP
         lean and the two are never borrowed across), so the same value rides
         on every row that pollster owns; null when unmeasured. ALP v ON has
         the same two snapshots (synthOn / alp_on). */
      const HE = D.houseEffects || {};
      const hfxLnp = ((HE[pubBasis ? "tpp" : "synth"] || {})[p.pollster]) || null;
      const hfxOn = ((HE[pubBasis ? "alp_on" : "synthOn"] || {})[p.pollster]) || null;
      /* the Lean / House effect COLUMNS show the table's matchup; the
         matchups with no aggregate to be held against (L/NP v ON,
         3-cornered) show none. The breakdown prints both contests. */
      const lean = measure === "onp" ? leanOn : measure === "lnp" ? leanLnp : null;
      const hfx = measure === "onp" ? hfxOn : measure === "lnp" ? hfxLnp : null;
      // searchable haystack – everything a row knows, so the search box matches
      // fieldwork dates, samples, 2PP / primary / matchup figures, nets, flags
      const f1 = (v) => (v != null ? v.toFixed(1) : null);
      const hayParts = [
        p.pollster, p.field, fullDate, p.sample != null ? String(p.sample) : null,
        // the month the row is filed under, spelt for the search box: "Feb 26"
        // shows the year as two digits, so "feb 2026" / "february 2026" would
        // otherwise miss every poll they name
        D.monthName(mo) + " " + y, D.monthNameFull(mo) + " " + y,
        f1(p.alp), f1(p.lnp),
        lean != null ? (lean > 0 ? "+" : "") + lean.toFixed(1) : null,
        f1(p.p.alp), f1(p.p.lnp), f1(p.p.grn), f1(p.p.onp), f1(p.p.oth),
      ].filter(Boolean);
      // the publisher as printed, so "news24" / "afr" / "smh" finds the waves it
      // put its name to – "Self-published" is gen-data's stand-in, not a name
      if (p.client && p.client !== "Self-published") {
        hayParts.push(p.client);
        const clientAlias = AP_CLIENT_ALIASES[p.client.toLowerCase()];
        if (clientAlias) hayParts.push(clientAlias);
      }
      if (p.tpp3) hayParts.push(p.tpp3.alp.toFixed(1), p.tpp3.lnp.toFixed(1), p.tpp3.onp.toFixed(1), "3-cornered 3cp");
      if (p.tppAlt) hayParts.push(p.tppAlt.alp.toFixed(1), p.tppAlt.onp.toFixed(1), "alp v on one nation matchup");
      if (p.tppAlt2) hayParts.push(p.tppAlt2.lnp.toFixed(1), p.tppAlt2.onp.toFixed(1), "lnp v on one nation matchup");
      if (p.appr.albNet != null) hayParts.push("albanese " + p.appr.albNet);
      if (p.appr.taylorNet != null) hayParts.push("taylor " + p.appr.taylorNet);
      if (p.appr.hansonNet != null) hayParts.push("hanson " + p.appr.hansonNet);
      if (p.seats && p.seats.p) {
        hayParts.push("seat projection mrp");
        for (const k in p.seats.p) hayParts.push(k + " " + p.seats.p[k].est + " seats");
      }
      if (p.dir) {
        hayParts.push("direction right track wrong track",
          f1(p.dir.right), f1(p.dir.wrong), f1(p.dir.unsure),
          (p.dir.net > 0 ? "+" : "") + p.dir.net);
      }
      if (p.iss) {
        hayParts.push("issues salience best party");
        (p.iss.sal || []).concat(p.iss.conc || []).forEach(([lab, v]) => hayParts.push(lab, String(v)));
        const ib = issBestOf(p.iss);
        if (ib) hayParts.push(ib.who, String(ib.v));
      }
      if (p.conf) {
        hayParts.push("confidence economic sentiment consumer business", p.conf.lab, String(p.conf.v));
        if (p.conf.cond != null) hayParts.push("conditions", String(p.conf.cond));
      }
      // the effective-sample tag, so "missing"/"eff"/"tbc" find the waves
      // the Sample column badges (user call 2026-10-20; the gates live in
      // this file, above - MRP rows stay out of it: their "eff. n/a" is a
      // fixed legend already found by the house's "(MRP)" name)
      if (p.sampleEff != null) hayParts.push("eff effective sample", String(p.sampleEff));
      else if (rdEffMissing(p)) hayParts.push("eff effective sample missing no statement");
      else if (rdEffTbc(p)) hayParts.push("eff effective sample tbc pending");
      else if (rdEffEstimate(p) != null) hayParts.push("eff effective sample approximate estimated", String(rdEffEstimate(p)));
      hayParts.push(...tags);   // so "fav", "ppm" etc. match in the search box too
      const hay = hayParts.join(" ").toLowerCase();
      return {
        ...p, year: y, mo, fullDate, fieldLabel, lean, hfx, leanLnp, leanOn, hfxLnp, hfxOn, pubBasis, tags,
        hay: hay + " " + hay.replace(/–/g, "-"),   // hyphen typed in search matches the en dash
      };
    });
  }, [facet, pubBasis, measure, dirOnlyAll, issOnlyAll, confOnlyAll, confBus, demSplit]);
  const housesV = facet === "issues" || facet === "demographics" ? housesIss
    : (facet === "confidence" && confOnlyAll.length) ? housesConf
    : ((facet === "direction" || facet === "leadership") && dirOnlyAll.length) ? housesDir : houses;

  // only offer tag filters for data types actually present in the archive, so
  // e.g. "3PP" appears as a chip only once a three-cornered poll exists
  const availableTags = new Set();
  rows.forEach((r) => r.tags.forEach((tg) => availableTags.add(tg)));
  const shownTags = POLL_TAGS.filter((t) => availableTags.has(t.id));

  const latestX = D.mx(D.MONTHS[D.MONTHS.length - 1]);
  /* The box stays on `q`, the FILTER on the deferred echo: with the whole
     pipeline memoised below, a keystroke's urgent render finds every input
     unchanged and skips it, and the filtering runs once the query settles
     rather than once per keystroke. */
  const dq = React.useDeferredValue(q);
  const ql = dq.trim().toLowerCase();

  /* One predicate per filter, kept as a list rather than inlined, so the
     panels can ask the question the numbers beside each option answer: how
     many polls would this leave, given everything else already set. That means
     counting with exactly one predicate lifted out – `without(f)`. The whole
     filter→count→sort run sits behind one memo keyed on every input, so the
     work happens when a filter actually moves, not on every render. */
  /* A published-only matchup stands in for its facet's scope while it is
     picked (CONTEST_SCOPE notes why), so the pill reads "With an
     L/NP v ON 2PP" rather than the everything-but-nothing "With a 2PP". */
  const { scoping, without, houseN, tagN, rangeN, houseRank, sorted } = React.useMemo(() => {
    const x0 = range === "all" ? -Infinity : latestX - Number(range) / 12 - 0.06;
    /* the primary facet's consideration mode carries its own scope
       (CONS_SCOPE, beside the twopp matchup scopes) – the facet itself
       scopes nothing, so under the mode it is the only scope in play */
    const scoping = scope && (facet === "primary" && consM ? CONS_SCOPE :
                              (facet === "twopp" && CONTEST_SCOPE[measure]) || FACET_SCOPE[facet]);
    const TESTS = [
      ["who", (p) => !sel.size || sel.has(baseHouse(p.pollster))],
      // a row must contain EVERY selected data type (AND)
      ["has", (p) => !tagSel.size || [...tagSel].every((tg) => p.tags.includes(tg))],
      ["lead", (p) => { if (lead === "all") return true; const li = archLeadInfo(p, measure, tppBasis); return !!li && li.who === lead; }],
      ["when", (p) => range === "all" || p.x >= x0],
      ["q", (p) => !ql || ql.split(/\s+/).every((t) => p.hay.includes(t))],
      ["scope", (p) => !scoping || scoping.has(p)],
    ];
    const passing = (p, skip) => TESTS.every(([k, f]) => k === skip || f(p));
    const filtered = rows.filter((p) => passing(p, null));
    const without = (skip) => rows.filter((p) => passing(p, skip));

    // option counts, each against every other filter
    const houseRows = without("who");
    const houseN = {};
    houseRows.forEach((p) => { const b = baseHouse(p.pollster); houseN[b] = (houseN[b] || 0) + 1; });
    const tagRows = without("has");
    const tagN = {};
    tagRows.forEach((p) => p.tags.forEach((t) => { tagN[t] = (tagN[t] || 0) + 1; }));
    const whenRows = without("when");
    const rangeN = (r) => (r === "all" ? whenRows.length
      : whenRows.filter((p) => p.x >= latestX - Number(r) / 12 - 0.06).length);
    /* Ranked by how much a house polls, not alphabetically: Roy Morgan has 42
       waves here and Agenda C Synesis one, and an A–Z list buries the names a
       reader is looking for among the ones they have never heard of. Ranked by
       the count IN VIEW, which doesn't reshuffle under the reader's hand –
       selecting a pollster can't change a number computed with the pollster
       filter lifted out, so the order only moves when another panel does. */
    const houseRank = [...housesV].sort((a, b) => (houseN[b] || 0) - (houseN[a] || 0) || a.localeCompare(b));

    const getVal = (p, key) => {
      switch (key) {
        case "date": return p.x;
        /* published day sits beside fieldwork as the archive's second sort
           (2026-10-13): the FIELDWORK/PUB column head's Pub half. Three of
           181 rows record no `published` (the 2025 election result and two
           mid-redesign YouGov waves) - file them at their fieldwork close
           so they don't sink in the newest-first publication view. The key
           must stay on Date.parse's epoch-ms scale (p.x is a decimal YEAR -
           mixing the two sank these rows a billion keys below the rest). */
        case "pub": return Date.parse(p.published || p.released);
        case "pollster": return p.pollster;
        case "sample": return p.sample ?? -Infinity;
        case "alp": {
          const li = archLeadInfo(p, measure, tppBasis);
          return li ? li.m : -Infinity;
        }
        case "lean": return p.lean ?? -Infinity;
        case "hfx": return p.hfx ? p.hfx.v : -Infinity;
        /* the party columns sort on what they SHOW: first preferences
           ordinarily, the consideration share while the primary facet's
           consideration mode is on — on the default "would consider" range
           where the wave filed more than one (p.consLoose over p.cons,
           2026-10-17; a wave that printed none of that party sinks,
           exactly like a null elsewhere) */
        case "p.alp": return consM ? (p.cons && ((p.consLoose || p.cons).alp != null) ? (p.consLoose || p.cons).alp : -Infinity) : p.p.alp ?? -Infinity;
        case "p.lnp": return consM ? (p.cons && ((p.consLoose || p.cons).lnp != null) ? (p.consLoose || p.cons).lnp : -Infinity) : p.p.lnp ?? -Infinity;
        case "p.grn": return consM ? (p.cons && ((p.consLoose || p.cons).grn != null) ? (p.consLoose || p.cons).grn : -Infinity) : p.p.grn ?? -Infinity;
        case "p.onp": return consM ? (p.cons && ((p.consLoose || p.cons).onp != null) ? (p.consLoose || p.cons).onp : -Infinity) : p.p.onp ?? -Infinity;
        case "p.oth": return consM ? (p.cons && ((p.consLoose || p.cons).oth != null) ? (p.consLoose || p.cons).oth : -Infinity) : p.p.oth ?? -Infinity;
        case "und": { const u = D.undecidedCellOf(p); return u && u.v != null ? u.v : -Infinity; }
        case "appr.albNet": return p.appr.albNet != null ? p.appr.albNet : -Infinity;
        case "appr.taylorNet": return p.appr.taylorNet != null ? p.appr.taylorNet : -Infinity;
        case "appr.hansonNet": return p.appr.hansonNet != null ? p.appr.hansonNet : -Infinity;
        case "ppm.alb": { const c = ppmContests(p)[0]; return c && c.alb != null ? c.alb : -Infinity; }
        case "dir.right": return p.dir ? p.dir.right : -Infinity;
        case "dir.wrong": return p.dir ? p.dir.wrong : -Infinity;
        case "dir.unsure": return p.dir ? p.dir.unsure : -Infinity;
        case "dir.net": return p.dir ? p.dir.net : -Infinity;
        case "iss.topv": { const t = issTopOf(p.iss); return t ? t[1] : -Infinity; }
        case "iss.bestv": { const b = issBestOf(p.iss); return b ? b.v : -Infinity; }
        case "conf.lab": return (p.conf && p.conf.lab) || "";
        case "conf.v": return p.conf ? p.conf.v : -Infinity;
        case "conf.chg": return p.conf && p.conf.chg != null ? p.conf.chg : p.conf && p.conf.chgCalc != null ? p.conf.chgCalc : -Infinity;
        case "conf.cond": return p.conf && p.conf.cond != null ? p.conf.cond : -Infinity;
        // dem.<party>: that party's gap across the split in view
        default: {
          if (!key.startsWith("dem.")) return 0;
          const pr = demPairOf(p, demSplit);
          return pr && pr.gap[key.slice(4)] != null ? pr.gap[key.slice(4)] : -Infinity;
        }
      }
    };
    /* A row's sort key is derived work – archLeadInfo, ppmContests,
       issTopOf, demPairOf – and the comparator asks for it ~n·log n times,
       so each row's key is computed once ahead of the sort, not again per
       comparison. */
    const keyed = filtered.map((p) => [getVal(p, sort.key), p]);
    keyed.sort((a, b) => {
      const va = a[0], vb = b[0];
      if (va < vb) return -sort.dir;
      if (va > vb) return sort.dir;
      // stable tiebreak: newest first
      return b[1].x - a[1].x;
    });
    const sorted = keyed.map((kv) => kv[1]);
    return { scoping, without, houseN, tagN, rangeN, houseRank, sorted };
  }, [rows, ql, sel, tagSel, lead, range, scope, facet, measure, consM, pubBasis, sort, demSplit, housesV]);

  /* The table shows a page at a time. At ~90px a row, all 163 made a
     19,600px page and buried the diagnostics under it. Any change to what is
     listed or how starts again from the first page; a row being asked for
     (a chart dot, an open breakdown) always makes the cut. */
  const PAGE = 40;
  const [limit, setLimit] = useState(PAGE);
  React.useEffect(() => { setLimit(PAGE); }, [ql, sel, lead, range, tagSel, scope, facet, consM, confBus, sort.key, sort.dir, measure]);
  const openIdx = open ? sorted.findIndex((p) => p.pollster + "|" + p.released === open) : -1;
  const shownRows = sorted.slice(0, Math.max(limit, openIdx + 1));

  /* the confidence facet's print: the indices publish decimals, NAB's net
     balance prints as integers - keep each house's own typography (the mood
     panel's NICE does the same) */
  const fmtConfFig = (v, signed) =>
    (v < 0 ? "−" : signed && v > 0 ? "+" : "") +
    (Number.isInteger(Math.abs(v)) ? String(Math.abs(v)) : Math.abs(v).toFixed(1));

  const total = rows.length;
  /* the archive's full extent, direction-only and issues-only waves
     included: on the facets those waves don't sit in, the counts acknowledge
     them ("163 of 182 polls") rather than imply the view's rows are
     everything there is */
  const totalAll = D.individualPolls.length + dirOnlyAll.length + issOnlyAll.length;
  const clearAll = () => {
    setQ("");
    React.startTransition(() => {
      setSel(new Set()); setLead("all"); setMeasure(DEFAULT_MEASURE); setRange("all");
      setTagSel(new Set()); setScope(false); setPop(null); setConsM(false);
    });
  };
  // Boolean(): the chain ends on a Set size, so with no filters this was the
  // NUMBER 0 – and {0 && <button/>} renders a literal 0 next to the poll count.
  const anyFilter = Boolean(ql || sel.size || lead !== "all" || range !== "all" || tagSel.size);

  /* What is currently on, as removable pills. The scope pill is marked `auto`
     – dashed, quieter – because the view set it, not the reader. In the 2PP
     view it lives elsewhere: beside the lead control in the ap-2line wrapper
     below, so a phone sees the pair share one line. */
  const RANGE_LAB = { "12": "Last 12 months", "6": "Last 6 months", "3": "Last 3 months" };
  const MEASURE_LAB = { lnp: "ALP v L/NP", onp: "ALP v ON", lnponp: "L/NP v ON", "3cp": "3-cornered" };
  const HOLDER_LAB = { alp: "ALP", lnp: "L/NP", onp: "ON" };
  const pills = [];
  if (ql) pills.push({ k: "q", lab: "“" + q.trim() + "”", off: () => setQ("") });
  [...sel].forEach((h) => pills.push({ k: "h" + h, lab: h, off: () => toggleHouse(h) }));
  if (range !== "all") pills.push({ k: "r", lab: RANGE_LAB[range], off: () => setRangeT("all") });
  [...tagSel].forEach((t) => pills.push({ k: "t" + t, lab: (POLL_TAG_META[t] || {}).label || t, off: () => toggleTag(t) }));
  if (lead !== "all") pills.push({ k: "l", lab: HOLDER_LAB[lead] + " ahead", off: () => setLead("all") });
  if (scoping && facet !== "twopp") pills.push({ k: "s", lab: scoping.label, auto: true, off: () => chooseScope(false) });

  /* …and back the other way: every non-default filter is written to the
     query string, so the address bar at any moment IS the link to this
     exact table – in the short scheme the restore above reads. replaceState,
     never pushState: the back button should leave the page, not uncheck one
     box at a time. Only departures from the defaults are written, so the
     plain archive keeps its plain URL. Params the view OWNS (its own keys
     and every legacy spelling, so old links normalise on first write) are
     deleted and re-set; params owned by other views (the cycles view's "c")
     are parsed out of the live URL and left untouched, so the two writers
     can never clobber each other. The guard against a no-op write matters:
     without it the URL was normalised every render, and this effect also
     runs for the reader who typed a stale or partial query by hand. */
  const FACET_BY_ID = { twopp: "2", leadership: "l", direction: "d", issues: "i", confidence: "c", demographics: "g" };  // facet → URL letter (inverse of the restore map)
  const DEM_BY_ID = { gender: "g", education: "e", place: "p", home: "h", income: "n", country: "b" };   // split → URL letter; age is the omitted default
  const MEAS_BY_ID = { lnp: "c", onp: "o", lnponp: "lo", "3cp": "3" };    // matchup → URL letter; the page's default matchup is omitted
  const LEAD_BY_ID = { alp: "a", lnp: "l", onp: "o" };                    // holder → URL letter; "all" is the omitted default
  React.useEffect(() => {
    const OWNED = ["q", "w", "t", "h", "v", "l", "f", "s", "g", "k", "b", "cy", "who", "when", "has", "vs", "lead", "view", "scope"];
    const p = new URLSearchParams(window.location.search);
    OWNED.forEach((k) => p.delete(k));
    if (cycle !== "current") p.set("cy", cycle);
    if (ql) p.set("q", q.trim());
    if (sel.size) p.set("w", archMask(URL_HOUSES, sel));
    if (range !== "all") p.set("t", range);
    if (tagSel.size) p.set("h", archMask(POLL_TAGS.map((t) => t.id), tagSel));
    if (measure !== DEFAULT_MEASURE) p.set("v", MEAS_BY_ID[measure]);
    if (lead !== "all") p.set("l", LEAD_BY_ID[lead]);
    if (facet !== "primary") p.set("f", FACET_BY_ID[facet]);
    // like the split below, the consideration mode only means something on
    // its own facet – and consM can only stand there (onFacet, urlInit)
    if (consM) p.set("k", "1");
    // the confidence lane likewise only means something on its own facet
    if (confBus && facet === "confidence") p.set("b", "1");
    // the split only means something on its own facet, so only there is it written
    if (facet === "demographics" && DEM_BY_ID[demSplit]) p.set("g", DEM_BY_ID[demSplit]);
    /* consider-mode's scope is its own (FACET_SCOPE.primary stays null), so
       its removal must join this writing list too or a link copied after
       removing the pill would restore with the pill back */
    if (!scope && (FACET_SCOPE[facet] || consM)) p.set("s", "0");
    const qs = p.toString();
    const L = window.location;
    const next = L.pathname + (qs ? "?" + qs : "") + L.hash;
    if (next !== L.pathname + L.search + L.hash) writeUrl("replaceState", next);
  });

  // ---- CSV export of the CURRENTLY filtered + sorted rows -----------------
  // A flat, analysis-friendly schema (one row per poll), independent of the
  // active facet – so the download always carries every measure, for exactly
  // the rows the filters left on screen, in the order they're shown.
  const CSV_COLS = [
    ["Pollster", (p) => p.pollster],
    ["Fieldwork", (p) => (p.fieldPending ? "TBC" : p.field)],
    ["Fieldwork end", (p) => p.released],
    ["Sample", (p) => p.sample],
    // the figure each row is weighted on, and the house-filed original it
    // equals where the pollster published one (absent-not-zero elsewhere)
    ["Effective sample", (p) => (p.sampleEff == null ? "" : p.sampleEff)],
    ["Primary ALP", (p) => p.p.alp], ["Primary L/NP", (p) => p.p.lnp],
    ["Primary GRN", (p) => p.p.grn], ["Primary ON", (p) => p.p.onp], ["Primary OTH", (p) => p.p.oth],
    ["2PP ALP", (p) => p.alp], ["2PP L/NP", (p) => p.lnp],
    ["ALP v ON", (p) => (p.tppAlt ? p.tppAlt.alp : "")],
    ["L/NP v ON", (p) => (p.tppAlt2 ? p.tppAlt2.lnp : "")],
    ["Poll lean", (p) => p.lean],
    ["House effect", (p) => (p.hfx ? p.hfx.v : "")],
    ["PPM Albanese", (p) => { const c = ppmContests(p)[0]; return c ? c.alb ?? "" : ""; }],
    ["PPM Opp. ldr", (p) => { const c = ppmContests(p)[0]; return c ? (c.taylor ?? c.ley ?? "") : ""; }],
    ["PPM Hanson", (p) => { const c = ppmContests(p)[0]; return c ? (c.hanson ?? "") : ""; }],
    ["Albanese metric", (p) => (p.appr.metricBy ? p.appr.metricBy.alb : "")],
    ["Opp. ldr metric", (p) => (p.appr.metricBy ? p.appr.metricBy.taylor : "")],
    ["Hanson metric", (p) => (p.appr.metricBy ? p.appr.metricBy.hanson : "")],
    ["Albanese net", (p) => p.appr.albNet],
    ["Opp. ldr net", (p) => p.appr.taylorNet],
    ["Hanson net", (p) => p.appr.hansonNet],
    // seat projections are MRP-only, so these columns are empty for most rows
    ["Seats ALP", (p) => (p.seats && p.seats.p.alp ? p.seats.p.alp.est : "")],
    ["Seats L/NP", (p) => (p.seats && p.seats.p.lnp ? p.seats.p.lnp.est : "")],
    ["Seats GRN", (p) => (p.seats && p.seats.p.grn ? p.seats.p.grn.est : "")],
    ["Seats ON", (p) => (p.seats && p.seats.p.onp ? p.seats.p.onp.est : "")],
    ["Seats OTH", (p) => (p.seats && p.seats.p.oth ? p.seats.p.oth.est : "")],
    ["Right direction", (p) => (p.dir ? p.dir.right : "")],
    ["Wrong track", (p) => (p.dir ? p.dir.wrong : "")],
    ["Direction unsure", (p) => (p.dir ? p.dir.unsure : "")],
    ["Direction net", (p) => (p.dir ? p.dir.net : "")],
    ["Contains", (p) => p.tags.join(" ")],
    // Appended, so the columns above keep their places. The vote by group:
    // each poll's first preferences for the common groups, exactly as the
    // pooled figures use them (gen-data DEMO_BY_POLL) – and how they were read
    ["Groups read from", (p) => (p.grp ? p.grp.r : "")],
    ...(D.demoGroups || []).flatMap((g, gi) => ["ALP", "L/NP", "GRN", "ON", "OTH"].map((lab, k) =>
      [g + " " + lab, (p) => { const v = p.grp && p.grp.v[gi]; return v ? v[k] : ""; }])),
    // where One Nation's new voters came from: % of each 2025 group now voting
    // One Nation, and of its own 2025 voters still with it
    ["2025 L/NP now ON", (p) => (p.sw && p.sw.lnp != null ? p.sw.lnp : "")],
    ["2025 ALP now ON", (p) => (p.sw && p.sw.alp != null ? p.sw.alp : "")],
    ["2025 GRN now ON", (p) => (p.sw && p.sw.grn != null ? p.sw.grn : "")],
    ["2025 OTH now ON", (p) => (p.sw && p.sw.oth != null ? p.sw.oth : "")],
    ["2025 ON still ON", (p) => (p.sw && p.sw.onp != null ? p.sw.onp : "")],
    // issues waves: the top what-matters reading (salience share, or SEC
    // Newgate's unprompted most-mentioned concern) and the best-party verdict
    // the same confidence tiers pick (pool-adjusted, else the wave's own)
    ["Top issue", (p) => { const t = issTopOf(p.iss); return t ? t[0] : ""; }],
    ["Top issue %", (p) => { const t = issTopOf(p.iss); return t ? t[1] : ""; }],
    ["Best on it", (p) => { const b = issBestOf(p.iss); return b ? (ISS_PARTY_META[b.who] || [b.who])[0] : ""; }],
    ["Best on it %", (p) => { const b = issBestOf(p.iss); return b ? b.v : ""; }],
    // confidence releases: the gauge's index (or NAB's printed net balance),
    // its printed change, and NAB's conditions reading riding its rows
    ["Confidence series", (p) => (p.conf ? p.conf.lab : "")],
    ["Confidence figure", (p) => (p.conf ? p.conf.v : "")],
    ["Confidence change", (p) => (p.conf && p.conf.chg != null ? p.conf.chg : p.conf && p.conf.chgCalc != null ? p.conf.chgCalc : "")],
    ["NAB conditions", (p) => (p.conf && p.conf.cond != null ? p.conf.cond : "")],
  ];
  const exportCsv = () => downloadCsv(
    `auspol-tracker-polls-${D.latest.updatedISO}.csv`,
    [CSV_COLS.map((c) => c[0]), ...sorted.map((p) => CSV_COLS.map((c) => c[1](p)))]);

  if (window.AP.rd && cycle !== "current") return (
    <div className="view view-allpolls">
      <window.RdAllPollsHistory cycle={cycle} onCycle={chooseCycle} options={cycleOptions}
        sourceStatus={historyStatus} onRetry={() => setHistoryAttempt((n) => n + 1)}
        tppBasis={tppBasis} setTppBasis={setTppBasis} downloadCsv={downloadCsv} />
    </div>
  );

  /* The redesign draws the table itself (rd-allpolls);
     everything above - the filters, their counts, the address bar, the sort,
     the open row, the export - is shared with it. */
  if (window.AP.rd) return (
    <div className="view view-allpolls">
      <RdAllPolls rows={rows} sorted={sorted} total={total} houses={housesV} houseRank={houseRank} houseN={houseN}
        tagN={tagN} shownTags={shownTags} rangeN={rangeN} RANGE_LAB={RANGE_LAB}
        facet={facet} onFacet={onFacet} measure={measure} onMeasure={onMeasure} tppBasis={tppBasis} setTppBasis={setTppBasis}
        consM={consM} setConsM={setConsM} confBus={confBus} setConfBus={setConfBus}
        q={q} setQ={setQ} sel={sel} setSel={setSelT} toggleHouse={toggleHouse} range={range} setRange={setRangeT}
        tagSel={tagSel} setTagSel={setTagSelT} toggleTag={toggleTag} pop={pop} setPop={setPop}
        pills={pills} clearAll={clearAll} sort={sort} onSort={onSort} open={open} setOpen={setOpen}
        focus={focus} onBack={onBack} backLabel={backLabel} exportCsv={exportCsv} bodyRef={bodyRef}
        ofTotal={totalAll} ofHouses={housesAll.length} demSplit={demSplit} setDemSplit={setDemSplit}
        cycle={cycle} onCycle={chooseCycle} cycleOptions={cycleOptions} />
    </div>
  );

  return (
    <div className="view view-allpolls">
      <div className="ap-head">
        <div>
          <h2 className="card-title">{facet === "confidence" ? "Economic sentiment" : "All polls"}</h2>
          <p className="card-sub">
            {facet === "confidence"
              ? "Every confidence-index release (business and consumer) since the 2025 election"
              : <>
                  Every individual national poll in the archive, {total}{totalAll !== total ? " of " + totalAll : ""} polls from {housesAll.length} pollsters,
                  {" "}{(() => {  // span computed from the data, so it stays honest as rows are added
                    const src = D.individualPolls;
                    const f = src[0], l = src[src.length - 1];
                    if (!f || !l) return null;
                    const lab = (ym) => { const [y, m] = ym.split("-").map(Number); return D.monthNameFull(m) + " " + y; };
                    /* the start is the first fieldwork's OPENING month (fym), not
                       the close-month the ym bucket is named for: the term's first
                       wave ran 5 May–1 Jun, and this span read "June 2025" until
                       the opening month was admitted */
                    return lab(f.fym || f.ym) + "–" + lab(l.ym);   // range: tight en dash, never spaced
                  })()}
                </>}
          </p>
        </div>
        {/* phone only (CSS hides it wider): the filter bar's own copy of
            this count is the one desktop sees */}
        <div className="ap-head-side">
          <TextToggle value={facet} onChange={onFacet} options={FACETS}
            ariaLabel="Archive table view" caps />
          <span className="ap-count">
            <strong>{sorted.length}</strong>{sorted.length !== total ? " of " + totalAll : ""} {sorted.length === 1 ? "poll" : "polls"}
          </span>
        </div>
      </div>

      {/* phone (≤560px) only: the facet pair and the count, copies of
          .ap-head-side's; the jump pills to the three diagnostic panels left
          with the panels themselves (now pages of their own, 2026-10-15) */}
      <div className="ap-jumps">
        <TextToggle value={facet} onChange={onFacet} options={FACETS}
          ariaLabel="Archive table view" caps className="ap-facet" />
        <span className="ap-jumps-count">
          <strong>{sorted.length}</strong>{sorted.length !== total ? " of " + totalAll : ""} {sorted.length === 1 ? "poll" : "polls"}
        </span>
      </div>

      {/* The basis as a visible control. The 2PP column's heading also
          switches it, but that was the only way in - a hidden affordance on
          desktop, and on phones (where the column is .hide-md) no way at all. */}
      {facet === "twopp" && (
        <div className="ap-basis-narrow">
          <span className="ap-ctl-group">
            <span className="ap-ctl-lab">Basis</span>
            <TextToggle value={tppBasis} onChange={setTppBasis}
                        options={[{ id: "imp", label: "implied" }, { id: "resp", label: "published" }]}
                        ariaLabel="Two-party basis" caps />
          </span>
        </div>
      )}

      <div className="ap-bar">
        <div className="ap-search">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"
               strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7"></circle><path d="M21 21l-4.3-4.3"></path>
          </svg>
          <input type="text" value={q} onChange={(e) => setQ(e.target.value)}
                 autoCorrect="off" spellCheck={false}
                 placeholder="Search anything…" aria-label="Search polls" />
          {q && <button className="ap-search-x" onClick={() => setQ("")} aria-label="Clear search">×</button>}
        </div>

        <FilterPop id="who" label="Pollster" open={pop} setOpen={setPop}
          summary={sel.size === 0 ? null : sel.size === 1 ? [...sel][0] : sel.size + " selected"}>
          <div className="ap-pop-head">
            <span>{housesV.length} pollsters</span>
            {sel.size > 0 && <button className="ap-clear" onClick={() => setSel(new Set())}>Clear</button>}
          </div>
          <div className="ap-poplist" role="group" aria-label="Pollsters">
            {houseRank.map((h) => (
              <PopRow key={h} on={sel.has(h)} label={h} n={houseN[h] || 0} onClick={() => toggleHouse(h)} />
            ))}
          </div>
        </FilterPop>

        <FilterPop id="when" label="Time" open={pop} setOpen={setPop}
          summary={range === "all" ? null : RANGE_LAB[range]}>
          {/* a set of role="radio" rows is only a choice to a screen reader if a
              radiogroup says so – otherwise each one reads as a stray control */}
          <div className="ap-poplist" role="radiogroup" aria-label="Time span">
            {[["all", "Any time"], ["12", "Last 12 months"], ["6", "Last 6 months"], ["3", "Last 3 months"]].map(([id, lab]) => (
              <PopRow key={id} radio on={range === id} label={lab} n={rangeN(id)} onClick={() => setRange(id)} />
            ))}
          </div>
        </FilterPop>

        <FilterPop id="has" label="Contains" open={pop} setOpen={setPop}
          summary={tagSel.size === 0 ? null : tagSel.size === 1 ? (POLL_TAG_META[[...tagSel][0]] || {}).label : tagSel.size + " measures"}>
          <div className="ap-pop-head">
            <span>What the poll published</span>
            {tagSel.size > 0 && <button className="ap-clear" onClick={() => setTagSel(new Set())}>Clear</button>}
          </div>
          <div className="ap-poplist" role="group" aria-label="Measures published">
            {shownTags.map((t) => (
              <PopRow key={t.id} on={tagSel.has(t.id)} label={t.label} note={t.title}
                      n={tagN[t.id] || 0} onClick={() => toggleTag(t.id)} />
            ))}
          </div>
          <p className="ap-pop-foot">Selecting two asks for polls carrying both.</p>
        </FilterPop>

        {/* The lead column is a 2PP idea, so its controls live and die with
            that view – and they are one button, because choosing the matchup
            and filtering by who holds it are the same thought. It is named
            Contest, not Lead, because the matchup it picks sets the 2PP the
            table shows as well as the lead column. The button and
            the view's "With a 2PP" scope pill share the ap-2line wrapper,
            which unfolds into the bar's flex row at every width: the Contest
            toggle lands right after Contains, even on a phone. */}
        {facet === "twopp" && (
          <div className="ap-2line">
            <FilterPop id="lead" label="Contest" open={pop} setOpen={setPop}
              summary={[measure !== DEFAULT_MEASURE ? MEASURE_LAB[measure] : null, lead !== "all" ? HOLDER_LAB[lead] + " ahead" : null].filter(Boolean).join(", ") || null}>
            <div className="ap-pop-head"><span>Two-party contest</span></div>
            <div className="ap-poplist" role="radiogroup" aria-label="Two-party contest">
              {/* the two Labor contests lead the list in the order of the
                  rival ruling – the rival Labor is doing worst against
                  first (DEFAULT_MEASURE, so the list opens on its own
                  default), the other second – then the published-only
                  matchups. Fixed ALP v L/NP first read as the Coalition
                  being the contest even in months One Nation is. */}
              {[DEFAULT_MEASURE === "onp" ? "onp" : "lnp", DEFAULT_MEASURE === "onp" ? "lnp" : "onp", "lnponp", "3cp"].map((m) => (
                <PopRow key={m} radio on={measure === m} label={MEASURE_LAB[m]}
                        n={rows.filter((r) => archLeadInfo(r, m)).length} onClick={() => onMeasure(m)} />
              ))}
            </div>
            <div className="ap-pop-head bordered"><span>Held by</span></div>
            <div className="ap-poplist" role="radiogroup" aria-label="Lead held by">
              {[{ id: "all", label: "Either" }].concat(
                ({ lnp: ["alp", "lnp"], onp: ["alp", "onp"], lnponp: ["lnp", "onp"], "3cp": ["alp", "lnp", "onp"] })[measure]
                  .map((id) => ({ id, label: HOLDER_LAB[id] }))).map((o) => (
                <PopRow key={o.id} radio on={lead === o.id} label={o.label}
                        n={o.id === "all" ? without("lead").length
                           : without("lead").filter((r) => { const li = archLeadInfo(r, measure); return li && li.who === o.id; }).length}
                        onClick={() => setLead(o.id)} />
              ))}
            </div>
          </FilterPop>
            {scoping && (
              <span className="ap-pill auto">
                {scoping.label}
                <button type="button" onClick={() => chooseScope(false)} aria-label={"Remove filter: " + scoping.label}>×</button>
              </span>
            )}
          </div>
        )}

        <div className="ap-bar-end">
          <span className="ap-count">
            <strong>{sorted.length}</strong>{sorted.length !== total ? " of " + totalAll : ""} {sorted.length === 1 ? "poll" : "polls"}
          </span>
          {/* big screens only – a spreadsheet export is a desktop task, and the
              button would crowd the narrow filter stack on phones */}
          <button className="ap-export" onClick={exportCsv}
                  title="Download these rows as CSV – exactly the current filters and order"
                  aria-label={"Export " + sorted.length + " polls as CSV"}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
                 strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12M12 15l-4-4M12 15l4-4M4 19h16"></path>
            </svg>
            Export CSV
          </button>
        </div>
      </div>

      {pills.length > 0 && (
        <div className="ap-active">
          {pills.map((f) => (
            <span key={f.k} className={"ap-pill" + (f.auto ? " auto" : "")}>
              {f.lab}
              <button type="button" onClick={f.off} aria-label={"Remove filter: " + f.lab}>×</button>
            </span>
          ))}
          {pills.length > 1 && <button className="ap-clear" onClick={clearAll}>Clear all</button>}
        </div>
      )}

      <div className="table-wrap ap-wrap">
        <table className="poll-table archive">
          {/* 149 rows whose only name was a heading three elements away. Said
              once, out of sight, so a screen reader meets the table already
              knowing what it is and how much of it the filters left. */}
          <caption className="sr-only">
            All polls, {(FACETS.find((f) => f.id === facet) || {}).label} columns –
            {" "}{sorted.length} of {facet === "confidence" ? confOnlyAll.length : totalAll}
            {" "}{facet === "confidence" ? "releases" : "polls"}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="exp-col" aria-hidden="true"></th>
              <ArchSortTh label="Pollster" k="pollster" sort={sort} onSort={onSort} className="ta-l" />
              <ArchSortTh label="Fieldwork" short="Field" k="date" sort={sort} onSort={onSort} className="ta-l" />
              <ArchSortTh label="Sample" k="sample" sort={sort} onSort={onSort} className="hide-md" />
              {/* the house's own published effective n - only where the
                  pollster published one in its APC methodology statement
                  (Resolve, Roy Morgan et al. publish none and dash). Sparse
                  column, so not sortable. */}
              <th scope="col" className="hide-md"
                  title="Effective sample, where the pollster published one in its Australian Polling Council methodology statement">n<sub>eff</sub></th>

              {facet === "twopp" && (<>
                {/* the 2PP column head is the basis switch – names the ACTIVE
                    basis like the hero's toggle, flips the whole page to the
                    other one (same App state the hero toggle drives) */}
                <th scope="col" className="ta-l apub-col hide-md">
                  <button type="button" className="th-basis" onClick={() => setTppBasis(tppBasis === "imp" ? "resp" : "imp")}
                          title={pubBasis
                            ? "Each poll's headline figures exactly as the pollster released them – click to switch to implied 2PP at the 2025 election's preference flows"
                            : "Each poll's primaries read at the 2025 election's preference flows – one fixed table, so the column compares house to house; the wave's own published 2PP sits in its breakdown. Click to switch to the published figures"}>
                    {pubBasis ? "As published" : <>Implied 2PP{" "}<span className="th-basis-def">(default)</span></>}
                    <span className="th-basis-swap" aria-hidden="true">⇄</span>
                  </button>
                </th>
                <ArchSortTh label={({ lnp: "Lead, ALP v L/NP", onp: "Lead, ALP v ON", lnponp: "Lead, L/NP v ON", "3cp": "Lead, 3-cornered" })[measure]} short="Lead" k="alp" sort={sort} onSort={onSort} />
                {/* hide-sm: the last column to go on a phone – see the .hide-sm
                    note in the stylesheet. The row detail carries "Poll lean". */}
                <ArchSortTh label="Poll lean" short="Lean" k="lean" sort={sort} onSort={onSort} className="hide-sm" />
                <ArchSortTh label="House effect" short="H/fx" k="hfx" sort={sort} onSort={onSort} className="hide-sm" />
              </>)}
              {facet === "primary" && pOrder.map((id) => {
                const c = PCOLS[id];
                return c.k
                  ? <ArchSortTh key={id} label={c.label} k={c.k} sort={sort} onSort={onSort} className={c.cls ? c.cls.trim() : undefined} />
                  : <th key={id} scope="col" className={(c.cls || " hide-md").trim()}>{c.label}</th>;
              })}
              {facet === "leadership" && (<>
                <ArchSortTh label="Preferred PM" k="ppm.alb" sort={sort} onSort={onSort} className="ta-l two-pp-col hide-md" />
                <ArchSortTh label="Alb net" short="Alb" k="appr.albNet" sort={sort} onSort={onSort} />
                {/* the archive spans the Ley → Taylor handover, so the column
                    belongs to the OFFICE, not a name */}
                <ArchSortTh label="Opp. ldr net" short="Opp" k="appr.taylorNet" sort={sort} onSort={onSort} />
                <ArchSortTh label="Hanson net" short="Han" k="appr.hansonNet" sort={sort} onSort={onSort} />
              </>)}
              {facet === "direction" && (<>
                <ArchSortTh label="Right direction" short="Right" k="dir.right" sort={sort} onSort={onSort} />
                <ArchSortTh label="Wrong track" short="Wrong" k="dir.wrong" sort={sort} onSort={onSort} />
                <ArchSortTh label="Unsure" k="dir.unsure" className="hide-md" sort={sort} onSort={onSort} />
                <ArchSortTh label="Net" k="dir.net" sort={sort} onSort={onSort} />
              </>)}
              {facet === "issues" && (<>
                <ArchSortTh label="Top issue" k="iss.topv" sort={sort} onSort={onSort} className="ta-l"
                  title="The issue most voters named, and the share naming it" />
                <ArchSortTh label="Best on it" k="iss.bestv" sort={sort} onSort={onSort}
                  title="The party voters trust most on that issue, and its share" />
              </>)}
              {/* confidence: three gauges print an index (100 = neutral), NAB
                  a net balance (0 = neutral) - every figure is the house's own
                  printed number, so no basis switch and no lean column. The
                  gauge itself sits in the pollster cell's second line. */}
              {facet === "confidence" && (<>
                <ArchSortTh label="Figure" k="conf.v" sort={sort} onSort={onSort} />
                <ArchSortTh label="Change" short="Chg" k="conf.chg" sort={sort} onSort={onSort} className="hide-md"
                  title="Change on the series' previous release – NAB's rows add its trading-conditions reading" />
              </>)}
            </tr>
          </thead>
          <tbody ref={bodyRef}>
            {shownRows.map((p, i) => {
              const alpLead = p.alp >= 50;
              /* Identity, not position: this used to carry the row's index,
                 so re-sorting the table silently closed whatever was open -
                 and nothing outside could ask for a particular poll. House
                 plus fieldwork end is the same key AP.pollRowKey hands out. */
              const rowId = p.pollster + "|" + p.released;
              const arrived = !!focus && focus.key === rowId;
              const isOpen = open === rowId;
              const colCount = facet === "primary" ? 10 : facet === "leadership" ? 9 : facet === "direction" ? 9 : facet === "issues" ? 8 : facet === "confidence" ? 7 : 9;
              return (
                <React.Fragment key={rowId}>
                <tr className={"poll-row arch-row" + (isOpen ? " open" : "") + (arrived ? " arrived" : "")}
                    onClick={() => setOpen(isOpen ? null : rowId)}>
                  <td className="exp-col">
                    <button className={"exp-btn" + (isOpen ? " open" : "")}
                            aria-label={isOpen ? "Collapse" : "Expand full breakdown"}
                            aria-expanded={isOpen}>▸</button>
                  </td>
                  <td className="ta-l pollster-cell">
                    <PollsterName name={p.pollster} url={p.url} />
                    {/* the publisher, as the Latest-polls table shows it; the
                        APC statement link lives in the breakdown, where the
                        release links are - a third line in every row cost
                        the archive a screen of height per 20 polls */}
                    <span className="pollster-mode">{p.client}</span>
                    {p.tags.length > 0 && (
                      <span className="poll-tags" aria-label={"Contains " + p.tags.map((id) => POLL_TAG_META[id].label).join(", ")}>
                        {p.tags.map((id) => (
                          <span key={id} className={"ptag t-" + id + (tagSel.has(id) ? " hit" : "")}
                                title={POLL_TAG_META[id].title}>{POLL_TAG_META[id].label}</span>
                        ))}
                      </span>
                    )}
                  </td>
                  <td className="ta-l muted">{p.fieldPending ? rdFieldTbc(p) : p.fieldLabel}</td>
                  <td className="num muted hide-md">{p.sample != null ? window.AUSPOL.sampleEl(p, facet === "twopp" && tppBasis === "resp" ? "twoppPub" : facet) : "—"}</td>
                  {/* only ever a house-filed figure - a dash means the pollster
                      published no effective sample, not that there is no n */}
                  <td className="num hide-md">
                    {p.sampleEff == null
                      ? <span className="muted">—</span>
                      : <span title="Effective sample as published by the pollster (APC methodology statement)">
                          {p.sampleEff.toLocaleString()}
                        </span>}
                  </td>

                  {facet === "twopp" && (<>
                  <td className="ta-l apub-col hide-md"><ArchTpp p={p} basis={tppBasis} measure={measure} /></td>
                  <td className="num"><ArchLead p={p} measure={measure} basis={tppBasis} /></td>
                  {/* Lean and House effect are held against the MATCHUP's
                      aggregate – a negative on ALP v ON is One Nation's ink,
                      not the Coalition's – and a matchup with no aggregate
                      shows a dash that says so */}
                  <td className="num hide-sm">
                    {p.lean == null
                      ? <span className="dash" title={!["lnp", "onp"].includes(measure) ? "No aggregate on this matchup to hold the poll against"
                            : pubBasis ? "No published figure on this matchup to compare with the aggregate" : "No implied figure this wave, so no lean against the implied aggregate"}>—</span>
                      : <span className={"arch-lean " + (p.lean > 0.05 ? "alp" : p.lean < -0.05 ? (measure === "onp" ? "onp" : "lnp") : "flat")}
                              title={(pubBasis ? "Published " : "Implied ") + MEASURE_LAB[measure] + (pubBasis ? " minus the average of the other polls fielded around it" : " minus the implied average of the other polls fielded around it")}>
                          {p.lean > 0 ? "+" : ""}{p.lean.toFixed(1)}
                        </span>}
                  </td>
                  <td className="num hide-sm">
                    {p.hfx == null
                      ? <span className="dash" title={!["lnp", "onp"].includes(measure) ? "No cross-pollster consensus on this matchup to measure a house effect against"
                            : pubBasis ? "Too few published-basis polls to measure a house effect" : "Too few implied-basis polls to measure a house effect"}>—</span>
                      : <span className={"arch-lean " + (p.hfx.v > 0.05 ? "alp" : p.hfx.v < -0.05 ? (measure === "onp" ? "onp" : "lnp") : "flat")}
                              title={`House effect: this pollster's ${pubBasis ? "" : "implied "}${MEASURE_LAB[measure]} sits ${p.hfx.v > 0 ? "+" : ""}${p.hfx.v.toFixed(1)} pts ${p.hfx.v >= 0 ? "to Labor" : measure === "onp" ? "to One Nation" : "to the Coalition"} against the cross-pollster consensus${pubBasis ? "" : " on the implied basis"} (n=${p.hfx.n})`}>
                          {p.hfx.v > 0 ? "+" : ""}{p.hfx.v.toFixed(1)}
                        </span>}
                  </td>
                  </>)}
                  {facet === "primary" && pOrder.map((id) => (
                  <td key={id} className={"num" + (PCOLS[id].cls || "")} style={PCOLS[id].style}>
                    {p.p[id] != null ? p.p[id].toFixed(1) : "—"}
                  </td>
                  ))}
                  {facet === "leadership" && (<>
                  <td className="two-pp-col share-col hide-md">
                    {ppmContests(p).length === 0
                      ? <span className="dash" title="No preferred-PM question this wave">—</span>
                      : <ShareBar segs={ppmContestSegs(ppmContests(p)[0])} compact flag={ppmFlag(ppmContests(p))} />}
                  </td>
                  <td className="num"><ArchApprCell s={p.appr.alb} net={p.appr.albNet} metric={p.appr.metricBy && p.appr.metricBy.alb} /></td>
                  <td className="num"><ArchApprCell s={p.appr.taylor} net={p.appr.taylorNet} metric={p.appr.metricBy && p.appr.metricBy.taylor} /></td>
                  <td className="num"><ArchApprCell s={p.appr.hanson} net={p.appr.hansonNet} metric={p.appr.metricBy && p.appr.metricBy.hanson} /></td>
                  </>)}
                  {facet === "direction" && (<>
                  <td className="num" style={{ color: "var(--mood-pos)", fontWeight: 600 }}>
                    {p.dir ? <>{p.dir.right.toFixed(1)}<ChgTag v={p.dir.chg && p.dir.chg.right} refDate={p.dir.ref} /></> : <span className="dash">—</span>}
                  </td>
                  <td className="num" style={{ color: "var(--mood-neg)", fontWeight: 600 }}>
                    {p.dir ? <>{p.dir.wrong.toFixed(1)}<ChgTag v={p.dir.chg && p.dir.chg.wrong} refDate={p.dir.ref} /></> : <span className="dash">—</span>}
                  </td>
                  {/* a two-answer reading (SEC Newgate) has no unsure share: a dash, not 0.0 */}
                  <td className="num muted hide-md">{p.dir && p.dir.unsure > 0 ? p.dir.unsure.toFixed(1) : "—"}</td>
                  <td className="num"><ArchDirCell d={p.dir} /></td>
                  </>)}
                  {facet === "issues" && (<>
                  <td className="ta-l"><ArchIssTop iss={p.iss} /></td>
                  <td className="num"><ArchIssBest iss={p.iss} /></td>
                  </>)}
                  {facet === "confidence" && (<>
                  <td className="num" style={{ fontWeight: 600 }}>
                    {p.conf ? fmtConfFig(p.conf.v) : <span className="dash">—</span>}
                  </td>
                  {/* NAB's conditions reading (businesses only) rides the
                      change column, paren-wrapped, on its own rows */}
                  <td className="num muted hide-md">
                    {p.conf && p.conf.chg != null
                      ? <>{fmtConfFig(p.conf.chg, true)}
                          {p.conf.cond != null && <span className="muted">{" (" + fmtConfFig(p.conf.cond) + " cond.)"}</span>}
                        </>
                      : "—"}
                  </td>
                  </>)}
                </tr>
                {isOpen && (
                  <tr className="detail-row">
                    <td colSpan={colCount}>
                      <ArchPollDetail p={p} onBack={arrived ? onBack : null} backLabel={backLabel} />
                    </td>
                  </tr>
                )}
                </React.Fragment>
              );
            })}
            {sorted.length === 0 && (
              <tr className="arch-empty">
                <td colSpan={facet === "primary" ? 10 : facet === "leadership" ? 9 : facet === "issues" ? 8 : facet === "confidence" ? 7 : 9}>
                  No polls match these filters. <button className="ap-clear" onClick={clearAll}>Clear filters</button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {shownRows.length < sorted.length && (
        <div className="ap-more">
          <button type="button" className="ap-jump" onClick={() => setLimit((n) => n + PAGE)}>
            Show {Math.min(PAGE, sorted.length - shownRows.length)} more
          </button>
          <button type="button" className="ap-more-all" onClick={() => setLimit(sorted.length)}>
            Show all {sorted.length}
          </button>
          <span className="ap-more-n">{shownRows.length} of {sorted.length} shown</span>
        </div>
      )}
      <p className="table-hint">
        Tap any poll for its full breakdown, Search matches anything in a row,{" "}
        {CANT_HOVER ? "Tap" : "Click"} any column heading to sort.
      </p>
      <HowTo label="How to read this table" paras={[
        <>Dates are fieldwork windows; publication dates sit in the breakdown. “—” means the
        pollster didn’t publish that measure.</>,
        <>{pubBasis
          ? "“As published” lists each poll’s headline figures exactly as the pollster released them. The lead bar draws the published margin out from a tie line at its centre"
          : "“Implied 2PP” reads each poll’s primaries at the 2025 election’s preference flows – one fixed table, so the column compares house to house; the wave’s own published 2PP sits in its breakdown. The lead bar draws that implied margin out from a tie line at its centre"}
        {" "}(the L/NP v ON and 3-cornered matchups are the pollsters’ own published figures – the
        site prices no implied series for them).
        <span className="hint-wide"> {CANT_HOVER ? "Tap" : "Click"} the “{pubBasis ? "As published" : "Implied 2PP"}”
        heading to switch bases.</span><span className="hint-narrow"> The Basis switch above the table changes bases.</span></>,
        window.AUSPOL.latest.method && window.AUSPOL.latest.method.kind === "model"
        ? <><strong>Poll lean</strong> is the poll’s {pubBasis ? "published 2PP" : "implied 2PP"} minus the model’s line at its
        fieldwork, estimated without it. <strong>House effect</strong> is how far a pollster systematically sits from the
        cross-house consensus on {pubBasis ? "published" : "implied"} 2PP, as the model estimates it today: a lean that may
        drift slowly, and stays near zero while the pollster has published few polls. The aggregates take it out, and it is a
        property of the pollster, not of this one poll.</>
        : <><strong>Poll lean</strong> is the poll’s {pubBasis ? "published 2PP minus the average" : "implied 2PP minus the implied average"} of the
        other polls fielded within three weeks of it, weighted as the headline is. <strong>House effect</strong> is how far a pollster systematically sits from the
        cross-house consensus on {pubBasis ? "published" : "implied"} 2PP – pooled from its polls with a
        90-day half-life, so its recent methods count for more, and shrunk toward zero while it has
        published few. The aggregates subtract it, read as of each figure’s own time, and it is a
        property of the pollster, not of this one poll.</>,
        <><strong>n<sub>eff</sub></strong> is the pollster’s own published effective sample, from its
        Australian Polling Council methodology statement – Newspoll, YouGov, Essential, DemosAU, RedBridge/Accent,
        and Fox & Hedgehog publish one; Resolve and Roy Morgan publish none, so a dash there means
        unpublished, not unknown.</>,
      ]} />
    </div>
  );
}

/* The menu's three pages (the ☰ in the tab bar, TABS' menu entries): the
   archive-wide diagnostics that sat under the All polls table until
   2026-10-15, each now a page of its own. Off the table they hold their
   own two-party contest - Labor's main rival by the hero's ruling, as the
   table defaults to - and the flows page opens on that contest too. The
   design they replaced draws its own panels, on the 2PP facet and the whole
   term, which is where they used to mount by default. */
function MenuPageView({ id, tppBasis }) {
  const { D } = window.AP;
  const [measure, setMeasure] = useState(() => window.AP.measureOfMatchup((D.latest || {}).rivalLead));
  if (window.AP.rd) return (
    <div className={"view view-" + id}>
      {id === "disagreement" && <RdDisagree />}
      {id === "leans" && <RdHouseLean measure={measure} onMeasure={setMeasure} tppBasis={tppBasis} />}
      {id === "flows" && <RdFlows measure={measure} />}
      {id === "flows-explained" && <RdExplained />}
      {id === "public-opinion" && <RdPublicOpinion />}
      {id === "changelog" && <RdChangelog />}
    </div>
  );
  return (
    <div className={"view view-" + id}>
      {id === "disagreement" && <VariancePanel facet="twopp" rangeId="all" />}
      {id === "leans" && <HouseLeanPanel rangeId="all" />}
      {id === "flows" && ((D.latest && D.latest.rivalLead) === "alp_on"
        ? <><FlowDriftOnPanel rangeId="all" /><FlowDriftPanel rangeId="all" /></>
        : <><FlowDriftPanel rangeId="all" /><FlowDriftOnPanel rangeId="all" /></>)}
      {/* the explainer is a redesign page; under design=old its article body
          still renders (the .ex-* styles are page-level, not rd-gated), just
          without the rd head */}
      {id === "flows-explained" && <div className="ex-body" dangerouslySetInnerHTML={{ __html: window.EXPLAINED_ARTICLE || "" }} />}
      {/* Public opinion has no classic-design twin: its body alone mounts
          here (the .pubop-* styles are page-level, like the explainer's),
          lazily fetching its sidecar; the rd head lives in RdPublicOpinion */}
      {id === "public-opinion" && <PublicOpinionBody />}
      {/* the change log's console predates the redesign split: the same
          console marks up both designs (the .cl-* styles are page-level in
          template.html, not rd-gated); the redesign adds its own head above */}
      {id === "changelog" && <ChangelogEntries />}
    </div>
  );
}

/* The change log's console: every movement of the aggregate's two-party
   figure and every finding's arrival or departure, entry by entry as polls
   land (data/changelog.json → D.changelog, newest last there; the page lists
   newest first). The design is the one the retired /changelog/ satellite
   page introduced 2026-10-12 – IBM Plex Mono, one grid line per entry: ISO
   date, [kind] tag, text with the figures lit like syntax, a recording bar
   up top and a waiting cursor at the tail. The list was the Info about
   block's until 2026-10-15, when it became the ☰ menu's fifth page; the
   tab's first render restated it as a quiet prose list and the user called
   for the console back the same day ("keep the old changelog design … that
   code-like chunk that logged all the changes"). Static-article twin:
   ssChangelogBlock in build.mjs – keep the two in step. The redesign and
   the classic design both render THIS console. */
const CL_KIND = { poll: "poll", conf: "conf", flows: "flows", finding: "finding", meta: "headline", seed: "start", lead: "lead" };
/* figures and arrows lit like syntax: split on the same two patterns the
   build-side lit() wraps after escaping (React escapes the text nodes
   itself, so a split/map is the equivalent move here) */
function clLit(s) {
  const out = [];
  const re = /(\d[\d,]*(?:\.\d+)?%?|→)/g;
  let m, at = 0, k = 0;
  while ((m = re.exec(s))) {
    if (m.index > at) out.push(s.slice(at, m.index));
    out.push(<span key={"l" + k++} className={m[0] === "→" ? "cl-ar" : "cl-n"}>{m[0]}</span>);
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push(s.slice(at));
  return out;
}
function ChangelogEntries() {
  const { D } = window.AP;
  const newest = [...(D.changelog || [])].reverse();
  const n = newest.length;
  const since = n ? newest[n - 1].date : null;
  return (
    <section className="cl-term" aria-label="Change log entries, newest first">
      <div className="cl-bar"><span className="cl-file"><b>data/</b>changelog</span><span className="cl-live"><i aria-hidden="true"></i>recording</span></div>
      <div className="cl-body">
        <p className="cl-cmt"># {n} {n === 1 ? "entry" : "entries"}{since ? " since " + since : ""}</p>
        <ol className="cl-log">
          {newest.map((e, i) => {
            const kind = CL_KIND[e.kind] ? e.kind : "meta";
            const rep = i > 0 && newest[i - 1].date === e.date;
            return (
              <li key={i} className={"cl-e cl-k-" + kind}>
                <time className={"cl-date" + (rep ? " cl-rep" : "")} dateTime={e.date}>{e.date}</time>
                <span className="cl-tag">{CL_KIND[kind]}</span>
                <p className="cl-text">{kind === "lead"
                  ? <><strong className="cl-big" data-party={e.party || undefined}>{e.text}</strong>{e.detail ? <span className="cl-sub">{clLit(e.detail)}</span> : null}</>
                  : clLit(e.text)}
                  {e.links ? e.links.map((l, j) => <React.Fragment key={j}> <a className="cl-src" href={l.url}>{l.name} ↗</a></React.Fragment>)
                    : e.url ? <> <a className="cl-src" href={e.url}>release ↗</a></> : null}
                </p>
              </li>
            );
          })}
        </ol>
        <p className="cl-wait"><b aria-hidden="true">›</b>next entry when the next poll or confidence release lands<span className="cl-cur" aria-hidden="true"></span></p>
      </div>
    </section>
  );
}

function RdChangelog() {
  return (
    <section className="rd-sec rd-changelog" id="changelog" aria-labelledby="rd-clog-t">
      <div className="rd-eyebrow">
        <h2 className="rd-title" id="rd-clog-t">Changelog</h2>
        <span className="rd-meta">What’s moved numbers when</span>
      </div>
      <RdHed head="Latest changelog entries"
        dek={<>What has moved the aggregate’s two-party preferred estimate, and when each statistical finding appeared or fell away, as well as the four economic-confidence gauges – recorded entry by entry as new readings land, newest first. Most entries are written by a poll landing – the <a className="fb-link" href="/feed.xml">RSS feed</a> lists each new poll as it is added, with a link to the pollster’s own release.</>} />
      <ChangelogEntries />
    </section>
  );
}


// ====================================================================
// INFO – the explainers
// ====================================================================
/* About, the questions every reader asks first, the method every section
   shares, then one explainer per section of the site in the page's order
   (see THE PAGE'S SHAPE inside infoTerms). It replaces the method footer that
   used to sit under all three tabs: three sections of flowing prose that a
   reader had to scroll past the whole page to reach and then read end-to-end
   to find one definition.

   The figures inside are LIVE. A definition that quotes a number has to quote
   the current one or it becomes a second, drifting copy of the page - the same
   rule the share card is held to.

   Every entry carries a stable id, because other panels link INTO them: the
   hero's "Weighted aggregate" is a link to the entry defining it, and the
   entry arrived at grows a way back (see window.AP.openTerm). Ids are fixed
   strings rather than slugs derived from the term, so rewording a heading
   cannot quietly break a link pointing at it. */

function infoTerms(D) {
  const L = D.latest, prim = D.latest.primary;
  /* the Labor v One Nation flow table as the estimator reads it (gen-data's
     flowTables), so these entries can never quote a stale setting */
  const FT = D.flowTables.onp, FB = D.flowTables.onBand;
  const fpc = (v) => +(100 * v).toFixed(1) + "%", fpt = (v) => String(+(100 * v).toFixed(1));
  /* the state flow estimates' federal back-test (gen-data flowHistory), so the
     counted-and-estimated entry quotes the test the chart was built on */
  const FHB = D.flowHistory && D.flowHistory.fed && D.flowHistory.fed.backtest;
  const fhRange = (r) => (r ? (r[0] === r[1] ? r[0].toFixed(1) : r[0].toFixed(1) + "–" + r[1].toFixed(1)) : "");
  const fhWord = (n) => ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] || String(n);
  const onM = L.onImp && L.onImp.ci95 != null ? L.onImp.ci95 : (L.onImp ? L.onImp.band : null);
  const counts = {};
  D.individualPolls.forEach((p) => { counts[p.pollster] = (counts[p.pollster] || 0) + 1; });
  /* One name per house, as the hero counts them (housesTracked): a house's
     MRP, SMS or pooled release is the same pollster, not another source. */
  const baseHouse = (h) => h.replace(/ \((MRP|SMS|pooled)\)$/, "");
  const houseCounts = {};
  Object.keys(counts).forEach((h) => { houseCounts[baseHouse(h)] = (houseCounts[baseHouse(h)] || 0) + counts[h]; });
  const sources = Object.keys(houseCounts).sort((a, b) => houseCounts[b] - houseCounts[a]).join(", ");
  /* National direction's sources, as the panel's foot used to give them: the
     main supplier and its share, the rest, any house on a lone reading
     (dated), and any house that has stopped (by its first quiet month). */
  const dirSources = (() => {
    const polls = D.directionPolls || [], n = {};
    polls.forEach((d) => { n[d.pollster] = (n[d.pollster] || 0) + 1; });
    const ymLong = (ym) => D.monthNameFull(Number(ym.slice(5))) + " " + ym.slice(0, 4);
    const list = (a) => a.length > 2 ? a.slice(0, -1).join(", ") + ", and " + a[a.length - 1] : a.join(" and ");
    const inactive = (D.directionHousesAll || []).filter((h) => /inactive/.test(h)).map((h) => h.replace(/ \(inactive\)/, ""));
    const active = Object.keys(n).filter((h) => !inactive.includes(h)).sort((a, b) => n[b] - n[a]);
    const top = active[0];
    if (!top) return "";
    const rest = active.slice(1);
    const out = ["Most readings are " + top + (top === "Roy Morgan" ? "’s weekly poll" : "’s") + ": "
      + n[top] + " of the " + polls.length + " since May 2025."];
    if (rest.length) out.push(list(rest) + " supply the rest.");
    rest.filter((h) => n[h] === 1).forEach((h) => {
      out.push(h + " has asked it only once, in " + ymLong(polls.find((d) => d.pollster === h).ym) + ".");
    });
    inactive.forEach((h) => {
      const ym = (D.directionStoppedSince || {})[h];
      out.push(h + " asked it too" + (ym ? " until it became inactive in " + ymLong(ym) : ", but has stopped") + ".");
    });
    return out.join(" ");
  })();
  /* The 2PP the hero leads with is the implied one (tppBasis defaults to
     "imp"), so every figure quoted "beside the headline" is read off that
     nowcast; the published one stands in only if the implied window is empty. */
  const SL = D.synthLatest;
  const hl = SL && SL.ci95 != null
    ? { ci: SL.ci95, n: SL.n, nEff: SL.nEff }
    : { ci: L.alp2ppCi95 ?? 0, n: L.method.nPolls, nEff: L.alp2ppNEff };
  /* Show-your-working tables (weighted-aggregate entry). Every row is the
     estimator's own, emitted beside the headline it builds, so the Σ line at
     the foot of each table reproduces the figure the hero prints. */
  const F = (v) => (+v).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const swP = D.showWorking && D.showWorking.primary;
  const swT = D.showWorking && D.showWorking.tpp;
  /* federal: the primary model has no window of weights, so its working is
     each recent poll's printed Labor share, the house's lean then, the share
     less the lean, the line at its fieldwork without it, and its pull – how
     far today's figure would move without it */
  const primWorkModel = swP && swP.model && swP.rows.length ? (
    <div className="info-work-wrap">
      <table className="info-work">
        <thead><tr><th>Pollster</th><th>Fieldwork</th><th>Mid</th><th>Labor</th><th>lean</th><th>less lean</th><th>line without it</th><th>pull</th></tr></thead>
        <tbody>
          {swP.rows.map((r) => (
            <tr key={r.firm + r.fw}>
              <td>{r.firm}</td><td>{r.fw}</td><td>{r.mid}</td><td>{F(r.x)}</td>
              <td>{r.lean == null ? "–" : F(r.lean)}</td><td>{r.adj == null ? "–" : F(r.adj)}</td>
              <td>{r.level == null ? "–" : F(r.level)}</td><td>{r.pull == null ? "–" : (r.pull > 0 ? "+" : "") + F(r.pull)}</td>
            </tr>
          ))}
          <tr className="info-work-sum"><td colSpan="8">
            Labor today: {swP.v.toFixed(1)}, with a 95% interval of {swP.lo.toFixed(1)} to {swP.hi.toFixed(1)}, from all {swP.polls} polls since the election
            {" "}({swP.houses} pollsters; the {swP.zero} regular ones set the zero). These are the {swP.k} polls in the 21 days to {swP.ref}.
          </td></tr>
        </tbody>
      </table>
      <p className="info-work-note">A poll that sits where its pollster usually sits barely moves the figure, however recent.
        One that surprises moves it most, and less when the pollster's polls usually scatter more than their samples imply.</p>
    </div>
  ) : null;
  const primWork = swP && swP.model ? primWorkModel : swP && swP.rows.length ? (
    <div className="info-work-wrap">
      <table className="info-work">
        <thead><tr><th>Pollster</th><th>Fieldwork</th><th>Mid</th><th>Published</th><th>lean</th><th>xᵢ</th><th>d</th><th>nᵢ</th><th>m</th><th>wᵢ</th></tr></thead>
        <tbody>
          {swP.rows.map((r) => (
            <tr key={r.firm + r.fw}>
              <td>{r.firm}</td><td>{r.fw}</td><td>{r.mid}</td><td>{F(r.x)}</td>
              <td>{F(r.lean)}</td><td>{F(r.adj)}</td><td>{r.d}</td><td>{r.n}</td><td>{r.m}</td><td>{F(r.w)}</td>
            </tr>
          ))}
          <tr className="info-work-sum"><td colSpan="10">
            Σwᵢ = {F(swP.sw)}, Σwᵢxᵢ = {F(swP.swx)}, the mean is {F(swP.swx)} ÷ {F(swP.sw)} = {F(swP.mean)}
            {" "}→ {swP.v.toFixed(1)} for Labor, from the {swP.k} polls in the 21 days to {swP.ref}.
          </td></tr>
        </tbody>
      </table>
      <p className="info-work-note">The five-party check: debiased, the parties sum to {swP.adjTotal}
        {" "}({["alp", "lnp", "grn", "onp", "oth"].filter((k) => swP.parties[k]).map((k) => swP.parties[k].adj.toFixed(2)).join(", ")})
        {" "}against {swP.plainTotal} unweighted
        {swP.rescaled
          ? ` – past the half-point tolerance, so all five are scaled by ${swP.plainTotal} ÷ ${swP.adjTotal}, which is how the Labor figure above lands at ${swP.v.toFixed(1)}.`
          : " – within the half-point tolerance, so nothing is rescaled."}</p>
    </div>
  ) : null;
  /* the published 2PP's model (gen-data §2t): as the primary's working, each
     recent poll's Labor share of its published pair (rebased to 100 where
     undecided stayed inside), the house's lean then, the share less the lean,
     the line at its fieldwork without it, and its pull on today's figure */
  const tppWorkModel = swT && swT.model && swT.rows.length ? (
    <div className="info-work-wrap">
      <table className="info-work">
        <thead><tr><th>Pollster</th><th>Fieldwork</th><th>Mid</th><th>Published</th><th>Labor</th><th>lean</th><th>less lean</th><th>line without it</th><th>pull</th></tr></thead>
        <tbody>
          {swT.rows.map((r) => (
            <tr key={r.firm + r.fw}>
              <td>{r.firm}</td><td>{r.fw}</td><td>{r.mid}</td><td>{r.pair}</td><td>{F(r.x)}</td>
              <td>{r.lean == null ? "–" : F(r.lean)}</td><td>{r.adj == null ? "–" : F(r.adj)}</td>
              <td>{r.level == null ? "–" : F(r.level)}</td><td>{r.pull == null ? "–" : (r.pull > 0 ? "+" : "") + F(r.pull)}</td>
            </tr>
          ))}
          <tr className="info-work-sum"><td colSpan="9">
            Labor’s published two-party figure today: {swT.v.toFixed(1)}, with a 95% interval of {swT.lo.toFixed(1)} to {swT.hi.toFixed(1)},
            {" "}from all {swT.polls} published pairs since the election ({swT.houses} pollsters). These are the {swT.k} in the 21 days to {swT.ref}.
          </td></tr>
        </tbody>
      </table>
      <p className="info-work-note">A pair published with undecided voters still inside it is rebased to 100 first. A pollster that publishes no pair adds no row.</p>
    </div>
  ) : null;
  const tppWork = swT && swT.model ? tppWorkModel : swT && swT.rows.length ? (
    <div className="info-work-wrap">
      <table className="info-work">
        <thead><tr><th>Pollster</th><th>Fieldwork</th><th>Mid</th><th>Published</th><th>of pair</th><th>lean</th><th>xᵢ</th><th>d</th><th>nᵢ</th><th>m</th><th>wᵢ</th></tr></thead>
        <tbody>
          {swT.rows.map((r) => (
            <tr key={r.firm + r.fw}>
              <td>{r.firm}</td><td>{r.fw}</td><td>{r.mid}</td><td>{r.pair}</td>
              <td>{F(r.x)}</td><td>{F(r.lean)}</td><td>{F(r.adj)}</td>
              <td>{r.d}</td><td>{r.n}</td><td>{r.m}</td><td>{F(r.w)}</td>
            </tr>
          ))}
          <tr className="info-work-sum"><td colSpan="11">
            Σwᵢ = {F(swT.sw)}, Σwᵢxᵢ = {F(swT.swx)}, the published figure is {F(swT.swx)} ÷ {F(swT.sw)} = {F(swT.mean)}
            {" "}→ {swT.v.toFixed(1)}, from the {swT.k} polls in the window.
          </td></tr>
        </tbody>
      </table>
    </div>
  ) : null;
  const onp = Math.round(prim.onp);
  const acc = D.accuracy;
  /* Only cycles with a final two-party figure are scored; primary-only
     records belong in the primary comparison, never a zero-miss average. */
  const accCycles = acc ? acc.cycles.filter((c) => c.err != null) : [];
  const accFirst = accCycles.length ? accCycles[0].year : null, accLast = accCycles.length ? accCycles[accCycles.length - 1].year : null;
  const accGaps = acc ? (D.cycles || []).map((c) => c.year)
    .filter((y) => y >= accFirst && y <= accLast && !accCycles.some((c) => c.year === y)) : [];
  const accSpan = acc && accCycles.length ? (
    <>the {accCycles.length} elections from {accFirst} to {accLast} with final two-party figures on
    record{accGaps.length ? <> (no two-party figure is on record for {accGaps.length > 1 ? accGaps.slice(0, -1).join(", ") + " or " + accGaps[accGaps.length - 1] : accGaps[0]})</> : null}</>) : null;
  const accShared = acc ? accCycles.filter((c) => c.n >= 2 && c.sameSide)
    .sort((a, b) => b.absErr - a.absErr)[0] : null;
  /* Term-to-term links: the same hi-term tap-to-define treatment the hero
     gets, only here the "back" label names the entry the reader came from. */
  const xref = (to, from, label) => (
    <button type="button" className="hi-term"
            onClick={() => window.AP.openTerm && window.AP.openTerm(to, from)}>{label}</button>);
  /* A "Show the working" fold: the definition reads on its own, and the
     formula or worked table is one tap away for whoever wants it. */
  const working = (children) => (
    <details className="info-working"><summary>Show the working</summary>{children}</details>);
  /* the house-effect shrinkage, stated from the estimator's own setting */
  const shrinkK = (L.method && L.method.shrinkK) || 1.5;
  const shrinkWord = { 1: "one", 1.5: "one and a half", 2: "two", 3: "three" }[shrinkK] || String(shrinkK);
  const shrinkKeep = (n) => Math.round((100 * n) / (n + shrinkK));
  const eff = <>n<sub>eff</sub></>;

  /* Last-election flows: the tables Past cycles reads each term through
     (D.lefTables), the month the sitting term's rival changed (D.rivalWalk),
     and each table's miss on the next election's primaries. The 1987-93
     tables are one lumped minor-party flow (the AEC published no flow by
     party, and those polls give one combined minor-party vote); the
     pre-1987 Morgan-era terms carry era-calibrated DLP/Democrat splits.
     Misses split at 1984 (user review 2026-10-21): before it the official
     two-party results are themselves estimates, so a miss there measures
     agreement with an estimate, not a count. */
  const lefT = (D.lefTables || []).slice().sort((a, b) => a.year - b.year);
  const lefAll = lefT.map((t, i) => (t.bt == null || !lefT[i + 1] ? null : { at: lefT[i + 1].year, bt: t.bt, era: !!t.era, fit: t.fit }))
    .filter(Boolean);
  const lefMiss = lefAll.filter((m) => m.at >= 1984);
  const lefOld = lefAll.filter((m) => m.at < 1984);
  const meanAbs = (a) => (a.length ? a.reduce((s, m) => s + Math.abs(m.bt), 0) / a.length : null);
  const lefMean = meanAbs(lefMiss), lefOldMean = meanAbs(lefOld);
  /* the 1958-83 tables (Parliamentary Library targets), the 1955 table
     left out: its DLP flow was chosen with 1958 in view */
  const lefMidMean = meanAbs(lefOld.filter((m) => m.at >= 1958 && m.fit != null));
  const lefAnchorMax = Math.max(0, ...lefT.filter((t) => !t.era && t.anchor != null).map((t) => Math.abs(t.anchor)));
  const LPM = (D.lefPollMiss || {}).pre;
  const lefBig = lefMiss.slice().sort((a, b) => Math.abs(b.bt) - Math.abs(a.bt)).slice(0, 3);
  /* "2013 and 2022, when Labor did 1.0 points better than projected, and
     2019, when it did 0.8 worse" – the misses grouped by direction, each
     group naming its years and the size (or range) of its miss. */
  const lefBigText = (() => {
    const yrs = (a) => a.map((m) => m.at).sort((x, y) => x - y)
      .reduce((s, y, i, arr) => s + (i ? (i === arr.length - 1 ? (arr.length > 2 ? ", and " : " and ") : ", ") : "") + y, "");
    const size = (a) => {
      const v = a.map((m) => Math.abs(m.bt).toFixed(1)).sort();
      return (v[0] === v[v.length - 1] ? v[0] : v[0] + "–" + v[v.length - 1]) + " points";
    };
    const better = lefBig.filter((m) => m.bt < 0), worse = lefBig.filter((m) => m.bt > 0);
    const parts = [];
    if (better.length) parts.push(yrs(better) + ", when Labor did " + size(better) + " better than projected");
    if (worse.length) parts.push(yrs(worse) + ", when " + (better.length ? "it" : "Labor") + " did "
      + (better.length ? size(worse).replace(" points", "") : size(worse)) + " worse" + (better.length ? "" : " than projected"));
    return parts.join(", and ");
  })();
  const onSince = (() => {
    const w = D.rivalWalk || [];
    const i = w.findIndex((r, k) => r.who === "alp_on" && (k === 0 || w[k - 1].who !== "alp_on"));
    if (i < 0) return null;
    const [yy, mm] = w[i].ym.split("-").map(Number);
    return D.monthNameFull ? D.monthNameFull(mm) + " " + yy : w[i].ym;
  })();
  /* Vote switching (the One Nation sources panel): the latest YouGov wave
     for the worked example, and every wave for the working table. */
  const ONS = D.onSources;
  const onsWaves = ONS ? ONS.waves : [];
  const onsYg = [...onsWaves].reverse().find((w) => w.pollster === "YouGov") || null;
  /* who publishes the tables, and (on the model) the month they start and
     how far the regular pollsters sit apart on Coalition voters */
  const ONS_NAME = { "RedBridge/Accent": "RedBridge" };
  const onsHouseList = ONS ? [...new Set(onsWaves.map((w) => ONS_NAME[w.pollster] || w.pollster))] : [];
  const onsHouses = onsHouseList.length < 3 ? onsHouseList.join(" and ") : onsHouseList.slice(0, -1).join(", ") + " and " + onsHouseList[onsHouseList.length - 1];
  const onsSince = ONS && ONS.since && D.monthNameFull ? D.monthNameFull(+ONS.since.slice(5, 7)) : "February";
  const onsGap = (() => {
    const L = ONS && ONS.leans ? Object.entries(ONS.leans).filter(([, l]) => l && l.lnp != null) : [];
    if (L.length !== 2) return null;
    const [[h1, l1], [h2, l2]] = L[0][1].lnp >= L[1][1].lnp ? L : [L[1], L[0]];
    const gap = l1.lnp - l2.lnp, nm = (h) => ONS_NAME[h] || h;
    return gap >= 1
      ? <> {nm(h1)}’s tables find about {Math.round(gap)} points more of 2025 Coalition voters backing One Nation than {nm(h2)}’s, so the panel’s figure sits midway between them.</>
      : <> {nm(h1)}’s and {nm(h2)}’s tables agree within a point on Coalition voters, and the panel’s figure sits midway between them.</>;
  })();
  const onsWork = onsWaves.length ? (
    <div className="info-work-wrap">
      <table className="info-work">
        <thead><tr><th>Poll</th><th>Fieldwork</th><th>Coalition</th><th>Labor</th><th>Greens</th>
          <th>Others</th><th>Kept</th><th>Drawn</th><th>Table</th><th>Published</th></tr></thead>
        <tbody>
          {onsWaves.map((w) => (
            <tr key={w.pollster + w.date}>
              <td>{w.pollster}</td><td>{w.date}</td>
              <td>{w.toOn.lnp}</td><td>{w.toOn.alp}</td><td>{w.toOn.grn}</td><td>{w.toOn.oth}</td>
              <td>{w.keptPct}</td><td>{w.drawn.toFixed(1)}</td><td>{w.implied.toFixed(1)}</td><td>{w.onp ?? "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="info-work-note">Coalition to Kept: per cent of each 2025 group now voting One
        Nation (Kept is One Nation’s own 2025 voters). Drawn: the points of the national vote One
        Nation has taken from the other groups, at their 2025 weights (Coalition {ONS.weights.lnp},
        Labor {ONS.weights.alp}, Greens {ONS.weights.grn}, others and independents
        {" "}{(ONS.weights.oth + ONS.weights.ind).toFixed(2)}, One Nation {ONS.weights.onp}). Table:
        drawn plus kept – what the poll’s own table adds up to – beside the One Nation vote it
        published. DemosAU’s voters who can’t recall a 2025 vote are the rest of its gap.</p>
    </div>
  ) : null;
  /* The vote by group: the polls its six-week window holds, newest first. */
  const DEMO = D.demographics;
  const DEMO_SET_NAME = { age: "age", generation: "generation", gender: "gender", education: "education",
    state: "state", location: "location", housing: "housing", language: "language at home", working: "work status",
    income: "income" };
  // "Age, gender, and state": a list in sentence case, with the Oxford comma
  const demoSets = (ids) => {
    const n = ids.map((id) => DEMO_SET_NAME[id] || id);
    const s = n.length < 3 ? n.join(" and ") : n.slice(0, -1).join(", ") + ", and " + n[n.length - 1];
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  /* which pollsters have fed each group, ever (gen-data's demographics.roster,
     derived from the pooled rows): a set's groups share a row where the same
     houses feed them */
  const DEMO_ROSTER_NAME = { "RedBridge/Accent": "RedBridge", "Newspoll (pooled)": "Newspoll", "YouGov (MRP)": "YouGov’s MRP", "DemosAU (MRP)": "DemosAU’s MRP" };
  const demoRoster = DEMO && DEMO.roster && DEMO.roster.length ? (
    <div className="info-work-wrap">
      <table className="info-work info-work-list">
        <thead><tr><th>Groups</th><th>Pollsters</th></tr></thead>
        <tbody>
          {DEMO.roster.flatMap((r) => r.lines.map((l, i) => (
            <tr key={r.id + i}>
              <td>{r.lines.length > 1 ? r.label.replace(/^By /, "").replace(/^./, (c) => c.toUpperCase()) + ": " + l.groups.join(", ") : r.label.replace(/^By /, "").replace(/^./, (c) => c.toUpperCase())}</td>
              <td>{l.houses.map((h) => DEMO_ROSTER_NAME[h] || h).join(", ")}</td>
            </tr>
          )))}
          {/* the income tab's own roster folds in: gen-data carries only the
             house names (label/line shape of the harmonized cuts is per-set) */}
          {D.demoIncome ? (
            <tr key="income">
              <td>Income</td>
              <td>{D.demoIncome.roster.map((h) => DEMO_ROSTER_NAME[h] || h).join(", ")}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
      <p className="info-work-note">Every pollster whose polls have counted for each group this term,
        most polls first.</p>
    </div>
  ) : null;
  const demoWork = DEMO && DEMO.polls && DEMO.polls.length ? (
    <div className="info-work-wrap">
      <table className="info-work info-work-list">
        <thead><tr><th>Poll</th><th>Fieldwork</th><th>Groups</th></tr></thead>
        <tbody>
          {DEMO.polls.map((p) => (
            <tr key={p.pollster + p.dateLabel}>
              <td>{p.pollster}</td><td>{p.dateLabel}</td><td>{demoSets(p.sets)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="info-work-note">The latest who’s-best polls, from the last six weeks, newest
        first; the model reads every poll back to the first.</p>
    </div>
  ) : null;
  /* The issues panel's working: the polls its six-week window holds and
     which answers each offered (the three-party shares drop the rest); the
     gap between the two top-three pollsters on each issue, which moves each
     halfway toward the other; and the largest lean taken off a three-party
     share. */
  const ISS = D.issues;
  const ISS_OPT = { alp: "Labor", lnp: "the Coalition", onp: "One Nation", grn: "the Greens", oth: "someone else",
                    equal: "all about equal", none: "none of these", unsure: "not sure" };
  const issPhrase = (id) => ({ col: "the cost of living", economy: "economic management", climate: "climate change",
                               security: "national security" }[id] || (ISS.labels[id] || id).toLowerCase());
  // each issue's gap turned to RedBridge minus Ipsos (gen-data gives the first house named minus the second)
  const issGaps = ISS && ISS.list ? ISS.list.filter((it) => it.imp && it.imp.gap).map((it) => {
    const [a, b] = it.imp.gap.houses, flip = a !== "RedBridge";
    return { id: it.id, label: it.label, hi: flip ? b : a, lo: flip ? a : b, v: flip ? -it.imp.gap.v : it.imp.gap.v };
  }) : [];
  const gapUp = [...issGaps].sort((a, b) => b.v - a.v)[0], gapDown = [...issGaps].sort((a, b) => a.v - b.v)[0];
  const issWork = ISS && ISS.polls && ISS.polls.length ? (
    <div className="info-work-wrap">
      <table className="info-work info-work-list">
        <thead><tr><th>Poll</th><th>Fieldwork</th><th>Answers offered</th></tr></thead>
        <tbody>
          {ISS.polls.map((p) => (
            <tr key={p.pollster + p.dateLabel}>
              <td>{p.pollster}</td><td>{p.dateLabel}</td>
              <td>{(p.options || []).map((o) => (o === "unsure"
                ? ({ Resolve: "undecided", YouGov: "don’t know", Ipsos: "don’t know", DemosAU: "don’t know" }[p.pollster] || "not sure")
                : ISS_OPT[o] || o)).join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="info-work-note">The polls in the six-week window, newest first. A poll’s weight
        is its sample, halving every 14 days and fading out by day 42; a pollster with several polls
        in the window counts for the square root of their number.
        {ISS.leanMax ? <> The largest lean taken off a three-party share today is {ISS.leanMax.house}’s
          on {ISS_OPT[ISS.leanMax.party]}’s share for {issPhrase(ISS.leanMax.issue)}:
          {" "}{ISS.leanMax.v > 0 ? "+" : "−"}{Math.abs(ISS.leanMax.v).toFixed(1)} points.</> : null}</p>
      {issGaps.length ? <>
        <table className="info-work info-work-list">
          <thead><tr><th>Issue</th><th>RedBridge minus Ipsos, points</th></tr></thead>
          <tbody>
            {issGaps.map((g) => (
              <tr key={g.id}><td>{g.label}</td><td>{g.v > 0 ? "+" : g.v < 0 ? "−" : ""}{Math.abs(g.v).toFixed(1)}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="info-work-note">Each pollster’s lean on the issue today, from the model (RedBridge’s minus Ipsos’s at the line’s level); the line sits midway between the two.</p>
      </> : null}
    </div>
  ) : null;
  const pc = (v) => (v == null ? "–" : (100 * v).toFixed(1));
  const lefWork = lefT.length ? (
    <div className="info-work-wrap">
      <table className="info-work">
        <thead><tr><th>Election</th><th>Greens</th><th>One Nation</th><th>Others</th><th>Miss next time</th></tr></thead>
        <tbody>
          {lefT.map((t, i) => (
            <tr key={t.year}>
              <td>{t.year}</td>
              {t.era
                ? <td colSpan="3">{[["dlp", "DLP"], ["dem", "Democrats"], ["oth", "others"]].filter(([k]) => t[k] != null)
                    .map(([k, nm]) => pc(t[k]) + " " + nm + " (" + (t.assumed === k || (t.year === 1955 && k === "dlp") ? "assumed" : t.fit === k ? "fitted" : "fixed") + ")").join(", ")}</td>
                : t.minor != null
                ? <td colSpan="3">{pc(t.minor)} (all minor parties)</td>
                : <><td>{pc(t.grn)}</td><td>{pc(t.onp)}</td><td>{pc(t.oth)}</td></>}
              <td>{t.bt == null || !lefT[i + 1] ? "–" : (Math.abs(t.bt) < 0.005 ? "" : t.bt > 0 ? "+" : "−") + Math.abs(t.bt).toFixed(2) + " at " + lefT[i + 1].year}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="info-work-note">Per cent of each group’s preferences reaching Labor against the
        Coalition. The miss is the table applied to the next election’s actual primary votes, minus
        that election’s official 2PP, in points for Labor (before 1984, an estimated 2PP). A party a table
        never counted (One Nation in 1996) is read at that table’s “others” flow. In the rows to
        1984, “fitted” is the flow solved to match that election&rsquo;s official result, “fixed” and
        “assumed” are set, not measured.</p>
    </div>
  ) : null;

  /* Which design is showing: a few panels name things differently in each
     (the disagreement verdicts, the change arrows' colours, the split view),
     and an entry has to use the words on the reader's screen. */
  const RD = !!(window.AP && window.AP.rd);
  /* The two-party figure the hero leads with: the rival Labor is doing worse
     against (latest.rivalLead), Labor v One Nation on the first-principles
     flow set, Labor v Coalition on the 2025 table. */
  const headFig = L.rivalLead === "alp_on" && L.onImp
    ? { a: L.onImp.a, b: L.onImp.b, rival: "One Nation" }
    : SL ? { a: SL.alp, b: SL.lnp, rival: "the Coalition" } : null;
  // "Roy Morgan, DemosAU, and Essential": a list with the Oxford comma
  const andList = (a) => (a.length > 2 ? a.slice(0, -1).join(", ") + ", and " + a[a.length - 1] : a.join(" and "));
  const numWord = (n) => ({ 2: "two", 3: "three", 4: "four", 5: "five", 6: "six" }[n] || String(n));
  /* Decidedness: whose undecided, after-preferences and not-firm lines are
     drawn (the panel's own credit lists), and how many waves its by-party
     and by-age figures pool. */
  const UND = {};
  ((D.undecided && D.undecided.series) || []).forEach((s) => { UND[s.id] = s; });
  const undWho = (id) => (UND[id] && UND[id].houses && UND[id].houses.length ? andList(UND[id].houses) : null);
  // the verb for that list: "Roy Morgan and DemosAU set", "Essential leaves"
  const undVerb = (id, one, many) => (UND[id] && UND[id].houses && UND[id].houses.length > 1 ? many : one);
  const firmPool = numWord((D.firmness && D.firmness.pool) || 3);
  const agePool = numWord((D.undecided && D.undecided.softAge && D.undecided.softAge.pool) || 3);
  /* The poll-disagreement verdicts, in the words each design prints. */
  const verdict = RD
    ? { herd: "Tighter than chance", ok: "Within chance", mild: "A little beyond chance", wide: "Well beyond chance" }
    : { herd: "Herded", ok: "Chance-consistent", mild: "Mild divergence", wide: "Real disagreement" };

  /* THE PAGE'S SHAPE (user call 2026-10-04: "maybe one explainer for each
     section of the page"). Four parts, in the order a reader's questions
     arrive:
       1. About - what the site is.
       2. Questions - the half-dozen everyone asks first, answered short,
          each pointing down to the detail.
       3. How the figures are built - the method every section shares,
          written ONCE (the weighting, house effects, the interval, what
          "significant" means), so no section has to repeat it.
       4. Section by section - one explainer per section of the site, in the
          page's own order: the Now page's nine, then Past cycles, then All
          polls. A section's LEAD entry has no run-in name (the section's
          own heading is its name) and carries the id that section's "How
          it's built" link opens, so the pop-over shows the whole method for
          what the reader was just looking at; the section's terms follow.
     A contents list in InfoView names those destinations - the four parts
     plus one entry per explainer, grouped under "The panels" (rail beside
     the text at >=1100px, a pinned "Contents" disclosure under it;
     probe-info-toc pins rail, disclosure and spy agreeing). What shows is
     what a figure means, how it's built,
     how to read it and its limits. Formulas, worked tables, exact
     question wordings,
     pollster-by-pollster lists, data checks and source lists sit in each
     entry's "Show the working" fold. An id merged into another lives on in
     INFO_ALIAS, so no link breaks. */
  const MODEL_HL = !!(L.method && L.method.kind === "model");
  const faqs = [
    { id: "what-am-i-looking-at", q: "What am I looking at?", a: MODEL_HL ? (
      <>In the main chart, each dot is one published poll, placed at the midpoint of its
      fieldwork. The line is the model’s estimate at each month, drawn through every poll with
      each pollster’s {xref("house-effect", "what am i looking at", "lean")} taken out, and its
      {" "}{xref("interval", "what am i looking at", "95% interval")} is shaded around it. Where two
      bands overlap, the polls can’t separate the parties that month. The figure at the top is the
      model’s estimate today (see
      {" "}{xref("two-party-preferred", "what am i looking at", "Two-party preferred")}). Other
      charts follow the same pattern. A dash (—) in a table means the pollster didn’t ask that
      question.</>) : (
      <>In the main chart, each dot is one published poll, placed at the midpoint of its
      fieldwork. The line is a monthly average of the polls, weighted by sample size and adjusted
      for each pollster’s {xref("house-effect", "what am i looking at", "lean")}, with its
      {" "}{xref("interval", "what am i looking at", "95% interval")} shaded around it. Where two
      bands overlap, the polls can’t separate the parties that month. The line’s points sit
      mid-month, so late in a month the newest dots run past its end, though they’re already
      counted in it. The figure at the top comes from the last three weeks of polls (see
      {" "}{xref("weighted-aggregate", "what am i looking at", "Weighted aggregate")}), so it moves
      with every poll. Other charts follow the same pattern. A dash (—) in a table means the
      pollster didn’t ask that question.</>) },
    { id: "where-does-data-come-from", q: "Where do the numbers come from?", a: (
      <>From the pollsters: every national voting-intention poll published since the May 2025
      election, from these {Object.keys(houseCounts).length} houses, most polls first:
      {" "}{sources}. A pollster’s MRP or SMS polls count under its own name. All polls files each
      one with its fieldwork dates, sample size, a link to the release and, where one exists, its
      {" "}{xref("apc-statement", "where does data come from", "APC statement")}. Past cycles holds
      every term back to 1943.</>) },
    { id: "headline-how", q: "How is the headline worked out?", a: MODEL_HL ? (
      <>It is a model’s estimate for today, drawn from every poll since the 2025 election with
      each pollster’s usual lean taken out (see
      {" "}{xref("two-party-preferred", "how is the headline worked out", "Two-party preferred")}).
      Rather than average the pollsters’ own two-party figures, each worked out a different way,
      it reads every poll’s primary votes through one fixed
      {" "}{xref("preference-flows", "how is the headline worked out", "preference table")} (see
      {" "}{xref("implied-2pp", "how is the headline worked out", "Implied 2PP")}). The headline
      follows the rival Labor is doing worse against
      {headFig ? <>: today {headFig.rival}, at {headFig.a.toFixed(1)}–{headFig.b.toFixed(1)}</> : null}.</>) : (
      <>It averages the last three weeks of polls, counting newer and larger polls for more,
      after taking out each pollster’s usual lean (see
      {" "}{xref("weighted-aggregate", "how is the headline worked out", "Weighted aggregate")}).
      Rather than average the pollsters’ own two-party figures, each worked out a different way,
      the two-party figure reads every poll’s primary votes through one fixed
      {" "}{xref("preference-flows", "how is the headline worked out", "preference table")} (see
      {" "}{xref("implied-2pp", "how is the headline worked out", "Implied 2PP")}). The headline
      follows the rival Labor is doing worse against
      {headFig ? <>: today {headFig.rival}, at {headFig.a.toFixed(1)}–{headFig.b.toFixed(1)}</> : null}.</>) },
    { id: "how-wrong-are-the-polls", q: "How accurate are the polls?", a: acc ? (
      <>The {xref("interval", "how accurate are the polls", "95% interval")} says how far chance
      alone could put a figure off: ±{hl.ci.toFixed(1)} points on each party’s share for Labor
      against the Coalition today. Past elections show the rest. The
      {" "}<button type="button" className="hi-term"
        onClick={() => window.AP.gotoFinalPolls && window.AP.gotoFinalPolls()}>How the final polls have done</button>
      {" "}panel in Past cycles scores each pollster’s last two-party figure in the
      {" "}{acc.windowDays} days before polling day against the result. Across {accSpan}, the
      final polls missed by {acc.meanAbs} points on average, and by
      {" "}{Math.abs(acc.worstCycle.err)} at worst, in {acc.worstCycle.year}.
      {accShared ? <> In {accShared.year} all {accShared.n} houses missed on the same side, by
      {" "}{accShared.absErr}.</> : null} Unfortunately, no aggregate can see an error every
      pollster shares, which is why the interval never claims to cover it.</>) : (
      <>The {xref("interval", "how accurate are the polls", "95% interval")} says how far chance
      alone could put a figure off. The
      {" "}<button type="button" className="hi-term"
        onClick={() => window.AP.gotoFinalPolls && window.AP.gotoFinalPolls()}>How the final polls have done</button>
      {" "}panel in Past cycles scores each pollster’s last two-party figure of the campaign
      against the result, election by election, house by house.</>) },
    { id: "is-this-a-forecast", q: "Is it a forecast? What would it mean in seats?", a: (
      <>No to both. Everything here describes where opinion stands now, from polls already
      published, and final polls have missed past results{acc ? <> by {acc.meanAbs} points on
      average</> : null}. Turning a national figure into seats would assume the swing is the same
      everywhere. With One Nation near {onp}% of the primary vote, that fails in exactly the seats
      that would decide the election: a large minor party wins where its vote is concentrated, and
      a national figure can’t see where that is. Where a pollster modelled seats one by one, its
      poll carries the {xref("mrp", "is it a forecast", "MRP")} tag in All polls.</>) },
    { id: "why-2pp-headline", q: "Why lead with two-party preferred?", a: (
      <>Because seats are decided between the final two candidates. Preferences are distributed
      until one candidate has a majority, so “who’s ahead” is a
      {" "}{xref("two-party-preferred", "why lead with two-party preferred", "two-party")} question
      that first preferences alone can’t answer. With One Nation near {onp}% of the primary vote,
      the two views of the race are far apart, so the
      {" "}{xref("primary-vote", "why lead with two-party preferred", "primary vote")} has its own
      section.</>) },
    { id: "newest-poll-not-headline", q: "Why doesn’t the newest poll match the headline?", a: (
      <>Usually neither is wrong. A poll is one pollster’s reading of one week, and chance alone
      can put it off by its {xref("margin-of-error", "newest poll", "margin of error")}, so two
      honest polls of an unchanged electorate will differ too. The headline pools every
      {MODEL_HL ? "" : "recent "}poll after removing each pollster’s
      {" "}{xref("house-effect", "newest poll", "house effect")}, its habit of leaning one way. One
      poll moves it by its weight, not its news value{MODEL_HL ? "." : <>: its
      {" "}{xref("aggregate-effect", "newest poll", "aggregate effect")} shows how much.</>}
      {" "}{xref("poll-disagreement", "newest poll", "Poll disagreement")} tests whether the polls
      differ by more than chance allows.</>) },
    /* the More menu's figure column (2026-10-18): its rules, in words -
       menu-lines.js writes them out in full */
    { id: "more-menu-figures", q: "What are the figures in the More menu?", a: (
      <>Each page there is listed under the headline it opens with, and beside it the number that
      headline rests on, as the page prints it. For
      {" "}{xref("poll-disagreement", "more menu", "Poll disagreement")}, how widely the polls
      of the party they disagree on most are spread, as a multiple of what chance alone would
      produce. For Pollster leans, the {xref("house-lean", "more menu", "lean")} the headline
      names, in points, with + towards Labor. For Respondent-allocated preference flows, the move the headline
      reports. A headline that reports no single number has none beside it.</>) },
  ];

  /* The method every section shares, written once. */
  const method = [
    { id: "weighted-aggregate", term: "Weighted aggregate", body: (
      <>{L.method && L.method.kind === "model"
        ? <>How the other current figures are built: leader ratings, preferred prime minister, the
        direction of the country, the issues and the rest. The two-party figures, the primary vote
        and the vote by group come from a model instead (see
        {" "}{xref("primary-vote", "weighted aggregate", "Primary vote")} and
        {" "}{xref("two-party-preferred", "weighted aggregate", "Two-party preferred")})</>
        : <>How the headline and every other current figure are built{D.latest && D.latest.primaryModel
        ? <> – except the primary vote and the vote by group, which a model estimates (see
        {" "}{xref("primary-vote", "weighted aggregate", "Primary vote")})</> : null}</>}. It averages the recent polls,
      giving more weight to newer and larger ones, after removing each pollster’s
      {" "}{xref("house-effect", "weighted aggregate", "house effect")}.
      <span className="info-p"><b>Recency.</b> A poll’s weight halves every seven days, and it
      fades out over its third week, leaving the window on day 21. So the figure can move on a day
      with no new poll, as newer polls take over from older ones.</span>
      <span className="info-p"><b>Size.</b> Larger samples count for more. Where a pollster
      publishes an {xref("effective-sample", "weighted aggregate", "effective sample")}, that figure
      is used. Otherwise the raw sample is discounted by 1.6, roughly what weighting costs the
      pollsters that do publish, and capped at 3,000.</span>
      <span className="info-p"><b>Repeat polls.</b> A pollster with several polls in the window
      counts for the square root of their number, so three weekly Roy Morgan polls count as 1.7,
      not 3.</span>
      <span className="info-p"><b>Exclusions.</b> These stay in the archive but count towards no
      aggregate. Roy Morgan’s SMS polls have a strong selection bias. Releases that combine a
      pollster’s polls which already count would count those voters twice: Newspoll’s quarterly
      tables, Roy Morgan’s seven-month release, and DemosAU’s 2026 models (MRP), whose fieldwork
      contains DemosAU’s own regular polls and which are taken to reuse their respondents.
      EMRS’s polls are of Tasmania only, and RedBridge’s March 2026 super-poll published
      breakdowns but no national figures.</span>
      <span className="info-p"><b>Sparse measures.</b> Measures polled about once a week or less
      use a six-week window: favourability, Hanson’s approval, preferred prime minister, the One
      Nation split, the vote by group, the issues, and decidedness. There a poll’s weight halves
      every 14 days.</span>
      <span className="info-p"><b>Monthly lines.</b> Each chart’s line uses the same method
      without the recency weighting: one point per calendar month, from that month’s polls. Past
      cycles draws every earlier term the same way. A few measures depart from all this, and their
      sections say how.</span>
      {working(<>
        <span className="info-p">{L.method && L.method.kind === "model" ? "A figure" : "The headline"} is Σwᵢxᵢ ÷ Σwᵢ over the polls in the 21-day window,
        where xᵢ is a poll’s figure minus its house effect and wᵢ = nᵢ × 2^(−d/7) × t(d) ÷ √m.</span>
        <span className="info-p"><b>nᵢ</b> is the poll’s sample: its published effective sample
        × 1.6 (the design factor) where the pollster publishes one – Newspoll, YouGov, Essential,
        DemosAU, RedBridge/Accent, and Fox & Hedgehog do – otherwise its raw sample capped at
        3,000, or 1,200 if no sample is given. <b>d</b> is the poll’s age in days, counted from
        its fieldwork midpoint. <b>t(d)</b> is 1 up to day 14, then a half-cosine taper to 0 at
        day 21. <b>m</b> is the number of polls that pollster has in the window. The window’s
        effective sample is (Σwᵢ)² ÷ Σwᵢ². If the window is empty, the last monthly point
        stands in. The six-week window doubles every timescale: half-life 14 days, taper from
        day 28 to day 42.</span>
        {D.latest && D.latest.primaryModel ? null : (<>
        <span className="info-p"><b>Worked example: the Labor primary.</b> Each party’s primary
        is estimated the same way. The five are rescaled only if their total sits more than half
        a point from the plain-average total, so a real shortfall from undecided voters is
        kept.</span>
        {primWork}</>)}
        {L.method && L.method.kind === "model" ? null : (<>
        <span className="info-p"><b>Worked example: the published 2PP.</b> A pair published
        with undecided voters still inside it is rebased to 100 first. A pollster that
        publishes no pair adds no row.</span>
        {tppWork}</>)}
      </>)}</>) },
    { id: "house-effect", term: "House effect", body: L.method && L.method.kind === "model" ? (
      <>A pollster’s consistent lean relative to the others. The model estimates it together with
      the vote: each poll reads the vote on its fieldwork days, plus its pollster’s lean, plus the
      luck of its sample. The regular pollsters’ leans average zero, so a lean says how far a
      pollster sits from the rest. A lean may drift slowly, so it follows the pollster’s current
      methods, and one measured from few polls stays close to zero. Each figure gets its own lean,
      since a pollster that leans to Labor on the two-party figure need not on a primary vote. The
      headline is the line with every lean taken out. Because each lean is measured against the
      other pollsters, it can’t show a miss they all share, as at the 2019 election: if every
      pollster is out by the same amount, every lean still reads zero.
      {" "}The Pollster leans page, in the More menu, shows each pollster’s {xref("house-lean", "house effect", "house lean")}.
      {working(<span className="info-p">Poll j by pollster h reads the vote on its fieldwork days plus
        h’s lean plus noise, on the log-ratio scale for the primaries. The regular pollsters’ leans
        sum to zero, and each lean takes a small random step from one day to the next.</span>)}</>) : (
      <>A pollster’s consistent lean relative to the others. Each of its polls is compared with
      other pollsters’ polls taken around the same time, and the gaps are pooled with a 90-day
      half-life, so the lean tracks the pollster’s current methods. A lean measured from few polls
      is shrunk toward zero, as if joined by {shrinkWord} more polls sitting exactly on the
      others: a pollster with one recent poll keeps {shrinkKeep(1)}% of its measured lean, one with
      four keeps {shrinkKeep(4)}%, and one with ten keeps {shrinkKeep(10)}%. That setting best
      predicts each new poll from the polls before it. Each figure gets its own lean, since a
      pollster that leans to Labor on the two-party figure need not on a primary vote. The
      aggregate subtracts the lean as it stood at the time of each figure. Because each lean is
      measured against the other pollsters, it can’t show a miss they all share, as at the 2019
      election: if every pollster is out by the same amount, every lean still reads zero.
      {" "}The Pollster leans page, in the More menu, shows each pollster’s {xref("house-lean", "house effect", "house lean")}.
      {working(<span className="info-p">A pollster’s lean is Σvⱼgⱼ ÷ (Σvⱼ + {shrinkK}) over its
        polls, where gⱼ is a poll’s gap to the sample-weighted average of other pollsters’ polls
        within 28 days of it (at least three of them), and vⱼ = 2^(−a/90), with a the poll’s age
        in days when the lean is read.</span>)}</>) },
    { id: "monthly-average", term: "Monthly average", body: (
      <>What a contest gets when too few pollsters ask it to measure their
      {" "}{xref("house-effect", "monthly average", "house effects")}: a plain average of each
      month’s polls, with no adjustments. The two-party section says which kind it is showing.</>) },
    { id: "interval", term: "95% interval", body: (
      <>How far a figure could plausibly be off by chance. For the two-party figure against the
      Coalition today, that’s ±{hl.ci.toFixed(1)} points on each party’s share, and
      ±{(2 * hl.ci).toFixed(1)} on the lead: anything that moves one share moves the gap between
      them twice as far. {L.method && L.method.kind === "model"
        ? <>The model’s interval is the middle 95% of its simulations. It counts each poll’s sample,
        how much each pollster’s polls scatter beyond their samples, how far opinion can have moved
        since the last polls, and the doubt about each pollster’s lean. So it widens when the
        pollsters split or go quiet, and narrows as polls agree.</>
        : <>The interval takes the larger of two measures: how much the polls in the
      window disagree, and how much chance alone would scatter them if they all agreed. So it
      widens when the pollsters split, and never claims more precision than their samples allow.</>}
      <span className="info-p">Unfortunately, it can’t see an error every poll shares. When the
      whole industry leans one way{accShared ? <>, as all {accShared.n} houses did
      in {accShared.year}</> : null}, the interval has no way to know.</span>
      {L.method && L.method.kind === "model" ? working(<span className="info-p">The implied figure’s 95% interval is
        ±1.96 × √(fᵀΣf) × 100, where Σ is the covariance of the primary model’s simulated shares on
        the day and f each party’s share reaching Labor under the flow table; the published
        figure’s is the 2.5th to 97.5th percentile of its own model’s simulations.</span>) : working(<>
        <span className="info-p">1.96 × the larger of two standard errors, both taken on the
        weights wᵢ of the {xref("weighted-aggregate", "95% interval", "weighted aggregate")}.</span>
        <span className="info-p"><b>Spread:</b> √(Σwᵢ(xᵢ − x̄)² ÷ Σwᵢ ÷ (nEff − 1)). This is the
        polls’ scatter around their weighted mean x̄, where nEff is the
        {" "}{xref("effective-sample", "95% interval", "effective sample")}.</span>
        <span className="info-p"><b>Sampling floor:</b> √(Σwᵢ² × 1.6 × p̂(1−p̂) ÷ nᵢ) ÷ Σwᵢ. Here
        p̂ is the aggregate’s own share, and 1.6 is the design effect of a weighted panel.</span>
      </>)}</>) },
    { id: "margin-of-error", term: "Margin of error", body: (
      <>How far a single poll can miss purely because it surveyed a sample rather than everyone.
      A thousand respondents carry about ±3 points at 95% confidence, and it takes four times the
      interviews to halve that. It covers chance and nothing else: skewed samples, turnout
      assumptions and a pollster’s methods sit outside it. Pooling polls narrows the chance part,
      which is why the two-party {xref("interval", "margin of error", "95% interval")}
      {" "}(±{hl.ci.toFixed(1)} today) is tighter than one poll’s ±3. The part every pollster shares
      doesn’t shrink at all.
      {L.onImp ? <> The implied Labor v One Nation figure’s margin adds one more doubt, about
      {" "}its {xref("fp-flows", "margin of error", "flow table")}, so it is wider than the polls’
      {" "}alone.</> : null}</>) },
    { id: "effective-sample", term: "Effective sample", body: (
      <>What a sample is worth once weighting is counted. A pollster’s
      {" "}{xref("apc-statement", "effective sample", "APC statement")} gives one for each poll,
      shown as {eff} beside its sample.{L.method && L.method.kind === "model"
        ? <> The models weigh each poll by it, after discounting it for how much that pollster’s
        polls scatter beyond their samples.</>
        : <> The window has one too: today the two-party window’s
      {" "}{hl.n} polls are worth {hl.nEff}, since older polls, smaller samples and repeat polls
      from one pollster count for less. The
      {" "}{xref("interval", "effective sample", "95% interval")} is computed from it.</>}</>) },
    { id: "significance", term: "Significant", body: (
      <>A difference or change that chance is an unlikely explanation for: if nothing had really
      differed or moved, a gap as large would turn up less than one time in twenty. Two figures
      differ significantly when the gap between them is larger than their margins combined.
      Figures from different people have errors that partly offset, so margins of 1.3 and 1.2
      points combine to 1.8, not 2.5.
      <span className="info-p"><b>Several at once.</b> Test enough gaps at one in twenty and one
      will pass by chance, so the bar rises with the number tested. With six gaps, the clearest
      must pass at one in 120, the next at one in 100, then 80, and so on, stopping at the first
      that falls short.</span>
      <span className="info-p"><b>Over time.</b> A change is a straight line through the readings,
      tested against how far they scatter around it. Each section says which readings it
      fits.</span>
      <span className="info-p"><b>Limits.</b> One in twenty is a convention, and a result near the
      line can flip with one new poll. Across every tab, party and period, about one sentence in
      twenty could report a difference or change that isn’t there.</span>
      {working(<>
        <span className="info-p"><b>Gap between two figures:</b> z = 1.96 × (a − b) ÷ √(±a² + ±b²),
        where a and b are the figures and ±a and ±b their 95% margins. p is the chance of a z at
        least that far from zero under the normal curve. p &lt; 0.05 is the same as the gap
        exceeding √(±a² + ±b²).</span>
        <span className="info-p"><b>Several gaps:</b> Holm’s method. With m gaps, sort their p
        from smallest. The kth smallest passes if p &lt; 0.05 ÷ (m − k + 1) and every smaller one
        passed.</span>
      </>)}</>) },
    /* The ▲ ▼ figures measure against different things depending on where
       they sit, and most panels say which only in words beside them. */
    { id: "changes", q: "What are the ▲ and ▼ figures measured against?", a: (
      <>It depends on where they sit.
      <ul className="info-list">
        <li><strong>Beside a current figure:</strong> the change on a month ago, from the same
        estimate built from the polls of 30 days earlier. It counts as a change only when it is
        larger than its own margin, which combines both readings’ intervals; otherwise the figure
        says “within the margin”.</li>
        <li><strong>On the primary-vote figures:</strong> the change since the 2025 election,
        where every line on that chart begins.</li>
        <li><strong>In a poll’s breakdown and the poll tables:</strong> the change on that
        pollster’s own previous poll.</li>
      </ul>
      Most say what they are measured against beside them, or when you point at them.
      {!RD ? <> A green ▲ is a rise and a red ▼ a fall: a direction, not a verdict on anyone. The
      undecided share reverses the colours, since more undecided voters is the less settled
      reading, and where One Nation’s voters came from stays grey either way.</> : null}</>) },
  ];

  /* One explainer per section of the site, in the page's order. `lead` is
     the entry the section's own "How it's built" link opens. */
  const sections = [
    { id: "s-2pp", title: "Two-party preferred", nav: "Two-party",
      lead: { id: "two-party-preferred", body: (
        <>Each party’s share after every other candidate’s preferences have been distributed
        between the final two. It’s the figure that decides seats. The section shows Labor against
        the Coalition and against One Nation, and leads with the one Labor is doing worse
        against{onSince ? <>: the Coalition until {onSince}, One Nation since</> : null}. Both are
        {" "}{xref("implied-2pp", "two-party preferred", "implied")} from each poll’s primary votes,
        with the pollsters’ own published figures a switch away. A contest no fixed table covers,
        such as the Coalition against One Nation, is shown as published.
        {L.method && L.method.kind === "model" ? (
        <span className="info-p"><b>How they are estimated.</b> The implied figures are the
        {" "}{xref("primary-vote", "two-party preferred", "primary vote model")}’s estimates read
        through the flow table. Labor’s share after preferences is a straight sum of the primary
        shares, so every simulation of the primary vote gives one two-party figure, and the
        interval, the change on a month ago and each pollster’s lean come from those. The
        pollsters’ published figures get a model of their own, built the same way: each
        pollster’s lean on its own figure taken out, the regular pollsters averaging zero, the
        term opening on the counted 2PP. The figures can step at a change of leader. A change on a
        month ago is called significant when its 95% interval leaves out zero.</span>) : null}
        {L.method && L.method.kind === "model" && tppWorkModel ? working(tppWorkModel) : null}
        <span className="info-p"><b>Published figures</b> are {L.method && L.method.kind === "model" ? "modelled" : "averaged"} as Labor’s share of the
        two. Essential leaves {xref("decidedness", "two-party preferred", "undecided")} voters
        inside its pair, which falls short of 100 by that share; averaged as published, it would mix
        a share of everyone with a share of the decided and give Essential a false lean. Rescaling
        splits the undecided in proportion, only because a pair on its own gives no basis for
        splitting them any other way. The shortfall is kept as Essential’s own line in Decidedness.
        The primaries keep their shortfall instead: a primary share can be read on its own, but a
        two-party pair is pooled across pollsters, so it has to be comparable.</span>
        <span className="info-p"><b>Past terms.</b> The arrows over the chart, and its 10 yrs and
        All views, run Labor against the Coalition back to 1943. Before this term each poll’s
        primary votes are run through the previous election’s preference flows, and every past
        term is drawn through the election results at both ends, as the primary vote is (see
        {" "}{xref("primary-vote", "two-party preferred", "Primary vote")}). One Nation’s contest
        was first asked in this term.</span></>) },
      entries: [
        { id: "implied-2pp", term: "Implied 2PP", body: (
          <>The site’s main two-party figure, on the hero, the share card and the summary. It takes
          {L.method && L.method.kind === "model" ? " the primary vote model’s estimates" : " each poll’s primary votes"} and distributes the minor parties’ shares using one fixed
          {" "}{xref("preference-flows", "implied 2PP", "preference table")}: against the Coalition,
          the flows counted at the 2025 election. Every pollster allocates preferences its own way,
          so one table for all of them means the figure moves when voters do, not when the mix of
          pollsters changes. It also counts every poll that publishes primaries, including those
          with no two-party figure of their own.
          <span className="info-p">Neither it nor the published figure is the true 2PP.
          {D.synthLatest && D.synth2pp && D.synth2pp.length > 1 ? (
            <> Against the Coalition today, the implied figure reads {D.synthLatest.alp.toFixed(1)}
            {" "}and the published {L.alp2pp.toFixed(1)}. With One Nation on {onp}% of the primary
            vote, five points of doubt about where its preferences go moves the two-party figure
            {" "}{(prim.onp * 0.05).toFixed(1)} points either way.</>
          ) : null}</span>
          {L.onImp ? (
            <span className="info-p">Labor v One Nation uses a different table, the
            {" "}{xref("fp-flows", "implied 2PP", "Labor v One Nation flows")}, because no election
            has ever counted that pairing: {L.onImp.a.toFixed(1)} to Labor,
            {" "}{L.onImp.b.toFixed(1)} to One Nation, ±{onM.toFixed(1)} once doubt about that table
            {" "}is added to the polls’ own margin.</span>
          ) : null}
          <span className="info-p">Past cycles reads each earlier term through the flows of the
          election that opened it (see
          {" "}{xref("last-election-flows", "implied 2PP", "Last-election flows")}). Both tables, and
          the case for reading every poll through a fixed table, are set out in the
          {" "}<a href="/old/flows-explained/">preference flows explainer</a>.</span></>) },
        { id: "preference-flows", term: "Preference flows", body: (
          <>How minor-party votes split between the final two candidates once preferences are
          distributed. The {xref("implied-2pp", "preference flows", "implied 2PP")} against the
          Coalition uses the flows counted at the 2025 election
          {" "}(<a href="https://results.aec.gov.au/31496/Website/HouseStateTppFlow-31496-NAT.htm"
          target="_blank" rel="noopener noreferrer">Greens 88.2%, One Nation 25.5% and all others
          54.5% to Labor</a>). The party-by-party history is charted in the
          {" "}<a href="/old/flows-explained/">preference flows explainer</a> — flows exist only from
          1996, when full preference data was first published, and One Nation’s line breaks where
          it barely stood candidates. Labor v One Nation
          uses its own {xref("fp-flows", "preference flows", "Labor v One Nation flows")}, estimated
          because no election has counted that pairing.
          <span className="info-p"><b>Are they still flowing that way?</b> The Respondent-allocated
          preference flows page, in the More menu, checks two ways, one contest at a time. It sets what each party’s voters
          tell pollsters, when asked to choose between the final two, beside the flows the site
          assumes. And it watches the pollsters’ own two-party figures, which come largely from where
          their respondents say their preferences would go: if those drift from where the pollster’s
          primary votes and the 2025 flows put them, voters may be sending preferences differently.
          Each pollster is measured against its own habits: its polls in the six months after the
          election, or its first polls if it started later. With no counted Labor v One Nation
          flows, that chart shows drift since each pollster’s first head-to-heads. The check
          corrects no other figure.</span></>) },
        { id: "flow-history", term: "Counted and estimated flows", body: (
          <>The chart in the <a href="/old/flows-explained/">preference flows explainer</a> tracks the
          share of each group’s ballots that ended with Labor rather than the Coalition, election by
          election.
          <span className="info-p"><b>Federal: counted.</b> The Australian Electoral Commission
          follows every ballot to the final two and publishes where each party’s voters ended up.
          From 1996 to 2001 that count covers the seats where Labor and the Coalition were the final
          two, 142 to 145 of the 148 to 150. Since 2004 it covers every seat, nationally and by state:
          the Commission sorts every ballot between Labor and the Coalition, even where someone else
          made the final two. The seat-type and socio-economic views below take one estimated step.</span>
          <span className="info-p"><b>Seat types and socio-economic fifths.</b> The seat-type views
          group each seat by the Commission’s own classification at that election (inner metro, outer
          metro, provincial or rural), so a seat that was reclassified moves with it. The 1996 and 1998
          ratings come from the Commission’s whole-chamber tables of those years, 2001’s from its
          division profiles (three unrated seats from its research report) and 2004’s from its
          profile pages. The fifths rank every seat on one of three ABS indexes: IRSAD (advantage and
          disadvantage), IEO (education and occupation) or IER (economic resources). The most-advantaged
          30 seats form the top fifth, and so on down; in the 151-seat chambers of 2019 and 2022 the
          spare seat goes to the bottom fifth, and in 1998’s 148-seat chamber the bottom fifth holds 28.
          IEO and IER start in 1998, from the Parliamentary Library’s 1996-census figures for that
          election’s seats; IRSAD starts in 2001. From 2004 to 2019 each seat’s percentile is
          interpolated between the censuses either side of election day; other years use the census
          ranking published for that election’s boundaries. Each election is ranked afresh, so a seat
          whose standing changed can change fifths. A whole seat sits in one fifth by its average, so a
          seat that mixes rich and poor suburbs counts entirely in one.</span>
          <span className="info-p"><b>Seats where a crossbencher made the final two.</b> Before 2004
          these seats are left out, and the points are drawn as hollow rings. From 2004 the
          Commission’s state table of flows by party, less the seats where Labor and the Coalition
          were the final two, gives each party’s flow across a state’s crossbench seats. Where those
          seats all sit in one seat type or fifth, that is a count. Where they are spread across
          several, the split between groups is fitted to three counts: each seat’s first preferences by
          party, each seat’s minor-party ballots that ended with Labor (its two-party Labor total less
          Labor’s own first preferences), and each party’s state total. The split between Greens, One
          Nation and Others inside those seats is still an estimate, drawn as a hollow diamond, but the
          all-minor-parties line stays a count. The one exception is a state where Liberal and National
          candidates both stood in more than one such seat: the ballots of the beaten Coalition
          candidate that ended with Labor are known only for the state, so they are shared between those
          seats, and a diamond marks the all-minor-parties point too.</span>
          <span className="info-p"><b>First preferences, two-party and informal views.</b> All three
          are the Commission’s per-seat counts summed over each group. The first-preference view folds
          small parties into Others. The two-party view sums the Commission’s
          Labor-v-Coalition count in every seat; 1998’s Newcastle is missing from it, because its poll
          was deferred to a supplementary election the Liberals didn’t contest. Its informal count
          comes from that supplementary election’s published result. The Senate’s informal series stops
          at 2022, because the Commission hasn’t yet published its 2025 Senate informality summary.</span>
          {FHB && FHB.fedEst ? (
            <span className="info-p"><b>Federal before 1996: estimated.</b> The Commission published no
            flows by party before 1996, but it has distributed every seat&rsquo;s preferences in full
            since 1984. The chart estimates {FHB.fedEst[0]}–{FHB.fedEst[FHB.fedEst.length - 1]} from those
            distributions with the method behind the state lines, set out below: from Adam Carr&rsquo;s
            transcriptions of the printed results to 1990 and the Commission&rsquo;s statistics tables
            for 1993, in the seats where Labor and the Coalition finished first and second. A few seats
            whose transcribed counts don&rsquo;t add up are left out. The 1983 count stopped once a
            candidate passed half the vote, so it can&rsquo;t be estimated this way.</span>
          ) : null}
          {FHB ? (<>
            <span className="info-p"><b>States: estimated.</b> No state commission publishes that
            count. Each publishes its distributions of preferences, which show where an excluded
            candidate’s whole pile went, including ballots it had inherited from candidates excluded
            earlier. So each pile holds two groups of known size: the candidate’s own voters and
            the ballots it inherited. The estimate works out how each group split from the way the
            piles split across every seat, then follows both to the final two. It covers only the
            seats where Labor and the Coalition were the final two.</span>
            <span className="info-p"><b>Queensland to 2015: optional numbering.</b> From 1992 to
            2015 Queensland voters could stop numbering, as New South Wales voters still can. Its
            distributions record the ballots that ran out at each exclusion, so the estimates for
            2004 to 2015 follow those too: each share is of the ballots that reached Labor or the
            Coalition, and the tooltip gives the estimated share that reached neither.
            {FHB.nsw && FHB.nsw.exh != null ? <> Run on New South Wales&rsquo;s distributions, where
            the count is known, those exhausted shares came within {FHB.nsw.exh.toFixed(1)} points, so
            read them as approximate.</> : null}</span>
            <span className="info-p"><b>New South Wales: counted.</b> Its electoral commission
            publishes every ballot&rsquo;s preferences, so its lines are counts, like the federal ones.
            NSW voters may stop numbering before they reach Labor or the Coalition, so each share is
            of the ballots that reached one of them, and the tooltip gives how many reached
            neither.</span>
            <span className="info-p"><b>How close it gets.</b> Tried on the last {fhWord(FHB.elections)} federal
            elections, where the counted answer is known, it came within {FHB.grn.model.toFixed(1)} points
            of the Greens’ counted flow on average, and within {FHB.oth.model.toFixed(1)} for everyone
            else. Reading each pile as one block misses by {FHB.grn.replay.toFixed(1)} and
            {" "}{FHB.oth.replay.toFixed(1)}. At a state’s size it missed by no more than
            {" "}{fhRange(FHB.err90.grn)} points for the Greens nine times in ten, and
            {" "}{fhRange(FHB.err90.oth)} for everyone else, and {fhRange(FHB.err90.onp)} for One Nation;
            {" "}the bars on the chart show that range.
            {FHB.qld != null ? <> In Queensland, where <a href={FHB.qldSource} target="_blank"
            rel="noopener noreferrer">Antony Green tabulated</a> the electoral commission’s own counts
            in 2020 and 2024, the estimates came within {FHB.qld.toFixed(1)} points.</> : null}
            {FHB.nsw && FHB.nsw.grn != null ? <> Run on New South Wales&rsquo;s distributions and
            checked against its counts, they came within {FHB.nsw.grn.toFixed(1)} points for the Greens
            and {FHB.nsw.oth.toFixed(1)} for everyone else.</> : null}
            {FHB.othLean && FHB.othLean.cal && FHB.othLean.cal[1] < 0 ? <> The estimates for everyone
            else lean low: by {fhRange(FHB.othLean.cal.map((x) => -x).reverse())} points on average in
            the federal trials at a state&rsquo;s size{FHB.othLean.nsw && FHB.othLean.nsw[1] < 0 ? <>, and
            by {fhRange(FHB.othLean.nsw.map((x) => -x).reverse())} in every New South Wales election</> : null}.
            The bars are drawn either side of the estimate, so the true flow more likely sits in their
            upper half.</> : null}
            {FHB.grnLean && FHB.grnLean.cal && FHB.grnLean.cal[0] > 0 ? <> The Greens estimates lean
            the other way, high, by {fhRange(FHB.grnLean.cal)} points on average
            {FHB.grnLean.worst && FHB.grnLean.worst.length ? <>, most in the older elections
            ({FHB.grnLean.worst.map((w) => w.year + ", " + w.miss.toFixed(1)).join("; ")})</> : null}, so
            their true flow more likely sits in a bar&rsquo;s lower half.</> : null}</span>
            {FHB.contest ? <span className="info-p"><b>Labor v One Nation contests.</b> The
            explainer&rsquo;s Labor v One Nation view plots one cross per voter group per contest, and
            draws no line between contests, because the groups differ: Hunter&rsquo;s Coalition voters
            were Nationals, the others&rsquo; Liberals. Hunter 2025 is the electoral commission&rsquo;s
            count. South Australia 2026 is this site&rsquo;s estimate over the {FHB.contest.seats} seats
            where One Nation faced Labor. Its bars are the misses at that size: for the Greens
            (±{FHB.contest.err.grn.toFixed(1)}) and everyone else (±{FHB.contest.err.oth.toFixed(1)}), the
            federal trials cut to {FHB.contest.seats} seats; for Liberal voters
            (±{FHB.contest.err.lib.toFixed(1)}), the federal seats where Labor faced someone other than
            the Coalition, where the commission counts where Coalition voters went: the largest miss of
            the last {fhWord(FHB.contest.elections)} elections. Secret Harbour 2026 is this site&rsquo;s
            estimate for the whole seat: the electoral commission&rsquo;s count sheets for the early voting
            centre (47% of the votes) give each party&rsquo;s voters there, and its results give the rest
            of the seat&rsquo;s first preferences and final count, so how the rest&rsquo;s minor-party ballots
            split in total is known. Dividing that between the parties is the one choice; the bars show
            how far the estimate moves across four ways of doing it. The site&rsquo;s pile model, run on the
            seat&rsquo;s full distribution without the counts, puts Liberal voters 2.7 points more
            Labor&rsquo;s way and Greens voters 6.7 points less: both beyond its tested error for a single
            seat where Labor faced someone other than the Coalition (2.4 and 5.0 points, nine times in
            ten), which is why the counts lead here.</span> : null}
            <span className="info-p"><b>What’s left out.</b> One Nation’s estimates miss by more
            ({FHB.onp.model.toFixed(1)} points on average federally since 2016), so its bars run
            wider. An estimate also needs enough One Nation ballots behind it: at least
            {" "}{FHB.onpMinBallots ? (Math.round(FHB.onpMinBallots / 1000) * 1000).toLocaleString("en-AU") : "39,000"},
            {" "}the smallest base the method was tested on, because on about 20,000 it missed federal
            counts by 4&ndash;5 points. New South Wales&rsquo;s One Nation lines are counts, so they
            need no such floor.
            {FHB.vicstop ? <> Victoria’s 2006&ndash;2018 counts stopped once a candidate passed half the
            vote, landing them below the {FHB.minClassic}-seat line; the estimator was then tried under
            that same stopping rule, missing by {FHB.vicstop.grn.toFixed(1)} points on Greens
            and {FHB.vicstop.oth.toFixed(1)} on others nine times in ten, so those years show with their
            own bars.</> : null}
            The chart also leaves out counts that reached a Labor v Coalition final in fewer
            than {FHB.minClassic} seats: the Northern Territory’s; and South Australia’s in 2026, when One
            Nation, not the Liberals, faced Labor in most seats. Those 2026 contests appear in the
            explainer’s Labor v One Nation section instead.</span>
            <span className="info-p"><b>Upper houses: New South Wales alone.</b> The explainer’s
            Upper view counts above-the-line Senate ballots federally — the four elections since group
            voting tickets went — and one state chamber: New South Wales’s Legislative Council, from
            the ballot-level files its commission publishes. Every other state upper house voted on
            group voting tickets for most of its history, and an above-the-line vote under a ticket
            just ran the party’s lodged ordering, so the count keeps none of the voters’ own
            preferences to tally. Victoria’s Council last did so in 2022 (its tickets were abolished
            in 2026), Western Australia’s in 2021; the ticket-free counts since — South Australia’s
            2022 election, Western Australia’s one statewide count in 2025 — publish count sheets
            only, no ballot-level record, and Tasmania’s single-member chamber publishes none either.
            The view’s other state picks are cuts of the federal Senate count, not state-chamber
            series.</span>
          </>) : null}</>) },
        { id: "fp-flows", term: "Labor v One Nation flows", body: (
          <>The preference table behind the Labor v One Nation figure. No election has ever counted
          that contest, so the site estimates the table from the ballots that do exist. Three
          settings do all the work: Coalition
          voters give {fpc(FT.lnp)} to Labor (±{fpt(FB.lnp)}), Greens {fpc(FT.grn)} (±{fpt(FB.grn)})
          {" "}and everyone else {fpc(FT.oth)} (±{fpt(FB.oth)}). The rest go to One Nation.
          {L.onImp && prim ? (
            <span className="info-p">On today’s primaries: Labor’s {prim.alp.toFixed(1)}, plus
            {" "}{fpc(FT.lnp)} of the Coalition’s {prim.lnp.toFixed(1)}, {fpc(FT.grn)} of the Greens’
            {" "}{prim.grn.toFixed(1)} and {fpc(FT.oth)} of the others’ {prim.oth.toFixed(1)}, gives
            {" "}{L.onImp.a.toFixed(1)} to Labor and {L.onImp.b.toFixed(1)} to One Nation. The
            table’s own range, ±{L.onImp.band.toFixed(1)}, adds up the three settings’ ranges. It
            measures doubt about the table, not sampling chance, so the hero adds it to the polls’
            {" "}own margin{L.onImp.cs != null ? <> (±{L.onImp.cs.toFixed(1)})</> : null} as a separate
            {" "}error: ±{onM.toFixed(1)} in all, ±{(2 * onM).toFixed(1)} on the lead.</span>
          ) : null}
          <span className="info-p"><b>Where the numbers come from.</b> The ballots that do exist.
          The AEC’s 2025 Senate ballot data records how every Coalition, Greens and other voter
          ranked Labor against One Nation. The 2026 lower-house contests where One Nation made the
          final two, the SA state election and the Secret Harbour by-election, show how that
          ranking carries into a House count, though both are estimates from partial data. The
          settings also allow for voters those contests left out, such as Nationals voters, and
          the Coalition setting sits partway between the site&rsquo;s reading and Kevin Bonham&rsquo;s
          independent estimate. The table stays fixed between such evidence and is never fitted
          to current polls. The
          pollsters’ own Labor v One Nation figures rest on what respondents say, without the
          how-to-vote card close to half of Coalition voters copy, so they stay on the chart as a
          cross-check. The working is in the{" "}
          <a href="/old/flows-explained/">preference flows explainer</a>.</span></>) },
      ] },
    { id: "s-primary", title: "Primary vote", nav: "Primary vote",
      lead: { id: "primary-vote", body: (
        <>{D.latest && D.latest.primaryModel ? (() => {
          const PMd = D.latest.primaryModel, mi = PMd.miss || {};
          return (<>The share of voters who put a party first, before any preferences are distributed.
          Like the {xref("direction", "primary vote", "national mood")}, it is estimated with a model
          rather than an average. The five parties’ shares are treated as moving a little each day,
          and each pollster as seeing them through a {xref("house-effect", "primary vote", "lean")} of
          its own plus sampling error. The model works out the shares and every lean together from
          every poll since the 2025 election. So a pollster that polls weekly doesn’t outvote the rest,
          an older poll counts for less the more opinion has moved since, and quiet stretches carry
          wider {xref("interval", "primary vote", "95% intervals")}. How fast each party’s vote moves,
          whether it is trending, how far leans drift and how noisy each pollster really is are all
          estimated from the polls. The figures beside the chart give the change since the
          election.
          <span className="info-p"><b>The level.</b> A lean can only be measured against the other
          pollsters, never against the truth. The level is set by the {(PMd.zeroHouses || []).length} pollsters
          with four or more polls this term, each counting once; the rest have leans but don’t move
          it. The term starts from the 2025 count, moved by how far the polls’ final figures missed
          at the seven elections from 2007 to 2025: Labor overstated by {mi.alp ? Math.abs(mi.alp[0]).toFixed(1) : "1.0"} points
          on average, give or take {mi.alp ? mi.alp[1].toFixed(1) : "2.2"}. Unfortunately, an error every pollster shares
          stays invisible until the next count. If the polls missed by as much as they have before,
          Labor’s count would land between {PMd.electionBand.alp[0].toFixed(1)} and {PMd.electionBand.alp[1].toFixed(1)}.</span>
          <span className="info-p"><b>Why they add up to 100.</b> The model reads each poll as the
          ratios of one party’s share to another’s. A ratio is the same whether or not the pollster kept
          {" "}{xref("decidedness", "primary vote", "undecided")} voters in its base, so the five
          figures are shares of decided voters. Each poll’s breakdown says which base its
          pollster used.</span>
          <span className="info-p"><b>Changes and leads.</b> The change on a month ago compares today
          with the model’s estimate of a month ago, using every poll since. It counts as
          significant only when its own 95% interval excludes zero. Because the five shares come out
          together, the chance that one party is ahead of another is read off directly. A lead is
          called only when that chance passes 97.5%.</span>
          {working(<>
            <span className="info-p">Each party’s share is carried as the logarithm of its ratio to
            others’. Every day each takes a small random step; a damped trend lets a steady rise or
            fall carry on. A change of prime minister or opposition leader allows a larger step.
            Each pollster’s lean drifts slowly. A poll is the average pollster’s shares moved by its
            pollster’s lean, plus sampling error at its decided sample (its published effective
            sample, or its raw sample capped at 3,000 and discounted by 1.6, less any undecided share
            it set aside), scaled by how noisy that pollster has proved. A Kalman filter and smoother
            give the answer for each set of settings, and the settings are averaged over by their
            fit to the polls.</span>
            <span className="info-p">Tested by predicting each of 10,160 polls before it was
            published, from 2007 to now, the model missed by 1.16 points on average against 1.26
            for the three-week average it replaced, and its 95% intervals held 95% of the polls
            against 92%. This term alone the two are level (1.29 against 1.26).</span>
            {primWork}
          </>)}</>);
        })() : (<>The share of voters who put a party first, before any preferences are distributed. Each
        party’s figure is built like the headline, from the last three weeks of polls with each
        pollster’s lean taken out (see {xref("weighted-aggregate", "primary vote", "Weighted aggregate")}).
        Every line starts at the 2025 election result, and the figures beside the chart give the
        change since then.
        <span className="info-p"><b>Why they may not add up to 100.</b> Some pollsters keep
        voters who won’t name a party inside their published shares, so the parties fall short of
        100 by exactly that {xref("decidedness", "primary vote", "undecided")} share. The aggregate
        keeps the shortfall, because it says something real about the electorate: the five parties
        are rescaled only if their total sits more than half a point from the plain average’s.
        Each poll’s breakdown says which approach its pollster used.</span></>)}
        <span className="info-p"><b>The group views.</b> Pick a group from the menu over the chart
        and each dot becomes that poll’s reading of the group: the group’s share in the poll less
        the poll’s own all-voters figure, drawn onto the all-voters line for its month. It
        is never the group share the poll printed, so a poll whose sample leans toward the group
        still lands on the one trend. The printed figures themselves sit beside each poll in All
        polls’ {xref("all-polls", "primary vote", "group breakdowns")} (the Demographics view) – and
        a dot’s click opens them there.</span>
        {(() => {
          const VHi = D.voteHistory && D.voteHistory.rms && D.voteHistory.terms ? D.voteHistory : null;
          const gap = VHi ? VHi.terms.filter((t) => t.miss.alp == null).map((t) => t.src) : [];
          return (<>
            <span className="info-p"><b>Past terms.</b> The arrows over the chart, and its 10 yrs
            and All views, run the primary vote back to 1943. {VHi && VHi.model ? "Each past term is estimated with the same model as this term, each pollster’s lean taken out, and then drawn through the election" : "Each past term is built month by month, with each pollster’s lean taken out, and then drawn through the election"}
            {" "}results at both ends. Unfortunately, the polls miss on polling day: by about
            {" "}{VHi ? VHi.rms.alp.toFixed(1) : "1.7"} points for Labor and {VHi ? VHi.rms.lnp.toFixed(1) : "1.9"} for
            the Coalition, as a root mean square over past elections. So each month of a past term
            is moved toward its closing result by part of that election’s miss: two-fifths of it
            from the first month, rising evenly to all of it on polling day.{VHi && VHi.model ? " The move is made on the shares’ ratios, so a small party is never moved below zero." : ""}</span>
            <span className="info-p">The site’s record of the 21 elections since 1972 sets the
            shape. A miss is gone once the count is in: the first polls of a new term sit back on
            the result, plus the winner’s honeymoon. Consecutive elections’ misses are unrelated, and
            a miss doesn’t grow with how far a party really moved, so the correction drifts with
            time rather than stretching the moves. About two-fifths of a term’s miss already shows in
            its first polls (the estimates run from about a sixth to just over a half). When the rest arrived no record
            can say, so it is spread evenly, and the shaded band adds that doubt to each month’s
            sampling error: at mid-term about ±{VHi ? (1.96 * Math.sqrt(0.21) * VHi.rms.alp).toFixed(1) : "1.6"} points for Labor and
            ±{VHi ? (1.96 * Math.sqrt(0.21) * VHi.rms.lnp).toFixed(1) : "1.7"} for the Coalition, shutting on each count. The dots are the polls as published. This term is the polls alone, because no
            election has measured it yet.</span>
            <span className="info-p">A past term’s Others is whatever its election counted as
            others, so it holds the Greens before 1993 and One Nation from 2001 to 2016.
            {gap.length ? <> No dated poll fell in the final three weeks before the {gap[0]}
            {" "}to {gap[gap.length - 1]} elections, so those terms are the polls alone.</> : null} Over
            a dozen years or more the chart leaves the bands off; a shorter window shows them.</span>
          </>);
        })()}</>) },
      entries: [] },
    { id: "s-latest", title: "Latest and next polls", nav: "Latest polls",
      lead: { id: "latest-polls", body: (
        <>The newest poll from each pollster, and when its next is likely to land. An earlier poll
        leaves the table once a newer one comes out: All polls keeps every poll this term, and Past
        cycles the ones before. If a published poll is missing from All polls too, that’s an error:
        please <a className="fb-link" href="/old/feedback/">report it</a>.</>) },
      entries: [
        { id: "house", term: "House", body: (
          <>A polling company: Newspoll, YouGov, Resolve and the rest. The industry calls them
          houses. A single poll release is often called a wave.</>) },
        { id: "next-polls", term: "Next polls", body: (
          <>When each pollster is likely to publish next, forecast from its own track record. The
          dates are merely estimates.
          <span className="info-p"><b>The date</b> is the house’s last release plus the median of
          its last eight gaps between releases, nudged by up to three days onto the weekday it
          usually publishes. <b>The ±</b> is half the spread of those gaps, leaving out the longest
          and shortest, and widens for releases further out; for a house that always publishes on
          the same weekday, it moves in whole weeks. A house too irregular for a date gets a window
          instead.</span>
          <span className="info-p"><b>Late polls.</b> When a date passes with no poll, the row stays
          and keeps counting, turning red once the whole window has passed. A date gets two days of
          grace for a poll simply running late; a dated slot still unrecorded on the third morning
          is treated as skipped, and the forecast moves on to the house’s next plausible date. A
          window forecast names no one day to break, so it holds its seat until the wave is added.
          The countdown in the tab bar works the same way. Roy Morgan’s stated schedule is taken at
          its word, even though it doesn’t always keep it.</span>
          <span className="info-p">Open a row to check the forecast against the house’s five most
          recent releases.</span>
          {working(<span className="info-p">Gaps are measured between publication dates where the
            record has them, since publication is what’s being forecast. If the forecast lands at
            the early edge of the house’s record, only a later day is named as the alternative:
            “(or Wed 7 Oct)”. A publishing hour appears once a house has been timed often enough,
            in the publisher’s own time zone (AEDT in summer, AEST otherwise), and “today” means
            today in Sydney. Houses that stop publishing are removed by hand.</span>)}</>) },
      ] },
    { id: "s-leaders", title: "Leadership", nav: "Leadership",
      lead: { id: "leadership", body: D.leaderModel ? (
        <>Three questions: who would make the better
        {" "}{xref("preferred-pm", "leadership", "prime minister")}, how each leader is doing the
        job ({xref("approval", "leadership", "approval")}), and what voters think of each as a
        person ({xref("favourability", "leadership", "favourability")}).
        <span className="info-p"><b>The model.</b> Every figure is a model’s estimate of what the
        average pollster would find, with each pollster’s lean taken out. It is the same kind of
        model as the vote’s. Each leader in each office has a line of their own. When a leader
        changes, the new line starts afresh, so two people’s numbers are never joined. The model
        is fitted to every leader poll on file since 1971 at once, so it learns from fifty years
        of polling how fast ratings move and how noisy each pollster is.</span>
        <span className="info-p"><b>Approval and favourability</b> are different questions, but
        they move together, so each leader has one line for both. Pollsters asking approval set
        its level. Pollsters asking favourability (RedBridge, DemosAU, Freshwater, Spectre
        Strategy and Resolve’s likeability question) have leans of their own, but they still move
        the line. A pollster that leaves more people unsure prints a smaller net, so its readings
        are scaled by the share of its respondents who gave a view. Tested on the polls
        themselves, one shared line predicted the next favourability poll better than a separate
        favourability line (3.7 points off, against 4.3) and the next approval poll as well (3.9
        against 3.9). The favourability view draws the same line on the favourability pollsters’
        scale.</span>
        <span className="info-p"><b>Preferred prime minister</b> counts those who chose one of
        the leaders, as the two-party preferred counts those who chose a party. Pollsters leave
        between 15% and 50% uncommitted, and only on this basis can their figures be compared.
        Newspoll’s two-PM preferred, first published in November 2026, asks everyone to choose,
        so it is the same kind of number. It is read as Albanese against Taylor, with a lean of
        its own. The three-way question is counted as shares of those who named one of the
        three. RedBridge also offers “Neither”, which far more Coalition and One Nation voters
        choose than Labor voters, so its opposition leader’s share comes out lower than other
        pollsters’. Its figures have a lean of their own but do not set the level.</span>
        <span className="info-p"><b>How well it works.</b> Each poll was predicted from the polls
        before it, and the model came closer than this page’s earlier monthly averages. For
        leader ratings since 1971 it was 4.2 net points off against 4.6, and this term 3.8
        against 4.4. For preferred prime minister it was 2.2 points off against 2.5. Its 95%
        intervals caught 94 to 96% of polls. No election tests a leader’s rating, so the average
        pollster is the reference: if every pollster were wrong in the same direction, the model
        would be too.</span>
        <span className="info-p"><b>The history.</b> Morgan Gallup’s monthly ratings run from 1971
        and Newspoll’s from 1985, both approval or satisfaction questions. Newspoll’s better prime
        minister question runs from 1987, and regularly from 1991. Favourability was rarely asked
        before 2022.</span></>) : (
        <>Three questions, each kept apart: who would make the better
        {" "}{xref("preferred-pm", "leadership", "prime minister")}, how each leader is doing the
        job ({xref("approval", "leadership", "approval")}), and what voters think of each as a
        person ({xref("favourability", "leadership", "favourability")}).
        <span className="info-p"><b>Approval and favourability</b> are monthly averages adjusted
        for each pollster’s lean, as the vote is, except that every poll counts equally, whatever
        its sample: a handful of houses answering the same question is not one pooled sample. A
        pollster that publishes both measures lends its second reading to the other line.</span>
        <span className="info-p"><b>Preferred prime minister</b> is averaged by sample size with no
        house adjustment. Pollsters leave very different shares uncommitted, so one pollster’s
        figures run high or low for both leaders at once. That is a difference of format, not a
        lean, so levels can’t be compared across pollsters, though gaps and trends can. Two-way and
        three-way questions are never averaged together.</span>
        <span className="info-p"><b>One office, two people.</b> Ley’s readings and Taylor’s are
        never averaged together, so the February 2026 handover doesn’t read as a move in one
        person’s numbers.</span>
        <span className="info-p"><b>The current figures</b> are built like the headline:
        Albanese’s and Taylor’s approval from the last three weeks of polls, and favourability,
        Hanson’s approval and preferred prime minister from the last six, since fewer pollsters ask
        them.</span></>) },
      entries: [
        { id: "preferred-pm", term: "Preferred prime minister", body: (
          <>Who voters say would make the better prime minister. Pollsters ask it head to head,
          Albanese against the opposition leader or against Hanson, and some ask it three-way. Each
          format is its own line.</>) },
        { id: "approval", term: "Approval", body: (
          <>A rating of how a leader is doing the job: the share who approve minus the share who
          disapprove, called net approval. Essential asks, “Do you approve or disapprove of the job
          Anthony Albanese is doing as Prime Minister?” YouGov and Newspoll ask, “Are you satisfied
          or dissatisfied with the way Anthony Albanese is doing his job as Prime Minister?” Resolve
          asks, “How would you rate Angus Taylor’s performance as opposition leader in recent
          weeks?”</>) },
        { id: "favourability", term: "Favourability", body: (
          <>A rating of the leader as a person: favourable minus unfavourable. RedBridge/Accent
          asks, “Do you have a favourable or unfavourable view of the following?” DemosAU asks,
          “What is your opinion of the following people?”, offering positive, neutral and
          negative. Freshwater and Spectre Strategy ask their own versions. A leader can be
          approved of for the job and disliked as a person.
          {D.leaderModel ? <>{" "}Favourability pollsters lean as a group on each leader’s one line,
          so {xref("approval", "favourability", "approval")} and favourability move together
          while keeping their own levels.</> : <>{" "}So {xref("approval", "favourability", "approval")} and
          favourability are never averaged together.</>}</>) },
      ] },
    { id: "s-direction", title: "National mood", nav: "Mood",
      lead: { id: "direction", body: (
        D.directionNow && D.directionNow.method === "bayes" ? (
        <>Whether voters think the country is heading in the right direction or is on the wrong
        track. {(D.directionHouses || []).length} pollsters ask it now, with slightly different
        wording and answers, and not every poll includes it. {dirSources}
        <span className="info-p">Unlike the vote, it is estimated with a model rather than an
        average. The country’s mood is treated as moving a little each day, and each pollster as
        seeing it through a {xref("house-effect", "direction", "lean")} of its own plus sampling
        error. The model works out the mood and every lean together from every reading since
        2007, so a pollster that asks often doesn’t outvote the rest, older polls count for less
        the more opinion has moved since, and thin months carry wider
        {" "}{xref("interval", "direction", "95% intervals")}, which give a 95% chance the figure
        lies inside, under the model’s assumptions. How fast opinion moves, how far leans drift
        and how noisy each pollster really is are all estimated from the polls.</span>
        <span className="info-p">Pollsters are compared on the ratio of right direction to wrong
        track, which is the same whether or not “unsure” was offered. SEC Newgate and Ipsos force
        a choice; the Lowy Institute (2017–18), McKinnon and ANUpoll ask about satisfaction instead. Each
        is read through its own lean. The level is set by the pollsters asking this question, each
        counting once, and the unsure share by those that print one; Roy Morgan’s face-to-face
        (to 2020) and multi-mode (2020–22) years have leans of their own, and ANUpoll’s
        pre-October-2024 and later panels have separate leans too. Before Ipsos began in
        September 2016 only Roy Morgan polled, so the level then is uncertain by several points.
        The change on a month ago compares today with the model’s estimate of a month ago using
        every poll since, and counts as significant only when its 95% interval excludes zero. No
        lean can be measured against the truth, only against the other pollsters, so an error
        they all share stays invisible.</span></>
        ) : (
        <>Whether voters think the country is heading in the right direction or is on the wrong
        track. Only {(D.directionHouses || []).length} pollsters ask it, with slightly different
        wording, and not every poll includes it. {dirSources}
        <span className="info-p">Right direction and wrong track are averaged separately and
        adjusted for each pollster’s {xref("house-effect", "direction", "lean")}; the undecided
        share is whatever is left. SEC Newgate makes everyone choose, so its readings have no
        undecided share and sit higher on both lines, which the lean adjustment takes out. The
        figures at the top come from the last three weeks of polls. With so few pollsters asking,
        some months rest on a single poll, and their
        {" "}{xref("interval", "direction", "95% intervals")} are wider for it.</span></>
        )) },
      entries: [
        { id: "trust-government", term: "Trust in government", body: (D.trustGov && D.trustGov.model ? (
          <>The National mood section’s second view: how far Australians trust the federal
          government. No pollster asks it every month and every survey words it its own way, so
          the line is a model of all of them at once, like direction’s, printed on the Australian
          Election Study’s terms: the share who say people in government can usually or sometimes be
          trusted to do the right thing. The AES has asked that since 1969 (Don Aitkin’s surveys in
          1969 and 1979, the AES since 1993), so on its terms the history is sharpest; it asks only
          after elections, so today’s figure rests on the more frequent surveys, read through their
          leans against it. Changes are measured on the pooled level with the AES’s lean held at
          today’s value, so they are movement in trust, not one survey’s drift.
          <span className="info-p"><b>The surveys.</b> ANUpoll (about every three months since
          January 2020; ANU’s reports print only their latest wave, so earlier waves are read off
          their charts, to within about 0.3 of a point), Scanlon’s Mapping Social Cohesion (yearly
          since 2007), the Australian Election Study (after each election since 1969), the OECD’s
          Trust Survey (2021, 2023, 2025; 6 or more out of 10), the Edelman Trust Barometer (each
          October–November since 2011, online; 6 to 9 on a nine-point scale of trust in “government
          in general” to do what is right), the McKinnon Index (6 or more out of 10), and Essential,
          on trust in the national government and, separately, in the federal parliament. Each has a lean of its own, measured against the others; Essential’s
          parliament question never sets the level. A survey that changed how it polls counts as
          a new one: ANUpoll’s opt-in panel since 2024 against ANU’s Life in Australia panel
          before it, and Scanlon’s online panel since 2018 against its telephone years.</span>
          <span className="info-p"><b>How it’s built.</b> Trust is treated as moving a little each
          month, with room for a sudden shift at each federal election and change of prime
          minister and at the start of the pandemic in March 2020. How fast trust moves, how far leans drift and how noisy the surveys are
          beyond their samples are estimated from the readings. The line’s{" "}
          {xref("interval", "trust-government", "95% interval")} gives a 95% chance the figure lies
          inside, under the model’s assumptions; a change is significant only when its own
          interval excludes zero. The line is solid where its interval is under ±{(D.trustGov.model.bandMax || 20) / 2}{" "}
          points; earlier it is wider – before the 1990s the only readings are Don Aitkin’s 1969 and 1979
          surveys – so the line turns dashed, with a fainter band, while the interval stays under
          ±{(D.trustGov.model.bandFaint || 36) / 2} points, and before that readings show only as dots, moved onto the AES’s terms.
          The dashed stretch is better read for how trust moved than for where it stood. The two global averages,
          the OECD’s and Edelman’s, are moved onto the same terms the way the Ipsos world figure is
          on the direction chart: each by its own survey’s lean in Australia, assuming, as any such
          comparison must, that its Australian and international samples lean alike. They answer
          different questions about the world: the OECD averages its member countries (and, in
          2025, five accession candidates), while Edelman’s 26 to 28 countries include China, Saudi
          Arabia, the UAE and India, where its trust readings have run from 75 to 90% in recent
          years.
          No survey can be checked against the truth, only against the others.</span></>
          ) : (
<>The National mood section’s second view: how far Australians trust the federal
          government. No pollster asks it every month, and every survey that asks words it its own
          way, so unlike direction it is never averaged and no pollster’s lean is estimated.
          <span className="info-p"><b>Since 2020.</b> The line is ANUpoll’s share with “a great deal”
          or “quite a lot” of confidence in the Federal Government in Canberra, asked about every
          three months since January 2020, each wave shaded with its 95% interval. ANU’s reports
          print only their latest wave’s figure, so earlier waves are read off their charts, to
          within about 0.3 of a point. The line breaks in 2024, when ANUpoll moved from ANU’s
          Life in Australia panel, recruited at random, to an opt-in online panel. The open dots
          are other surveys at their own levels: Essential (“a lot” or “quite a bit” of trust in the
          national government), the McKinnon Index and the OECD (6 or more out of 10), Scanlon and
          the Australian Election Study.</span>
          <span className="info-p"><b>The long view.</b> The Australian Election Study has asked
          after each election since 1969 whether people in government can be trusted to do the
          right thing; Scanlon’s Mapping Social Cohesion has asked yearly since 2007 how often the
          government in Canberra can be trusted to, by telephone until 2018 and on Life in
          Australia since. The OECD’s Trust Survey (2021, 2023, 2025) is the only one with an
          international average, so that average is drawn beside the OECD’s Australian figure
          and nowhere else: on the OECD’s 0–10 question Australia sits above it, while other
          surveys’ questions put Australia’s level lower – a matter of wording, not rank.</span></>
          )) },
        ...(D.lifeSat && D.lifeSat.model ? [{ id: "life-satisfaction", term: "Life satisfaction", body: (
          <>The National mood section’s third view: how satisfied people are with their lives as a
          whole, on a 0–10 scale. It isn’t about the country’s direction or trust in an
          institution.
          <span className="info-p"><b>How it’s built.</b> A model reads ANUpoll and the ABS
          General Social Survey together. Each survey gets its own lean, and so does ANUpoll’s
          earlier panel. The line is printed on ANUpoll’s current terms, with its 95% interval.
          HILDA has barely moved while the others fell, so it is drawn as printed and left out of
          the line. So is Scanlon, which has asked this once. In a test where each reading was
          predicted from the ones before it, the model missed by about as much as that survey’s
          own last reading did. Its 95% intervals held 15 of 16 readings. DemosAU’s score is out
          of 100, so it sits with the survey notes.</span></>) }] : []),
      ] },
    { id: "s-who", title: "Who votes for whom", nav: "Who votes",
      lead: { id: "vote-by-group", body: (
        <>How each group says it will vote, from the tables pollsters publish with their polls:
        men and women, age groups, generations, education levels, states, where people live,
        whether they own or rent, the language they speak at home, whether they work full
        time, part time or are retired, and how much they earn.
        {D.latest && D.latest.primaryModel ? (
        <span className="info-p"><b>How it’s built.</b> Each poll says how far a group sits from
        that poll’s own overall figure: One Nation ten points lower among 18–34s, say. Measuring
        each poll against its own total removes its pollster’s lean on the level. A model then
        follows each group’s gap day by day, as the {xref("primary-vote", "who votes for whom", "primary vote")}’s
        does, as one line from the group’s first reading to today: the Australian Election Study
        from 1987, and the count from 1993 for the states and from 1996 for the AEC’s seat types.
        So the gap has one value on each polling day, and each term’s line meets the next there.
        The gap moves slowly, and each pollster reads it its own way (one may find young
        voters greener than the others do), so a pollster that cuts a group every fortnight
        doesn’t set it alone. For the states and the seat types the count measures the gap at
        every election, so the line passes through each result. The pollsters’ shared lean
        against the count is measured there and taken out between elections: their “rural” is
        not the AEC’s rural seats. The gap is applied to the model’s figure for all voters (this
        term’s model, and each past term’s line as the vote charts draw it, through the counts),
        so a group’s 95% interval carries both. The charts follow each group month by month, as
        a percentage above or below all voters. Tested by predicting each poll’s group figures
        this term from the readings before it, given the poll’s own overall figure, the model
        missed by 1.6 points on average. Groups pool only where pollsters cut the population the
        same way; the working lists which count where.</span>
        ) : (
        <span className="info-p"><b>How it’s built.</b> Each poll says how far a group sits from
        that poll’s own overall figure: One Nation ten points lower among 18–34s, say. Those gaps
        are pooled over the last six weeks of polls and added to the site’s current figure for all
        voters. Measuring each poll against its own total removes its pollster’s lean. The charts
        follow each group month by month, built the same way, as a percentage above or below all
        voters. Groups pool only where pollsters cut the population the same way; the working
        lists which count where.</span>)}
        <span className="info-p">Income is treated differently. Because no two pollsters draw
        the same income brackets, the Income tab places each bracket where it sits in the
        electorate – an under-$50k cut is roughly the poorest quarter, from the census income
        distribution – and fits each poll a line through its brackets, each weighted by how
        many voters it holds. Every poll is read at the same two bands, the bottom half and
        the top 15% plus, and those reads become gaps against its own total, like any other
        group’s. The note by the chart names each house’s own end brackets.</span>
        <span className="info-p"><b>Reading a gap.</b> Each figure carries its
        {" "}{xref("interval", "who votes for whom", "95% margin")}, usually 2 to 5 points, with each
        poll’s sample for a group estimated from the group’s share of adults (18–34s are about
        28%). The sentences call a difference {xref("significance", "who votes for whom", "significant")}
        {" "}only when it passes that test, with the bar raised when three or more groups are
        compared. They report what passes: a steady rise or fall across ordered groups such as
        age (only when every step passes), one group apart from the others, or failing those,
        the largest gap that passes. If no two groups differ, they name any group that sits clear
        of all voters by more than its margin, and only if none does, no difference.</span>
        <span className="info-p"><b>The headline.</b> It names a group only when the group’s figure
        sits clear of all voters’ by more than its margin, and names each trait at most once each
        way. On a scale such as age or education, a lean at both ends is one fact: a party with
        older voters is named for them, not also for its missing young ones. A gap that stops short
        of the far end is a fact of its own, and states, which have no order, are named both ways.
        The age bands lead the generations. A generation replaces its band only when its gap is
        clearly the larger, and when the two disagree, age is left out. Up to five claims make the
        headline: those that most change the make-up of the party’s voters.</span>
        <span className="info-p"><b>Changes over time.</b> The heading and sentence above the
        charts ask whether a group has moved towards or away from the party, relative to all
        voters. Only the ratio counts: the group’s share of the party’s vote over the national
        share. When a party grows everywhere, a group keeping its usual share of the party’s vote
        sees its gap in points widen by arithmetic alone: a group at two-thirds of the national
        figure sits 3 points under when the party is on 8%, and 9 under at 27%, while its ratio
        holds at 0.67. {D.latest && D.latest.primaryModel
        ? <>The ratio is read from the model: the group’s share and the national share on polling
        day and today, drawn together from the model’s simulations, so the change has an interval
        of its own.</>
        : <>The ratio’s change is a line through the monthly readings, tighter months counting for
        more, and a group needs five monthly readings to be tested.</>} Every group is tested for
        each party, more than 30 in all, and on a plain 95% test one or two would pass by chance in a
        typical month even if none had moved. So a change counts only when its 95% interval stays
        clear of no change after Holm’s correction for every group tested: the chance that any
        change the sentence names is a false alarm is then under 1 in 20. The table under the
        sentence lists every group with both verdicts. The charts of gaps between groups follow
        the same rule, corrected across every pair of groups and every party in the set, and
        appear only where a gap has changed.</span>
        <span className="info-p"><b>Since the election.</b> The change is measured from the 2025
        election. {D.latest && D.latest.primaryModel
        ? <>It starts from the model’s figure for the group on polling day: the 2025 count moved by
        the group’s gap then, which the pollsters’ tables before and after the election place (and,
        for the states and seat types, the count itself). The group’s line starts there.</>
        : <>It starts from the polls’ own
        figure for the group over the six weeks before polling day: the pollsters’ published
        tables then, pooled just as today’s figures are, and drawn on the charts as an open
        triangle.</>} Both ends are the same polls, so a difference is movement. The Australian
        Election Study, a survey after the election of how people voted, is drawn beside it as a
        diamond. At the election it read several groups differently from the polls by more than
        both margins, among them Labor’s and the Greens’ gender gaps, so it is the starting point
        only for generations, which no pollster cut before the election.</span>
        <span className="info-p"><b>Limits.</b> The margins can’t see pollsters defining or
        weighting a group differently, and a pollster that joins the series part-way, reading a
        group its own way, can move a monthly line by that alone. The test looks for steady change,
        so a rise and a fall within the period cancel out.</span>
        {working(<>
          <span className="info-p"><b>Which pollsters count where.</b> A pollster counts for a
          group only where it draws the group the same way as the others; the table below lists
          who counts for each. Age is the exception: a pollster whose bands differ (YouGov’s 35–49 and
          50+, Newspoll’s and Roy Morgan’s 35–49, 50–64 and 65+) counts at 35–54 and 55+ through
          estimates. Its bands are laid along Australia’s adults by single year of age, and only
          the slivers between its edges and the common ones (the 50–54s inside a 50–64 band, say)
          are filled in, by a smooth curve through its printed bands. A band a pollster prints
          counts exactly as printed.
          {" "}{xref("generations", "who votes for whom", "Generations")} come from the pollsters
          that name them. RedBridge’s two school rows are combined in proportion to its own group
          sizes, and YouGov’s SA, WA, and ACT/NT/Tas columns into the non-eastern mainland at their
          shares of the 2025 vote. Tasmania-only readings (Roy Morgan, EMRS) are drawn beside
          ACT/NT/Tas as comparison points and pooled into nothing; DemosAU’s modelled Tasmania,
          ACT and NT rows are drawn there one by one too, and count only combined, at their
          shares of the 2025 vote. DemosAU counts for the two metropolitan areas only, since its
          third combines provincial and rural voters, and RedBridge for owners only, since its
          renters include others who don’t own. The modelled polls (MRP) count as one poll each,
          placed at the middle of their fieldwork as the headline places every poll, though that
          fieldwork can run past six weeks. Their group figures are the model’s estimates, not a
          table of answers. A model whose fieldwork contains the pollster’s own regular polls –
          DemosAU’s from January to March 2026 – is taken to reuse their respondents, whose
          groups already count, and is left out.</span>
          <span className="info-p"><b>Newspoll’s tables.</b> Newspoll publishes its groups only
          every three months, in one table combining the three or four polls it ran in that time.
          The table counts as those polls, each at its own dates and sample, so it joins the
          six-week window only through the polls inside it. In the test for change over time it
          counts once, in its middle month: spread across its polls, one table would read as
          several readings that happen to agree.</span>
          {demoRoster}
          <span className="info-p"><b>Pooling.</b> The gaps are weighted as the headline’s polls
          are, so newer and larger polls count for more. A group’s 95% margin is the interval taken
          over its pooled gaps, each poll’s sample for the group being the poll’s sample times the
          group’s share of adults.</span>
          {D.latest && D.latest.primaryModel ? <span className="info-p"><b>Changes over time:</b> for
          each of the model’s simulations, y = (group − all voters) today less the same on polling
          day, and r = ln(group ÷ all voters) today less the same on polling day; the group’s gap on
          the two days comes from one joint draw of its random walk, all voters’ from the national
          model’s. A move counts only when the 2.5th and 97.5th percentiles of y and of r fall on the
          same side of zero, and in the same direction. z in the table is each change over its own
          standard error (the 95% interval’s width ÷ 3.92).</span> : <span className="info-p"><b>Changes over time:</b> for month m, y is the group’s share
          less all voters’ share, and r = ln(group ÷ all voters); months where either share is a
          trace drop out of r. y and r each get a weighted-least-squares slope on the month index,
          the weight the precision of the month’s own 95% margin – w = (1.96 ÷ margin)², the margin
          floored at 0.5 – t-tested on months − 2 degrees of freedom against the months’ own
          scatter. A move counts only when both slopes clear |t| = 1.96 with the same sign: the
          point-gap drifting AND the ratio drifting, the same way. Fewer than five monthly readings: untested. Seven or fewer: thin, and
          the sentence above hedges.</span>}
          <span className="info-p"><b>A check.</b> Every table is checked before it’s used: each
          group must add up to 100, give or take rounding, and an all-voters column must match the
          poll’s published vote.</span>
          <span className="info-p"><b>Sources.</b> Resolve’s monthly age, gender, and state series
          (its Political Monitor interactive), YouGov’s published crosstabs, RedBridge’s report
          tables, Newspoll’s quarterly tables in The Australian, and DemosAU’s report charts,
          measured from the chart in each report because small bars carry no label. Each poll’s figures for these groups are in the All polls
          export.</span>
          {demoWork}
        </>)}</>) },
      entries: [
        { id: "generations", term: "Generations", body: (
          <>The birth years behind the generations in
          {" "}{xref("vote-by-group", "generations", "Who votes for whom")}. YouGov and RedBridge
          label their generations but publish no birth years, so these are the usual definitions,
          set by the Pew Research Center:
          <span className="info-p"><b>Gen Z</b>, born 1997 to 2012 – among voters, 1997 to 2008.<br />
          <b>Millennials</b>, born 1981 to 1996.<br />
          <b>Gen X</b>, born 1965 to 1980.<br />
          <b>Boomers</b>, born 1946 to 1964.</span>
          <span className="info-p"><b>What is uncertain.</b> Some Australian researchers draw each
          line a year earlier or later, and neither pollster says which it follows, so a voter born
          in a boundary year may sit in either group. YouGov reports a Silent generation, born
          before 1946, which the site leaves out. RedBridge reports none, so its Boomers take in
          everyone born before 1965. Either way, they are a small share of the sample.</span></>) },
      ] },
    { id: "s-switching", title: "Where One Nation’s voters are coming from", nav: "Vote switching",
      lead: { id: "vote-switching", body: (
        <>How people who voted for each party in 2025 say they would vote now, from the tables
        {" "}{onsHouses} publish with a row for each 2025 vote.
        <span className="info-p"><b>How the split is worked out.</b> For each 2025 group, the share
        now backing One Nation is multiplied by that group’s share of the 2025 vote. That gives the
        points of the national vote One Nation has drawn from the group, and each group’s part of
        the total is the share the panel shows.{onsYg ? <> In YouGov’s latest poll, {onsYg.toOn.lnp}%
        of Coalition voters backing One Nation is worth {onsYg.pts.lnp.toFixed(1)} points, and
        {" "}{onsYg.toOn.alp}% of Labor voters is worth {onsYg.pts.alp.toFixed(1)}.</> : null} The
        panel’s other views show where each party’s 2025 voters have gone: how many stayed, and how
        many went to each other party. As a check, adding the One Nation voters it kept rebuilds
        every poll’s published One Nation vote to within about a point.</span>
        {ONS && ONS.model ? <>
        <span className="info-p"><b>How the figures are estimated.</b> Each 2025 group’s row (the
        share that stayed, and the shares gone to each other party) comes from a model that reads
        every table since {onsSince}, the way the primary vote’s model reads the polls. A row’s five
        shares move together and always add to 100. Each day’s figure drifts a little from the day
        before’s, so a table counts for less as it ages. Each row is weighed by the size of its
        group: a poll’s Greens row rests on about a third as many respondents as its Coalition row,
        so it says less. Each pollster’s usual distance from the others is measured and taken
        out.{onsGap}
        {" "}A pollster with a single table counts too, but its distance is left open, so it moves
        the figures little. One Nation’s gain split is worked out from the same draws, so its
        interval carries every row’s uncertainty.</span>
        <span className="info-p"><b>Changes.</b> A line’s change since {onsSince} compares today with
        the first month, read from the same draws. It is called only when its 95% interval excludes
        zero after Holm’s correction across the lines it is picked from: the four parties in One
        Nation’s view, the five destinations in each party’s own.</span>
        <span className="info-p"><b>How well it works.</b> Predicting each table from the ones
        published before it, the model missed by 2.2 points a figure on average, against 2.3 for
        the six-week averages it replaced. Its 95% intervals caught 97% of the next table’s figures,
        against 93% for the averages.</span></> : null}
        <span className="info-p"><b>Limits.</b> People misremember how they voted, and memory
        drifts toward how they feel now, which can blur the very switching being measured. Each
        2025 group is only a few hundred respondents in a poll, and the tables arrive about once a
        week between the pollsters.{ONS && ONS.model ? " So the model can’t tell a quick real move from a noisy table, and its intervals allow for both. Unfortunately, that makes them wider than the averages’ were." : " So the figures pool each group’s share over the last six weeks before working out the split; the lines do the same month by month."}
        {" "}Voters who can’t recall a 2025 vote, or didn’t vote, are left out. Other parties and
        independents are counted together, because DemosAU doesn’t separate them. A table that
        leaves out a 2025 group is left out.</span>
        <span className="info-p"><b>Newspoll.</b> Newspoll publishes only some rows of its table, so
        it stays out of the figures. Its September poll found 15% of Labor’s 2025 voters now back
        One Nation (
        <a className="fb-link" href="https://www.theaustralian.com.au/nation/politics/newspoll-support-for-labor-anthony-albanese-crashes/news-story/1a430c02f4dea76c3cc8d92e3b83e455"
           target="_blank" rel="noopener noreferrer">The Australian</a>), close to DemosAU’s 14%
        and YouGov’s 15%.</span>
        {working(<>
          <span className="info-p"><b>Sources.</b> YouGov’s figures are its own published tables,
          from Sky News Pulse until July 2026 and News24 Pulse since. DemosAU prints its table only
          as a chart, so its figures are measured from the chart in each report, and match every
          label the chart prints.{onsWaves.some((w) => w.pollster === "RedBridge/Accent") ? " RedBridge’s table is measured from its chart the same way, and its undecided cell is set aside." : ""} Each
          poll’s figures are in the All polls export.</span>
          {onsWork}
        </>)}</>) },
      entries: [] },
    { id: "s-issues", title: "The issues", nav: "Issues",
      lead: { id: "issues", body: (
        <>Two questions pollsters ask about the issues: which ones matter most, and which party
        would handle each best. The panel turns each into one line per issue, from one model that
        reads every poll that asks.
        <span className="info-p"><b>What matters.</b> RedBridge and Ipsos ask every month for each
        voter’s three most important issues, from lists of 14 and 19, and the panel shows the share
        putting each issue among their three. Their wordings give steadily different
        answers.{gapUp && gapDown && gapUp.v > 0 && gapDown.v < 0 ? <> RedBridge’s figure for
        {" "}{issPhrase(gapUp.id)} runs {Math.round(gapUp.v)} points above Ipsos’s, and its figure
        for {issPhrase(gapDown.id)} {Math.round(-gapDown.v)} points below.</> : null} Nothing shows
        which is right, so the panel’s figure sits midway between them. Other polls ask in other
        ways, and they count too: the Australian Election Study and ANUpoll ask for the one most
        important issue, JWS Research for five, SEC Newgate an open question that counts every issue
        a voter mentions, and Ipsos’s What Worries the World and Freshwater for three from lists of
        their own. Each pollster’s usual distance from the line is measured issue by issue and taken
        off, so what a poll adds is whether an issue is rising or falling. That works because, on
        the scale the model uses (log-odds), a share asked one way moves step for step with a share
        asked another: RedBridge prints both its first-ranked and its top-three shares for the same
        voters, and within an issue the first moves 0.98 for each 1 of the second.</span>
        <span className="info-p"><b>Further back.</b> The window above each chart reaches back to
        1990. Before RedBridge began in December 2025 the line follows Ipsos’s question – monthly
        since 2012, and its yearly averages for 2010 and 2011 – moved by half the gap the two
        pollsters show today. Ipsos asks about the environment but not climate change by name, so
        climate change’s line follows Ipsos’s environment figures. Before 2010 only the AES (after
        each election) and ANUpoll (2008 to 2015) asked, so those years rest on a handful of polls
        and carry wide bands. A dotted stretch is one no poll asked about for months, where the line
        is the model’s bridge.</span>
        <span className="info-p"><b>Who’s best.</b> Pollsters ask which party would handle an
        issue best, each in its own words and with its own list of answers. What the current
        versions share is the choice between Labor, the Coalition and One Nation, so the panel shows
        those three parties’ shares of the voters who named one of them: 25, 20 and 20 of all voters
        become 38, 31 and 31. The model follows two lines per issue, Labor against the Coalition and
        One Nation against the two, and reads the three shares off both. A poll that didn’t offer One
        Nation by name still counts toward the first: every poll before late 2025, Resolve’s until
        July 2026 and Ipsos’s until June 2026. Each pollster’s lean is measured and taken off, and the
        level is the average of the three that ask every month, RedBridge, Resolve and
        Ipsos{ISS && ISS.leanMax ? <>; the largest lean taken off today is
        {" "}{Math.abs(ISS.leanMax.v).toFixed(1)} points</> : null}. The long view compares Labor
        with the Coalition alone: Ipsos since 2013 (for its month’s five top issues), Resolve since
        2021, Freshwater in 2024 and 2025, the Lowy Institute’s foreign-policy questions, and the
        AES’s preferred party policy after each election. The panel shows the eight issues most
        pollsters ask: the cost of living, housing, health, economic management, immigration,
        climate change, crime, and national security, each matched across pollsters’
        wordings.</span>
        <span className="info-p"><b>What’s left out.</b> The Greens, whom Resolve doesn’t offer,
        and every answer that names no party: about a quarter to two fifths of voters on most
        issues, and more than half on climate change with RedBridge and YouGov, where many choose
        the Greens. RedBridge puts the Greens first on climate change, and the panel says so beside
        its rows.</span>
        <span className="info-p"><b>Ahead, or no clear lead.</b> A party is ahead on an issue when
        it leads the next party in at least 97.5% of the model’s draws, so that its lead’s 95%
        interval sits clear of zero. The shares are drawn together, because they come from the same
        voters: when one rises, the others tend to fall.</span>
        <span className="info-p"><b>Changes over time.</b> A figure such as “up 2 points on a month
        ago” is the model’s own: its line today against thirty days before, tested on the same
        draws. The sentence over each chart asks a separate question, whether a party or an issue
        has moved over the term, and compares each pollster only with itself, with the bar raised
        for testing several at once (see {xref("significance", "issues", "Significant")}). A
        pollster with a single poll, such as DemosAU, is left out of it.</span>
        <span className="info-p"><b>By group.</b> RedBridge’s tables give each group’s share
        putting an issue in its top three, by vote, generation, gender, where people live, home
        ownership, and education. A group’s margin comes from its share of the poll, so One Nation
        voters, about a quarter of RedBridge’s sample, carry margins of about 6 points. The group
        views join those tables into one line per group across RedBridge’s monthly polls, against
        RedBridge’s own all-voters line — which can sit off the model’s line in All voters, as that
        line also reads Ipsos and the rest. A group’s change over the term is a line through its
        monthly figures, with the bar raised for the number of groups tested.</span>
        <span className="info-p"><b>Limits.</b> Unfortunately, the pollsters ask different
        questions, and nothing shows which is closer to how people will vote: the level is the
        regular pollsters’ average by convention, and a line’s movements are what the polls agree
        on. Before 2008 the AES alone carries the line, every three years. And the three-party
        shares can’t show a party gaining ground among voters who had named no one.</span>
        {working(<>
          <span className="info-p"><b>What matters, as asked.</b> RedBridge: “If a federal
          election were held today, which of the following issues would be most important to you
          when deciding who will receive your vote? Please rank your top 3.” Ipsos: “What would you
          say are the three most important issues facing Australia today?” JWS Research: “From the
          following list, please select the five most important issues you think the Australian
          Government should focus on.” SEC Newgate, every two months: “What are the main issues
          facing Australians that are most important to you right now?”, counting every issue each
          voter mentions. Ipsos’s What Worries the World: “Which three of the following topics do you
          find the most worrying in your country?” Freshwater (2022 to 2025): “Which of the following
          do you think are the most important issues for the Federal government to focus on at this
          time? Please pick up to three.” ANUpoll (2008 to 2015): “What do you think is the most
          important problem facing Australia today?”, one answer in the voter’s own words. The AES,
          after each election: the most important issue in the campaign, one from a list that
          changes from election to election. Not in the model: DemosAU’s monthly “biggest issue
          facing Australia today?”, whose AI-generated categories change from month to month, and
          Spectre’s up to three of 14 bundled issues; neither is kept as figures here.</span>
          <span className="info-p"><b>Who’s best, as asked.</b> Resolve asks every month, “Which
          party do you think would perform best in each of these areas?”, offering the Liberals,
          Labor, One Nation (since July 2026), someone else, and undecided; its figures since April
          2021 count. RedBridge asks every month, “Which of the following do you believe is best able
          to deal with…”, offering Labor, the Liberals, the Nationals, the Greens, One Nation, all
          about equal, none of these, and not sure. Ipsos asks every month, “Please select the
          political party that you believe is most capable of managing each of the following
          issues,” for its month’s five top issues, offering Labor, the Coalition, the Greens (not
          2016 to 2019), One Nation (since June 2026), other, don’t know, and none; its figures since
          2013 count. YouGov asked “Which party is best at handling…”, and DemosAU in February 2026,
          “Which political party do you trust more to handle the following issues?”, both offering
          Labor, the Coalition, One Nation, the Greens, and don’t know. SEC Newgate asks every two
          months, “Which of the following do you think would be the best party to manage the cost of
          living?” Freshwater asked which government would best manage each issue (an Albanese-led
          Labor government, a Dutton-led Coalition government, or neither); the Lowy Institute,
          “Which party, either the Labor Party or the Liberal–National Coalition, do you personally
          think would do a better job at handling each of these issues”; and the AES, whose policies,
          Labor’s or the Coalition’s, voters prefer on each issue.</span>
          <span className="info-p"><b>Matching issues.</b> RedBridge’s “the rate of immigration” is
          Resolve’s “immigration and refugees”, Ipsos’s “defence, foreign affairs and terrorism”
          counts as national security, and DemosAU’s “Medicare” as health. A bundle that holds an
          issue (JWS’s “the environment and climate change”, ANUpoll’s “economy/jobs”) counts as that
          issue, its own lean absorbing the difference; when a pollster changes a bundle (JWS split
          “housing and interest rates” in 2023), the two versions lean apart.</span>
          <span className="info-p"><b>The model.</b> For each issue, a line that moves a little
          each day (a random walk on the log-odds scale), with a larger step allowed when COVID
          arrived for what matters, and at changes of prime minister or government for who’s best.
          Each poll reads the line plus its pollster’s lean, which may drift slowly, plus sampling
          error at the poll’s effective sample (a design effect of 1.6) and the printed figure’s
          rounding; each pollster’s spread beyond that is measured too. The line follows one
          pollster’s question through time (Ipsos’s; Resolve’s for who’s best on immigration,
          national security and climate change, which Ipsos seldom asks; RedBridge’s for One Nation),
          and today’s level is the regular pollsters’ average. How fast lines and leans move is
          estimated from the polls. Every figure is a summary of 1,000 seeded draws, so the same
          polls always print the same figures.</span>
          <span className="info-p"><b>Tested.</b> Predicting every poll from those fielded before
          it, the model misses Ipsos’s top-three figures by 2.0 points on average against 2.2 for
          Ipsos’s own previous poll, with 95% of polls inside its 95% intervals; this term it
          matches the six-week pool it replaced (1.9 against 1.9 for RedBridge and Ipsos); on Labor
          against the Coalition it misses Resolve and Ipsos by 2.6 to 2.8 points against 2.9 to 3.1
          for each pollster’s previous poll.</span>
          <span className="info-p"><b>Three-party share:</b> for each party p, s = 100 × p ÷
          (Labor + Coalition + One Nation), from the poll’s published shares; the model’s lines are
          d = log(Labor ÷ Coalition) and o = log(One Nation ÷ (Labor + Coalition)), whose sampling
          errors are independent.</span>
          <span className="info-p"><b>A check.</b> Every table is checked before it’s used. A
          salience row’s three ranks must add up to its top-three share, and every best-party row
          must add up to 100, give or take rounding. RedBridge prints each month twice, in its own
          report and again in the next, and the two must agree. Ipsos’s 19 shares must add up to
          about 300, three per voter. Ipsos reprints each month in later reports: the month’s own
          report is used, else a reprint from within eleven months (a later one can carry the next
          year’s figure under a label without a year).</span>
          <span className="info-p"><b>Sources.</b> RedBridge’s monthly reports with Accent Research
          (accent-research.com), Resolve’s Political Monitor interactive (The Sydney Morning
          Herald), Ipsos’s Issues Monitor and What Worries the World reports and methodology
          statements (ipsos.com), JWS Research’s True Issues reports, SEC Newgate’s Mood of the
          Nation, the AFR’s Freshwater Strategy polls, the Lowy Institute Poll, ANU’s ANUpoll
          reports, the Australian Election Study’s trends report, YouGov’s News24 Pulse charts, and
          DemosAU’s report for February 2026.</span>
          {issWork}
        </>)}</>) },
      entries: [] },
    { id: "s-decided", title: "Decidedness", nav: "Decidedness",
      lead: { id: "decidedness", body: (
        <>How settled the vote is. Some voters won’t name a party (undecided), some name one but
        might still change their mind (not firm), and the rest are firm. These are different
        questions, mostly from different pollsters, so each is its own line.
        <span className="info-p"><b>Undecided</b> is the “can’t say” share, and each poll’s
        breakdown says how its pollster treats it.
        {undWho("first") ? <> {undWho("first")} {undVerb("first", "sets", "set")} it aside before
        calculating party shares, so the primaries sum to 100.</> : null}
        {undWho("tpp") ? <> <b>After preferences</b> is {undWho("tpp")}’s: asked which of Labor and
        the Coalition they would put higher, the share who won’t choose. It sits above the other
        two because it also counts voters who named a minor party but won’t rank the two majors.</> : null}
        {" "}Essential’s two-party pair also sums to less than 100, but its shortfall is the same
        voters as its primary undecided (within a point every month), so it shows in that poll’s
        breakdown rather than as a line.</span>
        <span className="info-p"><b>Not firm.</b> {undWho("soft") || "Resolve"} {undVerb("soft", "asks", "ask")} those
        who named a party, “How firm are you with your vote?”, and the soft share is everyone who
        might still change. {undWho("softRB") || "RedBridge"} asks whether a vote is solid, soft or
        very soft, and its line is the soft and very soft together. The two questions offer
        different answers and sit about twenty-five points apart, so each pollster keeps its own
        line, never an average of the two. <b>Of every 100 voters</b> combines Resolve’s soft share
        with the undecided share, so it is approximate.</span>
        <span className="info-p"><b>By party</b> shows the share of each party’s voters RedBridge
        finds solid: certain to vote that way. Each figure pools RedBridge’s last {firmPool} polls,
        weighted by how many of the party’s voters each held, against its first {firmPool} of the
        term. <b>By age</b> pools Resolve’s not-firm share by age band the same way, {agePool} polls
        at a time; Resolve publishes no count for each band, so a band’s sample is the poll’s
        effective sample times the band’s share of adults.</span>
        {(() => {
          const US = (D.undecided && D.undecided.series) || [], uf = US.find((x) => x.id === "first"), ul = US.find((x) => x.id === "leaner");
          const UH = D.undecided && D.undecided.history;
          if (!(uf && uf.model)) return (
            <span className="info-p"><b>How it’s built.</b> Each pollster’s figure answers its own
            question, so none takes a house adjustment. The lines are monthly averages weighted by
            sample size, and the all-voters figures pool the last six weeks of polls. A change since
            the election is tested within each pollster’s own polls, with the bar raised for testing
            several lines at once.</span>);
          return (<>
            <span className="info-p"><b>How the undecided lines are built.</b> Pollsters ask the
            question two ways. Some take “can’t say” with no follow-up ({undWho("first")});
            others first ask undecided voters which way they lean, and count only those still
            undecided after that ({undWho("leaner") || "Newspoll, RedBridge, DemosAU and Fox & Hedgehog"}). A follow-up
            can only shrink a pollster’s own undecided count, so each way is its own line, and the
            chart says whether the gap between the two today is significant; different pollsters ask
            each way, so the gap also carries their other differences. Each line is estimated with the same
            kind of model as the {xref("primary-vote", "decidedness", "primary vote")}: the share
            moves a little each day, and each pollster reads it through a lean of its own – its
            wording – which the model works out alongside the share. The level is set
            by the pollsters with four or more polls in the term, each counting once. The shaded band is the
            line’s {xref("interval", "decidedness", "95% interval")}, and a change counts as
            significant only when its own 95% interval excludes zero.</span>
            {UH ? <span className="info-p"><b>Past terms.</b> The bar over the charts steps back
            through every term since {UH.terms[0].from.slice(0, 4)}. Each past term is estimated the same way from that
            term’s polls, so its line ends at its election and its level is set by that term’s own
            pollsters. A pollster that changed how it polls (Newspoll from phone to online, Roy Morgan
            from face-to-face to online) is a different pollster for this purpose. The readings are
            the undecided shares the pollsters printed: Gallup’s in the newspapers of 1946–55 and
            1972–73, the Morgan Gallup Poll’s column in The Bulletin from 1973 to 1984, Roy Morgan’s
            releases from 1997 to 2002, Newspoll’s release notes from 2001, and the pollsters’ own
            tables from 2004. In the years between,
            the sources that can be read today either leave the undecided out without saying how
            many there were or have not been digitised, so those terms show a few dots or
            none.</span> : null}
            <span className="info-p"><b>The one-pollster lines.</b> After preferences and the two soft
            lines are each one pollster’s polls through the same model, with no lean to take out: each poll counts as a sample of its size, the share
            moves a little each day, and a month with no poll is filled in from the months around it
            rather than jumping to another pollster’s level. Past terms are fitted the same way, and a
            change counts as significant only when its own 95% interval excludes zero.</span>
          </>);
        })()}</>) },
      entries: [] },
    { id: "s-mood", title: "Economic sentiment", nav: "Sentiment",
      lead: { id: "mood", body: (
        <>Five published confidence gauges of the same economy: the ANZ–Roy Morgan Consumer
        Confidence index, published weekly; the Westpac–Melbourne Institute Consumer Sentiment
        index, monthly; DemosAU’s national Consumer Sentiment Index, from November
        2026; Roy Morgan’s Business Confidence index, monthly; and NAB’s Monthly
        Business Survey. The consumer lanes and the business pair sit in two views, switched by
        the tabs over the chart. The chart opens at the May
        2025 election, on this term. The bar over it steps back a term at a time, or widens to
        10 or 25 years or the whole record, and the strip under the chart moves the window
        anywhere along it. Each house’s live releases
        run back to 2019 (the Roy Morgan series), 2022 (Westpac–MI) and April 2025 (NAB), and
        its own monthly history runs on behind them: ANZ–Roy Morgan’s consumer index to 1973,
        Westpac–MI’s to 1974, NAB’s printed net balance to 1997 and Roy Morgan’s business index
        to 2010.
        <span className="info-p"><b>100 is neutral.</b> The 100-neutral series are built from the
        balance of optimists and pessimists on each house’s questions, so a reading above 100
        means optimists outnumber pessimists and one below 100 the reverse.</span>
        <span className="info-p"><b>NAB is drawn 100 points up.</b> NAB reports a net balance —
        optimistic firms minus pessimistic ones — where 0 is neutral, so its line is
        drawn 100 points up to share the neutral line with the others. The figure shown beside
        it and in its tooltips is NAB’s own printed number; the row also carries the survey’s
        conditions reading, which is not charted.</span>
        <span className="info-p"><b>DemosAU is drawn doubled.</b> DemosAU’s national
        Consumer Sentiment Index puts 50 at the neutral mark, so its line is drawn doubled to
        share the neutral line with the others; read rows and tooltips carry DemosAU’s
        own figure.</span>
        <span className="info-p"><b>Smoothed, not averaged across sources.</b> Each dot is a
        release’s own headline figure, linked to it; each line is the same readings smoothed
        with a recency-weighted kernel (half-life 14 days on the weekly consumer index, 60 days
        on the monthly series) so release-to-release noise reads as trend. The quoted figures
        are the raw prints, and no
        {" "}{xref("house-effect", "mood", "house-effect")} adjustment applies — a record, not an
        estimate. The change shown beside each series is the one the house printed with it, kept
        only where it agrees with the previous printed reading.</span>
        <span className="info-p"><b>Inflation &amp; growth is a third tab.</b> It sets the ABS
        and OECD's official series out as seven small charts that share the window, Australia in
        colour and the OECD in grey. Inflation: Australia's headline inflation (the monthly CPI
        era's printed annual change, spliced onto the earlier quarterly series derived from the
        ABS's own published index numbers) beside the OECD-wide average and the median member,
        with the Reserve Bank's 2–3% target shaded from its adoption in August 1996. The
        cash-rate line is the RBA's monthly Cash Rate Target (F1.1 FIRMMCRT, carried by
        DBnomics' RBA mirror) through a symmetric 60-day-half-life exponential smoother,
        renormalised at the right edge; the key reports the unsmoothed target. Treasury's
        dashed forecast is its December 2026 MYEFO's year-ended June-quarter CPI projection
        for 2026–27 through 2029–30, joined to the latest measured print only as a visual connector.
        Inflation against target: Australia's figure minus the band's 2.5% midpoint, beside the median
        member's distance from its own central bank's target (computed here from the members'
        OECD-published prints and, since 2026, from the OECD's monthly release table; most
        members' targets are 2%, taken over the countries carrying both a print and a formal
        target that month). Growth per person: real GDP per person, real national income per
        person (the whole country's income, export prices and income paid abroad counted) and
        real household disposable income per person (what households have after tax and interest:
        the ABS's household figure over its consumption price deflator and population, worked out
        here since the ABS prints no real per-person figure), beside real GDP per person across
        the OECD (its household dashboard index, so the grey line begins in 2008) and the
        member median computed here. Productivity: GDP per hour worked — the ABS's index as a
        yearly rate beside the OECD members' median output-per-worker growth; its switch swaps
        the rate for the index itself. Earnings: the real change in full-time adult
        ordinary-time weekly earnings (the ABS's seasonally adjusted nominal print deflated
        here by its own CPI, quarterly from August 1994 to May 2012 in the archived May 2012
        workbook and half-yearly thereafter, so annual changes begin August 1995; the current
        print takes the May 2012 overlap). Its Increase/Actual switch swaps the annual change
        for real dollars a week from August 1994, a view that leaves the OECD comparator out.
        The annual-change view sits beside the OECD countries' median real-wage year change.
        Unemployment: the ABS's monthly seasonally adjusted rates for people 15+ and,
        separately, 15–24-year-olds — each a level, not an annual change, and each
        unemployed people divided by that age group's own labour force — beside the members'
        median harmonised rate. Income inequality: the Gini coefficient of household income
        after tax, adjusted for household size (0 would be everyone on the same income, 1 one
        household holding it all), from the HILDA survey every year since 2003–04 and from the
        ABS's own income survey, the official measure, about every second year from 1994–95 to
        2019–20 (no next release is scheduled), beside the OECD members' median coefficient.
        Their levels differ, so they stay two lines, and both run years behind the other charts.
        The measured prints refresh daily from the ABS and OECD. The smoothed cash rate and
        Treasury's forecasts are identified separately, never mixed into an official print.</span>
        <span className="info-p"><b>Context, not a predictor.</b> The series sit below the term’s
        polls because confidence in the economy frames what voters hear; none of them forecasts
        how they’ll answer.</span></>) },
      entries: [] },
    { id: "s-cycles", title: "Past cycles", nav: "Past cycles",
      lead: { id: "past-cycles", body: (
        <>Every term since 1972, lined up on its own election day, so a given month is the same
        distance into every term. Compare this term with every past term, or only those whose
        government was re-elected or ousted, as a level or as the change since the election.
        <span className="info-p"><b>How it’s built.</b> {D.leaderModel ? <>Past terms’ vote lines are
        the ones the two-party and primary charts draw: the model’s estimate of the polls, moved
        toward each election’s count (see {xref("two-party-preferred", "past cycles", "two-party preferred")}), so a
        term shows the vote rather than the polls’ misses; the dots are the polls themselves. This
        term’s line is the polls’ current estimate. The leaders’ lines are the
        {" "}{xref("leadership", "past cycles", "leadership model’s")} estimates, the same lines the
        leadership charts draw: each person’s line starts at their first poll and ends at their
        last, and a term that changed leader draws each person apart.</> : <>Past terms are averaged
        month by month the way this term is.</>} A month with no poll is filled in from the months
        either side, dashed on a drawn term. A vote line’s dotted start runs from the election’s
        count to the term’s first poll, and its dotted end from the final poll to the next
        election’s count.</span>
        <span className="info-p"><b>The measures.</b> Two-party preferred is implied from each
        poll’s primary votes, through the
        {" "}{xref("last-election-flows", "past cycles", "flows of the election that opened its term")}.
        The primary vote is the governing party’s and the main opposition party’s. The leaders are
        rated by net approval since 1971 and preferred prime minister since 1987, following
        whoever held the office; the earliest terms’ ratings are the Morgan Gallup Poll’s.
        {D.leaderModel ? <> Net approval is on the approval pollsters’ scale. Preferred prime
        minister is the lead among those who chose one of the two, as on the leadership
        charts.</> : <> Favourability ratings are left out.</>} How the final polls have done scores the polls against each
        result (see {xref("how-wrong-are-the-polls", "past cycles", "How accurate are the polls?")}).
        The CSV download holds every poll behind the terms shown.</span></>) },
      entries: [
        { id: "last-election-flows", term: "Last-election flows", body: (
          <>The flow table a term’s implied 2PP is read through: the preferences counted at the
          election that opened the term. From 1987 it&rsquo;s the only table anyone inside the term could
          have used (the earlier ones are reconstructions, below), so each past term sits on the same
          footing as today’s
          {" "}{xref("implied-2pp", "last-election flows", "implied 2PP")}. The sitting term follows
          the rival Labor is doing worse against, as the headline does{onSince ? <>: the Coalition
          until {onSince}, One Nation since</> : null}, and the chart marks the change.
          <span className="info-p"><b>How it&rsquo;s worked out.</b> A poll&rsquo;s two-party figure for
          Labor is its Labor primary vote, plus each other group&rsquo;s primary vote times that
          group&rsquo;s flow to Labor in the term&rsquo;s table, plus a small fixed correction: whatever
          the table leaves between the opening election&rsquo;s own primary votes and its official
          result (Coalition preferences leaking to Labor in three-cornered seats, or the few seats a
          count didn&rsquo;t cover), never more than {lefAnchorMax.toFixed(2)} points. With it, each
          term starts exactly at the official result. A poll that doesn&rsquo;t list a party
          separately reads it at the election&rsquo;s own mix, and one whose shares don&rsquo;t total 100
          is rescaled first.</span>
          <span className="info-p"><b>Where the tables come from.</b> From 2004, the AEC’s count of
          every ballot between Labor and the Coalition, in every seat. For 1996–2001, its official
          statistics, from the seats where the final two were Labor and the Coalition: 142 to 145 of
          the 148 to 150.
          Before 1996 the AEC published no flows by party. Every seat&rsquo;s full distribution
          exists from 1984, and flows by party can be estimated from it (the
          {" "}<a href="/old/flows-explained/">preference flows explainer</a> charts them), but the
          1987–93 polls on file give one combined figure for the minor parties, so each of those
          terms uses the single minor-party flow its opening election&rsquo;s official result
          implies, which reproduces that election exactly. The Morgan Gallup polls of 1943–84
          published no two-party figure at all, so those terms are read through tables fitted to
          the two-party result of the election that opened each term. Each table solves one flow so
          that it reproduces that result: everyone else&rsquo;s to 1954, the DLP&rsquo;s to 1975, the
          Democrats&rsquo; from 1977. The rest are fixed: everyone else at 45%, and the DLP at 27% once
          its vote collapsed. Two are assumptions: the Democrats&rsquo; 50% in the 1975 table, since they
          had never stood, and the DLP&rsquo;s 27% in 1955, the year of the Labor split, whose solved
          value (0.2%) misread 1957–58. With nothing solved, the 1955 table misses its own election by
          1.4 points, so that term starts off its official result. Before 1984 those results are themselves estimates, by the
          Parliamentary Library and Malcolm Mackerras, so these tables are fitted to estimates, not
          counts. And since no one at the time had the flows, they reconstruct what a last-election
          reading would have given, rather than one anyone could have made.</span>
          {lefMean != null ? (
            <span className="info-p"><b>How well it works.</b> Applied to the next election’s
            actual primary votes, each table since 1984 misses the counted 2PP by {lefMean.toFixed(1)} points
            on average. The biggest misses were {lefBigText}.{lefOldMean != null ? <> The older tables
            miss by {lefOldMean.toFixed(1)} on average, but before 1984 the official two-party results are
            themselves estimates, built partly on assumed preference flows, so those misses measure
            agreement with an estimate, not a count, and probably flatter the tables: the 1958–83 ones
            miss by only {lefMidMean != null ? lefMidMean.toFixed(1) : "0.2"}, and the 1955 table&rsquo;s DLP
            flow was chosen with the 1958 result in view. Read their real error as at least the counted
            era&rsquo;s.</> : null}{LPM ? <> Either way the conversion is the smaller error: the final
            polls before 1984 missed the official two-party result by {LPM.tpp.toFixed(1)} points on
            average, almost all of it through their primary votes (Labor&rsquo;s alone missed
            by {LPM.prim.toFixed(1)}).</> : null}</span>
          ) : null}
          {working(lefWork)}</>) },
      ] },
    { id: "s-allpolls", title: "All polls", nav: "All polls",
      lead: { id: "all-polls", body: (
        <>This term’s national polls, newest first, each linked to its source. Its
        views give each poll’s two-party figures, primary votes, leader ratings, national
        direction, issues, and group breakdowns (a party’s vote in one of the poll’s groups minus its
        vote in another). The election-cycle selector opens the primary-vote and two-party record
        for every past term back to 1940, or all past terms together; older rows keep whatever dates,
        samples and source links their record carries.
        <span className="info-p">The current term’s two-party view reads every poll’s primary votes through the
        2025 flows, so the polls compare like for like, with the pollster’s own figure beneath
        where it published one. Those flows carry the same doubt for every poll, so each poll’s
        interval is sampling error alone. A poll’s {xref("poll-lean", "all polls", "lean")} is how
        far it sits from the other polls fielded within three weeks of it, averaged as the headline
        is. Open a row for the poll’s full breakdown, and use
        Download CSV for the polls the table is showing.</span>
        <span className="info-p">Historical implied two-party figures instead use the preference flows
        counted at the election that opened each term.</span></>) },
      entries: [
        { id: "poll-lean", term: "Poll lean", body: (
          <>How far one poll sits from the other polls fielded around the same time, averaged as the
          headline is. It describes that
          poll, not the pollster: sampling luck alone can put a single poll off the pace. A pollster
          whose polls lean the same way again and again is showing its
          {" "}{xref("house-effect", "poll lean", "house effect")}.</>) },
        { id: "aggregate-effect", term: "Aggregate effect", body: (
          <>How much one poll moves the three-week {xref("weighted-aggregate", "aggregate effect", "weighted aggregate")}
          {L.method && L.method.kind === "model" ? <> of the two-party figures; the headline itself comes from the
          model</> : <>, which sets the headline</>}.
          The poll’s breakdown recalculates that aggregate without it: “+0.1 for ALP” means it is a
          tenth of a point higher because this poll is in the window. One line appears for each figure the poll feeds: the published
          two-party figure, the {xref("implied-2pp", "aggregate effect", "implied 2PP")}, and Labor
          v One Nation where the poll asked it. A poll older than 21 days moves nothing now, and
          says so, with what it was worth when published where that can still be worked out. House
          effects are left as measured, since they belong to the pollster, not the poll.</>) },
        { id: "apc-statement", term: "APC statement", body: (
          <>The methodology statement a pollster publishes for each poll under the Australian
          Polling Council’s Code of Conduct: fieldwork dates and method, the raw sample, the
          effective sample (what that sample is worth after weighting), the weighting used, and the
          question order. It is the pollster’s own publication; nothing is lodged with the council.
          A poll’s breakdown links it, and its effective sample sets the poll’s weight in the
          {" "}{xref("weighted-aggregate", "APC statement", "weighted aggregate")}. Newspoll, YouGov,
          Essential, DemosAU, RedBridge/Accent, and Fox & Hedgehog publish one. Where a pollster
          publishes none, the {eff} column shows a dash.</>) },
        { id: "mrp", term: "MRP", body: (
          <>Multilevel regression and post-stratification: a model that estimates each seat
          separately instead of applying one national swing everywhere. Seat figures appear only
          where a pollster built such a model and published the results, and the MRP tag marks
          those polls.</>) },
        { id: "poll-disagreement", term: "Poll disagreement", body: (
          <>Whether the pollsters disagree more than chance explains. No two polls match even when
          opinion hasn’t moved, because each surveys a different sample. The panel compares how far
          the polls actually spread with how far their sample sizes alone would scatter them, and
          the ratio gives one of four verdicts:
          <span className="info-p"><b>{verdict.herd}</b> (under 0.80×): closer together than
          independent samples can be, which suggests pollsters are adjusting towards each
          other.</span>
          <span className="info-p"><b>{verdict.ok}</b> (0.80–1.20×): as close as sampling allows,
          which is what healthy polling looks like.</span>
          <span className="info-p"><b>{verdict.mild}</b> (1.20–1.60×): something real sits on top
          of chance, such as different weighting, different voters reached, or opinion moving at
          different speeds.</span>
          <span className="info-p"><b>{verdict.wide}</b> (1.60× or more): the gap can’t be chance.
          The pollsters aren’t measuring one number with different luck.</span></>) },
        { id: "house-lean", term: "House lean", body: (
          <>Each pollster’s {xref("house-effect", "house lean", "house effect")} traced month by
          month, so a change of method or ownership shows where it happened instead of being
          smeared across its history.{RD ? <> The One Nation–Coalition split view is a pollster’s
          lean on One Nation’s primary vote less its lean on the Coalition’s: how it splits the
          right’s vote.</> : null}</>) },
      ] },
  ];

  /* What the site is and how to follow it. */
  const about = (
    <>
      <p className="info-about-p">auspol tracker is an unofficial aggregator of Australian federal
      political polls. It collects published polls, adjusts each for its pollster’s lean, weights
      them into aggregate estimates. The site runs no polls of its own. It covers how Australians
      intend to vote, and their views on leaders, issues, and the country’s direction.</p>
      <p className="info-about-p"><b>Updates.</b> New polls are added as they are released, mostly
      by automated checks but also manually by me (some guy). Every figure is rebuilt when a new
      poll lands.</p>
      <p className="info-about-p"><b>Following along.</b> The <a className="fb-link" href="/feed.xml">RSS feed</a> lists
      each new poll as it is added, with a link to the pollster’s own release.
      {!window.JUR ? <> The <a className="fb-link" href="/old/changelog/">change log</a> records
      what has moved the two-party preferred estimate, each statistical finding and
      the economic-confidence gauges, entry by entry.</> : null}</p>
      <p className="info-about-p"><b>Feedback.</b> Spot a wrong number or have any other feedback?
      {" "}<a className="fb-link" href="/old/feedback/">Let me know</a>.</p>
      <p className="info-about-p"><b>Archives.</b> Older federal polling archives are kept
      {" "}<a className="fb-link" href="/provenance/">here</a> for safekeeping.</p>
    </>
  );
  /* /vic/ (window.JUR): the same Info tab in Victoria's words. The method
     entries that hold for any electorate are the federal page's own; the
     questions and sections that name the federal election, its flows, its
     archives, or sections /vic/ doesn't have are written for Victoria
     here. Every id the page's links open is kept. */
  if (window.JUR) {
    const J = window.JUR;
    const eYear = ((D.cycles || []).find((c) => c.current) || {}).eDate || "2022";
    const eY = eYear.slice(0, 4), eMonth = D.monthNameFull(Number(eYear.slice(5, 7)) || 11);
    const pct = (v) => (100 * v).toFixed(1) + "%";
    const FL = J.flows;
    const names = (slot) => J.eras[slot].map((e) => e.name);
    const onFirst = (() => {
      const base = (D.aggPrimary || []).find((d) => d.election);
      const f = (D.aggPrimary || []).find((d) => !d.election && d.onp != null);
      return base && f && f.x - base.x > 0.5 ? D.monthNameFull(Number(f.ym.slice(5))) + " " + f.ym.slice(0, 4) : null;
    })();
    const topHouses = Object.keys(houseCounts).sort((a, b) => houseCounts[b] - houseCounts[a]).slice(0, 3);
    const keepMethod = new Set(["house-effect", "monthly-average", "interval", "margin-of-error", "effective-sample", "significance"]);
    const keepAll = new Set(["poll-lean", "aggregate-effect", "mrp", "poll-disagreement", "house-lean"]);
    const fedAll = (sections.find((s) => s.id === "s-allpolls") || { entries: [] }).entries;
    const KAL = !!(L.method && L.method.kind === "kalman");
    const perMonth = (k) => (J.kalman && J.kalman.series[k] ? (J.kalman.series[k].s * Math.sqrt(30)).toFixed(1) : null);
    const vFaqs = [
      KAL ? { id: "what-am-i-looking-at", q: "What am I looking at?", a: (
        <>In the main chart, each dot is one published poll, placed at the midpoint of its
        fieldwork. The line is a smoothed trend through all the polls, adjusted for each
        pollster’s {xref("house-effect", "what am i looking at", "lean")}, with its
        {" "}{xref("interval", "what am i looking at", "95% interval")} shaded around it (see
        {" "}{xref("weighted-aggregate", "what am i looking at", "Smoothed trend")}). Where two
        bands overlap, the polls can’t separate the parties. The figure at the top is the trend’s
        estimate today, where the line ends. Other charts follow the same pattern. A dash (—) in a
        table means the pollster didn’t ask that question.</>) } : faqs.find((f) => f.id === "what-am-i-looking-at"),
      { id: "where-does-data-come-from", q: "Where do the numbers come from?", a: (
        <>From the pollsters: every Victorian voting-intention poll published since the {eMonth}
        {" "}{eY} election, from these {Object.keys(houseCounts).length} houses, most polls first:
        {" "}{sources}. A pollster’s MRP or SMS polls count under its own name. All polls files each
        one with its fieldwork dates, sample size, a link to the release and, where one exists, its
        {" "}{xref("apc-statement", "where does data come from", "APC statement")}.</>) },
      KAL ? { id: "headline-how", q: "How is the headline worked out?", a: (
        <>It is the smoothed trend’s estimate today, from every poll so far, with each pollster’s
        usual lean taken out (see {xref("weighted-aggregate", "how is the headline worked out", "Smoothed trend")}).
        Rather than average the pollsters’ own two-party figures, each worked out a different way,
        the two-party figure reads every poll’s primary votes through one fixed
        {" "}{xref("preference-flows", "how is the headline worked out", "preference table")} (see
        {" "}{xref("implied-2pp", "how is the headline worked out", "Implied 2PP")}). The headline
        follows the rival Labor is doing worse against
        {headFig ? <>: today {headFig.rival}, at {headFig.a.toFixed(1)}–{headFig.b.toFixed(1)}</> : null}.</>) } : faqs.find((f) => f.id === "headline-how"),
      { id: "how-wrong-are-the-polls", q: "How accurate are the polls?", a: (
        <>The {xref("interval", "how accurate are the polls", "95% interval")} says how far chance
        alone could put a figure off: ±{hl.ci.toFixed(1)} points on each party’s share for Labor
        against the Coalition today. Unfortunately, no aggregate can see an error every pollster
        shares, which is why the interval never claims to cover it.</>) },
      { id: "is-this-a-forecast", q: "Is it a forecast? What would it mean in seats?", a: (
        <>No to both. Everything here describes where opinion stands now, from polls already
        published, and final polls have missed past results. Turning a statewide figure into seats
        would assume the swing is the same everywhere. With One Nation near {onp}% of the primary
        vote, that fails in exactly the seats that would decide the election: a large minor party
        wins where its vote is concentrated, and a statewide figure can’t see where that is. Where a
        pollster modelled seats one by one, its poll carries the {xref("mrp", "is it a forecast", "MRP")}
        {" "}tag in All polls.</>) },
      faqs.find((f) => f.id === "why-2pp-headline"),
      KAL ? { id: "newest-poll-not-headline", q: "Why doesn’t the newest poll match the headline?", a: (
        <>Usually neither is wrong. A poll is one pollster’s reading of one week, and chance alone
        can put it off by its {xref("margin-of-error", "newest poll", "margin of error")}, so two
        honest polls of an unchanged electorate will differ too. The headline is a trend through
        every poll after removing each pollster’s
        {" "}{xref("house-effect", "newest poll", "house effect")}, its habit of leaning one way. One
        poll moves it by its weight, not its news value: its
        {" "}{xref("aggregate-effect", "newest poll", "aggregate effect")} shows how much.
        {" "}{xref("poll-disagreement", "newest poll", "Poll disagreement")} tests whether the polls
        differ by more than chance allows.</>) } : faqs.find((f) => f.id === "newest-poll-not-headline"),
      faqs.find((f) => f.id === "more-menu-figures"),
    ].filter(Boolean);
    /* since 2026-11-23 the Victorian page runs on the federal page's model
       (gen-data §2m, §2t); the Kalman entries stay for a build without it */
    const VMOD = !!(L.method && L.method.kind === "model");
    const vMethod = VMOD ? [
      { id: "weighted-aggregate", term: "Model estimate", body: (
        <>How the headline and every line on this page are built, with the same model as the
        federal page. Victoria publishes only a poll or two a month, so rather than average each
        month’s polls, the model draws one line through all of them. It treats opinion as drifting
        from day to day, with some momentum, and each poll as a reading of it, off by its
        pollster’s {xref("house-effect", "model estimate", "lean")} and by chance.
        <span className="info-p"><b>How much a poll counts.</b> Larger samples count for more.
        Where a pollster publishes an {xref("effective-sample", "model estimate", "effective sample")},
        that figure is used. Otherwise the raw sample is discounted by 1.6, roughly what weighting
        costs the pollsters that do publish, and capped at 3,000. A pollster whose polls scatter
        more than their samples imply counts for a little less.</span>
        <span className="info-p"><b>Where it starts.</b> The line opens on the {eY} count, moved by
        how far the final polls have typically missed at federal elections since 2007, so it
        starts where the polls would have been, not where the votes were.</span>
        <span className="info-p"><b>Leaders.</b> On a change of Premier or Opposition Leader the
        line may step at once.</span>
        <span className="info-p"><b>The line and the headline.</b> The line uses every poll, earlier
        and later, so a month’s point can shift a little as later polls come in. The headline is
        the model’s estimate today, and the line ends on it.</span>
        <span className="info-p"><b>Months with no poll.</b> The line carries on through them, and
        its 95% interval widens until the next poll arrives.</span>
        <span className="info-p"><b>Two-party figures.</b> The implied figures are the model’s
        primary votes read through the {eY} election’s preference flows; the pollsters’ published
        figures get a model of their own, built the same way.</span>
        <span className="info-p"><b>One Nation.</b> Victoria’s pollsters counted One Nation among
        others until it surged. Those polls still count: the model reads them as a figure for One
        Nation and others together. The One Nation line starts with the first poll that printed it
        on its own; before that, others includes it.</span>
        {working(<span className="info-p">The model works on each party’s share relative to
          others, on the log scale. Opinion follows a random walk with a damped trend, its daily
          spread fitted party by party; each pollster’s lean drifts slowly, and the regular
          pollsters’ leans sum to zero. A poll reads the line plus its pollster’s lean, with its
          sampling error scaled by that pollster’s fitted noise, plus the rounding of what it
          printed. The settings are averaged over their uncertainty; the line, its 95% interval
          and the change on a month ago come from simulations of the fitted model.</span>)}</>) },
      { id: "house-effect", term: "House effect", body: (
        <>A pollster’s consistent lean relative to the others. The model estimates each pollster’s
        lean alongside the line, from all its polls this term, lets it drift slowly, and takes it
        out; the regular pollsters’ leans average zero, so a miss every pollster shares leaves
        every lean at zero. A pollster with one poll has no lean measured: its poll counts, with
        the doubt about its lean added to its error. Each line gets its own leans, since a
        pollster that leans to Labor on the two-party figure need not on a primary vote.</>) },
      method.find((m) => m.id === "monthly-average"),
      { id: "interval", term: "95% interval", body: (
        <>How far a figure could plausibly be off by chance. For the two-party figure against the
        Coalition today, that’s ±{hl.ci.toFixed(1)} points on each party’s share, and
        ±{(2 * hl.ci).toFixed(1)} on the lead. It is the model’s own interval: it narrows where
        polls come thick and widens through months with none.
        <span className="info-p">Unfortunately, it can’t see an error every poll shares. When the
        whole industry leans one way, the interval has no way to know.</span></>) },
      method.find((m) => m.id === "margin-of-error"),
      { id: "effective-sample", term: "Effective sample", body: (
        <>What a sample is worth once weighting is counted. A pollster’s
        {" "}{xref("apc-statement", "effective sample", "APC statement")} gives one for each poll,
        shown as {eff} beside its sample, and it sets how much the poll counts in the
        {" "}{xref("weighted-aggregate", "effective sample", "model")}.</>) },
      method.find((m) => m.id === "significance"),
      { id: "changes", q: "What are the ▲ and ▼ figures measured against?", a: (
        <>It depends on where they sit.
        <ul className="info-list">
          <li><strong>Beside a current figure:</strong> the model’s move over the past month. It
          counts as a change only when its 95% interval leaves out zero; otherwise the figure says
          “within the margin”.</li>
          <li><strong>On the primary-vote figures:</strong> the change since the {eY} election,
          where the lines on that chart begin.</li>
          <li><strong>In a poll’s breakdown and the poll tables:</strong> the change on that
          pollster’s own previous poll.</li>
        </ul>
        Most say what they are measured against beside them, or when you point at them.</>) },
    ].filter(Boolean) : KAL ? [
      { id: "weighted-aggregate", term: "Smoothed trend", body: (
        <>How the headline and every line on this page are built. Victoria publishes only a poll
        or two a month, so rather than average each month’s polls, the site draws a smoothed trend
        through all of them, with a Kalman smoother. It treats opinion as drifting from day to day,
        and each poll as a reading of it, off by its pollster’s
        {" "}{xref("house-effect", "smoothed trend", "lean")} and by chance.
        <span className="info-p"><b>How much a poll counts.</b> Larger samples count for more.
        Where a pollster publishes an {xref("effective-sample", "smoothed trend", "effective sample")},
        that figure is used. Otherwise the raw sample is discounted by 1.6, roughly what weighting
        costs the pollsters that do publish, and capped at 3,000.</span>
        <span className="info-p"><b>How smooth.</b> How far opinion may drift in a day is the one
        setting, fitted to Victoria’s own polls for each line: about {perMonth("imp")} points a
        month for the two-party figure. On a change of Premier or Opposition Leader the trend may
        step at once.</span>
        <span className="info-p"><b>The line and the headline.</b> The line uses every poll, earlier
        and later, so a month’s point can shift a little as later polls come in. The headline is
        the trend’s estimate today, from the polls published so far, and the line ends on it.</span>
        <span className="info-p"><b>Months with no poll.</b> The trend carries on through them, and
        its 95% interval widens until the next poll arrives.</span>
        <span className="info-p"><b>One exclusion.</b> Roy Morgan’s Victorian polls are all SMS
        polls. They stay in the archive but count towards no figure: SMS polls have a strong
        selection bias.</span>
        <span className="info-p"><b>Why not a monthly average?</b> With one or two polls behind each
        month, a monthly line jumps by a poll’s sampling error alone. A trial on this page’s polls
        found the trend moves half as much from month to month, and predicts each new poll from the
        polls before it as well as the federal page’s three-week average does.</span>
        {working(<>
          <span className="info-p">Opinion μ follows a random walk: μₜ = μₜ₋₁ + ηₜ, with
          ηₜ ~ N(0, s²) a day. A poll on day t reads yᵢ = μₜ + hⱼ + εᵢ, where hⱼ is its pollster’s
          lean and εᵢ ~ N(0, 1.6 × p(1−p) ÷ nᵢ + τ²). s and τ are fitted by maximum likelihood on
          Victoria’s polls, line by line. The leans are estimated with the trend, average zero
          across the polls, and start from a prior worth about one and a half polls sitting on the
          others. A change of leader adds a 2-point standard deviation on its day.</span>
          <span className="info-p">The filter runs a day at a time from the election’s count; the
          line is its Rauch–Tung–Striebel smooth, and the 95% interval 1.96 times its standard
          deviation. The change on a month ago is tested against the posterior uncertainty of the
          trend’s move over those 30 days.</span>
        </>)}</>) },
      { id: "house-effect", term: "House effect", body: (
        <>A pollster’s consistent lean relative to the others. The trend estimates each pollster’s
        lean alongside the line, from all its polls, and takes it out; the leans average zero
        across the polls, so a miss every pollster shares leaves every lean at zero. A lean
        measured from few polls is shrunk toward zero. Each line gets its
        own leans, since a pollster that leans to Labor on the two-party figure need not on a
        primary vote. The Pollster leans page, in the More menu, traces each
        pollster’s lean month by month, measured the federal page’s way.</>) },
      method.find((m) => m.id === "monthly-average"),
      { id: "interval", term: "95% interval", body: (
        <>How far a figure could plausibly be off by chance. For the two-party figure against the
        Coalition today, that’s ±{hl.ci.toFixed(1)} points on each party’s share, and
        ±{(2 * hl.ci).toFixed(1)} on the lead. It is the trend’s own interval: it narrows where
        polls come thick and widens through months with none.
        <span className="info-p">Unfortunately, it can’t see an error every poll shares. When the
        whole industry leans one way, the interval has no way to know.</span></>) },
      method.find((m) => m.id === "margin-of-error"),
      { id: "effective-sample", term: "Effective sample", body: (
        <>What a sample is worth once weighting is counted. A pollster’s
        {" "}{xref("apc-statement", "effective sample", "APC statement")} gives one for each poll,
        shown as {eff} beside its sample, and it sets how much the poll counts in the
        {" "}{xref("weighted-aggregate", "effective sample", "trend")}.</>) },
      method.find((m) => m.id === "significance"),
      { id: "changes", q: "What are the ▲ and ▼ figures measured against?", a: (
        <>It depends on where they sit.
        <ul className="info-list">
          <li><strong>Beside a current figure:</strong> the trend’s move over the past month. It
          counts as a change only when it is larger than its own margin, the 95% interval of that
          move; otherwise the figure says “within the margin”.</li>
          <li><strong>On the primary-vote figures:</strong> the change since the {eY} election,
          where the lines on that chart begin.</li>
          <li><strong>In a poll’s breakdown and the poll tables:</strong> the change on that
          pollster’s own previous poll.</li>
        </ul>
        Most say what they are measured against beside them, or when you point at them.</>) },
    ].filter(Boolean) : [
      { id: "weighted-aggregate", term: "Weighted aggregate", body: (
        <>How the headline and every other current figure are built. It averages the recent polls,
        giving more weight to newer and larger ones, after removing each pollster’s
        {" "}{xref("house-effect", "weighted aggregate", "house effect")}.
        <span className="info-p"><b>Recency.</b> A poll’s weight halves every seven days, and it
        fades out over its third week, leaving the window on day 21. So the figure can move on a day
        with no new poll, as newer polls take over from older ones.</span>
        <span className="info-p"><b>Size.</b> Larger samples count for more. Where a pollster
        publishes an {xref("effective-sample", "weighted aggregate", "effective sample")}, that figure
        is used. Otherwise the raw sample is discounted by 1.6, roughly what weighting costs the
        pollsters that do publish, and capped at 3,000.</span>
        <span className="info-p"><b>Repeat polls.</b> A pollster with several polls in the window
        counts for the square root of their number, so three polls from one pollster count as 1.7,
        not 3.</span>
        <span className="info-p"><b>One exclusion.</b> Roy Morgan’s Victorian polls are all SMS
        polls. They stay in the archive but count towards no aggregate: SMS polls have a strong
        selection bias.</span>
        <span className="info-p"><b>Sparse measures.</b> Victorian pollsters ask about the leaders
        only now and then, so every leader rating and preferred {J.office.alb} use a six-week
        window. There a poll’s weight halves every 14 days.</span>
        <span className="info-p"><b>Monthly lines.</b> Each chart’s line uses the same method
        without the recency weighting: one point per calendar month, from that month’s polls. A few
        measures depart from all this, and their sections say how.</span>
        {working(<>
          <span className="info-p">The headline is Σwᵢxᵢ ÷ Σwᵢ over the polls in the 21-day window,
          where xᵢ is a poll’s figure minus its house effect and wᵢ = nᵢ × 2^(−d/7) × t(d) ÷ √m.</span>
          <span className="info-p"><b>nᵢ</b> is the poll’s sample: its published effective sample
          × 1.6 (the design factor) where the pollster publishes one, otherwise its raw sample capped
          at 3,000, or 1,200 if no sample is given. <b>d</b> is the poll’s age in days, counted from
          its fieldwork midpoint. <b>t(d)</b> is 1 up to day 14, then a half-cosine taper to 0 at day
          21. <b>m</b> is the number of polls that pollster has in the window. The window’s effective
          sample is (Σwᵢ)² ÷ Σwᵢ². If the window is empty, the last monthly point stands in. The
          six-week window doubles every timescale: half-life 14 days, taper from day 28 to day
          42.</span>
          <span className="info-p"><b>Worked example: the Labor primary.</b> Each party’s primary
          is estimated the same way. The five are rescaled only if their total sits more than half
          a point from the plain-average total, so a real shortfall from undecided voters is
          kept.</span>
          {primWork}
          <span className="info-p"><b>Worked example: the published 2PP.</b> A pair published
          with undecided voters still inside it is rebased to 100 first. A pollster that publishes
          no pair adds no row.</span>
          {tppWork}
        </>)}</>) },
      ...method.filter((m) => keepMethod.has(m.id)),
      { id: "changes", q: "What are the ▲ and ▼ figures measured against?", a: (
        <>It depends on where they sit.
        <ul className="info-list">
          <li><strong>Beside a current figure:</strong> the change on a month ago, from the same
          estimate built from the polls of 30 days earlier. It counts as a change only when it is
          larger than its own margin, which combines both readings’ intervals; otherwise the figure
          says “within the margin”.</li>
          <li><strong>On the primary-vote figures:</strong> the change since the {eY} election,
          where the lines on that chart begin.</li>
          <li><strong>In a poll’s breakdown and the poll tables:</strong> the change on that
          pollster’s own previous poll.</li>
        </ul>
        Most say what they are measured against beside them, or when you point at them.</>) },
    ];
    const vSections = [
      { id: "s-2pp", title: "Two-party preferred", nav: "Two-party",
        lead: { id: "two-party-preferred", body: (
          <>Each party’s share after every other candidate’s preferences have been distributed
          between the final two. It’s the figure that decides seats. The section shows Labor against
          the Coalition and, where pollsters ask it, against One Nation, and leads with the one
          Labor is doing worse against{onSince ? <>: the Coalition until {onSince}, One Nation
          since</> : null}. Both are {xref("implied-2pp", "two-party preferred", "implied")} from
          each poll’s primary votes, with the pollsters’ own published figures a switch away.
          <span className="info-p"><b>Published figures</b> are averaged as Labor’s share of the
          two. A pair published with undecided voters still inside it is rescaled to 100 first,
          splitting them in proportion, only because a pair on its own gives no basis for splitting
          them any other way.</span></>) },
        entries: [
          { id: "implied-2pp", term: "Implied 2PP", body: (
            <>The site’s main two-party figure, on the hero and the summary. It takes each poll’s
            primary votes and distributes the minor parties’ shares using one fixed
            {" "}{xref("preference-flows", "implied 2PP", "preference table")}: against the
            Coalition, the flows of the {eY} Victorian election. Every pollster allocates
            preferences its own way, so one table for all of them means the figure moves when voters
            do, not when the mix of pollsters changes. It also counts every poll that publishes
            primaries, including those with no two-party figure of their own.
            <span className="info-p">Neither it nor the published figure is the true 2PP.
            {D.synthLatest && D.synth2pp && D.synth2pp.length > 1 ? (
              <> Against the Coalition today, the implied figure reads {D.synthLatest.alp.toFixed(1)}
              {" "}and the published {L.alp2pp.toFixed(1)}. With One Nation on {onp}% of the primary
              vote, five points of doubt about where its preferences go moves the two-party figure
              {" "}{(prim.onp * 0.05).toFixed(1)} points either way.</>
            ) : null}</span>
            {L.onImp ? (
              <span className="info-p">Labor v One Nation uses a different table, the
              {" "}{xref("fp-flows", "implied 2PP", "Labor v One Nation flows")}, because no
              election has ever counted that pairing: {L.onImp.a.toFixed(1)} to Labor,
              {" "}{L.onImp.b.toFixed(1)} to One Nation, ±{onM.toFixed(1)} once doubt about that
              {" "}table is added to the polls’ own margin.</span>
            ) : null}</>) },
          { id: "preference-flows", term: "Preference flows", body: (
            <>How minor-party votes split between the final two candidates once preferences are
            distributed. The {xref("implied-2pp", "preference flows", "implied 2PP")} against the
            Coalition uses the flows of the {eY} Victorian election: Greens {pct(FL.grn)} and all
            others {pct(FL.oth)} to Labor. The Victorian Electoral Commission publishes each
            district’s count but no statewide flow by party, so the site measured them: the
            Greens’ from the districts where Labor and the Coalition were the final two, and the
            others’ set so that the official {eY} primary votes give the official 55.0–45.0 result.
            One Nation won 0.3% in {eY}, too little to measure, so its flow is the 2025 federal
            election’s: {pct(FL.onp)} to Labor.
            <span className="info-p"><b>Are they still flowing that way?</b> The Respondent-allocated
            preference flows page, in the More menu, checks. The pollsters’ own two-party figures come largely from where
            their respondents say their preferences would go, so if those drift from where the
            pollster’s primary votes and the {eY} flows put them, voters may be sending preferences
            differently. The check corrects no other figure.</span></>) },
          { id: "fp-flows", term: "Labor v One Nation flows", body: (
            <>The preference table behind the Labor v One Nation figure. No election has ever
            counted that contest, so the site estimates the table for the federal page from the
            ballots that do exist, and Victoria’s figure borrows it unchanged. Three settings do all the work: Coalition voters give
            {" "}{fpc(FT.lnp)} to Labor (±{fpt(FB.lnp)}), Greens {fpc(FT.grn)} (±{fpt(FB.grn)}) and
            everyone else {fpc(FT.oth)} (±{fpt(FB.oth)}). The rest go to One Nation.
            {L.onImp && prim ? (
              <span className="info-p">On today’s primaries: Labor’s {prim.alp.toFixed(1)}, plus
              {" "}{fpc(FT.lnp)} of the Coalition’s {prim.lnp.toFixed(1)}, {fpc(FT.grn)} of the
              Greens’ {prim.grn.toFixed(1)} and {fpc(FT.oth)} of the others’ {prim.oth.toFixed(1)},
              gives {L.onImp.a.toFixed(1)} to Labor and {L.onImp.b.toFixed(1)} to One Nation. The
              table’s own range, ±{L.onImp.band.toFixed(1)}, adds up the three settings’ ranges. It
              measures doubt about the table, not sampling chance, so the hero adds it to the polls’
              {" "}own margin{L.onImp.cs != null ? <> (±{L.onImp.cs.toFixed(1)})</> : null} as a
              {" "}separate error: ±{onM.toFixed(1)} in all, ±{(2 * onM).toFixed(1)} on the lead.</span>
            ) : null}
            <span className="info-p"><b>Where the numbers come from.</b> The ballots that do exist,
            all federal or from other states: the AEC’s 2025 Senate ballot data, read through the
            2026 lower-house contests where One Nation made the final two, the SA state election and
            the Secret Harbour by-election. The table stays fixed between such evidence and is never
            fitted to current polls.</span></>) },
        ] },
      { id: "s-primary", title: "Primary vote", nav: "Primary vote",
        lead: { id: "primary-vote", body: (
          <>The share of voters who put a party first, before any preferences are distributed.
          {KAL ? <> Each party’s line is a smoothed trend through every poll, with each pollster’s
          lean taken out, built like the two-party trend (see {xref("weighted-aggregate", "primary vote", "Smoothed trend")}).</>
            : <> Each party’s figure is built like the headline, from the last three weeks of polls
          with each pollster’s lean taken out (see {xref("weighted-aggregate", "primary vote", "Weighted aggregate")}).</>}
          {" "}The lines start at the {eY} election result, and the figures beside the chart give the
          change since then.{onFirst ? <> One Nation’s line starts in {onFirst}: until then, the
          polls counted it among others.</> : null}
          <span className="info-p"><b>Why they may not add up to 100.</b> Some pollsters keep
          voters who won’t name a party inside their published shares, so the parties fall short of
          100 by exactly that undecided share. {KAL ? <>Each party’s trend is estimated on its own,
          so the five need not add to exactly 100 either.</> : <>The aggregate keeps the shortfall,
          because it says something real about the electorate: the five parties are rescaled only if
          their total sits more than half a point from the plain average’s.</>} Each poll’s breakdown
          says which approach its pollster used.</span></>) },
        entries: [] },
      { id: "s-latest", title: "Latest and next polls", nav: "Latest polls",
        lead: { id: "latest-polls", body: (
          <>The newest poll from each pollster, and when its next is likely to land. An earlier poll
          leaves the table once a newer one comes out, and All polls keeps every poll this term. If
          a published poll is missing from All polls too, that’s an error: please
          {" "}<a className="fb-link" href="/old/feedback/">report it</a>.</>) },
        entries: [
          { id: "house", term: "House", body: (
            <>A polling company: {topHouses.join(", ")} and the rest. The industry calls them
            houses. A single poll release is often called a wave.</>) },
          { id: "next-polls", term: "Next polls", body: (
            <>When each pollster is likely to publish next, forecast from its own track record. The
            dates are merely estimates.
            <span className="info-p"><b>The date</b> is the house’s last release plus the median of
            its last eight gaps between releases, nudged by up to three days onto the weekday it
            usually publishes. <b>The ±</b> is half the spread of those gaps, leaving out the
            longest and shortest, and widens for releases further out. A house too irregular for a
            date gets a window instead.</span>
            <span className="info-p"><b>Late polls.</b> When a date passes with no poll, the row
            stays and keeps counting, turning red once the whole window has passed. A date gets two
            days of grace for a poll simply running late; a dated slot still unrecorded on the
            third morning is treated as skipped, and the forecast moves on to the house’s next
            plausible date. A window forecast names no one day to break, so it holds its seat until
            the wave is added. The countdown in the tab bar works the same way.</span>
            <span className="info-p">Open a row to check the forecast against the house’s five most
            recent releases.</span></>) },
        ] },
      { id: "s-leaders", title: "Leadership", nav: "Leadership",
        lead: { id: "leadership", body: (
          <>Three questions, each kept apart: who would make the better
          {" "}{xref("preferred-pm", "leadership", J.office.alb)}, how each leader is doing the job
          ({xref("approval", "leadership", "approval")}), and what voters think of each as a person
          ({xref("favourability", "leadership", "favourability")}).
          <span className="info-p"><b>Approval and favourability</b> are monthly averages adjusted
          for each pollster’s lean, as the vote is, except that every poll counts equally, whatever
          its sample: a handful of houses answering the same question is not one pooled sample. A
          pollster that publishes both measures lends its second reading to the other line.</span>
          <span className="info-p"><b>Preferred {J.office.alb}</b> is averaged by sample size with
          no house adjustment. Pollsters leave very different shares uncommitted, so one pollster’s
          figures run high or low for both leaders at once. That is a difference of format, not a
          lean, so levels can’t be compared across pollsters, though gaps and trends can. Two-way
          and three-way questions are never averaged together.</span>
          <span className="info-p"><b>One office, several people.</b> {andList(names("alb"))} have
          led Labor this term, and {andList(names("opp"))} the Liberals. Each leader’s readings are
          kept apart, so a change of leader never reads as a move in one person’s numbers.</span>
          <span className="info-p"><b>The current figures</b> are built like the headline, from the
          last six weeks of polls, since Victorian pollsters ask about the leaders only now and then.
          Each counts only the polls taken since its leader took the job.</span></>) },
        entries: [
          { id: "preferred-pm", term: "Preferred " + J.office.alb, body: (
            <>Who voters say would make the better {J.office.alb}. Pollsters ask it head to head,
            the {J.office.alb} against the {J.office.opp}, and some ask it three-way, with One
            Nation’s leader too. Each format is its own line.</>) },
          { id: "approval", term: "Approval", body: (
            <>A rating of how a leader is doing the job: the share who approve minus the share who
            disapprove, called net approval.</>) },
          { id: "favourability", term: "Favourability", body: (
            <>A rating of the leader as a person: favourable minus unfavourable. A leader can be
            approved of for the job and disliked as a person, so
            {" "}{xref("approval", "favourability", "approval")} and favourability are never averaged
            together.</>) },
        ] },
      { id: "s-allpolls", title: "All polls", nav: "All polls",
        lead: { id: "all-polls", body: (
          <>Every Victorian poll since the {eY} election, newest first, each linked to its source.
          Its views give each poll’s two-party figures, primary votes and leader ratings.
          <span className="info-p">The two-party view reads every poll’s primary votes through the
          {" "}{eY} flows, so the polls compare like for like, with the pollster’s own figure beneath
          where it published one. Those flows carry the same doubt for every poll, so each poll’s
          interval is sampling error alone. A poll’s {xref("poll-lean", "all polls", "lean")} is how
          far it sits from the trend through the other polls. Open a row for the poll’s full breakdown, and use
          Download CSV for the polls the table is showing.</span></>) },
        entries: [
          ...fedAll.filter((e) => keepAll.has(e.id) && e.id !== "mrp" && e.id !== "poll-disagreement" && e.id !== "house-lean" && !(KAL && e.id === "aggregate-effect")),
          ...(KAL ? [{ id: "aggregate-effect", term: "Aggregate effect", body: (
            <>How much one poll moves the headline. The poll’s breakdown reruns the
            {" "}{xref("weighted-aggregate", "aggregate effect", "trend")} without it: “+0.1 for ALP”
            means today’s two-party figure is a tenth of a point higher because this poll is in it.
            Every poll this term counts, the older ones for less. One line appears for each figure the
            poll feeds: the published two-party figure, the
            {" "}{xref("implied-2pp", "aggregate effect", "implied 2PP")}, and Labor v One Nation where
            the poll asked it.</>) }] : []),
          { id: "apc-statement", term: "APC statement", body: (
            <>The methodology statement a pollster publishes for each poll under the Australian
            Polling Council’s Code of Conduct: fieldwork dates and method, the raw sample, the
            effective sample (what that sample is worth after weighting), the weighting used, and
            the question order. It is the pollster’s own publication; nothing is lodged with the
            council. A poll’s breakdown links it, and its effective sample sets the poll’s weight in
            the {xref("weighted-aggregate", "APC statement", "weighted aggregate")}. Where a pollster
            publishes none, the {eff} column shows a dash.</>) },
          ...fedAll.filter((e) => e.id === "mrp" || e.id === "poll-disagreement" || e.id === "house-lean"),
        ] },
    ];
    const vAbout = (
      <>
        <p className="info-about-p">{J.brand} tracker is the Victorian edition of auspol tracker,
        an unofficial aggregator of Victorian state political polls. It collects published polls,
        adjusts each for its pollster’s lean, weights them by recency and sample size, and pools
        them into aggregate estimates. The site runs no polls of its own. It covers how
        Victorians intend to vote at the {J.nextElection.label.replace(/^\w+day /, "")} election,
        and what they think of the leaders.</p>
        <p className="info-about-p"><b>Updates.</b> New polls are added as they are released, and
        every figure is rebuilt when one lands.</p>
        <p className="info-about-p"><b>Feedback.</b> Spot a wrong number or have any other feedback?
        {" "}<a className="fb-link" href="/old/feedback/">Let me know</a>.</p>
        <p className="info-about-p"><b>Federal polling.</b> The federal edition,
        {" "}<a className="fb-link" href="/">auspol tracker</a>, tracks the next Australian federal
        election.</p>
      </>
    );
    const vAll = [
      ...vFaqs, ...vMethod,
      ...vSections.flatMap((s) => [{ ...s.lead, term: s.title, lead: true }, ...s.entries]),
    ];
    return { faqs: vFaqs, method: vMethod, sections: vSections, about: vAbout, all: vAll };
  }

  /* Every entry, for lookup by id (TermPop, the scroll target): a section's
     lead takes the section's title as its name. */
  const all = [
    ...faqs, ...method,
    ...sections.flatMap((s) => [{ ...s.lead, term: s.title, lead: true }, ...s.entries]),
  ];
  return { faqs, method, sections, about, all };
}

/* One question target renders the same back-home affordance either section
   offers it: the way back belongs to the entry that answered, not to the
   section that holds it. */
function InfoBack({ onBack, backLabel }) {
  return (
    <button className="back-to-chart info-back" onClick={onBack}>
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor"
           strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5M11 18l-6-6 6-6" />
      </svg>
      Back to {backLabel || "where you were"}
    </button>
  );
}

/* Entries merged into another keep their old ids working: panels across the
   site open terms by id, and a link that once landed on "Seat projection"
   should now land on the question that absorbed it. The second block is the
   October 2026 regrouping (one explainer per section), which folded six
   questions into the entries that answer them. */
const INFO_ALIAS = {
  "change-arrows": "changes",
  "deltas": "changes",
  "individual-poll": "what-am-i-looking-at",
  "polling-error": "how-wrong-are-the-polls",
  "seat-projection": "is-this-a-forecast",
  "sources": "where-does-data-come-from",
  "lead-interval-double": "interval",
  "chance-consistent": "poll-disagreement",
  "mild-divergence": "poll-disagreement",
  "real-disagreement": "poll-disagreement",
  "dots-past-the-line": "what-am-i-looking-at",
  "headline-moved-no-poll": "weighted-aggregate",
  "polls-disagree": "newest-poll-not-headline",
  "two-party-to-seats": "is-this-a-forecast",
  "poll-without-2pp": "implied-2pp",
  "essential-pair-not-100": "two-party-preferred",
  "primaries-not-100": "primary-vote",
  "next-poll-when": "next-polls",
  "poll-i-saw-not-here": "latest-polls",
  "net-approval": "approval",
  "undecided": "decidedness",
};

function InfoView({ focus, onBack, backLabel }) {
  const { D } = window.AP;
  const { faqs, method, sections, about } = infoTerms(D);
  const target = focus ? (INFO_ALIAS[focus] || focus) : null;
  /* A layout effect, for the reason the archive's restore uses one: the view
     has to be in the DOM before it is tall enough to take the scroll. */
  /* A short entry is centred. A tall one (a section's lead, the issues) is
     brought in at its top instead, clear of the pinned bars, or the reader
     lands mid-paragraph; a lead brings its section heading with it, since
     that heading is its name. */
  React.useLayoutEffect(() => {
    if (!target) return;
    const el = document.getElementById("term-" + target);
    if (!el) return;
    const prev = el.previousElementSibling;
    const head = prev && prev.classList.contains("info-group") ? prev : null;
    const tall = el.getBoundingClientRect().height > window.innerHeight * 0.5;
    (head || el).scrollIntoView({ block: head || tall ? "start" : "center", behavior: "auto" });
  }, [target]);
  /* The index scrolls rather than links: the hash already names the tab
     (#info), so an in-page #anchor would navigate away from it. */
  const jump = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ block: "start", behavior: SM });
  };
  /* The page reads as a short document - About, Questions, the shared
     method, then the panel-by-panel explainers - and its contents list
     names those destinations rather than numbering them (nothing else on
     the site numbers its sections). The list has two shapes: a rail beside
     the text at >=1100px, and a pinned "Contents" disclosure under that.
     probe-info-toc pins rail, disclosure and spy agreeing. */
  const CH = [["info-about", "About"], ["info-faq", "Questions"], ["info-method", "How the figures are built"]];
  const PANELS_ID = "info-sections";
  /* The walk's lit state comes from the same scroll spy as before: the
     heading reading under the pinned furniture owns the lit entry, the
     last one still above a line just under that furniture is current. On
     the rail layout the furniture is just the tab bar; under 1100px the
     disclosure bar's bottom edge is the line. */
  const [on, setOn] = React.useState("info-about");
  const [tocOpen, setToc] = React.useState(false);
  const onLabel = (() => {
    const c = CH.find(([id]) => id === on);
    if (c) return c[1];
    if (on === PANELS_ID) return "The panels";
    const g = sections.find((s) => s.id === on);
    return g ? g.title : null;
  })();
  React.useEffect(() => {
    const els = ["info-about", "info-faq", "info-method", PANELS_ID,
      ...sections.map((g) => g.id)]
      .map((id) => document.getElementById(id)).filter(Boolean);
    if (els.length < 2) return;
    const spy = () => {
      const bar = document.querySelector(".info-toc");
      /* Line clears the jump landing spot: a picked heading rests at each
         rung's scroll-margin-top (64 rail / 104 under the pinned bar, ~80
         tall), and the 26px pad always tops it. */
      const line = (bar && bar.offsetParent ? bar.getBoundingClientRect().bottom : 56) + 26;
      let cur = els[0].id;
      for (const el of els) if (el.getBoundingClientRect().top <= line) cur = el.id;
      setOn((prev) => (prev === cur ? prev : cur));
    };
    spy();
    window.addEventListener("scroll", spy, { passive: true });
    return () => window.removeEventListener("scroll", spy);
  }, []);
  /* Each entry's name is a real heading (h3/h4) so assistive tech can walk
     them, set inline so the definition still runs straight on from it. A
     question keeps its own punctuation; a term gets a full stop. A section's
     lead entry has no name of its own: the section heading above it is its
     name. */
  const entry = (t, H) => (
    <div key={t.id} id={"term-" + t.id} className={"info-term" + (target === t.id ? " lit" : "")}>
      {t.q ? <><H className="info-t">{t.q}</H> </> : t.term ? <><H className="info-t">{t.term + "."}</H> </> : null}
      {t.a || t.body}
      {target === t.id && onBack && <InfoBack onBack={onBack} backLabel={backLabel} />}
    </div>
  );
  /* One contents list, drawn in both shapes: the rail beside the text and
     the phone disclosure's sheet. A chapter or panel entry lights when its
     heading owns the scroll line; "The panels" caption doubles as the
     chapter head's jump and lit entry. A pick closes the sheet. */
  const tocBtn = (id, label, cls) => (
    <button key={id} type="button" className={cls + (on === id ? " on" : "")}
      aria-current={on === id ? "true" : undefined}
      onClick={() => { jump(id); setToc(false); }}>{label}</button>
  );
  const contents = (
    <>
      {CH.map(([id, label]) => tocBtn(id, label, "info-toc-c"))}
      {tocBtn(PANELS_ID, "The panels", "info-toc-g")}
      {sections.map((g) => tocBtn(g.id, g.title, "info-toc-p"))}
    </>
  );
  return (
    <section className="card info">
      {/* the same head every tab opens with: the sans kicker and its meta,
          then the finding as a serif headline and its deck */}
      <div className="rd-eyebrow">
        <h2 className="rd-title">Info</h2>
        <span className="rd-meta">How the site works</span>
      </div>
      <RdHed level={2}
        head={window.AP.PAGE_HEAD.info}
        dek="What things mean, how things are built, how to read them, and their limitations. Each section has its own explainer, and where applicable, the formulas and working are shown for transparency." />
      <div className="info-toc">
        <button type="button" className="info-toc-btn" aria-expanded={tocOpen}
          aria-controls="info-toc-list" onClick={() => setToc((o) => !o)}>
          <span className={"info-toc-caret" + (tocOpen ? " up" : "")} aria-hidden="true">▾</span> Contents
          {onLabel ? <span className="info-toc-on">{onLabel}</span> : null}
        </button>
        {tocOpen && <div className="info-toc-scrim" aria-hidden="true" onClick={() => setToc(false)}></div>}
        {tocOpen && <nav className="info-toc-list" id="info-toc-list" aria-label="On this page">{contents}</nav>}
      </div>
      <div className="info-cols">
        <nav className="info-index" aria-label="On this page">{contents}</nav>
        <div className="info-main">
          <h2 id="info-about" className="card-title info-h">About</h2>
          <div className="info-about">{about}</div>
          <h2 id="info-faq" className="card-title info-h info-h-faq">Questions</h2>
          {faqs.map((f) => entry(f, "h3"))}
          <h2 id="info-method" className="card-title info-h info-h-faq">How the figures are built</h2>
          {method.map((t) => entry(t, "h3"))}
          <h2 id={PANELS_ID} className="card-title info-h info-h-faq">The panels</h2>
          {sections.map((g) => (
            <React.Fragment key={g.id}>
              <h3 id={g.id} className="info-group">{g.title}</h3>
              {entry(g.lead, "h4")}
              {g.entries.map((t) => entry(t, "h4"))}
            </React.Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}

/* A definition where the word is. Tapping an underlined term used to carry
   the reader off to the Info tab mid-page (with a button to come back); for
   most terms the answer is two sentences, so the entry now opens over the
   page, and the full Info page is one step further for whoever wants it. */
function TermPop({ id, onClose, onMore }) {
  const { D } = window.AP;
  const { all } = React.useMemo(() => infoTerms(D), []);
  const key = INFO_ALIAS[id] || id;
  const hit = all.find((t) => t.id === key);
  const boxRef = React.useRef(null);
  React.useEffect(() => {
    const prev = document.activeElement;
    boxRef.current && boxRef.current.focus();
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); prev && prev.focus && prev.focus(); };
  }, [id]);
  // an id Info doesn't carry: fall back to the Info page trip
  React.useEffect(() => { if (!hit) onMore(); }, [hit]);
  if (!hit) return null;
  const head = hit.q || hit.term;
  return ReactDOM.createPortal(
    <div className="term-pop-scrim" onClick={onClose}>
      <div className="term-pop" role="dialog" aria-modal="true" aria-label={head}
           tabIndex={-1} ref={boxRef} onClick={(e) => e.stopPropagation()}>
        <div className="term-pop-head">
          <h2 className="term-pop-t">{head}</h2>
          <button type="button" className="term-pop-x" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="term-pop-body info-term">{hit.a || hit.body}</div>
        <button type="button" className="term-pop-more" onClick={onMore}>
          Read it in Info →
        </button>
      </div>
    </div>, document.body);
}

Object.assign(window, { Tabs, PastCyclesView, AllPollsView, MenuPageView, InfoView, TermPop,
  // shared cell renderers reused by the latest-polls table
  ArchSortTh, ArchImplied, ArchPublished, ArchTpp, ArchLead, ArchApprCell, ArchDirCell, archLeadInfo,
  // issues facet readouts, shared with the redesign's table
  issTopOf, issBestOf, ISS_PARTY_META, ArchIssTop, ArchIssBest,
  // the demographics facet's splits, shared with the redesign's table
  DEM_SPLITS, demGroupsOf, demPairOf,
  // the issues facet's map, shared with the redesign's table
  ISS_MAP, ISS_MAP_LAB, ISS_ALIAS, issOwnOf, issLeadOf });
