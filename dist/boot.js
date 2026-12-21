'use strict'
// Only use the static poster fallback when the user explicitly enabled Data Saver.
window.lightLanding=document.documentElement.classList.contains('landing-mode')&&
 navigator.connection?.saveData===true
if(!window.lightLanding){
 const loadApp=()=>{
  const tpl=document.querySelector('#appScripts').content
  for(const entry of tpl.querySelectorAll('link[rel="stylesheet"]')){
   const link=document.createElement('link')
   link.rel='stylesheet'
   const href=entry.getAttribute('href')
   link.href=href
   if(href==='maplibre-gl.css'){
    const first=document.head.querySelector('link[rel="stylesheet"]')
    first?document.head.insertBefore(link,first):document.head.append(link)
   }else document.head.append(link)
  }
  const sources=[...tpl.querySelectorAll('script')]
  const loaded=sources.map(entry=>new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.async=false
   if(entry.type)script.type=entry.type
   script.src=entry.getAttribute('src')
   script.onload=resolve
   script.onerror=reject
   document.head.append(script)
  }))
  return Promise.all(loaded).then(()=>init()).catch(()=>{
   const notice=document.querySelector('#mapNotice')
   notice.hidden=false
   notice.querySelector('span').textContent='Die Anwendung konnte nicht vollständig geladen werden.'
   const retry=notice.querySelector('button')
   retry.hidden=false
   retry.onclick=()=>location.reload()
  })
 }
 const isDesktopLanding=document.documentElement.classList.contains('landing-mode')&&!location.hash
 window.appReady=isDesktopLanding
  ?new Promise(resolve=>requestAnimationFrame(()=>setTimeout(()=>resolve(loadApp()),80)))
  :loadApp()
}
