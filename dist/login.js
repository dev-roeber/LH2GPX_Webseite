'use strict'
;(()=>{
 const $=s=>document.querySelector(s),q=new URLSearchParams(location.search)
 const next=(n=>n&&n.startsWith('/')&&!n.startsWith('//')?n:'./')(q.get('next'))
 const err=m=>{const e=$('#loginError');e.hidden=!m;e.textContent=m||'';if(m){e.style.animation='none';e.offsetWidth;e.style.animation=''}}
 if(q.get('error'))err(q.get('error'))
 // Design wie in der App
 try{const t=localStorage.getItem('lh2gpx-theme');if(t)document.documentElement.dataset.theme=t}catch{}
 // 3D-Szene: fiktive Beispielrunde
 const pts=[],path=[[.32,.16],[.27,.23],[.25,.31],[.29,.36],[.23,.4],[.27,.51],[.31,.57],[.28,.6],[.34,.66],[.44,.68],[.48,.75],[.56,.74],[.62,.81],[.71,.78],[.72,.72],[.78,.66],[.7,.58],[.72,.51],[.63,.47],[.65,.39],[.57,.35],[.54,.27],[.46,.26],[.41,.2],[.32,.16]]
 for(let i=0;i<=480;i++){const j=Math.min(23,Math.floor(i/20)),f=i/20-j,[x,y]=path[j].map((v,k)=>v*(1-f)+path[j+1][k]*f);pts.push([47.4+y*.076,11+x*.133,0,1130+455*Math.sin(i/480*Math.PI)**2+40*Math.sin(i/19)])}
 addEventListener('DOMContentLoaded',()=>{try{Scene3D.mount($('[data-login-scene]'),pts)}catch(e){console.warn(e)}})
 const logos={google:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.5Z"/><path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.8H1.8v3A11.5 11.5 0 0 0 12 23.5Z"/><path fill="#FBBC05" d="M5.6 14.1a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4l3.8-3Z"/><path fill="#EA4335" d="M12 4.6c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.7l3.8 3C6.5 6.6 9 4.6 12 4.6Z"/></svg>',apple:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8s2 .8 3.4.8 2.3-1.3 3.1-2.5c1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4.1ZM13.9 5c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4Z"/></svg>'}
 const names={google:'Mit Google anmelden',apple:'Mit Apple anmelden'}
 fetch('auth/providers',{cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then(p=>{
  const box=$('#providers')
  for(const k of p.providers||[]){const a=document.createElement('a');a.className='pill provider '+k;a.href='auth/oidc/'+encodeURIComponent(k)+'/start?next='+encodeURIComponent(next);a.innerHTML=(logos[k]||'')+'<span>'+(names[k]||k)+'</span>';box.append(a)}
  box.hidden=!box.children.length;$('#divider').hidden=box.hidden||!p.password;$('#loginForm').hidden=!p.password
 }).catch(()=>{$('#offline').hidden=false;$('#loginForm').hidden=true})
 fetch('auth/me',{cache:'no-store'}).then(r=>r.ok&&r.json()).then(me=>{if(me&&!q.has('reauth')&&!q.get('error'))location.replace(next)}).catch(()=>{})
 $('#reveal').onclick=e=>{const i=$('#password'),show=i.type==='password';i.type=show?'text':'password';e.currentTarget.textContent=show?'Verbergen':'Zeigen';e.currentTarget.setAttribute('aria-label',show?'Passwort verbergen':'Passwort anzeigen')}
 $('#loginForm').onsubmit=async e=>{
  e.preventDefault();err('')
  const b=$('#submit'),user=$('#user').value.trim(),password=$('#password').value
  if(!user||!password)return err('E-Mail und Passwort eingeben.')
  b.setAttribute('aria-busy','true');b.textContent='Prüfe …'
  try{const r=await fetch('auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user,password,next}),credentials:'same-origin'})
   const d=await r.json().catch(()=>({}))
   if(!r.ok)throw Error(d.error||'Anmeldung fehlgeschlagen.')
   b.textContent='Willkommen';(matchMedia('(prefers-reduced-motion: reduce)').matches?Promise.resolve():document.body.animate([{opacity:1},{opacity:0,filter:'blur(8px)'}],{duration:420,fill:'forwards'}).finished).then(()=>location.replace(d.next||next))
  }catch(x){err(x.message);b.removeAttribute('aria-busy');b.textContent='Anmelden';$('#password').select()}
 }
})()
