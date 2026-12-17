'use strict'
/* LH2GPX · Wetter für 3D-Ansichten: stündliche Modellwerte von Open-Meteo (Archiv bzw. Vorhersage) für
   Ort und Zeit einer Strecke. Koordinaten werden auf zwei Nachkommastellen (~1 km) gerundet.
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
  const archive=Date.parse(d)<Date.now()-6*864e5
  if(Date.parse(d)>Date.now()+14*864e5)return Promise.reject(Error('Zu weit in der Zukunft.'))
  const q=new URLSearchParams({latitude:la,longitude:lo,start_date:d,end_date:d,timezone:'GMT',hourly:'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m,cloud_cover,weather_code'})
  const job=fetch('https://'+(archive?'archive-api.open-meteo.com/v1/archive':'api.open-meteo.com/v1/forecast')+'?'+q,{signal:AbortSignal.timeout?.(15000)})
   .then(r=>{if(!r.ok)throw Error('Wetter nicht verfügbar.');return r.json()}).then(j=>{const h=j.hourly;if(!h?.time?.length)throw Error('Keine Wetterdaten.');return {...h,t:h.time.map(s=>Date.parse(s+'Z'))}})
  job.catch(()=>cache.delete(key))
  if(cache.size>60)cache.delete(cache.keys().next().value)
  cache.set(key,job);return job
 }
 function pick(h,t){let i=0,best=Infinity;h.t.forEach((x,k)=>{const d=Math.abs(x-t);if(d<best){best=d;i=k}})
  const code=h.weather_code?.[i],cloud=h.cloud_cover?.[i],k=kind(code,cloud)
  return {kind:k,label:label(k),code,temp:h.temperature_2m?.[i],precip:h.precipitation?.[i]??0,wind:h.wind_speed_10m?.[i]??0,dir:h.wind_direction_10m?.[i]??0,cloud:cloud??0,time:h.t[i]}
 }
 async function at(lat,lon,t){if(t==null||!isFinite(t))throw Error('Ohne Zeitstempel kein Wetter.');return pick(await day(lat,lon,t),t)}
 const fmt=n=>n==null||!isFinite(n)?'–':Math.round(n).toLocaleString('de-DE')
 function chip(w){return (w.temp!=null?fmt(w.temp)+' °C · ':'')+w.label+(w.precip>0?' · '+w.precip.toLocaleString('de-DE',{maximumFractionDigits:1})+' mm':'')+(w.wind>=20?' · '+fmt(w.wind)+' km/h':'')}
 return {allowed,at,day,pick,chip,label}
})()
