// Gaussian random walk on log odds, with constant survey/method offsets.
// Conditioning its joint normal distribution gives both historical smoothing
// and forward prediction. Each fit integrates over a grid of three settings,
// each point weighted by how well it explains the readings: how fast opinion
// moves, how far surveys differ, and the noise in a reading beyond sampling.
// The last two were fixed at 0.25 and 0.07 until 2026-11-29; the readings put
// 0.25 about 12 to 1 behind the best value, and a fixed one can never learn
// from the next side-by-side survey. It is a change of design, not a proven
// gain: predicting each reading from earlier ones, neither does significantly
// better than the other, or than repeating the survey's last figure (the page
// says which, by rule: accuracyNote). Smoother trends (Matern 3/2 and 5/2)
// were tried and predicted the next reading worse than the random walk.
//
// The line is on the terms of Scanlon's current (blended) survey, whose offset
// is zero. Scanlon's two side-by-side surveys are what tie its earlier methods
// to it: telephone with Life in Australia in 2018, Life in Australia with the
// blended sample in 2025 (data/immigration-history.json). Each reading is filed
// under the method that took it, never guessed from its year: until 2026-11-29
// the model took the 2025 Life in Australia figure (50) for a blended one and
// left out both side-by-side pairs.
//
// The Australian Election Study takes the line back to 1990. Of its two
// questions, "the number of migrants allowed into Australia at the present time
// has gone too far" (1990-2022) asks what the others here ask, and enters. The
// other, whether the number "should be reduced or increased" (1996-2025), asks
// about policy, of the same people in the same sitting: counting both would
// count each sample twice. It is handed to the page apart (`policy`), to be
// drawn beside the line and never in it. Paper-first waves (to 2016) and
// online-first ones (from 2019) are separate methods, as Lowy's two are; the
// readings cannot tell that from one method throughout (it moves today's
// figure by 0.01).
import fs from 'node:fs';
import {AES_DATES} from './aes-trends-data.mjs';
const history=JSON.parse(fs.readFileSync(new URL('../../data/immigration-history.json',import.meta.url)));
const pct=z=>100/(1+Math.exp(-z));
const logit=v=>Math.log(v/(100-v));
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const yearOf=iso=>Number(iso.slice(0,4))+(Date.parse(iso.slice(0,10))-Date.UTC(+iso.slice(0,4),0,1))/31557600000;
// Scanlon's methods, keyed as the offsets are
const METHOD={telephone:'telephone',lia:'LiA',blended:'current',panel:'panel'};
/* the Australian Election Study, from the integrated file's weighted shares
   (data/aes-all): [question, the answers counted]. Checked against charts 132
   and 133 of the source report. Fieldwork follows polling day, so a reading
   sits a month after it, where the site's one-off store dates it too */
const AES={source:'https://australianelectionstudy.org/wp-content/uploads/Trends-in-Australian-Political-Opinion-1987-2025.pdf',
  tooFar:['numimmig',['Gone much too far','Gone too far']],reduce:['imginc',[4,5]]};
const DEFF=1.6;   // the site's design effect where a survey prints none
function aesRows([question,answers]){
  const q=JSON.parse(fs.readFileSync(new URL(`../../data/aes-all/${question}.json`,import.meta.url)));
  const at=answers.map(a=>typeof a==='number'?q.codes.indexOf(a):q.names.indexOf(a));
  if(at.includes(-1))throw new Error('immigration: '+question+' has lost an answer');
  return Object.entries(q.waves).map(([year,{all}])=>{
    const v=+at.reduce((s,i)=>s+all.d[i],0).toFixed(1),x=yearOf(AES_DATES[year])+1/12;
    return {x,label:year,v,n:all.n,house:'aes',method:+year<2019?'paper':'online',se:Math.sqrt(DEFF*v*(100-v)/all.n),available:x+.45};
  });
}

// the 2026 report: it first printed the blended 2025 figure and revised the Life in Australia one
const REPORT_2026=yearOf('2026-11-05');

// a reading as it stood at the time: first printed figures, before any revision
const vintage=(q,at)=>q.firstPrinted!=null && at<REPORT_2026 ? {...q,v:q.firstPrinted} : q;

