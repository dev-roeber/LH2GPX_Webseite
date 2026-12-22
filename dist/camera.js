'use strict'
/* LH2GPX · Kameramotor (Atlas 2.0, A04). Rechnet nur Kamerawerte, erzeugt nie GPS-Punkte.
   Cine.track(frames,opts)  Kamerafahrt aus Wegpunkten je Bild: geglättete Lage und Richtung, Schnitt statt Flug bei GPS-Lücken
   Cine.spline(keys,f)      weiche Werte zwischen eigenen Kamerapunkten (kein Überschwingen, kürzester Winkelweg)
   Cine.player(opts)        Zustände: idle, transition, playing, paused, manual, error. Ein Lauf hat eine Nummer; Altes endet sofort. */
const Cine=(()=>{
 const rad=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=d=>((d%360)+540)%360-180
 const metres=(a,b)=>{const h=Math.sin((b[0]-a[0])*rad/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((b[1]-a[1])*rad/2)**2;return 12742e3*Math.asin(Math.min(1,Math.sqrt(h)))}
 const course=(a,b)=>{const y=Math.sin((b[1]-a[1])*rad)*Math.cos(b[0]*rad),x=Math.cos(a[0]*rad)*Math.sin(b[0]*rad)-Math.sin(a[0]*rad)*Math.cos(b[0]*rad)*Math.cos((b[1]-a[1])*rad);return (Math.atan2(y,x)/rad+360)%360}
 const unwrap=list=>{const o=[...list];for(let i=1;i<o.length;i++)o[i]=o[i-1]+wrap(o[i]-o[i-1]);return o}
 // Gleitendes Mittel, zweimal angewandt (glockenförmig). An Schnitten und Enden wird das Fenster beidseitig kleiner.
 function smooth(v,from,to,w){
  for(let pass=0;pass<2;pass++){const s=[0];for(let i=from;i<to;i++)s.push(s.at(-1)+v[i])
   for(let i=from;i<to;i++){const r=Math.min(w,i-from,to-1-i);v[i]=(s[i-from+r+1]-s[i-from-r])/(2*r+1)}}
 }
 /* frames: je Bild [lat,lon] oder null (Lücke). opts: fps, zoom, pitch, style follow|orbit|side|top */
 function track(frames,{fps=30,zoom=15,pitch=60,style='follow',start=0}={}){
  const n=frames.length,first=frames.findIndex(Boolean);if(first<0)return []
  const la=[],lo=[],gap=[],cut=[];let last=frames[first],was=false
  frames.forEach((p,i)=>{gap[i]=!p&&i>first;const q=p||last;cut[i]=i===0||(!!p&&was);was=gap[i];la[i]=q[0];lo[i]=i?lo[i-1]+wrap(q[1]-lo[i-1]):q[1];last=q})
  const edges=cut.flatMap((c,i)=>c?[i]:[]);edges.push(n)
  const bearing=new Array(n).fill(start),pace=new Array(n).fill(0),look=Math.round(fps*1.2)
  for(let e=0;e<edges.length-1;e++){const a=edges[e],b=edges[e+1]
   smooth(la,a,b,Math.round(fps*.45));smooth(lo,a,b,Math.round(fps*.45))
   let dir=null;for(let i=a;i<b;i++){const j=Math.min(b-1,i+look),k=Math.max(a,j-look),p=[la[k],lo[k]],q=[la[j],lo[j]];if(metres(p,q)>4){dir=course(p,q);if(i===a||bearing[a]===undefined)bearing[a]=dir}bearing[i]=dir??undefined;pace[i]=metres(p,q)}
   const known=bearing.slice(a,b).find(v=>v!==undefined)??(a?bearing[a-1]:start)
   for(let i=a;i<b;i++)bearing[i]=bearing[i]??(i>a?bearing[i-1]:known)
   const u=unwrap(bearing.slice(a,b));smooth(u,0,u.length,Math.round(fps*1.1));for(let i=a;i<b;i++)bearing[i]=u[i-a]
  }
  // Schneller unterwegs = etwas mehr Abstand, langsam = näher. Gemessen am mittleren Tempo dieses Wegs.
  const sorted=pace.filter(v=>v>4).sort((a,b)=>a-b),mid=sorted[sorted.length>>1]||0,far=pace.map(v=>mid&&v>4?clamp(Math.log2(v/mid)*.35,-.45,.7):0)
  for(let e=0;e<edges.length-1;e++)smooth(far,edges[e],edges[e+1],Math.round(fps*1.5))
  const shape={follow:[0,0,pitch],side:[72,.1,pitch],orbit:[null,-.7,Math.min(pitch,58)],top:[0,-.4,Math.min(pitch,28)]}[style]||[0,0,pitch]
  return la.map((lat,i)=>({f:n>1?i/(n-1):0,lat:clamp(lat,-85,85),lng:lo[i],bearing:shape[0]==null?start+360*i/Math.max(1,n-1):bearing[i]+shape[0],zoom:clamp(zoom+shape[1]-far[i],1,20),pitch:clamp(shape[2],0,80),cut:cut[i]&&i>0,gap:gap[i]}))
 }
 // Wert zwischen zwei Kamerabildern. Über einen Schnitt wird nicht interpoliert.
 function at(cams,f){
  const x=clamp(f,0,1)*(cams.length-1),i=Math.floor(x),a=cams[i],b=cams[i+1];if(!b||b.cut)return {...a,f}
  const t=x-i,m=k=>a[k]+(b[k]-a[k])*t;return {f,lat:m('lat'),lng:m('lng'),bearing:m('bearing'),zoom:m('zoom'),pitch:m('pitch'),gap:a.gap,cut:false}
 }
 const CH=['dx','dy','zoom','pitch','bearing']
 function spline(keys,f){
  const k=[...keys].sort((a,b)=>a.f-b.f);if(!k.length)return null
  const deg=unwrap(k.map(p=>p.bearing));k.forEach((p,i)=>{k[i]={...p,bearing:deg[i]}})
  if(f<=k[0].f)return {...k[0],f};if(f>=k.at(-1).f)return {...k.at(-1),f}
  let i=0;while(k[i+1].f<=f)i++
  const h=k[i+1].f-k[i].f,t=(f-k[i].f)/h,out={f}
  for(const c of CH){
   const d=j=>j<0||j>k.length-2?null:(k[j+1][c]-k[j][c])/Math.max(1e-9,k[j+1].f-k[j].f)
   const tan=(p,q)=>p==null||q==null?0:p*q<=0?0:2*p*q/(p+q) // harmonisches Mittel: monoton, kein Überschwingen, Ruhe an den Enden
   const m0=tan(d(i-1),d(i)),m1=tan(d(i),d(i+1)),a=t*t
   out[c]=(1+2*t)*(1-t)*(1-t)*k[i][c]+t*(1-t)*(1-t)*h*m0+a*(3-2*t)*k[i+1][c]+a*(t-1)*h*m1}
  return out
 }
 // Kamerapunkte liegen als Versatz zum Weg (Meter), nicht als Koordinaten.
 const place=(base,k)=>({...base,lat:clamp(base.lat+k.dy/111320,-85,85),lng:base.lng+k.dx/(111320*Math.max(.02,Math.cos(base.lat*rad))),zoom:clamp(k.zoom,1,20),pitch:clamp(k.pitch,0,80),bearing:k.bearing})
 const offset=(base,c)=>({dx:wrap(c.lng-base.lng)*111320*Math.cos(base.lat*rad),dy:(c.lat-base.lat)*111320,zoom:c.zoom,pitch:c.pitch,bearing:c.bearing})
 // Übergang von einer freien Kamera auf die Fahrt: kürzester Winkelweg, kein Zurückspringen.
 const blend=(a,b,t)=>{const e=t*t*(3-2*t),m=k=>a[k]+(b[k]-a[k])*e;return {...b,lat:m('lat'),lng:a.lng+wrap(b.lng-a.lng)*e,zoom:m('zoom'),pitch:m('pitch'),bearing:a.bearing+wrap(b.bearing-a.bearing)*e}}
 /* Anflug vom Globus: erst dreht sich die Erde zum Ziel, dann geht es hinunter, zuletzt neigt sich die Kamera.
    t = 1 ist genau die Zielkamera. */
 function descent(to,t,{zoom=1.5,turn=75}={}){
  const s=(a,b)=>{const x=clamp((t-a)/(b-a),0,1);return x*x*x*(x*(6*x-15)+10)},near=s(0,.6),low=Math.min(zoom,to.zoom)
  return {...to,lat:to.lat*(.55+.45*near),lng:to.lng-turn*(1-near),zoom:low+(to.zoom-low)*s(.08,1),pitch:to.pitch*s(.55,1),bearing:wrap(to.bearing)*s(.5,1)+(to.bearing-wrap(to.bearing))}
 }
 function player({ms,approach=null,camera,apply,read,onState=()=>{},still=()=>false,loop}){
  let state='idle',f=0,rate=1,halt=null,run=0,free=null,blendT=1,fall=1
  const set=(s,why)=>{if(s!==state){state=s;onState(s,why)}}
  const end=()=>{run++;halt?.();halt=null}
  const show=c=>{try{apply(c,f);return true}catch(e){end();console.warn(e);set('error');return false}}
  function play(from){
   if(state==='playing'||state==='transition')return;if(f>=1)f=0
   end();const id=run;free=read();blendT=free&&!still()?0:1;fall=from==='globe'&&approach&&!still()?0:1;if(!fall)blendT=1;let hold=0;set(blendT<1||!fall?'transition':'playing')
   halt=loop(dt=>{if(id!==run)return false
    if(fall<1){fall=Math.min(1,fall+dt/approach.ms);if(!show(approach.camera(fall)))return false;if(fall===1)set('playing');return}
    if(blendT<1){blendT=Math.min(1,blendT+dt/900);if(!show(blend(free,camera(f),blendT)))return false;if(blendT===1)set('playing');return}
    if(still()){hold+=dt;if(hold<1400)return;hold=0;f=Math.min(1,(Math.floor(f*8+1e-6)+1)/8)} // reduzierte Bewegung: acht Standbilder statt Flug
    else f=Math.min(1,f+dt/ms*rate)
    if(!show(camera(f)))return false
    if(f>=1){end();set('idle','end');return false}})
  }
  return {play,
   pause(why){if(state!=='playing'&&state!=='transition')return;end();set(why==='manual'?'manual':'paused')},
   seek(v){f=clamp(v,0,1);if(state==='playing'||state==='transition'){blendT=fall=1;set('playing')}else if(state!=='idle')set('paused');show(camera(f))},
   stop(){end();set('idle','stop')},set rate(v){rate=clamp(+v||1,.25,8)},get rate(){return rate},get f(){return f},get state(){return state}}
 }
 return {track,at,descent,spline,place,offset,blend,player,wrap,metres}
})()
if(typeof module!=='undefined')module.exports=Cine
