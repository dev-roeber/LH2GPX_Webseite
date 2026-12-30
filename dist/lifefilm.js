'use strict'
/* LH2GPX · Lebensfilm: alle Wege aller Jahre wachsen als Lichtspuren über den Globus, Reisen bekommen eine eigene Einstellung.
   Jedes Bild hängt nur von der Filmzeit t ab. Wiedergabe, Regler und MP4 zeigen deshalb genau dasselbe.
   LifeFilm.ways(tage)   Wege ohne GPS-Lücken und Privatzonen, vereinfacht
   LifeFilm.plan(...)    Drehbuch: Einstellungen und Wachstumszeit je Weg
   LifeFilm.open()       Vollbild. Der Film entsteht auf dem Gerät und wird nicht hochgeladen. */
const LifeFilm=(()=>{
 const E=typeof Engine==='object'?Engine:require('./engine.js'),R=typeof Rhythm==='object'?Rhythm:require('./rhythm.js'),K=typeof Core==='object'?Core:require('./core.js')
 const rad=Math.PI/180,DAY=864e5,INTRO=4.5,OUTRO=11,SHOT=3,MIN=2.4,FAR=3e4,FERN=3e5,HOP=1500,FLIGHT=15e4,STEEP=1.35,LENGTHS={short:35,mid:60,long:100},MOST={short:50,mid:110,long:180}
 const MONTH=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember']
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),ease=x=>{x=clamp(x,0,1);return x*x*x*(x*(6*x-15)+10)}
 const mx=lon=>(lon+180)/360,my=lat=>.5-Math.log(Math.tan(Math.PI/4+clamp(lat,-85,85)*rad/2))/(2*Math.PI),lonOf=x=>x*360-180,latOf=y=>(2*Math.atan(Math.exp((.5-y)*2*Math.PI))-Math.PI/2)/rad

 /* ---------- Wege ---------- */
 // Punkte näher als tol Meter am letzten entfallen. Reicht das Budget nicht, wird tol größer: kein Weg fällt ganz weg.
 function thin(line,tol){const out=[line[0]];for(let i=1;i<line.length-1;i++)if(K.meters(line[i],out.at(-1))>=tol)out.push(line[i]);out.push(line.at(-1));return out}
 /* Je Tag ein Eintrag: lines aufgezeichnete Stücke, dots einzelne Orte (Aufenthalte, weit auseinander liegende Punkte), path die Reihenfolge.
    hop verbindet zwei Orte ohne Aufzeichnung dazwischen. Der Film zeichnet sie gestrichelt und ab FLIGHT als Bogen über der Erde. */
 function ways(ds,{hidden=()=>false,budget=150000}={}){
  const list=[];let last=null
  for(const d of ds.filter(d=>/^\d{4}-/.test(d.day)).sort((a,b)=>a.day.localeCompare(b.day))){
   const items=d.items.filter(r=>r.pts?.length).sort((a,b)=>(a.start??0)-(b.start??0)),tracks=items.filter(r=>r.kind==='track'&&r.pts.length>1),lines=[],dots=[],path=[],cells=new Set()
   const covered=r=>r.start!=null&&tracks.some(q=>q.start!=null&&Math.min(q.end,r.end)-Math.max(q.start,r.start)>=(r.end-r.start)*.5)
   const dot=p=>{const k=Math.round(p[0]*500)+'|'+Math.round(p[1]*500);if(!cells.has(k)){cells.add(k);dots.push([p[0],p[1]]);path.push({dot:dots.length-1})}}
   // Sprung zum nächsten Ort: nur mit Uhrzeit, höchstens 5 Tage und nicht schneller als ein Flugzeug, sonst ist es ein Messfehler.
   const go=(p,t)=>{if(last&&t!=null&&last.t!=null&&t>=last.t&&t-last.t<=5*DAY){const m=K.meters(last.p,p);if(m>=HOP&&m/Math.max(1,(t-last.t)/1000)<330)path.push({hop:[last.p,[p[0],p[1]]],m})}}
   const stay=(p,t)=>{if(last?.t==null||t==null||t>=last.t)last={p:[p[0],p[1]],t}}
   for(const r of items){
    if(r.kind==='track'&&r.pts.length>1){
     let l=[],b=null;const end=()=>{if(l.length>1){path.push({line:lines.length});lines.push(l);stay([l.at(-1)[0],E.wrap(l.at(-1)[1])],b[2])}else if(l.length)dot(b),stay(b,b[2]);l=[]}
     for(const p of r.pts){if(hidden(p)){end();b=null;continue}if(b&&E.gap(b,p))end();if(!l.length){go(p,p[2]);l.push([p[0],p[1]])}else l.push([p[0],l.at(-1)[1]+E.wrap(p[1]-l.at(-1)[1])]);b=p}
     end()
    }else if(r.kind==='activity'&&r.pts.length>1){
     if(covered(r))continue
     for(const [p,t] of [[r.pts[0],r.start??null],[r.pts.at(-1),r.end??null]])if(!hidden(p)){go(p,t);dot(p);stay(p,t)}
    }else if(!hidden(r.pts[0])){go(r.pts[0],r.start??null);dot(r.pts[0]);stay(r.pts[0],r.end??r.start??null)}
   }
   if(lines.length||dots.length)list.push({day:d.day,m:Number.isFinite(d.m)?d.m:items.reduce((s,r)=>s+(r.kind==='track'||r.kind==='activity'&&!covered(r)?r.m||0:0),0),lines,dots,path})
  }
  for(let tol=25;;tol*=1.7){
   let n=0;const out=list.map(w=>{const lines=w.lines.map(l=>thin(l,tol));for(const l of lines)n+=l.length-1;return {...w,lines}})
   if(n<=budget||tol>5000)return out
  }
 }
 // Ausschnitt ohne die äußersten Ausreißer.
 function area(list,cut=.04){
  const la=[],lo=[];let ref=null
  for(const w of list)for(const l of [...w.lines,w.dots||[]]){const step=Math.max(1,Math.floor(l.length/60));for(let i=0;i<l.length;i+=step){ref??=l[i][1];la.push(l[i][0]);lo.push(ref+E.wrap(l[i][1]-ref))}}
  if(!la.length)return null
  const by=(a,b)=>a-b,q=(v,f)=>v[Math.round((v.length-1)*f)];la.sort(by);lo.sort(by)
  return {s:q(la,cut),n:q(la,1-cut),w:q(lo,cut),e:q(lo,1-cut)}
 }
 const mid=b=>[(b.s+b.n)/2,(b.w+b.e)/2]
 /* Reiseziel: An- und Abreisetag enthalten auch Punkte daheim und beim Umsteigen. Sonst läge der Ausschnitt mitten auf dem Atlantik. */
 function goal(list,h){
  const all=[];for(const w of list)for(const l of [...w.lines,w.dots]){const step=Math.max(1,Math.floor(l.length/40));for(let i=0;i<l.length;i+=step)all.push({p:l[i],m:h?K.meters(l[i],h):0,day:w.day})}
  if(!all.length)return null
  const med=all.map(x=>x.m).sort((a,b)=>a-b)[all.length>>1],keep=all.filter(x=>x.m>=med*.4),box=area([{lines:[],dots:[]},...keep.map(x=>({lines:[],dots:[x.p]}))],keep.length>40?.03:0)
  const cell=new Map();for(const x of keep){const k=Math.round(x.p[0]*3)+'|'+Math.round(x.p[1]*3),c=cell.get(k)||{p:x.p,days:new Set()};c.days.add(x.day);cell.set(k,c)}
  return {box,m:med,hub:[...cell.values()].sort((a,b)=>b.days.size-a.days.size)[0].p}
 }

 /* ---------- Drehbuch ----------
    Fernreisen (ab FERN) kommen immer vor, nur im kurzen Film nach Platz, die weitesten zuerst, danach übrige Reisen (höchstens vier je Jahr). pick wählt sie von Hand.
    Jedes Jahr hat mindestens eine Einstellung. Reicht die Länge nicht, wächst der Film bis most. Was keine eigene Einstellung bekommt,
    leuchtet zu Beginn der nächsten auf. */
 function plan({ways:list,trips=[],home=()=>null,secs=60,most=secs,pick=null}){
  if(!list.length)return null
  const years=[...new Set(list.map(w=>w.day.slice(0,4)))],tips=w=>[...w.lines.flatMap(l=>[l[0],l[l.length>>1],l.at(-1)]),...w.dots]
  const near=w=>{const h=home(w.day);return !!h&&tips(w).every(p=>K.meters(p,h)<FAR)}
  const tag=list.map(w=>({w,trip:trips.findIndex(t=>w.day>=t.from&&w.day<=t.to),near:near(w)}));trips=[...trips]
  // Weit weg, aber nicht als Reise erkannt (sehr lange Aufenthalte, ein einzelner Tag): bekommt trotzdem eine.
  let run=null;for(const x of tag){if(x.trip>=0)continue;const h=home(x.w.day);if(x.near||!h||!(K.meters(tips(x.w).at(-1),h)>=FERN)){run=null;continue}
   if(run&&R.ms(x.w.day)-R.ms(run.to)<=3*DAY)run.to=x.w.day;else trips.push(run={from:x.w.day,to:x.w.day});x.trip=trips.indexOf(run)}
  const rank=trips.map((t,i)=>{const rows=tag.filter(x=>x.trip===i&&!x.near);if(!rows.length)return null;const g=goal(rows.map(x=>x.w),home(t.from));if(!g)return null
   return {...g,i,from:t.from,to:t.to,year:t.from.slice(0,4),way:rows.reduce((s,x)=>s+x.w.m,0),score:Math.log10(1+g.m/1000)*2+Math.log10(1+rows.reduce((s,x)=>s+x.w.m,0)/1000)+(g.m>=FERN?10:0)}}).filter(Boolean).sort((a,b)=>b.score-a.score)
  const IO=INTRO+OUTRO,on=new Map(),per={},want=pick?rank.filter(r=>pick.includes(r.from)):rank.filter(r=>r.m>=FERN||(per[r.year]=(per[r.year]||0)+1)<=4)
  const need=()=>{const has=new Set([...on.values()].map(r=>r.year));return on.size+years.filter(y=>!has.has(y)).length+1},ceil=pick?1e9:most-IO
  for(const r of want){const was=need();on.set(r.i,r);if(!pick&&(r.m<FERN||most<90)&&need()>was&&need()*MIN>ceil)on.delete(r.i)}
  const segs=[];for(const x of tag){const t=on.get(x.trip),key=t?'t'+t.i:'y'+x.w.day.slice(0,4);if(segs.at(-1)?.key!==key)segs.push({key,trip:t?trips[t.i]:null,info:t,year:x.w.day.slice(0,4),rows:[]});segs.at(-1).rows.push(x)}
  const usual=segs.filter(s=>!s.trip).sort((a,b)=>b.rows.length-a.rows.length),seen=new Set([...on.values()].map(r=>r.year)),must=new Set(segs.filter(s=>s.trip));must.add(segs.at(-1))
  for(const s of usual)if(!seen.has(s.year)){seen.add(s.year);must.add(s)}
  const count=on.size+years.length,ride=Math.max(clamp(count*SHOT,Math.max(secs-IO,years.length*1.6),Math.max(ceil,secs-IO)),must.size*(on.size?2:1.6)),slots=Math.floor(ride/SHOT),first=new Set()
  for(const s of usual)if(!must.has(s)&&!first.has(s.year)&&must.size<slots){first.add(s.year);must.add(s)}
  for(const s of usual)if(!must.has(s)&&must.size<slots)must.add(s)
  const shots=[];let lead=[];for(const s of segs){if(!must.has(s)){lead.push(...s.rows);continue}shots.push({...s,lead});lead=[]}
  for(const s of shots){
   const plain=s.rows.filter(x=>x.trip<0),pool=plain.length?plain:s.rows,close=pool.filter(x=>x.near)
   s.box=s.info?s.info.box:area((close.length>=pool.length*.3?close:pool).map(x=>x.w),.02);s.weight=Math.sqrt(s.rows.reduce((a,x)=>a+x.w.m,0)+1)*(s.trip?1.4:1)
   if(s.info){s.km=s.info.m;s.hub=s.info.hub;s.way=s.info.way}
  }
  const big=Math.max(...shots.map(s=>s.weight));for(const s of shots)s.weight=Math.max(s.weight,big*.12)
  const all=shots.reduce((a,s)=>a+s.weight,0),floor=Math.min(SHOT*.85,ride/shots.length),extra=ride-floor*shots.length
  let t=INTRO,m=0;const out=[],put=(x,t0,t1)=>{m+=x.w.m;out.push({...x.w,t0,t1,sum:m,near:x.near,trip:x.trip,year:x.w.day.slice(0,4)})}
  shots.forEach((s,i)=>{
   s.from=t;t+=floor+extra*s.weight/all;s.to=t
   const km=i?K.meters(mid(shots[i-1].box),mid(s.box))/1000:0;s.fly=Math.min((s.to-s.from)*.55,i?clamp(.8+.45*Math.log10(1+km/20),.8,2.2):1.8)
   s.lead.forEach((x,j)=>{const a=s.from+s.fly*.3*j/s.lead.length;put(x,a,a+.3)});s.a=out.length
   // Die Anreise wächst während des Kameraflugs, danach folgen die Tage nacheinander und überlappen sich beim Wachsen.
   const rows=[...s.rows],air=x=>x.w.path.some(q=>q.m>=FLIGHT);if(s.trip&&i&&rows.length>1&&air(rows[0]))put(rows.shift(),s.from+s.fly*.32,s.from+s.fly*1.05)
   const a=s.from+s.fly*.6,span=s.to-.15-a,grow=clamp(Math.max(span*.3,span/rows.length),.2,rows.length<4?span:1.2),w=rows.map(x=>Math.sqrt(x.w.m)+1),sum=w.reduce((x,y)=>x+y,0);let c=0
   rows.forEach((x,j)=>{const t0=a+(span-grow)*c/sum;c+=w[j];put(x,t0,t0+grow)});s.b=out.length
   delete s.rows;delete s.weight;delete s.lead;delete s.info;delete s.key
  })
  // Fahrt durch die Reise: Schwerpunkt der ersten und der letzten Tage, dazwischen gleitet die Kamera.
  for(const s of shots)if(s.trip&&s.b-s.a>1){const c=mid(s.box),cut=l=>{const b=area(l,0);if(!b)return null;const q=mid(b),lo=c[1]+E.wrap(q[1]-c[1]);return [clamp(q[0],s.box.s,s.box.n),clamp(lo,s.box.w,s.box.e)]},rows=out.slice(s.a,s.b),k=Math.max(1,Math.round(rows.length*.25)),keep=w=>({lines:w.lines.map(l=>l.filter(q=>q[0]>=s.box.s&&q[0]<=s.box.n&&Math.abs(E.wrap(q[1]-c[1]))<=(s.box.e-s.box.w)/2+1e-6)).filter(l=>l.length),dots:w.dots.filter(q=>q[0]>=s.box.s&&q[0]<=s.box.n&&Math.abs(E.wrap(q[1]-c[1]))<=(s.box.e-s.box.w)/2+1e-6)})
   const a=cut(rows.slice(0,k).map(keep)),b=cut(rows.slice(-k).map(keep));if(a&&b)s.dolly=[a[0]-c[0],a[1]-c[1],b[0]-c[0],b[1]-c[1]]}
  const days=[];let last='';for(const w of out){if(w.day!==last)days.push(w.t0);last=w.day}
  const best=out.reduce((a,w)=>w.m>(a?.m||0)?w:a,null),far=rank.reduce((a,r)=>r.m>(a?.m||0)?r:a,null)
  return {years,shots,trips:rank.length,all:rank.map(({i,from,to,m,way,hub})=>({from,to,m,way,hub,on:on.has(i)})).sort((a,b)=>b.from.localeCompare(a.from)),best:best&&{day:best.day,m:best.m},far:far&&{from:far.from,m:far.m},ways:out,days,ride:[INTRO,t],secs:t+OUTRO,m,box:area(out,0)}
 }

 // Stand zur Filmzeit t: letzter begonnener Weg, Kilometer, Tage.
 const upto=(v,t,get)=>{let a=0,b=v.length;while(a<b){const c=(a+b)>>1;get(v[c])<=t?a=c+1:b=c}return a}
 function state(p,t){
  const i=upto(p.ways,t,w=>w.t0)-1,s=upto(p.shots,t,s=>s.from)-1;let m=i<0?0:p.ways[i].sum
  for(let j=i;j>=0&&p.ways[j].t1>t-2;j--)if(p.ways[j].t1>t)m-=p.ways[j].m*(1-(t-p.ways[j].t0)/(p.ways[j].t1-p.ways[j].t0))
  return {part:t<p.ride[0]?'intro':t>=p.ride[1]?'outro':'ride',shot:clamp(s,0,p.shots.length-1),day:p.ways[Math.max(0,i)].day,m:Math.max(0,m),days:upto(p.days,t,x=>x)}
 }

 /* ---------- Kamera ---------- */
 const globeZoom=(lat,w,h,part=.41)=>Math.log2(part*Math.min(w,h)*2*Math.PI*Math.cos(lat*rad)/512)
 function fit(b,w,h,max=11.4){
  const dx=Math.max(1e-6,mx(b.e)-mx(b.w)),dy=Math.max(1e-6,my(b.s)-my(b.n)),lat=clamp(latOf((my(b.s)+my(b.n))/2),-75,75)
  return {lat,lng:(b.w+b.e)/2,zoom:clamp(Math.log2(Math.min(w*.7/dx,h*.5/dy)/512),globeZoom(lat,w,h),max)}
 }
 // Weicher Bogen zwischen zwei Blicken (van Wijk und Nuij): weit weg heißt erst hinaus, dann hinüber, dann hinunter.
 function arc(a,b,k,w,h){
  const rho=1.3,x0=mx(a.lng),y0=my(a.lat),w0=w/512/2**a.zoom,w1=w/512/2**b.zoom,dx=E.wrap(b.lng-a.lng)/360,dy=my(b.lat)-y0,d=Math.hypot(dx,dy);let f,ww
  if(d<1e-7){f=k;ww=w0*Math.pow(w1/w0,k)}
  else{const r2=rho*rho,r4=r2*r2,b0=(w1*w1-w0*w0+r4*d*d)/(2*w0*r2*d),b1=(w1*w1-w0*w0-r4*d*d)/(2*w1*r2*d),r0=-Math.asinh(b0),r1=-Math.asinh(b1),S=(r1-r0)/rho,s=k*S
   ww=w0*Math.cosh(r0)/Math.cosh(rho*s+r0);f=w0/(r2*d)*(Math.cosh(r0)*Math.tanh(rho*s+r0)-Math.sinh(r0))}
  const lat=latOf(y0+dy*f),low=globeZoom(lat,w,h),z=Math.log2(w/512/ww)
  return {lat,lng:lonOf(x0+dx*f),zoom:Math.max(z,Math.min(low,a.zoom,b.zoom)),pitch:Math.max(0,a.pitch+(b.pitch-a.pitch)*k)*(1-.7*Math.sin(Math.PI*k)*clamp(d*12,0,1)),bearing:a.bearing+E.wrap(b.bearing-a.bearing)*k}
 }
 /* Gelände wächst beim Anflug auf eine Reise aus der Ebene und sinkt beim Abflug zurück. 0 bis 1, -1 = ausgeschaltet. */
 const hilly=(s,w,h)=>!!s?.trip&&fit(s.box,w,h,12.6).zoom>=8
 function ground(p,t,w,h){
  if(t<p.ride[0]||t>p.ride[1]+2.6)return -1
  const i=t>=p.ride[1]?p.shots.length:upto(p.shots,t,s=>s.from)-1,s=p.shots[i],from=s?s.from:p.ride[1],fly=s?s.fly:2.6
  if(t<from+fly*.3)return hilly(p.shots[i-1],w,h)?1-ease((t-from)/(fly*.3)):-1
  return s&&t>=from+fly*.4&&hilly(s,w,h)?ease((t-from-fly*.6)/Math.min(1.1,(s.to-from)*.4)):-1
 }
 function director(p,w,h){
  const pose=(i,t)=>{ // -1 Vorspann, n Abspann
   if(i<0){const b=fit(p.shots[0].box,w,h),k=clamp(t/INTRO,0,1);return {lat:b.lat*.7,lng:b.lng-95*(1-k)-12,zoom:globeZoom(b.lat*.7,w,h,.33+.09*ease(k)),pitch:0,bearing:0}}
   if(i>=p.shots.length){const b=fit(p.box,w,h,9.5),k=clamp((t-p.ride[1])/OUTRO,0,1);if(b.zoom>3)return {...b,zoom:b.zoom-.15+.1*k,pitch:b.zoom>4?48:0,bearing:-22+44*k}
    const [la,lo]=mid((p.shots.findLast(s=>!s.trip)||p.shots.at(-1)).box);const from=mid(p.shots.at(-1).box)[1]+60,turn=160+(((lo-from-160)%360)+360)%360;return {lat:la*.6,lng:from+turn*ease(k/.92),zoom:globeZoom(la*.6,w,h,w<h?.41:.36),pitch:0,bearing:0}} // eine Drehung, am Ende steht der gewohnte Ort vorn
   const s=p.shots[i],k=(t-s.from)/(s.to-s.from),dir=i%2?-1:1,b=fit(s.box,w,h,s.trip?12.6:11.4),deep=b.zoom>4,turn=s.trip?22:12;const glide=ease(k)*.7+clamp(k,0,1)*.3,go=s.dolly&&deep?j=>.45*(s.dolly[j]+(s.dolly[j+2]-s.dolly[j])*glide):()=>0;return {...b,lat:b.lat+go(0),lng:b.lng+go(1),zoom:b.zoom+(s.trip?-.05+.45*k:.16*k),pitch:deep?(s.trip?(b.zoom>=8?60:52):42):0,bearing:deep?dir*turn*(2*k-1):0}
  }
  return t=>{
   const n=p.shots.length,i=t<p.ride[0]?-1:t>=p.ride[1]?n:upto(p.shots,t,s=>s.from)-1;if(i<0)return {...pose(-1,t),el:0}
   const from=i===n?p.ride[1]:p.shots[i].from,fly=i===n?2.6:p.shots[i].fly,k=(t-from)/fly,up=ground(p,t,w,h)
   return {...(k>=1?pose(i,t):arc(pose(i-1,t),pose(i,t),ease(k),w,h)),up,el:Math.max(0,up)*STEEP*(p.shots[k<.3?i-1:i]?.el||0)}
  }
 }

 /* ---------- Farben je Jahr: von Violett (früh) bis Orange (zuletzt) ---------- */
 const RAMP=[[150,118,255],[78,160,255],[48,214,200],[150,224,96],[255,200,72],[255,122,61]]
 function color(i,n){const x=(n>1?i/(n-1):1)*(RAMP.length-1),a=Math.min(RAMP.length-2,Math.floor(x));return RAMP[a].map((v,k)=>Math.round(v+(RAMP[a+1][k]-v)*(x-a)))}

 /* ---------- Lichtspuren (eigene Ebene in MapLibre) ----------
    Je Teilstück eine Kapsel, die im Shader wächst, weiß glüht und auf die Jahresfarbe abkühlt. Erst der Schein aus groben
    Teilstücken (hellster Wert gewinnt, nichts brennt aus), darüber die feine Linie: das jüngste Jahr liegt oben.
    Dritter Satz: Orte, gestrichelte Verbindungen, Flugbögen über der Erde und die Lichtsäulen im Abspann. Alpha der Farbe = Art. */
 const STRIDE=36,KIND={again:0,dot:64,hop:128,pole:192,line:255}
 function pen(n){
  const buf=new ArrayBuffer(n*STRIDE),f=new Float32Array(buf),u=new Uint8Array(buf);let k=0
  return {buf,f,get n(){return k},put(a,b,ea,eb,t0,t1,c,kind){f.set([a[0],a[1],b[0],b[1],ea,eb,t0,t1],k*9);u.set([...c,kind],k*STRIDE+32);k++}}
 }
 const XY=q=>[mx(q[1]),my(q[0])]
 // Zeitanteile innerhalb eines Tages: lange Sprünge sollen kurze Wege nicht verdrängen, deshalb zählt die Wurzel.
 function clock(w){
  const len=w.path.map(q=>q.dot!=null?0:Math.sqrt(q.hop?q.m:w.lines[q.line].reduce((s,p,i,l)=>i?s+K.meters(l[i-1],p):0,0))),sum=len.reduce((a,b)=>a+b,0);let c=0
  return len.map(v=>{const a=sum?c/sum:0;c+=v;return [w.t0+(w.t1-w.t0)*a,w.t0+(w.t1-w.t0)*(sum?c/sum:1)]})
 }
 function pieces(p,tol){
  // Lange Teilstücke unterteilen, sonst schneiden sie durch die Erdkugel.
  const split=(a,b)=>Math.max(1,Math.ceil(Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))/1.5)),rows=p.ways.map(w=>tol?w.lines.map(l=>thin(l,tol)):w.lines),ends=[];let n=0
  for(const ls of rows){for(const l of ls)for(let i=1;i<l.length;i++)n+=split(l[i-1],l[i]);ends.push(n)}
  const P=pen(n),seen=new Set(),cell=q=>Math.round(q[0]*1500)*1e6+Math.round(q[1]*1000)
  p.ways.forEach((w,wi)=>{
   const c=color(p.years.indexOf(w.year),p.years.length),at=clock(w)
   w.path.forEach((s,si)=>{if(s.line==null)return;const l=rows[wi][s.line],[t0,t1]=at[si];let sum=0,d=0;for(let i=1;i<l.length;i++)sum+=K.meters(l[i-1],l[i])
    const T=v=>t0+(t1-t0)*Math.min(1,v/(sum||1))
    for(let i=1;i<l.length;i++){
     const a=l[i-1],b=l[i],q=split(a,b),m=K.meters(a,b)/q,x=cell(a),y=cell(b),key=w.year+(x<y?x+'|'+y:y+'|'+x),again=seen.has(key),A=XY(a),B=XY(b),v=j=>[A[0]+(B[0]-A[0])*j/q,A[1]+(B[1]-A[1])*j/q];seen.add(key)
     // Schon im selben Jahr gegangene Stücke (again) glühen nur kurz auf, danach leuchtet das erste weiter.
     for(let j=0;j<q;j++){P.put(v(j),v(j+1),0,0,T(d),T(d+m),c,again?KIND.again:KIND.line);d+=m}
    }})
  })
  return {buf:P.buf,f:P.f,n:P.n,ends}
 }
 // Punkte auf dem Großkreis, Länge fortlaufend auch über die Datumsgrenze.
 function great(a,b,n){
  const v=([la,lo])=>[Math.cos(la*rad)*Math.cos(lo*rad),Math.cos(la*rad)*Math.sin(lo*rad),Math.sin(la*rad)],A=v(a),B=v(b),w=Math.acos(clamp(A[0]*B[0]+A[1]*B[1]+A[2]*B[2],-1,1));let lon=a[1]
  return Array.from({length:n+1},(_,i)=>{const k=i/n,s=Math.sin(w)||1,x=w<1e-6?1-k:Math.sin((1-k)*w)/s,y=w<1e-6?k:Math.sin(k*w)/s,q=A.map((c,j)=>c*x+B[j]*y);lon+=E.wrap(Math.atan2(q[1],q[0])/rad-lon);return [Math.atan2(q[2],Math.hypot(q[0],q[1]))/rad,lon]})
 }
 // Orte abseits von daheim, je Feld von etwa 60 km die Zahl der Tage: daraus werden die Säulen im Abspann.
 function places(p){
  const at=new Map();for(const w of p.ways){if(w.near)continue;const mine=new Set();for(const q of [...w.lines.map(l=>l[l.length>>1]),...w.dots]){const lo=E.wrap(q[1]),k=Math.round(q[0]*1.8)+'|'+Math.round(lo*1.8*Math.cos(q[0]*rad));if(mine.has(k))continue;mine.add(k);const c=at.get(k)||{p:[q[0],lo],days:0,year:w.year};c.days++;at.set(k,c)}}
  const list=[...at.values()].sort((a,b)=>b.days-a.days).slice(0,70),b=p.box,size=K.meters([b.s,b.w],[b.n,Math.min(b.e,b.w+179)]),top=Math.min(8e5,size*.16),max=Math.sqrt(list[0]?.days||1)
  return list.map((c,i)=>({...c,h:top*(.25+.75*Math.sqrt(c.days)/max),t:p.ride[1]+1.6+2.6*i/list.length}))
 }
 function air(p){
  const parts=m=>m<FLIGHT?2*clamp(Math.round(m/6000),2,10)+1:2*clamp(Math.round(m/9e4),12,60)+1,poles=places(p),ends=[],seen=new Set();let n=poles.length
  for(const w of p.ways)n+=w.path.reduce((s,q)=>s+(q.dot!=null?1:q.hop?parts(q.m):0),0)
  const P=pen(n),key=q=>Math.round(q[0]*60)+'|'+Math.round(q[1]*60)
  for(const w of p.ways){
   const c=color(p.years.indexOf(w.year),p.years.length),at=clock(w)
   w.path.forEach((s,i)=>{const [t0,t1]=at[i]
    if(s.dot!=null){const q=w.dots[s.dot],k=w.year+Math.round(q[0]*400)+'|'+Math.round(q[1]*400);if(seen.has(k))return;seen.add(k);const x=XY(q);P.put(x,x,0,0,t0,t0+.01,c,KIND.dot)}
    else if(s.hop){const far=s.m>=FLIGHT,k=w.year+[key(s.hop[0]),key(s.hop[1])].sort().join('_');if(!far&&seen.has(k))return;seen.add(k)
     const q=parts(s.m),line=great(...s.hop,q),top=far?Math.min(9e5,s.m*.13):0,e=j=>top*Math.sin(Math.PI*j/q)
     for(let j=0;j<q;j+=2)P.put(XY(line[j]),XY(line[j+1]),e(j),e(j+1),t0+(t1-t0)*j/q,t0+(t1-t0)*(j+1)/q,c,KIND.hop)}})
   ends.push(P.n)
  }
  for(const s of poles){const x=XY(s.p);P.put(x,x,0,s.h,s.t,s.t+.9,color(p.years.indexOf(s.year),p.years.length),KIND.pole)}
  return {buf:P.buf,f:P.f,n:P.n,ends,total:P.n}
 }
 function lights(p){
  const sets=[pieces(p,120),pieces(p,0),air(p)],shaders=new Map();let gl=null,vaos=[],datas=[],corner=null,begun=0
  const layer={id:'life-lights',type:'custom',renderingMode:'2d',now:0,scale:1,all:0,lift:0,air:1,sets,count:sets.map(s=>s.n),
   at(t,c){layer.now=t;begun=upto(p.ways,t,w=>w.t0);layer.all=clamp((t-p.ride[1])/2,0,1);if(c){layer.lift=Math.max(0,c.up??0)*STEEP;layer.air=1-ease((c.zoom-6.5)/2)}},
   // Höhen einer Einstellung nachtragen: Die Spuren liegen dann auf dem Gelände.
   raise(i,k,h){const {f}=sets[i];f[k*9+4]=h[0];f[k*9+5]=h[1]},
   flush(i,a,b){if(!gl||b<=a)return;gl.bindBuffer(gl.ARRAY_BUFFER,datas[i]);gl.bufferSubData(gl.ARRAY_BUFFER,a*STRIDE,new Uint8Array(sets[i].buf,a*STRIDE,(b-a)*STRIDE));gl.bindBuffer(gl.ARRAY_BUFFER,null)},
   onAdd(_,g){
    gl=g;corner=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,corner);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,-1,0,1,1,-1,1,1]),gl.STATIC_DRAW);datas=[]
    vaos=sets.map(s=>{
     const vao=gl.createVertexArray(),data=gl.createBuffer();datas.push(data);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,corner);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0)
     gl.bindBuffer(gl.ARRAY_BUFFER,data);gl.bufferData(gl.ARRAY_BUFFER,s.f,gl.DYNAMIC_DRAW)
     for(const [i,size,type,norm,off] of [[1,4,gl.FLOAT,false,0],[2,4,gl.FLOAT,false,16],[3,4,gl.UNSIGNED_BYTE,true,32]]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,type,norm,STRIDE,off);gl.vertexAttribDivisor(i,1)}
     gl.bindVertexArray(null);return vao})
    gl.bindBuffer(gl.ARRAY_BUFFER,null)
   },
   reset(){shaders.clear();vaos=[];datas=[];corner=null;gl=null}, // nach einem Grafikverlust sind die alten Objekte ungültig
   onRemove(){if(gl)for(const s of shaders.values())gl.deleteProgram(s.prog);for(const b of corner?[corner,...datas]:[])gl.deleteBuffer(b);for(const v of vaos)gl.deleteVertexArray(v);shaders.clear();vaos=[];datas=[];corner=null;gl=null},
   shader(d){
    if(shaders.has(d.variantName))return shaders.get(d.variantName)
    const vs='#version 300 es\n'+d.vertexShaderPrelude+'\n'+d.define+`
layout(location=0) in vec2 a_corner;layout(location=1) in vec4 a_line;layout(location=2) in vec4 a_lift;layout(location=3) in vec4 a_color;
uniform highp vec2 u_size;uniform highp float u_now;uniform highp float u_px;uniform highp float u_all;uniform highp float u_halo;uniform highp float u_lift;uniform highp float u_air;
out highp vec3 v_at;out highp float v_wide;out highp float v_heat;out highp float v_fade;out mediump vec3 v_color;
// Höhe e in Metern. Die flache Karte rechnet in Anteilen der Weltbreite, die Kugel in Metern.
vec4 at(vec2 p,float e){
 float s=cosh(6.2831853*(0.5-p.y))/40030228.9;
#ifdef GLOBE
 if(u_projection_transition>0.999)return projectTileWithElevation(p,e);
 // Übergang Kugel zu Karte: beide Anteile getrennt anheben, sonst löschen sich große Zahlen ungenau aus.
 float x=p.x*6.2831853+3.1415927,y=2.0*atan(exp(3.1415927-p.y*6.2831853))-1.5707963;
 vec4 P=projectTile(p),up=u_projection_matrix*vec4(vec3(sin(x)*cos(y),sin(y),cos(x)*cos(y))*(e/6371008.8),0.0);
 P.xyw+=u_projection_transition*up.xyw+(1.0-u_projection_transition)*(u_projection_fallback_matrix*vec4(0.0,0.0,e*s,0.0)).xyw;
 return P;
#else
 return projectTileWithElevation(p,e*s);
#endif
}
void main(){
 float heat=exp(-max(u_now-a_lift.w,0.0)*1.6),kind=a_color.a;v_at=vec3(0.0);v_wide=1.0;v_heat=heat;v_fade=1.0;v_color=vec3(0.0);
 bool again=kind<0.1,dot_=kind>0.1&&kind<0.35,hop=kind>0.35&&kind<0.6,pole=kind>0.6&&kind<0.9;
 if(u_now<=a_lift.z||(again&&heat<0.03)||(hop&&u_air<0.01&&a_lift.x+a_lift.y>0.0)){gl_Position=vec4(2.0,2.0,2.0,1.0);return;}
 float g=clamp((u_now-a_lift.z)/max(a_lift.w-a_lift.z,1e-4),0.0,1.0);if(pole)g=1.0-pow(1.0-g,3.0);
 bool land=!hop&&!pole;vec2 e=land?a_lift.xy*u_lift:a_lift.xy;
 vec4 A=at(a_line.xy,e.x),B=at(mix(a_line.xy,a_line.zw,g),mix(e.x,e.y,g));
 if(A.w<1e-4||B.w<1e-4){gl_Position=vec4(2.0,2.0,2.0,1.0);return;}
 vec4 P=a_corner.x<0.5?A:B;
 vec2 d=(B.xy/B.w-A.xy/A.w)*u_size*0.5;float l=length(d);d=l>1e-3?d/l:vec2(1.0,0.0);
 float fade=again?heat:1.0,core=1.3+1.3*heat+1.2*u_all,glow=7.0+9.0*heat+6.0*u_all;
 if(dot_){core=2.6+3.0*heat+u_all;glow=9.0+14.0*heat+4.0*u_all;}
 if(hop){core=1.0+1.8*heat+0.5*u_all;glow=5.0+13.0*heat+3.0*u_all;v_fade=mix(1.0,u_air,step(1.0,a_lift.x+a_lift.y))*(0.5+0.5*max(heat,u_all*0.6));}
 if(pole){core=2.2+1.6*heat;glow=11.0+8.0*heat;v_fade=0.95;}
 v_wide=(u_halo>0.5?glow*fade:core)*u_px;
 vec2 off=(vec2(-d.y,d.x)*a_corner.y+d*(a_corner.x*2.0-1.0))*v_wide;
 P.xy+=off/u_size*2.0*P.w;gl_Position=P;
 v_at=vec3(a_corner.x*l+(a_corner.x*2.0-1.0)*v_wide,a_corner.y*v_wide,l);
 v_color=mix(a_color.rgb,vec3(1.0,0.95,0.84),heat*0.9);
}`
    const fs=`#version 300 es
precision highp float;in vec3 v_at;in float v_wide;in float v_heat;in float v_fade;in mediump vec3 v_color;uniform highp float u_halo;out highp vec4 o;
void main(){float s=length(vec2(max(max(-v_at.x,v_at.x-v_at.z),0.0),v_at.y))/v_wide;if(s>=1.0)discard;
 float a=(u_halo>0.5?pow(1.0-s,1.7)*(0.72+0.2*v_heat):1.0-smoothstep(0.45,1.0,s))*v_fade;o=vec4(v_color*a,a);}`
    const prog=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);gl.attachShader(prog,x);gl.deleteShader(x)}
    gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error('Lichtspuren: '+gl.getProgramInfoLog(prog))
    const at={};for(const k of ['size','now','px','all','halo','lift','air','projection_matrix','projection_fallback_matrix','projection_tile_mercator_coords','projection_clipping_plane','projection_transition'])at[k]=gl.getUniformLocation(prog,'u_'+k)
    const s={prog,at};shaders.set(d.variantName,s);return s
   },
   render(_,{shaderData,defaultProjectionData:q}){
    if(!begun)return
    const {prog,at}=layer.shader(shaderData);gl.useProgram(prog)
    gl.uniformMatrix4fv(at.projection_matrix,false,q.mainMatrix);gl.uniformMatrix4fv(at.projection_fallback_matrix,false,q.fallbackMatrix)
    gl.uniform4f(at.projection_tile_mercator_coords,...q.tileMercatorCoords);gl.uniform4f(at.projection_clipping_plane,...q.clippingPlane);gl.uniform1f(at.projection_transition,q.projectionTransition)
    gl.uniform2f(at.size,gl.drawingBufferWidth,gl.drawingBufferHeight);for(const k of ['now','all','lift','air'])gl.uniform1f(at[k],layer[k]);gl.uniform1f(at.px,layer.scale)
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.STENCIL_TEST);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND)
    for(const [i,halo] of [[0,1],[2,1],[1,0],[2,0]]){const s=sets[i],n=s.total&&layer.now>=p.ride[1]?s.total:s.ends[begun-1];if(!n)continue
     gl.uniform1f(at.halo,halo);gl.blendEquation(halo?gl.MAX:gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.bindVertexArray(vaos[i]);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n)}
    gl.bindVertexArray(null);gl.blendEquation(gl.FUNC_ADD)
   }}
  return layer
 }

 /* ---------- Tag, Nacht und Wolken ----------
    Eine zweite Hülle über der Erdkugel: Schatten der Nachtseite und ziehende Wolken, von der Sonne beleuchtet. Beim Anflug taucht die Kamera hindurch.
    Die Sonne geht im Vorspann hinter der Erde auf und wandert im Abspann, damit die Lichtspuren auf der Nachtseite leuchten. */
 function sunAt(p,t,c){
  const o=clamp((t-p.ride[1])/OUTRO,0,1),d=t<INTRO?-169+129*ease(Math.pow(t/INTRO,1.35)):t<p.ride[1]?-40:-40-62*Math.sin(Math.PI*ease(o*1.05));const k=t<INTRO?ease(t/INTRO):1;return {lng:c.lng+d,lat:14*k+(10-c.lat)*(1-k)} // anfangs steht sie genau hinter der Erde
 }
 function shell(p,fine){
  let gl=null,prog=null,vao=null,buf=[],n=0,at={}
  const layer={id:'life-air',type:'custom',renderingMode:'2d',show:0,now:0,sun:[1,0,0],
   at(t,c){layer.now=t;layer.show=1-ease((c.zoom-4.2)/2);const s=sunAt(p,t,c),a=s.lat*rad,o=s.lng*rad;layer.sun=[Math.sin(o)*Math.cos(a),Math.sin(a),Math.cos(o)*Math.cos(a)]},
   onAdd(_,g){
    gl=g;const X=72,Y=36,v=[],ix=[];for(let j=0;j<=Y;j++)for(let i=0;i<=X;i++){const a=(j/Y-.5)*Math.PI,o=i/X*2*Math.PI;v.push(Math.sin(o)*Math.cos(a),Math.sin(a),Math.cos(o)*Math.cos(a));if(i<X&&j<Y){const k=j*(X+1)+i;ix.push(k,k+1,k+X+1,k+1,k+X+2,k+X+1)}}
    n=ix.length;vao=gl.createVertexArray();buf=[gl.createBuffer(),gl.createBuffer()];gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf[0]);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buf[1]);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(ix),gl.STATIC_DRAW);gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null)
    const vs=`#version 300 es
precision highp float;layout(location=0) in vec3 a_pos;uniform mat4 u_matrix;uniform vec4 u_plane;out vec3 v_n;out float v_front;
void main(){v_n=a_pos;vec3 q=a_pos*1.004;v_front=dot(q,u_plane.xyz)+u_plane.w;gl_Position=u_matrix*vec4(q,1.0);gl_Position.z=0.0;}`
    const fs=`#version 300 es
precision highp float;in vec3 v_n;in float v_front;uniform vec3 u_sun;uniform float u_now;uniform float u_show;out vec4 o;
float hash(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=0.5,s=0.0;for(int i=0;i<${fine?5:4};i++){s+=a*noise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=0.5;}return s;}
void main(){
 if(v_front<0.0)discard;vec3 q=normalize(v_n);float w=u_now*0.018;vec3 p=q*vec3(3.0,4.6,3.0)+vec3(w,0.0,-w*0.6);
 float warp=noise(p*1.3+4.0),f=fbm(p+vec3(warp*1.3,warp*0.5,-warp)),c=smoothstep(0.52,0.8,f)*0.82;
 float l=dot(q,u_sun),day=smoothstep(-0.14,0.24,l),dusk=exp(-pow((l-0.03)*7.0,2.0));
 float edge=smoothstep(0.0,0.12,v_front),night=(1.0-day)*0.68;
 vec3 tint=mix(vec3(0.05,0.08,0.15),vec3(0.97,0.98,1.0),day)+vec3(0.55,0.22,0.05)*dusk*0.7;
 float a=c*edge*mix(0.45,1.0,day);vec3 col=tint*a+vec3(0.35,0.13,0.03)*dusk*0.22*(1.0-a)*edge;
 o=vec4(col,a+night*(1.0-a))*u_show;}`
    prog=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);gl.attachShader(prog,x);gl.deleteShader(x)}
    gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){console.warn('Wolken: '+gl.getProgramInfoLog(prog));prog=null;return}
    for(const k of ['matrix','plane','sun','now','show'])at[k]=gl.getUniformLocation(prog,'u_'+k)
   },
   onRemove(){if(prog)gl.deleteProgram(prog);for(const b of buf)gl.deleteBuffer(b);if(vao)gl.deleteVertexArray(vao);prog=null;buf=[];vao=null},
   render(_,{defaultProjectionData:q}){
    if(!prog||layer.show<.01||q.projectionTransition<.999)return
    gl.useProgram(prog);gl.uniformMatrix4fv(at.matrix,false,q.mainMatrix);gl.uniform4f(at.plane,...q.clippingPlane);gl.uniform3f(at.sun,...layer.sun);gl.uniform1f(at.now,layer.now);gl.uniform1f(at.show,layer.show)
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.STENCIL_TEST);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.bindVertexArray(vao);gl.drawElements(gl.TRIANGLES,n,gl.UNSIGNED_SHORT,0);gl.bindVertexArray(null)
   }}
  return layer
 }

 /* ---------- Titel und Zahlen: ein Maler für Wiedergabe und Film ----------
    Ein Jahr ohne Wege behält die Farbe des Jahres davor. */
 function months(p){
  const [y0,m0]=p.ways[0].day.split('-').map(Number),at=d=>{const [y,m]=d.split('-').map(Number);return (y-y0)*12+m-m0},list=Array.from({length:at(p.ways.at(-1).day)+1},(_,i)=>({y:y0+Math.floor((m0-1+i)/12),mo:(m0-1+i)%12,m:0,a:null,b:0}))
  for(const w of p.ways){const x=list[at(w.day)];x.m+=w.m;x.a??=w.t0;x.b=w.t1}
  const max=Math.max(...list.map(x=>x.m),1);for(const x of list)x.h=Math.sqrt(x.m/max);return list
 }
 function painter(p,{sample,foot=0,credit='',place=null}){
  const bars=months(p),sans='"DM Sans",system-ui,sans-serif',rgb=(c,a=1)=>'rgba('+c.join(',')+','+a+')',tone=y=>color(Math.max(0,p.years.findLastIndex(v=>v<=String(y))),p.years.length),span=p.years.length>1?p.years[0]+' bis '+p.years.at(-1):p.years[0]
  const unit=cfg.unit==='mi'?1609.344:1000,far=m=>num(m/unit,0)+' '+cfg.unit,opens=p.years.map(y=>({y,t:p.ways.find(w=>w.year===y).t0})),perYear=new Map(p.years.map(y=>[y,p.ways.filter(w=>w.year===y).reduce((s,w)=>s+w.m,0)]))
  const pins=p.shots.filter(s=>s.trip&&s.name&&s.hub).sort((a,b)=>b.km-a.km).slice(0,14)
  // Abspann: drei Bestwerte nacheinander.
  const facts=[p.far?.name&&['Weiteste Reise',p.far.name,far(p.far.m)+' von zu Hause'],p.best?.m>0&&['Längster Tag',far(p.best.m),date(p.best.day)],p.m/40075e3>=1?['Alle Wege zusammen',num(p.m/40075e3,1)+'-mal um die Erde','']:null].filter(Boolean)
  return (g,W,H,t,fs,low=foot)=>{
   const s=state(p,t),shot=p.shots[s.shot],x=fs*1.3,font=(z,b)=>g.font=(b?'700 ':'')+Math.round(z)+'px '+sans
   const fit=(txt,z,b,max)=>{font(z,b);while(g.measureText(txt).width>max&&z>fs*.7){z*=.94;font(z,b)}return z}
   let v=g.createLinearGradient(0,0,0,fs*12);v.addColorStop(0,'rgba(2,6,12,.74)');v.addColorStop(1,'rgba(2,6,12,0)');g.fillStyle=v;g.fillRect(0,0,W,fs*12)
   v=g.createLinearGradient(0,H-low-fs*11,0,H);v.addColorStop(0,'rgba(2,6,12,0)');v.addColorStop(1,'rgba(2,6,12,.82)');g.fillStyle=v;g.fillRect(0,H-low-fs*11,W,fs*11+low)
   v=g.createRadialGradient(W/2,H*.48,Math.min(W,H)*.42,W/2,H*.48,Math.hypot(W,H)*.56);v.addColorStop(0,'rgba(1,3,8,0)');v.addColorStop(1,'rgba(1,3,8,.38)');g.fillStyle=v;g.fillRect(0,0,W,H)
   g.textBaseline='alphabetic';g.textAlign='left';g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=fs*.5
   if(s.part==='outro'&&place)labels(g,W,H,t,fs,low,font)
   // Lebenslinie: ein Balken je Monat, die Höhe zeigt die Strecke.
   const bw=(W-2*x)/bars.length,base=H-low-fs*1.9,tall=fs*2.6,gap=bw>3?Math.min(bw*.25,fs*.15):0;let label=-1e9
   bars.forEach((b,i)=>{const X=x+i*bw,h=Math.max(fs*.12,b.h*tall),k=b.a==null?(t>=p.ride[1]||bars.slice(i+1).some(n=>n.a!=null&&n.a<=t)?1:0):clamp((t-b.a)/Math.max(.01,b.b-b.a),0,1)
    g.fillStyle='rgba(255,255,255,.2)';g.fillRect(X,base-h,Math.max(.6,bw-gap),h);if(k>0){g.fillStyle=rgb(tone(b.y).map(Number));g.fillRect(X,base-h*k,Math.max(.6,bw-gap),h*k)}
    if((b.mo===0||i===0)&&X-label>fs*2.9&&(b.mo===0||bars.length-i<13||12-b.mo>fs*2.9/bw)){font(fs*.78);g.fillStyle=p.years.includes(String(b.y))&&b.a!=null&&t>=b.a?'#fff':'rgba(255,255,255,.62)';if(X+g.measureText(b.y).width<=W-x*.4){g.fillText(b.y,X,base+fs*1.05);label=X}}})
   const total=()=>{const km=num(s.m/unit,0);font(fs*2.5,true);g.fillStyle='#fff';const y=base-tall-fs*1;g.fillText(km,x,y);const w=g.measureText(km).width;font(fs*1.05);g.fillStyle='#d5e4ea';g.fillText(cfg.unit+' · '+num(s.days,0)+(s.days===1?' Tag':' Tage'),x+w+fs*.5,y)}
   font(fs*.74,true);g.fillStyle='#9be7c4';g.fillText('LEBENSFILM'+(sample?' · ERFUNDENE BEISPIELJAHRE':''),x,fs*1.9)
   if(s.part==='intro'){const k=ease(t/1.2)*(1-ease((t-INTRO+.8)/.8));g.globalAlpha=k;const slide=(1-ease(t/1.6))*fs*1.2;fit('Alle deine Wege',fs*3.2,true,W-2*x);g.fillStyle='#fff';g.fillText('Alle deine Wege',x,fs*5.4+slide);font(fs*1.35);g.fillStyle='#d5e4ea';g.fillText(span,x,fs*7.5+slide);g.globalAlpha=1}
   else if(s.part==='outro'){const o=t-p.ride[1],k=ease((o-.6)/1.2)
    g.globalAlpha=k;fit(span,fs*3.2,true,W-2*x);g.fillStyle='#fff';g.fillText(span,x,fs*5.4);const line=[p.trips?p.trips+(p.trips===1?' Reise':' Reisen'):'',p.years.length>1?p.years.length+' Jahre':''].filter(Boolean).join(' · ');font(fs*1.35);g.fillStyle='#d5e4ea';g.fillText(line,x,fs*7.5)
    const each=(OUTRO-2.6)/Math.max(1,facts.length),i=Math.floor((o-2.6)/each),f=facts[Math.min(i,facts.length-1)]
    if(f&&o>2.6){const q=(o-2.6)-Math.min(i,facts.length-1)*each,a=ease(q/.5)*(i<facts.length-1?1-ease((q-each+.4)/.4):1),y=fs*10.4+(1-ease(q/.5))*fs;g.globalAlpha=a;font(fs*.86,true);g.fillStyle='#ffc848';g.fillText((typeof Lang==='object'?Lang.t(f[0]):f[0]).toUpperCase(),x,y);fit(f[1],fs*1.9,true,W-2*x);g.fillStyle='#fff';g.fillText(f[1],x,y+fs*2.1);font(fs*1.05);g.fillStyle='#d5e4ea';g.fillText(f[2],x,y+fs*3.7)}
    if(W>H)roll(g,W,H,o,fs,low,font);g.globalAlpha=1;total()}
   else{
    const y=s.day.slice(0,4),c=tone(y),born=opens.find(o=>o.y===y).t,age=t-born
    // Jahreswechsel: die Zahl steht kurz groß im Bild und verfliegt.
    if(age<1.3){const q=age/1.3,z=Math.min(W*.3,H*.5)*(1+.5*q);g.save();g.globalAlpha=.34*ease(q*5)*(1-ease(q));g.textAlign='center';g.textBaseline='middle';font(z,true);g.lineWidth=Math.max(1,fs*.12);g.strokeStyle=rgb(c);g.shadowColor=rgb(c);g.shadowBlur=fs*2;g.strokeText(y,W/2,H*.48);g.restore()}
    font(fs*4.4,true);g.fillStyle='#fff';g.fillText(y,x,fs*6);g.fillStyle=rgb(c);g.fillRect(x,fs*6.7,fs*3,fs*.24)
    g.fillStyle='rgba(255,255,255,.18)';g.fillRect(x+fs*3,fs*6.7,fs*4,fs*.24);const before=p.ways.findLast(w=>w.year<y)?.sum||0;g.fillStyle=rgb(c);g.fillRect(x+fs*3,fs*6.7,fs*4*clamp((s.m-before)/Math.max(1,perYear.get(y)),0,1),fs*.24)
    if(shot.trip&&shot.name){const q=t-shot.from-shot.fly*.35,k=ease(q/.6),dx=(1-k)*fs*1.4;g.globalAlpha=k;fit(shot.name,fs*1.8,true,W-2*x);g.fillStyle='#fff';g.fillText(shot.name,x+dx,fs*8.9)
     const grown=clamp((t-shot.from-shot.fly*.7)/Math.max(.4,shot.to-shot.from-shot.fly-.5),0,1),stay=Math.round((Date.parse(shot.trip.to)-Date.parse(shot.trip.from))/DAY)+1,rows=[(shot.land?shot.land+' · ':'')+far(shot.km)+' von zu Hause',shot.trip.from===shot.trip.to?date(shot.trip.from):date(shot.trip.from)+' bis '+date(shot.trip.to),far(shot.way*ease(grown))+' unterwegs · '+stay+(stay===1?' Tag':' Tage')];rows.forEach((r,i)=>{g.globalAlpha=ease((q-.18-i*.14)/.6);fit(r,fs*1.02,false,W-2*x);g.fillStyle='#d5e4ea';g.fillText(r,x+dx,fs*(10.5+i*1.45))});g.globalAlpha=1}
    else{font(fs*1.35);g.fillStyle='#d5e4ea';g.fillText(MONTH[+s.day.slice(5,7)-1],x,fs*8.9)}
    if(shot.pics?.length)pictures(g,W,H,t,fs,shot,low)
    total()
   }
   // Auf- und Abblende
   const dim=Math.max(1-ease(t/.9),ease((t-p.secs+1.1)/1));if(dim>0){g.save();g.shadowBlur=0;g.fillStyle='rgba(0,0,0,'+dim.toFixed(3)+')';g.fillRect(0,0,W,H);g.restore()}
   if(credit){ // Quellen lesbar halten: passt die Zeile nicht, wird umgebrochen
    const max=W-2*x-fs*5,z=fs*.58,rows=[''];font(z);for(const w of credit.split(' ')){const n=rows.at(-1)?rows.at(-1)+' '+w:w;if(g.measureText(n).width>max&&rows.at(-1))rows.push(w);else rows[rows.length-1]=n}
    g.textAlign='right';g.fillStyle='rgba(255,255,255,.85)';rows.forEach((r,i)=>g.fillText(r,W-x,H-fs*.5-(rows.length-1-i)*z*1.2,max));g.textAlign='left';font(fs*.95,true);g.fillStyle='#fff';g.fillText('LH2GPX',x,H-fs*.55)}
  }
  // Laufschrift wie im Kino: alle Reisen, die jüngste zuletzt.
  function roll(g,W,H,o,fs,low,font){
   const list=p.all.filter(x=>x.name).reverse(),line=fs*1.7,top=fs*5,bot=H-low-fs*7,h=bot-top;if(o<2.4||list.length<2||h<fs*8)return
   const len=list.length*line+h,pos=(o-2.4)/(OUTRO-3.2)*len;g.save();g.beginPath();g.rect(W*.62,top,W*.38,h);g.clip();g.textAlign='right'
   list.forEach((x,i)=>{const y=bot-pos+i*line+line;if(y<top-line||y>bot+line)return;g.globalAlpha=clamp(Math.min(y-top,bot-y)/(fs*3),0,1);font(fs*.98,true);let n=x.name;while(g.measureText(n).width>W*.24&&n.length>5)n=n.slice(0,-2);g.fillStyle='#fff';g.fillText(n===x.name?n:n.trim()+'…',W-fs*4.6,y);font(fs*.8);g.fillStyle='#b9cbd4';g.fillText(x.from.slice(0,4),W-fs*1.3,y)});g.restore()
  }
  // Abspann: Namen der Reiseziele, solange sie auf der Vorderseite der Kugel liegen. Überdeckte fallen weg.
  function labels(g,W,H,t,fs,low,font){
   const used=[];pins.forEach((s,i)=>{const k=ease((t-p.ride[1]-2-i*.12)/.7);if(k<=0)return;const q=place(s.hub);if(!q||q.x<fs||q.x>W-fs||q.y<fs*13||q.y>H-low-fs*8)return
    font(fs*.86,true);const w=g.measureText(s.name).width,X=clamp(q.x,w/2+fs*.5,W-w/2-fs*.5),y=q.y+fs*1.35;if(used.some(u=>Math.abs(u.x-X)<(u.w+w)/2+fs*.4&&Math.abs(u.y-y)<fs*1.25))return;used.push({x:X,y,w})
    g.globalAlpha=k;g.textAlign='center';g.fillStyle='#fff';g.fillText(s.name,X,y);g.textAlign='left';g.globalAlpha=1})
  }
  // Fotos der Reise fallen als Abzüge ins Bild.
  function pictures(g,W,H,t,fs,shot,low){
   const a=shot.from+shot.fly+.15,n=shot.pics.length,step=Math.min(.35,(shot.to-a)*.2),tall=H>W
   shot.pics.forEach((img,i)=>{const q=t-a-i*step,left=shot.to-t,k=ease(q/.5)*ease((left)/.3);if(k<=0)return
    const m=Math.min(W*(tall?.38:.2)/img.width,H*(tall?.2:.36)/img.height),w=img.width*m,h=img.height*m,b=fs*.38,cx=tall?W*(n>1?.27+.46*i:.5):W-w*.5-fs*2.2-i*w*.75,cy=tall?H-low-fs*10-h*.5:H*.5+i*fs*1.6
    g.save();g.globalAlpha=k;g.translate(cx,cy-(1-ease(q/.5))*fs*3);g.rotate((i%2?1:-1)*(.05+.12*(1-ease(q/.5))));g.scale(1.25-.25*ease(q/.5),1.25-.25*ease(q/.5));g.shadowColor='rgba(0,0,0,.5)';g.shadowBlur=fs;g.shadowOffsetY=fs*.3;g.fillStyle='#fff';g.fillRect(-w/2-b,-h/2-b,w+b*2,h+b*3);g.shadowColor='transparent';g.drawImage(img,-w/2,-h/2,w,h);g.restore()})
  }
 }
 /* Sternenhimmel mit Milchstraße: feste Richtungen am Himmel, die Kamera zieht daran vorbei. */
 const heaven=(()=>{let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647,out=[];for(let i=0;i<2600;i++){const band=i%5<2,a=r()*2*Math.PI,z=band?(r()+r()+r()-1.5)*.22:2*r()-1,q=Math.sqrt(1-z*z),x=q*Math.cos(a),y=q*Math.sin(a),b=r();out.push([x,y*.5-z*.866,y*.866+z*.5,band?.1+.4*b*b*b:.15+.85*b*b*b*b,r()])}return out})()
 function stars(g,W,H,c,p=null,t=0){
  const v=g.createRadialGradient(W*.5,H*.5,0,W*.5,H*.5,Math.max(W,H)*.75);v.addColorStop(0,'#0b1a34');v.addColorStop(.6,'#050c1a');v.addColorStop(1,'#02040a');g.fillStyle=v;g.fillRect(0,0,W,H)
  const la=(c?.lat||0)*rad,lo=(c?.lng||0)*rad,u=Math.max(1,Math.min(W,H)/520),f=Math.max(W,H)*.62,sa=Math.sin(la),ca=Math.cos(la),so=Math.sin(lo),co=Math.cos(lo)
  for(const [x,y,z,b,h] of heaven){const e=-so*x+co*y,n=-sa*co*x-sa*so*y+ca*z,d=-(ca*co*x+ca*so*y+sa*z);if(d<.12)continue;const X=W/2+e/d*f,Y=H/2-n/d*f;if(X<0||X>W||Y<0||Y>H)continue
   const k=(.7+b*1.7)*u;g.fillStyle=(h<.15?'rgba(255,214,170,':h>.8?'rgba(170,200,255,':'rgba(228,236,255,')+Math.min(1,.25+b).toFixed(2)+')';g.fillRect(X-k/2,Y-k/2,k,k)}
  if(p){const q=sunPos(p,t,c,W,H);if(q){g.save();g.globalCompositeOperation='lighter';const R=Math.max(W,H);for(const [r,a,col] of [[.5,.3,'70,120,220'],[.2,.5,'255,190,120'],[.045,1,'255,246,228']]){const v=g.createRadialGradient(q.x,q.y,0,q.x,q.y,R*r);v.addColorStop(0,'rgba('+col+','+a*q.k+')');v.addColorStop(.22,'rgba('+col+','+a*q.k*.48+')');v.addColorStop(.55,'rgba('+col+','+a*q.k*.12+')');v.addColorStop(1,'rgba('+col+',0)');g.fillStyle=v;g.fillRect(0,0,W,H)}g.restore()}}
 }
 // Wo die Sonne am Himmel steht, null wenn hinter der Kamera.
 function sunPos(p,t,c,W,H){
  const s=sunAt(p,t,c),a=s.lat*rad,o=(s.lng-c.lng)*rad,la=c.lat*rad,x=Math.cos(a)*Math.sin(o),z=Math.cos(a)*Math.cos(o),y=Math.sin(a),n=Math.cos(la)*y-Math.sin(la)*z,d=-(Math.sin(la)*y+Math.cos(la)*z);if(d<.2)return null
  const f=Math.max(W,H)*.62;return {x:W/2+x/d*f,y:H/2-n/d*f,k:clamp((d-.2)/.4,0,1)}
 }
 /* ---------- Musik ----------
    Aus dem Drehbuch berechnet, ohne fremde Aufnahme: Flächen und Bass im Takt, dichteres Zupfen in bewegten Monaten, Rauschen beim Flug,
    ein Glockenton bei jeder Ankunft. Gleicher Film, gleiche Musik. */
 function score(p,rate=32000){
  const X=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!X)return Promise.reject(Error('Kein Ton möglich.'))
  const a=new X(2,Math.ceil(p.secs*rate),rate),hz=n=>440*2**((n-69)/12),BEAT=.5,BAR=2,CH=[[57,60,64,69],[53,57,60,65],[48,55,60,64],[55,59,62,67]];let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647
  const out=a.createGain(),press=a.createDynamicsCompressor(),wet=a.createConvolver(),send=a.createGain();out.connect(press).connect(a.destination);send.gain.value=.5;send.connect(wet).connect(out)
  const ir=a.createBuffer(2,rate*1.8|0,rate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=(rnd()*2-1)*Math.pow(1-i/d.length,3)}wet.buffer=ir
  out.gain.setValueAtTime(0,0);out.gain.linearRampToValueAtTime(.55,1.2);out.gain.setValueAtTime(.55,p.secs-3);out.gain.linearRampToValueAtTime(0,p.secs-.05)
  const side=[-.45,0,.45].map(v=>{const n=a.createStereoPanner?a.createStereoPanner():a.createGain();if(n.pan)n.pan.value=v;n.connect(out);n.connect(send);return n}),soft=[520,900].map(f=>side.map(n=>{const q=a.createBiquadFilter();q.frequency.value=f;q.connect(n);return q}))
  const tone=(type,f,t,len,vol,{cut=0,atk=.01,pan=0,det=0}={})=>{if(t<0||t>=p.secs)return;const o=a.createOscillator(),g=a.createGain(),k=pan<-.1?0:pan>.1?2:1;o.type=type;o.frequency.value=f;o.detune.value=det;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+atk);g.gain.setTargetAtTime(0,t+Math.max(atk,len*.55),len*.2);o.connect(g).connect(cut?soft[cut>600?1:0][k]:side[k]);o.start(t);o.stop(Math.min(p.secs,t+len*1.8))}
  const end=p.ride[1],near=t=>{const i=upto(p.ways,t,w=>w.t0)-1;let n=0;for(let j=i;j>=0&&p.ways[j].t0>t-1;j--)n++;return clamp(Math.sqrt(n/12),.15,1)}
  for(let b=0;b*BAR<p.secs;b++){
   const t=b*BAR,last=t>=end+1,ch=last?CH[2]:CH[(b>>1)%4],part=t<INTRO?0:t<end?1:2
   ch.forEach((n,i)=>{for(const d of [-7,7])tone('sawtooth',hz(n),t,BAR*1.15,.028,{cut:part?900:520,atk:.6,pan:(i-1.5)*.35,det:d})})
   tone('sine',hz(ch[0]-12),t,BAR,.16,{atk:.03})
   if(part===1)for(let q=0;q<4;q++){const at=t+q*BEAT;if(at>=INTRO+4&&at<end-.4){tone('sine',52,at,.22,.2,{atk:.004});tone('triangle',5200+400*rnd(),at+BEAT/2,.05,.012,{pan:.3})}}
   if(part)for(let q=0;q<8;q++){const at=t+q*BEAT/2,k=part===2?.45:near(at);if(q%2&&k<.4)continue;tone('triangle',hz(ch[(q*3+b)%4]+(q%4===3?24:12)),at,.42,.05+.055*k,{pan:q%2?.45:-.45})}
  }
  const noise=a.createBuffer(1,rate*2,rate),nd=noise.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=rnd()*2-1
  const rush=(t,len,vol)=>{const s=a.createBufferSource(),q=a.createBiquadFilter(),g=a.createGain();s.buffer=noise;s.loop=true;q.type='bandpass';q.Q.value=.8;q.frequency.setValueAtTime(250,t);q.frequency.exponentialRampToValueAtTime(2400,t+len*.6);q.frequency.exponentialRampToValueAtTime(400,t+len);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+len*.6);g.gain.linearRampToValueAtTime(0,t+len);s.connect(q).connect(g).connect(out);s.start(t);s.stop(t+len)}
  for(const s of p.shots){if(s.fly>1.2)rush(s.from,s.fly,.05);if(s.trip){const t=Math.round((s.from+s.fly)/BEAT)*BEAT,c=CH[(Math.floor(t/BAR)>>1)%4];[24,31].forEach((o,i)=>tone('sine',hz(c[0]+o),t+i*.09,2.2,.07-.02*i,{pan:.2}))}}
  tone('sine',41,end+1,2.6,.4,{atk:.01});rush(end-1.4,2.4,.07)
  return a.startRendering()
 }

 /* ---------- Karte ---------- */
 const FREE='https://tiles.openfreemap.org/',NAME=['coalesce',['get','name:'+(typeof Lang==='object'?Lang.lang:'de')],['get','name:latin'],['get','name']]
 // Höhenkacheln laufen über DEM (terrain.js): gleicher Vorrat für Gelände und Spuren, Laden als Bild wie von der CSP erlaubt.
 let demReady=false
 function demProtocol(){
  if(demReady)return;demReady=true
  maplibregl.addProtocol('lifedem',async(q,ac)=>{
   const [z,x,y]=q.url.slice(10).split('/').map(Number),h=await DEM.tile(z,x,y,false),stop=()=>{if(ac?.signal?.aborted)throw Object.assign(Error('Aborted'),{name:'AbortError'})};stop()
   const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),img=g.createImageData(256,256),d=img.data
   for(let k=0;k<65536;k++){const v=Math.max(0,Math.round((h[k]+32768)*256));d[4*k]=v>>16;d[4*k+1]=v>>8&255;d[4*k+2]=v&255;d[4*k+3]=255}
   g.putImageData(img,0,0);const b=await new Promise(ok=>c.toBlob(ok,'image/png'));stop();if(!b)throw Error('Höhenkachel leer.');return {data:await b.arrayBuffer()}
  })
 }
 const tall=()=>typeof DEM==='object'&&!!DEM.tile&&cfg.online!==false&&cfg.realTerrain!==false&&cfg.lifeTerrain!==false&&(typeof Tier!=='object'||Tier.level()>0)
 const style=online=>online?{version:8,projection:{type:'globe'},glyphs:FREE+'fonts/{fontstack}/{range}.pbf',
  sources:{sat:{type:'raster',tiles:['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'],tileSize:256,maxzoom:13,attribution:'© <a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> (modified Copernicus Sentinel data 2016) · CC BY 4.0'},osm:{type:'vector',url:FREE+'planet'},...(tall()?{dem:{type:'raster-dem',tiles:['lifedem://{z}/{x}/{y}'],tileSize:256,encoding:'terrarium',maxzoom:12,attribution:'<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen Terrain</a>'}}:{})},
  layers:[{id:'bg',type:'background',paint:{'background-color':'#06101c'}},{id:'sat',type:'raster',source:'sat',paint:{'raster-brightness-max':['interpolate',['linear'],['zoom'],2,.76,7,.88],'raster-saturation':-.35,'raster-contrast':.12,'raster-fade-duration':0}},
   ...(tall()?[{id:'shade',type:'hillshade',source:'dem',minzoom:6,paint:{'hillshade-exaggeration':['interpolate',['linear'],['zoom'],6,.15,9,.42],'hillshade-shadow-color':'#04101f','hillshade-highlight-color':'#dff0ff','hillshade-accent-color':'#0a1c30','hillshade-illumination-direction':315}}]:[]),
   {id:'border',type:'line',source:'osm','source-layer':'boundary',filter:['all',['==',['get','admin_level'],2],['!=',['get','maritime'],1]],paint:{'line-color':'#cfe3ff','line-opacity':.28,'line-width':['interpolate',['linear'],['zoom'],1,.5,8,1.3]}},
   ...[['country',1.6,6,['==',['get','class'],'country'],13,.62],['city',4,24,['all',['==',['get','class'],'city'],['<=',['coalesce',['get','rank'],9],['interpolate',['linear'],['zoom'],4,3,8,9]]],12,.8],['town',8.5,24,['==',['get','class'],'town'],11,.6]].map(([id,min,max,filter,size,op])=>({id,type:'symbol',source:'osm','source-layer':'place',minzoom:min,maxzoom:max,filter,layout:{'text-field':NAME,'text-font':['Noto Sans Regular'],'text-size':size},paint:{'text-color':'#eaf3ff','text-opacity':op,'text-halo-color':'rgba(2,8,16,.8)','text-halo-width':1.2}}))]}
  :{version:8,projection:{type:'globe'},sources:{},layers:[{id:'bg',type:'background',paint:{'background-color':'#0d2438'}}]}

 // Name: eigener Ortsname der Reise, sonst der größte Ort in der Nähe des Ziels aus dem mitgelieferten Verzeichnis, sonst der Monat. Dazu das Land.
 let atlas=null
 async function names(p){
  const ds=days.filter(d=>/^\d{4}-/.test(d.day)),open=[],trips=new Map(p.all.map(t=>[t.from,t]))
  for(const t of p.all){t.name=Trips.place(Journey.trip(ds,t.from,t.to));open.push(t)}
  if(cfg.online!==false&&open.length)try{
   atlas??=fetch('places.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(j=>j.places.split('\n').map(r=>r.split('|')).filter(c=>c[1]&&c[5]==='s'))
   const land=new Intl.DisplayNames(typeof Lang==='object'?Lang.lang:'de',{type:'region'}),rows=await atlas
   for(const t of open){const [la,lo]=[t.hub[0],E.wrap(t.hub[1])];let best=null
    for(const c of rows){if(Math.abs(c[3]-la)>.6)continue;const m=K.meters([+c[3],+c[4]],[la,lo]);if(m<35e3){best=c;break}if(m<65e3)best??=c}
    if(best){t.land=land.of(best[1]);t.name||=best[0]}}
  }catch(e){atlas=null;console.warn('Ortsnamen für den Film fehlen',e)}
  for(const t of open)if(!t.name){const [y,m]=t.from.split('-');t.name='Reise im '+MONTH[m-1]+' '+y}
  for(const s of p.shots)if(s.trip){const t=trips.get(s.trip.from);s.name=t?.name;s.land=t?.land}
  if(p.far)p.far.name=trips.get(p.far.from)?.name
 }

 /* ---------- Filmspeicher ----------
    Fertige Abschnitte liegen sofort in einer eigenen Datenbank auf dem Gerät, nicht im Arbeitsspeicher. Lädt der Tab neu
    (auf dem iPhone bei knappem Speicher), geht es beim letzten Abschnitt weiter, und ein fertiges Video bleibt abrufbar.
    lh2gpx-film im localStorage: part = läuft gerade, done = fertig, aber noch nicht gesichert. */
 const Reel=(()=>{
  let db=null;const ram=new Map()
  const open=()=>db??=new Promise((ok,no)=>{const r=indexedDB.open('lh2gpx-film',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onsuccess=()=>{const d=r.result;d.onversionchange=()=>{d.close();db=null};d.onclose=()=>{db=null};ok(d)};r.onerror=()=>no(r.error)}).catch(e=>{db=null;throw e})
  const once=(mode,fn)=>open().then(d=>new Promise((ok,no)=>{const t=d.transaction('f',mode),q=fn(t.objectStore('f'));t.oncomplete=()=>ok(q?.result);t.onabort=t.onerror=()=>no(t.error||Error('Speicher nicht verfügbar'))}))
  // Safari verliert die Verbindung im Hintergrund: einmal neu öffnen.
  const run=(mode,fn)=>once(mode,fn).catch(()=>{db=null;return once(mode,fn)})
  return {
   async put(k,v){ram.delete(k);try{await run('readwrite',o=>o.put(v,k))}catch(e){console.warn('Film bleibt im Arbeitsspeicher',e);ram.set(k,v)}},
   async get(k){if(ram.has(k))return ram.get(k);try{return await run('readonly',o=>o.get(k))}catch{return undefined}},
   async drop(from='',to='\uffff'){for(const k of [...ram.keys()])if(k>=from&&k<=to)ram.delete(k);try{await run('readwrite',o=>o.delete(IDBKeyRange.bound(from,to)))}catch{}},
   flag(v){try{v?localStorage.setItem('lh2gpx-film',v):localStorage.removeItem('lh2gpx-film')}catch{}}
  }
 })()
 const nr=i=>String(i).padStart(5,'0')
 // Bild und Ton zu einer MP4-Datei zusammensetzen. Abschnitte und Datei gehen stückweise durch den Speicher.
 async function mux(job,p,M){
  const PIECE=4<<20;let at=0,first=null,buf=new Uint8Array(PIECE),used=0,n=0,start=0
  await Reel.drop('file/','file/~')
  // Als Bytes ablegen: Safari im privaten Modus kann keine Blobs in der Datenbank speichern.
  const spill=async()=>{if(!used)return;const b=buf.slice(0,used);if(n===0)first=b;else await Reel.put('file/'+nr(n),b);n++;start+=used;used=0}
  // Nachträgliche Änderungen (Länge der Mediendaten) betreffen nur den Dateianfang, er bleibt bis zuletzt im Speicher.
  const target=new M.StreamTarget(new WritableStream({async write({data,position}){
   if(position<at){for(let i=0;i<data.length;i++){const q=position+i;if(q>=start)buf[q-start]=data[i];else if(first&&q<first.length)first[q]=data[i];else throw Error('Datei konnte nicht zusammengesetzt werden.')}at=Math.max(at,position+data.length);return}
   for(let o=0;o<data.length;){const c=Math.min(PIECE-used,data.length-o);buf.set(data.subarray(o,o+c),used);used+=c;o+=c;if(used===PIECE)await spill()}at+=data.length}}))
  const out=new M.Output({format:new M.Mp4OutputFormat({fastStart:false}),target}),vs=new M.EncodedVideoPacketSource('avc');out.addVideoTrack(vs,{frameRate:job.fps})
  let song=null,track=null;if(job.music&&'AudioEncoder' in window)try{let codec=null;for(const c of ['aac','opus'])if(!codec&&await M.canEncodeAudio(c,{numberOfChannels:2,sampleRate:48000,bitrate:128e3}))codec=c;if(codec){song=await score(p,48000);track=new M.AudioBufferSource({codec,bitrate:128e3});out.addAudioTrack(track)}}catch(e){console.warn('Film ohne Musik',e);song=track=null}
  await out.start();if(track){await track.add(song);track.close();song=null}
  let meta=null;for(let s=0;s<job.parts;s++){const g=await Reel.get('part/'+nr(s));if(!g)throw Error('Ein Abschnitt fehlt.');meta??={decoderConfig:g.meta};let o=0;for(const c of g.list){await vs.add(new M.EncodedPacket(g.data.subarray(o,o+c.len),c.type,c.ts/1e6,c.dur/1e6),meta);o+=c.len}}
  await out.finalize();await spill();await Reel.put('file/'+nr(0),first)
  const end={pieces:n,size:at,secs:job.secs,at:Date.now(),sound:!!track,poster:job.poster};await Reel.put('final',end);await Reel.drop('part/','part/~');await Reel.drop('job','job');Reel.flag('done');return end
 }
 // Fertiges Video anbieten, auch nach einem Neuladen.
 async function offer(end){
  end??=await Reel.get('final');if(!end)return false
  const pieces=[];for(let i=0;i<end.pieces;i++){const b=await Reel.get('file/'+nr(i));if(!b){await Reel.drop();Reel.flag();return false}pieces.push(new Blob([b]))}
  Flight.finished(new Blob(pieces,{type:'video/mp4'}),'lh2gpx-lebensfilm-'+new Date(end.at).toISOString().slice(0,10)+'.mp4',end.secs,{sound:end.sound,poster:end.poster&&new Blob([end.poster],{type:'image/jpeg'}),onSaved:()=>Reel.flag(),onClose:()=>Reel.flag()});return true
 }
 // Nach einem Neuladen: fertiges Video öffnen oder das angefangene fortsetzen.
 async function saved(){if(await offer())return;const job=await Reel.get('job');if(!job){Reel.flag();return say('Es liegt kein angefangenes Video mehr auf diesem Gerät.')}for(let i=0;job.own&&!records.length&&i<100;i++)await new Promise(ok=>setTimeout(ok,200));if(job.own&&!records.length)return say('Melde dich an, dann geht dein Video an der alten Stelle weiter.')
  Object.assign(cfg,job.set);await open();if(ui?.p){ui.pause();ui.resume(job)}}

 /* ---------- Vollbild ---------- */
 let ui=null
 const glyph=d=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>',GLYPH={prev:glyph('M15 5l-7 7 7 7'),next:glyph('M9 5l7 7-7 7'),sound:glyph('M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM20 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'),edit:glyph('M4 6h9m5 0h2M4 12h2m5 0h9M4 18h11m5 0h0M18 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM11 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM20 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z')}
 const hidden=p=>(cfg.zones||[]).some(z=>K.meters(p,[z.lat,z.lon])<=(+z.radius||200)),secsOf=()=>LENGTHS[cfg.lifeLen]||LENGTHS.mid
 const ready=()=>!records.length||Cloud.complete()
 // Ältere Jahre laden nach: warten, sonst fehlt der Anfang des Films.
 async function whole(my){for(let i=0;i<150&&!ready();i++){my.note('Ältere Jahre werden geladen …');await new Promise(ok=>setTimeout(ok,200));if(ui!==my)return false}return true}
 function script(){
  const ds=days.filter(d=>/^\d{4}-/.test(d.day)),tier=typeof Tier==='object'?Tier.level():2,list=ways(ds,{hidden,budget:tier>1?150000:60000})
  return plan({ways:list,trips:Journey.find(ds),home:Journey.homes(ds),secs:secsOf(),most:MOST[cfg.lifeLen]||MOST.mid,pick:Array.isArray(cfg.lifeTrips)?cfg.lifeTrips:null})
 }
 async function open(){
  if(ui)return
  if(typeof maplibregl!=='object'||mapOff)return say('Der Lebensfilm braucht 3D-Grafik (WebGL 2). Die ist auf diesem Gerät nicht verfügbar.')
  const el=document.createElement('dialog');el.className='lf';el.setAttribute('aria-label','Lebensfilm')
  el.innerHTML='<div class="lf-stage"><canvas class="lf-sky" aria-hidden="true"></canvas><div class="lf-map"></div><canvas class="lf-hud" aria-hidden="true"></canvas></div><p class="lf-note" role="status"></p>'+
   '<div class="lf-bar"><button type="button" class="ui-btn ui-btn--primary ui-btn--icon" data-l="play" aria-label="Abspielen" disabled>'+icon('play')+'</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon" data-l="prev" aria-label="Voriges Kapitel" disabled>'+GLYPH.prev+'</button><input type="range" min="0" max="1000" value="0" aria-label="Position im Film" disabled><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon" data-l="next" aria-label="Nächstes Kapitel" disabled>'+GLYPH.next+'</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon" data-l="sound" aria-label="Musik" aria-pressed="false" disabled>'+GLYPH.sound+'</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon" data-l="edit" aria-label="Film anpassen" disabled>'+GLYPH.edit+'</button>'+
   '<button type="button" class="ui-btn ui-btn--secondary" data-l="video" disabled>Video</button>'+'</div><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon lf-x" data-l="close" aria-label="Lebensfilm schließen">'+icon('close')+'</button>'
  document.body.append(el);el.showModal()
  const q=k=>el.querySelector('[data-l="'+k+'"]'),range=el.querySelector('input'),stage=el.querySelector('.lf-stage'),note=t=>{const n=el.querySelector('.lf-note');if(n.textContent!==t)n.textContent=t}
  const my=ui={el,note,t:0,playing:false,halt:null,job:0,map:null,p:null,rec:false,tune:null,pics:new Map(),ground:false}
  el.addEventListener('close',()=>{my.halt?.();hush();my.audio?.close?.().catch?.(()=>{});my.job++;for(const l of my.pics.values())for(const b of l)b.close?.();my.size?.disconnect();try{my.map?.remove()}catch{};el.remove();if(ui===my)ui=null})
  el.addEventListener('cancel',e=>{if(my.rec){e.preventDefault();my.job++}})
  el.onclick=e=>{const k=e.target.closest('button')?.dataset.l;if(!k)return
   if(k==='close'){if(my.rec){my.job++;return}el.close()}
   else if(k==='play')my.playing?pause():play()
   else if(k==='video')form()
   else if(k==='edit')adjust()
   else if(k==='sound'){cfg.lifeMusic=cfg.lifeMusic===false;Promise.resolve(save()).catch(()=>{});sound();if(cfg.lifeMusic&&my.playing)sing();else hush()}
   else{const marks=[0,...my.p.shots.map(s=>s.from),my.p.ride[1]],at=k==='next'?marks.find(x=>x>my.t+.05):marks.filter(x=>x<my.t-.8).at(-1);seek(k==='next'?at??my.p.secs:at??0)}}
  range.oninput=()=>seek(range.value/1000*my.p.secs)
  el.onkeydown=e=>{if(e.key===' '&&(e.target===range||e.target===el)&&my.p){e.preventDefault();q('play').click()}}
  note('Film wird vorbereitet …')
  try{
   if(!await whole(my))return
   const late=!ready(),p=my.p=script();if(ui!==my)return
   if(!p)return note('Noch keine Wege mit Datum. Importiere zuerst deine Daten.')
await names(p);if(tall())demProtocol();if(cfg.lifeMusic!==false&&!Motion.still())tune(p).catch(e=>console.warn('Keine Musik',e))
   await document.fonts?.load?.('700 40px "DM Sans"').catch(()=>{});if(ui!==my)return
   const m=my.map=new maplibregl.Map({container:el.querySelector('.lf-map'),style:style(cfg.online!==false),center:[0,0],zoom:1,interactive:false,attributionControl:false,fadeDuration:0,centerClampedToGround:false,maxPitch:75,pixelRatio:typeof Tier==='object'?Tier.pixelRatio():undefined,locale:{'Map.Title':'Lebensfilm'}})
   m.addControl(new maplibregl.AttributionControl({compact:false}),'bottom-left')
   my.lights=lights(p);my.air=shell(p,typeof Tier!=='object'||Tier.level()>1)
   m.on('error',e=>console.warn(e.error||e))
   await new Promise((ok,no)=>{m.once('style.load',ok);setTimeout(()=>no(Error('Die Karte antwortet nicht.')),20000)});if(ui!==my)return
   stage2(m);sound()
   my.paint=brush();my.size=new ResizeObserver(()=>{if(!my.rec)layout()});layout();my.size.observe(stage)
   for(const b of el.querySelectorAll('[disabled]'))b.disabled=false
   note(late?'Ältere Jahre konnten nicht geladen werden und fehlen im Film.':'');q('play').focus();play()
  }catch(e){console.warn(e);note('Der Film kann hier nicht starten: '+(e.message||e))}
  function stage2(m){if(!m.getLayer('life-lights')){my.lights.reset();m.addLayer(my.lights,m.getLayer('country')?'country':undefined)}if(!m.getLayer('life-air'))m.addLayer(my.air,'life-lights');sky(m)}
  function sky(m){try{m.setSky({'sky-color':'#050b18','horizon-color':'#2f6fb0','fog-color':'#0b1622','sky-horizon-blend':.7,'horizon-fog-blend':.6,'fog-ground-blend':.4,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,.9,5,.7,8,0]})}catch{}}
  // Bildschirmpunkt eines Orts im Abspann, null auf der Rückseite der Kugel.
  function brush(more={}){
   return painter(my.p,{sample:!records.length,place:q=>{try{const l=new maplibregl.LngLat(E.wrap(q[1]),q[0]),c=my.map.getCenter(),r=512*2**my.map.getZoom()/(2*Math.PI*Math.cos(c.lat*rad)),turn=Math.sin(c.lat*rad)*Math.sin(l.lat*rad)+Math.cos(c.lat*rad)*Math.cos(l.lat*rad)*Math.cos((l.lng-c.lng)*rad);if(turn<r/(r+1.5*stage.clientHeight)+.06)return null;const o=my.map.project(l),k=my.zoom2||my.k;return {x:o.x*k,y:o.y*k}}catch{return null}},...more})
  }
  function layout(){
   const w=stage.clientWidth,h=stage.clientHeight,k=Math.min(2,devicePixelRatio||1),hud=el.querySelector('.lf-hud'),sky=el.querySelector('.lf-sky')
   hud.width=Math.round(w*k);hud.height=Math.round(h*k);sky.width=w;sky.height=h
   my.map.resize();my.cam=director(my.p,w,h);my.k=k;my.lights.scale=my.map.getPixelRatio()*clamp(Math.min(w,h)/620,.8,1.5);show()
  }
  // Kamera, Gelände und Lichtspuren auf die Filmzeit t stellen.
  function stand(t,cam){
   const m=my.map,c=cam(t),on=c.up>=0&&!!m.getSource('dem');my.lights.at(t,on?c:{...c,up:-1});my.air.at(t,c)
   if(on!==my.ground)try{m.setTerrain(on?{source:'dem',exaggeration:.001}:null);my.ground=on}catch(e){console.warn(e)}
   if(on)try{m.terrain.exaggeration=Math.max(.001,c.up*STEEP)}catch{}
   m.jumpTo({center:[E.wrap(c.lng),c.lat],zoom:c.zoom,pitch:c.pitch,bearing:c.bearing,elevation:on?c.el:0});return c
  }
  // Höhen und Fotos einer Reise laden, bevor ihre Einstellung beginnt.
  function ready2(p,i){
   const s=p.shots[i];if(!s?.trip)return null
   return s.job??=Promise.all([heights(p,s).catch(e=>console.warn('Höhen für den Film fehlen',e)),pictures(p,s).catch(e=>console.warn('Fotos für den Film fehlen',e))])
  }
  async function heights(p,s){
   const L=my.lights;if(!tall()||!my.map.getSource('dem')||!hilly(s,stage.clientWidth,stage.clientHeight))return
   const b=s.box,px=(b.e-b.w)*.3+.05,py=(b.n-b.s)*.3+.05,pts=[[(b.s+b.n)/2,E.wrap((b.w+b.e)/2)]],to=[[],[],[]],rows=[]
   L.sets.forEach((q,i)=>{const from=s.a?q.ends[s.a-1]:0,end=q.ends[s.b-1]??0;rows.push([i,from,end])
    for(let k=from;k<end;k++){if(q.f[k*9+4]+q.f[k*9+5]>0)continue;for(const j of [0,2]){const la=latOf(q.f[k*9+j+1]),lo=lonOf(q.f[k*9+j]);if(la<b.s-py||la>b.n+py||Math.abs(E.wrap(lo-(b.w+b.e)/2))>(b.e-b.w)/2+px)continue;to[i].push(k,j/2,pts.length);pts.push([la,E.wrap(lo)])}}})
   const {heights:h}=await DEM.sample(pts,{maxTiles:9,regional:false});if(L!==my.lights)return
   const v=i=>Math.max(0,h[i]||0);to.forEach((l,i)=>{const q=L.sets[i];for(let n=0;n<l.length;n+=3)q.f[l[n]*9+4+l[n+1]]=v(l[n+2])});for(const [i,a,b] of rows)L.flush(i,a,b)
   s.high=v(0);if(!my.playing&&!my.rec)show()
  }
  async function pictures(p,s){
   if(cfg.lifePhotos===false||!records.length||!Trips.pictures)return
   const key=s.trip.from+s.trip.to;if(!my.pics.has(key)){
    const list=await Trips.pictures(s.trip),n=Math.min(2,list.length),pick=Array.from({length:n},(_,i)=>list[Math.floor((i+.5)*list.length/n)]),out=[]
    for(const q of pick)try{const b=await q.blob();if(!b)continue;const full=await createImageBitmap(b),z=Math.min(1,900/Math.max(full.width,full.height));if(z<1){out.push(await createImageBitmap(full,{resizeWidth:Math.round(full.width*z),resizeHeight:Math.round(full.height*z),resizeQuality:'high'}));full.close()}else out.push(full)}catch(e){console.warn(e)}
    if(ui!==my){for(const b of out)b.close();return}my.pics.set(key,out)}
   s.pics=my.pics.get(key)
  }
  function show(){
   const p=my.p,at=upto(p.shots,my.t,s=>s.from)-1;for(const i of [at,at+1,at+2])ready2(p,i)
   for(const s of p.shots)if(s.high!=null&&s.el!==s.high)s.el=my.playing&&Math.abs(s.high-(s.el||0))>2?(s.el||0)+(s.high-(s.el||0))*.12:s.high
   const c=stand(my.t,my.cam);my.map.triggerRepaint()
   const sky=el.querySelector('.lf-sky');if(c.zoom<7)stars(sky.getContext('2d'),sky.width,sky.height,c,p,my.t)
   const hud=el.querySelector('.lf-hud'),g=hud.getContext('2d'),low=el.querySelector('.lf-bar').offsetHeight*my.k+(parseFloat(getComputedStyle(el.querySelector('.lf-bar')).bottom)||0)*my.k
   g.clearRect(0,0,hud.width,hud.height);my.paint(g,hud.width,hud.height,my.t,clamp(Math.min(stage.clientWidth,stage.clientHeight)/34,11,24)*my.k,low)
   range.value=Math.round(my.t/p.secs*1000);const s=state(p,my.t),shot=p.shots[s.shot],txt=s.part==='intro'?'Vorspann':s.part==='outro'?'Abspann, '+num(p.m/(cfg.unit==='mi'?1609.344:1000),0)+' '+cfg.unit:s.day.slice(0,4)+(shot.trip?', '+shot.name:'');if(range.getAttribute('aria-valuetext')!==txt)range.setAttribute('aria-valuetext',txt)
  }
  /* Musik: läuft neben dem Bild her. Weicht sie ab, folgt das Bild dem Ton. */
  function sound(){q('sound').setAttribute('aria-pressed',cfg.lifeMusic!==false)}
  function hush(){const s=my.song;my.song=null;if(s)try{s.g.gain.setTargetAtTime(0,my.audio.currentTime,.05);s.n.stop(my.audio.currentTime+.25)}catch{}}
  function tune(p){return p.tune??=score(p)}
  async function sing(){
   hush();const p=my.p,X=window.AudioContext||window.webkitAudioContext;if(cfg.lifeMusic===false||!X||Motion.still())return
   const run=my.run=(my.run||0)+1
   try{my.audio??=new X();my.audio.resume?.().catch?.(()=>{});const buf=await tune(p);if(run!==my.run||my.p!==p||!my.playing||ui!==my||cfg.lifeMusic===false||my.audio.state!=='running')return
    const n=my.audio.createBufferSource(),g=my.audio.createGain();n.buffer=buf;g.gain.setValueAtTime(0,my.audio.currentTime);g.gain.linearRampToValueAtTime(1,my.audio.currentTime+.3);n.connect(g).connect(my.audio.destination);n.start(0,Math.min(my.t,buf.duration-.01));my.song={n,g,at:my.audio.currentTime-my.t}
   }catch(e){console.warn('Keine Musik',e)}
  }
  function set(on){my.playing=on;const b=q('play');b.innerHTML=icon(on?'pause':'play');b.setAttribute('aria-label',on?'Pause':'Abspielen')}
  function pause(){my.halt?.();my.halt=null;hush();set(false)}
  function seek(t){my.t=clamp(t,0,my.p.secs);show();if(my.playing)sing()}
  function play(){
   my.halt?.();if(my.t>=my.p.secs-.05)my.t=0;set(true);const stops=[INTRO*.6,...my.p.shots.map(s=>s.to-.02),my.p.secs];let hold=9e9;sing()
   my.halt=Motion.loop(dt=>{
    // Reduzierte Bewegung: ein Standbild je Kapitel statt Flug.
    if(Motion.still()){hold+=dt;if(hold<2600)return;hold=0;my.t=stops.find(x=>x>my.t+.01)??my.p.secs}else{my.t=Math.min(my.p.secs,my.t+dt/1000);const s=my.song;if(s){const a=my.audio.currentTime-s.at;if(Math.abs(a-my.t)>.12)my.t=clamp(a,0,my.p.secs)}}
    show();if(my.t>=my.p.secs){my.halt=null;set(false);return false}
   })
  }
  /* ---------- Film ---------- */
  const pick=(k,t,list,on)=>'<label>'+t+'<select data-v="'+k+'">'+list.map(([a,b])=>'<option value="'+a+'"'+(String(on)===String(a)?' selected':'')+'>'+b+'</option>').join('')+'</select></label>',tick=(k,t,on)=>'<label class="film-tick"><input type="checkbox" data-v="'+k+'"'+(on?' checked':'')+'> '+t+'</label>'
  const LEN=[['short','Kurz'],['mid','Mittel'],['long','Lang']],lenOf=()=>LENGTHS[cfg.lifeLen]?cfg.lifeLen:'mid',keep=()=>Promise.resolve(save()).catch(()=>{})
  // Neues Drehbuch einsetzen. Die Karte und geladene Fotos bleiben.
  async function use(p){
   const m=my.map;await names(p);if(ui!==my)return false
   if(my.ground){m.setTerrain(null);my.ground=false}for(const l of ['life-lights','life-air'])if(m.getLayer(l))m.removeLayer(l);my.p=p;my.lights=lights(p);my.air=shell(p,typeof Tier!=='object'||Tier.level()>1);stage2(m);my.paint=brush();return true
  }
  /* Anpassen: Länge, Zutaten und welche Reisen einen eigenen Kameraflug bekommen. */
  function adjust(){
   pause();const body=document.createElement('div');body.className='film-form lf-form';const all=my.p.all,unit=cfg.unit==='mi'?1609.344:1000
   body.innerHTML=pick('len','Länge',LEN,lenOf())+tick('music','Musik, passend zum Film berechnet',cfg.lifeMusic!==false)+(cfg.online!==false&&cfg.realTerrain!==false&&(typeof Tier!=='object'||Tier.level()>0)?tick('terrain','Berge und Täler in 3D',cfg.lifeTerrain!==false):'')+(records.length?tick('photos','Fotos der Reisen zeigen',cfg.lifePhotos!==false):'')+
    (all.length?'<fieldset class="lf-trips"><legend>Reisen mit eigenem Kameraflug</legend><label class="film-tick"><input type="checkbox" data-v="auto"'+(Array.isArray(cfg.lifeTrips)?'':' checked')+'> Automatisch: Fernreisen immer, weitere nach Platz</label><div class="lf-list">'+all.map(t=>'<label class="film-tick"><input type="checkbox" data-trip="'+t.from+'"'+(t.on?' checked':'')+'><span><b translate="no">'+esc(t.name||'')+'</b><small>'+(t.from===t.to?date(t.from):date(t.from)+' bis '+date(t.to))+'</small><small>'+num(t.m/unit,0)+' '+cfg.unit+' von zu Hause'+(t.way<1000?' · keine Wege aufgezeichnet':'')+'</small></span></label>').join('')+'</div></fieldset>':'')+
    '<p>Tage ohne GPS-Weg erscheinen als Lichtpunkte, Verbindungen ohne Aufzeichnung gestrichelt.</p>'
   const get=k=>body.querySelector('[data-v='+k+']'),auto=get('auto')
   body.onchange=e=>{if(e.target.dataset.trip&&auto)auto.checked=false;if(e.target===auto&&auto.checked)for(const b of body.querySelectorAll('[data-trip]'))b.checked=!!all.find(t=>t.from===b.dataset.trip)?.on}
   LH2GPXKit.sheet({title:'Film anpassen',body,actions:[{label:'Bild speichern',onClick:()=>still()},{label:'Übernehmen',kind:'primary',onClick:async()=>{
    cfg.lifeLen=get('len').value;cfg.lifeMusic=get('music').checked;const was=cfg.lifeTerrain!==false;if(get('terrain'))cfg.lifeTerrain=get('terrain').checked;if(get('photos'))cfg.lifePhotos=get('photos').checked
    if(auto)cfg.lifeTrips=auto.checked?null:[...body.querySelectorAll('[data-trip]:checked')].map(b=>b.dataset.trip);keep();sound()
    try{const p=script();if(was!==(cfg.lifeTerrain!==false)){demProtocol();const m=my.map;if(my.ground){m.setTerrain(null);my.ground=false}for(const l of ['life-lights','life-air'])m.removeLayer(l);m.setStyle(style(cfg.online!==false),{diff:false});await new Promise(ok=>m.once('style.load',ok));stage2(m)}
     if(await use(p)){my.t=0;layout();play()}}catch(e){console.warn(e);note('Der Film kann hier nicht starten: '+(e.message||e))}}}]})
  }
  // Das Bild, das gerade zu sehen ist, in voller Auflösung.
  function still(){
   const m=my.map,src=m.getCanvas(),cv=document.createElement('canvas');cv.width=src.width;cv.height=src.height
   m.once('render',()=>{const g=cv.getContext('2d'),W=cv.width,H=cv.height,k=W/stage.clientWidth,fs=clamp(Math.min(stage.clientWidth,stage.clientHeight)/34,11,24)*k;stars(g,W,H,my.cam(my.t),my.p,my.t);g.drawImage(src,0,0);my.zoom2=k;brush({credit:credits(),foot:fs*1.9})(g,W,H,my.t,fs);my.zoom2=0
    cv.toBlob(b=>{if(!b)return note('Das Bild konnte nicht gespeichert werden.');const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='lh2gpx-lebensfilm.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)},'image/png')});m.triggerRepaint()
  }
  const credits=()=>cfg.online===false?' ':(el.querySelector('.maplibregl-ctrl-attrib-inner')?.textContent||'').replace(/\s+/g,' ').trim()
  async function form(){
   pause();const last=await Reel.get('final'),job=last?null:await Reel.get('job');if(ui!==my||my.rec)return;const v={shape:'tall',res:720,fps:30,...cfg.lifeVid},body=document.createElement('div');body.className='film-form'
   body.innerHTML=(last?'<div class="lf-last"><span>Letztes Video: '+Math.round(last.secs)+' Sekunden · '+num(last.size/1e6,1)+' MB</span><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-r="open">Öffnen</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-r="drop">Löschen</button></div>':job?'<div class="lf-last"><span>Angefangenes Video: '+Math.round(job.next/job.parts*100)+' % fertig</span><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-r="go">Fortsetzen</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-r="drop">Löschen</button></div>':'')+pick('len','Länge',LEN,lenOf())+pick('shape','Format',[['tall','Hochkant 9:16'],['wide','Quer 16:9'],['square','Quadrat 1:1']],v.shape)+pick('res','Auflösung',[[720,'720p'],[1080,'1080p']],v.res)+(typeof Tier!=='object'||Tier.level()>1?pick('fps','Bilder pro Sekunde',[[30,'30'],[60,'60']],v.fps):'')+tick('music','Musik, passend zum Film berechnet',cfg.lifeMusic!==false)+
    '<p data-v="sum" role="status"></p><p>Der Film entsteht auf deinem Gerät und wird nicht hochgeladen. Er wird laufend gesichert: Lädt die Seite neu, kannst du fortsetzen. Er zeigt, wo du gewohnt hast und gereist bist. Prüfe das, bevor du ihn teilst.</p>'
   const get=k=>body.querySelector('[data-v='+k+']'),read=()=>{cfg.lifeLen=get('len').value;cfg.lifeMusic=get('music').checked;v.shape=get('shape').value;v.res=+get('res').value;v.fps=get('fps')?+get('fps').value:30;const z=Playback.size(v.shape,v.res),p=script();get('sum').textContent=Math.round(p.secs)+' Sekunden, '+z.w+' × '+z.h+', '+num(Math.round(p.secs*v.fps),0)+' Bilder. Je mehr Bilder, desto länger dauert es.';return p}
   body.onchange=read;read()
   const box=LH2GPXKit.sheet({title:'Lebensfilm speichern',body,actions:[{label:'Abbrechen'},{label:'Video erstellen',kind:'primary',onClick:()=>{const p=read();cfg.lifeVid=v;keep();sound();record(p,v)}}]})
   body.onclick=async e=>{const r=e.target.closest('[data-r]')?.dataset.r;if(!r)return;if(r==='drop'){await Reel.drop();Reel.flag();body.querySelector('.lf-last').remove();return}box.close();if(r==='open')offer(last);else{Object.assign(cfg,job.set);my.resume(job)}}
  }
  async function record(p,v,old=null){
   if(my.rec||ui!==my)return
   hush();my.rec=true;my.tune=null;const id=++my.job,m=my.map,ratio=m.getPixelRatio(),bar=el.querySelector('.lf-bar'),stopped=()=>id!==my.job||ui!==my;bar.inert=true;el.classList.add('rec')
   let lock=null,enc=null,late=0;const nap=ms=>new Promise(ok=>setTimeout(ok,ms)),halt=()=>Object.assign(Error('halt'),{halt:true})
   const wake=async()=>{try{if(!lock||lock.released)lock=await navigator.wakeLock?.request('screen')}catch{}}
   // Im Hintergrund hält das iPhone Grafik und Encoder an: warten statt scheitern.
   const seen=async()=>{if(!document.hidden)return;await new Promise(ok=>{const f=()=>{if(!document.hidden||stopped()){document.removeEventListener('visibilitychange',f);clearInterval(x);ok()}},x=setInterval(f,1000);document.addEventListener('visibilitychange',f)});await wake()}
   let lost=false;const src=m.getCanvas(),gone=()=>{lost=true},back=()=>{lost=false};src.addEventListener('webglcontextlost',gone);src.addEventListener('webglcontextrestored',back)
   try{
    note('Film wird vorbereitet …');await wake()
    if(!('VideoEncoder' in window))throw Error('Dieser Browser kann keine Videos erzeugen. Nimm Safari ab iOS 16.4, Chrome oder Edge.')
    const M=await import('./mediabunny.js'),{w:W,h:H}=Playback.size(v.shape,v.res),fps=v.fps===60?60:30,frames=Math.round(p.secs*fps),PART=fps*2,parts=Math.ceil(frames/PART),dur=Math.round(1e6/fps)
    let conf=null;for(const codec of ['avc1.640028','avc1.4d0028','avc1.42e028','avc1.42001f']){const c={codec,width:W,height:H,bitrate:Math.round((v.res>720?11e6:6e6)*(fps>30?1.4:1)),framerate:fps,avc:{format:'avc'}};try{if((await VideoEncoder.isConfigSupported(c)).supported){conf=c;break}}catch{}}
    if(!conf)throw Error(v.res>720||fps>30?'Dieses Gerät schafft diese Qualität nicht. Wähle 720p und 30 Bilder.':'Dieses Gerät kann keine H.264-Videos erzeugen.')
    if(!await use(p)||stopped())return
    const key=JSON.stringify([W,H,fps,frames,p.shots.map(s=>[s.year,s.name,Math.round(s.from*10)]),conf.codec]);let job=old?.key===key?old:null
    if(!job){if(old)say('Deine Daten oder Einstellungen haben sich geändert. Das Video beginnt von vorn.');await Reel.drop();job={key,own:!!records.length,v,fps,parts,next:0,secs:frames/fps,music:cfg.lifeMusic!==false,set:{lifeLen:cfg.lifeLen,lifeTrips:cfg.lifeTrips??null,lifePhotos:cfg.lifePhotos,lifeTerrain:cfg.lifeTerrain,lifeMusic:cfg.lifeMusic,lifeVid:v}};await Reel.put('job',job)}
    navigator.storage?.persist?.().catch?.(()=>{});Reel.flag('part')
    if(job.next<parts){
     // Die Bühne bekommt das Seitenverhältnis des Films, so passt der Ausschnitt genau.
     const k=Math.min(el.clientWidth/W,el.clientHeight/H);Object.assign(stage.style,{width:Math.round(W*k)+'px',height:Math.round(H*k)+'px'});m.resize()
     const w=stage.clientWidth,h=stage.clientHeight,cam=director(p,w,h);m.setPixelRatio(Math.min(4,W/w));my.lights.scale=W/w*clamp(Math.min(w,h)/620,.8,1.5)
     const cv=document.createElement('canvas');cv.width=W;cv.height=H;my.zoom2=W/w;const g=cv.getContext('2d'),fs=Math.min(W,H)/30,paint=brush({credit:credits(),foot:fs*(cfg.online===false?1.9:2.6)})
     let list=[],bytes=[],meta=null,fail=null
     const make=()=>{try{enc?.state!=='closed'&&enc?.close()}catch{};fail=null;enc=new VideoEncoder({error:e=>{fail=e},output:(c,i)=>{const d=new Uint8Array(c.byteLength);c.copyTo(d);list.push({type:c.type,ts:c.timestamp,dur:c.duration||dur,len:d.length});bytes.push(d);if(i?.decoderConfig)meta=i.decoderConfig}});enc.configure(conf)}
     // Synchron zeichnen: hängt nicht am Bildtakt des Browsers. Fehlende Kacheln abwarten, bei Ausfall nur kurz.
     const frame=async i=>{
      const t=i/fps,at=upto(p.shots,t,s=>s.from)-1;await Promise.all([ready2(p,at),ready2(p,at+1)]);for(const s of p.shots)if(s.high!=null)s.el=s.high
      const c=stand(t,cam),until=performance.now()+(late<3?4000:400);for(;;){if(stopped())throw halt();if(lost)throw Error('Grafik verloren');m.redraw();if(m.areTilesLoaded()){late=0;break}if(performance.now()>until){late++;break}await nap(20)}
      stars(g,W,H,c,p,t);g.drawImage(src,0,0,W,H);paint(g,W,H,t,fs)
     }
     make();const t0=performance.now(),i0=job.next*PART,hud=el.querySelector('.lf-hud'),hg=hud.getContext('2d');let tries=0
     for(let s=job.next;s<parts;s++){
      list=[];bytes=[]
      try{
       for(let i=s*PART;i<Math.min(frames,(s+1)*PART);i++){
        if(stopped())throw halt();await seen();await frame(i);if(fail||enc.state==='closed')throw fail||Error('Encoder beendet')
        while(enc.encodeQueueSize>4&&!fail)await nap(4)
        const f=new VideoFrame(cv,{timestamp:Math.round(i*1e6/fps),duration:dur});try{enc.encode(f,{keyFrame:i===s*PART})}finally{f.close()}
        if(i%6===0){hg.clearRect(0,0,hud.width,hud.height);hg.drawImage(cv,0,0,hud.width,hud.height);const left=(performance.now()-t0)/(i-i0+1)*(frames-i-1)/1000;note(Math.round(i/frames*100)+' %'+(i-i0>30?' · noch etwa '+(left<90?Math.max(5,Math.round(left/5)*5)+' s':Math.round(left/60)+' min'):'')+' · Lass diesen Tab offen.')}
        if(i===Math.round((p.ride[1]+OUTRO*.55)*fps))job.poster=await (await new Promise(ok=>cv.toBlob(ok,'image/jpeg',.82)))?.arrayBuffer()
        await nap(0)
       }
       await Promise.race([enc.flush(),nap(20000).then(()=>{throw Error('Encoder antwortet nicht')})]);if(fail)throw fail;if(!list.length)throw Error('Encoder liefert keine Bilder')
      }catch(e){
       if(e.halt||stopped())throw halt()
       if(++tries>4)throw e
       console.warn('Abschnitt wird wiederholt',e);for(let i=0;i<40&&lost;i++)await nap(250);if(lost)throw Error('Die Grafik ist ausgefallen. Öffne den Film neu, dann geht es an dieser Stelle weiter.')
       for(let i=0;i<40&&!(m.style&&m.isStyleLoaded());i++)await nap(250);if(!m.getTerrain())my.ground=false;stage2(m);await seen();make();s--;continue
      }
      tries=0;const data=new Uint8Array(bytes.reduce((a,b)=>a+b.length,0));let o=0;for(const b of bytes){data.set(b,o);o+=b.length}
      await Reel.put('part/'+nr(s),{data,list,meta:meta&&{...meta}});job.next=s+1;await Reel.put('job',job)
     }
    }
    note('Video wird zusammengesetzt …');const end=await mux(job,p,M);note('');await offer(end)
   }catch(e){
    if(e.halt||stopped()){Reel.flag();note('Video angehalten. Unter „Video“ kannst du es fortsetzen.')}
    else{console.warn(e);note('Video fehlgeschlagen: '+(e.message||e))}
   }finally{
    try{enc?.state!=='closed'&&enc?.close()}catch{};lock?.release?.().catch?.(()=>{});src.removeEventListener('webglcontextlost',gone);src.removeEventListener('webglcontextrestored',back)
    my.rec=false;bar.inert=false;el.classList.remove('rec');stage.removeAttribute('style');if(ui===my){try{m.setPixelRatio(ratio);my.zoom2=0;my.paint=brush();my.t=0;layout()}catch(e){console.warn(e)}}}
  }
  my.play=play;my.pause=pause;my.seek=seek;my.record=(v,p=script())=>record(p,v);my.resume=job=>record(script(),job.v,job)
 }
 return {open,saved,ways,plan,state,director,color,painter,ground,score,get ui(){return ui}}
})()
if(typeof module!=='undefined')module.exports=LifeFilm