function observations(block){
  const rows=[];
  for(const [house,archive] of Object.entries(history)){
    for(const [year,v,method,extra={}] of archive.rows){
      if(!METHOD[method])throw new Error('immigration: unknown method '+method);
      const scan=house==='scanlon';
      rows.push({x:year+(scan?.5:.25),label:String(year),v,house,method,key:house+'-'+METHOD[method],se:1.8,
        // Annual series provide years, not publication dates. Use conservative
        // availability dates for validation, not for the retrospective fit.
        available:extra.published?yearOf(extra.published):year+(scan?.95:.55),firstPrinted:extra.firstPrinted,direct:true});
    }
  }
  for(const panel of block.panels){
    for(const q of panel.points){
      if(panel.house==='scanlon' && history.scanlon.rows.some(([y])=>y===Math.floor(q.x)))continue;
      const release=q.pub?yearOf(q.pub):q.x+.02;
      rows.push({x:q.x,label:q.wave,v:q.v,house:panel.house,key:panel.house==='scanlon'?'scanlon-current':panel.house,se:q.se||1.8,available:release,direct:panel.fam===0});
    }
  }
  for(const r of aesRows(AES.tooFar))rows.push({...r,key:'aes-'+r.method,direct:true});
  return rows.sort((a,b)=>a.x-b.x);
}

const anchor='scanlon-current';
const baseYear=1990;
// the grid, each setting roughly log-spaced and every point equally likely beforehand (all on log odds)
export const SETTINGS={
  speed:[.08,.12,.18,.24,.32,.40,.55,.75],     // sd of the walk over a year
  offset:[.04,.07,.12,.18,.25,.35],            // sd of a survey method's lean against the anchor
  extra:[.01,.03,.05,.07,.10,.14],             // sd of a reading's noise beyond its sampling error
};
const GRID=SETTINGS.speed.flatMap(speed=>SETTINGS.offset.flatMap(offset=>SETTINGS.extra.map(extra=>({speed,offset,extra}))));
function fit(rows){
  const settings=GRID.map(({speed,offset,extra})=>{
    const cov=(a,b)=>1+speed**2*(Math.min(a.x,b.x)-baseYear)+(a.key===b.key&&a.key!==anchor?offset**2:0);
    const noise=r=>((r.se/(r.v*(1-r.v/100)))**2+extra**2);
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
      const residual=(logit(r.v)-dot(row,z))/sd;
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
      return {mu:dot(cross,z),sd:Math.sqrt(cov(target,target)-dot(cross,cross)+(target.se?noise(target):0))};
    }
    return {score,predict};
  });
  const max=Math.max(...settings.map(s=>s.score));
  // settings carrying under a millionth of the weight add nothing and are not carried
  const kept=settings.filter(s=>s.score-max>-14);
  const weights=kept.map(s=>Math.exp(s.score-max)),total=weights.reduce((a,b)=>a+b);
  return target=>{
    const mix=kept.map(s=>s.predict(target));
    function quantile(prob){
      let lo=-8,hi=8;
      for(let i=0;i<32;i++){
        const mid=(lo+hi)/2;
        if(dot(weights,mix.map(p=>cdf((mid-p.mu)/p.sd)))/total<prob)lo=mid;else hi=mid;
      }
      return +pct((lo+hi)/2).toFixed(2);
    }
    return {v:quantile(.5),lo:quantile(.025),hi:quantile(.975)};
  };
}

