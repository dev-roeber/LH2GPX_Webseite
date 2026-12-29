'use strict'
// Explicit opt-in; collect only public marketing-page events, never app content.
const LH2GPXConsent=(()=>{
 const GA_ID='G-DVM9JLWJQ1',KEY='lh2gpx-consent',disabled='ga-disable-'+GA_ID
 const publicPaths=new Set(['/','/index.html','/en.html','/google-timeline-to-gpx.html','/export-google-timeline.html','/gps-heatmap-map.html','/demo.html','/google-zeitachse-exportieren.html','/json-zu-gpx.html','/gps-heatmap-3d.html','/datenschutz.html','/impressum.html'])
 const landing=()=>location.pathname==='/'||location.pathname==='/index.html'
 const publicPage=()=>publicPaths.has(location.pathname)&&!location.search&&(!landing()||(document.documentElement.classList.contains('landing-mode')&&!location.hash))
 const consent={ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'}
 let loaded=false,wired=false,bar=null,choice
 const isEn=()=>/^en\b/i.test(document.documentElement.lang||'')
 const read=()=>{if(choice!==undefined)return choice;try{const v=localStorage.getItem(KEY);return v==='granted'||v==='denied'?v:''}catch{return ''}}
 const save=v=>{choice=v;try{localStorage.setItem(KEY,v)}catch{}}
 const eligible=()=>read()==='granted'&&publicPage()
 function update(){
  const allowed=eligible();window[disabled]=!allowed
  if(loaded&&window.gtag)window.gtag('consent','update',{...consent,analytics_storage:allowed?'granted':'denied'})
  return allowed
 }
 function track(event,params={}){
  if(!eligible()||!loaded)return false
  const safe={page_path:location.pathname,page_location:location.origin+location.pathname,page_referrer:'',page_title:'LH2GPX'}
  if(event==='lh_scroll_depth'&&[25,50,75,90].includes(params.percent))safe.percent=params.percent
  else if(event==='lh_funnel_step'&&['demo_open','login_open','app_open','tour_3d_open','oidc_click'].includes(params.step))safe.step=params.step
  else if(event!=='lh_page_view')return false
  window.gtag('event',event,safe);return true
 }
 function wireTrackers(){
  if(wired)return;wired=true
  const marks=[25,50,75,90],hit=new Set()
  addEventListener('scroll',()=>{
   if(!eligible())return
   const max=Math.max(1,document.documentElement.scrollHeight-window.innerHeight)
   for(const m of marks)if(window.scrollY/max*100>=m&&!hit.has(m)){hit.add(m);track('lh_scroll_depth',{percent:m})}
  },{passive:true})
  document.addEventListener('click',e=>{
   if(!eligible())return
   const href=e.target?.closest?.('a')?.getAttribute('href')
   if(!href)return
   let u;try{u=new URL(href,location.href)}catch{return}
   if(u.origin!==location.origin)return
   const step=u.pathname==='/demo.html'?'demo_open':u.pathname==='/login.html'?'login_open':u.pathname==='/tour.html'?'tour_3d_open':u.hash==='#karte'?'app_open':/^\/auth\/oidc\/(google|apple)\//.test(u.pathname)?'oidc_click':null
   if(step)track('lh_funnel_step',{step})
  },true)
 }
 function loadGa(){
  if(!eligible()){update();return}
  if(loaded){update();track('lh_page_view');return}
  window.dataLayer=window.dataLayer||[]
  function gtag(){window.dataLayer.push(arguments)}
  window.gtag=gtag;window[disabled]=false
  gtag('consent','default',{...consent,analytics_storage:'denied'})
  loaded=true;update()
  gtag('js',new Date())
  gtag('config',GA_ID,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location:location.origin+location.pathname,page_referrer:'',page_title:'LH2GPX'})
  const s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+GA_ID;document.head.append(s)
  wireTrackers();track('lh_page_view')
 }
 function close(){if(bar){bar.remove();bar=null}}
 function grant(){save('granted');close();loadGa()}
 function deny(){save('denied');close();update()}
 function open(){
  if(bar)return
  const en=isEn(),el=document.createElement('aside')
  el.className='ui-consent';el.setAttribute('role','region');el.setAttribute('aria-label',en?'Privacy settings':'Datenschutz-Einstellungen')
  el.innerHTML=en
   ?'<p><strong>Privacy &amp; Analytics</strong><span>With your permission, we measure public page views, scroll depth and selected navigation clicks. No GPS or account data. <a href="datenschutz.html">Privacy Policy</a></span></p><div class="ui-consent-act"><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="deny">Essential only</button><button type="button" class="ui-btn ui-btn--primary ui-btn--sm" data-c="grant">Allow analytics</button></div>'
   :'<p><strong>Datenschutz &amp; Statistik</strong><span>Mit Einwilligung messen wir öffentliche Seitenaufrufe, Scroll-Tiefe und ausgewählte Navigation. Keine GPS- oder Kontodaten. <a href="datenschutz.html">Datenschutz</a></span></p><div class="ui-consent-act"><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="deny">Nur notwendige</button><button type="button" class="ui-btn ui-btn--primary ui-btn--sm" data-c="grant">Statistik erlauben</button></div>'
  el.querySelector('[data-c="deny"]').onclick=deny;el.querySelector('[data-c="grant"]').onclick=grant;document.body.append(el);bar=el
 }
 function boot(){
  update()
  document.addEventListener('click',e=>{if(e.target?.closest?.('[data-consent-open]')){e.preventDefault();open()}})
  addEventListener('hashchange',update);addEventListener('storage',e=>{if(e.key===KEY){choice=undefined;update()}})
  if(typeof MutationObserver==='function')new MutationObserver(update).observe(document.documentElement,{attributes:true,attributeFilter:['class']})
  if(read()==='granted'){loadGa();return}
  if(!publicPage()||read()==='denied'||navigator.webdriver||navigator.doNotTrack==='1')return
  setTimeout(()=>{if(publicPage()&&!read())open()},700)
 }
 if(typeof document!=='undefined')document.readyState==='loading'?document.addEventListener('DOMContentLoaded',boot,{once:true}):boot()
 return {GA_ID,KEY,status:read,open,grant,deny,loadGa,track}
})()
if(typeof window!=='undefined')window.LH2GPXConsent=LH2GPXConsent
if(typeof module!=='undefined')module.exports=LH2GPXConsent
