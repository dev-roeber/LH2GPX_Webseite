'use strict'
/* LH2GPX · Wetter für 3D-Ansichten: stündliche Modellwerte von Open-Meteo (Archiv bzw. Vorhersage) für
   Ort und Zeit einer Strecke, abgerufen über unseren Server (/api/v1/weather/day, mit Cache).
   Koordinaten werden auf zwei Nachkommastellen (~1 km) gerundet; Open-Meteo sieht nur den Server.
   Abschaltbar über „Wetter in 3D-Ansichten“ (localStorage lh2gpx-weather-3d = 0). */
const Wx=(()=>{
 const cache=new Map()
 const allowed=()=>{try{return localStorage.getItem('lh2gpx-weather-3d')!=='0'&&navigator.onLine}catch{return false}}
 const iso=t=>new Date(t).toISOString().slice(0,10)
 function kind(code,cloud){return code==null?'clear':code>=95?'storm':code>=85||(code>=71&&code<80)?'snow':code>=51?'rain':code>=45?'fog':(cloud??0)>=60||code>=2?'cloud':'clear'}
 function label(k){return {storm:'Gewitter',snow:'Schnee',rain:'Regen',fog:'Nebel',cloud:'Bewölkt',clear:'Klar'}[k]}
 function day(lat,lon,t){
  const d=iso(t),la=(+lat).toFixed(2),lo=(+lon).toFixed(2),key=la+','+lo+','+d
  if(cache.has(key))return cache.get(key)
  if(Date.parse(d)>Date.now()+14*864e5)return Promise.reject(Error('Zu weit in der Zukunft.'))
  const q=new URLSearchParams({lat:la,lon:lo,day:d})
  const job=fetch('/api/v1/weather/day?'+q,{headers:{'X-Web1':'1'},signal:AbortSignal.timeout?.(15000)})
   .then(r=>{if(!r.ok)throw Error('Wetter nicht verfügbar.');return r.json()}).then(h=>{if(!h?.time?.length)throw Error('Keine Wetterdaten.');return {...h,t:h.time.map(s=>Date.parse(s+'Z'))}})
  job.catch(()=>cache.delete(key))
  if(cache.size>60)cache.delete(cache.keys().next().value)
  cache.set(key,job);return job
 }
 const BFT=[1,6,12,20,29,39,50,62,75,89,103,118],BFTL=['Windstill','Leiser Zug','Leichte Brise','Schwache Brise','Mäßiger Wind','Frischer Wind','Starker Wind','Steifer Wind','Stürmischer Wind','Sturm','Schwerer Sturm','Orkanartiger Sturm','Orkan']
 const bft=v=>{let b=0;while(b<12&&v>=BFT[b])b++;return b}
 const dirs=['N','NO','O','SO','S','SW','W','NW'],compass=d=>dirs[Math.round(((d%360)+360)%360/45)%8]
 // Stundenwerte werden zwischen zwei Stunden linear überblendet (Windrichtung über den kürzeren Bogen),
 // damit Wiedergabe und Kameraflug weich durch das Wetter fahren.
 function pick(h,t){
  const T=h.t,n=T.length;let i=0;while(i<n-1&&T[i+1]<=t)i++
  const j=Math.min(n-1,i+1),f=j>i&&t>T[i]?Math.min(1,(t-T[i])/(T[j]-T[i])):0,near=f<.5?i:j
  const v=(k,d)=>{const a=h[k]?.[i],b=h[k]?.[j];return a==null?b??d:b==null?a:a+(b-a)*f}
  const code=h.weather_code?.[near],cloud=v('cloud_cover',0),k=kind(code,cloud)
  let dir=h.wind_direction_10m?.[i]??0;const d2=h.wind_direction_10m?.[j];if(d2!=null){const dd=((d2-dir+540)%360)-180;dir=(dir+dd*f+360)%360}
  const wind=v('wind_speed_10m',0),gust=Math.max(wind,v('wind_gusts_10m',wind)),b=bft(wind),gb=bft(gust)
  const vis=v('visibility',null),fog=k==='fog'||(vis!=null&&vis<1000)
  const drizzle=code>=51&&code<=57,hail=code===96||code===99,sleet=code===66||code===67||(k==='rain'&&v('snowfall',0)>0)
  const lab=(fog&&k!=='fog'?'Nebel, ':'')+(k==='rain'&&drizzle?'Niesel':k==='rain'&&v('precipitation',0)>=4?'Starkregen':sleet?'Schneeregen':label(k))+(b>=8?' · '+BFTL[b]:gb>=9?' · Sturmböen':'')
  return {kind:fog&&k==='cloud'?'fog':k,label:lab,code,temp:v('temperature_2m',null),feel:v('apparent_temperature',null),hum:v('relative_humidity_2m',null),
   precip:v('precipitation',0),rain:v('rain',null),snow:v('snowfall',null),snowDepth:v('snow_depth',0),wind,gust,dir,bft:b,gustBft:gb,bftLabel:BFTL[b],compass:compass(dir),
   gale:gb>=9||b>=8,windy:gb>=6||b>=5,cloud,low:v('cloud_cover_low',null),mid:v('cloud_cover_mid',null),high:v('cloud_cover_high',null),
   pressure:v('pressure_msl',null),vis,fog,drizzle,hail,sleet,thunder:code>=95,time:T[near],t}
 }
 async function at(lat,lon,t){if(t==null||!isFinite(t))throw Error('Ohne Zeitstempel kein Wetter.');return pick(await day(lat,lon,t),t)}
 const fmt=n=>n==null||!isFinite(n)?'–':Math.round(n).toLocaleString('de-DE')
 function chip(w){return (w.temp!=null?fmt(w.temp)+' °C · ':'')+w.label+(w.precip>0?' · '+w.precip.toLocaleString('de-DE',{maximumFractionDigits:1})+' mm':'')+(w.wind>=20?' · '+fmt(w.wind)+' km/h':'')}
 return {allowed,at,day,pick,chip,label,bft,BFTL,compass}
})()
