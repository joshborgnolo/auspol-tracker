/* A time window of its own for each chart, on a page whose charts reach back different distances.
   The shared window code (template.html's "window" block) reads one WIN and one HIST: they are set
   here to a chart's own before it draws, is read, or has its bar pressed. The page declares HIST as
   {terms:[{a:0}]}; lo is the first year the chart has anything for, or a function giving it where that changes with the chart's
   own picker. */
const WINDOWS=[];
let ACTIVE=null;
const useWindow=c=>{WIN=c.win;HIST.terms[0].a=typeof c.lo==='function'?c.lo():c.lo};
const paintWindow=c=>{useWindow(c);if(c.measured){keepSix(c);useWindow(c)}paintWinBars([c.bar]);if(c.measured)fitSix(c);if(c.painted)c.painted(c.bar)};
/* Six months is offered only where they hold FEW_MIN measured figures of one line, at different dates: with
   fewer, all the picture shows is the model or the joins between them. A chart asks for the rule by giving
   measured(w), the most figures any of its lines has in a window as its present view stands */
const FEW_MIN=3;
const isSix=w=>w.kind==='span'&&w.years===.5,sixNow=()=>{const {hi}=REACH();return {kind:'span',years:.5,a:hi-.5,b:hi}};
/* for a chart that draws each figure as a dot: the different dates under one colour */
const dotsOf=scene=>w=>{const was=WIN;WIN=w;const S=scene(false,600),by={};WIN=was;
  for(const d of S.dots)(by[d.color]||=new Set()).add(d.x.toFixed(3));
  return Math.max(0,...Object.values(by).map(s=>s.size))};
/* the bar after the shared code has painted it: no button for a view whose latest six months are too thin;
   and where the button stays, no way from the reader's place to an earlier stretch that is */
const fitSix=c=>{const six=$('[data-w="6"]',c.bar),thin=w=>w&&isSix(w)&&c.measured(w)<FEW_MIN;
  six.hidden=thin(sixNow());if(six.hidden)return;
  if(!isSix(WIN)&&thin(winZoom(WIN,'6')))six.disabled=true;
  $$('.step',c.bar).forEach(s=>{if(thin(winStep(WIN,+s.dataset.d)))s.disabled=true})};
/* a view picked while six months are shown, and too thin for them, opens on the term around them; the six
   months come back with the next view that has them, unless the reader has moved the window since */
const keepSix=c=>{
  if(isSix(c.win)){if(c.measured(c.win)<FEW_MIN){const six=c.win;c.win=winZoom(six,'term');c.six={six,at:c.win}}}
  else if(c.six){if(c.win!==c.six.at)c.six=null;else if(c.measured(c.six.six)>=FEW_MIN){c.win=c.six.six;c.six=null}}};
/* section: the chart's panel; src(): rewrites the note under it; make(use): builds the chart;
   load(), when present, supplies the extra data a historical window needs before it draws; painted(bar), when
   present, has the last word on the bar's buttons; measured(w), when present, holds the chart to the six-month rule */
function windowedChart({section,lo,src,make,load,painted,measured}){
  const c={bar:section.querySelector('[data-win]'),lo,win:{kind:'term',year:CUR.year},src,load,painted,measured};
  c.use=()=>useWindow(c);
  /* capture, so the window is this chart's before the shared bar handler reads it */
  c.bar.parentElement.addEventListener('click',()=>{ACTIVE=c;c.use()},true);
  c.chart=make(c.use);
  WINDOWS.push(c);paintWindow(c);src();
  return c;
}
function setWin(w){const c=ACTIVE;if(!c)return;c.win=w;
  const draw=()=>{paintWindow(c);c.src();c.chart.clear();c.chart.draw()};
  if(c.load&&!inCur(w))c.load().then(draw);else draw()}
