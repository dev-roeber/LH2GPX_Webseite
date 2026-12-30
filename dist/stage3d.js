'use strict'
/* LH2GPX · Kleine 3D-Bühnen für „Mehr“ und das Admin-Cockpit (ohne Bibliothek, ohne Netz).
   Alle Bühnen teilen sich EINEN unsichtbaren WebGL-Kontext und kopieren ihr Bild in ein eigenes 2D-Canvas:
   so bleibt das Kontext-Limit von Safari für Karte und Reliefs frei.
   Stage3D.mount(host,{scene,label,yaw,pitch,dist,y,onPick}) → {update(data),refresh(),destroy()} oder null ohne WebGL.
   Szenen: bars mit null = leerer Platz; pulse (60 Minuten als Ring mit Datenstrom), bars (Zeilen × Spalten), pillars (Füllstände), tower (Aufteilung), dial (Tag oder Jahr als Ring), core (Systemkern), zone (Endpunktschutz),
   ridge (Tage als Gebirge, Wochen × Wochentage),
   helix (alle Jahre als Spirale, ein Strahl je Tag), medals (Meilensteine als Münzen im Kreis),
   globe (Erde mit Zielen und Bögen; Küsten und Grenzen aus globe.json, Natural Earth, gemeinfrei).
   Beim Globus sind yaw/pitch Länge und Breite im Bogenmaß; face(länge,breite,abstand) dreht die Kamera dorthin.
   Farben kommen aus den Tokens des Hosts. Ohne Bewegung (Motion.still) oder auf schwachen Geräten nur Standbilder;
   außerhalb des Bildes und im Hintergrund-Tab wird nicht gezeichnet. Werte stehen immer auch als Text auf der Seite. */
