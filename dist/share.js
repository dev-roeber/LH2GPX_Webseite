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
if(!/^[A-Za-z0-9_-]{32}$/.test(token))return fail('Der Link ist unvollständig.')
fetch('api/v1/public/shares/'+token,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>r.ok?r.json():Promise.reject(r.status)).then(s=>{
 const until='Link gültig bis '+new Date(s.expires).toLocaleDateString('de-DE')
 if(s.kind==='wrapped')return wrapped(s,until)
 const d=s.data,segs=d.segments
 $('#privacy').textContent='Geteilt wurde nur dieser Ausschnitt: ohne Anfang und Ende der Strecke, ohne Privatzonen und ohne Uhrzeiten. '+$('#privacy').textContent
 $('#step').innerHTML='<div class="show-step"><span class="tag">Geteilte Strecke</span><h1>'+esc(s.title||'Eine Strecke')+'</h1><p>'+date(d.day)+'</p><div class="show-nums"><div><b>'+ShowMap.km(d.metres)+'</b><small>Strecke</small></div><div><b>'+ShowMap.dur(d.seconds)+'</b><small>Dauer</small></div><div><b>'+d.climb+' m</b><small>Anstieg</small></div></div><div class="show-bar"><i id="prog"></i></div><div class="show-ctrl"><button type="button" id="replay">Nochmal abspielen</button></div><p class="show-note">'+until+'</p></div>'
 const {map,ready}=ShowMap.create($('#map'),segs[0][0])
 const run=()=>{ShowMap.fit(map,segs,{pitch:45});setTimeout(()=>ShowMap.play(map,segs,{ms:9000,onTick:f=>{const e=$('#prog');if(e)e.style.width=f*100+'%'}}),1900)}
 ready.then(m=>{ShowMap.routes(m,[{segs,color:'#2f7d50'}]);run()})
 $('#replay').onclick=run
}).catch(code=>fail(code===404?'Dieser Link ist abgelaufen oder wurde zurückgezogen.':code===429?'Zu viele Aufrufe. Bitte gleich nochmal versuchen.':'Der Dienst ist gerade nicht erreichbar.'))
function wrapped(s,until){
 const d=s.data,max=Math.max(1,...d.months)
 $('.show-map').hidden=true;$('.show-main').classList.add('solo')
 $('#step').innerHTML='<div class="show-step"><span class="tag">Rückblick '+d.year+'</span><h1>'+esc(s.title||'Mein Jahr '+d.year)+'</h1><div class="show-nums"><div><b>'+ShowMap.km(d.metres)+'</b><small>insgesamt</small></div><div><b>'+d.active_days+'</b><small>aktive Tage</small></div><div><b>'+d.streak+'</b><small>Tage am Stück</small></div></div>'
  +(d.longest_day?'<p>Längster Tag: <b>'+ShowMap.km(d.longest_day.metres)+'</b> am '+date(d.longest_day.day)+'.</p>':'')
  +'<div class="show-bars" style="--n:12">'+d.months.map((m,i)=>'<span title="'+ShowMap.km(m)+'"><i style="height:'+Math.max(2,m/max*100)+'%;animation-delay:'+i*50+'ms"></i>'+MONTHS[i]+'</span>').join('')+'</div><p class="show-note">Nur Zahlen, keine Orte. '+until+'</p></div>'
}
})()
