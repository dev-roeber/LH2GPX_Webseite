'use strict'
/* LH2GPX · Aura: lebendiger Hintergrund aus Höhenlinien, auf allen Seiten derselbe. Ein erfundenes Gelände wandert langsam unter der
   Seite hindurch, in der Nähe des Zeigers leuchten die Linien auf, beim Scrollen und Seitenwechsel zieht es mit.
   Eine einzige kleine WebGL-Fläche hinter allem, ohne Bedienung und ohne Inhalt. Sie zeichnet höchstens 24 Bilder je Sekunde, auf Touch-Geräten
   nur bei Bewegung der Seite, und gar nicht hinter der Karte, der Startseite, in Tests, bei reduzierter Bewegung (ein Standbild) und auf der
   Gerätestufe „Flach“. Die Klasse html.aura schaltet außerdem die Einblendungen beim Scrollen frei (web.css). */
;(()=>{
 if(navigator.webdriver||typeof Motion==='undefined')return
 const root=document.documentElement,flat=()=>{try{return localStorage.getItem('lh2gpx-fx')==='0'||typeof Tier==='object'&&(Tier.auto()===0||Tier.level()===0)}catch{return true}}
 if(flat()||root.classList.contains('landing-mode'))return
 const c=document.createElement('canvas');c.id='aura';c.setAttribute('aria-hidden','true')
 const gl=c.getContext('webgl2',{alpha:true,antialias:false,depth:false,premultipliedAlpha:true,powerPreference:'low-power'});if(!gl)return
 const VS='#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
 const FS=`#version 300 es
 precision highp float;uniform vec2 size;uniform float t;uniform vec2 at;uniform float near;uniform vec3 col;uniform float a;out vec4 o;
 float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
 float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
 void main(){
  vec2 q=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y),p=q/520.+vec2(0.,at.x);
  float z=n(p+vec2(t*.012,t*.007))*.62+n(p*2.1-vec2(t*.009,0.)+7.3)*.27+n(p*4.3+3.1)*.11;
  float k=z*17.,w=max(fwidth(k),1e-4),line=1.-min(abs(fract(k-.5)-.5)/w,1.),k5=k/5.,big=1.-min(abs(fract(k5-.5)-.5)/(max(fwidth(k5),1e-4)*1.5),1.);
  vec2 d=q-vec2(at.y,near);float glow=exp(-dot(d,d)/60000.);
  float v=(line*.5+big*.5)*(a*(1.+glow*3.2))*(.45+.55*z*1.4);
  o=vec4(col*v,v);}`
 let u,buf
 function setup(){
  const p=gl.createProgram();for(const [k,s] of [[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]]){const x=gl.createShader(k);gl.shaderSource(x,s);gl.compileShader(x);gl.attachShader(p,x)}
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))return false
  gl.useProgram(p);buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW)
  const l=gl.getAttribLocation(p,'p');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0)
  u=Object.fromEntries(['size','t','at','near','col','a'].map(k=>[k,gl.getUniformLocation(p,k)]));return true
 }
 if(!setup())return
 document.body.prepend(c);root.classList.add('aura')
 const touch=matchMedia('(pointer:coarse)').matches,dark=()=>root.dataset.theme==='dark'||root.dataset.theme!=='light'&&matchMedia('(prefers-color-scheme:dark)').matches
 // Hinter der Karte ist fast nichts vom Hintergrund zu sehen, dort ruht er.
 const idle=()=>{const m=document.querySelector('#karte');return m&&!m.hidden}
 let t=40,wait=0,scroll=scrollY,mx=-999,my=-999,gx=mx,gy=my,live=touch?0:Infinity,stop=null,lost=false,ink=null,mode=null
 const K=()=>Math.min(1,1600/innerWidth)*(touch?.75:1)
 function colour(){const d=dark();if(d===mode)return;mode=d;const s=getComputedStyle(root).getPropertyValue('--accent').trim(),m=/^#(..)(..)(..)$/.exec(s);ink=m?m.slice(1).map(x=>parseInt(x,16)/255):[.1,.5,.48]}
 function draw(){
  if(lost)return
  const k=K(),w=Math.round(innerWidth*k),h=Math.round(innerHeight*k);if(c.width!==w||c.height!==h){c.width=w;c.height=h;gl.viewport(0,0,w,h)}
  colour();gl.uniform2f(u.size,w,h);gl.uniform1f(u.t,t);gl.uniform2f(u.at,scroll*k*.35/520,gx*k);gl.uniform1f(u.near,gy*k);gl.uniform3f(u.col,...ink);gl.uniform1f(u.a,mode?.2:.17)
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,3)
 }
 function wake(ms=0){
  if(ms)live=Math.max(live,ms);c.hidden=!!idle();if(c.hidden){stop?.();stop=null;return}
  if(Motion.still()){stop?.();stop=null;scroll=scrollY;return draw()}
  stop??=Motion.loop(dt=>{
   wait+=dt;if(wait<41)return;const s=wait/1000;wait=0
   if(idle()||Motion.still()||lost){stop=null;c.hidden=!!idle();return false}
   live-=s*1000;const boost=Math.abs(scrollY-scroll);t+=s*(1+Math.min(6,boost/60));scroll+=(scrollY-scroll)*Math.min(1,s*7);gx+=(mx-gx)*Math.min(1,s*6);gy+=(my-gy)*Math.min(1,s*6)
   draw();if(live<=0&&Math.abs(scrollY-scroll)<1){stop=null;return false}
  })
 }
 if(!touch)addEventListener('pointermove',e=>{if(mx<0){gx=e.clientX;gy=e.clientY}mx=e.clientX;my=e.clientY},{passive:true})
 addEventListener('scroll',()=>wake(400),{passive:true});addEventListener('resize',()=>wake(200));addEventListener('hashchange',()=>{t+=1.5})
 const theme=()=>{mode=null;requestAnimationFrame(()=>{mode=null;stop?0:c.hidden||draw()})}
 new MutationObserver(theme).observe(root,{attributes:true,attributeFilter:['data-theme']});matchMedia('(prefers-color-scheme:dark)').addEventListener('change',theme)
 c.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;c.style.visibility='hidden'});c.addEventListener('webglcontextrestored',()=>{lost=!setup();if(!lost){c.width=0;c.style.visibility='';wake(200)}})
 // Der Bereichswechsel blendet #karte aus und ein: danach neu entscheiden.
 {const m=document.querySelector('#karte');if(m)new MutationObserver(()=>wake(900)).observe(m,{attributes:true,attributeFilter:['hidden']})}
 wake(1200)
})()