const Stage3D=(()=>{
 const TAU=Math.PI*2,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=p=>1-Math.pow(1-clamp(p),3)
 const mix=(a,b,t)=>[0,1,2].map(i=>a[i]+(b[i]-a[i])*t)
 const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o}
 const persp=(f,asp,n,z)=>{const t=1/Math.tan(f/2);return new Float32Array([t/asp,0,0,0,0,t,0,0,0,0,(z+n)/(n-z),-1,0,0,2*z*n/(n-z),0])}
 function look(e,c){
  let z=[e[0]-c[0],e[1]-c[1],e[2]-c[2]];const zl=Math.hypot(...z);z=z.map(v=>v/zl)
  const xl=Math.hypot(z[2],z[0])||1,x=[z[2]/xl,0,-z[0]/xl],y=[z[1]*x[2],z[2]*x[0]-z[0]*x[2],-z[1]*x[0]],d=(a)=>-(a[0]*e[0]+a[1]*e[1]+a[2]*e[2])
  return {m:new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,d(x),d(y),d(z),1]),x,y}
 }

 /* ---------- Formen: [Position, Normale] ---------- */
 const shapes={
  box(){const v=[];for(const [n,u,w] of [[[1,0,0],[0,0,-1],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[1,0,0],[0,0,-1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]])
   for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){const p=[0,1,2].map(i=>(n[i]+u[i]*a+w[i]*b)/2);v.push(p[0],p[1]+.5,p[2],...n)}return v},
  hex(){const v=[];for(let i=0;i<6;i++){const a=i*TAU/6,b=(i+1)*TAU/6,m=(a+b)/2,n=[Math.cos(m),0,Math.sin(m)],A=[Math.cos(a),Math.sin(a)],B=[Math.cos(b),Math.sin(b)]
   for(const [p,y] of [[A,0],[B,1],[B,0],[A,0],[A,1],[B,1]])v.push(p[0],y,p[1],...n)
   v.push(0,1,0,0,1,0,B[0],1,B[1],0,1,0,A[0],1,A[1],0,1,0)}return v},
  ball(top=0){const v=[],R=18,S=28,P=(i,j)=>{const a=Math.PI*(top?.5:1)*i/R,b=TAU*j/S,p=[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];return [...p,...p]}
   for(let i=0;i<R;i++)for(let j=0;j<S;j++)v.push(...P(i,j),...P(i,j+1),...P(i+1,j+1),...P(i,j),...P(i+1,j+1),...P(i+1,j));return v},
  dome(){return shapes.ball(1)},
  ring(){const v=[],P=(i,j)=>{const a=TAU*i/72,b=TAU*j/8,n=[Math.cos(b)*Math.cos(a),Math.sin(b),Math.cos(b)*Math.sin(a)];return [Math.cos(a)+n[0]*.011,n[1]*.011,Math.sin(a)+n[2]*.011,...n]}
   for(let i=0;i<72;i++)for(let j=0;j<8;j++)v.push(...P(i,j),...P(i+1,j),...P(i+1,j+1),...P(i,j),...P(i+1,j+1),...P(i,j+1));return v},
  // Ring in der Ebene x/y, beginnt oben und läuft im Uhrzeigersinn
  hoop(){const v=[],P=(i,j)=>{const a=TAU*i/72,b=TAU*j/8,q=Math.cos(b),n=[q*Math.sin(a),q*Math.cos(a),Math.sin(b)];return [Math.sin(a)+n[0]*.035,Math.cos(a)+n[1]*.035,n[2]*.035,...n]}
   for(let i=0;i<72;i++)for(let j=0;j<8;j++)v.push(...P(i,j),...P(i+1,j),...P(i+1,j+1),...P(i,j),...P(i+1,j+1),...P(i,j+1));return v},
  quad(){return [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]].flatMap(([x,y])=>[x,y,0,0,0,1])},
  globe(){const v=[],R=44,S=80,P=(i,j)=>{const a=Math.PI*i/R,b=TAU*j/S,p=[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];return [...p,...p]}
   for(let i=0;i<R;i++)for(let j=0;j<S;j++)v.push(...P(i,j),...P(i,j+1),...P(i+1,j+1),...P(i,j),...P(i+1,j+1),...P(i+1,j));return v},
  // Münze in der Ebene x/y, Vorderseite zeigt nach +z
  coin(){const v=[],P=[[0,.05],[.8,.05],[.84,.09],[.96,.09],[1,.06],[1,-.06],[.96,-.09],[.84,-.09],[.8,-.05],[0,-.05]],S=48
   for(let k=1;k<P.length;k++){const [r0,z0]=P[k-1],[r1,z1]=P[k],l=Math.hypot(r1-r0,z1-z0),nr=(z0-z1)/l,nz=(r1-r0)/l
    for(let i=0;i<S;i++){const q=(a,r,z)=>[Math.cos(a)*r,Math.sin(a)*r,z,Math.cos(a)*nr,Math.sin(a)*nr,nz],a=i*TAU/S,b=(i+1)*TAU/S;v.push(...q(a,r0,z0),...q(a,r1,z1),...q(b,r1,z1),...q(a,r0,z0),...q(b,r1,z1),...q(b,r0,z0))}}
   return v},
  plate(){return [[-1,-1],[1,1],[1,-1],[-1,-1],[-1,1],[1,1]].flatMap(([x,z])=>[x,0,z,0,1,0])},
  land(){const v=[],N=34,P=(i,j)=>{const x=i/N*2-1,z=j/N*2-1;return [x,land(x,z),z]}
   for(let i=0;i<N;i++)for(let j=0;j<N;j++)for(const t of [[[i,j],[i,j+1],[i+1,j+1]],[[i,j],[i+1,j+1],[i+1,j]]]){
    const [a,b,c]=t.map(q=>P(...q)),u=b.map((k,q)=>k-a[q]),w=c.map((k,q)=>k-a[q]),n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...n)||1
    for(const p of [a,b,c])v.push(...p,...n.map(k=>k/l))}return v},
 }
 const land=(x,z)=>{const e=1-Math.pow(Math.max(Math.abs(x),Math.abs(z)),6);return (.1+.09*Math.sin(x*3.1+.6)*Math.cos(z*2.7)+.05*Math.sin(x*6+z*5)+.3*Math.exp(-((x-.1)**2+(z+.62)**2)*7)+.2*Math.exp(-((x+.66)**2+(z+.45)**2)*9))*e}

 /* ---------- Gemeinsamer WebGL-Kontext ---------- */
 const VS='attribute vec3 p,n;uniform mat4 V,M;uniform vec3 S;varying vec3 N,W,L;void main(){vec4 w=M*vec4(p,1.);W=w.xyz;L=p;N=mat3(M)*(n/(S*S));gl_Position=V*w;}'
 const FS=`precision highp float;varying vec3 N,W,L;uniform vec3 C,E,D;uniform float A,I,G;uniform int K;
 void main(){
  if(K==1){float f=pow(max(0.,1.-length(L.xy)),2.4)*A;gl_FragColor=vec4(C*f,f);return;}
  if(K==2){float r=length(L.xz),l=1.-smoothstep(0.,.035,abs(fract(r*5.)-.5)*2.);float f=(max(0.,1.-r)*.55+l*.22*max(0.,1.-r))*A;gl_FragColor=vec4(C*f,f);return;}
  if(K==5){float l=length(L.xy),f=(l<I?smoothstep(I*.8,I,l):pow(max(0.,1.-(l-I)/(1.-I)),3.2))*A;gl_FragColor=vec4(C*f,f);return;}
  vec3 n=normalize(N),v=normalize(E-W),s=normalize(vec3(.5,.9,.4));
  if(K==4){float f=max(dot(n,v),0.),r=pow(1.-f,3.),q=dot(n,D),w=smoothstep(-.14,.24,q);vec3 c=C*(.55+.6*f)*mix(.42,1.5,w)+vec3(.1,.42,.42)*r*mix(.45,1.1,w)+vec3(.42,.20,.12)*exp(-q*q*150.)*.10;gl_FragColor=vec4(c,1.);return;}
  if(K==6){float f=A*smoothstep(.02,.45,dot(n,v)),w=smoothstep(-.14,.2,dot(n,D));vec3 c=C;if(I>.5){vec3 g=floor(n*220.+.5);float h=fract(sin(dot(g,vec3(12.9,78.2,37.7)))*43758.5),l=step(.74,h)*(1.-w);f*=mix(mix(.42,1.25,w),2.2,l);c=mix(c,vec3(1.,.77,.36),l);}else f*=mix(.62,1.1,w);f=min(f,1.);gl_FragColor=vec4(c*f,f);return;}
  if(K==7){float y=clamp(L.y,0.,1.),sl=length(n.xz)/max(.12,n.y),l=1.-smoothstep(0.,.0075*(.6+sl)*I,abs(fract(y*9.+.5)-.5)/9.),u=max(dot(n,s),0.),e=pow(1.-max(dot(n,v),0.),2.5);
   vec3 c=mix(C*.16,C,smoothstep(.0,.5,y));c=mix(c,vec3(1.,.79,.36),smoothstep(.5,.92,y));c=c*(.34+.85*u)+C*e*.35+vec3(.75,1.,.94)*l*.3*smoothstep(.01,.07,y);
   float a=smoothstep(.004,.05,y)*A;gl_FragColor=vec4(min(c,1.)*a,a);return;}
  float d=max(dot(n,s),0.),h=.5+.5*n.y,r=pow(1.-abs(dot(n,v)),3.),q=pow(max(dot(n,normalize(s+v)),0.),36.);
  vec3 c=C*(.42+.26*h+.5*d)*mix(1.,.5+.5*clamp(L.y,0.,1.),G)+C*I+vec3(q*.28)+C*r*.45;
  float a=K==3?clamp(A+r*.6+q*.3,0.,1.):A;gl_FragColor=vec4(min(c,1.)*a,a);}`
 let gl=null,cv=null,U={},buf={},failed=false
 function context(){
  if(gl||failed)return gl
  cv=document.createElement('canvas');gl=cv.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true})
  if(!gl){failed=true;return null}
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();gl=null;buf={};U={}})
  const pr=gl.createProgram()
  for(const [t,s] of [[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]]){const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);gl.attachShader(pr,o)}
  gl.bindAttribLocation(pr,0,'p');gl.bindAttribLocation(pr,1,'n');gl.linkProgram(pr)
  if(!gl.getProgramParameter(pr,gl.LINK_STATUS)){console.warn('3D-Bühne:',gl.getProgramInfoLog(pr));failed=true;return gl=null}
  gl.useProgram(pr);for(const k of 'VMSCEAIGKD')U[k]=gl.getUniformLocation(pr,k)
  gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  return gl
 }
 let bound=''
 function shape(k){
  if(!buf[k]){const a=shapes[k](),d=a instanceof Float32Array?a:new Float32Array(a);buf[k]={b:gl.createBuffer(),n:d.length/6,lines:!!a.lines};gl.bindBuffer(gl.ARRAY_BUFFER,buf[k].b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);bound=''}
  if(bound!==k){gl.bindBuffer(gl.ARRAY_BUFFER,buf[k].b);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);bound=k}
  return buf[k]
 }

 /* ---------- Farben ---------- */
 const probe=document.createElement('canvas').getContext('2d')
 function rgb(css){probe.fillStyle='#888';probe.fillStyle=css.trim()||'#888';const h=probe.fillStyle;return h[0]==='#'?[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255):[.5,.5,.5]}
 function palette(host){const s=getComputedStyle(host),g=k=>rgb(s.getPropertyValue(k));return {accent:g('--accent'),accent2:g('--accent-2'),heat:g('--heat'),line:g('--line'),muted:g('--ink-2'),surface:g('--surface-2'),contour:g('--contour'),sync:g('--sync'),weather:g('--weather'),danger:g('--danger'),ink:s.getPropertyValue('--ink').trim(),label:s.getPropertyValue('--ink-2').trim(),halo:s.getPropertyValue('--halo').trim(),gold:[1,.79,.36]}}
 const level=(c,l)=>l==='bad'?c.danger:l==='warn'?c.heat:c.accent

 /* ---------- Weltkarte für den Globus: einmal laden, dann als feste Netze im gemeinsamen Kontext ---------- */
 const RAD=Math.PI/180,cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{const l=Math.hypot(...a);return l>1e-9?a.map(x=>x/l):[0,1,0]}
 let world=null,worldJob=null,globes=0
 // Linien als Zahlenkette (Zwanzigstelgrad, Schritte zum Vorgänger), „!“ trennt.
 function lines(t){return t.split('!').map(l=>{const out=[];let i=0,x=0,y=0;const num=()=>{let v=0,m=1,c;do{c=l.charCodeAt(i++)-59;if(c>32)c--;v+=(c&31)*m;m*=32}while(c&32);return v&1?-(v+1)/2:v/2};while(i<l.length){x+=num();y+=num();out.push([x/20,y/20])}return out})}
 function loadWorld(){
  return worldJob??=fetch('globe.json').then(r=>{if(!r.ok)throw Error('Weltkarte '+r.status);return r.json()}).then(j=>{
   const land=lines(j.land),border=lines(j.border),on=(lat,lon,q)=>{const a=lat*RAD,b=lon*RAD;return [Math.sin(b)*Math.cos(a)*q,Math.sin(a)*q,Math.cos(b)*Math.cos(a)*q]}
   const wire=ls=>{const v=[];for(const l of ls)for(let i=1;i<l.length;i++){const [a,b]=[l[i-1],l[i]];if(Math.abs(a[0])>179.8&&Math.abs(b[0])>179.8||a[1]<-85)continue
     const n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/4);for(let k=0;k<n;k++)for(const f of [k/n,(k+1)/n]){const p=on(a[1]+(b[1]-a[1])*f,a[0]+(b[0]-a[0])*f,1.0025);v.push(...p,...p)}}
    const f=new Float32Array(v);f.lines=true;return f}
   // Land als Punktraster: Umrisse in ein kleines Bild füllen und an gleichmäßig verteilten Stellen nachsehen.
   const c=document.createElement('canvas');c.width=1440;c.height=720;const g=c.getContext('2d',{willReadFrequently:true});g.beginPath();for(const l of land){l.forEach(([x,y],i)=>g[i?'lineTo':'moveTo']((x+180)*4,(90-y)*4));g.closePath()}g.fill('evenodd')
   const px=g.getImageData(0,0,1440,720).data,v=[],step=1.05,h=.005,hex=[[1,0],[.5,.866],[-.5,.866],[-1,0],[-.5,-.866],[.5,-.866]]
   for(let lat=-60;lat<84;lat+=step){const n=Math.round(360*Math.cos(lat*RAD)/step),odd=Math.round(lat/step)&1
    for(let i=0;i<n;i++){const lon=(i+odd/2)/n*360-180;if(!px[(Math.min(719,Math.floor((90-lat)*4))*1440+Math.min(1439,Math.max(0,Math.floor((lon+180)*4))))*4+3])continue
     const p=on(lat,lon,1.0015),e=norm(cross([0,1,0],p)),u=cross(p,e),q=(a,b)=>[0,1,2].map(k=>p[k]+e[k]*a*h+u[k]*b*h)
     const ps=hex.map(([a,b])=>q(a,b));for(let k=1;k<5;k++)for(const t of [ps[0],ps[k],ps[k+1]])v.push(...t,...p)}}
   const dots=new Float32Array(v),coast=wire(land),bord=wire(border)
   shapes.wdots=()=>dots;shapes.wcoast=()=>coast;shapes.wborder=()=>bord;world=true
   for(const v of views)if(v.o.scene==='globe')refresh(v)
  }).catch(e=>{worldJob=null;console.warn(e)})
 }

 /* ---------- Szenen: update(data) und draw(r,age) ---------- */
 const scenes={
  bars(){
   let d=null,was=[],since=0
   return {
    update(n,now){was=d&&d.v.length===n.v.length&&d.v[0].length===n.v[0].length?d.v.map((r,i)=>r.map((x,j)=>shown(i,j,now))):n.v.map(r=>r.map(()=>0));d=n;d.max=Math.max(1,...n.v.flat());since=now},
    draw(r,now){
     if(!d)return
     const R=d.v.length,C=d.v[0].length,w=2.3,cell=Math.min(w/C,(d.deep||1.5)/R),W=cell*C,D=cell*R,s=cell*.74,c=r.c
     r.floor(Math.max(W,D)*.95,c.accent,.5)
     r.mesh('box',[0,-.05,0],[W+.1,.045,D+.1],c.surface)
     for(let i=0;i<R;i++)for(let j=0;j<C;j++){
      if(d.v[i][j]==null)continue
      const v=shown(i,j,now),x=(j+.5)*cell-W/2,z=(i+.5)*cell-D/2,on=r.hover===i*C+j,t=v/d.max
      if(d.v[i][j]<=0&&v<=.001){r.mesh('box',[x,0,z],[s,.006,s],c.line);continue}
      const col=d.tone==='rows'?[c.sync,c.accent][i%2]:mix(mix(c.accent,c.accent2,Math.min(1,t*2)),c.gold,clamp(t*1.5-.55))
      const h=.02+t*(d.high||.95)
      r.mesh('box',[x,0,z],[s,h,s],on?mix(col,[1,1,1],.35):col,{g:1,i:on?.25:.04+t*.1})
      r.pick(i*C+j,x,h,z,0)
     }
     const step=d.step||1
     for(let j=0;j<C;j+=step)r.text(d.cols[j],(j+.5)*cell-W/2,0,r.front*(D/2+.13))
     const rs=Math.ceil(R/8);for(let i=R-1;i>=0;i-=rs)r.text(d.rows[i],r.side*(W/2+.1),0,(i+.5)*cell-D/2,r.side*r.front>0?'left':'right')
    },
    tip:k=>{const C=d.v[0].length,i=Math.floor(k/C),j=k%C;return d.tip(i,j,d.v[i][j])},
    key:k=>({row:Math.floor(k/d.v[0].length),col:k%d.v[0].length}),
   }
   function shown(i,j,now){const e=ease((now-since-(i*30+j*18))/900);return (was[i][j]||0)+((d.v[i][j]||0)-(was[i][j]||0))*e}
  },
  pillars(){
   let d=null,since=0
   return {
    update(n,now){if(!d)since=now;d=n},
    draw(r,now){
     if(!d)return
     const n=d.items.length,gap=Math.min(.56,2.5/n),c=r.c
     r.floor(1.5,c.accent,.5)
     const glass=[]
     d.items.forEach((it,i)=>{
      const x=(i-(n-1)/2)*gap,z=Math.abs(i-(n-1)/2)*.12,h=Math.max(.012,clamp(it.f)*ease((now-since-i*110)/1100)),on=r.hover===i,col=it.f>.9?c.danger:it.f>.75?c.heat:c.accent,s=gap*.36
      r.mesh('hex',[x,-.03,z],[s*1.16,.03,s*1.16],c.surface)
      r.mesh('hex',[x,0,z],[s*.86,h,s*.86],col,{g:1,i:on?.3:.1})
      glass.push([x,z,s]);r.pick(i,x,h,z)
      if(n<=6)r.text(Math.round(it.f*100)+' %',x,1.13,z)
     })
     for(const [x,z,s] of glass)r.mesh('hex',[x,0,z],[s,1,s],mix(c.accent,[1,1,1],.4),{k:3,a:.07})
    },
    tip:k=>d.items[k].tip,key:k=>d.items[k],
   }
  },
  tower(){
   let d=null,since=0
   return {
    update(n,now){if(!d)since=now;d=n},
    draw(r,now){
     if(!d)return
     const c=r.c,cols=[c.accent,c.accent2,c.sync,c.contour,c.weather,c.muted],sum=d.items.reduce((s,x)=>s+x.v,0)||1
     r.floor(1.25,c.accent,.6);r.mesh('hex',[0,-.06,0],[.74,.05,.74],c.surface)
     let y=0
     d.items.forEach((it,i)=>{
      const h=Math.max(.05,it.v/sum*1.25),e=ease((now-since-i*160)/900),on=r.hover===i
      r.mesh('hex',[0,y+(1-e)*1.4,0],[on?.66:.58,h*.94*Math.max(.05,e),on?.66:.58],cols[it.c??i%6],{i:on?.25:.08,a:clamp(e*2),rot:i*.12})
      r.pick(i,0,y+h/2,0);y+=h})
     r.mesh('hex',[0,0,0],[.7,Math.max(1.3,y+.03),.7],mix(c.accent,[1,1,1],.4),{k:3,a:.05})
    },
    tip:k=>d.items[k].tip,key:k=>d.items[k],
   }
  },
  dial(){
   /* Ring im Uhrzeigersinn, Beginn hinten. v: Werte (null = keine Daten), band: 0 leer, 1 unterwegs, 2 Aufenthalt,
      marks: [{i,t}], center: Text in der Mitte, cursor: hervorgehobene Stelle. */
   let d=null,since=0,was=[]
   const shown=(i,now)=>{const a=was[i]??0,b=d.v[i]??0;return a+(b-a)*ease((now-since-i/d.v.length*500)/800)}
   return {
    update(n,now){if(!d||n.v!==d.v){was=d&&d.v.length===n.v.length?d.v.map((_,i)=>shown(i,now)/(d.max||1)*(n.max||1)):[];since=now}d=n},
    draw(r,now){
     if(!d)return
     const c=r.c,n=d.v.length,mid=.98,w=TAU*mid/n*.84,max=d.max||1
     r.floor(1.7,c.accent,.5)
     for(let i=0;i<n;i++){
      const t=(i+.5)/n*TAU,sx=Math.sin(t),sz=-Math.cos(t),rot=Math.PI-t,v=d.v[i],on=r.hover===i||d.cursor===i,f=clamp(shown(i,now)/max)
      if(d.band)r.mesh('box',[sx*.7,0,sz*.7],[w*.73,.018,.07],d.band[i]===2?c.contour:d.band[i]===1?c.accent:c.line,{rot,i:d.band[i]?.12:0})
      if(v==null||v<=0&&f<.002){r.mesh('box',[sx*mid,0,sz*mid],[w,v==null?.004:.012,.3],c.line,{rot,i:on?.5:0,a:v==null?.45:1});if(v!=null||on)r.pick(i,sx*mid,.02,sz*mid);continue}
      const h=.03+f*(d.high||.62),col=mix(mix(c.accent,c.accent2,Math.min(1,f*2)),c.gold,clamp(f*1.5-.55))
      r.mesh('box',[sx*mid,0,sz*mid],[w,h,.3],on?mix(col,[1,1,1],.45):col,{rot,g:1,i:on?.35:.05+f*.1});r.pick(i,sx*mid,h,sz*mid)
     }
     if(d.cursor!=null){const t=(d.cursor+.5)/n*TAU;r.glow([Math.sin(t)*mid,.06+clamp((d.v[d.cursor]||0)/max)*(d.high||.62),-Math.cos(t)*mid],.16,c.gold,.9)}
     for(const m of d.marks||[]){const t=m.i/n*TAU;r.text(m.t,Math.sin(t)*1.33,0,-Math.cos(t)*1.33)}
     if(d.center)r.text(d.center,0,.04,0,'center',1);if(d.sub)r.text(d.sub,0,-.02,.24)
    },
    tip:k=>d.tip(k),key:k=>k,
   }
  },
  core(){
   let d=null
   return {
    update(n){d=n},
    draw(r,now){
     if(!d)return
     const c=r.c,t=now/1000,col=level(c,d.level),n=d.nodes.length,beat=1+.025*Math.sin(t*(d.level==='ok'?1.8:4))
     r.floor(2.1,c.accent,.42)
     r.mesh('ball',[0,.62,0],[.27*beat,.27*beat,.27*beat],col,{i:.32})
     const pts=d.nodes.map((q,i)=>{const a=i/n*TAU+.35;return [Math.cos(a)*1.32,.3+.05*Math.sin(t*1.1+i*1.7),Math.sin(a)*1.02]})
     pts.forEach((p,i)=>{
      const q=d.nodes[i],nc=level(c,q.level),on=r.hover===i,s=.1+.075*clamp(q.f??.4)
      r.mesh('hex',[p[0],p[1]-s*.55,p[2]],[s*(on?1.25:1),s*1.1,s*(on?1.25:1)],nc,{i:on?.35:.14,rot:t*.5+i})
      r.mesh('hex',[p[0],0,p[2]],[s*.62,.02,s*.62],c.line)
      r.pick(i,p[0],p[1],p[2])
      for(let k=0;k<(q.flow??3);k++){const f=(t*.22+k/(q.flow??3)+i*.13)%1,g=i%2?f:1-f;r.glow([p[0]*g,p[1]+(.62-p[1])*(1-g)+Math.sin(g*Math.PI)*.16,p[2]*g],.05,nc,.95*Math.sin(f*Math.PI))}
     })
     r.glow([0,.62,0],.95,col,.38)
     r.mesh('ring',[0,.62,0],[.46,.46,.46],col,{i:.5,rot:t*.4,tilt:.5,a:.95});r.mesh('ring',[0,.62,0],[.56,.56,.56],c.sync,{i:.4,rot:-t*.3,tilt:-.75,a:.8})
     r.mesh('ring',[0,.3,0],[1.32,.6,1.02],c.accent,{i:.2,a:.45})
     r.mesh('ball',[0,.62,0],[.37,.37,.37],col,{k:3,a:.05})
     pts.forEach((p,i)=>{r.text(d.nodes[i].value,p[0],p[1]+.27,p[2],'center',1);r.text(d.nodes[i].name,p[0],p[1]-.2,p[2])})
    },
    tip:k=>d.nodes[k].tip,key:k=>d.nodes[k],
   }
  },
  pulse(){
   let d=null,was=[],since=0
   const R=1.24,shown=(i,now)=>was[i]+(d.items[i].v-was[i])*ease((now-since-(59-i)*9)/800)
   return {
    update(n,now){was=d?d.items.map((x,i)=>shown(i,now)):n.items.map(()=>0);d=n;d.max=Math.max(1,...n.items.map(x=>x.v));since=now},
    draw(r,now){
     if(!d)return
     const c=r.c,t=now/1000,N=60
     r.floor(2,c.accent,.5);r.mesh('ring',[0,0,0],[R-.2,.5,R-.2],c.sync,{i:.2,a:.5})
     r.mesh('ball',[0,.5,0],[.25,.25,.25],c.accent,{i:.3+d.out*.2});r.glow([0,.5,0],.6+d.out*.5,c.accent,.3+d.out*.25)
     d.items.forEach((q,i)=>{
      const a=-(i-59)/N*TAU+Math.PI/2,x=Math.cos(a)*R,z=Math.sin(a)*R,f=Math.sqrt(Math.max(0,shown(i,now))/d.max),on=r.hover===i,h=q.off?.008:.02+f*.72
      r.mesh('box',[x,0,z],[.082,h,.082],on?mix(c.gold,[1,1,1],.4):q.off?c.line:i===59?c.gold:mix(c.accent,c.accent2,f),{g:q.off?0:1,i:on?.3:.06+f*.12,rot:-a})
      r.pick(i,x,h,z)})
     // Datenstrom: hinaus in Akzent, herein in Sync-Farbe; die Dichte folgt der Rate
     for(const [amt,col,dir,lift] of [[d.out,c.accent2,1,.34],[d.in,c.sync,-1,.16]]){const n=Math.round(amt*34);for(let k=0;k<n;k++){const a=k*2.399+dir,f0=(t*(.3+amt*.35)+k*.618)%1,f=dir>0?f0:1-f0;r.glow([Math.cos(a)*f*R,.5*(1-f)+Math.sin(f*Math.PI)*lift+.04,Math.sin(a)*f*R],.055,col,.95*Math.sin(f0*Math.PI))}}
     r.mesh('ring',[0,.5,0],[.42,.42,.42],c.accent,{i:.5,rot:t*.5,tilt:.5,a:.9});r.mesh('ring',[0,.5,0],[.5,.5,.5],c.sync,{i:.4,rot:-t*.35,tilt:-.8,a:.75})
     r.mesh('ball',[0,.5,0],[.33,.33,.33],c.accent,{k:3,a:.06})
     for(const [i,l,o,y] of [[59,'jetzt',.24,0],[44,'−15 Min.',.4,0],[29,'−30 Min.',0,.92],[14,'−45 Min.',.4,0]]){const a=-(i-59)/N*TAU+Math.PI/2;r.text(l,Math.cos(a)*(R+o),y,Math.sin(a)*(R+o))}
    },
    tip:k=>d.items[k].tip,key:k=>k,
   }
  },
  zone(){
   let d=null,rad=0
   const N=74,path=Array.from({length:N},(_,i)=>{const f=i/(N-1),x=-.74+f*1.48,z=.36*Math.sin(f*5.1+.4)+.16;return [x,land(x,z)+.035,z]})
   return {
    update(n){if(!d)rad=n.radius;d=n},
    draw(r,now,dt){
     if(!d)return
     const c=r.c;rad=r.still?d.radius:rad+(d.radius-rad)*Math.min(1,dt/160)
     const R=Math.pow(rad/1000,.6)*.5,ends=[path[0],path[N-1]],run=(now/3600)%1
     r.floor(1.5,c.accent,.4)
     r.mesh('land',[0,0,0],[1,1,1],mix(c.accent,c.surface,.45),{g:0})
     path.forEach((p,i)=>{const cut=R>.01&&ends.some(e=>Math.hypot(p[0]-e[0],p[2]-e[2])<R);r.mesh('ball',p,cut?[.011,.011,.011]:[.021,.021,.021],cut?c.muted:c.gold,{i:cut?0:.35,a:cut?.55:1})})
     const vis=path.filter(p=>!(R>.01&&ends.some(e=>Math.hypot(p[0]-e[0],p[2]-e[2])<R)));if(vis.length)r.glow(vis[Math.floor(run*vis.length)],.12,c.gold,.9)
     for(const e of ends){r.mesh('box',[e[0],e[1]-.02,e[2]],[.07,.07,.07],c.danger,{i:.15});if(R>.01)r.mesh('dome',[e[0],e[1]-.05,e[2]],[R,R,R],c.sync,{k:3,a:.2})}
     r.text('Start',ends[0][0],ends[0][1]+Math.max(.14,R+.06),ends[0][2]);r.text('Ziel',ends[1][0],ends[1][1]+Math.max(.14,R+.06),ends[1][2])
    },
   }
  },
  ridge(){
   /* v: Werte je Tag, der erste ist ein Montag (null = keine Daten), marks: [{t,i}] Monatsnamen an Tag i, today: Nummer von heute. */
   let d=null,next=null,sunk=0,since=0,name='',W=0,sx=0,sz=0
   const id=++globes,high=.72,wide=3.5,deep=1.3
   function drop(){if(name){if(gl&&buf[name])gl.deleteBuffer(buf[name].b);if(bound===name)bound='';delete buf[name];delete shapes[name];name=''}}
   const spot=k=>[(Math.floor(k/7)+.5-W/2)*sx,(k%7-3)*sz]
   function build(){
    drop();W=Math.ceil(d.v.length/7);sx=wide/W;sz=deep/8.4
    const f=d.v.map(x=>x>0?Math.sqrt(clamp(x/(d.max||1))):0),NX=W*4+8,NZ=42
    // Weiches Maximum der Nachbartage: Gipfel behalten ihre Höhe, dazwischen entstehen Grate statt Säulen.
    const H=(a,b)=>{let s=0;for(let i=Math.max(0,Math.floor(a-1.6));i<=Math.min(W-1,a+1.6);i++)for(let j=Math.max(0,Math.floor(b-1.6));j<=Math.min(6,b+1.6);j++){const q=f[i*7+j];if(q)s+=Math.pow(q*Math.exp(-((a-i)**2+(b-j)**2)*1.15),3)}
     const y=Math.cbrt(s);return y*(1+.05*Math.sin(a*5.1+b*3.3)*Math.sin(b*4.7-a*2.2)*(1-y))}
    const g=[],at=(i,j)=>g[i*(NZ+1)+j];for(let i=0;i<=NX;i++)for(let j=0;j<=NZ;j++){const a=-1.5+i/NX*(W+2),b=-1.4+j/NZ*8.8;g.push([(a+.5-W/2)*sx,H(a,b),(b-3)*sz])}
    const nor=(i,j)=>{const l=at(Math.max(0,i-1),j),r=at(Math.min(NX,i+1),j),u=at(i,Math.max(0,j-1)),o=at(i,Math.min(NZ,j+1));return norm([-(r[1]-l[1])/(r[0]-l[0]),1,-(o[1]-u[1])/(o[2]-u[2])])}
    const N=[];for(let i=0;i<=NX;i++)for(let j=0;j<=NZ;j++)N.push(nor(i,j))
    const out=new Float32Array(NX*NZ*36);let n=0
    for(let i=0;i<NX;i++)for(let j=0;j<NZ;j++)for(const [p,q] of [[i,j],[i,j+1],[i+1,j+1],[i,j],[i+1,j+1],[i+1,j]]){out.set(at(p,q),n);out.set(N[p*(NZ+1)+q],n+3);n+=6}
    d.f=f;d.trail=[];for(let i=0;i<W;i++){let k=i*7;for(let j=1;j<7;j++)if(f[i*7+j]>f[k])k=i*7+j;if(k<=(d.today??1e9))d.trail.push([...spot(k),f[k]])}
    name='ridge'+id;shapes[name]=()=>out
   }
   return {
    update(n,now){if(d&&name&&!still()&&d.v.some((x,i)=>x!==n.v[i])&&now-since>2100){next=n;sunk=now;return}
     if(!d)since=now;next=null;sunk=0;d=n;drop()},
    done:drop,
    draw(r,now){
     if(!d)return
     if(next&&now-sunk>=380){d=next;next=null;sunk=0;since=now-150;drop()}
     if(!name)build()
     const c=r.c,g=next?1-ease((now-sunk)/380)*.97:ease((now-since-150)/1900),h=high*Math.max(.02,g)
     r.floor(2.5,c.accent,.42)
     r.mesh(name,[0,0,0],[1,h,1],c.accent,{k:7,i:clamp(r.far/4.6,.6,1.6),a:clamp(g*3)})
     d.f.forEach((f,k)=>{if(f>0)r.pick(k,spot(k)[0],f*h,spot(k)[1])})
     // Ein Licht wandert Woche für Woche über die Gipfel bis heute.
     if(!r.still&&g>=1&&d.trail.length>3)for(let q=0;q<9;q++){const u=((now/16000)%1)*(d.trail.length+6)-q*.16;if(u<0||u>=d.trail.length-1)continue
      const i=Math.floor(u),t=u-i,a=d.trail[i],b=d.trail[i+1],m=[0,1,2].map(x=>a[x]+(b[x]-a[x])*t);r.glow([m[0],m[2]*h+.05,m[1]],.1-q*.008,q?c.accent2:[1,1,1],.95-q*.1)}
     if(d.today!=null&&g>.8){const [x,z]=spot(d.today),y=(d.f[d.today]||0)*h;r.mesh('box',[x,0,z],[.012,y+.26,.012],c.gold,{i:.5});r.glow([x,y+.27,z],.12*(1+.18*Math.sin(now/520)),c.gold,.95);r.text(d.now||'Heute',x,y+.37,z,'center',1)}
     if(r.hover>=0){const [x,z]=spot(r.hover),y=d.f[r.hover]*h;r.mesh('box',[x,y,z],[.01,.16,.01],[1,1,1],{i:.4});r.glow([x,y+.03,z],.17,[1,1,1],.85)}
     for(const m of d.marks||[])r.text(m.t,(Math.floor(m.i/7)+.5-W/2)*sx,0,r.front*(deep/2+.16))
    },
    tip:k=>d.tip(k),key:k=>k,
   }
  },
  helix(){
   /* years: [{y,v:[Strecke je Tag]}] älteste zuerst, on: Nummer des gewählten Jahres, max, marks: [{t,i}] Monate, tip(jahr,tag). Ein Umlauf ist ein Jahr.
      Alle Strahlen eines Jahres liegen in einem Netz, nach Stärke in drei Stufen sortiert: drei Zeichenaufrufe je Jahr. */
   let d=null,since=0,name='',gap=0,parts=[],spots=[]
   const id=++globes,R0=.5,D=366,ang=i=>i/D*TAU
   function drop(){if(name){if(gl&&buf[name])gl.deleteBuffer(buf[name].b);if(bound===name)bound='';delete buf[name];delete shapes[name];name=''}}
   function build(){
    drop();const n=d.years.length,v=[];gap=Math.min(.42,1.75/n);parts=[];spots=[]
    const quad=(a,b,c,e,m)=>v.push(...a,...m,...b,...m,...c,...m,...a,...m,...c,...m,...e,...m)
    const ray=(k,i,len,t)=>{const y=(k+i/D)*gap,a=ang(i-.42),b=ang(i+.42),r=R0+len,p=(q,r,y)=>[Math.sin(q)*r,y,Math.cos(q)*r],h=t/2,m=ang(i),o=[Math.sin(m),0,Math.cos(m)]
     quad(p(a,R0,y+h),p(a,r,y+h),p(b,r,y+h),p(b,R0,y+h),[0,1,0]);quad(p(a,r,y-h),p(b,r,y-h),p(b,r,y+h),p(a,r,y+h),o);quad(p(a,R0,y-h),p(a,r,y-h),p(a,r,y+h),p(a,R0,y+h),[-o[2],0,o[0]]);quad(p(b,r,y-h),p(b,R0,y-h),p(b,R0,y+h),p(b,r,y+h),[o[2],0,-o[0]]);return [o[0]*r,y,o[2]*r,o[0]*R0,o[2]*R0]}
    d.years.forEach((q,k)=>{const t=q.v.map(x=>x>0?Math.sqrt(clamp(x/(d.max||1))):0)
     for(let g=0;g<4;g++){const from=v.length/6
      t.forEach((x,i)=>{if(g===0){if(q.v[i]!==undefined)ray(k,i,.012,.012);return}if(!x||(x<.5?1:x<.85?2:3)!==g)return;spots.push([k*D+i,...ray(k,i,.03+x*.6,gap*.34)])})
      parts.push([k,g,from,v.length/6-from])}})
    name='helix'+id;const f=new Float32Array(v);shapes[name]=()=>f
   }
   return {
    update(n,now){if(!d)since=now;d=n;drop()},done:drop,
    draw(r,now){
     if(!d)return;if(!name)build()
     // Beginnt als flache Scheibe und schraubt sich hoch.
     const c=r.c,g=ease((now-since-250)/1900),n=d.years.length,H=n*gap,w=.35+.65*ease((now-since)/1100),up=y=>y*g
     r.floor(1.9,c.accent,.4);r.glow([0,H*g/2,0],.75,c.accent,.16)
     for(const [k,q,from,count] of parts){if(!count)continue;const on=k===d.on,base=[c.line,c.accent,c.accent2,c.gold][q]
      r.mesh(name,[0,0,0],[w,Math.max(.02,g),w],on||!q?base:mix(base,c.surface,.45),{from,n:count,i:on?.32:q?.05:.1})}
     // Ein Licht läuft von unten nach oben durch die Zeit.
     if(!r.still&&g>=1)for(let q=0;q<10;q++){const t=((now/15000)%1)*(n+.4)-q*.02;if(t<0||t>n)continue;const a=t*TAU;r.glow([Math.sin(a)*R0,t*gap,Math.cos(a)*R0],.1-q*.008,q?c.accent2:[1,1,1],.95-q*.09)}
     for(const [k,x,y,z,bx,bz] of spots)r.pick(k,x*w,up(y),z*w,[bx*w,up(y),bz*w])
     if(r.hover>=0){const s=spots.find(s=>s[0]===r.hover);if(s)r.glow([s[1],s[2],s[3]],.16,[1,1,1],.95)}
     // Jahreszahlen dort, wo das Jahr beginnt, auf der zugewandten Seite am Rand
     if(g>.6)d.years.forEach((q,k)=>r.text(q.y,r.eye[2]/r.far*1.24,up((k+.5)*gap),-r.eye[0]/r.far*1.24,'left',k===d.on?1:0))
     for(const m of d.marks||[]){const a=ang(m.i);r.text(m.t,Math.sin(a)*1.3,-.04,Math.cos(a)*1.3)}
    },
    tip:k=>d.tip(Math.floor(k/D),k%D),key:k=>({row:Math.floor(k/D),col:k%D}),
   }
  },
  medals(){
   /* items: [{big,name,part 0…1,done,cold}] stehen im Kreis und schauen nach außen. part < 1 zeigt den Fortschritt als Ring. */
   let d=null,since=0
   return {
    update(n,now){if(!d)since=now;d=n},
    draw(r,now){
     if(!d)return
     const n=d.items.length,c=r.c,R=Math.max(.75,n*.092),s=.25,silver=[.72,.82,.88]
     r.floor(R*1.7,c.gold,.32);r.mesh('hex',[0,-.06,0],[R*.5,.04,R*.5],c.surface)
     d.items.forEach((it,i)=>{
      const a=i/n*TAU,g=ease((now-since-i*70)/800);if(g<=0)return;const x=Math.sin(a)*R,z=Math.cos(a)*R,on=r.hover===i,y=.42+(r.still?0:Math.sin(now/1300+i)*.014)+(on?.05:0),q=s*(.3+.7*g),turn=a+(1-g)*3+(r.still?0:Math.sin(now/1900+i*1.7)*.12)
      const face=(x*r.eye[0]+z*r.eye[2])/(R*Math.hypot(r.eye[0],r.eye[2])),col=it.done?it.cold?silver:c.gold:mix(c.surface,c.line,.8)
      r.mesh('coin',[x,y,z],[q,q,q],on?mix(col,[1,1,1],.25):col,{rot:turn,i:it.done?.1:0})
      r.mesh('box',[x,-.04,z],[.2,.1,.2],mix(c.surface,c.line,.3),{rot:a})
      if(it.done)r.glow([x*.94,y,z*.94],q*2.1,it.cold?silver:c.gold,.3*g)
      else if(it.part>0)r.mesh('hoop',[x,y,z],[q*1.12,q*1.12,q*1.12],it.cold?silver:c.gold,{rot:turn,n:Math.max(1,Math.round(72*it.part*g))*48,i:.4})
      if(face>.35)r.pick(i,x,y+q,z,[x,y-q,z])
      if(face>.72&&g>.9){r.text(it.big,x*1.05,y,z*1.05,'center',1,it.done?'#2c1f04':'');r.text(it.name,x*1.05,-.2,z*1.05)}})
    },
    tip:k=>d.items[k].tip,key:k=>k,
   }
  },
  globe(){
   /* items: [{lat,lon,name,gold}], home: [lat,lon] oder null. pick/key liefern die Nummer. Bögen wachsen beim ersten Zeigen. */
   let d=null,since=0,arc='',thick=0,fly=null,lit=0,sunD=[0,0,1]
   const id=++globes,at=(lat,lon,q=1)=>{const a=lat*RAD,b=lon*RAD;return [Math.sin(b)*Math.cos(a)*q,Math.sin(a)*q,Math.cos(b)*Math.cos(a)*q]},N=36
   function drop(){if(arc){if(gl&&buf[arc])gl.deleteBuffer(buf[arc].b);if(bound===arc)bound='';delete buf[arc];delete shapes[arc];arc=''}}
   // Alle Bögen als ein Netz aus dreikantigen Röhren, je Reise N Abschnitte: ein Aufruf zeichnet sie zusammen, ein Ausschnitt eine einzelne.
   function build(w){
    drop();thick=w;if(!d.home||!d.items.length)return;const v=[],a=at(...d.home)
    for(const it of d.items){const b=it.p,dot=clamp(a[0]*b[0]+a[1]*b[1]+a[2]*b[2],-1,1),t=Math.max(1e-4,Math.acos(dot)),up=Math.min(.42,.05*t+.16*t*t+.012)
     const pt=f=>{const s=Math.sin(t),k=Math.sin((1-f)*t)/s,q=Math.sin(f*t)/s,h=1.004+up*4*f*(1-f);return [0,1,2].map(i=>(a[i]*k+b[i]*q)*h)}
     const pts=Array.from({length:N+1},(_,i)=>pt(i/N)),side=norm(cross(a,b))
     const rim=pts.map((p,i)=>{const u=norm(p),r=w*(.35+.65*Math.sin(Math.PI*(i+1)/(N+2)));return [0,1,2].map(k=>{const g=k*TAU/3,n=[0,1,2].map(j=>side[j]*Math.cos(g)+u[j]*Math.sin(g));return [...p.map((x,j)=>x+n[j]*r),...n]})})
     for(let i=0;i<N;i++)for(let k=0;k<3;k++){const l=(k+1)%3,[A,B,C,D]=[rim[i][k],rim[i][l],rim[i+1][l],rim[i+1][k]];v.push(...A,...B,...C,...A,...C,...D)}
     it.pt=pt}
    arc='arc'+id;const f=new Float32Array(v);shapes[arc]=()=>f
   }
   return {
    update(n,now){if(!d)since=now;d=n;d.items.forEach(it=>it.p=at(it.lat,it.lon));thick=0;loadWorld()},
    done:drop,
    // Rundflug: Bogen k wächst jetzt, done sind die schon gezeigten. null beendet ihn.
    fly(k,done,now){fly=k==null?null:{k,done:new Set(done),since:now};if(!fly)since=now-2500},
    draw(r,now){
     if(!d)return
     if(!lit||now-lit>3e4){lit=now;if(typeof Core==='object'&&Core.overhead)sunD=at(...Core.overhead(Date.now()))} // Tag und Nacht wie gerade jetzt
     r.sun(sunD)
     const c=r.c,z=Math.max(.12,(r.far-1)/2.9),rim=1/Math.sqrt(Math.max(.05,1-1/(r.far*r.far)))
     r.disc([0,0,0],rim*1.3,c.accent2,.5,1/1.3)
     r.mesh('globe',[0,0,0],[1,1,1],c.sea||[.04,.13,.19],{k:4})
     if(world){r.mesh('wdots',[0,0,0],[1,1,1],mix(c.accent,c.accent2,.35),{k:6,i:1,a:.5*clamp((r.far-1)/.75,.3,1)});r.mesh('wborder',[0,0,0],[1,1,1],c.accent2,{k:6,a:.28});r.mesh('wcoast',[0,0,0],[1,1,1],c.accent2,{k:6,a:.75})}
     const w=.0062*Math.pow(z,.9);if(!thick||w/thick>1.35||thick/w>1.35)build(w)
     const on=fly?fly.k:r.hover>=0?r.hover:d.on??-1,out=fly?r.still?1:clamp((now-fly.since-250)/1500):1,gone=i=>fly&&i!==fly.k&&!fly.done.has(i),grow=ease((now-since-250)/1700),seg=Math.max(1,Math.round(N*grow))
     if(arc&&fly)d.items.forEach((it,i)=>{if(!gone(i))r.mesh(arc,[0,0,0],[1,1,1],i===fly.k?mix(c.gold,[1,1,1],.35):c.gold,{from:i*N*18,n:Math.max(1,Math.round(N*(i===fly.k?out:1)))*18,i:i===fly.k?.7:.3,a:i===fly.k?.95:.34})})
     else if(arc)d.items.forEach((it,i)=>{if(grow<1||i===on)r.mesh(arc,[0,0,0],[1,1,1],i===on?mix(c.gold,[1,1,1],.35):c.gold,{from:i*N*18,n:seg*18,i:i===on?.7:.35,a:on>=0&&i!==on?.3:.9})})
     if(arc&&!fly&&grow>=1){if(on>0)r.mesh(arc,[0,0,0],[1,1,1],c.gold,{n:on*N*18,i:.3,a:.3});if(on>=0&&on<d.items.length-1)r.mesh(arc,[0,0,0],[1,1,1],c.gold,{from:(on+1)*N*18,n:(d.items.length-1-on)*N*18,i:.3,a:.3});if(on<0)r.mesh(arc,[0,0,0],[1,1,1],c.gold,{i:.35,a:.85})}
     const seen=p=>p[0]*r.eye[0]+p[1]*r.eye[1]+p[2]*r.eye[2]>1.02,s=.0145*Math.pow(z,.85)
     if(d.home){const h=at(...d.home,1.004);r.mesh('ball',h,[s*1.15,s*1.15,s*1.15],[1,1,1],{i:.4});if(seen(h))r.glow(h,s*7*(1+.12*Math.sin(now/600)),c.accent2,.7)}
     d.items.forEach((it,i)=>{
      const p=it.p.map(x=>x*1.004),hot=i===on,q=s*(hot?1.5:1),vis=seen(it.p);if(grow<.55||gone(i))return
      if(fly&&hot&&out<1){if(it.pt)r.glow(it.pt(out),s*9,[1,1,1],1);return}
      r.mesh('ball',p,[q,q,q],hot?[1,1,1]:c.gold,{i:.45});if(!vis)return
      if(hot||d.items.length<40)r.glow(p,q*(hot?8:4.5),c.gold,hot?.95:.5)
      r.pick(i,...p)
      if(!r.still&&it.pt&&(hot||i%3===Math.floor(now/2600)%3)){const f=(now/2600+i*.37)%1;r.glow(it.pt(f),s*3.4,[1,1,1],.8*Math.sin(f*Math.PI))}})
     const list=d.items.map((it,i)=>[it,i]).filter(([it,i])=>seen(it.p)&&!gone(i)&&!(fly&&i===fly.k&&out<1));if(on>=0)list.sort((a,b)=>(b[1]===on)-(a[1]===on))
     const names=new Set();for(const [it,i] of list){if(names.has(it.short||it.name)||names.size>=(d.labels??7))continue;names.add(it.short||it.name);const u=it.p.map(x=>x*(1+.052*z+s));r.text(it.short||it.name,...u,'center',i===on?1:0)}
    },
    tip:k=>d.items[k].name,key:k=>k,
   }
  },
 }

 /* ---------- Bühnen ---------- */
 const views=new Set();let stop=null,frame=0
 const weak=()=>typeof Tier==='object'&&Tier.level()===0
 const still=()=>Motion.still()||weak()
 function paint(v,now,dt){
  if(!context())return
  const w=v.w,h=v.h;if(!w||!h)return
  if(cv.width<w||cv.height<h){cv.width=Math.max(cv.width,w);cv.height=Math.max(cv.height,h)}
  gl.viewport(0,0,w,h);gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,w,h);gl.clearColor(0,0,0,0);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  const o=v.o,asp=w/h,yaw=o.yaw+v.turn+(still()||o.sway===0?0:Math.sin(now/5200)*(o.sway??.16)),pit=clamp(o.pitch+v.tip,o.low??.12,1.35),far=v.far*Math.max(1,(o.fit||1.45)/asp),cen=[0,o.y,0]
  const eye=[Math.sin(yaw)*Math.cos(pit)*far,o.y+Math.sin(pit)*far,Math.cos(yaw)*Math.cos(pit)*far],cam=look(eye,cen),VP=mul(persp(.62,asp,.1,40),cam.m),dpr=v.dpr
  gl.uniformMatrix4fv(U.V,false,VP);gl.uniform3fv(U.E,eye)
  const proj=(x,y,z)=>{const q=VP[3]*x+VP[7]*y+VP[11]*z+VP[15];return [((VP[0]*x+VP[4]*y+VP[8]*z+VP[12])/q*.5+.5)*w/dpr,(.5-(VP[1]*x+VP[5]*y+VP[9]*z+VP[13])/q*.5)*h/dpr,q]}
  const texts=[];v.picks=[]
  const put=(k,M,S,c,{k:kind=0,a=1,i=0,g=0,from=0,n=0}={})=>{const q=shape(k);gl.uniformMatrix4fv(U.M,false,M);gl.uniform3fv(U.S,S);gl.uniform3fv(U.C,c);gl.uniform1f(U.A,a);gl.uniform1f(U.I,i);gl.uniform1f(U.G,g);gl.uniform1i(U.K,kind);gl.depthMask(!kind||kind===4);gl.drawArrays(q.lines?gl.LINES:gl.TRIANGLES,from,n||q.n)}
  const r={c:v.c,hover:v.hover,still:still(),side:Math.sin(yaw)<0?-1:1,front:Math.cos(yaw)<0?-1:1, // zugewandte Kanten für Beschriftungen
   mesh(k,p,s,c,op={}){const a=op.rot||0,t=op.tilt||0,ca=Math.cos(a),sa=Math.sin(a),ct=Math.cos(t),st=Math.sin(t)
    put(k,new Float32Array([ca*s[0],st*sa*s[0],-ct*sa*s[0],0,0,ct*s[1],st*s[1],0,sa*s[2],-st*ca*s[2],ct*ca*s[2],0,p[0],p[1],p[2],1]),s,c,op)},
   glow(p,s,c,a){put('quad',new Float32Array([cam.x[0]*s,cam.x[1]*s,cam.x[2]*s,0,cam.y[0]*s,cam.y[1]*s,cam.y[2]*s,0,0,0,1,0,p[0],p[1],p[2],1]),[1,1,1],c,{k:1,a})},
   disc(p,s,c,a,i){put('quad',new Float32Array([cam.x[0]*s,cam.x[1]*s,cam.x[2]*s,0,cam.y[0]*s,cam.y[1]*s,cam.y[2]*s,0,0,0,1,0,p[0],p[1],p[2],1]),[1,1,1],c,{k:5,a,i})},
   sun(d){gl.uniform3fv(U.D,d)},eye,far,floor(s,c,a){put('plate',new Float32Array([s,0,0,0,0,1,0,0,0,0,s,0,0,-.07,0,1]),[1,1,1],c,{k:2,a})},
   pick(k,x,y,z,b){v.picks.push([k,...proj(x,y,z),...proj(...(b||[x,0,z]))])},
   text(s,x,y,z,al='center',big=0,ink=''){texts.push([s,...proj(x,y,z),al,big,ink])}}
  v.scene.draw(r,now,dt)
  const g=v.g;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,w,h);g.drawImage(cv,0,cv.height-h,w,h,0,0,w,h)
  g.setTransform(dpr,0,0,dpr,0,0);g.textBaseline='middle';
  const used=[]
  for(let [s,x,y,,al,big,ink] of texts){g.font=(big?'700 15px ':'600 11.5px ')+'DM,system-ui,sans-serif';g.textAlign=al;
   const m=g.measureText(s).width;if(o.globe&&al==='center')x=clamp(x,m/2+4,w/dpr-m/2-4);const l=al==='left'?x:al==='right'?x-m:x-m/2,b=big?9:6;if(used.some(u=>l<u[1]+3&&l+m>u[0]-3&&y-b<u[3]&&y+b>u[2]))continue // überlappende Beschriftung weglassen
   used.push([l,l+m,y-b,y+b]);if(v.c.halo&&!ink){g.lineWidth=3.5;g.lineJoin='round';g.strokeStyle=v.c.halo;g.strokeText(s,x,y)}g.fillStyle=ink||(big?v.c.ink:v.c.label);g.fillText(s,x,y)}
 }
 const idle=(v,now)=>now-v.touched>1600
 function tick(dt,now){
  frame++;let any=false
  const top=[...document.querySelectorAll('dialog[open]')].at(-1) // hinter einem offenen Dialog ruht das Zeichnen: Filme und Reisebuch brauchen die Grafikleistung
  for(const v of views){
   if(!v.el.isConnected){v.destroy();continue}
   if(!v.seen)continue
   any=true;if(top&&!top.contains(v.el))continue
   v.wait+=dt
   if(v.to&&!v.drag){const k=1-Math.pow(.9955,dt),q=v.to,e=[q.turn-v.turn,q.tip-v.tip,q.far-v.far];v.turn+=e[0]*k;v.tip+=e[1]*k;v.far+=e[2]*k;v.touched=now;if(Math.abs(e[0])+Math.abs(e[1])+Math.abs(e[2])<.002)v.to=null}
   else if(!v.drag&&v.o.drift&&v.hover<0&&now-v.rest>2500)v.turn+=v.o.drift*dt*Math.min(1,(now-v.rest-2500)/1500)
   if(!v.drag&&Math.abs(v.spin)>.0002){v.turn+=v.spin*dt;v.spin*=Math.pow(.994,dt)}
   if(idle(v,now)&&frame%2)continue // in Ruhe halbe Bildrate, spart Akku
   paint(v,now,v.wait);v.wait=0
  }
  if(!any||still()){stop=null;return false}
 }
 function wake(){if(!still()){if(!stop)stop=Motion.loop(tick)}else for(const v of views)once(v)}
 // Standbild: Animationen gelten als abgeschlossen
 function once(v){if(v.queued)return;v.queued=true;requestAnimationFrame(()=>{v.queued=false;if(!v.el.isConnected)return v.destroy();if(v.seen)paint(v,performance.now()+1e5,0)})}
 const eye=new IntersectionObserver(es=>{for(const e of es){const v=[...views].find(x=>x.el===e.target);if(v){v.seen=e.isIntersecting;if(v.seen)size(v)}}wake()},{rootMargin:'80px'})
 const box=new ResizeObserver(es=>{for(const e of es){const v=[...views].find(x=>x.el===e.target);if(v){size(v);refresh(v)}}})
 function size(v){const b=v.el.getBoundingClientRect();v.dpr=Math.min(devicePixelRatio||1,typeof Tier==='object'&&Tier.level()<2?1.5:2);const w=Math.round(b.width*v.dpr),h=Math.round(b.height*v.dpr);if(w!==v.w||h!==v.h){v.w=v.cv.width=w;v.h=v.cv.height=h}}
 const refresh=v=>{v.touched=performance.now();still()?once(v):(paint(v,performance.now(),0),wake())}
 function recolor(){for(const v of views){v.c=palette(v.el);refresh(v)}}
 new MutationObserver(()=>requestAnimationFrame(recolor)).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','class']})
 matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',()=>requestAnimationFrame(recolor))

 function mount(el,o){
  o={yaw:.5,pitch:.5,dist:4.6,y:.35,...o}
  if(!el||!scenes[o.scene])return null
  if(!context()){el.classList.add('st3-off');return null}
  el.classList.add('st3');el.replaceChildren()
  const c=document.createElement('canvas');c.setAttribute('role','img');c.setAttribute('aria-label',o.label||'3D-Grafik')
  const tip=document.createElement('div');tip.className='st3-tip';tip.hidden=true;tip.setAttribute('aria-hidden','true');el.append(c,tip)
  const v={el,cv:c,g:c.getContext('2d'),o,scene:scenes[o.scene](),c:palette(el),w:0,h:0,dpr:1,turn:0,tip:0,spin:0,far:o.dist,to:null,rest:0,hover:-1,picks:[],seen:false,drag:null,touched:performance.now(),wait:0,
   destroy(){v.scene.done?.();views.delete(v);eye.unobserve(el);box.unobserve(el)}}
  const near=e=>{if(!v.scene.tip)return -1;const b=c.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;let k=-1,best=1e9
   for(const [id,px,py,q,bx,by] of v.picks){const t=clamp(((x-px)*(bx-px)+(y-py)*(by-py))/((bx-px)**2+(by-py)**2||1)),d=Math.hypot(x-px-(bx-px)*t,y-py-(by-py)*t);if(d<(o.reach||22)&&d+q*2<best){best=d+q*2;k=id}}return k}
  const over=e=>{const k=near(e);if(k!==v.hover){v.hover=k;refresh(v)}
   tip.hidden=k<0;c.style.cursor=k>=0&&o.onPick?'pointer':'';if(k>=0){tip.textContent=v.scene.tip(k);const b=c.getBoundingClientRect(),x=clamp(e.clientX-b.left,70,Math.max(70,b.width-70));tip.style.transform='translate('+x+'px,'+Math.max(34,e.clientY-b.top-14)+'px) translate(-50%,-100%)'}}
  c.addEventListener('pointerdown',e=>{v.drag={x:e.clientX,y:e.clientY,moved:0,t:performance.now()};v.spin=0;v.to=null;v.rest=performance.now();c.setPointerCapture?.(e.pointerId)})
  c.addEventListener('pointermove',e=>{const d=v.drag;if(!d)return e.pointerType==='mouse'?over(e):undefined
   const dx=e.clientX-d.x,dy=e.clientY-d.y,now=performance.now();d.moved+=Math.abs(dx)+Math.abs(dy);const g=o.globe?clamp((v.far-1)*.0021,.0006,.008):.008;v.turn-=dx*g;if(e.pointerType==='mouse')v.tip=o.globe?clamp(v.tip+dy*g,(o.low??0)-o.pitch,1.3-o.pitch):clamp(v.tip+dy*.005,-.5,.8);v.spin=-dx*g/Math.max(8,now-d.t);v.rest=now;d.x=e.clientX;d.y=e.clientY;d.t=now;tip.hidden=true;refresh(v)})
  c.addEventListener('pointerup',e=>{const d=v.drag;v.drag=null;if(!d||performance.now()-d.t>90)v.spin=0;if(d&&d.moved<7){v.spin=0;over(e);const k=v.hover;if(k>=0&&o.onPick)o.onPick(v.scene.key(k))}})
  c.addEventListener('pointercancel',()=>{v.drag=null})
  c.addEventListener('pointerleave',()=>{tip.hidden=true;if(v.hover>=0){v.hover=-1;refresh(v)}})
  views.add(v);eye.observe(el);box.observe(el)
  document.fonts?.ready.then(()=>v.el.isConnected&&refresh(v))
  return {update(d,label){if(label)c.setAttribute('aria-label',label);v.scene.update(d,performance.now());refresh(v)},refresh:()=>refresh(v),destroy:v.destroy,
   // Kamera auf Länge/Breite (Bogenmaß) drehen, auf dem kürzeren Weg um den Globus. Ohne Bewegung sofort.
   face(lon,lat,far=v.far,now=false){const turn=lon-o.yaw,near=turn+Math.round((v.turn-turn)/TAU)*TAU,q={turn:near,tip:lat-o.pitch,far};v.spin=0;v.rest=performance.now();if(now||still()){v.turn=q.turn;v.tip=q.tip;v.far=q.far;refresh(v)}else{v.to=q;wake()}},
   zoom(k){const t=v.to||v;v.to={turn:t.turn,tip:t.tip,far:clamp(1+(t.far-1)*k,1.12,o.dist)};v.rest=performance.now();if(still()){v.far=v.to.far;v.to=null;refresh(v)}else wake()},
   fly(k,done=[]){v.scene.fly?.(k,done,performance.now());refresh(v)},
   mark(k){if(v.hover!==k){v.hover=k;refresh(v)}}}
 }
 return {mount,active:()=>views.size}
})()
