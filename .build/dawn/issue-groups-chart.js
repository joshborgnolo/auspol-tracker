/* What matters to whom, and who each group trusts (issue-groups.mjs writes its figures and words): a row an issue, a dot a group, a tick
   for all voters, and a bar across the widest gap that passes its test. One scale for every view, so a dot's
   place means the same share whichever groups are on show. One issue is always picked out, and the key above
   the rows reads its figures: point at, tap or arrow to another.
   The trust view takes one issue at a time: a block a group, a lane a party, a ring at the party's share of the
   group's vote and a dot at its share of the group's trust, joined where the two differ significantly. */
{
  const {whom:view,trust}=JSON.parse($('#issue-data').textContent),svg=$('#by-group-svg');
  if(view&&svg){
    const NS='http://www.w3.org/2000/svg',fig=$('#by-group-fig'),key=$('#by-group-key'),pick=$('#by-group-pick');
    const top=Math.ceil(Math.max(...view.sets.flatMap(s=>s.rows.flatMap(r=>[...r.v,r.all])))/10)*10;
    const el=(tag,cls,to)=>{const e=document.createElementNS(NS,tag);if(cls)e.setAttribute('class',cls);to.appendChild(e);return e};
    const at=(e,o)=>{for(const k in o)e.setAttribute(k,o[k])};
    const f1=v=>v.toFixed(1)+'%';
    let set=view.sets[0],on=set.open,W=0,H=0;
    /* the trust view: its set and issue; `picked` once the reader has chosen an issue in either view */
    const modes=$('#by-group-view'),onWrap=$('#by-group-on'),issue=$('#by-group-issue'),dek=$('#by-group-dek'),dek0=dek.textContent,aria0=svg.getAttribute('aria-label');
    const topT=trust?Math.ceil(Math.max(...trust.sets.flatMap(s=>s.rows.flatMap(r=>r.v.flat().flatMap(c=>[c[0],c[3]]))))/10)*10:0;
    let mode='top',picked=false,ts=null,tr=null;
    const axis=el('g','',svg),rows=new Map(),lanes=el('g','',svg),names=[0,1,2,3].map(()=>el('text','tg-name',lanes));
    const cells=trust?names.map((_,i)=>trust.parties.map(p=>{const g=el('g','tg-lane',lanes);g.style.setProperty('--c',`var(${p.colour})`);
      return{g,bar:el('line','bar',g),ring:el('circle','ring',g),dot:el('circle','dot',g),vote:el('text','',g),t:el('text','t',g),name:el('text','',g)}})):[];
    const rowOf=id=>{
      if(rows.has(id))return rows.get(id);
      const g=el('g','wg-row',svg),r={g,hit:el('rect','hit',g),rail:el('line','rail',g),name:el('text','nmv',g),join:el('line','join',g),whole:el('line','whole',g),
        dots:[0,1,2,3].map(()=>el('circle','dot',g)),ends:[0,1].map(()=>el('text','end',g))};
      g.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')show(id)});
      g.addEventListener('click',()=>{picked=true;show(id)});
      rows.set(id,r);return r;
    };
    const readKey=()=>{
      const r=set.rows.find(q=>q.id===on);
      key.innerHTML=`<div><b>${r.name}</b><span><i class="all"></i>All voters <strong>${f1(r.all)}</strong></span></div>`+set.groups.map((g,i)=>`<span><i style="--c:var(${g.colour})"></i>${g.name}<strong>${f1(r.v[i])}</strong></span>`).join('');
    };
    const show=id=>{if(id===on)return;on=id;readKey();for(const[k,r]of rows)r.g.classList.toggle('on',k===on)};
    const drawTrust=()=>{
      const wide=W>=700,foot=20,left=wide?300:124,right=wide?60:44,n=ts.groups.length,h=(H-foot)/n,rad=wide?6:5,lane=Math.min(30,(h-(wide?14:6))/4);
      const x=v=>left+(W-left-right)*v/topT;
      axis.replaceChildren();
      for(let t=0;t<=topT;t+=20){
        at(el('line','wg-grid',axis),{x1:x(t),x2:x(t),y1:0,y2:H-foot});
        const l=el('text','',axis);at(l,{x:x(t),y:H-4,'text-anchor':'middle'});l.textContent=t+(t+20>topT?'%':'');
      }
      names.forEach((nm,i)=>{
        const live=i<n;nm.style.display=live?'':'none';for(const c of cells[i])c.g.style.display=live?'':'none';
        if(!live)return;
        const mid=(i+.5)*h;
        at(el('line','wg-grid',axis),{x1:0,x2:W,y1:(i+1)*h,y2:(i+1)*h});
        at(nm,{x:wide?10:0,y:mid+4.5});nm.textContent=ts.groups[i];
        cells[i].forEach((c,k)=>{
          const [t,,,v,sig]=tr.v[i][k],y=mid+(k-1.5)*lane,up=t>=v,a=x(Math.min(t,v)),b=x(Math.max(t,v));
          c.g.setAttribute('class','tg-lane'+(sig?'':' none'));
          at(c.bar,{x1:x(v),x2:x(t),y1:y,y2:y,opacity:sig?1:0});
          at(c.ring,{cx:x(v),cy:y,r:rad-1});at(c.dot,{cx:x(t),cy:y,r:rad});
          at(c.t,{x:up?b+rad+5:a-rad-5,y:y+4.5,'text-anchor':up?'start':'end'});c.t.textContent=f1(t);
          at(c.vote,{x:up?a-rad-5:b+rad+5,y:y+4.5,'text-anchor':up?'end':'start'});c.vote.textContent=f1(v);
          at(c.name,{x:160,y:y+4.5});c.name.textContent=wide?trust.parties[k].name:'';
        });
      });
    };
    const draw=()=>{
      const b=fig.getBoundingClientRect();W=b.width;H=b.height;if(!W||!H)return;
      lanes.style.display=mode==='trust'?'':'none';
      if(mode==='trust'){for(const r of rows.values())r.g.style.display='none';return drawTrust()}
      const wide=W>=700,foot=20,left=wide?270:44,right=wide?110:48,h=(H-foot)/set.rows.length,rad=wide?7:6;
      const x=v=>left+(W-left-right)*v/top;
      axis.replaceChildren();
      for(let t=0;t<=top;t+=20){
        at(el('line','wg-grid',axis),{x1:x(t),x2:x(t),y1:0,y2:H-foot});
        const l=el('text','',axis);at(l,{x:x(t),y:H-4,'text-anchor':'middle'});l.textContent=t+(t+20>top?'%':'');
      }
      for(const[k,r]of rows)r.g.style.display=set.rows.some(q=>q.id===k)?'':'none';
      set.rows.forEach((d,n)=>{
        const r=rowOf(d.id),y0=n*h,y=wide?y0+h/2:y0+h*.5+9;
        r.g.setAttribute('class','wg-row'+(d.join?'':' none')+(d.id===on?' on':''));
        at(r.hit,{x:0,y:y0,width:W,height:h});
        at(r.rail,{x1:0,x2:W,y1:y0+h,y2:y0+h});
        at(r.name,wide?{x:10,y:y+5}:{x:4,y:y-rad-7});r.name.textContent=d.name;
        at(r.whole,{x1:x(d.all),x2:x(d.all),y1:y-rad-3,y2:y+rad+3});
        const j=d.join;
        at(r.join,{x1:x(j?d.v[j[0]]:d.all),x2:x(j?d.v[j[1]]:d.all),y1:y,y2:y,opacity:j?1:0});
        /* dots that would cover each other stand apart, in turn above and below the line */
        const dy=d.v.map(()=>0),by=d.v.map((v,i)=>i).sort((a,b)=>d.v[a]-d.v[b]);
        for(let a=0;a<by.length;){let b=a+1;while(b<by.length&&x(d.v[by[b]])-x(d.v[by[b-1]])<rad*1.3)b++;
          if(b-a>1)for(let q=a;q<b;q++)dy[by[q]]=((q-a)%2?1:-1)*rad*.8;a=b}
        r.dots.forEach((c,i)=>{const g=set.groups[i];at(c,{cx:x(g?d.v[i]:d.all),cy:y+(dy[i]||0),r:rad,opacity:g?1:0});if(g)c.style.setProperty('--c',`var(${g.colour})`)});
        /* the bar's ends carry their figures, outside every dot, and on a wide screen their groups' names */
        const lo=x(Math.min(...d.v)),hi=x(Math.max(...d.v));
        r.ends.forEach((t,e)=>{
          t.replaceChildren();if(!j)return;
          const v=d.v[j[e]],name=set.groups[j[e]].name,fig=document.createElementNS(NS,'tspan');fig.textContent=f1(v);
          at(t,{x:e?hi+rad+6:lo-rad-6,y:y+4.5,'text-anchor':e?'start':'end'});
          if(!wide)t.append(fig);else if(e)t.append(fig,' '+name);else t.append(name+' ',fig);
        });
      });
    };
    const trustKey=()=>{key.innerHTML='<div><span><i class="ring"></i>Vote</span><span><i class="full"></i>Trust on the issue</span></div>'+trust.parties.map(p=>`<span><i style="--c:var(${p.colour})"></i>${p.name}</span>`).join('')};
    const paintTrust=()=>{
      ts=trust.sets.find(s=>s.id===pick.value);tr=ts.rows.find(r=>r.id===(picked?on:ts.open))||ts.rows.find(r=>r.id===ts.open);
      if(issue.options.length!==ts.rows.length||[...issue.options].some((o,i)=>o.value!==ts.rows[i].id))issue.innerHTML=ts.rows.map(r=>`<option value="${r.id}">${r.name.charAt(0).toLowerCase()+r.name.slice(1)}</option>`).join('');
      if(issue.value!==tr.id||issue.dataset.shown!==tr.id){issue.value=tr.id;issue.dataset.shown=tr.id;issue.dispatchEvent(new Event('change'))}
      $('#by-group-heading').textContent=tr.head;$('#by-group-src').textContent=tr.note;
      $('#by-group-table').innerHTML=`<caption>${tr.name}: each party’s share of trust, with its 95% interval, and its share of the vote, among those naming one of the four parties</caption><tr><th>Group</th>${trust.parties.map(p=>`<th>${p.name}, trust</th><th>${p.name}, vote</th>`).join('')}</tr>`
        +ts.groups.map((g,i)=>`<tr><td>${g}</td>${tr.v[i].map(c=>`<td>${f1(c[0])} (${f1(c[1])}–${f1(c[2])})</td><td>${f1(c[3])}</td>`).join('')}</tr>`).join('');
      draw();
    };
    const setMode=m=>{
      if(m===mode)return;mode=m;const t=m==='trust';
      for(const b of modes.children)b.setAttribute('aria-pressed',String(b.dataset.v===m));
      /* parties' own voters have no trust view: each would only be measured against its own party */
      for(const o of pick.options)o.disabled=t&&!trust.sets.some(s=>s.id===o.value);
      onWrap.hidden=!t;key.classList.toggle('trust',t);
      dek.textContent=t?'% of those choosing one of the four parties':dek0;
      svg.setAttribute('aria-label',t?'Each party’s share of trust on the issue against its share of the vote, group by group. Use the up and down arrow keys to change the issue.':aria0);
      if(pick.selectedOptions[0].disabled)pick.value=trust.sets[0].id;
      if(t)trustKey();
      pick.dispatchEvent(new Event('change'));
    };
    const swap=()=>{
      if(mode==='trust')return paintTrust();
      set=view.sets.find(s=>s.id===pick.value);on=picked&&set.rows.some(r=>r.id===on)?on:set.open;
      $('#by-group-heading').textContent=set.head;$('#by-group-src').textContent=set.note;$('#by-group-table').innerHTML=set.table;
      readKey();draw();
    };
    filterSelect({select:pick,label:'Compare voters by'});
    pick.addEventListener('change',swap);
    if(trust){
      modes.hidden=false;filterSelect({select:issue,label:'Issue'});
      issue.addEventListener('change',()=>{if(issue.value===tr.id)return;picked=true;on=issue.value;paintTrust()});
      modes.addEventListener('click',e=>{const b=e.target.closest('button');if(b)setMode(b.dataset.v)});
    }
    svg.addEventListener('keydown',e=>{
      const step=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;if(!step)return;e.preventDefault();picked=true;
      if(mode==='trust'){const q=ts.rows[ts.rows.indexOf(tr)+step];if(q){on=q.id;paintTrust()}return}
      const n=set.rows.findIndex(r=>r.id===on)+step;if(set.rows[n])show(set.rows[n].id);
    });
    readKey();draw();
    new ResizeObserver(()=>{const b=fig.getBoundingClientRect();if(Math.abs(b.width-W)>.5||Math.abs(b.height-H)>.5)draw()}).observe(fig);
  }
}
