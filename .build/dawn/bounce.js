/* the colour at the sky's foot: its bottom colour under the dawn and dusk washes, read by the screen's side, away
   from the sun. The glow's stops are .wash's own. On touch screens body takes this colour, so Safari's bounce
   matches the horizon (bounce.css); theme-color keeps the top colour */
const skyFoot=()=>{
  const v=k=>sky.style.getPropertyValue(k),n=k=>parseFloat(v(k))||0;
  const far=Math.hypot(.45/1.2,(100-n('--sy'))/55);
  const glow=stops=>{for(let i=1;i<stops.length;i++){const [b,q]=stops[i],[a,p]=stops[i-1];if(far<b)return p+(q-p)*(far-a)/(b-a)}return 0};
  return [[[255,150,110],n('--ba1')*.8],[[205,110,125],n('--wa1')*glow([[0,.8],[.32,.36],[.55,.15],[.75,0]])],
      [[255,110,70],n('--ba2')],[[210,80,130],n('--wa2')*glow([[0,1],[.3,.5],[.55,.25],[.8,0]])]]
    .reduce((c,[over,a])=>mixc(c,over,a),v('--h').match(/\d+/g).map(Number));
};
const tintAll=tintTo,touchScreen=matchMedia('(pointer:coarse)');
tintTo=(top)=>{
  tintAll(top);
  const foot=rgb(skyFoot());sky.style.setProperty('--foot',foot);
  if(top&&touchScreen.matches)root.style.backgroundColor=document.body.style.backgroundColor=foot;
};
/* what lies below the screen's foot on a touch screen (bounce.css). The strip runs to 8px under the sun's rim, or
   48px, the least the fade needs. From the sun's centre its rim is .66 of its width and its halo's edge 1.6 (.limb's
   and .halo's insets). pullMax lifts the rim 32px clear of Safari's toolbar, and is as far as the pull goes */
let pullMax=0;
const pageFoot=()=>{
  if(!touchScreen.matches)return;
  const ext=parseFloat(getComputedStyle(hero).getPropertyValue('--ext'))||0,low=parseFloat(sky.style.getPropertyValue('--ty'))||0,d=sun.offsetWidth,off=horizon();
  const copy=Math.max(...$$('.now',hero).map(e=>e.offsetTop+e.offsetHeight));
  const more=Math.max(-ext,Math.ceil(copy-hero.offsetHeight)),strip=Math.max(48,Math.ceil(.66*d+low+8-off-more)),bar=Math.max(0,off-ext);
  pullMax=strip+bar+32;
  root.style.setProperty('--more',more+'px');
  for(const [k,v] of [['--strip',strip],['--solid',Math.min(strip,Math.max(48,-more))],['--cut',1.6*d+low-off-more-strip]])sky.style.setProperty(k,v.toFixed(1)+'px');
  hero.style.setProperty('--deep',pullMax.toFixed(1)+'px');
};
const paintSun=paintCycle;
paintCycle=(f)=>{paintSun(f);pageFoot()};
new ResizeObserver(()=>requestAnimationFrame(pageFoot)).observe(nowEl);

