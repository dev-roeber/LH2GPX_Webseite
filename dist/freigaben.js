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
 forTrack()
 if(!tracks.length){$('#form').hidden=true;say('Noch keine Strecken im Webkonto.')}
 const list=await api('shares')
 $('#list').innerHTML=list.length?list.map(s=>'<li><span><b>'+esc(s.title||(s.kind==='wrapped'?'Rückblick '+s.year:'Strecke'))+'</b><br><small>bis '+day(s.expires)+'</small></span><button type="button" class="ui-btn ui-btn--secondary" data-id="'+s.id+'">Zurückziehen</button></li>').join(''):'<li class="ui-empty"><strong class="ui-empty__title">Keine aktiven Links</strong><p>Teile eine Strecke oder deinen Rückblick über „Teilen“ in Karte oder Tage.</p></li>'
}
$('#list').onclick=async e=>{const b=e.target.closest('button[data-id]');if(!b)return;b.disabled=true;try{await api('shares/'+b.dataset.id,{method:'DELETE'});say('Link zurückgezogen. Er funktioniert ab sofort nicht mehr.')}catch{say('Zurückziehen fehlgeschlagen.')}load()}
function forTrack(){const t=$('#what').value.startsWith('t');for(const id of ['#period','#wxRow','#wxNote'])$(id).hidden=!t}
// Wer dem Wetter in der Karte schon zugestimmt hat, bekommt den Haken gesetzt. Sonst bleibt er aus. Eine eigene Wahl gilt weiter.
const WX='lh2gpx-share-wx',keep=v=>{try{if(v===undefined)return localStorage.getItem(WX);localStorage.setItem(WX,v?'1':'0')}catch{return null}}
if(keep()!=null)$('#shareWx').checked=keep()==='1'
else try{const r=indexedDB.open('lh2gpx-web-v1');r.onupgradeneeded=()=>r.transaction.abort();r.onerror=e=>e.preventDefault();r.onsuccess=()=>{const db=r.result;if(!db.objectStoreNames.contains('prefs'))return db.close();const q=db.transaction('prefs').objectStore('prefs').get('settings');q.onsuccess=()=>{if(q.result?.wxConsent&&!previewWindow)$('#shareWx').checked=true;db.close()}}}catch{}
$('#shareWx').onchange=e=>keep(e.target.checked)
let revision,previewWindow,previewData,wantsWx=false
function invalidate(){
 revision=null
 previewData=null
 $('#publish').disabled=true
}
$('#form').oninput=()=>{
 invalidate()
 forTrack()

 previewWindow=null
}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==previewWindow||e.data!=='share-preview-ready'||!previewData)return
 previewWindow.postMessage(previewData,location.origin)
 revision=previewData.revision
 $('#publish').disabled=false
 say((wantsWx&&!previewData.data.weather?'Für diesen Tag gibt es gerade kein Wetter, die Strecke erscheint ohne. ':'')+'Prüfe die Vorschau, bevor du den Link erstellst.')
})
$('#form').onsubmit=async e=>{
 e.preventDefault()
 const v=$('#what').value,body={kind:v[0]==='y'?'wrapped':'track',days:+$('#days').value,title:$('#title').value.trim()}
 body.tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
 if(v[0]==='y')body.year=+v.slice(1)
 else{
  body.track=v.slice(1)
  body.weather=$('#shareWx').checked
  const start=$('#firstDay').value,end=$('#lastDay').value
  if(start||end){
   body.first_day=start||end
   body.last_day=end||start
   if(body.first_day>body.last_day)return say('Das Enddatum liegt vor dem Startdatum.')
  }
 }
 try{
  if(e.submitter?.value!=='publish'){
   invalidate()
   const win=window.open('about:blank','_blank')
   if(!win)return say('Bitte erlaube das Öffnen des Vorschau-Tabs.')
   previewWindow=win
   const snapshot=await api('shares',{method:'POST',body:JSON.stringify({...body,preview:true})})
   if(win!==previewWindow||win.closed){win.close();return}
    previewData=snapshot;wantsWx=!!body.weather
   win.location.replace('share.html#preview')
   return
  }
  if(!revision)return
  body.revision=revision
  if($('#sharePassword').value)body.password=$('#sharePassword').value
  invalidate()
  const r=await api('shares',{method:'POST',body:JSON.stringify(body)})
  $('#sharePassword').value=''
  const url=new URL(r.url,location.href).href
  $('#made').innerHTML='<p>Kopiere den Link jetzt. Er wird nur einmal angezeigt.</p><div class="show-link">'+esc(url)+'</div><button type="button" id="copy">Kopieren</button>'
  $('#copy').onclick=()=>navigator.clipboard?.writeText(url).then(()=>{$('#copy').textContent='Kopiert'})
  load()
 }catch(code){
  if(e.submitter?.value==='preview')previewWindow?.close()
  say(code===412?'Die Daten haben sich geändert. Bitte öffne die Vorschau erneut.':code===404?'Nach dem Kürzen bleibt von dieser Strecke nichts übrig (zu kurz oder in einer Privatzone).':code===409?'Du hast schon 50 aktive Links.':'Link konnte nicht erstellt werden.')}
}
load()
})()
