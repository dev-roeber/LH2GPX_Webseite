'use strict'
/* LH2GPX · öffentlicher Link. Das Token steht im #-Teil der Adresse und erreicht den Server
   deshalb nur über den API-Abruf, nicht über Seitenaufrufe, Logs oder Referrer. */
;(()=>{
const $=s=>document.querySelector(s)
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const token=location.hash.slice(1)
const MONTHS=['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez']
const date=d=>new Date(d+'T12:00:00Z').toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
function fail(text){$('#step').innerHTML='<span class="tag">Geteilter Link</span><h1>Nicht verfügbar.</h1><p>'+text+'</p>';$('.show-map').hidden=true;$('.show-main').classList.add('solo')}
if(token==='preview'&&window.opener){
 const source=window.opener
 window.addEventListener('message',e=>{
  if(e.origin===location.origin&&e.source===source&&e.data?.revision){
   $('#badge').textContent='Private Vorschau'
   render(e.data)
  }
 })
 source.postMessage('share-preview-ready',location.origin)
}else if(/^[A-Za-z0-9_-]{32}$/.test(token)){
 load()
}else fail('Der Link ist unvollständig.')
async function load(password){
 try{
  const headers=password?{'X-Share-Password':encodeURIComponent(password)}:{}
  const r=await fetch('api/v1/public/shares/'+token,{headers,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'})
  if(r.status===401||(password&&r.status===404)){
   $('#step').innerHTML='<form class="show-form"><label>Passwort für diese Freigabe<input type="password" required maxlength="128" autocomplete="current-password"></label><button class="ui-btn ui-btn--primary">Öffnen</button><p role="status"></p></form>'
   const form=$('#step form')
   if(password)form.querySelector('p').textContent='Passwort falsch oder Link nicht mehr gültig.'
   form.onsubmit=e=>{e.preventDefault();load(form.querySelector('input').value)}
   return
  }
  if(!r.ok)return fail(r.status===404?'Dieser Link ist abgelaufen oder wurde zurückgezogen.':r.status===429?'Zu viele Aufrufe. Bitte gleich nochmal versuchen.':'Der Dienst ist gerade nicht erreichbar.')
  render(await r.json())
 }catch{fail('Der Dienst ist gerade nicht erreichbar.')}
}
function render(s){
 const until=s.expires?'Link gültig bis '+new Date(s.expires).toLocaleDateString('de-DE'):'Private Vorschau · Noch nicht veröffentlicht'
 if(s.kind==='wrapped')return wrapped(s,until)
 $('.show-main').classList.add('fly-page')
 const d=s.data,segs=d.segments,fly=ShareFly.mount($('.show-map'),segs,{weather:d.weather}),{way,wx}=fly
 $('#privacy').textContent='Geteilt wurde nur dieser Ausschnitt: ohne Anfang und Ende der Strecke, ohne Privatzonen und ohne Uhrzeiten. '+$('#privacy').textContent
 const cell=(v,n)=>'<div><b>'+v+'</b><small>'+n+'</small></div>',t=wx?.range(),kinds=wx?[...new Set(d.weather.at.map(x=>wx.at(x).label.split(' · ')[0]))].slice(0,3):[]
 $('#step').innerHTML='<div class="show-step"><span class="tag">Geteilte Strecke</span><h1>'+esc(s.title||'Eine Strecke')+'</h1><p>'+date(d.day)+'</p><div class="show-nums">'+cell(ShowMap.km(d.metres),'Strecke')+cell(ShowMap.dur(d.seconds),'Dauer')+(way.known?cell(d.climb+' m','Anstieg')+cell(Math.round(way.hi).toLocaleString('de-DE')+' m','Höchster Punkt'):'')+'</div>'
  +(wx?'<div class="show-wx">'+(t?'<b>'+(t[0]===t[1]?t[0]:t[0]+' bis '+t[1])+' °C</b>':'')+'<span>'+esc(kinds.join(', '))+'</span></div><p class="show-note">Wetter dieses Tages: Modellwerte von <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>, beim Teilen gespeichert. Das Licht zeigt nur grob Tag, Dämmerung oder Nacht.</p>':'')
  +'<p class="show-note">'+until+'</p></div>'
}
function wrapped(s,until){
 const d=s.data,max=Math.max(1,...d.months)
 $('.show-map').hidden=true;$('.show-main').classList.add('solo')
 $('#step').innerHTML='<div class="show-step"><span class="tag">Rückblick '+d.year+'</span><h1>'+esc(s.title||'Mein Jahr '+d.year)+'</h1><div class="show-nums"><div><b>'+ShowMap.km(d.metres)+'</b><small>insgesamt</small></div><div><b>'+d.active_days+'</b><small>aktive Tage</small></div><div><b>'+d.streak+'</b><small>Tage am Stück</small></div></div>'
  +(d.longest_day?'<p>Längster Tag: <b>'+ShowMap.km(d.longest_day.metres)+'</b> am '+date(d.longest_day.day)+'.</p>':'')
  +'<div class="show-bars" style="--n:12">'+d.months.map((m,i)=>'<span title="'+ShowMap.km(m)+'"><i style="height:'+Math.max(2,m/max*100)+'%;animation-delay:'+i*50+'ms"></i>'+MONTHS[i]+'</span>').join('')+'</div><p class="show-note">Nur Zahlen, keine Orte. '+until+'</p></div>'
}
})()