/* the pull. `raw` is how far the finger has gone; what shows eases off towards pullMax. Letting go starts a spring
   with the finger's own speed, so a quick flick still travels before it comes back. The spring is worked out ahead
   and handed over as one animation, which Safari runs apart from the page's script */
{
  const main=$('main'),lifted=()=>[$('#paint'),...$$(':scope>.grain,:scope>.now',hero),...$$('.tsky')];
  const shown=raw=>pullMax*Math.tanh(raw/pullMax),SPRING=9,TOP_SPEED=3200;
  let raw=0,back=null,from=null,moves=[];
  const place=()=>hero.style.setProperty('--lift',shown(raw).toFixed(2)+'px');
  /* a touch part-way through the return takes hold of the page where it is */
  const hold=()=>{
    if(!back)return;
    const y=-parseFloat(getComputedStyle($('#paint')).translate.split(' ')[1])||0;
    raw=pullMax*Math.atanh(Math.min(.995,Math.max(0,y/pullMax)));back.runs.forEach(a=>a.cancel());back=null;place();
  };
  const rest=()=>{raw=0;back=null;hero.style.removeProperty('--lift');root.classList.remove('pulled')};
  const release=()=>{
    const wasPulling=from&&from.on;from=null;
    if(back||raw<=0){if(!back&&wasPulling)rest();return}
    const now=performance.now(),recent=moves.filter(m=>now-m.t<90),a=recent[0],b=recent[recent.length-1];
    const speed=reduce||!a||b.t-a.t<4?0:Math.max(-TOP_SPEED,Math.min(TOP_SPEED,(a.y-b.y)/(b.t-a.t)*1000));
    const x0=raw,at=t=>Math.max(0,(x0+(speed+SPRING*x0)*t)*Math.exp(-SPRING*t));
    let end=1/60;while(end<2&&at(end)>.3)end+=1/60;
    const n=Math.ceil(end*60),frames=[];
    for(let i=0;i<=n;i++)frames.push({translate:`0px ${i<n?(-shown(at(end*i/n))).toFixed(2):0}px`});
    back={runs:lifted().map(el=>el.animate(frames,{duration:reduce?1:end*1000,easing:'linear'}))};
    const mine=back;hero.style.removeProperty('--lift');
    back.runs[0].finished.then(()=>{if(back===mine)rest()},()=>{});
  };
  const room=()=>document.documentElement.scrollHeight-innerHeight-scrollY;
  addEventListener('touchstart',e=>{
    if(e.touches.length>1){release();return}
    hold();
    const t=e.touches[0],box=e.target.closest&&e.target.closest('textarea');
    /* left to Safari: the menu, a zoomed page, a field in use (the keyboard moves the page), a message box with more
       to read, and a page whose copy runs past the screen's foot, until its end */
    const own=touchScreen.matches&&pullMax>0&&!menuOpen&&!(window.visualViewport&&visualViewport.scale>1.01)
      &&!(document.activeElement&&document.activeElement.matches('input,textarea'))&&!(box&&box.scrollHeight>box.clientHeight+3)
      &&room()<=Math.max(0,horizon()-(parseFloat(getComputedStyle(hero).getPropertyValue('--ext'))||0))+1;
    from=own||raw>0?{x:t.clientX,y:t.clientY,raw,on:raw>0}:null;moves=[{y:t.clientY,t:performance.now()}];
  },{passive:true});
  addEventListener('touchmove',e=>{
    if(!from||e.touches.length>1)return;
    const t=e.touches[0],up=from.y-t.clientY;
    if(!from.on){
      /* the first move decides: down the page is the pull; anything else (sideways, pull to refresh) is Safari's */
      if(!e.cancelable||up<0||up<Math.abs(from.x-t.clientX)){from=null;return}
      from.on=true;
    }
    if(e.cancelable)e.preventDefault();
    raw=Math.max(0,from.raw+up);moves.push({y:t.clientY,t:performance.now()});if(moves.length>12)moves.shift();
    if(raw>0)root.classList.add('pulled');
    place();
  },{passive:false});
  for(const k of ['touchend','touchcancel'])addEventListener(k,e=>{if(!e.touches.length)release()},{passive:true});
  for(const k of ['pagehide','blur'])addEventListener(k,release);
  /* the page rests at its top: no offset kept from the last visit, and none left over when the keyboard goes */
  if(touchScreen.matches)try{sessionStorage.removeItem('dawn-scroll:'+location.pathname)}catch(e){}
  addEventListener('focusout',()=>setTimeout(()=>{
    const field=document.activeElement&&document.activeElement.matches('input,textarea');
    if(touchScreen.matches&&!field&&!from&&scrollY>0&&main.offsetHeight<=innerHeight+horizon())scrollTo({top:0,behavior:reduce?'auto':'smooth'});
  },300));
}
