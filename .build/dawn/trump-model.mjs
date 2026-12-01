// Donald Trump's net favourability (favourable less unfavourable, in points),
// built as immigration-model.mjs is: a Gaussian random walk with a constant
// lean for each pollster, integrated over a grid of three settings (how fast
// opinion moves, how far pollsters differ, noise beyond sampling error), each
// point weighted by how well it explains the readings. Dawn Public Opinion
// only. It reads the readings of the site's own Trump tracker block
// (public-opinion.mjs, "trump-us"), so a new reading there reaches it.
//
// No pollster here is a benchmark, so the line is on the terms of an average:
// that of the three pollsters that offer a middle answer. Tested on the 17
// readings to 23 November 2026, today's figure was:
//   -52  on the average of all four pollsters, and 5 points lower without
//        Essential's single reading;
//   -58  on SEC Newgate's terms, -60 on RedBridge's: one pollster sets it;
//   -56  on the three's average, which Essential moves by under half a point.
// Essential offers no middle answer. Its reading still counts, with a lean of
// its own, but does not define the line. The three are named here and not read
// from the data, so a pollster new to the question cannot move the terms.
//
// Net is modelled in points, not on log odds: the readings sit between -59 and
// -34, far from either bound. A pollster's lean is constant, wording and all
// (SEC Newgate asks how people feel, the rest whether they view him
// favourably); with one pollster asking about feelings, a wording effect could
// not be told apart from that pollster's own.
import {accuracyNote,cdf} from './immigration-model.mjs';

export const ANCHOR=['freshwater','redbridge','secnewgate'];
const HOUSE={freshwater:'Freshwater',redbridge:'RedBridge',secnewgate:'SEC Newgate',essential:'Essential'};
const houseName=h=>HOUSE[h]||h;
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const WEEK=7/365.25;
const yearOf=iso=>Number(iso.slice(0,4))+(Date.parse(iso.slice(0,10))-Date.UTC(+iso.slice(0,4),0,1))/31557600000;

function observations(block){
  return block.panels.flatMap(p=>p.points.filter(q=>q.se>0).map(q=>({x:q.x,v:q.v,a:q.a,b:q.b,se:q.se,house:p.house,
    available:q.pub?yearOf(q.pub):q.x+.04,field:q.field,n:q.n,url:q.url,rk:q.rk||null,fk:q.fk||null,wave:q.wave}))).sort((a,b)=>a.x-b.x);
}

// the grid, each setting roughly log-spaced and every point equally likely beforehand (all in points of net)
export const SETTINGS={
  speed:[3,5,8,12,17,24,34,48],     // sd of the walk over a year
  offset:[2,4,6,9,13,18,25],        // sd of a pollster's lean
  extra:[.5,1,2,3,4.5,6,9],         // sd of a reading's noise beyond its sampling error
};
const GRID=SETTINGS.speed.flatMap(speed=>SETTINGS.offset.flatMap(offset=>SETTINGS.extra.map(extra=>({speed,offset,extra}))));
// the level before any reading: wide enough to leave it to the readings
const PRIOR={mean:-50,sd:30};
// the share with a view either way (favourable plus unfavourable) starts wide too
const PRIOR_SHARE={mean:80,sd:30};

// how much of each pollster's lean a target carries: its own, or the line's third of each of the three
const leans=r=>r.house?{[r.house]:1}:Object.fromEntries(ANCHOR.map(h=>[h,1/ANCHOR.length]));
const shared=(a,b)=>{const A=leans(a),B=leans(b);return Object.keys(A).reduce((s,k)=>s+A[k]*(B[k]||0),0)};

function fit(rows,key='v',prior=PRIOR){
  const base=Math.min(...rows.map(r=>r.x))-.5;
  const settings=GRID.map(({speed,offset,extra})=>{
    const cov=(a,b)=>prior.sd**2+speed**2*Math.max(0,Math.min(a.x,b.x)-base)+offset**2*shared(a,b);
    const noise=r=>(r.sd??r.se)**2+extra**2;
    const L=[],z=[];
    let score=0;
    for(const [i,r] of rows.entries()){
      const row=[];
      for(let j=0;j<i;j++){
        let cross=cov(r,rows[j]);
        for(let k=0;k<j;k++)cross-=row[k]*L[j][k];
        row.push(cross/L[j][j]);
      }
      const sd=Math.sqrt(cov(r,r)+noise(r)-dot(row,row));
      const residual=(r[key]-prior.mean-dot(row,z))/sd;
      score-=Math.log(sd)+residual**2/2;
      row.push(sd);L.push(row);z.push(residual);
    }
    function predict(target){
      const cross=[];
      for(const [i,r] of rows.entries()){
        let v=cov(target,r);
        for(let j=0;j<i;j++)v-=L[i][j]*cross[j];
        cross.push(v/L[i][i]);
      }
      return {mu:prior.mean+dot(cross,z),sd:Math.sqrt(cov(target,target)-dot(cross,cross)+(target.se?noise(target):0))};
    }
    return {score,predict};
  });
  const max=Math.max(...settings.map(s=>s.score));
  const kept=settings.filter(s=>s.score-max>-14);
  const weights=kept.map(s=>Math.exp(s.score-max)),total=weights.reduce((a,b)=>a+b);
  return target=>{
    const mix=kept.map(s=>s.predict(target));
    function quantile(prob){
      let lo=-200,hi=200;
      for(let i=0;i<32;i++){
        const mid=(lo+hi)/2;
        if(dot(weights,mix.map(p=>cdf((mid-p.mu)/p.sd)))/total<prob)lo=mid;else hi=mid;
      }
      return +((lo+hi)/2).toFixed(2);
    }
    return {v:quantile(.5),lo:quantile(.025),hi:quantile(.975)};
  };
}

