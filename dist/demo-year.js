'use strict'
/* LH2GPX · Beispieljahre für Gäste (Karte, Tage, Reisen, Statistik, 3D-Seite) und das App-Fenster der Landingpage: erfundene Tage auf echten Wegen mit echter Geländehöhe
   (demo-year.json, erzeugt von scripts/build-demo-year.cjs). Reicht vom 1. Januar des Vorjahres (bis Juni: des vorletzten Jahres) bis gestern und
   ist an einem Datum immer gleich. Alle Kennzahlen rechnet die App selbst aus diesen Punkten. */
const DemoYear=(()=>{
 const D=864e5,TRIPS=[[0,1,9,2,'tromso'],[0,5,12,3,'amalfi'],[0,7,21,2,'sylt'],[0,9,5,3,'stelvio'],[0,10,18,3,'tokio'],[1,2,14,2,'miami'],[1,4,3,3,'sf'],[1,6,26,3,'island'],[1,8,15,3,'stelvio'],[1,11,6,2,'dubai']]
 const SPEED={Rad:4.9,'Zu Fuß':1.25,Laufen:2.9,Auto:13},MODE={Rad:'cycling','Zu Fuß':'walking',Laufen:'running',Auto:'driving'}
 // Zufall aus dem Datum, damit jeder Tag bei jedem Besuch gleich aussieht
 const random=n=>{let s=(n*2654435761)>>>0||1;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296}}
 // In der ersten Jahreshälfte ein Jahr weiter zurück: Am 1. Januar wären die Beispieljahre sonst halb leer und die schönsten Reisen fehlten.
 function build(routes,record,now=Date.now()){
  const R=Object.fromEntries(routes.map(r=>[r.id,r])),today=new Date(now),y0=today.getFullYear()-(today.getMonth()<6?2:1),end=new Date(today.getFullYear(),today.getMonth(),today.getDate()).getTime(),out=[]
  const cut=(id,f)=>{const p=R[id].pts;if(f>=1)return p;const a=p.slice(0,Math.max(12,Math.round(p.length*f)));return a.concat(a.slice(0,-1).reverse())}
  for(let d=new Date(y0,0,1),n=0;d.getTime()<end;d=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1),n++){
   const rnd=random(n+7),yi=d.getFullYear()-y0,w=d.getDay(),warm=.5-.5*Math.cos((d.getMonth()+d.getDate()/31-.6)/12*2*Math.PI),go=.62+.24*warm+.08*yi
   const key=d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate(),at=(h,m)=>new Date(d.getFullYear(),d.getMonth(),d.getDate(),h,m+Math.floor(rnd()*14)).getTime()
   const walk=(id,t,{f=1,back=false,name}={})=>{const r=R[id];let pts=cut(id,f);if(back)pts=pts.slice().reverse()
    const v=SPEED[r.mode]*(.9+rnd()*.22),ph=rnd()*6,res=[];let prev=null
    pts.forEach((p,i)=>{if(prev){const m=Math.hypot((p[0]-prev[0])*111320,(p[1]-prev[1])*111320*Math.cos(p[0]*Math.PI/180)),up=m?(p[2]-prev[2])/m:0;t+=m/Math.max(.5,v*(1+.18*Math.sin(i*.31+ph)-Math.max(-.25,Math.min(.45,up*(r.mode==='Auto'?1.5:4)))))*1000}
     prev=p;res.push([p[0]+(rnd()-.5)*.00004,p[1]+(rnd()-.5)*.00006,Math.round(t),p[2]])})
    out.push(Object.assign(record('track',res,name||r.name,'Demo',null,null,0,MODE[r.mode]),{id:'dy-'+key+'-'+out.length}));return t}
   const stay=(id,name,a,b,last)=>{const p=last?R[id].pts.at(-1):R[id].pts[0];if(b-a>6e5)out.push(Object.assign(record('visit',[[p[0],p[1],a,null]],name,'Demo',a,b),{id:'dy-'+key+'-'+out.length}))}
   const trip=TRIPS.find(([y,m,dd,len])=>{const k=(d.getTime()-new Date(y0+y,m-1,dd).getTime())/D;return k>-.5&&k<len-.5})
   if(trip){const id=trip[4],e=walk(id,at(9,30)),b=at(15,0);stay(id,R[id].name,e,b,true);if(rnd()<.75)walk(id,b,{back:true,name:R[id].name+' · Rückweg'});continue}
   if(w===1||w===4||w===2&&rnd()<.45){if(rnd()>go)continue
    const e=walk('uni',at(8,0)),b=at(16,30);stay('uni','Universität',e,b,true);walk(rnd()<.3?'umweg':'heim',b)}
   else if(w===3){if(rnd()<go)walk('holz',at(7,0),{f:rnd()<.3?.4:1})}
   else if(w===5){if(rnd()<go*.8)walk('hafen',at(18,40))}
   else if(w===6){if(rnd()<.08+warm*.6){const e=walk('meer',at(10,0)),b=at(15,20);stay('meer','Zwischenahner Meer',e,b,true);walk('meer2',b)}else if(rnd()<go)rnd()<.5?walk('meer',at(11,0),{f:.2+rnd()*.35,name:'Samstagsrunde Richtung Ofen'}):walk('altstadt',at(14,0))}
   else if(w===0&&rnd()<go)walk('garten',at(14,0))
  }
  return out
 }
 // Lädt die Wege einmal und baut die Beispieljahre, für die App ohne Konto und die 3D-Seite.
 let ready=null
 const load=record=>ready||=fetch('demo-year.json').then(r=>{if(!r.ok)throw Error('Beispieldaten fehlen.');return r.json()}).then(d=>build(d.routes,record)).catch(e=>{ready=null;throw e})
 // Der jüngste Hinweg mit diesem Namen, für den ersten Blick und die Vorschläge
 const best=(list,name)=>list.filter(r=>r.kind==='track'&&r.name.startsWith(name)&&!/Rückweg/.test(r.name)).at(-1)
 return {build,load,best,TRIPS}
})()
if(typeof module==='object')module.exports=DemoYear
