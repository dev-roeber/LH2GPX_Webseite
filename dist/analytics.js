'use strict'
// DSGVO-konforme Einbindung von Google Tag Manager (GTM-PKHJN6QD).
// Lädt gtm.js ausschließlich nach ausdrücklicher Einwilligung (Opt-in).
// Keine GPS-Koordinaten, Tracks oder Kontoinhalte; kein Inline-Script nötig.
const LH2GPXConsent=(()=>{
 const GTM_ID='GTM-PKHJN6QD'
 const KEY='lh2gpx-consent'
 let loaded=false,bar=null
 const isEn=()=>/^en\b/i.test(document.documentElement.lang||'')
 const read=()=>{try{const v=localStorage.getItem(KEY);return v==='granted'||v==='denied'?v:''}catch{return ''}}
 const save=v=>{try{localStorage.setItem(KEY,v)}catch{}}
 function loadGtm(){
  if(loaded)return
  loaded=true
  window.dataLayer=window.dataLayer||[]
  function gtag(){window.dataLayer.push(arguments)}
  window.gtag=window.gtag||gtag
  gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'})
  gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'})
  gtag('js',new Date())
  const s=document.createElement('script')
  s.async=true
  s.src='https://www.googletagmanager.com/gtm.js?id='+GTM_ID
  document.head.append(s)
 }
 function close(){if(bar){bar.remove();bar=null}}
 function grant(){save('granted');close();loadGtm()}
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
   ?'<p><strong>Privacy &amp; Analytics</strong><span>We only load Google Tag Manager / Analytics to understand visitor counts if you agree. No ads, no GPS or account data. <a href="datenschutz.html">Privacy Policy</a></span></p><div class="ui-consent-act"><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="deny">Essential only</button><button type="button" class="ui-btn ui-btn--primary ui-btn--sm" data-c="grant">Allow analytics</button></div>'
   :'<p><strong>Datenschutz &amp; Statistik</strong><span>Wir laden Google Tag Manager / Analytics zur Reichweitenmessung nur mit deiner Einwilligung. Keine Werbung, keine GPS- oder Kontodaten. <a href="datenschutz.html">Datenschutz</a></span></p><div class="ui-consent-act"><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="deny">Nur notwendige</button><button type="button" class="ui-btn ui-btn--primary ui-btn--sm" data-c="grant">Statistik erlauben</button></div>'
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
  if(cur==='granted'){loadGtm();return}
  if(cur==='denied'||navigator.webdriver||navigator.doNotTrack==='1')return
  const show=()=>open()
  'requestIdleCallback' in window?requestIdleCallback(show,{timeout:1400}):setTimeout(show,700)
 }
 if(typeof document!=='undefined'){
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',boot,{once:true}):boot()
 }
 return {GTM_ID,KEY,status:read,open,grant,deny,loadGtm}
})()
if(typeof window!=='undefined')window.LH2GPXConsent=LH2GPXConsent
if(typeof module!=='undefined')module.exports=LH2GPXConsent
