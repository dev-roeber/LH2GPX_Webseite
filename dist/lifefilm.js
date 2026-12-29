'use strict'
/* LH2GPX · Lebensfilm: alle Wege aller Jahre wachsen als Lichtspuren über den Globus, Reisen bekommen eine eigene Einstellung.
   Jedes Bild hängt nur von der Filmzeit t ab. Wiedergabe, Regler und MP4 zeigen deshalb genau dasselbe.
   LifeFilm.ways(tage)   Wege ohne GPS-Lücken und Privatzonen, vereinfacht
   LifeFilm.plan(...)    Drehbuch: Einstellungen und Wachstumszeit je Weg
   LifeFilm.open()       Vollbild. Der Film entsteht auf dem Gerät und wird nicht hochgeladen. */
const LifeFilm=(()=>{
 const E=typeof Engine==='object'?Engine:require('./engine.js'),R=typeof Rhythm==='object'?Rhythm:require('./rhythm.js'),K=typeof Core==='object'?Core:require('./core.js')
 const rad=Math.PI/180,INTRO=4.5,OUTRO=8,SHOT=3.2,FAR=3e4,LENGTHS={short:35,mid:60,long:100}
 const MONTH=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember']
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),ease=x=>{x=clamp(x,0,1);return x*x*x*(x*(6*x-15)+10)}
 const mx=lon=>(lon+180)/360,my=lat=>.5-Math.log(Math.tan(Math.PI/4+clamp(lat,-85,85)*rad/2))/(2*Math.PI),lonOf=x=>x*360-180,latOf=y=>(2*Math.atan(Math.exp((.5-y)*2*Math.PI))-Math.PI/2)/rad

 /* ---------- Wege ---------- */
 // Punkte näher als tol Meter am letzten entfallen. Reicht das Budget nicht, wird tol größer: kein Weg fällt ganz weg.
 function thin(line,tol){const out=[line[0]];for(let i=1;i<line.length-1;i++)if(K.meters(line[i],out.at(-1))>=tol)out.push(line[i]);out.push(line.at(-1));return out}
 function ways(ds,{hidden=()=>false,budget=150000}={}){
  const list=[]
  for(const d of ds.filter(d=>/^\d{4}-/.test(d.day)).sort((a,b)=>a.day.localeCompare(b.day)))
   for(const r of d.items.filter(r=>r.kind==='track'&&r.pts?.length>1).sort((a,b)=>(a.start??0)-(b.start??0))){
    const lines=[]
    for(const s of E.spans(r.pts)){let l=[];for(const p of s){if(hidden(p)){if(l.length>1)lines.push(l);l=[]}else l.push(p)}if(l.length>1)lines.push(l)}
    if(lines.length)list.push({day:d.day,m:r.m||0,lines})
   }
  for(let tol=25;;tol*=1.7){
   let n=0;const out=list.map(w=>{const lines=w.lines.map(l=>thin(l,tol));for(const l of lines)n+=l.length-1;return {...w,lines}})
   if(n<=budget||tol>5000)return out
  }
 }
 // Ausschnitt ohne die äußersten Ausreißer.
 function area(list,cut=.04){
  const la=[],lo=[];let ref=null
  for(const w of list)for(const l of w.lines){const step=Math.max(1,Math.floor(l.length/60));for(let i=0;i<l.length;i+=step){ref??=l[i][1];la.push(l[i][0]);lo.push(ref+E.wrap(l[i][1]-ref))}}
  if(!la.length)return null
  const by=(a,b)=>a-b,q=(v,f)=>v[Math.round((v.length-1)*f)];la.sort(by);lo.sort(by)
  return {s:q(la,cut),n:q(la,1-cut),w:q(lo,cut),e:q(lo,1-cut)}
 }
 const mid=b=>[(b.s+b.n)/2,(b.w+b.e)/2]

 /* ---------- Drehbuch ----------
    Je Jahr mindestens eine Einstellung auf die gewohnte Umgebung, dazu so viele Reisen, wie in die Länge passen.
    Die weitesten zuerst, höchstens vier je Jahr. Übrige Reisen leuchten trotzdem auf, nur ohne Kamera. */
 function plan({ways:list,trips=[],home=()=>null,secs=60}){
  if(!list.length)return null
  const years=[...new Set(list.map(w=>w.day.slice(0,4)))],ride=Math.max(secs-INTRO-OUTRO,years.length*1.6)
  const near=w=>{const h=home(w.day);return !!h&&w.lines.every(l=>K.meters(l[0],h)<FAR&&K.meters(l.at(-1),h)<FAR&&K.meters(l[l.length>>1],h)<FAR)}
  const tripOf=w=>trips.findIndex(t=>w.day>=t.from&&w.day<=t.to)
  const tag=list.map(w=>({w,trip:tripOf(w),near:near(w)}))
  const rank=trips.map((t,i)=>{const rows=tag.filter(x=>x.trip===i&&!x.near),h=home(t.from);if(!rows.length)return null
   const a=mid(area(rows.map(x=>x.w)));return {i,year:t.from.slice(0,4),score:Math.log10(1+(h?K.meters(a,h):0)/1000)*2+Math.log10(1+rows.reduce((s,x)=>s+x.w.m,0)/1000)}}).filter(Boolean).sort((a,b)=>b.score-a.score)
  const build=on=>{const out=[];for(const x of tag){const key=on.has(x.trip)?'t'+x.trip:'y'+x.w.day.slice(0,4);if(out.at(-1)?.key!==key)out.push({key,trip:on.has(x.trip)?trips[x.trip]:null,year:x.w.day.slice(0,4),rows:[]});out.at(-1).rows.push(x)}return out}
  const slots=Math.floor(ride/SHOT),on=new Set(),per={}
  let shots=build(on)
  for(const t of rank){if((per[t.year]||0)>=4)continue;on.add(t.i);const next=build(on);if(next.length>slots){on.delete(t.i);continue}shots=next;per[t.year]=(per[t.year]||0)+1}
  for(const s of shots){
   const away=s.rows.filter(x=>!x.near),usual=s.rows.filter(x=>x.trip<0),pick=s.trip?(away.length?away:s.rows):(usual.length?usual:s.rows)
   s.box=area(pick.map(x=>x.w),s.trip?.01:.02);s.weight=Math.sqrt(s.rows.reduce((a,x)=>a+x.w.m,0)+1)*(s.trip?1.4:1)
  }
  const all=shots.reduce((a,s)=>a+s.weight,0),floor=Math.min(SHOT*.8,ride/shots.length),extra=ride-floor*shots.length
  let t=INTRO,m=0;const out=[]
  shots.forEach((s,i)=>{
   s.from=t;t+=floor+extra*s.weight/all;s.to=t
   const km=i?K.meters(mid(shots[i-1].box),mid(s.box))/1000:0;s.fly=Math.min((s.to-s.from)*.5,i?clamp(.8+.4*Math.log10(1+km/20),.8,2.2):1.8)
   // Wege einer Einstellung nacheinander, sie überlappen sich beim Wachsen.
   const a=s.from+s.fly*.6,span=s.to-.15-a,grow=clamp(span*.3,.2,1.2),w=s.rows.map(x=>Math.sqrt(x.w.m)+1),sum=w.reduce((x,y)=>x+y,0);let c=0
   s.rows.forEach((x,j)=>{const t0=a+(span-grow)*c/sum;c+=w[j];m+=x.w.m;out.push({...x.w,t0,t1:t0+grow,sum:m,year:x.w.day.slice(0,4)})})
   delete s.rows;delete s.weight
  })
  const days=[];let last='';for(const w of out){if(w.day!==last)days.push(w.t0);last=w.day}
  return {years,shots,trips:rank.length,ways:out,days,ride:[INTRO,t],secs:t+OUTRO,m,box:area(out.map(w=>w),0)}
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
 function director(p,w,h){
  const pose=(i,t)=>{ // -1 Vorspann, n Abspann
   if(i<0){const b=fit(p.shots[0].box,w,h),k=clamp(t/INTRO,0,1);return {lat:b.lat*.7,lng:b.lng-95*(1-k)-12,zoom:globeZoom(b.lat*.7,w,h,.37+.05*k),pitch:0,bearing:0}}
   if(i>=p.shots.length){const b=fit(p.box,w,h,9.5),k=clamp((t-p.ride[1])/OUTRO,0,1);if(b.zoom>3)return {...b,zoom:b.zoom-.15+.1*k,pitch:b.zoom>4?30:0,bearing:0}
    const [la,lo]=mid((p.shots.findLast(s=>!s.trip)||p.shots.at(-1)).box);const from=mid(p.shots.at(-1).box)[1]+60,turn=160+(((lo-from-160)%360)+360)%360;return {lat:la*.6,lng:from+turn*ease(k/.92),zoom:globeZoom(la*.6,w,h),pitch:0,bearing:0}} // eine Drehung, am Ende steht der gewohnte Ort vorn
   const s=p.shots[i],k=(t-s.from)/(s.to-s.from),dir=i%2?-1:1,b=fit(s.box,w,h,s.trip?12.8:11.4);return {...b,zoom:b.zoom+.16*k,pitch:b.zoom>4?(s.trip?52:40):0,bearing:dir*(-9+18*k)}
  }
  return t=>{
   const n=p.shots.length,i=t<p.ride[0]?-1:t>=p.ride[1]?n:upto(p.shots,t,s=>s.from)-1;if(i<0)return pose(-1,t)
   const from=i===n?p.ride[1]:p.shots[i].from,fly=i===n?2.6:p.shots[i].fly,k=(t-from)/fly
   return k>=1?pose(i,t):arc(pose(i-1,t),pose(i,t),ease(k),w,h)
  }
 }

 /* ---------- Farben je Jahr: von Violett (früh) bis Orange (zuletzt) ---------- */
 const RAMP=[[150,118,255],[78,160,255],[48,214,200],[150,224,96],[255,200,72],[255,122,61]]
 function color(i,n){const x=(n>1?i/(n-1):1)*(RAMP.length-1),a=Math.min(RAMP.length-2,Math.floor(x));return RAMP[a].map((v,k)=>Math.round(v+(RAMP[a+1][k]-v)*(x-a)))}

 /* ---------- Lichtspuren (eigene Ebene in MapLibre) ----------
    Je Teilstück eine Kapsel, die im Shader wächst, weiß glüht und auf die Jahresfarbe abkühlt. Erst der Schein aus groben
    Teilstücken (hellster Wert gewinnt, nichts brennt aus), darüber die feine Linie: das jüngste Jahr liegt oben. */
 function pieces(p,tol){
  // Lange Teilstücke unterteilen, sonst schneiden sie durch die Erdkugel.
  const split=(a,b)=>Math.max(1,Math.ceil(Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))/1.5)),rows=p.ways.map(w=>tol?w.lines.map(l=>thin(l,tol)):w.lines),ends=[];let n=0
  for(const ls of rows){for(const l of ls)for(let i=1;i<l.length;i++)n+=split(l[i-1],l[i]);ends.push(n)}
  const buf=new ArrayBuffer(n*28),f=new Float32Array(buf),u=new Uint8Array(buf),seen=new Set(),cell=q=>Math.round(q[0]*1500)*1e6+Math.round(q[1]*1000);let k=0
  p.ways.forEach((w,wi)=>{
   const c=color(p.years.indexOf(w.year),p.years.length),ls=rows[wi];let sum=0,d=0;for(const l of ls)for(let i=1;i<l.length;i++)sum+=K.meters(l[i-1],l[i])
   for(const l of ls)for(let i=1;i<l.length;i++){
    const a=l[i-1],b=l[i],q=split(a,b),m=K.meters(a,b)/q,x=cell(a),y=cell(b),key=w.year+(x<y?x+'|'+y:y+'|'+x),again=seen.has(key);seen.add(key)
    const at=v=>[mx(a[1]+(b[1]-a[1])*v),my(a[0]+(b[0]-a[0])*v)],T=v=>w.t0+(w.t1-w.t0)*Math.min(1,v/(sum||1))
    // Schon im selben Jahr gegangene Stücke (again) glühen nur kurz auf, danach leuchtet das erste weiter.
    for(let j=0;j<q;j++){f.set([...at(j/q),...at((j+1)/q),T(d),T(d+m)],k*7);u.set([...c,again?0:255],k*28+24);d+=m;k++}
   }
  })
  return {buf,n,ends}
 }
 function lights(p){
  const sets=[pieces(p,120),pieces(p,0)],shaders=new Map();let gl=null,vaos=[],buffers=[],begun=0
  const layer={id:'life-lights',type:'custom',renderingMode:'2d',now:0,scale:1,all:0,count:sets.map(s=>s.n),
   at(t){layer.now=t;begun=upto(p.ways,t,w=>w.t0);layer.all=clamp((t-p.ride[1])/2,0,1)},
   onAdd(_,g){
    gl=g;const corner=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,corner);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,-1,0,1,1,-1,1,1]),gl.STATIC_DRAW);buffers=[corner]
    vaos=sets.map(s=>{
     const vao=gl.createVertexArray(),data=gl.createBuffer();buffers.push(data);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,corner);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0)
     gl.bindBuffer(gl.ARRAY_BUFFER,data);gl.bufferData(gl.ARRAY_BUFFER,s.buf,gl.STATIC_DRAW)
     for(const [i,size,type,norm,off] of [[1,4,gl.FLOAT,false,0],[2,2,gl.FLOAT,false,16],[3,4,gl.UNSIGNED_BYTE,true,24]]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,type,norm,28,off);gl.vertexAttribDivisor(i,1)}
     gl.bindVertexArray(null);return vao})
    gl.bindBuffer(gl.ARRAY_BUFFER,null)
   },
   onRemove(){for(const s of shaders.values())gl.deleteProgram(s.prog);for(const b of buffers)gl.deleteBuffer(b);for(const v of vaos)gl.deleteVertexArray(v);shaders.clear()},
   shader(d){
    if(shaders.has(d.variantName))return shaders.get(d.variantName)
    const vs='#version 300 es\n'+d.vertexShaderPrelude+'\n'+d.define+`
layout(location=0) in vec2 a_corner;layout(location=1) in vec4 a_line;layout(location=2) in vec2 a_time;layout(location=3) in vec4 a_color;
uniform highp vec2 u_size;uniform highp float u_now;uniform highp float u_px;uniform highp float u_all;uniform highp float u_halo;
out highp vec3 v_at;out highp float v_wide;out highp float v_heat;out mediump vec3 v_color;
void main(){
 float heat=exp(-max(u_now-a_time.y,0.0)*1.6);v_at=vec3(0.0);v_wide=1.0;v_heat=heat;v_color=vec3(0.0);
 if(u_now<=a_time.x||(a_color.a<0.5&&heat<0.03)){gl_Position=vec4(2.0,2.0,2.0,1.0);return;}
 vec2 to=mix(a_line.xy,a_line.zw,clamp((u_now-a_time.x)/max(a_time.y-a_time.x,1e-4),0.0,1.0));
 vec4 A=projectTile(a_line.xy),B=projectTile(to),P=a_corner.x<0.5?A:B;
 vec2 d=(B.xy/B.w-A.xy/A.w)*u_size*0.5;float l=length(d);d=l>1e-3?d/l:vec2(1.0,0.0);
 float fade=a_color.a<0.5?heat:1.0;
 v_wide=(u_halo>0.5?(7.0+9.0*heat+6.0*u_all)*fade:1.3+1.3*heat+1.2*u_all)*u_px;
 vec2 off=(vec2(-d.y,d.x)*a_corner.y+d*(a_corner.x*2.0-1.0))*v_wide;
 P.xy+=off/u_size*2.0*P.w;gl_Position=P;
 v_at=vec3(a_corner.x*l+(a_corner.x*2.0-1.0)*v_wide,a_corner.y*v_wide,l);
 v_color=mix(a_color.rgb,vec3(1.0,0.95,0.84),heat*0.9);
}`
    const fs=`#version 300 es
precision highp float;in vec3 v_at;in float v_wide;in float v_heat;in mediump vec3 v_color;uniform highp float u_halo;out highp vec4 o;
void main(){float s=length(vec2(max(max(-v_at.x,v_at.x-v_at.z),0.0),v_at.y))/v_wide;if(s>=1.0)discard;
 float a=u_halo>0.5?pow(1.0-s,1.7)*(0.72+0.2*v_heat):1.0-smoothstep(0.45,1.0,s);o=vec4(v_color*a,a);}`
    const prog=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);gl.attachShader(prog,x);gl.deleteShader(x)}
    gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error('Lichtspuren: '+gl.getProgramInfoLog(prog))
    const at={};for(const k of ['size','now','px','all','halo','projection_matrix','projection_fallback_matrix','projection_tile_mercator_coords','projection_clipping_plane','projection_transition'])at[k]=gl.getUniformLocation(prog,'u_'+k)
    const s={prog,at};shaders.set(d.variantName,s);return s
   },
   render(_,{shaderData,defaultProjectionData:q}){
    if(!begun)return
    const {prog,at}=layer.shader(shaderData);gl.useProgram(prog)
    gl.uniformMatrix4fv(at.projection_matrix,false,q.mainMatrix);gl.uniformMatrix4fv(at.projection_fallback_matrix,false,q.fallbackMatrix)
    gl.uniform4f(at.projection_tile_mercator_coords,...q.tileMercatorCoords);gl.uniform4f(at.projection_clipping_plane,...q.clippingPlane);gl.uniform1f(at.projection_transition,q.projectionTransition)
    gl.uniform2f(at.size,gl.drawingBufferWidth,gl.drawingBufferHeight);gl.uniform1f(at.now,layer.now);gl.uniform1f(at.px,layer.scale);gl.uniform1f(at.all,layer.all)
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.STENCIL_TEST);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND)
    sets.forEach((s,i)=>{gl.uniform1f(at.halo,i?0:1);gl.blendEquation(i?gl.FUNC_ADD:gl.MAX);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.bindVertexArray(vaos[i]);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,s.ends[begun-1])})
    gl.bindVertexArray(null);gl.blendEquation(gl.FUNC_ADD)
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
 function painter(p,{sample,foot=0,credit=''}){
  const bars=months(p),sans='"DM Sans",system-ui,sans-serif',rgb=(c,a=1)=>'rgba('+c.join(',')+','+a+')',tone=y=>color(Math.max(0,p.years.findLastIndex(v=>v<=String(y))),p.years.length),span=p.years.length>1?p.years[0]+' bis '+p.years.at(-1):p.years[0]
  return (g,W,H,t,fs,low=foot)=>{
   const s=state(p,t),shot=p.shots[s.shot],x=fs*1.3,font=(z,b)=>g.font=(b?'700 ':'')+Math.round(z)+'px '+sans
   const fit=(txt,z,b,max)=>{font(z,b);while(g.measureText(txt).width>max&&z>fs*.7){z*=.94;font(z,b)}return z}
   let v=g.createLinearGradient(0,0,0,fs*11);v.addColorStop(0,'rgba(2,6,12,.72)');v.addColorStop(1,'rgba(2,6,12,0)');g.fillStyle=v;g.fillRect(0,0,W,fs*11)
   v=g.createLinearGradient(0,H-low-fs*11,0,H);v.addColorStop(0,'rgba(2,6,12,0)');v.addColorStop(1,'rgba(2,6,12,.82)');g.fillStyle=v;g.fillRect(0,H-low-fs*11,W,fs*11+low)
   g.textBaseline='alphabetic';g.textAlign='left';g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=fs*.5
   // Lebenslinie: ein Balken je Monat, die Höhe zeigt die Strecke.
   const bw=(W-2*x)/bars.length,base=H-low-fs*1.9,tall=fs*2.6,gap=bw>3?Math.min(bw*.25,fs*.15):0;let label=-1e9
   bars.forEach((b,i)=>{const X=x+i*bw,h=Math.max(fs*.12,b.h*tall),k=b.a==null?(t>=p.ride[1]||bars.slice(i+1).some(n=>n.a!=null&&n.a<=t)?1:0):clamp((t-b.a)/Math.max(.01,b.b-b.a),0,1)
    g.fillStyle='rgba(255,255,255,.2)';g.fillRect(X,base-h,Math.max(.6,bw-gap),h);if(k>0){g.fillStyle=rgb(tone(b.y).map(Number));g.fillRect(X,base-h*k,Math.max(.6,bw-gap),h*k)}
    if((b.mo===0||i===0)&&X-label>fs*2.9&&(b.mo===0||bars.length-i<13||12-b.mo>fs*2.9/bw)){font(fs*.78);g.fillStyle=p.years.includes(String(b.y))&&b.a!=null&&t>=b.a?'#fff':'rgba(255,255,255,.62)';if(X+g.measureText(b.y).width<=W-x*.4){g.fillText(b.y,X,base+fs*1.05);label=X}}})
   const total=()=>{const km=num(s.m/(cfg.unit==='mi'?1609.344:1000),0);font(fs*2.5,true);g.fillStyle='#fff';const y=base-tall-fs*1;g.fillText(km,x,y);const w=g.measureText(km).width;font(fs*1.05);g.fillStyle='#d5e4ea';g.fillText(cfg.unit+' · '+num(s.days,0)+(s.days===1?' Tag':' Tage'),x+w+fs*.5,y)}
   font(fs*.74,true);g.fillStyle='#9be7c4';g.fillText('LEBENSFILM'+(sample?' · ERFUNDENE BEISPIELJAHRE':''),x,fs*1.9)
   if(s.part==='intro'){const k=ease(t/1.2)*(1-ease((t-INTRO+.8)/.8));g.globalAlpha=k;fit('Alle deine Wege',fs*3.2,true,W-2*x);g.fillStyle='#fff';g.fillText('Alle deine Wege',x,fs*5.4);font(fs*1.35);g.fillStyle='#d5e4ea';g.fillText(span,x,fs*7.5);g.globalAlpha=1}
   else if(s.part==='outro'){const k=ease((t-p.ride[1]-.6)/1.2),round=p.m/40075e3
    g.globalAlpha=k;fit(span,fs*3.2,true,W-2*x);g.fillStyle='#fff';g.fillText(span,x,fs*5.4);const line=round>=1?num(round,1)+'-mal um die Erde':[p.trips?p.trips+(p.trips===1?' Reise':' Reisen'):'',p.years.length>1?p.years.length+' Jahre':''].filter(Boolean).join(' · ');font(fs*1.35);g.fillStyle='#d5e4ea';g.fillText(line,x,fs*7.5);g.globalAlpha=1;total()}
   else{
    const y=s.day.slice(0,4),c=tone(y);font(fs*4.4,true);g.fillStyle='#fff';g.fillText(y,x,fs*6);g.fillStyle=rgb(c);g.fillRect(x,fs*6.7,fs*3,fs*.24)
    const txt=shot.trip&&shot.name||MONTH[+s.day.slice(5,7)-1],k=shot.trip?ease((t-shot.from-shot.fly*.35)/.6):1;g.globalAlpha=k;fit(txt,fs*(shot.trip?1.7:1.35),!!shot.trip,W-2*x);g.fillStyle=shot.trip?'#fff':'#d5e4ea';g.fillText(txt,x,fs*8.9);g.globalAlpha=1;total()
   }
   if(credit){ // Quellen lesbar halten: passt die Zeile nicht, kommen zwei
    const max=W-2*x-fs*5,z=fs*.58;font(z);const cut=credit.lastIndexOf('|')+1||credit.length>>1,rows=g.measureText(credit).width<=max?[credit]:[credit.slice(0,cut).replace(/\|$/,'').trim(),credit.slice(cut).trim()]
    g.textAlign='right';g.fillStyle='rgba(255,255,255,.85)';rows.forEach((r,i)=>g.fillText(r,W-x,H-fs*.5-(rows.length-1-i)*z*1.2,max));g.textAlign='left';font(fs*.95,true);g.fillStyle='#fff';g.fillText('LH2GPX',x,H-fs*.55)}
  }
 }
 function stars(g,W,H){
  const v=g.createRadialGradient(W*.5,H*.5,0,W*.5,H*.5,Math.max(W,H)*.75);v.addColorStop(0,'#0a1830');v.addColorStop(1,'#02050a');g.fillStyle=v;g.fillRect(0,0,W,H)
  let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647,u=Math.min(W,H)/900;for(let i=0;i<260;i++){const a=r();g.fillStyle='rgba(220,232,255,'+(.15+.6*a*a)+')';g.beginPath();g.arc(r()*W,r()*H,Math.max(.5,(.5+a*.9)*u),0,7);g.fill()}
 }

 /* ---------- Karte ---------- */
 const FREE='https://tiles.openfreemap.org/',NAME=['coalesce',['get','name:'+(typeof Lang==='object'?Lang.lang:'de')],['get','name:latin'],['get','name']]
 const style=online=>online?{version:8,projection:{type:'globe'},glyphs:FREE+'fonts/{fontstack}/{range}.pbf',
  sources:{sat:{type:'raster',tiles:['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'],tileSize:256,maxzoom:13,attribution:'© <a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> (modified Copernicus Sentinel data 2016) · CC BY 4.0'},osm:{type:'vector',url:FREE+'planet'}},
  layers:[{id:'bg',type:'background',paint:{'background-color':'#06101c'}},{id:'sat',type:'raster',source:'sat',paint:{'raster-brightness-max':['interpolate',['linear'],['zoom'],2,.6,7,.85],'raster-saturation':-.35,'raster-contrast':.12,'raster-fade-duration':0}},
   {id:'border',type:'line',source:'osm','source-layer':'boundary',filter:['all',['==',['get','admin_level'],2],['!=',['get','maritime'],1]],paint:{'line-color':'#cfe3ff','line-opacity':.28,'line-width':['interpolate',['linear'],['zoom'],1,.5,8,1.3]}},
   ...[['country',1.6,6,['==',['get','class'],'country'],13,.62],['city',4,24,['all',['==',['get','class'],'city'],['<=',['coalesce',['get','rank'],9],['interpolate',['linear'],['zoom'],4,3,8,9]]],12,.8],['town',8.5,24,['==',['get','class'],'town'],11,.6]].map(([id,min,max,filter,size,op])=>({id,type:'symbol',source:'osm','source-layer':'place',minzoom:min,maxzoom:max,filter,layout:{'text-field':NAME,'text-font':['Noto Sans Regular'],'text-size':size},paint:{'text-color':'#eaf3ff','text-opacity':op,'text-halo-color':'rgba(2,8,16,.8)','text-halo-width':1.2}}))]}
  :{version:8,projection:{type:'globe'},sources:{},layers:[{id:'bg',type:'background',paint:{'background-color':'#0d2438'}}]}

 // Reisen ohne eigenen Ortsnamen: der größte Ort in der Nähe aus dem mitgelieferten Verzeichnis, sonst der Monat.
 async function names(p){
  const open=[],ds=days.filter(d=>/^\d{4}-/.test(d.day))
  for(const s of p.shots)if(s.trip){s.name=Trips.place(Journey.trip(ds,s.trip.from,s.trip.to));if(!s.name){const [y,m]=s.trip.from.split('-');s.name='Reise im '+MONTH[m-1]+' '+y;open.push(s)}}
  if(!open.length)return
  try{
   const r=await fetch('places.json');if(!r.ok)throw Error(r.status);const land=new Intl.DisplayNames('de',{type:'region'}),rows=(await r.json()).places.split('\n')
   for(const row of rows){if(!open.length)break;const c=row.split('|');if(c[5]!=='s')continue
    for(let i=open.length;i--;){const [la,lo]=mid(open[i].box);if(Math.abs(c[3]-la)<.4&&K.meters([+c[3],+c[4]],[la,E.wrap(lo)])<35e3){open[i].name=c[0]+(c[1]?', '+land.of(c[1]):'');open.splice(i,1)}}}
  }catch(e){console.warn('Ortsnamen für den Film fehlen',e)}
 }

 /* ---------- Vollbild ---------- */
 let ui=null
 const hidden=p=>(cfg.zones||[]).some(z=>K.meters(p,[z.lat,z.lon])<=(+z.radius||200)),secsOf=()=>LENGTHS[cfg.lifeLen]||LENGTHS.mid
 const ready=()=>!records.length||Cloud.complete()
 // Ältere Jahre laden nach: warten, sonst fehlt der Anfang des Films.
 async function whole(my){for(let i=0;i<150&&!ready();i++){my.note('Ältere Jahre werden geladen …');await new Promise(ok=>setTimeout(ok,200));if(ui!==my)return false}return true}
 function script(){
  const ds=days.filter(d=>/^\d{4}-/.test(d.day)),tier=typeof Tier==='object'?Tier.level():2,list=ways(ds,{hidden,budget:tier>1?150000:60000})
  return plan({ways:list,trips:Journey.find(ds),home:Journey.homes(ds),secs:secsOf()})
 }
 async function open(){
  if(ui)return
  if(typeof maplibregl!=='object'||mapOff)return say('Der Lebensfilm braucht 3D-Grafik (WebGL 2). Die ist auf diesem Gerät nicht verfügbar.')
  const el=document.createElement('dialog');el.className='lf';el.setAttribute('aria-label','Lebensfilm')
  el.innerHTML='<div class="lf-stage"><canvas class="lf-sky" aria-hidden="true"></canvas><div class="lf-map"></div><canvas class="lf-hud" aria-hidden="true"></canvas></div><p class="lf-note" role="status"></p>'+
   '<div class="lf-bar"><button type="button" class="ui-btn ui-btn--primary ui-btn--icon" data-l="play" aria-label="Abspielen" disabled>'+icon('play')+'</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon" data-l="prev" aria-label="Voriges Kapitel" disabled>‹</button><input type="range" min="0" max="1000" value="0" aria-label="Position im Film" disabled><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon" data-l="next" aria-label="Nächstes Kapitel" disabled>›</button>'+
   ('VideoEncoder' in window?'<button type="button" class="ui-btn ui-btn--secondary" data-l="video" disabled>Video</button>':'')+'</div><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon lf-x" data-l="close" aria-label="Lebensfilm schließen">'+icon('close')+'</button>'
  document.body.append(el);el.showModal()
  const q=k=>el.querySelector('[data-l="'+k+'"]'),range=el.querySelector('input'),stage=el.querySelector('.lf-stage'),note=t=>{const n=el.querySelector('.lf-note');if(n.textContent!==t)n.textContent=t}
  const my=ui={el,note,t:0,playing:false,halt:null,job:0,map:null,p:null,rec:false}
  el.addEventListener('close',()=>{my.halt?.();my.job++;my.size?.disconnect();try{my.map?.remove()}catch{};el.remove();if(ui===my)ui=null})
  el.addEventListener('cancel',e=>{if(my.rec){e.preventDefault();my.job++}})
  el.onclick=e=>{const k=e.target.closest('button')?.dataset.l;if(!k)return
   if(k==='close'){if(my.rec){my.job++;return}el.close()}
   else if(k==='play')my.playing?pause():play()
   else if(k==='video')form()
   else{const marks=[0,...my.p.shots.map(s=>s.from),my.p.ride[1]],at=k==='next'?marks.find(x=>x>my.t+.05):marks.filter(x=>x<my.t-.8).at(-1);seek(k==='next'?at??my.p.secs:at??0)}}
  range.oninput=()=>seek(range.value/1000*my.p.secs)
  el.onkeydown=e=>{if(e.key===' '&&(e.target===range||e.target===el)&&my.p){e.preventDefault();q('play').click()}}
  note('Film wird vorbereitet …')
  try{
   if(!await whole(my))return
   const late=!ready(),p=my.p=script();if(ui!==my)return
   if(!p)return note('Noch keine Wege mit Datum. Importiere zuerst deine Daten.')
   if(cfg.online!==false)await names(p);else for(const s of p.shots)if(s.trip)s.name=Trips.place(Journey.trip(days.filter(d=>/^\d{4}-/.test(d.day)),s.trip.from,s.trip.to))
   await document.fonts?.load?.('700 40px "DM Sans"').catch(()=>{});if(ui!==my)return
   const m=my.map=new maplibregl.Map({container:el.querySelector('.lf-map'),style:style(cfg.online!==false),center:[0,0],zoom:1,interactive:false,attributionControl:false,fadeDuration:0,maxPitch:75,pixelRatio:typeof Tier==='object'?Tier.pixelRatio():undefined,locale:{'Map.Title':'Lebensfilm'}})
   m.addControl(new maplibregl.AttributionControl({compact:false}),'bottom-left')
   my.lights=lights(p)
   m.on('error',e=>console.warn(e.error||e))
   await new Promise((ok,no)=>{m.once('style.load',ok);setTimeout(()=>no(Error('Die Karte antwortet nicht.')),20000)});if(ui!==my)return
   try{m.setSky({'sky-color':'#050b18','horizon-color':'#2f6fb0','fog-color':'#0b1622','sky-horizon-blend':.7,'horizon-fog-blend':.6,'fog-ground-blend':.4,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,.9,5,.7,8,0]})}catch{}
   m.addLayer(my.lights,m.getLayer('country')?'country':undefined)
   my.paint=painter(p,{sample:!records.length});my.size=new ResizeObserver(()=>{if(!my.rec)layout()});layout();my.size.observe(stage)
   for(const b of el.querySelectorAll('[disabled]'))b.disabled=false
   note(late?'Ältere Jahre konnten nicht geladen werden und fehlen im Film.':'');q('play').focus();play()
  }catch(e){console.warn(e);note('Der Film kann hier nicht starten: '+(e.message||e))}
  function layout(){
   const w=stage.clientWidth,h=stage.clientHeight,k=Math.min(2,devicePixelRatio||1),hud=el.querySelector('.lf-hud'),sky=el.querySelector('.lf-sky')
   for(const c of [hud,sky]){c.width=Math.round(w*k);c.height=Math.round(h*k)}
   stars(sky.getContext('2d'),sky.width,sky.height);my.map.resize();my.cam=director(my.p,w,h);my.k=k;my.lights.scale=my.map.getPixelRatio()*clamp(Math.min(w,h)/620,.8,1.5);show()
  }
  function show(){
   const p=my.p,c=my.cam(my.t);my.map.jumpTo({center:[E.wrap(c.lng),c.lat],zoom:c.zoom,pitch:c.pitch,bearing:c.bearing});my.lights.at(my.t);my.map.triggerRepaint()
   const hud=el.querySelector('.lf-hud'),g=hud.getContext('2d'),low=el.querySelector('.lf-bar').offsetHeight*my.k+(parseFloat(getComputedStyle(el.querySelector('.lf-bar')).bottom)||0)*my.k
   g.clearRect(0,0,hud.width,hud.height);my.paint(g,hud.width,hud.height,my.t,clamp(Math.min(stage.clientWidth,stage.clientHeight)/34,11,24)*my.k,low)
   range.value=Math.round(my.t/p.secs*1000);const s=state(p,my.t),shot=p.shots[s.shot],txt=s.part==='intro'?'Vorspann':s.part==='outro'?'Abspann, '+num(p.m/(cfg.unit==='mi'?1609.344:1000),0)+' '+cfg.unit:s.day.slice(0,4)+(shot.trip?', '+shot.name:'');if(range.getAttribute('aria-valuetext')!==txt)range.setAttribute('aria-valuetext',txt)
  }
  function set(on){my.playing=on;const b=q('play');b.innerHTML=icon(on?'pause':'play');b.setAttribute('aria-label',on?'Pause':'Abspielen')}
  function pause(){my.halt?.();my.halt=null;set(false)}
  function seek(t){my.t=clamp(t,0,my.p.secs);show()}
  function play(){
   my.halt?.();if(my.t>=my.p.secs-.05)my.t=0;set(true);const stops=[INTRO*.6,...my.p.shots.map(s=>s.to-.02),my.p.secs];let hold=9e9
   my.halt=Motion.loop(dt=>{
    // Reduzierte Bewegung: ein Standbild je Kapitel statt Flug.
    if(Motion.still()){hold+=dt;if(hold<2600)return;hold=0;my.t=stops.find(x=>x>my.t+.01)??my.p.secs}else my.t=Math.min(my.p.secs,my.t+dt/1000)
    show();if(my.t>=my.p.secs){my.halt=null;set(false);return false}
   })
  }
  /* ---------- Film ---------- */
  function form(){
   pause();const v={shape:'tall',res:720,...cfg.lifeVid},body=document.createElement('div');body.className='film-form'
   const pick=(k,t,list,on)=>'<label>'+t+'<select data-v="'+k+'">'+list.map(([a,b])=>'<option value="'+a+'"'+(String(on)===String(a)?' selected':'')+'>'+b+'</option>').join('')+'</select></label>'
   body.innerHTML=pick('len','Länge',[['short','Kurz'],['mid','Mittel'],['long','Lang']],LENGTHS[cfg.lifeLen]?cfg.lifeLen:'mid')+pick('shape','Format',[['tall','Hochkant 9:16'],['wide','Quer 16:9'],['square','Quadrat 1:1']],v.shape)+pick('res','Auflösung',[[720,'720p'],[1080,'1080p']],v.res)+
    '<p data-v="sum" role="status"></p><p>Der Film entsteht auf deinem Gerät und wird nicht hochgeladen. Er zeigt, wo du gewohnt hast und gereist bist. Prüfe das, bevor du ihn teilst.</p>'
   const get=k=>body.querySelector('[data-v='+k+']'),read=()=>{cfg.lifeLen=get('len').value;v.shape=get('shape').value;v.res=+get('res').value;const z=Playback.size(v.shape,v.res),p=script();get('sum').textContent=Math.round(p.secs)+' Sekunden, '+z.w+' × '+z.h+', '+num(Math.round(p.secs*30),0)+' Bilder. Je mehr Bilder, desto länger dauert es.';return p}
   body.onchange=read;read()
   LH2GPXKit.sheet({title:'Lebensfilm speichern',body,actions:[{label:'Abbrechen'},{label:'Video erstellen',kind:'primary',onClick:()=>{const p=read(),old=my.p.shots;cfg.lifeVid=v;Promise.resolve(save()).catch(()=>{});record(p,old,v)}}]})
  }
  async function record(p,old,v){
   if(my.rec||ui!==my)return
   my.rec=true;const id=++my.job,m=my.map,ratio=m.getPixelRatio(),bar=el.querySelector('.lf-bar');bar.inert=true;el.classList.add('rec')
   let out=null,lock=null,late=0
   const idle=()=>new Promise(ok=>{if(m.loaded()&&m.areTilesLoaded()){late=0;return ok()}const done=()=>{clearTimeout(x);late=0;ok()},x=setTimeout(()=>{m.off('idle',done);late++;ok()},late<3?4000:400);m.once('idle',done)})
   const grab=draw=>new Promise(ok=>{m.once('render',()=>{draw();ok()});m.triggerRepaint()})
   try{
    note('Film wird vorbereitet …')
    const M=await import('./mediabunny.js'),{w:W,h:H}=Playback.size(v.shape,v.res);if(!await M.canEncodeVideo('avc',{width:W,height:H}))throw Error(v.res>720?'Dieses Gerät schafft 1080p nicht. Wähle 720p.':'Dieses Gerät kann keine H.264-Videos erzeugen.')
    try{lock=await navigator.wakeLock?.request('screen')}catch{}
    for(const s of p.shots)s.name=s.trip&&old.find(o=>o.trip?.from===s.trip.from)?.name
    const same=p.shots.length===my.p.shots.length&&p.secs===my.p.secs;if(p.shots.some(s=>s.trip&&!s.name))await names(p)
    my.p=p;if(!same){m.removeLayer('life-lights');my.lights=lights(p);m.addLayer(my.lights,m.getLayer('country')?'country':undefined)}
    // Die Bühne bekommt das Seitenverhältnis des Films, so passt der Ausschnitt genau.
    const k=Math.min(el.clientWidth/W,el.clientHeight/H);Object.assign(stage.style,{width:Math.round(W*k)+'px',height:Math.round(H*k)+'px'});m.resize()
    const w=stage.clientWidth,h=stage.clientHeight,cam=director(p,w,h);m.setPixelRatio(Math.min(4,W/w));my.lights.scale=W/w*clamp(Math.min(w,h)/620,.8,1.5)
    const cv=document.createElement('canvas'),sky=document.createElement('canvas');cv.width=sky.width=W;cv.height=sky.height=H;const g=cv.getContext('2d'),src=m.getCanvas(),fs=Math.min(W,H)/30;stars(sky.getContext('2d'),W,H)
    const credit=cfg.online===false?' ':(el.querySelector('.maplibregl-ctrl-attrib-inner')?.textContent||'').replace(/\s+/g,' ').trim(),paint=painter(p,{sample:!records.length,credit,foot:fs*1.9})
    out=new M.Output({format:new M.Mp4OutputFormat({fastStart:'in-memory'}),target:new M.BufferTarget()});const vs=new M.CanvasSource(cv,{codec:'avc',bitrate:M.QUALITY_HIGH,keyFrameInterval:2});out.addVideoTrack(vs,{frameRate:30});await out.start()
    const n=Math.round(p.secs*30),t0=performance.now(),hud=el.querySelector('.lf-hud'),hg=hud.getContext('2d')
    for(let i=0;i<n;i++){
     if(id!==my.job||ui!==my){await out.cancel?.();out=null;note('Video abgebrochen.');return}
     const t=i/30,c=cam(t);m.jumpTo({center:[E.wrap(c.lng),c.lat],zoom:c.zoom,pitch:c.pitch,bearing:c.bearing});my.lights.at(t);await idle()
     await grab(()=>{g.drawImage(sky,0,0);g.drawImage(src,0,0,W,H);paint(g,W,H,t,fs)});await vs.add(t,1/30)
     if(i%6===0){hg.clearRect(0,0,hud.width,hud.height);hg.drawImage(cv,0,0,hud.width,hud.height);const left=(performance.now()-t0)/(i+1)*(n-i-1)/1000;note(Math.round(i/n*100)+' %'+(i>30?' · noch etwa '+(left<90?Math.max(5,Math.round(left/5)*5)+' s':Math.round(left/60)+' min'):'')+' · Lass diesen Tab offen.')}
    }
    await out.finalize();const blob=new Blob([out.target.buffer],{type:'video/mp4'});out=null;note('');Flight.finished(blob,'lh2gpx-lebensfilm.mp4',p.secs)
   }catch(e){console.warn(e);try{await out?.cancel?.()}catch{};note('Video fehlgeschlagen: '+(e.message||e))}
   finally{lock?.release?.().catch?.(()=>{});my.rec=false;bar.inert=false;el.classList.remove('rec');stage.removeAttribute('style');if(ui===my){try{m.setPixelRatio(ratio);my.paint=painter(my.p,{sample:!records.length});my.t=0;layout()}catch(e){console.warn(e)}}}
  }
  my.play=play;my.pause=pause;my.seek=seek;my.record=(v,p=script())=>record(p,my.p.shots,v)
 }
 return {open,ways,plan,state,director,color,painter,get ui(){return ui}}
})()
if(typeof module!=='undefined')module.exports=LifeFilm
