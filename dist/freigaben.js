'use strict'
/* LH2GPX · eigene Freigaben verwalten (nur mit Webkonto). */
;(()=>{
const $=s=>document.querySelector(s)
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const api=(path,o={})=>fetch('api/v1/'+path,{credentials:'same-origin',cache:'no-store',...o,headers:{'X-Web1':'1',...(o.body?{'Content-Type':'application/json'}:{})}}).then(async r=>{if(!r.ok)throw r.status;return r.status===204?null:r.json()})
const day=t=>new Date(t).toLocaleDateString('de-DE')
const say=t=>{$('#state').textContent=t}
async function load(){
 let tracks
 try{tracks=[];const seen=new Set();for(;;){const page=(await api('tracks?offset='+tracks.length)).filter(t=>!seen.has(t[0]));page.forEach(t=>seen.add(t[0]));tracks.push(...page);if(page.length<100||tracks.length>=5000)break}}catch(e){say(e===401?'Bitte zuerst anmelden.':'Der Dienst ist gerade nicht erreichbar.');$('#form').hidden=true;if(e===401)location.href='login.html?next='+encodeURIComponent('/freigaben.html');return}
 const years=[...new Set(tracks.map(t=>new Date(t[1]).getFullYear()))]
 $('#what').innerHTML=years.map(y=>'<option value="y'+y+'">Jahresrückblick '+y+'</option>').join('')+tracks.map(t=>'<option value="t'+t[0]+'">Strecke vom '+day(t[1])+' ('+t[2]+' Punkte)</option>').join('')
 if(!tracks.length){$('#form').hidden=true;say('Noch keine Strecken im Webkonto.')}
 const list=await api('shares')
 $('#list').innerHTML=list.length?list.map(s=>'<li><span><b>'+esc(s.title||(s.kind==='wrapped'?'Rückblick '+s.year:'Strecke'))+'</b><br><small>bis '+day(s.expires)+'</small></span><button type="button" class="ui-btn ui-btn--secondary" data-id="'+s.id+'">Zurückziehen</button></li>').join(''):'<li class="ui-empty"><strong class="ui-empty__title">Keine aktiven Links</strong><p>Teile eine Strecke oder deinen Rückblick über „Teilen“ in Karte oder Tage.</p></li>'
}
$('#list').onclick=async e=>{const b=e.target.closest('button[data-id]');if(!b)return;b.disabled=true;try{await api('shares/'+b.dataset.id,{method:'DELETE'});say('Link zurückgezogen. Er funktioniert ab sofort nicht mehr.')}catch{say('Zurückziehen fehlgeschlagen.')}load()}
$('#form').onsubmit=async e=>{
 e.preventDefault()
 const v=$('#what').value,body={kind:v[0]==='y'?'wrapped':'track',days:+$('#days').value,title:$('#title').value.trim()}
 if(v[0]==='y'){body.year=+v.slice(1);body.tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'}else body.track=v.slice(1)
 try{
  const r=await api('shares',{method:'POST',body:JSON.stringify(body)})
  const url=new URL(r.url,location.href).href
  $('#made').innerHTML='<p>Kopiere den Link jetzt. Er wird nur einmal angezeigt.</p><div class="show-link">'+esc(url)+'</div><button type="button" id="copy">Kopieren</button>'
  $('#copy').onclick=()=>navigator.clipboard?.writeText(url).then(()=>{$('#copy').textContent='Kopiert'})
  load()
 }catch(code){say(code===404?'Nach dem Kürzen bleibt von dieser Strecke nichts übrig (zu kurz oder in einer Privatzone).':code===409?'Du hast schon 50 aktive Links.':'Link konnte nicht erstellt werden.')}
}
load()
})()
