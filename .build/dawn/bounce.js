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
/* where the page ends on a touch screen (--more, bounce.css): 4 to 8px under the sun's rim, but at least 48px past
   the screen, the room the fade needs, and never above the end of the copy. From the sun's centre its rim is .66
   of its width and its halo's edge 1.6 (.limb's and .halo's insets) */
const pageEnd=()=>{
  if(!touchScreen.matches)return;
  const ext=parseFloat(getComputedStyle(hero).getPropertyValue('--ext'))||0,low=parseFloat(sky.style.getPropertyValue('--ty'))||0,d=sun.offsetWidth,off=horizon();
  const copy=Math.max(...$$('.now',hero).map(e=>e.offsetTop+e.offsetHeight));
  const more=Math.max(48-ext,Math.ceil(copy-hero.offsetHeight),Math.ceil((.66*d+low+4-off)/4)*4);
  root.style.setProperty('--more',more+'px');sky.style.setProperty('--cut',(1.6*d+low-off-more).toFixed(1)+'px');
};
const paintSun=paintCycle;
paintCycle=(f)=>{paintSun(f);pageEnd()};
new ResizeObserver(pageEnd).observe(nowEl);
