'use strict'
/* LH2GPX · Räumliches Wetter über der geneigten 3D-Karte: Regen, Schnee und Wolken stehen an festen Orten im Raum.
   Beim Drehen, Kippen und Verschieben bewegen sie sich deshalb mit der Landschaft, nicht mit dem Bildschirm.
   Eigenes WebGL2-Bild über der Karte: Die Karte selbst muss dafür nicht ständig neu gezeichnet werden.
   Dichte, Windrichtung und Bedeckung kommen aus den Wetterwerten. Form, Höhe und Größe der Wolken sind gestaltet, nicht gemessen.
   Fehlt WebGL2 oder ist die Karte zu flach, liefert draw() false, und WxFx zeichnet wie bisher flach. */
const WxSky=(()=>{
 const rad=Math.PI/180,C=2*Math.PI*6378137,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,mod=(v,m)=>((v%m)+m)%m
 const step=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
 const hash=(n,s)=>{let h=Math.imul(n+1,374761393)^Math.imul(s+7,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296}
 /* Lage im Raum. Alle Längen in echten Metern um die Kartenmitte (x Ost, y Nord, z Höhe). */
 const wrap=(h,world,drift,S)=>mod(h+(drift-world)/S,1)*S-S/2
 let job=null
 const script=()=>job??=new Promise((ok,no)=>{const s=document.createElement('script');s.src='wxvol.js';s.onload=ok;s.onerror=()=>{job=null;s.remove();no(Error('wxvol.js'))};document.head.append(s)})
 // Zwei Größenstufen blenden beim Zoomen ineinander, damit Wolken nicht springen.
 function levels(D){const t=Math.log2(Math.max(1,D)),n=Math.floor(t),f=t-n;return [{n,S:2**n*5,w:1-f},{n:n+1,S:2**(n+1)*5,w:f}]}
 const V=`#version 300 es
 precision highp float;uniform mat4 m;uniform vec2 px,off,drift,vel;uniform float S,H,z0,fall,D,len,w0,snow,t,soft,ex;uniform vec3 eye,area;uniform highp sampler2D land;out float a;out vec2 q;
 vec4 h4(float n){vec4 p=fract(vec4(n)*vec4(.1031,.1030,.0973,.1099)+vec4(.17,.41,.73,.29));p+=dot(p,p.wzxy+33.33);return fract((p.xxyz+p.yzzw)*p.zywx);}
 // Geländehöhe (überhöht wie die Karte). Außerhalb des geladenen Ausschnitts: nichts verdecken.
 float ground(vec2 p){vec2 u=(p-area.xy)/area.z+.5;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return -1e6;return texture(land,vec2(u.x,1.-u.y)).r*ex;}
 bool hidden(vec3 p){if(area.z<=0.)return false;if(p.z<ground(p.xy))return true;for(int k=1;k<7;k++){vec3 q=mix(p,eye,float(k)/8.);if(q.z<ground(q.xy)-D*.004)return true;}return false;}
 void main(){vec4 h=h4(float(gl_InstanceID)*1.37+1.);float v=(6.+floor(h.w*6.))/8.;int i=gl_VertexID%6;vec2 c=vec2(i==0||i==2||i==3?-1.:1.,i==0||i==1||i==4?0.:1.);
  vec3 p=vec3(fract(h.xy+off+drift*v)*S-S*.5,fract(h.z-fall*v)*H);
  float edge=1.-smoothstep(.34,.5,length(p.xy)/S);a=edge*smoothstep(0.,.08,p.z/H)*(1.-smoothstep(.8,1.,p.z/H));
  if(snow>.5)p.xy+=vec2(sin(t*1.3+h.w*40.),cos(t*1.1+h.z*40.))*D*.012;
  p.z+=z0;if(hidden(p))a=0.;vec4 A=m*vec4(p,1.);a*=smoothstep(.12,.3,A.w/w0)*(.45+.55*h.w);q=vec2(c.x,c.y*2.-1.);
  if(A.w<=0.||a<.002){gl_Position=vec4(2.,2.,2.,1.);return;}
  if(snow>.5){float r=clamp(3.4*w0/A.w,1.2,9.)*(.55+.7*h.y);gl_Position=vec4(A.xy+q*r*px*A.w,0.,A.w);return;}
  vec4 B=m*vec4(p-vec3(vel,-1.)*len*(.7+.6*h.y)*D,1.);if(B.w<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec2 d=(B.xy/B.w-A.xy/A.w)/px;d=length(d)>.001?normalize(d):vec2(0.,1.);vec4 P=c.y>.5?B:A;float r=clamp(1.05*w0/A.w,.55,2.2)*soft;
  gl_Position=vec4(P.xy+vec2(-d.y,d.x)*c.x*r*px*P.w,0.,P.w);}`
 const F=`#version 300 es
 precision mediump float;in float a;in vec2 q;uniform vec4 col;uniform highp float snow;out vec4 o;
 void main(){float k=snow>.5?1.-smoothstep(.35,1.,length(q)):(1.-abs(q.x))*(.5-.5*q.y);float w=clamp(a*k*col.a,0.,1.);o=vec4(col.rgb*w,w);}`
 const CV=`#version 300 es
 precision highp float;uniform mat4 m;uniform vec2 px;uniform float w0,ppm;layout(location=0)in vec4 p;layout(location=1)in vec4 e;out vec2 q;out vec4 k;
 void main(){int i=gl_VertexID%6;q=vec2(i==0||i==2||i==3?-1.:1.,i==0||i==1||i==4?-1.:1.);vec4 A=m*vec4(p.xyz,1.);k=e;
  if(A.w<=0.||e.x<.004){gl_Position=vec4(2.,2.,2.,1.);return;}
  gl_Position=vec4(A.xy+q*vec2(1.25,.8)*p.w*ppm*w0/A.w*px*A.w,0.,A.w);}`
 const CF=`#version 300 es
 precision mediump float;in vec2 q;in vec4 k;uniform sampler2D n;uniform vec3 lit,shade;uniform vec2 sun;out vec4 o;
 void main(){float r=length(q);if(r>1.)discard;float t=texture(n,q*.17+vec2(k.y,k.y*1.7)).a*.65+texture(n,q*.41+vec2(k.y*2.3,k.y)).a*.35;
  float a=smoothstep(1.,.45,r+(.55-t)*.9)*k.x;float l=clamp(k.w*.75+dot(q,sun)*.42+(t-.4)*.55+.12-k.z*.3,0.,1.);o=vec4(mix(shade,lit,l)*a,a);}`
 function create(map,host,noise){
  const cv=document.createElement('canvas');cv.className='mx-wx3-fx mx-wxsky';cv.setAttribute('aria-hidden','true')
  const g=cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,powerPreference:'low-power'});if(!g)return null
  const prog=(v,f)=>{const p=g.createProgram();for(const [k,s] of [[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]]){const o=g.createShader(k);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(o));g.attachShader(p,o)}
   g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));const u={};for(let i=0,n=g.getProgramParameter(p,g.ACTIVE_UNIFORMS);i<n;i++){const a=g.getActiveUniform(p,i).name;u[a]=g.getUniformLocation(p,a)}return {p,u}}
  let P,Q,dead=false,M=null,blank=true
  try{P=prog(V,F);Q=prog(CV,CF)}catch(e){console.warn(e);g.getExtension('WEBGL_lose_context')?.loseContext();return null}
  const N=64,K=10,max=N*K*2,arr=new Float32Array(max*8),empty=g.createVertexArray(),vao=g.createVertexArray(),buf=g.createBuffer(),tex=g.createTexture(),land=g.createTexture()
  g.bindTexture(g.TEXTURE_2D,land);g.texImage2D(g.TEXTURE_2D,0,g.R16F,1,1,0,g.RED,g.FLOAT,new Float32Array([0]));for(const k of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,k,g.LINEAR);for(const k of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,k,g.CLAMP_TO_EDGE)
  /* Höhen rund um die Kartenmitte (dieselben Kacheln wie das Kartengelände), damit Berge Tropfen und Flocken verdecken. */
  let relief=null,want='',busy=false
  function terrain(c,cl,X,Y,size){
   if(typeof DEM!=='object'||!map.getTerrain?.())return null
   const r=relief,dx=r?(X-r.X)*C*cl:0,dy=r?-(Y-r.Y)*C*cl:0
   if(!busy&&(!r||Math.hypot(dx,dy)>r.size*.12||r.size/size>2.2||size/r.size>1.05)){const span=size*1.35,n=97,key=[c.lng.toFixed(3),c.lat.toFixed(3),Math.round(span)].join();if(key!==want){want=key;busy=true;const pts=[]
    for(let j=0;j<n;j++)for(let i=0;i<n;i++)pts.push([c.lat+(.5-j/(n-1))*span/111320,c.lng+(i/(n-1)-.5)*span/(111320*cl)])
    DEM.sample(pts,{maxTiles:9}).then(q=>{if(dead)return;for(let k=0;k<q.heights.length;k++)if(!Number.isFinite(q.heights[k]))q.heights[k]=-1e4;g.bindTexture(g.TEXTURE_2D,land);g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);g.texImage2D(g.TEXTURE_2D,0,g.R16F,n,n,0,g.RED,g.FLOAT,q.heights);relief={X,Y,size:span}}).catch(()=>{}).finally(()=>{busy=false})}}
   return r&&r.size>size*.9?[-dx,-dy,r.size]:null
  }
  g.bindVertexArray(vao);g.bindBuffer(g.ARRAY_BUFFER,buf);g.bufferData(g.ARRAY_BUFFER,arr.byteLength,g.DYNAMIC_DRAW)
  for(let i=0;i<2;i++){g.enableVertexAttribArray(i);g.vertexAttribPointer(i,4,g.FLOAT,false,32,i*16);g.vertexAttribDivisor(i,1)}
  g.bindTexture(g.TEXTURE_2D,tex);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,noise);g.generateMipmap(g.TEXTURE_2D)
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();dead=true;cv.hidden=true})
  host.append(cv)
  /* Plastische Wolken (wxvol.js): nur auf Grafikkarten, nicht in Software gerechnet; erst laden, wenn sie gebraucht werden. */
  let vol=null,volJob=null,wake=null,eyeV=null
  const soft=()=>{try{if(localStorage.getItem('lh2gpx-sky')==='force')return false;const e=g.getExtension('WEBGL_debug_renderer_info');return !!e&&/swiftshader|llvmpipe|software|basic render/i.test(String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)))}catch{return true}}
  function volume(){
   if(vol||volJob)return vol
   volJob=soft()?Promise.resolve():(typeof WxVol==='object'?Promise.resolve():script()).then(()=>{if(!dead){const small=matchMedia('(pointer:coarse)').matches||navigator.deviceMemory<=4;vol=WxVol.create(g,{prog,level:small?2:3,changed:()=>wake?.()});g.bindTexture(g.TEXTURE_2D,tex);wake?.()}}).catch(e=>console.warn(e))
   return null
  }
  // Die Karte gibt ihre Kameramatrix nur an eigene Ebenen weiter. Diese Ebene zeichnet nichts und merkt sie sich nur.
  const layer={id:'wxsky-cam',type:'custom',renderingMode:'3d',render(_,a){const d=a.defaultProjectionData;M=d&&(d.projectionTransition??0)<.001?Float64Array.from(d.mainMatrix):null}}
  const hook=()=>{if(!dead&&!map.getLayer(layer.id))try{map.addLayer(layer);map.triggerRepaint()}catch{}}
  map.on('styledata',hook);hook()
  const clusters=[0,1].flatMap(l=>Array.from({length:N},(_,i)=>({l,i,occ:1}))),drift=[0,0],flow=[0,0];let fallR=0,fallS=0,turn=0,time=0,stat=0,masked=false
  const clear=()=>{if(!blank){g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);blank=true}return false}
  function draw(cur,o){
   if(dead||!M)return clear()
   const pitch=(map.getPitch()||0)*rad,zoom=map.getZoom();if(pitch<.42||zoom<8)return clear()
   const W=cv.clientWidth,Hh=cv.clientHeight;if(!W||!Hh)return false
   const dpr=Math.min(devicePixelRatio||1,1.25),w=Math.round(W*dpr),h=Math.round(Hh*dpr);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
   const c=map.getCenter(),lat=c.lat*rad,cl=Math.cos(lat),X=(c.lng+180)/360,Y=.5-Math.log(Math.tan(Math.PI/4+lat/2))/(2*Math.PI),s=1/(C*cl),z0=map.getTerrain?.()?map.queryTerrainElevation(c)||0:0
   const R=new Float32Array(16);for(let i=0;i<4;i++){R[i]=M[i]*s;R[4+i]=-M[4+i]*s;R[8+i]=M[8+i]*s;R[12+i]=M[i]*X+M[4+i]*Y+M[12+i]}
   const w0=R[11]*z0+R[15];if(!(w0>0))return clear()
   const ppm=512*2**zoom*s,fov=map.getVerticalFieldOfView?.()||36.87,D=Hh/2/Math.tan(fov*rad/2)/ppm,wx=X*C*cl,wy=-Y*C*cl
   const to=(o.dir+180)*rad,ux=Math.sin(to),uy=Math.cos(to),dt=o.dt,wind=cur.wind*o.gust;time+=dt
   // Tempo in Kameraabständen je Sekunde: gestaltet, damit es in jeder Zoomstufe lesbar bleibt.
   const hs=clamp(wind/70,0,1.6),H=D*.95,S=2**Math.floor(Math.log2(D))*3.2
   fallR=mod(fallR+dt*(cur.drizzle>cur.rain?.55:1.05),8);fallS=mod(fallS+dt*.1*(1+hs*.4),8)
   for(const [i,u] of [[0,ux],[1,uy]]){flow[i]=mod(flow[i]+u*hs*D/S*dt*.8,8);drift[i]+=u*(.004+wind*.00035)*D*dt}
   g.viewport(0,0,w,h);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);blank=false;g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA)
   const to3=o.vol?volume():null;let full=false;eyeV=null
   if(to3?.level()>0){eyeV={R,D,z0,wx,wy,lng:c.lng,lat:c.lat,W,H:Hh,w,h,cur,wind:[ux,uy],sunAlt:o.sunAlt,sunAz:o.sunAz,moon:o.moon,time:o.time??Date.now(),dt,real:o.real,land:map.getTerrain?.()&&typeof DEM==='object'?{ex:+map.getTerrain().exaggeration||0}:null,clear:o.clear,flashes:o.flashes,slab:to3.slab()}
    full=to3.draw(eyeV);g.activeTexture(g.TEXTURE0);g.viewport(0,0,w,h);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA)}
   if(!full&&cur.deck>.03&&pitch>.75)clouds(cur,o,{R,w0,ppm,D,wx,wy,z0,pitch,W,Hh,cl,c})
   const rain=Math.max(cur.rain,cur.drizzle),snow=Math.max(cur.snow,cur.grains),fine=cur.drizzle>cur.rain
   if(rain>.02||snow>.02){g.useProgram(P.p);g.bindVertexArray(empty);const u=P.u;g.uniformMatrix4fv(u.m,false,R);g.uniform2f(u.px,2/W,2/Hh);g.uniform1f(u.w0,w0);g.uniform1f(u.S,S);g.uniform1f(u.H,H);g.uniform1f(u.D,D);g.uniform1f(u.z0,z0-D*.05);g.uniform1f(u.t,mod(time,400))
    const bear=map.getBearing()*rad,T=map.getTerrain?.(),lay=terrain(c,cl,X,Y,S)||[0,0,0];masked=lay[2]>0;g.uniform3f(u.eye,-Math.sin(bear)*Math.sin(pitch)*D,-Math.cos(bear)*Math.sin(pitch)*D,z0+Math.cos(pitch)*D);g.uniform3fv(u.area,lay);g.uniform1f(u.ex,T?+T.exaggeration||0:0);g.uniform1i(u.land,1);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,land);g.activeTexture(g.TEXTURE0)
    g.uniform2f(u.off,mod(-wx/S,1),mod(-wy/S,1));g.uniform2f(u.drift,flow[0],flow[1]);g.uniform2f(u.vel,ux*hs*.75,uy*hs*.75)
    const run=(n,sn,fa,col)=>{g.uniform1f(u.snow,sn);g.uniform1f(u.fall,fa);g.uniform1f(u.len,fine?.02:.055);g.uniform1f(u.soft,fine?.7:1);g.uniform4fv(u.col,col);g.drawArraysInstanced(g.TRIANGLES,0,6,Math.round(n*o.amount))}
    if(rain>.02)run(3400*rain,0,fallR,o.dark?[.8,.87,.95,full?.5:.62]:full?[.36,.46,.58,.5]:[.2,.31,.45,.62])
    if(snow>.02)run(2600*snow,1,fallS,[1,1,1,.95])}
   return full?2:1
  }
  function clouds(cur,o,v){
   const {D,wx,wy,z0,pitch,c}=v,bear=map.getBearing()*rad,cx=-Math.sin(bear)*Math.sin(pitch)*D,cy=-Math.cos(bear)*Math.sin(pitch)*D,cz=z0+Math.cos(pitch)*D,L=levels(D),list=[]
   const terr=!!map.getTerrain?.();turn=(turn+1)%8
   clusters.forEach((k,i)=>{const lv=L[k.l],id=mod(lv.n,64)*97+k.i,ha=hash(id,3);if(lv.w<.02||ha>cur.deck*1.08)return
    const x=wrap(hash(id,1),wx,drift[0],lv.S),y=wrap(hash(id,2),wy,drift[1],lv.S),z=z0+D*(cur.low>.5?.13:.17)+D*.1*hash(id,4),dist=Math.hypot(x-cx,y-cy,z-cz)/D
    // Nah an der Kamera und über der Bildmitte bleiben Wolken durchsichtig, damit Weg und Karte lesbar sind.
    const a=lv.w*step(.85,1.25,dist)*(1-step(.38,.5,Math.hypot(x,y)/lv.S))*step(.75,.95,pitch);if(a<.02)return
    if(terr&&i%8===turn){let hid=0;for(const f of [.45,.6,.75,.88]){const px=cx+(x-cx)*f,py=cy+(y-cy)*f,e=map.queryTerrainElevation([c.lng+px/(111320*v.cl),c.lat+py/110540]);if(e>cz+(z-cz)*f){hid=1;break}}k.hid=hid}
    k.occ+=((terr&&k.hid?0:1)-k.occ)*.12;const A=a*k.occ*(.5+.5*cur.deck);if(A>.02)list.push([dist,x,y,z,A,id])})
   stat=list.length;if(!list.length)return
   list.sort((a,b)=>b[0]-a[0]);let n=0
   for(const [,x,y,z,A,id] of list){const ya=hash(id,9)*Math.PI,cs=Math.cos(ya),sn=Math.sin(ya);for(let j=0;j<K;j++){const h1=hash(id*31+j,11),h2=hash(id*31+j,12),h3=hash(id*31+j,13),sp=1-Math.abs(h1*2-1),up=sp*h3,r=D*(.048+.044*sp+.026*h3),o2=n*8
     arr[o2]=x+(h1-.5)*D*.42*cs-(h2-.5)*D*.1*sn;arr[o2+1]=y+(h1-.5)*D*.42*sn+(h2-.5)*D*.1*cs;arr[o2+2]=z+up*D*.065;arr[o2+3]=r;arr[o2+4]=A*.92;arr[o2+5]=h1;arr[o2+6]=clamp(cur.low*.9-h3*.5);arr[o2+7]=up;n++}}
   g.useProgram(Q.p);g.bindVertexArray(vao);g.bindBuffer(g.ARRAY_BUFFER,buf);g.bufferSubData(g.ARRAY_BUFFER,0,arr,0,n*8)
   const u=Q.u,al=o.sunAlt,nt=al<-4,low=clamp((14-al)/14)*(nt?0:1),storm=clamp(cur.dark*1.3),sa=(o.sunAz-map.getBearing())*rad
   const mix=(a,b,t)=>a.map((q,i)=>q+(b[i]-q)*t),lit=nt?[.3,.35,.46]:mix(mix([1,1,1],[1,.8,.62],low),[.62,.66,.72],storm),shade=nt?[.1,.12,.18]:mix(mix(cur.deck<.7?[.68,.75,.84]:[.52,.59,.69],[.56,.47,.56],low),[.26,.3,.37],storm)
   g.uniformMatrix4fv(u.m,false,v.R);g.uniform2f(u.px,2/v.W,2/v.Hh);g.uniform1f(u.w0,v.w0);g.uniform1f(u.ppm,v.ppm);g.uniform3fv(u.lit,lit);g.uniform3fv(u.shade,shade);g.uniform2f(u.sun,Math.sin(sa)*.6,.8);g.uniform1i(u.n,0);g.bindTexture(g.TEXTURE_2D,tex)
   g.drawArraysInstanced(g.TRIANGLES,0,6,n)
  }
  // Blitz im Raum; false, wenn gerade keine räumliche Darstellung läuft.
  const strike=()=>{if(!vol||!eyeV)return false;const c=map.getCenter(),T=!!map.getTerrain?.(),cl=Math.cos(c.lat*rad);return vol.strike(eyeV,(x,y)=>T?map.queryTerrainElevation([c.lng+x/(111320*cl),c.lat+y/110540])||0:0)}
  function destroy(){vol?.end();map.off('styledata',hook);try{if(map.getLayer(layer.id))map.removeLayer(layer.id)}catch{}cv.remove();dead=true;g.getExtension('WEBGL_lose_context')?.loseContext()}
  return {draw,strike,destroy,canvas:cv,ready:f=>{wake=f},level:()=>vol?.level()??0,stat:()=>stat,masked:()=>masked}
 }
 return {create,wrap,levels,hash}
})()
if(typeof module==='object')module.exports=WxSky
