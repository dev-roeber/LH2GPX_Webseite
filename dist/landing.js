'use strict'
// Landingpage: interaktive 3D-Szenen, Einblenden beim Scrollen, 3D-Neigung, Zähler.
// Wechsel in die App per #-Link oder sobald eine Anmeldung erkannt wird.
const Landing=(()=>{
 const root=document.documentElement,$=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)]
 const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
 const scenes={}
 function leave(){if(!root.classList.contains('landing-mode'))return;root.classList.remove('landing-mode');for(const k in scenes)scenes[k]?.dispose?.();scrollTo(0,0);dispatchEvent(new Event('resize'))}
 addEventListener('hashchange',()=>{if(location.hash)leave()})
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
 function controls(){const s=()=>scenes.hero
  $('[data-lp-prog]')?.addEventListener('input',e=>s()?.setProgress?.(e.target.value/100))
  for(const b of $$('[data-lp-light]'))b.onclick=()=>{$$('[data-lp-light]').forEach(x=>x.setAttribute('aria-checked',String(x===b)));s()?.setLight?.(+b.dataset.lpLight)}
  const iso=$('[data-lp-iso]');if(iso)iso.onclick=()=>{const on=iso.getAttribute('aria-pressed')!=='true';iso.setAttribute('aria-pressed',String(on));s()?.setContours?.(on)}}
 addEventListener('DOMContentLoaded',()=>{
  if(!root.classList.contains('landing-mode'))return
  fetch('/api/v1/auth/me',{headers:{'X-Web1':'1'},cache:'no-store',redirect:'error'}).then(r=>{if(r.ok&&(r.headers.get('content-type')||'').includes('json')){try{localStorage.setItem('lh2gpx-acct','1')}catch{};leave()}}).catch(()=>{})
  mount('hero',0,true);reveal();counters();tilt();controls()
  const lazy=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){const n=e.target.dataset.lpScene;mount(n,n==='tour'?.6:1.1,n==='tour');lazy.unobserve(e.target)}}),{rootMargin:'200px'})
  $$('[data-lp-scene="tour"],[data-lp-scene="phone"]').forEach(c=>lazy.observe(c))
 })
 return {leave}
})()
