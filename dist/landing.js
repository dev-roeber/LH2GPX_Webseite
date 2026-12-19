'use strict'
// Landingpage: interaktive 3D-Szenen, Einblenden beim Scrollen, 3D-Neigung, Zähler.
// Wechsel in die App per #-Link oder sobald eine Anmeldung erkannt wird.
const Landing=(()=>{
 const root=document.documentElement,$=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)]
 const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
 const scenes={}
 function leave(){if(!root.classList.contains('landing-mode'))return;root.classList.remove('landing-mode');for(const k in scenes)scenes[k]?.dispose?.();spinId++;clearTimeout(cycle);try{map?.remove()}catch{};map=null;scrollTo(0,0);dispatchEvent(new Event('resize'))}
 const leaveVT=()=>document.startViewTransition&&root.classList.contains('landing-mode')&&!matchMedia('(prefers-reduced-motion: reduce)').matches?document.startViewTransition(leave):leave()
 addEventListener('hashchange',()=>{if(location.hash)leaveVT()})
 document.addEventListener('lh2gpx:account',e=>{if(e.detail?.user)leave()})
 // Fiktive Runden (gleiche Form wie Login-Szene, je Szene leicht variiert)
 function route(seed){const pts=[],k=[[.32,.16],[.27,.23],[.25,.31],[.29,.36],[.23,.4],[.27,.51],[.31,.57],[.28,.6],[.34,.66],[.44,.68],[.48,.75],[.56,.74],[.62,.81],[.71,.78],[.72,.72],[.78,.66],[.7,.58],[.72,.51],[.63,.47],[.65,.39],[.57,.35],[.54,.27],[.46,.26],[.41,.2],[.32,.16]]
  for(let i=0;i<=480;i++){const j=Math.min(23,Math.floor(i/20)),f=i/20-j,[x,y]=k[j].map((v,n)=>v*(1-f)+k[j+1][n]*f)
   pts.push([47.4+seed*.3+y*.076,11+seed*.5+x*.133,0,1130+455*Math.sin(i/480*Math.PI+seed)**2+40*Math.sin(i/(19-seed*4))])}return pts}
 function mount(name,seed,interactive){if(scenes[name]||typeof Scene3D==='undefined')return
  const c=$('[data-lp-scene="'+name+'"]');if(!c)return
  try{scenes[name]=Scene3D.mount(c,route(seed),{interactive,key:'lp-'+name})}catch(e){console.warn(e)}}
 function reveal(){const els=$$('#landing .lp-rv');if(still()||!('IntersectionObserver' in window)){els.forEach(e=>e.classList.add('in'));return}
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{rootMargin:'0px 0px -8% 0px'});els.forEach(e=>io.observe(e))}
 function counters(){const fmt=new Intl.NumberFormat('de-DE')
  const run=el=>{const to=+el.dataset.lpCount,suf=el.dataset.lpSuffix||'';if(still()||!to){el.textContent=fmt.format(to)+suf;return}
   const t0=performance.now(),d=1400;const step=t=>{const p=Math.min(1,(t-t0)/d),e=1-Math.pow(1-p,3);el.textContent=fmt.format(Math.round(to*e))+suf;if(p<1)requestAnimationFrame(step)};requestAnimationFrame(step)}
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){run(e.target);io.unobserve(e.target)}}),{threshold:.6});$$('[data-lp-count]').forEach(e=>io.observe(e))}
 function tilt(){if(still()||!matchMedia('(hover:hover)').matches)return
  for(const el of $$('#landing .lp-tilt,[data-lp-tilt]')){el.addEventListener('pointermove',e=>{if(e.buttons)return;const r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5
   if(el.matches('[data-lp-tilt]')){el.style.setProperty('--rx',(-y*6).toFixed(2)+'deg');el.style.setProperty('--ry',(x*8).toFixed(2)+'deg')}else el.style.transform='perspective(900px) rotateX('+(-y*7).toFixed(2)+'deg) rotateY('+(x*9).toFixed(2)+'deg) translateZ(0)'})
   el.addEventListener('pointerleave',()=>{el.style.removeProperty('--rx');el.style.removeProperty('--ry');el.style.transform=''})}}
 // Hero: echte 3D-Karte mit der Demo-Woche; Ansichten wechseln automatisch, bis jemand eingreift.
 let map,auto=true,cycle,spinId=0,tok={}
 const km=m=>(m/1000).toLocaleString('de-DE',{maximumFractionDigits:1})+' km'
 const hud=(k,c)=>{const a=$('[data-lp-km]'),b=$('[data-lp-cap]');if(a)a.textContent=k;if(b)b.textContent=c}
 function spin(){const id=++spinId;if(still())return;const go=()=>{if(id!==spinId||!map)return;map.easeTo({bearing:map.getBearing()+30,duration:7000,easing:x=>x});setTimeout(go,7000)};map.once('moveend',go)}
 const pad=()=>{const el=map.getContainer(),w=el.clientWidth,h=el.clientHeight,wide=w>760;return wide?{left:Math.round(w*.44),right:40,top:40,bottom:90}:{left:20,right:20,top:Math.round(h*.5),bottom:90}}
 function frame(segs,pitch=58,bearing=-22){const b=new maplibregl.LngLatBounds();segs.flat().forEach(p=>b.extend([p[1],p[0]]))
  const c=map.cameraForBounds(b,{padding:pad()});if(!c)return;const o={center:c.center,zoom:c.zoom,pitch,bearing}
  still()?map.jumpTo(o):map.flyTo({...o,duration:2600,essential:true})}
 const go=o=>{o={...o,padding:pad()};still()?map.jumpTo(o):map.flyTo({...o,duration:2600,essential:true})}
 const VIEWS={
  city:()=>{ShowMap.heat(map,[],false);ShowMap.routes(map,DemoWeek.WEEK.map(d=>({segs:d.segs})));go({center:[8.2148,53.1392],zoom:16.4,pitch:66,bearing:-32});hud('3D','Altstadt Oldenburg mit deinen Wegen');spin()},
  play:async t=>{const W=DemoWeek,d=W.WEEK[5];ShowMap.heat(map,[],false);ShowMap.routes(map,W.WEEK.map((x,i)=>({segs:x.segs,fade:i===5?.35:.08})));hud('0 km',d.title)
   go({center:[d.segs[0][0][1],d.segs[0][0][0]],zoom:15,pitch:64,bearing:-40});await new Promise(r=>setTimeout(r,still()?0:2000));if(t.off)return
   await ShowMap.play(map,[d.segs[0]],{ms:11000,follow:true,onTick:f=>hud(km(d.metres/2*f),d.title)})},
  week:()=>{const W=DemoWeek;ShowMap.heat(map,[],false);ShowMap.routes(map,W.WEEK.map(d=>({segs:d.segs})));frame(W.allSegs,50,-15);hud(km(W.total),'7 Tage · jeder Tag eine Farbe');spin()},
  heat:()=>{const W=DemoWeek;ShowMap.routes(map,W.WEEK.map(d=>({segs:d.segs,fade:.12})));ShowMap.heat(map,W.allSegs,true);frame(W.allSegs.slice(0,8),45,10);hud('Heatmap','Je heller, desto öfter')}
 }
 const ORDER=['city','play','week','heat']
 function view(name,byUser){if(!map)return;if(byUser){auto=false;clearTimeout(cycle)}
  tok.off=true;tok={};spinId++;ShowMap.stop(map)
  $$('[data-lp-view]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.lpView===name)))
  VIEWS[name](tok);if(auto&&!still()){clearTimeout(cycle);cycle=setTimeout(()=>view(ORDER[(ORDER.indexOf(name)+1)%ORDER.length]),name==='play'?14500:9000)}}
 function heroMap(){const el=$('[data-lp-map]');if(!el||typeof ShowMap==='undefined'||typeof maplibregl==='undefined'||typeof DemoWeek==='undefined')return
  const r=ShowMap.create(el,DemoWeek.P.schloss);map=r.map
  const stop=()=>{if(auto){auto=false;clearTimeout(cycle)}};map.on('dragstart',stop);map.on('rotatestart',stop);map.on('pitchstart',e=>{if(e.originalEvent)stop()})
  r.ready.then(()=>{try{const cs=getComputedStyle(root),bg=cs.getPropertyValue('--bg').trim()||'#f4efe4';map.setSky({'sky-color':bg,'horizon-color':bg,'fog-color':bg,'sky-horizon-blend':.6,'horizon-fog-blend':.8,'fog-ground-blend':.4,'atmosphere-blend':0})}catch(e){console.warn(e)};try{map.addLayer({id:'lp-glow',type:'line',source:'routes',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['get','color'],'line-width':16,'line-blur':12,'line-opacity':['*',.55,['coalesce',['get','fade'],1]]}},'routes-halo')}catch{};view('city')})
  for(const b of $$('[data-lp-view]'))b.onclick=()=>view(b.dataset.lpView,true)}
 // iPhone-Modell: Tracks der Demo-Woche zeichnen sich nacheinander
 function phone(){const svg=$('[data-lp-tracks]');if(!svg||typeof DemoWeek==='undefined')return
  const all=DemoWeek.allSegs.flat(),la=all.map(p=>p[0]),lo=all.map(p=>p[1]),[a,b,c,d]=[Math.min(...la),Math.max(...la),Math.min(...lo),Math.max(...lo)]
  const sx=270/((d-c)*Math.cos(53.15*Math.PI/180)),sy=270/(b-a),k=Math.min(sx,sy),cx=(c+d)/2,cy=(a+b)/2,cos=Math.cos(53.15*Math.PI/180)
  const xy=p=>[150+(p[1]-cx)*cos*k,280-(p[0]-cy)*k]
  let h='';for(let i=0;i<=300;i+=30)h+='<line class="grid" x1="'+i+'" y1="0" x2="'+i+'" y2="560"/>';for(let j=0;j<=560;j+=30)h+='<line class="grid" x1="0" y1="'+j+'" x2="300" y2="'+j+'"/>'
  DemoWeek.WEEK.forEach((day,i)=>day.segs.forEach(sg=>{h+='<path class="t" style="color:'+ShowMap.COLORS[i]+';stroke:'+ShowMap.COLORS[i]+'" d="M'+sg.map(p=>xy(p).map(v=>v.toFixed(1)).join(' ')).join('L')+'"/>'}))
  svg.innerHTML=h;const paths=[...svg.querySelectorAll('path.t')]
  if(still())return
  const io=new IntersectionObserver(es=>{if(!es[0].isIntersecting)return;io.disconnect();let t0=null,total=DemoWeek.total
   paths.forEach(p=>{const L=p.getTotalLength();p.style.strokeDasharray=L;p.style.strokeDashoffset=L;p.dataset.l=L})
   const step=t=>{t0??=t;const f=((t-t0)/9000)%1.15,n=paths.length;paths.forEach((p,i)=>{const g=Math.min(1,Math.max(0,f*n-i));p.style.strokeDashoffset=p.dataset.l*(1-g)})
    const km$=$('[data-lp-pkm]');if(km$)km$.textContent='Woche · '+(Math.min(1,f)*total/1000).toLocaleString('de-DE',{maximumFractionDigits:1})+' km'
    if(root.classList.contains('landing-mode'))requestAnimationFrame(step)};requestAnimationFrame(step)})
  io.observe(svg)}
 addEventListener('DOMContentLoaded',()=>{
  if(!root.classList.contains('landing-mode'))return
  fetch('/api/v1/auth/me',{headers:{'X-Web1':'1'},cache:'no-store',redirect:'error'}).then(r=>{if(r.ok&&(r.headers.get('content-type')||'').includes('json')){try{localStorage.setItem('lh2gpx-acct','1')}catch{};leave()}}).catch(()=>{})
  heroMap();reveal();counters();tilt();phone()
  const lazy=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){const n=e.target.dataset.lpScene;mount(n,n==='tour'?.6:1.1,n==='tour');lazy.unobserve(e.target)}}),{rootMargin:'200px'})
  $$('[data-lp-scene="tour"]').forEach(c=>lazy.observe(c))
 })
 return {leave}
})()
