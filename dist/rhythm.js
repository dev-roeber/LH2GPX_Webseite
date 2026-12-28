'use strict'
/* LH2GPX · Muster und Rekorde: reine Rechenfunktionen für „Tage“ und „Statistik“, ohne Oberfläche und ohne Netz.
   Grundlage sind die Tageswerte (days) und ihre Einträge. Strecke je Uhrzeit stammt aus den Zeitstempeln der Punkte und
   wird auf die Tagessumme abgeglichen, damit doppelt erfasste Wege (Google + Aktivität) nicht doppelt zählen. */
const Rhythm=(()=>{
 const E=typeof Engine==='undefined'?require('./engine.js'):Engine,K=typeof Core==='undefined'?require('./core.js'):Core
 const DAY=864e5,ms=s=>Date.parse(s+'T00:00Z'),iso=t=>new Date(t).toISOString().slice(0,10),dated=d=>/^\d{4}-/.test(d.day)
 const minute=(t,zone)=>{const d=new Date(t);return zone==='local'?d.getHours()*60+d.getMinutes()+d.getSeconds()/60:d.getUTCHours()*60+d.getUTCMinutes()+d.getUTCSeconds()/60}
 const plausible=r=>!(r.start!=null&&r.end!=null&&(r.end<r.start||r.end>r.start&&r.m*3600/(r.end-r.start)>1200))
 /* Strecke eines Eintrags auf n gleich lange Tagesabschnitte verteilen. */
 function spread(r,zone,out){
  const n=out.length,W=1440/n
  const put=(a,b,m)=>{if(!(m>0)||!(b>a))return;let t=a;const v=m/(b-a);for(let guard=0;t<b&&guard<=n;guard++){const x=minute(t,zone),k=Math.min(n-1,Math.floor(x/W)),e=Math.min(b,t+Math.max(1,((k+1)*W-x)*6e4));out[k]+=v*(e-t);t=e}}
  if(r.kind==='activity'){if(r.start!=null&&r.end>r.start)put(r.start,r.end,r.m);return}
  if(r.kind!=='track')return
  for(let i=1;i<r.pts.length;i++){const a=r.pts[i-1],b=r.pts[i];if(a[2]==null||b[2]==null||E.gap(a,b))continue;const m=K.meters(a,b);if(m/(b[2]-a[2])*3600>1200)continue;put(a[2],b[2],m)}
 }
 /* Ein Tag in n Abschnitten: m = Meter, band = 0 leer, 1 unterwegs, 2 Aufenthalt. */
 function day(d,zone='local',n=96){
  const m=Array(n).fill(0),band=Array(n).fill(0),W=1440/n
  const mark=(a,b,k)=>{if(a==null)return;const lo=minute(a,zone);let hi=b!=null&&b>a?lo+(b-a)/6e4:lo+1;hi=Math.min(1440,hi);for(let i=Math.floor(lo/W);i<n&&i*W<hi;i++)band[i]=k}
  let first=null,last=null
  for(const r of d.items){if(r.start!=null){first=first==null?r.start:Math.min(first,r.start);const e=r.end??r.start;last=last==null?e:Math.max(last,e)}
   if(r.kind==='visit')mark(r.start,r.end,2)}
  for(const r of d.items)if(r.kind!=='visit'&&plausible(r)){spread(r,zone,m);if(r.kind==='activity')mark(r.start,r.end,1);else{let a=0;for(let i=1;i<=r.pts.length;i++)if(i===r.pts.length||E.gap(r.pts[i-1],r.pts[i])){if(r.pts[a][2]!=null)mark(r.pts[a][2],r.pts[i-1][2],1);a=i}}}
  const s=m.reduce((a,b)=>a+b,0),k=s>0?d.m/s:0;return {m:m.map(v=>v*k),band,first,last,timed:s>0}
 }
 /* Wochenuhr: 7 Wochentage (Montag zuerst) × 24 Stunden in Metern. */
 function week(ds,zone='local'){
  const M=Array.from({length:7},()=>Array(24).fill(0));let share=0,all=0
  for(const d of ds){if(!dated(d)||!d.m)continue;all+=d.m;const h=Array(24).fill(0);for(const r of d.items)if(r.kind!=='visit'&&plausible(r))spread(r,zone,h)
   const s=h.reduce((a,b)=>a+b,0);if(!s)continue;share+=d.m;const row=M[(new Date(ms(d.day)).getUTCDay()+6)%7];for(let i=0;i<24;i++)row[i]+=h[i]*d.m/s}
  let best=null;M.forEach((r,i)=>r.forEach((v,j)=>{if(v>(best?.v||0))best={day:i,hour:j,v}}))
  return {rows:M,best,share:all?share/all:0,days:M.map(r=>r.reduce((a,b)=>a+b,0)),hours:Array.from({length:24},(_,j)=>M.reduce((a,r)=>a+r[j],0))}
 }
 /* Serien aufeinanderfolgender Tage und längste Pause. now = heutiges Datum, für die laufende Serie. */
 function streaks(ds,now){
  const t=[...new Set(ds.filter(dated).map(d=>ms(d.day)))].sort((a,b)=>a-b);let best=null,pause=null,from=t[0]
  t.forEach((v,i)=>{if(i&&v-t[i-1]!==DAY){const p=(v-t[i-1])/DAY-1;if(!pause||p>pause.n)pause={n:p,from:iso(t[i-1]+DAY),to:iso(v-DAY)};from=v}const n=(v-from)/DAY+1;if(!best||n>best.n)best={n,from:iso(from),to:iso(v)}})
  const last=t.at(-1),cur=last!=null&&now&&ms(now)-last<=DAY&&ms(now)>=last?(last-from)/DAY+1:0
  return {best,pause,current:cur}
 }
 /* Aufsummierte Strecke je Tag im Jahr. Endet beim letzten Tag mit Daten, im laufenden Jahr bei heute. */
 function curve(ds,y,now){
  const a=Date.UTC(+y,0,1),n=(Date.UTC(+y+1,0,1)-a)/DAY,by=Array(n).fill(0);let end=-1
  for(const d of ds)if(d.day.startsWith(y+'-')){const i=(ms(d.day)-a)/DAY;by[i]+=d.m;end=Math.max(end,i)}
  if(now?.startsWith(y+'-'))end=Math.max(end,(ms(now)-a)/DAY);else if(end>=0&&(!now||now.slice(0,4)>y))end=n-1
  let s=0;return by.slice(0,end+1).map(v=>s+=v)
 }
 /* Häufigste Gegend (rund 1 km) als Bezug für „am weitesten weg“. */
 function home(ds){const c=new Map();for(const d of ds)for(const r of d.items){const w=r.kind==='visit'?3:1;for(const p of [r.pts[0],r.pts.at(-1)]){const k=p[0].toFixed(2)+','+p[1].toFixed(2);c.set(k,(c.get(k)||0)+w)}}let b=null,n=0;for(const [k,v] of c)if(v>n){n=v;b=k}return b&&b.split(',').map(Number)}
 function records(ds,zone='local',now){
  const out={},put=(k,v,d,r)=>{if(v!=null&&isFinite(v)&&v>0&&(!out[k]||v>out[k].v))out[k]={v,day:d.day,r}},h=home(ds)
  let early=null,late=null
  for(const d of ds){if(!dated(d))continue
   put('day',d.m,d);if(d.ele!==false)put('up',d.up,d);put('moving',d.moving,d);put('visits',d.visits,d)
   for(const r of d.items){if(r.kind==='visit'||!plausible(r))continue;put('track',r.m,d,r);if(r.kind!=='track')continue;put('high',r.hi,d,r);put('speed',r.top,d,r)
    // Vor 3 Uhr zählt zum Vorabend, geteilte Nachtwege zählen nicht als früher Aufbruch.
    if(r.start!=null&&r.m>200){const a=minute(r.start,zone);if(a>=180&&(!early||a<early.v))early={v:a,day:d.day,r}}
    if(r.end!=null&&r.m>200){let b=minute(r.end,zone);if(b<180)b+=1440;if(b<1439+180&&Math.abs(b-1440)>1&&(!late||b>late.v))late={v:b,day:d.day,r}}
    if(h)for(let i=0,s=Math.max(1,r.pts.length>>4);i<r.pts.length;i+=s)put('away',K.meters(h,r.pts[i]),d,r)}}
  if(early)out.early=early;if(late)out.late=late
  const s=streaks(ds,now);if(s.best?.n>1)out.streak={v:s.best.n,from:s.best.from,to:s.best.to,day:s.best.to}
  return out
 }
 /* Einordnung eines Tages: Rang nach Strecke und Verhältnis zum üblichen Tag (Median der Tage mit Strecke). */
 function rank(d,ds){const v=ds.filter(x=>dated(x)&&x.m>0).map(x=>x.m).sort((a,b)=>b-a);if(!d.m||v.length<5)return null;const mid=v[v.length>>1];return {place:v.findIndex(x=>x<=d.m)+1,of:v.length,ratio:mid?d.m/mid:null,median:mid}}
 /* Jahresziel in Metern: Stand, nötiger Schnitt und Hochrechnung aus dem bisherigen Tempo. */
 function goal(ds,y,target,now){
  const c=curve(ds,y,now),sum=c.at(-1)||0,n=(Date.UTC(+y+1,0,1)-Date.UTC(+y,0,1))/DAY,run=now?.startsWith(y+'-')?Math.min(n,(ms(now)-Date.UTC(+y,0,1))/DAY+1):n,left=n-run
  return {sum,part:target?sum/target:0,left,open:left>0,forecast:left>0?sum/run*n:sum,need:left>0&&target>sum?(target-sum)/left:0,hit:target?c.findIndex(v=>v>=target):-1}
 }
 /* Rückblick für heute: Tage mit Weg am gleichen Datum in früheren Jahren, jüngster zuerst. Gibt es keinen, der nächste
    höchstens drei Tage daneben (near), außer er wurde schon gezeigt (seen). ago = Abstand in Jahren. */
 function memories(ds,now,seen=[]){
  const y=+now.slice(0,4),by=new Map(ds.filter(d=>dated(d)&&d.m>=300&&d.items.some(r=>r.kind==='track'&&r.pts.length>1)).map(d=>[d.day,d]))
  const same=[...by.values()].filter(d=>+d.day.slice(0,4)<y&&d.day.slice(5)===now.slice(5)).sort((a,b)=>b.day.localeCompare(a.day)).map(d=>({d,ago:y-d.day.slice(0,4),near:false}))
  if(same.length)return same
  const first=[...by.keys()].sort()[0]
  for(let ago=1;first&&y-ago>=+first.slice(0,4)-1;ago++){const t=ms((y-ago)+now.slice(4))||ms((y-ago)+'-02-28')
   for(const k of [1,-1,2,-2,3,-3]){const d=by.get(iso(t+k*DAY));if(d&&!seen.includes(d.day))return [{d,ago,near:true}]}}
  return []
 }
 return {day,week,memories,streaks,curve,records,rank,goal,home,minute,iso,ms}
})()
if(typeof module==='object')module.exports=Rhythm
