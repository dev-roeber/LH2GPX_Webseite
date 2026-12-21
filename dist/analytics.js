'use strict'
// DSGVO-konformes, vollumfängliches Website-Tracking direkt über Google Analytics 4 (G-DVM9JLWJQ1).
// Lädt gtag/js und sendet Events ausschließlich nach ausdrücklicher Einwilligung (Opt-in).
// Strikt ohne GPS-Koordinaten, E-Mails, Tokens oder Kontoinhalte; kein Inline-Script nötig.
const LH2GPXConsent=(()=>{
 const GA_ID='G-DVM9JLWJQ1'
 const KEY='lh2gpx-consent'
 let loaded=false,wired=false,bar=null
 const isEn=()=>/^en\b/i.test(document.documentElement.lang||'')
 const read=()=>{try{const v=localStorage.getItem(KEY);return v==='granted'||v==='denied'?v:''}catch{return ''}}
 const save=v=>{try{localStorage.setItem(KEY,v)}catch{}}
 const device=()=>typeof matchMedia==='function'&&matchMedia('(max-width:860px)').matches?'mobile':'desktop'
 const cleanText=s=>String(s||'').replace(/\s+/g,' ').trim().slice(0,80)
 const safePath=href=>{
  try{
   const u=new URL(href,location.href)
   return u.origin===location.origin?(u.pathname+(u.hash||'')).slice(0,120):u.hostname
  }catch{return ''}
 }
 function track(event,params){
  if(read()!=='granted'||!event)return false
  window.dataLayer=window.dataLayer||[]
  if(typeof window.gtag==='function'){
   window.gtag('event',event,params||{})
  }else{
   window.dataLayer.push(['event',event,params||{}])
  }
  return true
 }
 function trackPage(){
  let refHost=''
  try{if(document.referrer)refHost=new URL(document.referrer).hostname}catch{}
  track('lh_page_view',{
   page_path:location.pathname,
   page_hash:location.hash||'',
   page_title:cleanText(document.title),
   page_lang:document.documentElement.lang||'de',
   device_type:device(),
   theme:document.documentElement.dataset?.theme||'system',
   referrer_host:refHost
  })
 }
 function wireTrackers(){
  if(wired)return
  wired=true
  trackPage()
  addEventListener('hashchange',trackPage)
  // 1. Scroll-Tiefe (25 / 50 / 75 / 90 %)
  const marks=[25,50,75,90],hit=new Set()
  let raf=0
  const onScroll=()=>{
   if(raf)return
   raf=requestAnimationFrame(()=>{
    raf=0
    const doc=document.documentElement
    const max=Math.max(1,(doc.scrollHeight||0)-(window.innerHeight||0))
    const pct=Math.min(100,Math.round((window.scrollY||0)/max*100))
    for(const m of marks){
     if(pct>=m&&!hit.has(m)){hit.add(m);track('lh_scroll_depth',{percent:m,page_path:location.pathname})}
    }
   })
  }
  addEventListener('scroll',onScroll,{passive:true})
  // 2. Landingpage-Kapitel
  if(typeof IntersectionObserver==='function'){
   const chSeen=new Set()
   const chIo=new IntersectionObserver(es=>{
    for(const e of es){
     if(!e.isIntersecting)continue
     const ch=e.target.dataset?.ch
     if(ch&&!chSeen.has(ch)){chSeen.add(ch);track('lh_story_chapter',{chapter:ch})}
    }
   },{threshold:.5})
   for(const el of document.querySelectorAll('[data-ch]'))chIo.observe(el)
  }
  // 3. CTA-, Navigations-, Funnel- & Outbound-Klicks
  document.addEventListener('click',e=>{
   const el=e.target?.closest?.('a,button')
   if(!el||el.closest?.('.ui-consent')||el.hasAttribute('data-consent-open'))return
   const href=el.getAttribute?.('href')||''
   const label=cleanText(el.getAttribute?.('aria-label')||el.textContent)
   if(href&&/^https?:\/\//i.test(href)){
    try{
     const u=new URL(href)
     if(u.origin!==location.origin){
      track('lh_outbound_click',{target_host:u.hostname,label,page_path:location.pathname})
      return
     }
    }catch{}
   }
   const act=el.dataset?.action||el.id||''
   const isCta=el.classList?.contains('ui-btn')||el.classList?.contains('lp-oidc-btn')||Boolean(el.dataset?.action)||['exportMap','flyBtn','videoBtn','open3','heat','tilt','atlasMap','live'].includes(el.id)
   if(isCta){
    const target=href?safePath(href):act
    track('lh_cta_click',{label,target,action:act||undefined,page_path:location.pathname})
   }
   if(href.includes('demo.html'))track('lh_funnel_step',{step:'demo_open'})
   else if(href.includes('login.html'))track('lh_funnel_step',{step:'login_open'})
   else if(href.includes('auth/oidc/'))track('lh_funnel_step',{step:'oidc_click',provider:href.includes('/google/')?'google':href.includes('/apple/')?'apple':'other'})
   else if(href==='#karte'||href.endsWith('/#karte'))track('lh_funnel_step',{step:'app_open'})
   else if(href.includes('tour.html')||el.id==='open3')track('lh_funnel_step',{step:'tour_3d_open'})
   else if(act==='import')track('lh_funnel_step',{step:'import_click'})
   else if(el.id==='exportMap')track('lh_funnel_step',{step:'export_click'})
   else if(el.hasAttribute?.('data-share'))track('lh_funnel_step',{step:'share_click'})
  },true)
  // 4. FAQ-Aufklappen
  document.addEventListener('toggle',e=>{
   const d=e.target
   if(d?.tagName==='DETAILS'&&d.open){
    const q=cleanText(d.querySelector?.('summary')?.textContent)
    if(q)track('lh_faq_open',{question:q,page_path:location.pathname})
   }
  },true)
  // 5. Aktive Verweildauer (15 s / 60 s / 180 s)
  const times=[15,60,180]
  let sec=0,ti=0
  const iv=setInterval(()=>{
   if(document.visibilityState!=='visible')return
   sec+=5
   while(ti<times.length&&sec>=times[ti]){
    track('lh_engaged_time',{seconds:times[ti],page_path:location.pathname})
    ti++
   }
   if(ti>=times.length)clearInterval(iv)
  },5000)
  // 6. Core Web Vitals (LCP, CLS, FCP)
  if(typeof PerformanceObserver==='function'){
   const vitals={lcp:0,cls:0,fcp:0}
   const obs=(type,fn)=>{try{const o=new PerformanceObserver(l=>l.getEntries().forEach(fn));o.observe({type,buffered:true})}catch{}}
   obs('largest-contentful-paint',e=>{vitals.lcp=Math.round(e.startTime)})
   obs('layout-shift',e=>{if(!e.hadRecentInput)vitals.cls=+(vitals.cls+e.value).toFixed(4)})
   obs('paint',e=>{if(e.name==='first-contentful-paint')vitals.fcp=Math.round(e.startTime)})
   addEventListener('pagehide',()=>{
    if(vitals.lcp||vitals.fcp)track('lh_web_vitals',{...vitals,device_type:device(),page_path:location.pathname})
   },{once:true})
  }
 }
 function loadGa(){
  if(loaded)return
  loaded=true
  window.dataLayer=window.dataLayer||[]
  function gtag(){window.dataLayer.push(arguments)}
  window.gtag=window.gtag||gtag
  gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'})
  gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'})
  gtag('js',new Date())
  gtag('config',GA_ID,{anonymize_ip:true,send_page_view:true})
  const s=document.createElement('script')
  s.async=true
  s.src='https://www.googletagmanager.com/gtag/js?id='+GA_ID
  document.head.append(s)
  wireTrackers()
 }
 function close(){if(bar){bar.remove();bar=null}}
 function grant(){save('granted');close();loadGa()}
 function deny(){
  save('denied');close()
  if(typeof window.gtag==='function'){
   window.gtag('consent','update',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'})
  }
 }
 function open(){
  if(bar)return
  const en=isEn()
  const el=document.createElement('aside')
  el.className='ui-consent'
  el.setAttribute('role','region')
  el.setAttribute('aria-label',en?'Privacy settings':'Datenschutz-Einstellungen')
  el.innerHTML=en
   ?'<p><strong>Privacy &amp; Analytics</strong><span>We only load Google Analytics (page views, scroll depth, clicks, Web Vitals) if you agree. No ads, no GPS or account data. <a href="datenschutz.html">Privacy Policy</a></span></p><div class="ui-consent-act"><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="deny">Essential only</button><button type="button" class="ui-btn ui-btn--primary ui-btn--sm" data-c="grant">Allow analytics</button></div>'
   :'<p><strong>Datenschutz &amp; Statistik</strong><span>Wir laden Google Analytics (Seitenaufrufe, Scroll-Tiefe, Klicks, Web Vitals) nur mit deiner Einwilligung. Keine Werbung, keine GPS- oder Kontodaten. <a href="datenschutz.html">Datenschutz</a></span></p><div class="ui-consent-act"><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="deny">Nur notwendige</button><button type="button" class="ui-btn ui-btn--primary ui-btn--sm" data-c="grant">Statistik erlauben</button></div>'
  el.querySelector('[data-c="deny"]').onclick=deny
  el.querySelector('[data-c="grant"]').onclick=grant
  document.body.append(el)
  bar=el
 }
 function boot(){
  document.addEventListener('click',e=>{
   const btn=e.target?.closest?.('[data-consent-open]')
   if(!btn)return
   e.preventDefault()
   open()
  })
  const cur=read()
  if(cur==='granted'){loadGa();return}
  if(cur==='denied'||navigator.webdriver||navigator.doNotTrack==='1')return
  const show=()=>open()
  'requestIdleCallback' in window?requestIdleCallback(show,{timeout:1400}):setTimeout(show,700)
 }
 if(typeof document!=='undefined'){
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',boot,{once:true}):boot()
 }
 return {GA_ID,KEY,status:read,open,grant,deny,loadGa,track}
})()
if(typeof window!=='undefined')window.LH2GPXConsent=LH2GPXConsent
if(typeof module!=='undefined')module.exports=LH2GPXConsent
