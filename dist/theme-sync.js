'use strict'
;(()=>{
 const themes=['system','light','dark']
 const labels={system:'System',light:'Hell',dark:'Dunkel'}
 const apply=t=>{
  document.documentElement.dataset.theme=t
  for(const b of document.querySelectorAll('[data-theme-toggle]'))b.textContent=labels[t]||'System'
 }
 try{apply(localStorage.getItem('lh2gpx-theme')||'system')}catch{apply('system')}
 for(const b of document.querySelectorAll('[data-theme-toggle]'))b.addEventListener('click',()=>{
  const cur=document.documentElement.dataset.theme||'system'
  const next=themes[(themes.indexOf(cur)+1)%themes.length]
  try{localStorage.setItem('lh2gpx-theme',next)}catch{}
  const go=()=>apply(next);typeof Motion==='object'?Motion.reveal(b,go):go()
 })
})()
