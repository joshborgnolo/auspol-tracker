/* Keep the rendered note to three lines. The original node and its interactive
   controls survive; the separate short wording carries the full text on hover. */
const CHART_NOTE_SELECTORS = {
  "/": "#votes-src,#tpp-src,#flow-src,#flow-note",
  "/decidedness/": "#undecided-src,#soft-src,#party-src,#age-src,#party .sp-key,#age .sp-key",
  "/past-cycles/": "section[data-key] .src",
  "/leadership-ratings/": "#ratings-src,#ppm-src,#fav-src",
  "/mood/": "#direction > .wrap > .src,#trust > .wrap > .src,#life > .wrap > .src,#cohesion > .wrap > .src",
  "/issues/": "#priorities > .wrap > .src,#by-group-src,#ownership > .wrap > .src,#ownership-history-src,#over-time-src",
  "/demographics/": "section.chart-panel > .wrap > .foot > .src,#shifts-src",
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

/* innerText is empty under the boot veil, but the caption's layout must be final before it lifts. */
const captionPlain = (el) => (el.innerText || (document.documentElement.classList.contains("wait") ? el.textContent : "")).replace(/\s+/g, " ").trim();
function captionSentences(text) {
  /* a stop ends a sentence only before a space, so 2.5% stays whole */
  const bits = text.match(/\S.*?[.!?]+["”’')]?(?=\s|$)|\S.*$/gu) || [];
  return bits.map(s => s.trim()).filter(Boolean);
}
function captionLines(el) {
  const css = getComputedStyle(el), line = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.5;
  return Math.ceil(el.getBoundingClientRect().height / line - 0.02);
}
function captionSetup(el) {
  const existing = captionStates.get(el);
  if (existing) return existing;
  if (!el.id) el.id = "chart-note-" + (++captionSerial);
  const short = el.cloneNode(false);
  short.removeAttribute("id");
  short.classList.add("caption-short");
  short.hidden = true;
  short.dataset.captionShort = "true";
  const text = document.createElement("span");
  text.className = "caption-summary";
  short.append(text);
  el.after(short);
  const state = { el, short, text, condensed: false, applied: "", fullText: "", resize: null };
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
  const { short, text } = state;
  const rich = state.rich || !!el.querySelector(":scope > a,:scope > button");
  if (!rich && (!short.isConnected || short.previousElementSibling !== el)) el.after(short);
  const shortHadFocus = short.contains(document.activeElement);
  if (captionRoute === "/economy/" && innerWidth <= 720) {
    short.hidden = true;
    el.hidden = false;
    state.condensed = false;
    delete el.dataset.condensed;
    state.applied = el.innerHTML;
    return;
  }
  if (rich) {
    /* A page that rewrites its words while they are cut short writes them into the kept nodes, out of
       sight in .caption-retained: those are still the whole note. Anything else is a new one. */
    const cut = !!el.querySelector(":scope > .caption-retained");
    if (!state.fullChildren || el.innerHTML !== state.applied && !(cut && state.fullChildren.every(child => el.contains(child)))) state.fullChildren = [...el.childNodes];
    /* Keep the author's actual link and button nodes and their listeners.
       Non-interactive source text alone is hidden when it is too long. */
    el.replaceChildren(...state.fullChildren);
  }
  el.hidden = false;
  const full = captionPlain(el), fullLines = captionLines(el);
  state.fullText = full;
  if (full) {
    el.dataset.fullNote = full;
    el.title = full;
  } else {
    delete el.dataset.fullNote;
    el.removeAttribute("title");
  }
  short.hidden = true;
  state.condensed = false;
  delete el.dataset.condensed;
  if (!full || fullLines <= 3 || !el.getClientRects().length) {
    el.hidden = false;
    if (shortHadFocus && el.getClientRects().length) {
      el.tabIndex = -1;
      el.focus({ preventScroll: true });
    }
    state.rich = rich;
    state.applied = el.innerHTML;
    return;
  }
  for (const candidate of captionCandidates(el, full)) {
    text.textContent = candidate;
    let controls = [];
    if (rich) {
      const whole = document.createElement("span");
      whole.hidden = true;
      whole.className = "caption-retained";
      const retained = state.fullChildren.filter(child => child.nodeType !== 1 || !child.matches("a,button"));
      whole.append(...retained);
      controls = state.fullChildren.filter(child => child.nodeType === 1 && child.matches("a,button")).flatMap(control => {
        if (!control.classList.contains("q-open")) return [document.createTextNode(" "), control];
        const label = document.createElement("span");
        label.textContent = " Questions: ";
        return [label, control];
      });
      el.replaceChildren(short, ...controls, whole);
    } else {
      short.hidden = false;
      el.hidden = true;
    }
    short.hidden = false;
    if (captionLines(rich ? el : short) <= 3) {
      state.rich = rich;
      state.condensed = true;
      el.dataset.condensed = "true";
      short.dataset.fullNote = full;
      short.title = full;
      el.title = full;
      state.applied = el.innerHTML;
      return;
    }
  }
  text.textContent = "About the figures shown.";
  state.rich = rich;
  short.hidden = false;
  el.hidden = !rich;
  state.condensed = true;
  el.dataset.condensed = "true";
  short.dataset.fullNote = full;
  short.title = full;
  state.applied = el.innerHTML;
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
        if (node.nodeType !== 1 || node.matches(".caption-short")) continue;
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
