'use strict'
/* LH2GPX · Wetter-Vorschau: die nächsten 72 Stunden am Ort der Kartenmitte zum Abspielen und Schieben.
   Wolken, Regen, Schnee, Nebel, Wind, Sonne, Mond und Schatten der 3D-Karte folgen der gewählten Stunde.
   Stundenwerte aus derselben Quelle wie die Wetteranzeige (Wx.day, Open-Meteo über unseren Server). Wird erst beim Öffnen geladen. */
const WxCast=(()=>{
 const HOUR=36e5,SPAN=72,PACE=2 // Stunden je Sekunde beim Abspielen
 // Tage zu einer Reihe verbinden. Fehlt einem Tag eine Größe, bleibt sie dort leer (null), nie 0.
 function join(days){
  const list=[...days].sort((a,b)=>a.t[0]-b.t[0]),t=list.flatMap(d=>d.t),out={t,fetched:Math.min(...list.map(d=>d.fetched??Date.now()))}
  for(const k of new Set(list.flatMap(d=>Object.keys(d))))if(!['t','time','fetched'].includes(k)&&list.some(d=>Array.isArray(d[k])))out[k]=list.flatMap(d=>d.t.map((_,i)=>d[k]?.[i]??null))
  return out
 }
 async function load(wx,p,now=Date.now()){
  const days=await Promise.allSettled([0,1,2,3].map(i=>{const get=()=>wx.day(p[0],p[1],now+i*24*HOUR);return get().catch(()=>new Promise(ok=>setTimeout(ok,700)).then(get))}))
  const got=[];for(const d of days){if(d.status!=='fulfilled')break;got.push(d.value)} // nur lückenlos ab heute
  if(!got.length)throw days[0].reason
  return join(got)
 }
 const RANK={storm:5,snow:4,rain:3,fog:2,cloud:1,clear:0}
 // Tagesausblick nach Ortstagen dieses Geräts: Spanne, Regenmenge, stärkste Bö und die prägende Wetterlage (6 bis 21 Uhr).
 function outlook(wx,h,from=Date.now()){
  const by=new Map();h.t.forEach((t,i)=>{if(t<from-HOUR||h.temperature_2m?.[i]==null)return;const d=new Date(t),k=d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate();if(!by.has(k))by.set(k,{t,min:1e9,max:-1e9,mm:0,gust:0,n:0,kinds:{}})
   const o=by.get(k),v=h.temperature_2m[i],hr=d.getHours();o.n++;o.min=Math.min(o.min,v);o.max=Math.max(o.max,v);o.mm+=h.precipitation?.[i]||0;o.gust=Math.max(o.gust,h.wind_gusts_10m?.[i]||0)
   if(hr>=6&&hr<=21||!o.any){const w=wx.pick(h,t),kd=w.thunder?'storm':w.kind;if(hr>=6&&hr<=21&&!o.any){o.any=true;o.kinds={}}o.kinds[kd]=(o.kinds[kd]||0)+1}})
  return [...by.values()].filter(o=>o.n>=6).map(({kinds,any,...o})=>{const l=Object.entries(kinds).sort((a,b)=>b[1]-a[1]),wet=l.filter(([k,n])=>RANK[k]>=3&&(k==='storm'||n>=2||o.mm>=2)).sort((a,b)=>RANK[b[0]]-RANK[a[0]])[0];return {...o,kind:(wet||l[0])[0]}})
 }
 // Tageszeit am Ort: 0 Nacht, 1 Dämmerung, 2 Tag
 const light=a=>a<-4?0:a<8?1:2
 function strip(wx,sun,h,t0,p,W,H,dark){
  const x=t=>(t-t0)/(SPAN*HOUR)*W,end=Math.min(t0+SPAN*HOUR,h.t.at(-1)),T=[],out=[];let last=null,from=t0
  const band=(a,b,k)=>out.push('<rect class="wc-'+['night','dusk','day'][k]+'" x="'+x(a).toFixed(1)+'" width="'+(x(b)-x(a)+.4).toFixed(1)+'" height="'+H+'"/>')
  for(let t=t0;t<=end;t+=HOUR/3){const k=light(sun(t,p[0],p[1]).alt);if(last!=null&&k!==last){band(from,t,last);from=t}last=k}band(from,end,last)
  for(let t=t0;t<=end;t+=HOUR){const w=wx.pick(h,t);T.push([t,w])}
  const ok=T.filter(q=>q[1].temp!=null);if(!ok.length)return ''
  const lo=Math.min(...ok.map(q=>q[1].temp))-1,hi=Math.max(...ok.map(q=>q[1].temp))+1,y=v=>16+(H-40)*(1-(v-lo)/(hi-lo)),pk=Math.max(2,...T.map(q=>q[1].precip))
  for(const [t,w] of T)if(w.cloud>4)out.push('<rect class="wc-cloud" x="'+(x(t)-W/SPAN/2).toFixed(1)+'" width="'+(W/SPAN+.4).toFixed(1)+'" height="8" opacity="'+(w.cloud/100).toFixed(2)+'"/>')
  for(const [t,w] of T)if(w.precip>0){const q=Math.max(2,(H-26)*.62*Math.sqrt(w.precip/pk));out.push('<rect class="wc-'+(w.kind==='snow'||w.sleet?'snow':'rain')+'" x="'+(x(t)-W/SPAN*.36).toFixed(1)+'" y="'+(H-q).toFixed(1)+'" width="'+(W/SPAN*.72).toFixed(1)+'" height="'+q.toFixed(1)+'" rx="1.5"/>')}
  for(const [t,w] of T)if(w.thunder)out.push('<path class="wc-bolt" d="M'+(x(t)+1.5).toFixed(1)+' 9l-3 6h3l-2 5"/>')
  out.push('<path class="wc-temp" d="'+ok.map(([t,w],i)=>(i?'L':'M')+x(t).toFixed(1)+' '+y(w.temp).toFixed(1)).join('')+'"/>')
  const top=ok.reduce((a,b)=>b[1].temp>a[1].temp?b:a),low=ok.reduce((a,b)=>b[1].temp<a[1].temp?b:a),fit=v=>Math.max(12,Math.min(W-12,v)).toFixed(1)
  out.push('<text class="wc-t" x="'+fit(x(top[0]))+'" y="'+(y(top[1].temp)-4).toFixed(1)+'">'+Math.round(top[1].temp)+'°</text><text class="wc-t" x="'+fit(x(low[0]))+'" y="'+Math.min(H-3,y(low[1].temp)+12).toFixed(1)+'">'+Math.round(low[1].temp)+'°</text>')
  const d=new Date(t0);d.setHours(24,0,0,0);for(let t=+d;t<end;t+=24*HOUR)out.push('<line class="wc-mid" x1="'+x(t).toFixed(1)+'" x2="'+x(t).toFixed(1)+'" y2="'+H+'"/>')
  return '<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" aria-hidden="true">'+out.join('')+'</svg>'
 }
 /* o: {host,icon,wxIcon,wx,sun,still,tr,place(),show(w,h,t,p,seeking),end(),say} */
 async function open(o){
  let p=o.place(),h,t0,t,playing=false,halt=null,job=0,dead=false,last=-1
  const el=document.createElement('section');el.className='mx-cast';el.setAttribute('aria-label',o.tr('Wetter-Vorschau'))
  el.innerHTML='<div class="wc-head"><button type="button" class="ui-btn ui-btn--primary ui-btn--icon wc-play" disabled></button><span class="wc-ico"></span><span class="wc-now"><b>Wetter wird geladen …</b><small></small></span><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon wc-x">'+o.icon('close')+'</button></div><div class="wc-lane"><div class="wc-pic"></div><input type="range" min="0" max="'+SPAN*4+'" step="1" value="0" disabled><div class="wc-days" aria-hidden="true"></div></div><small class="wc-src"><span hidden>Weitere Tage gerade nicht abrufbar · </span>Vorhersage · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> · Uhrzeiten dieses Geräts</small>'
  const $=q=>el.querySelector(q),btn=$('.wc-play'),rng=$('input'),xb=$('.wc-x');xb.ariaLabel='Wetter-Vorschau beenden';xb.title=xb.ariaLabel;rng.setAttribute('aria-label','Zeitpunkt der Vorschau')
  const face=()=>{btn.innerHTML=o.icon(playing?'pause':'play');btn.ariaLabel=playing?'Anhalten':'Abspielen';btn.title=btn.ariaLabel};face()
  o.host.append(el);o.host.classList.add('cast-on');const was=o.host.style.getPropertyValue('--player-h'),size=new ResizeObserver(()=>{if(!dead){o.host.style.setProperty('--player-h',el.offsetHeight+16+'px');draw()}});size.observe(el)
  const stamp=q=>new Date(q).toLocaleString('de-DE',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
  const end=()=>Math.min(t0+SPAN*HOUR,h.t.at(-1))
  function draw(){if(!h)return;const W=Math.max(240,$('.wc-pic').clientWidth),key=W+'|'+h.t[0]+'|'+p.join();if(draw.key===key)return;draw.key=key;$('.wc-pic').innerHTML=strip(o.wx,o.sun,h,t0,p,W,74)
   const days=[],d=new Date(t0);let a=t0;for(;a<end();){d.setTime(a);d.setHours(24,0,0,0);const b=Math.min(+d,end());if((b-a)/HOUR>5)days.push('<span style="left:'+((a+b)/2-t0)/(SPAN*HOUR)*100+'%">'+(a===t0?'Heute':new Date(a+HOUR).toLocaleDateString('de-DE',{weekday:W>420?'long':'short'}))+'</span>');a=b}$('.wc-days').innerHTML=days.join('')}
  function paint(seek){
   const w=o.wx.pick(h,t),k=(t-t0)/(SPAN*HOUR);rng.value=Math.round(k*SPAN*4);el.style.setProperty('--k',k)
   const m=Math.floor(t/6e5);if(m!==last||seek){last=m;const night=o.sun(t,p[0],p[1]).alt<-2,txt=stamp(m*6e5);$('.wc-now b').textContent=txt;$('.wc-now small').textContent=(w.temp!=null?Math.round(w.temp).toLocaleString('de-DE')+'° · ':'')+o.tr(w.label)+(w.precip>=.1?' · '+w.precip.toLocaleString('de-DE',{maximumFractionDigits:1})+' mm/h':'')+(w.miss.includes('wind')?'':' · '+o.tr('Wind')+' '+Math.round(w.wind)+' km/h')
    const ik=w.kind+(night?1:0);if($('.wc-ico').dataset.k!==ik){$('.wc-ico').dataset.k=ik;$('.wc-ico').innerHTML=o.wxIcon(w.kind,night)}
    rng.setAttribute('aria-valuetext',txt+', '+$('.wc-now small').textContent)}
   o.show(w,h,t,p,!!seek)
  }
  function play(on){playing=on;halt?.();halt=null;face();if(!on)return;if(t>=end()-HOUR/4)t=t0
   halt=Motion.loop(dt=>{if(dead)return false;t=Math.min(end(),t+dt/1000*PACE*HOUR);paint();if(t>=end()){playing=false;halt=null;face();return false}})}
  async function fetchAt(){const me=++job;const got=await load(o.wx,p);if(me!==job||dead)return false;h=got;t0??=Math.floor(Date.now()/HOUR*4)/4*HOUR;t=Math.min(t??t0,end());draw();btn.disabled=rng.disabled=false;rng.max=Math.round((end()-t0)/HOUR*4);$('.wc-src span').hidden=end()-t0>60*HOUR;el.style.setProperty('--full',(end()-t0)/(SPAN*HOUR));paint(true);return true}
  function close(){if(dead)return;dead=true;halt?.();size.disconnect();const had=el.contains(document.activeElement);el.remove();removeEventListener('keydown',esc);o.host.classList.remove('cast-on');o.host.style.setProperty('--player-h',was);o.end(had)}
  const esc=e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')){e.stopPropagation();close()}}
  addEventListener('keydown',esc);xb.onclick=close;btn.onclick=()=>play(!playing);rng.oninput=()=>{play(false);t=Math.min(end(),t0+rng.value/4*HOUR);paint(true)}
  try{if(await fetchAt()){btn.focus({preventScroll:true});if(!o.still())play(true)}}catch(e){if(!dead){close();o.say('Die Wetter-Vorschau ist gerade nicht abrufbar.')}}
  // Neuer Kartenausschnitt: gleiche Stunde, anderer Ort. Ein Ausfall lässt den alten Ort stehen.
  return {close,at:()=>t,place:()=>p,async move(q){const old=p;p=q;try{await fetchAt()}catch{p=old;if(!dead)o.say('Wetter an diesem Ort gerade nicht abrufbar.')}},set(k){play(false);t=Math.min(end(),t0+k*HOUR);paint(true)}}
 }
 return {open,join,outlook,strip,load}
})()
if(typeof module==='object')module.exports=WxCast