/* each reading predicted from the ones published before it, beside that pollster's own last figure.
   `t` is the paired difference in misses over its standard error */
function accuracy(rows){
  const cases=[];
  for(const r of rows){
    const prior=rows.filter(q=>q.available<r.x);
    const last=prior.filter(q=>q.house===r.house).at(-1);
    if(prior.length<3||!last)continue;
    cases.push({model:Math.abs(r.v-fit(prior)(r).v),last:Math.abs(r.v-last.v)});
  }
  const n=cases.length,mean=k=>cases.reduce((s,c)=>s+c[k],0)/n,gap=cases.map(c=>c.model-c.last),m=gap.reduce((a,b)=>a+b,0)/n;
  const se=n>1?Math.sqrt(gap.reduce((s,v)=>s+(v-m)**2,0)/(n-1)/n):0;
  return {n,model:n?+mean('model').toFixed(2):0,last:n?+mean('last').toFixed(2):0,t:se?+(m/se).toFixed(2):0};
}
const signed=v=>(+v.toFixed(1)>0?'+':+v.toFixed(1)<0?'−':'')+Math.abs(v).toFixed(1);
/* the pollster today's figure leans on most: what it would be without each one in turn */
export function leanNote({all,without}){
  const [house,v]=Object.entries(without).sort((a,b)=>Math.abs(b[1]-all)-Math.abs(a[1]-all))[0];
  if(Math.abs(v-all)<1)return 'Leaving out any one pollster moves today’s figure by less than a point.';
  return `Today’s figure leans most on ${houseName(house)}: without its readings it would be ${signed(v)}, not ${signed(all)}.`;
}

export function trumpModel(block){
  const rows=observations(block);
  // the line needs all three that define its terms
  if(!ANCHOR.every(h=>rows.some(r=>r.house===h)))return null;
  const estimate=fit(rows);
  const first=rows[0].x,last=rows.at(-1).x;
  // weekly, counted back from the newest reading so the line ends on today's
  const weeks=Math.floor((last-first)/WEEK);
  const times=[...Array.from({length:weeks+1},(_,i)=>last-(weeks-i)*WEEK)];
  if(times[0]-first>1e-6)times.unshift(first);
  const net=times.map(x=>({x:+x.toFixed(4),...estimate({x})}));
  // The shares: net and the share with a view either way are fitted alike, then split into favourable and
  // unfavourable. A reading's sampling error for that total follows from its net's (same sample, same design effect).
  const view=rows.map(r=>{const t=(r.a+r.b)/100,m=r.v/100;return {...r,t:r.a+r.b,sd:r.se*Math.sqrt(t*(1-t)/Math.max(1e-6,t-m*m))}});
  const total=fit(view,'t',PRIOR_SHARE);
  const half=p=>(p.hi-p.lo)/2;
  const trend=net.map(q=>{
    const t=total({x:q.x}),hn=half(q),ht=half(t),w=Math.sqrt(hn*hn+ht*ht)/2;
    const fav=(t.v+q.v)/2,unf=(t.v-q.v)/2;
    return {...q,fav:{v:+fav.toFixed(2),lo:+(fav-w).toFixed(2),hi:+(fav+w).toFixed(2)},unf:{v:+unf.toFixed(2),lo:+(unf-w).toFixed(2),hi:+(unf+w).toFixed(2)}};
  });
  const today=trend.at(-1);
  const houses=[...new Set(rows.map(r=>r.house))];
  const without=Object.fromEntries(houses.map(h=>[h,fit(rows.filter(r=>r.house!==h))({x:today.x}).v]));
  const check={accuracy:accuracy(rows),lean:{all:today.v,without}};
  return {trend,asOf:rows.at(-1).field.end,anchor:ANCHOR,check,
    notes:[...(check.accuracy.n>=8?[accuracyNote(check.accuracy,'pollster')]:[]),leanNote(check.lean)],
    rows:rows.map(({available,se,...r})=>r)};
}
