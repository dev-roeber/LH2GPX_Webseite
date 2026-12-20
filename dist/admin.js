'use strict'
;(()=>{
 const $=s=>document.querySelector(s)
 try{const t=localStorage.getItem('lh2gpx-theme');if(t)document.documentElement.dataset.theme=t}catch{}
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const fmtBytes=b=>b>=1073741824?(b/1073741824).toFixed(2)+' GB':(b/1048576).toFixed(1)+' MB'
 const hdr={'X-Web1':'1','Content-Type':'application/json'}

 const notify=(msg,isErr)=>{
  const box=$('#adminState')
  if(!msg){box.innerHTML='';return}
  if(window.LH2GPXKit&&LH2GPXKit.toast)LH2GPXKit.toast(msg,{error:Boolean(isErr)})
  box.innerHTML=isErr?`<div class="ui-error"><span class="ui-error__title">Hinweis</span><p>${esc(msg)}</p></div>`:''
 }

 async function api(path,opts={}){
  const res=await fetch(path,{credentials:'same-origin',cache:'no-store',...opts,headers:{'X-Web1':'1',...(opts.headers||{})}})
  const data=await res.json().catch(()=>({}))
  if(!res.ok)throw Object.assign(Error(data.detail||data.error||'Fehler ('+res.status+')'),{status:res.status})
  return data
 }

 async function load(query=''){
  try{
   const [uData,aData]=await Promise.all([
    api('/api/v1/admin/users?q='+encodeURIComponent(query)),
    api('/api/v1/admin/audit?limit=50')
   ])
   $('#adminLoading').hidden=true
   $('#adminDenied').hidden=true
   $('#adminBody').hidden=false
   $('#numUsers').textContent=String(uData.total_users)
   $('#numStorage').textContent=fmtBytes(uData.total_used_bytes)
   $('#numAudit').textContent=String(aData.entries.length)

   $('#usersList').innerHTML=uData.users.map(u=>`
    <li data-uid="${esc(u.user_id)}">
     <div>
      <strong>${esc(u.email||u.user_id)}</strong>${u.display_name?' · '+esc(u.display_name):''}
      <span class="show-item-meta">${fmtBytes(u.used_bytes)} / ${fmtBytes(u.quota_bytes)} · Anmeldewege: ${u.identities} · Geräte: ${u.devices}${u.disabled?' · Gesperrt':''}</span>
     </div>
     <div class="row wrap gap show-form">
      <select data-role aria-label="Rolle für ${esc(u.email||u.user_id)}">
       <option value="user"${u.role==='user'?' selected':''}>Mitglied</option>
       <option value="admin"${u.role==='admin'?' selected':''}>Admin</option>
      </select>
      <input type="number" data-quota min="${Math.ceil(u.used_bytes/1048576)}" step="256" value="${Math.round(u.quota_bytes/1048576)}" style="width:96px" aria-label="Kontingent in MB">
      <button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-save>Speichern</button>
      <button type="button" class="ui-btn ${u.disabled?'ui-btn--secondary':'ui-btn--danger'} ui-btn--sm" data-toggle="${u.disabled?'enable':'disable'}">${u.disabled?'Entsperren':'Sperren'}</button>
     </div>
    </li>`).join('')||'<li class="ui-empty">Keine Konten gefunden.</li>'

   $('#auditList').innerHTML=aData.entries.map(e=>`
    <li>
     <div>
      <strong>${esc(e.action)}</strong>
      <span class="show-item-meta">Ziel: ${esc(e.target_user_id||'–')} · ${esc(JSON.stringify(e.detail))}</span>
     </div>
     <small class="show-note">${e.created_at?new Date(e.created_at).toLocaleString('de-DE'):''}</small>
    </li>`).join('')||'<li class="ui-empty">Noch keine Einträge.</li>'
  }catch(err){
   $('#adminLoading').hidden=true
   if(err.status===401||err.status===403){
    $('#adminDenied').hidden=false
    $('#adminBody').hidden=true
   }else{
    notify(err.message,true)
   }
  }
 }

 $('#searchForm').onsubmit=e=>{e.preventDefault();load($('#searchInput').value.trim())}

 $('#usersList').onclick=async e=>{
  const item=e.target.closest('[data-uid]')
  if(!item)return
  const uid=item.dataset.uid
  if(e.target.matches('[data-save]')){
   notify('')
   const role=item.querySelector('[data-role]').value
   const quotaMb=Number(item.querySelector('[data-quota]').value)
   try{
    await api('/api/v1/admin/users/'+encodeURIComponent(uid),{method:'PATCH',headers:hdr,body:JSON.stringify({role,quota_bytes:Math.round(quotaMb*1048576)})})
    notify('Konto aktualisiert.',false)
    await load($('#searchInput').value.trim())
   }catch(err){notify(err.message,true)}
  }else if(e.target.matches('[data-toggle]')){
   notify('')
   const disable=e.target.dataset.toggle==='disable'
   try{
    await api('/api/v1/admin/users/'+encodeURIComponent(uid),{method:'PATCH',headers:hdr,body:JSON.stringify({disabled:disable})})
    notify(disable?'Konto gesperrt.':'Konto entsperrt.',false)
    await load($('#searchInput').value.trim())
   }catch(err){notify(err.message,true)}
  }
 }

 load()
})()
