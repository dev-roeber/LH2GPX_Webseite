'use strict'
// GPU-rendered spherical coordinate grid and local track geometries. No tile
// service, telemetry, geocoding or third-party script is required.
function atlasDialog(){
 show('Deine Welt in 3D','<section class="atlas"><div class="atlas-head"><span class="tag">LH2GPX · Spatial explorer</span><h2>Deine Wege. Ein Planet.</h2><p>Interaktiver Globus · lokale Trackdaten, schematisches Gradnetz</p></div><canvas id="atlasCanvas" tabindex="0" aria-label="3D-Globus. Pfeiltasten zum Drehen, Plus und Minus zum Zoomen."></canvas><div class="row wrap atlas-controls"><button id="atlasSpin" aria-pressed="false">Rotation</button><button id="atlasIn" aria-label="Vergrößern">+</button><button id="atlasOut" aria-label="Verkleinern">−</button><button id="atlasReset">Zentrieren</button></div><p id="atlasInfo" role="status">Visualisierung wird vorbereitet …</p></section>')
 const cv=$('#atlasCanvas'),info=$('#atlasInfo'),gl=cv.getContext('webgl',{antialias:true,alpha:false})
 if(!gl){info.textContent='WebGL ist nicht verfügbar. Die normale Karte und 3D-Reliefansicht bleiben nutzbar.';return}
 const vertex='attribute vec3 p; uniform vec2 angle; uniform vec2 scale; uniform float zoom; varying float depth; void main(){float c=cos(angle.x),s=sin(angle.x),a=cos(angle.y),b=sin(angle.y);vec3 q=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);q=vec3(q.x,a*q.y-b*q.z,b*q.y+a*q.z);depth=q.z;gl_Position=vec4(q.x*scale.x*zoom,q.y*scale.y*zoom,-q.z*.6,1.);gl_PointSize=3.;}'
 const fragment='precision mediump float;uniform vec4 color;varying float depth;void main(){if(depth<0.0)discard;gl_FragColor=vec4(color.rgb*(.55+.45*depth),color.a);}'
 function shader(type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error('Globus-Shader nicht verfügbar.');return sh}
 let program,vs,fs
 try{vs=shader(gl.VERTEX_SHADER,vertex);fs=shader(gl.FRAGMENT_SHADER,fragment);program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('WebGL-Programm nicht verfügbar.')}
 catch(e){info.textContent=e.message;return}
 gl.useProgram(program);const pos=gl.getAttribLocation(program,'p'),angle=gl.getUniformLocation(program,'angle'),scale=gl.getUniformLocation(program,'scale'),zoomU=gl.getUniformLocation(program,'zoom'),color=gl.getUniformLocation(program,'color')
 const rad=Math.PI/180,point=(lat,lon,r=1)=>[r*Math.cos(lat*rad)*Math.sin(lon*rad),r*Math.sin(lat*rad),r*Math.cos(lat*rad)*Math.cos(lon*rad)]
 const grid=[],mesh=[],tracks=[],dots=[]
 for(let lat=-75;lat<=75;lat+=15)for(let lon=-180;lon<180;lon+=5)grid.push(...point(lat,lon),...point(lat,lon+5))
 for(let lon=-180;lon<180;lon+=15)for(let lat=-90;lat<90;lat+=5)grid.push(...point(lat,lon),...point(lat+5,lon))
 for(let lat=-90;lat<90;lat+=5)for(let lon=-180;lon<180;lon+=5){const a=point(lat,lon),b=point(lat+5,lon),c=point(lat+5,lon+5),d=point(lat,lon+5);mesh.push(...a,...b,...c,...a,...c,...d)}
 const data=current(),budget=40000,per=Math.max(2,Math.floor(budget/Math.max(1,data.length)))
 let points=0
 for(const r of data){
  const pts=r.pts,step=Math.max(1,Math.ceil(pts.length/per))
  if(r.kind==='visit'){if(dots.length/3<budget)dots.push(...point(pts[0][0],pts[0][1],1.008));continue}
  if(r.kind!=='track')continue
  for(const seg of Engine.spans(pts)){
   const simple=seg.filter((_,i)=>i%step===0||i===seg.length-1)
   for(let i=1;i<simple.length&&points<budget;i++){
    const a=simple[i-1],b=simple[i],n=Math.max(1,Math.ceil(Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))/4))
    for(let j=0;j<n&&points<budget;j++){const f=j/n,g=(j+1)/n;tracks.push(...point(a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,1.004),...point(a[0]+(b[0]-a[0])*g,a[1]+(b[1]-a[1])*g,1.004));points++}
   }
  }
 }
 function buffer(arr,mode,c){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(arr),gl.STATIC_DRAW);return {b,n:arr.length/3,mode,c}}
 const buffers=[buffer(mesh,gl.TRIANGLES,[.045,.16,.17,1]),buffer(grid,gl.LINES,[.16,.47,.46,1]),buffer(tracks,gl.LINES,[.35,1,.71,1]),buffer(dots,gl.POINTS,[1,.72,.28,1])]
 const focus=data.find(r=>r.pts.length)?.pts[0]||[0,0]
 let x=-focus[1]*rad,y=focus[0]*rad,zoom=1,spin=false,raf=0,last=0,dead=false,drag=null
 function draw(){if(dead||!cv.isConnected)return
  const dpr=Math.min(devicePixelRatio||1,2),w=Math.max(1,Math.round(cv.clientWidth*dpr)),h=Math.max(1,Math.round(cv.clientHeight*dpr))
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
  gl.viewport(0,0,w,h);gl.clearColor(.025,.065,.09,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)
  gl.uniform2f(angle,x,y);gl.uniform2f(scale,.82*Math.min(1,h/w),.82*Math.min(1,w/h));gl.uniform1f(zoomU,zoom)
  for(const q of buffers){gl.bindBuffer(gl.ARRAY_BUFFER,q.b);gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,3,gl.FLOAT,false,0,0);gl.uniform4fv(color,q.c);gl.drawArrays(q.mode,0,q.n)}
 }
 function tick(t){raf=0;if(dead||!cv.isConnected||!modal.open){cleanup();return}if(spin&&!document.hidden){x+=Math.min(50,last?t-last:16)*.00035;draw()}last=t;if(spin)raf=requestAnimationFrame(tick)}
 function change(dx,dy,dz=1){x+=dx;y=Math.max(-Math.PI/2,Math.min(Math.PI/2,y+dy));zoom=Math.max(.65,Math.min(3,zoom*dz));draw()}
 function cleanup(){if(dead)return;dead=true;cancelAnimationFrame(raf);observer.disconnect();modal.removeEventListener('close',cleanup);for(const q of buffers)gl.deleteBuffer(q.b);gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs)}
 const observer=new ResizeObserver(()=>{if(!cv.isConnected)cleanup();else draw()});observer.observe(cv)
 modal.addEventListener('close',cleanup,{once:true})
 cv.addEventListener('webglcontextlost',e=>{e.preventDefault();info.textContent='Grafikkontext verloren. Globus erneut öffnen.';cleanup()},{once:true})
 cv.onpointerdown=e=>{drag=[e.clientX,e.clientY];cv.setPointerCapture(e.pointerId)}
 cv.onpointermove=e=>{if(!drag)return;change((e.clientX-drag[0])*.009,(e.clientY-drag[1])*.009);drag=[e.clientX,e.clientY]}
 cv.onpointerup=cv.onpointercancel=()=>drag=null
 cv.onkeydown=e=>{const a={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,-.12],ArrowDown:[0,.12],'+':[0,0,1.15],'-':[0,0,.87]}[e.key];if(a){e.preventDefault();change(...a)}}
 $('#atlasSpin').onclick=e=>{spin=!spin;e.currentTarget.setAttribute('aria-pressed',String(spin));if(spin&&!raf){last=0;raf=requestAnimationFrame(tick)}}
 $('#atlasIn').onclick=()=>change(0,0,1.2);$('#atlasOut').onclick=()=>change(0,0,.83)
 $('#atlasReset').onclick=()=>{x=-focus[1]*rad;y=focus[0]*rad;zoom=1;draw()}
 info.textContent=(records.length?'Lokale Sammlung':'Beispieldaten')+' · '+num(points,0)+' Liniensegmente · '+num(dots.length/3,0)+' Aufenthalte · vereinfachte Geometrie'
 draw()
}

$('#atlasMap').onclick=atlasDialog
