/* What matters to whom (issue-groups.mjs writes its figures and words): a row an issue, a dot a group, a tick
   for all voters, and a bar across the widest gap that passes its test. One scale for every view, so a dot's
   place means the same share whichever groups are on show. One issue is always picked out, and the key above
   the rows reads its figures: point at, tap or arrow to another. */
{
  const view=JSON.parse($('#issue-data').textContent).whom,svg=$('#by-group-svg');
  if(view&&svg){
    const NS='http://www.w3.org/2000/svg',fig=$('#by-group-fig'),key=$('#by-group-key'),pick=$('#by-group-pick');
    const top=Math.ceil(Math.max(...view.sets.flatMap(s=>s.rows.flatMap(r=>[...r.v,r.all])))/10)*10;
    const el=(tag,cls,to)=>{const e=document.createElementNS(NS,tag);if(cls)e.setAttribute('class',cls);to.appendChild(e);return e};
    const at=(e,o)=>{for(const k in o)e.setAttribute(k,o[k])};
    const f1=v=>v.toFixed(1)+'%';
    let set=view.sets[0],on=set.open,W=0,H=0;
    const axis=el('g','',svg),rows=new Map();
    const rowOf=id=>{
      if(rows.has(id))return rows.get(id);
      const g=el('g','wg-row',svg),r={g,hit:el('rect','hit',g),rail:el('line','rail',g),name:el('text','nmv',g),join:el('line','join',g),whole:el('line','whole',g),
        dots:[0,1,2,3].map(()=>el('circle','dot',g)),ends:[0,1].map(()=>el('text','end',g))};
      g.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')show(id)});
      g.addEventListener('click',()=>show(id));
      rows.set(id,r);return r;
    };
    const readKey=()=>{
      const r=set.rows.find(q=>q.id===on);
      key.innerHTML=`<div><b>${r.name}</b><span><i class="all"></i>All voters <strong>${f1(r.all)}</strong></span></div>`+set.groups.map((g,i)=>`<span><i style="--c:var(${g.colour})"></i>${g.name}<strong>${f1(r.v[i])}</strong></span>`).join('');
    };
    const show=id=>{if(id===on)return;on=id;readKey();for(const[k,r]of rows)r.g.classList.toggle('on',k===on)};
    const draw=()=>{
      const b=fig.getBoundingClientRect();W=b.width;H=b.height;if(!W||!H)return;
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
    const swap=()=>{
      set=view.sets.find(s=>s.id===pick.value);on=set.open;
      $('#by-group-heading').textContent=set.head;$('#by-group-src').textContent=set.note;$('#by-group-table').innerHTML=set.table;
      readKey();draw();
    };
    filterSelect({select:pick,label:'Compare voters by'});
    pick.addEventListener('change',swap);
    svg.addEventListener('keydown',e=>{
      const step=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;if(!step)return;e.preventDefault();
      const n=set.rows.findIndex(r=>r.id===on)+step;if(set.rows[n])show(set.rows[n].id);
    });
    readKey();draw();
    new ResizeObserver(()=>{const b=fig.getBoundingClientRect();if(Math.abs(b.width-W)>.5||Math.abs(b.height-H)>.5)draw()}).observe(fig);
  }
}
