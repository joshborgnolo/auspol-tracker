/* Keep the rendered note to three closed lines. The author retains the original
   node (and its IDs, controls and live updates); a sibling shows the short text. */
const CHART_NOTE_SELECTORS = {
  "/": "#votes-src,#tpp-src,#flow-src,#flow-note",
  "/decidedness/": "#undecided-src,#soft-src,#party-src,#age-src,#party .sp-key,#age .sp-key",
  "/past-cycles/": "section[data-key] .src",
  "/leadership-ratings/": "#ratings-src,#ppm-src,#fav-src",
  "/mood/": "#direction > .wrap > .src,#trust > .wrap > .src,#life > .wrap > .src,#cohesion > .wrap > .src",
  "/issues/": "#priorities > .wrap > .src,#ownership > .wrap > .src,#ownership-history-src,#over-time-src",
  "/demographics/": "section.chart-panel > .wrap > .src:not(.st-key),#shifts-src",
  "/aes-trends/": "section[data-sec=aes] .src",
  "/poll-disagreement/": "#split-src,#spread-src,#leans-src",
  "/polls-vs-results/": "#elections-src",
  "/vote-switching/": "#sw-note,#flows > .src,#on-src,#kept-src,#gone-src",
  "/preference-flows/": "#over-src,#counts-src,#record-src,#drift-src",
  "/economy/": ".ecp > .src",
  "/electoral-map/": "#dm-notes > .lg-note,#dm-notes > .lg-dn",
  "/public-opinion/": ".pubop-tracker > .src,.pubop-tchart > .pubop-note,.pubop-lr > .pubop-note",
};
const captionRoute = location.pathname.replace(/index\.html$/, "").replace(/\/+$/, "") + "/";
const captionSelector = CHART_NOTE_SELECTORS[captionRoute] || ".cf-never";
const captionStates = new WeakMap();
const captionQueue = new Set();
let captionSerial = 0, captionFrame = 0;

