// Factor the multinomial into fair vs other, then good vs poor among the rest.
// Independent Gaussian random walks on the two logits. Integrate each over
// an equally weighted grid of monthly step sizes and smooth backwards.
// The walks step month by month, so the months between surveys have an
// estimate too (a month with no survey has no data: n = 0). cohesionMonths
// gives every month, cohesionModel the survey months alone.
const logits = Array.from({length:151}, (_,i)=>(i-75)*0.04);
const p = logits.map(x=>1/(1+Math.exp(-x)));
const unit = a => { const s=a.reduce((x,y)=>x+y,0); return a.map(x=>x/s); };
const expWeights = a => unit(a.map(x=>Math.exp(x-Math.max(...a))));
const dot = (a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const month = s=>12*Number(s.slice(0,4))+Number(s.slice(5));

function fit(waves, conditional, speeds){
  const fits=speeds.map(speed=>{
    let prior=p.map(()=>1/p.length), evidence=0;
    const steps=waves.map(([date,g,b,n],i)=>{
      let kernel=null;
      if(i){
        const variance=speed**2*(month(date)-month(waves[i-1][0]));
        kernel=logits.map(x=>unit(logits.map(y=>Math.exp(-0.5*(x-y)**2/variance))));
        prior=p.map((_,j)=>prior.reduce((s,v,k)=>s+v*kernel[k][j],0));
      }
      const yes=n*(conditional?g:100-g-b)/100;
      const no=n*(conditional?b:g+b)/100;
      const ll=p.map(v=>yes*Math.log(v)+no*Math.log1p(-v));
      const peak=Math.max(...ll), lik=ll.map(v=>Math.exp(v-peak));
      const before=evidence, forecast=dot(prior,p);
      evidence+=Math.log(dot(prior,lik))+peak;
      prior=unit(prior.map((v,j)=>v*lik[j]));
      return {kernel,lik,filtered:prior,before,forecast};
    });
    let back=p.map(()=>1);
    for(let i=steps.length-1;i>=0;i--){
      const s=steps[i];s.post=unit(s.filtered.map((v,j)=>v*back[j]));
      if(i){const next=s.lik.map((v,j)=>v*back[j]);back=unit(s.kernel.map(row=>dot(row,next)));}
    }
    return {steps,evidence};
  });
  const weights=expWeights(fits.map(f=>f.evidence));
  return waves.map((_,i)=>({
    forecast:dot(expWeights(fits.map(f=>f.steps[i].before)),fits.map(f=>f.steps[i].forecast)),
    post:p.map((_,j)=>dot(weights,fits.map(f=>f.steps[i].post[j])))
  }));
}

/* the page's figures from the two files: SEC Newgate's waves older than the cached reports
   (data/social-cohesion.json) and the ones extract-secnewgate.mjs reads from them
   (data/sec-social-cohesion.json). A row is [month, good or better, poor or very poor,
   fair as printed or null]. The Scanlon index is extract-scanlon-cohesion.mjs's
   (data/scanlon-cohesion.json). */
export function cohesionData({secEarlier},bank,index){
  const rows=new Map(secEarlier.map(([ym,g,b])=>[ym,[g,b]]));
  for(const [ym,w] of Object.entries(bank.waves))rows.set(ym,[w.good,w.poor]);
  return {scanlonSource:index.source,scanlonDecline:index.decline,domains:index.domains,scanlon:index.scanlon,secSource:bank.source,sec:[...rows].sort(([a],[b])=>a<b?-1:1).map(([ym,[g,b]])=>[ym,g,b,bank.fair[ym]??null])};
}

const monthName=k=>`${Math.floor((k-1)/12)}-${String((k-1)%12+1).padStart(2,'0')}`;

export function cohesionMonths(waves,speeds=[0.04,0.09,0.18,0.36]){
  const at=new Map(waves.map(w=>[month(w[0]),w])),all=[];
  for(let k=month(waves[0][0]);k<=month(waves.at(-1)[0]);k++)all.push(at.get(k)||[monthName(k),50,0,0]);
  const fair=fit(all,false,speeds), balance=fit(all,true,speeds);
  return all.map(([date],i)=>{
    // the posterior's mass on a 0.1-point grid, summarised
    const summarize=(share,lowest=0)=>{
      const mass=new Float64Array(2001);let mean=0;
      fair[i].post.forEach((w,j)=>balance[i].post.forEach((z,k)=>{
        const v=share(p[j],p[k]);
        mass[Math.round((v-lowest)*10)]+=w*z;mean+=w*z*v;
      }));
      let sum=0,lo,hi;
      mass.forEach((w,j)=>{sum+=w;if(lo==null&&sum>=0.025)lo=+(j/10+lowest).toFixed(1);if(hi==null&&sum>=0.975)hi=+(j/10+lowest).toFixed(1)});
      return {v:+mean.toFixed(1),lo,hi};
    };
    const wave=at.get(month(date));
    const other=100*(1-fair[i].forecast);
    return {date,...(wave?{g:wave[1],b:wave[2]}:{}),
      good:summarize((f,q)=>100*(1-f)*q),poor:summarize((f,q)=>100*(1-f)*(1-q)),
      // good less poor, on the joint posterior: what the page's head tests
      net:summarize((f,q)=>100*(1-f)*(2*q-1),-100),
      ...(wave?{forecast:[other*balance[i].forecast,other*(1-balance[i].forecast)]}:{})};
  });
}

export const cohesionModel=(waves,speeds)=>cohesionMonths(waves,speeds).filter(r=>r.g!=null);
