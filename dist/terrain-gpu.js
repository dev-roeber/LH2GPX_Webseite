'use strict'
// Orthographic mesh renderer. Existing CPU relief remains a fallback.
function createTerrainGPU(){
 const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true})
 if(!gl)return null
 const vs='attribute vec3 p;attribute vec3 c;uniform vec2 rot;uniform vec2 tilt;uniform vec4 screen;uniform vec2 dims;varying vec3 v;varying float height;void main(){float a=p.x*rot.x-p.z*rot.y;float b=p.x*rot.y+p.z*rot.x;vec2 q=vec2(screen.x+a*screen.z,screen.y+screen.z*(b*tilt.x-p.y*tilt.y));gl_Position=vec4(2.0*q.x/dims.x-1.0,1.0-2.0*q.y/dims.y,-(b*tilt.y+p.y*tilt.x)*0.25,1.0);v=c;height=p.y;}'
 const fs='precision mediump float;varying vec3 v;varying float height;uniform float contours;void main(){float x=fract(height*22.0);vec3 col=mix(v,vec3(.82,.85,.67),contours*(1.0-smoothstep(0.0,.07,x))*.65);gl_FragColor=vec4(col,1.0);}'
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('GPU shader');return s}
 try{
  const a=shader(gl.VERTEX_SHADER,vs),b=shader(gl.FRAGMENT_SHADER,fs),program=gl.createProgram();gl.attachShader(program,a);gl.attachShader(program,b);gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('GPU link')
  gl.useProgram(program)
  const pos=gl.getAttribLocation(program,'p'),color=gl.getAttribLocation(program,'c'),loc=n=>gl.getUniformLocation(program,n)
  const rot=loc('rot'),tilt=loc('tilt'),screen=loc('screen'),dims=loc('dims'),iso=loc('contours')
  const vb=gl.createBuffer(),ib=gl.createBuffer(),n=128,vertices=new Float32Array(n*n*6),indices=[]
  for(let z=0;z<n-1;z++)for(let x=0;x<n-1;x++){const k=z*n+x;indices.push(k,k+1,k+n,k+1,k+n+1,k+n)}
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW)
  let revision=-1
  return {draw(o){
   if(gl.isContextLost())return null
   if(canvas.width!==o.w||canvas.height!==o.h){canvas.width=o.w;canvas.height=o.h}
   gl.viewport(0,0,o.w,o.h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST)
   gl.bindBuffer(gl.ARRAY_BUFFER,vb)
   if(revision!==o.revision){
    for(let z=0;z<n;z++)for(let x=0;x<n;x++){
     const px=x/(n-1)*2-1,pz=z/(n-1)*2-1,k=Math.round(z*(o.n-1)/(n-1))*o.n+Math.round(x*(o.n-1)/(n-1)),c=o.palette[k],i=(z*n+x)*6
     vertices.set([px,o.heights[k],pz,(c&255)/255,((c>>>8)&255)/255,((c>>>16)&255)/255],i)
    }
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);revision=o.revision
   }
   gl.useProgram(program);gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(color);gl.vertexAttribPointer(color,3,gl.FLOAT,false,24,12)
   gl.uniform2f(rot,Math.cos(o.angle),Math.sin(o.angle));gl.uniform2f(tilt,Math.sin(o.tilt),Math.cos(o.tilt));gl.uniform4f(screen,o.cx,o.cy,o.scale,0);gl.uniform2f(dims,o.w,o.h);gl.uniform1f(iso,o.contours?1:0)
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0)
   return canvas
  }}
 }catch{return null}
}
