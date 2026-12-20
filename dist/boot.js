'use strict'
// Keep WebGL and the account application out of the mobile guest landing page.
window.lightLanding=document.documentElement.classList.contains('landing-mode')&&
 (matchMedia('(max-width:860px)').matches||navigator.connection?.saveData===true)
if(!window.lightLanding){
 const sources=[...document.querySelector('#appScripts').content.querySelectorAll('script')]
 const loaded=sources.map(entry=>new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  script.async=false
  if(entry.type)script.type=entry.type
  script.src=entry.getAttribute('src')
  script.onload=resolve
  script.onerror=reject
  document.head.append(script)
 }))
 window.appReady=Promise.all(loaded).then(()=>init()).catch(()=>{
  const notice=document.querySelector('#mapNotice')
  notice.hidden=false
  notice.querySelector('span').textContent='Die Anwendung konnte nicht vollständig geladen werden.'
  const retry=notice.querySelector('button')
  retry.hidden=false
  retry.onclick=()=>location.reload()
 })
}
