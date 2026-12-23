/* The replay button's run (demographics and the Issues tiles; built into each page as REPLAYJS). It finds its
   button and month in the nearest chart panel or, failing that, the section. */
/* ---------- the replay: every chart's figures run month by month from polling day, then settle on today's ---------- */
/* targets: [{p, v, ci}], arrays the chart reads and this writes in place; redraw repaints; before/after bracket a run */
/* a chart whose reading follows the month sets fig._month: called with each new month's frame, and with null at the end */
/* while a replay runs the axis follows the figures on show, and glides back to the static chart's as it ends */
const liveTop=(fig,s)=>{if(!fig._hi||!fig.classList.contains('rpl-on'))return s;const h=Math.max(10,fig._hi()+3);return h+(s-h)*(fig._k||0)};
const liveStart=(fig,s)=>{if(!fig._lo||!fig.classList.contains('rpl-on'))return s;const l=Math.max(0,fig._lo()-2);return l+(s-l)*(fig._k||0)};
function replayInit(fig,frames,targets,redraw,before,after){
  const root=fig.closest('.chart-panel,.sec'),btn=$('.rp-d',root),date=$('.rp-date',root);
  if(!btn||!frames||frames.length<2)return;
  fig._hi=()=>Math.max(...targets.flatMap(t=>t.v.map((v,i)=>v+t.ci[i])));fig._lo=()=>Math.min(...targets.flatMap(t=>t.v.map((v,i)=>v-t.ci[i])));
  const txt=$('.rp-t',btn),idle=txt.textContent;
  const orig=targets.map(t=>({v:t.v.slice(),ci:t.ci.slice()})),MS=reduce?40:420,N=frames.length-1,ease=u=>u<.5?2*u*u:1-Math.pow(-2*u+2,2)/2;
  let raf=0,on=false,month=-1;
  const label=fi=>{const f=frames[Math.min(N,Math.round(fi))];return MON[+f.ym.slice(5)-1]+' '+f.ym.slice(0,4)};
  const put=fi=>{const a=Math.min(N,Math.floor(fi)),b=Math.min(N,a+1),u=fi-a;
    targets.forEach(t=>t.v.forEach((_,i)=>{t.v[i]=frames[a].v[t.p][i]+(frames[b].v[t.p][i]-frames[a].v[t.p][i])*u;t.ci[i]=frames[a].ci[t.p][i]+(frames[b].ci[t.p][i]-frames[a].ci[t.p][i])*u}));
    date.textContent=label(fi);const m=Math.min(N,Math.round(fi));if(m!==month){month=m;if(fig._month)fig._month(m)}redraw()};
  const finish=()=>{cancelAnimationFrame(raf);on=false;fig.classList.remove('rpl-on');btn.setAttribute('aria-pressed','false');txt.textContent=idle;
    targets.forEach((t,k)=>{t.v.splice(0,t.v.length,...orig[k].v);t.ci.splice(0,t.ci.length,...orig[k].ci)});
    date.textContent='';month=-1;if(fig._month)fig._month(null);after();redraw()};
  /* stopping glides back to today's figures rather than snapping */
  const stop=()=>{cancelAnimationFrame(raf);if(reduce)return finish();
    const from=targets.map(t=>({v:t.v.slice(),ci:t.ci.slice()}));let t0=null;
    const f=ts=>{if(t0===null)t0=ts;const u=Math.min(1,(ts-t0)/500),e=ease(u);fig._k=e;
      targets.forEach((t,k)=>t.v.forEach((_,i)=>{t.v[i]=from[k].v[i]+(orig[k].v[i]-from[k].v[i])*e;t.ci[i]=from[k].ci[i]+(orig[k].ci[i]-from[k].ci[i])*e}));redraw();
      u<1?raf=requestAnimationFrame(f):finish()};
    raf=requestAnimationFrame(f)};
  btn.addEventListener('click',()=>{
    if(on){on=false;stop();return}
    on=true;fig._k=0;fig.classList.add('rpl-on');btn.setAttribute('aria-pressed','true');txt.textContent='Stop the replay';before();
    const T=N*MS;let t0=null;
    const step=ts=>{if(!on)return;if(t0===null)t0=ts;const u=Math.min(1,(ts-t0)/T);put(u*N);
      if(u<1)raf=requestAnimationFrame(step);else{raf=setTimeout(()=>{if(on){on=false;stop()}},900)}};
    raf=requestAnimationFrame(step)});
}
