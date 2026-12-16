'use strict'
/* LH2GPX · Scene3D: kleines WebGL2-Relief („Diorama“) für eine Strecke.
   Gelände ist stilisiert: gemessene Höhen der Spur prägen das Relief, der Rest ist Rauschen.
   Keine externen Daten, keine Netzanfragen. Fallback: 2D-Canvas. */
const Scene3D=(()=>{
 const live=new Set()
 const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('still')
 function hash(x,y){const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s)}
 function noise(x,y){const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g)
  const a=hash(i,j),b=hash(i+1,j),c=hash(i,j+1),d=hash(i+1,j+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
 function fbm(x,y){let s=0,a=.5;for(let o=0;o<5;o++){s+=a*noise(x,y);x=x*2.03+17.1;y=y*2.01+9.2;a*=.5}return s}
 function ridge(x,y){let s=0,a=.55;for(let o=0;o<4;o++){s+=a*(1-Math.abs(noise(x,y)*2-1))**2;x*=2.1;y*=2.1;a*=.5}return s}

 // Spur auf Einheitsquadrat [-1,1] abbilden; Höhen normieren.
 function prepare(pts){
  pts=(pts||[]).filter(p=>p&&isFinite(p[0])&&isFinite(p[1]))
  if(pts.length<2)return null
  const step=Math.max(1,Math.floor(pts.length/420)),s=[]
  for(let i=0;i<pts.length;i+=step)s.push(pts[i]);if(s.at(-1)!==pts.at(-1))s.push(pts.at(-1))
  let la0=Infinity,la1=-Infinity,lo0=Infinity,lo1=-Infinity,e0=Infinity,e1=-Infinity
  for(const p of s){la0=Math.min(la0,p[0]);la1=Math.max(la1,p[0]);lo0=Math.min(lo0,p[1]);lo1=Math.max(lo1,p[1]);if(p[3]!=null&&isFinite(p[3])){e0=Math.min(e0,p[3]);e1=Math.max(e1,p[3])}}
  const k=Math.cos((la0+la1)/2*Math.PI/180),w=(lo1-lo0)*k||1e-6,h=(la1-la0)||1e-6,span=Math.max(w,h)*1.32,cx=(lo0+lo1)/2,cy=(la0+la1)/2
  const hasEle=e1>e0+3
  const path=s.map(p=>[((p[1]-cx)*k)/span*2,-((p[0]-cy)/span)*2,hasEle&&p[3]!=null?(p[3]-e0)/(e1-e0):null])
  return {path,hasEle,relief:hasEle?Math.min(1,Math.max(.25,(e1-e0)/900)):.45}
 }

 function heightField(info,N){
  const H=new Float32Array((N+1)*(N+1)),{path,hasEle,relief}=info,seed=(path.length*7.31)%10
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
   const x=i/N*2-1,y=j/N*2-1
   let base=.55*fbm(x*1.6+seed,y*1.6-seed)+.45*ridge(x*1.2-seed,y*1.2+seed)
   if(hasEle){let ws=0,es=0,near=9
    for(let q=0;q<path.length;q+=2){const p=path[q];if(p[2]==null)continue;const d=(p[0]-x)**2+(p[1]-y)**2;near=Math.min(near,d);const w=1/(d*d+1e-4);ws+=w;es+=w*p[2]}
    if(ws){const t=Math.exp(-near*18),e=es/ws;base=base*(1-.75*t)+(e*.9+.1)*.75*t+(e*.55)*(1-t)*.6}
   }
   const edge=Math.min(1,(1-Math.max(Math.abs(x),Math.abs(y)))*6)
   H[j*(N+1)+i]=base*relief*.55*(.35+.65*edge)
  }
  return H
 }
 function sample(H,N,x,y){const fx=(x+1)/2*N,fy=(y+1)/2*N,i=Math.max(0,Math.min(N-1,Math.floor(fx))),j=Math.max(0,Math.min(N-1,Math.floor(fy))),u=fx-i,v=fy-j,r=N+1
  return H[j*r+i]*(1-u)*(1-v)+H[j*r+i+1]*u*(1-v)+H[(j+1)*r+i]*(1-u)*v+H[(j+1)*r+i+1]*u*v}

 const VS_T=`#version 300 es
 in vec3 p;in vec3 n;uniform mat4 m;out vec3 vn;out float vh;out vec2 vxy;
 void main(){vn=n;vh=p.y;vxy=p.xz;gl_Position=m*vec4(p,1.);}`
 const FS_T=`#version 300 es
 precision highp float;in vec3 vn;in float vh;in vec2 vxy;uniform float relief;uniform float time;out vec4 o;
 void main(){
  vec3 N=normalize(vn),L=normalize(vec3(-.55,.8,.35));float d=max(dot(N,L),0.),sky=.5+.5*N.y;
  float h=clamp(vh/(.55*relief+.0001),0.,1.);
  vec3 c=mix(vec3(.10,.27,.17),vec3(.24,.46,.27),smoothstep(0.,.35,h));
  c=mix(c,vec3(.55,.52,.36),smoothstep(.45,.75,h));c=mix(c,vec3(.93,.94,.9),smoothstep(.82,.98,h));
  c*=.38+.78*d;c+=vec3(.05,.09,.08)*sky;
  float k=vh*38.,f=abs(fract(k-.5)-.5)/fwidth(k);c=mix(c,c*1.35+vec3(.04),(1.-min(f,1.))*.55);
  float r=length(vxy);float edge=smoothstep(1.25,.75,max(abs(vxy.x),abs(vxy.y))*1.05);
  float scan=smoothstep(.04,0.,abs(fract(r*.5-time*.07)-.5))*.12;c+=vec3(.3,.9,.6)*scan*edge;
  o=vec4(c,edge);}`
 const VS_R=`#version 300 es
 in vec3 p;in float t;in float s;uniform mat4 m;out float vt;out float vs;
 void main(){vt=t;vs=s;gl_Position=m*vec4(p,1.);}`
 const FS_R=`#version 300 es
 precision highp float;in float vt;in float vs;uniform float prog;out vec4 o;
 void main(){float lit=step(vt,prog),head=exp(-pow((prog-vt)*28.,2.));float side=1.-abs(vs);
  vec3 base=mix(vec3(.55,.75,.68),vec3(.44,.95,.62),lit);vec3 c=base+vec3(1.,.85,.45)*head*1.2;
  float a=(.32+.68*lit)*smoothstep(0.,.55,side)+head*side;o=vec4(c*a,a);}`
 const VS_P=`#version 300 es
 in vec3 p;uniform mat4 m;uniform float size;void main(){gl_Position=m*vec4(p,1.);gl_PointSize=size;}`
 const FS_P=`#version 300 es
 precision highp float;uniform vec3 col;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float a=exp(-r*3.)+.6*smoothstep(.35,.2,r);o=vec4(col*a,a);}`

 function program(gl,vs,fs){const p=gl.createProgram();for(const [t,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s)}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
 function buffer(gl,data,target=gl.ARRAY_BUFFER){const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b}
 function attr(gl,prog,name,buf,size){const l=gl.getAttribLocation(prog,name);if(l<0)return;gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,size,gl.FLOAT,false,0,0)}
 const mul=(a,b)=>{const o=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s}return o}
 function persp(f,a,n,z){const t=1/Math.tan(f/2);return new Float32Array([t/a,0,0,0,0,t,0,0,0,0,(z+n)/(n-z),-1,0,0,2*z*n/(n-z),0])}
 function look(e,c){const z=norm(sub(e,c)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1])}
 const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)}

 function fallback(canvas,info){
  const g=canvas.getContext('2d');if(!g)return {dispose(){}}
  const draw=()=>{const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);canvas.width=r.width*d;canvas.height=r.height*d
   g.strokeStyle='#6fd08f';g.lineWidth=3*d;g.lineJoin='round';g.beginPath()
   info.path.forEach(([x,y],i)=>g[i?'lineTo':'moveTo']((x*.38+.5)*canvas.width+canvas.width*.12,(y*.38+.5)*canvas.height));g.stroke()}
  draw();return {dispose(){}}
 }

 function mount(canvas,pts){
  const info=prepare(pts);if(!info)return null
  const gl=canvas.getContext('webgl2',{antialias:true,premultipliedAlpha:true,alpha:true,powerPreference:'low-power'})
  if(!gl)return fallback(canvas,info)
  let tp,rp,pp
  try{tp=program(gl,VS_T,FS_T);rp=program(gl,VS_R,FS_R);pp=program(gl,VS_P,FS_P)}catch(e){console.warn(e);return fallback(canvas,info)}
  const N=110,H=heightField(info,N),r=N+1,pos=new Float32Array(r*r*3),nor=new Float32Array(r*r*3)
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const k=j*r+i,x=i/N*2-1,z=j/N*2-1;pos.set([x,H[k],z],k*3)
   const hx=H[j*r+Math.min(N,i+1)]-H[j*r+Math.max(0,i-1)],hz=H[Math.min(N,j+1)*r+i]-H[Math.max(0,j-1)*r+i];nor.set(norm([-hx*N/4,1,-hz*N/4]),k*3)}
  const idx=new Uint32Array(N*N*6);let q=0
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=j*r+i,b=a+1,c=a+r,d=c+1;idx.set([a,c,b,b,c,d],q);q+=6}
  // Spur als Band über dem Gelände
  const P=info.path,len=[0];for(let i=1;i<P.length;i++)len.push(len[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]))
  const total=len.at(-1)||1,rv=[],rt=[],rs=[],W=.014
  P.forEach((p,i)=>{const a=P[Math.max(0,i-1)],b=P[Math.min(P.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l*W,nz=dx/l*W,y=sample(H,N,p[0],p[1])+.012
   rv.push(p[0]+nx,y,p[1]+nz,p[0]-nx,y,p[1]-nz);rt.push(len[i]/total,len[i]/total);rs.push(1,-1)})
  const head=[0,0,0]
  const bT={p:buffer(gl,pos),n:buffer(gl,nor),i:buffer(gl,idx,gl.ELEMENT_ARRAY_BUFFER)},bR={p:buffer(gl,new Float32Array(rv)),t:buffer(gl,new Float32Array(rt)),s:buffer(gl,new Float32Array(rs))},bP=gl.createBuffer()
  const ends=new Float32Array([P[0][0],sample(H,N,P[0][0],P[0][1])+.02,P[0][1],P.at(-1)[0],sample(H,N,P.at(-1)[0],P.at(-1)[1])+.02,P.at(-1)[1]]),bE=buffer(gl,ends)
  const U=(p,n)=>gl.getUniformLocation(p,n)
  let raf=0,visible=true,start=performance.now(),px=0,py=0,tx=0,ty=0,disposed=false
  const io=new IntersectionObserver(e=>{visible=e[0].isIntersecting;if(visible&&!raf)loop()});io.observe(canvas)
  const move=e=>{const b=canvas.getBoundingClientRect();tx=((e.clientX-b.left)/b.width-.5)*2;ty=((e.clientY-b.top)/b.height-.5)*2}
  canvas.parentElement?.parentElement?.addEventListener('pointermove',move,{passive:true})
  function headAt(f){let i=len.findIndex(v=>v/total>=f);if(i<0)i=P.length-1;const p=P[i];head[0]=p[0];head[2]=p[1];head[1]=sample(H,N,p[0],p[1])+.03}
  function frame(now){
   const b=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1),w=Math.max(1,Math.round(b.width*d)),h=Math.max(1,Math.round(b.height*d))
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
   const still=reduce(),t=still?0:(now-start)/1000
   px+=(tx-px)*.05;py+=(ty-py)*.05
   const ang=.75+t*.09+px*.35,el=.72+py*.1,dist=b.width<500?3.1:2.7
   const eye=[Math.sin(ang)*dist*Math.cos(el),Math.sin(el)*dist,Math.cos(ang)*dist*Math.cos(el)]
   const mat=mul(persp(.62,w/h,.1,20),look(eye,[0,.05,0]))
   const prog=still?1:Math.min(1,((t%11)/8))
   gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
   gl.useProgram(tp);attr(gl,tp,'p',bT.p,3);attr(gl,tp,'n',bT.n,3);gl.uniformMatrix4fv(U(tp,'m'),false,mat);gl.uniform1f(U(tp,'relief'),info.relief);gl.uniform1f(U(tp,'time'),t)
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,bT.i);gl.drawElements(gl.TRIANGLES,idx.length,gl.UNSIGNED_INT,0)
   gl.depthMask(false)
   gl.useProgram(rp);attr(gl,rp,'p',bR.p,3);attr(gl,rp,'t',bR.t,1);attr(gl,rp,'s',bR.s,1);gl.uniformMatrix4fv(U(rp,'m'),false,mat);gl.uniform1f(U(rp,'prog'),prog);gl.drawArrays(gl.TRIANGLE_STRIP,0,rv.length/3)
   gl.useProgram(pp);gl.uniformMatrix4fv(U(pp,'m'),false,mat)
   attr(gl,pp,'p',bE,3);gl.uniform1f(U(pp,'size'),11*d);gl.uniform3f(U(pp,'col'),1,1,1);gl.drawArrays(gl.POINTS,0,2)
   headAt(prog);gl.bindBuffer(gl.ARRAY_BUFFER,bP);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(head),gl.DYNAMIC_DRAW);attr(gl,pp,'p',bP,3);gl.uniform1f(U(pp,'size'),(18+4*Math.sin(t*5))*d);gl.uniform3f(U(pp,'col'),1,.82,.4);gl.drawArrays(gl.POINTS,0,1)
   gl.depthMask(true)
   return still
  }
  function loop(){raf=0;if(disposed)return;if(!canvas.isConnected)return ctl.dispose();if(!visible||document.hidden)return;const still=frame(performance.now());if(!still)raf=requestAnimationFrame(loop)}
  const vis=()=>{if(!document.hidden&&!raf)loop()};document.addEventListener('visibilitychange',vis)
  const ctl={dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);io.disconnect();document.removeEventListener('visibilitychange',vis);canvas.parentElement?.parentElement?.removeEventListener('pointermove',move);live.delete(ctl);gl.getExtension('WEBGL_lose_context')?.loseContext()},redraw(){if(!raf)loop()}}
  live.add(ctl);loop()
  return ctl
 }
 function sweep(){for(const c of [...live])c.redraw()}
 return {mount,sweep,live}
})()
