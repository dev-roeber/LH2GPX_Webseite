'use strict'
;(()=>{
 const $=s=>document.querySelector(s)
 const q=new URLSearchParams(location.search)
 try{const t=localStorage.getItem('lh2gpx-theme');if(t)document.documentElement.dataset.theme=t}catch{}

 const b64uToBuf=s=>{const pad='='.repeat((4-s.length%4)%4);const bin=atob((s+pad).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(bin,c=>c.charCodeAt(0))}
 const bufToB64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const fmtBytes=b=>b>=1073741824?(b/1073741824).toFixed(2)+' GB':(b/1048576).toFixed(1)+' MB'
 const hdr={'X-Web1':'1','Content-Type':'application/json'}
 const provNames={password:'Passwort',google:'Google',apple:'Apple',passkey:'Passkey'}

 const notify=(msg,isErr)=>{
  const box=$('#accState')
  if(!msg){box.innerHTML='';return}
  if(window.LH2GPXKit&&LH2GPXKit.toast)LH2GPXKit.toast(msg,{error:Boolean(isErr)})
  box.innerHTML=isErr?`<div class="ui-error"><span class="ui-error__title">Hinweis</span><p>${esc(msg)}</p></div>`:''
 }

 if(q.get('error'))notify(q.get('error'),true)
 else if(q.get('linked'))notify('Anmeldeweg '+(provNames[q.get('linked')]||q.get('linked'))+' wurde verknüpft.',false)

 async function api(path,opts={}){
  const res=await fetch(path,{credentials:'same-origin',cache:'no-store',...opts,headers:{'X-Web1':'1',...(opts.headers||{})}})
  if(res.status===204)return null
  const data=await res.json().catch(()=>({}))
  if(!res.ok)throw Object.assign(Error(data.detail||data.error||'Anfrage fehlgeschlagen ('+res.status+')'),{status:res.status})
  return data
 }

 async function load(){
  try{
   const [prov,prof]=await Promise.all([
    fetch('auth/providers',{cache:'no-store'}).then(r=>r.ok?r.json():{providers:[]}),
    api('/api/v1/account/profile')
   ])
   $('#accLoading').hidden=true
   $('#accGuest').hidden=true
   $('#accBody').hidden=false
   $('#logoutBtn').hidden=false
   $('#adminLink').hidden=prof.role!=='admin'
   $('#displayName').value=prof.display_name||''
   $('#emailInput').value=prof.email||''
   $('#accQuota').textContent=fmtBytes(prof.used_bytes)+' / '+fmtBytes(prof.quota_bytes)
   $('#accMeta').textContent='Rolle: '+(prof.role==='admin'?'Administrator':'Mitglied')+(prof.created_at?' · Erstellt: '+new Date(prof.created_at).toLocaleDateString('de-DE'):'')

   const provList=prov.providers||[]
   $('#linkGoogleBtn').hidden=!provList.includes('google')
   $('#linkAppleBtn').hidden=!provList.includes('apple')
   $('#addPasskeyBtn').hidden=!window.PublicKeyCredential

   const hasPw=prof.identities.some(i=>i.provider==='password')
   $('#curPwWrap').hidden=!hasPw
   $('#curPw').required=hasPw

   $('#identitiesList').innerHTML=prof.identities.map(i=>`
    <li>
     <div>
      <strong>${esc(provNames[i.provider]||i.provider)}</strong>${i.label&&i.label!==i.provider?' · '+esc(i.label):''}
      <span class="show-item-meta">${i.email?esc(i.email)+' · ':''}${i.last_used_at?'Zuletzt genutzt: '+new Date(i.last_used_at).toLocaleDateString('de-DE'):'Hinterlegt'}</span>
     </div>
     <button type="button" class="ui-btn ui-btn--danger ui-btn--sm" data-del-ident="${esc(i.id)}">Entfernen</button>
    </li>`).join('')||'<li class="ui-empty">Keine verknüpften Anmeldewege.</li>'

   $('#sessionsList').innerHTML=prof.sessions.map(s=>`
    <li>
     <div>
      <strong>${s.current?'Aktuelle Sitzung':'Weitere Sitzung'}</strong>
      <span class="show-item-meta">${esc(s.ip_hint||'Netz unbekannt')}${s.user_agent?' · '+esc(s.user_agent.slice(0,60)):''}</span>
     </div>
     ${s.current?'<span class="tag">Aktiv</span>':`<button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-del-sess="${esc(s.id)}">Abmelden</button>`}
    </li>`).join('')||'<li class="ui-empty">Keine aktiven Sitzungen.</li>'
  }catch(err){
   $('#accLoading').hidden=true
   if(err.status===401){
    $('#accGuest').hidden=false
    $('#accBody').hidden=true
    $('#logoutBtn').hidden=true
   }else{
    notify(err.message,true)
   }
  }
 }

 $('#profileForm').onsubmit=async e=>{
  e.preventDefault();notify('')
  try{
   await api('/api/v1/account/profile',{method:'PATCH',headers:hdr,body:JSON.stringify({display_name:$('#displayName').value.trim(),email:$('#emailInput').value.trim()||null})})
   notify('Profil gespeichert.',false)
   await load()
  }catch(err){notify(err.message,true)}
 }

 $('#pwForm').onsubmit=async e=>{
  e.preventDefault();notify('')
  try{
   await api('/api/v1/account/password',{method:'POST',headers:hdr,body:JSON.stringify({current_password:$('#curPw').value||null,new_password:$('#newPw').value})})
   $('#curPw').value='';$('#newPw').value=''
   notify('Passwort gespeichert.',false)
   await load()
  }catch(err){notify(err.message,true)}
 }

 $('#addPasskeyBtn').onclick=async()=>{
  notify('')
  try{
   const opt=await api('/auth/passkey/register/options',{method:'POST',headers:hdr})
   const pub=opt.options
   pub.challenge=b64uToBuf(pub.challenge)
   pub.user.id=b64uToBuf(pub.user.id)
   if(Array.isArray(pub.excludeCredentials))pub.excludeCredentials=pub.excludeCredentials.map(c=>({...c,id:b64uToBuf(c.id)}))
   const cred=await navigator.credentials.create({publicKey:pub})
   if(!cred)throw Error('Passkey-Erstellung abgebrochen.')
   const payload={
    id:cred.id,
    rawId:bufToB64u(cred.rawId),
    type:cred.type,
    response:{
     clientDataJSON:bufToB64u(cred.response.clientDataJSON),
     attestationObject:bufToB64u(cred.response.attestationObject),
     transports:cred.response.getTransports?cred.response.getTransports():[]
    }
   }
   await api('/auth/passkey/register/verify',{method:'POST',headers:hdr,body:JSON.stringify({challenge_id:opt.challenge_id,credential:payload,label:$('#passkeyLabel').value.trim()||'Passkey'})})
   $('#passkeyLabel').value=''
   notify('Passkey hinzugefügt.',false)
   await load()
  }catch(err){notify(err.name==='NotAllowedError'?'Passkey-Erstellung abgebrochen.':err.message,true)}
 }

 $('#identitiesList').onclick=async e=>{
  const btn=e.target.closest('[data-del-ident]')
  if(!btn)return
  notify('')
  try{
   await api('/api/v1/account/identities/'+encodeURIComponent(btn.dataset.delIdent),{method:'DELETE'})
   notify('Anmeldeweg entfernt.',false)
   await load()
  }catch(err){notify(err.message,true)}
 }

 $('#sessionsList').onclick=async e=>{
  const btn=e.target.closest('[data-del-sess]')
  if(!btn)return
  notify('')
  try{
   await api('/api/v1/account/sessions/'+encodeURIComponent(btn.dataset.delSess),{method:'DELETE'})
   notify('Sitzung beendet.',false)
   await load()
  }catch(err){notify(err.message,true)}
 }

 $('#revokeOthersBtn').onclick=async()=>{
  notify('')
  try{
   const r=await api('/api/v1/account/sessions/revoke-others',{method:'POST',headers:hdr})
   notify((r.revoked||0)+' andere Sitzung(en) beendet.',false)
   await load()
  }catch(err){notify(err.message,true)}
 }

 $('#logoutBtn').onclick=async()=>{
  await fetch('auth/logout',{method:'POST',credentials:'same-origin'}).catch(()=>{})
  location.replace('./')
 }

 $('#deleteAccBtn').onclick=async()=>{
  if(!confirm('Möchtest du dein gesamtes Webkonto inklusive aller Strecken, Fotos, Passkeys und Geräte unwiderruflich löschen?'))return
  try{
   await api('/api/v1/account',{method:'DELETE',headers:{'X-Confirm-Delete':'account'}})
   location.replace('./')
  }catch(err){notify(err.message,true)}
 }

 load()
})()