// Normal CDF approximation, absolute error below 1e-6.
export const cdf=x=>{
  const a=Math.abs(x),t=1/(1+.2316419*a);
  const tail=Math.exp(-a*a/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return x>=0?1-tail:tail;
};

const HOUSE={aes:'the Australian Election Study',scanlon:'Scanlon',lowy:'Lowy',resolve:'Resolve',secnewgate:'SEC Newgate'};
const houseName=h=>HOUSE[h]||h;
/* each reading predicted from the ones published before it, beside that survey's own last figure.
   `t` is the paired difference in misses over its standard error */
function accuracy(direct){
  const cases=[];
  for(const r of direct.filter(r=>r.available<=r.x+.5)){
    const prior=direct.filter(q=>q.available<r.x && q.x<r.x).map(q=>vintage(q,r.x));
    const last=prior.filter(q=>q.key===r.key||q.house===r.house).at(-1);
    if(prior.length<8||!last)continue;
    const actual=vintage(r,r.x).v;
    cases.push({model:Math.abs(actual-fit(prior)(vintage(r,r.x)).v),last:Math.abs(actual-last.v)});
  }
  const n=cases.length,mean=k=>cases.reduce((s,c)=>s+c[k],0)/n,gap=cases.map(c=>c.model-c.last),m=gap.reduce((a,b)=>a+b,0)/n;
  const se=Math.sqrt(gap.reduce((s,v)=>s+(v-m)**2,0)/(n-1)/n);
  return {n,model:+mean('model').toFixed(2),last:+mean('last').toFixed(2),t:se?+(m/se).toFixed(2):0};
}
export function accuracyNote({n,model,last,t},source='survey'){
  const misses=`missing by ${model.toFixed(1)} points on average against ${last.toFixed(1)}`;
  const lead=`Asked to predict each of ${n} past readings from those published before it, the model`;
  if(t<=-2)return `${lead} came closer than repeating that ${source}’s last figure, ${misses}.`;
  if(t>=2)return `${lead} did worse than repeating that ${source}’s last figure, ${misses}.`;
  return `${lead} did no better or worse than repeating that ${source}’s last figure: ${misses}, not a significant difference.`;
}
/* the survey today's figure leans on most: what it would be without each one in turn */
export function leanNote({all,without}){
  const [house,v]=Object.entries(without).sort((a,b)=>Math.abs(b[1]-all)-Math.abs(a[1]-all))[0];
  if(Math.abs(v-all)<1)return 'Leaving out any one survey moves today’s figure by less than a point.';
  return `Today’s figure leans most on ${houseName(house)}: without its readings it would be ${v.toFixed(1)}%, not ${all.toFixed(1)}%.`;
}

export function immigrationModel(block){
  const all=observations(block),scores=[];
  // targets: readings published in their own cycle (the blended 2025 figure came a year late)
  for(const r of all.filter(r=>r.direct && r.available<=r.x+.5)){
    const target=vintage(r,r.x);
    const prior=all.filter(q=>q.available<r.x && q.x<r.x).map(q=>vintage(q,r.x));
    if(!prior.some(q=>!q.direct))continue;
    const last=prior.filter(q=>q.house===r.house).at(-1);
    const direct=fit(prior.filter(q=>q.direct))(target),expanded=fit(prior)(target);
    scores.push({label:r.label,house:r.house,v:target.v,direct,expanded,last:last?.v??null});
  }
  const error=(cases,k)=>cases.reduce((s,r)=>s+Math.abs(r.v-r[k].v),0);
  const coverage=k=>scores.filter(r=>r.v>=r[k].lo&&r.v<=r[k].hi).length;
  // Keep policy questions only if their gain also holds for repeat surveys,
  // where the prior observation identifies the survey's own level.
  const repeat=scores.filter(r=>r.last!=null);
  const improves=cases=>cases.length>0 && error(cases,'expanded')<error(cases,'direct');
  const pooled=scores.length>=5 && improves(scores) && improves(repeat) && coverage('expanded')>=coverage('direct');
  const rows=all.filter(r=>pooled||r.direct),estimate=fit(rows);
  const first=rows[0].x,last=rows.at(-1).x;
  const times=[...new Set([...rows.map(r=>r.x),...Array.from({length:Math.floor((last-first)*12)},(_,i)=>first+(i+1)/12)])].sort((a,b)=>a-b);
  const trend=times.map(x=>({x,...estimate({x,key:anchor})}));
  const today=trend.at(-1);
  const without=Object.fromEntries([...new Set(rows.map(r=>r.house))].map(h=>[h,fit(rows.filter(r=>r.house!==h))({x:today.x,key:anchor}).v]));
  const check={accuracy:accuracy(all.filter(r=>r.direct)),lean:{all:today.v,without}};
  return {trend,check,notes:[accuracyNote(check.accuracy),leanNote(check.lean)],rows:rows.map(({x,label,v,house,key,method})=>({x,label,v,house,key,...(method?{method}:{})})),
    policy:aesRows(AES.reduce).map(({x,label,v,house})=>({x,label,v,house,key:'aes-reduce'})),pooled,scores,
    sources:{...Object.fromEntries(Object.entries(history).map(([k,v])=>[k,v.source])),aes:AES.source}};
}