const captionPlain = (el) => el.innerText.replace(/\s+/g, " ").trim();
function captionSentences(text) {
  const bits = text.match(/[^.!?]+[.!?]+(?:"|”|’|'|\))?|[^.!?]+$/gu) || [];
  return bits.map(s => s.trim()).filter(Boolean);
}
function captionLines(el) {
  const css = getComputedStyle(el), line = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.5;
  return Math.ceil(el.getBoundingClientRect().height / line - 0.02);
}
function captionButton(text, id) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "caption-toggle";
  b.textContent = text;
  b.setAttribute("aria-controls", id);
  b.setAttribute("aria-expanded", "false");
  return b;
}
function captionSourceFocus(el) {
  el.tabIndex = -1;
  el.focus({ preventScroll: true });
}
function captionSetup(el) {
  const existing = captionStates.get(el);
  if (existing) return existing;
  if (!el.id) el.id = "chart-note-full-" + (++captionSerial);
  const short = el.cloneNode(false);
  short.removeAttribute("id");
  short.removeAttribute("title");
  short.classList.add("caption-short");
  short.hidden = true;
  short.dataset.captionShort = "true";
  const text = document.createElement("span"), more = captionButton("Full note", el.id);
  more.setAttribute("aria-label", "Read the full chart note");
  text.className = "caption-summary";
  short.append(text, document.createTextNode(" "), more);
  const less = captionButton("Less", el.id);
  less.classList.add("caption-less");
  less.hidden = true;
  less.setAttribute("aria-expanded", "true");
  el.after(short);
  short.after(less);
  const state = { el, short, text, more, less, open: false, condensed: false, applied: "", fullText: "", resize: null };
  more.addEventListener("click", () => { state.open = true; fitChartNote(el); less.focus({ preventScroll: true }); });
  less.addEventListener("click", () => {
    state.open = false;
    fitChartNote(el);
    if (state.condensed) more.focus({ preventScroll: true });
    else captionSourceFocus(el);
  });
  if (typeof ResizeObserver !== "undefined") {
    state.resize = new ResizeObserver(() => {
      if (!state.condensed || el.getClientRects().length) queueChartNote(el);
    });
    state.resize.observe(el);
  }
  captionStates.set(el, state);
  return state;
}
function captionCandidates(el, full) {
  const custom = typeof chartNoteCandidates === "function" ? chartNoteCandidates(el) : [];
  const sentences = captionSentences(full), candidates = [...custom];
  for (let i = sentences.length - 1; i >= 1; i--) candidates.push(sentences.slice(0, i).join(" "));
  candidates.push("About the figures shown.");
  return [...new Set(candidates)].filter(s => s && s.length < full.length);
}
function fitChartNote(el) {
  const state = captionStates.get(el);
  if (!state || !el.isConnected) return;
  const { short, text, more, less } = state;
  if (!short.isConnected || short.previousElementSibling !== el) el.after(short);
  if (!less.isConnected || less.previousElementSibling !== short) short.after(less);
  const shortHadFocus = short.contains(document.activeElement);
  state.open = state.open && state.condensed;
  if (captionRoute === "/economy/" && innerWidth <= 720) {
    short.hidden = true;
    less.hidden = true;
    el.hidden = false;
    state.open = false;
    state.condensed = false;
    delete el.dataset.condensed;
    state.applied = el.innerHTML;
    return;
  }
  /* An author may have updated a hidden source since the previous fit. Measure
     it visible again, but retain the reader's deliberately opened full view. */
  el.hidden = false;
  state.applied = el.innerHTML;
  const full = captionPlain(el);
  state.fullText = full;
  if (full) {
    el.dataset.fullNote = full;
    el.title = full;
  } else {
    delete el.dataset.fullNote;
    el.removeAttribute("title");
  }
  if (state.open) {
    short.hidden = true;
    less.hidden = false;
    state.condensed = true;
    el.dataset.condensed = "true";
    return;
  }
  less.hidden = true;
  short.hidden = true;
  state.condensed = false;
  delete el.dataset.condensed;
  if (!full || captionLines(el) <= 3 || !el.getClientRects().length) {
    short.hidden = true;
    el.hidden = false;
    if (shortHadFocus && el.getClientRects().length) captionSourceFocus(el);
    return;
  }
  for (const candidate of captionCandidates(el, full)) {
    text.textContent = candidate;
    short.hidden = false;
    el.hidden = true;
    if (captionLines(short) <= 3) {
      state.condensed = true;
      el.dataset.condensed = "true";
      short.dataset.fullNote = full;
      short.title = full;
      el.title = full;
      return;
    }
  }
  /* The final candidate always fits on one or two lines, but leave no stale
     fragment behind if a caller-supplied summary was itself still too long. */
  text.textContent = "About the figures shown.";
  short.hidden = false;
  el.hidden = true;
  state.condensed = true;
  el.dataset.condensed = "true";
  short.dataset.fullNote = full;
  short.title = full;
}
function queueChartNote(el) {
  if (!captionStates.has(el)) return;
  captionQueue.add(el);
  if (captionFrame) return;
  captionFrame = requestAnimationFrame(() => {
    captionFrame = 0;
    const pending = [...captionQueue];
    captionQueue.clear();
    for (const note of pending) fitChartNote(note);
  });
}
function captionOwner(node) {
  let el = node.nodeType === 1 ? node : node.parentElement;
  while (el) {
    if (captionStates.has(el)) return el;
    el = el.parentElement;
  }
  return null;
}
function registerChartNotes(root = document) {
  for (const el of root.querySelectorAll(captionSelector)) {
    if (el.classList.contains("caption-short") || el.closest("details") || el.closest(".sr") || captionStates.has(el)) continue;
    captionSetup(el);
    queueChartNote(el);
  }
}
function removeChartNote(el) {
  const state = captionStates.get(el);
  if (!state || el.isConnected) return;
  captionQueue.delete(el);
  if (state.resize) state.resize.disconnect();
  if (state.short.isConnected) state.short.remove();
  if (state.less.isConnected) state.less.remove();
  captionStates.delete(el);
}
const captionMutations = new MutationObserver(records => {
  for (const record of records) {
    const owner = captionOwner(record.target);
    if (owner) {
      const state = captionStates.get(owner);
      if (owner.innerHTML !== state.applied) queueChartNote(owner);
    }
    if (record.type === "childList") {
      for (const node of record.addedNodes) {
        if (node.nodeType !== 1 || node.matches(".caption-short,.caption-toggle")) continue;
        if (node.matches(captionSelector)) {
          if (captionStates.has(node)) queueChartNote(node);
          else registerChartNotes(node.parentNode || document);
        } else if (node.querySelector(captionSelector)) registerChartNotes(node);
      }
    }
  }
  for (const record of records) {
    for (const node of record.removedNodes) {
      if (node.nodeType !== 1) continue;
      removeChartNote(node);
      for (const el of node.querySelectorAll(captionSelector)) removeChartNote(el);
    }
  }
});
addEventListener("resize", () => {
  for (const el of document.querySelectorAll(captionSelector)) if (captionStates.has(el)) queueChartNote(el);
});
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => {
  for (const el of document.querySelectorAll(captionSelector)) if (captionStates.has(el)) queueChartNote(el);
});
registerChartNotes();
captionMutations.observe(document.body, { childList: true, subtree: true, characterData: true });
