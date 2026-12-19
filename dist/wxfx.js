'use strict'
/* LH2GPX · Wettereffekte über der 3D-Karte: Regen in drei Tiefenebenen mit Aufprall, Schnee mit Verwirbelung,
   sichtbarer Wind mit Böen, Sturm mit Laub und Abdunkelung, Gewitter mit verästelten Blitzen, ziehende
   Wolkenschatten und Nebelbänke. Ein Canvas über der Karte, Wind relativ zur Kartendrehung.
   Alle Werte blenden weich über, damit Wiedergabe und Kameraflug ruhig durch das Wetter fahren.
   Leistung: Mengen nach Gerätestufe (Tier) und Einstellung „Stärke“; pausiert in Hintergrund-Tabs;
   bei reduzierter Bewegung nur ein ruhendes Bild ohne Blitze. */
const WxFx=(()=>{
 const rad=Math.PI/180,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,R=Math.random
 let tile=null
 // Kachelbares Wolkenrauschen (Value Noise, 4 Oktaven), einmal pro Seite erzeugt.
 function noise(){
  if(tile)return tile
  const N=192,c=document.createElement('canvas');c.width=c.height=N
  const g=c.getContext('2d'),img=g.createImageData(N,N),d=img.data
  const hash=(x,y,s)=>{let h=(x*374761393+y*668265263+s*1442695041)|0;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295}
  const vn=(x,y,p,s)=>{const x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),w=(a,b)=>hash(a%p,b%p,s)
   return (w(x0,y0)*(1-u)+w(x0+1,y0)*u)*(1-v)+(w(x0,y0+1)*(1-u)+w(x0+1,y0+1)*u)*v}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){let a=0,amp=.55,f=3;for(let o=0;o<4;o++){a+=vn(x/N*f,y/N*f,f,o)*amp;amp*=.5;f*=2}
   const i=(y*N+x)*4;d[i]=d[i+1]=d[i+2]=255;d[i+3]=clamp((a-.38)*2.4)*255}
  g.putImageData(img,0,0);return tile=c
 }
 function tint(color){const t=noise(),c=document.createElement('canvas');c.width=t.width;c.height=t.height;const g=c.getContext('2d');g.drawImage(t,0,0);g.globalCompositeOperation='source-in';g.fillStyle=color;g.fillRect(0,0,c.width,c.height);return c}
 function flakeSprite(){const c=document.createElement('canvas');c.width=c.height=16;const g=c.getContext('2d'),r=g.createRadialGradient(8,8,0,8,8,8);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.45,'rgba(255,255,255,.85)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,16,16);return c}
 // Blitz: Mittelpunktverschiebung, dazu zwei bis drei Äste.
 function bolt(W,H){
  const seg=(a,b,off,n,out)=>{if(n===0){out.push(b);return}const m=[(a[0]+b[0])/2+(R()-.5)*off,(a[1]+b[1])/2+(R()-.5)*off*.25];seg(a,m,off/2,n-1,out);seg(m,b,off/2,n-1,out)}
  const x=W*(.15+R()*.7),a=[x,-10],b=[x+(R()-.5)*W*.25,H*(.35+R()*.3)],main=[a];seg(a,b,W*.12,6,main)
  const br=[];for(let k=0;k<2+(R()*2|0);k++){const s=main[(main.length*(.2+R()*.5))|0],e=[s[0]+(R()-.5)*W*.22,s[1]+H*(.08+R()*.15)],p=[s];seg(s,e,W*.05,4,p);br.push(p)}
  return {main,br,age:0}
 }
 function create(map,o={}){
  const host=map.getContainer(),cv=document.createElement('canvas');cv.className='mx-wx3-fx';cv.setAttribute('aria-hidden','true');host.append(cv)
  const g=cv.getContext('2d'),flake=flakeSprite()
  const Z=()=>({rain:0,snow:0,wind:0,gust:0,fog:0,shade:0,dark:0,thunder:0,debris:0,haze:0})
  let tgt=Z(),cur=Z(),dir=0,tdir=0,raf=0,last=0,time=0,W=0,H=0,dpr=1,on=false,settle=0
  let drops=[],flakes=[],streaks=[],leaves=[],splash=[],bolts=[],flash=0,nextBolt=2+R()*3,shadeOff=[0,0],fogOff=[0,0],pat=null,fogPat=null,pDark=null,amount=1,flashes=true,dark=false
  const T=()=>o.tier?o.tier():2,still=()=>!!o.still?.()
  function pools(){
   const k=(T()>1?1:.45)*amount
   const mk=(n,f)=>Array.from({length:Math.round(n*k)},f)
   drops=mk(900,()=>({x:R(),y:R(),z:.35+R()*.65}));flakes=mk(520,()=>({x:R(),y:R(),z:.3+R()*.7,p:R()*7}))
   streaks=mk(90,()=>({x:R(),y:R(),z:.4+R()*.6,l:R(),len:.5+R()}));leaves=mk(T()>1?46:0,()=>({x:R(),y:R(),z:.5+R()*.5,a:R()*7,s:R()*7,c:R()<.5?'#6b4a22':R()<.5?'#8a6a2a':'#4f6b2a'}))
   splash=Array.from({length:Math.round(140*k)},()=>({x:0,y:0,age:9}))
  }
  function resize(){
   dpr=Math.min(devicePixelRatio||1,T()>1?1.5:1);const w=cv.clientWidth,h=cv.clientHeight
   if(w!==W||h!==H||cv.width!==Math.round(w*dpr)){W=w;H=h;cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
  }
  // Aus dem Wetterobjekt (weather3d.js pick) werden Zielwerte 0…1.
  function set(w,opt={}){
   amount={low:.55,mid:1,high:1.6}[opt.amount]||1;flashes=opt.flashes!==false;dark=!!opt.dark
   const day=(opt.sunAlt??30)>-2
   if(!w){tgt=Z()}else{
    const k=w.kind,pr=w.precip||0,sn=w.snow!=null?w.snow:k==='snow'?pr/.7:0,sleet=w.sleet
    tgt={
     rain:k==='rain'||k==='storm'?clamp((w.drizzle?.12:.22)+pr/5):sleet?.35:0,
     snow:k==='snow'?clamp(.25+sn/1.6):sleet?.35:0,
     wind:w.wind||0,gust:Math.max(w.gust||0,w.wind||0),
     fog:w.fog?clamp(w.vis!=null?1.15-w.vis/1600:.75,.45,1):k==='rain'?.12:0,
     shade:day?clamp(((w.low??w.cloud??0)/100)*(1-((w.low??w.cloud??0)/100)*.45)):0,
     dark:k==='storm'?.5:w.gale?.32:k==='rain'?clamp(.1+pr/12,0,.3):k==='snow'?.08:(w.cloud||0)>85?.1:0,
     thunder:w.thunder?1:0,debris:w.gustBft>=9?clamp((w.gust-70)/50,.3,1):0,haze:k==='snow'&&w.wind>35?.35:0}
    tdir=(w.dir||0)
   }
   if(!on){on=true;cur={...tgt};dir=tdir;pools()}
   else if(opt.reset){pools()}
   pDark=null;settle=0
   if(still()){cancelAnimationFrame(raf);raf=0;resize();cur={...tgt};dir=tdir;draw(0);return}
   if(!raf){last=performance.now();raf=requestAnimationFrame(tick)}
  }
  function tick(now){
   raf=0
   if(document.hidden){raf=requestAnimationFrame(tick);last=now;return}
   const dt=Math.min(.05,(now-last)/1000||.016);last=now;time+=dt
   const e=Math.min(1,dt*1.2);let moving=0
   for(const k in cur){const d=tgt[k]-cur[k];cur[k]+=d*e;moving+=Math.abs(d)}
   const dd=((tdir-dir+540)%360)-180;dir=(dir+dd*e+360)%360
   resize();draw(dt)
   const idle=!tgt.rain&&!tgt.snow&&tgt.wind<12&&!tgt.fog&&!tgt.shade&&!tgt.dark&&!tgt.thunder
   if(idle&&moving<.01){if(++settle>30){g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);return}}
   raf=requestAnimationFrame(tick)
  }
  // Böen: zwei überlagerte langsame Wellen ergeben Stoßzeiten von einigen Sekunden.
  function gustF(){const base=Math.max(1,cur.wind),r=cur.gust/base-1,n=.5+.5*Math.sin(time*.9)*Math.sin(time*.37+1.3);return 1+r*Math.pow(Math.max(0,n),2)*1.4}
  function draw(dt){
   g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H)
   if(!W||!H)return
   const bear=map.getBearing?.()||0,pitch=(map.getPitch?.()||0)*rad
   const to=(dir+180-bear)*rad,gf=gustF(),wpx=(14+cur.wind*8.5)*gf
   const vx=Math.sin(to),vy=-Math.cos(to)*(1-Math.sin(pitch)*.55)
   const top=H*(pitch>.6?.18:.05)
   // 1) Wolkenschatten ziehen mit dem Wind über den Boden
   if(cur.shade>.02){
    pat||=g.createPattern(tint('#0b1622'),'repeat')
    shadeOff[0]+=vx*wpx*.05*dt;shadeOff[1]+=vy*wpx*.05*dt
    const sc=Math.max(W,H)/192*1.6
    for(let i=0;i<5;i++){const y0=top+(H-top)*i/5,y1=top+(H-top)*(i+1)/5
     g.save();g.beginPath();g.rect(0,y0,W,y1-y0);g.clip();g.globalAlpha=cur.shade*.3*(.35+.65*(i+1)/5)
     g.translate(shadeOff[0],shadeOff[1]);g.scale(sc,sc*(1-Math.sin(pitch)*.35));g.fillStyle=pat;g.fillRect(-shadeOff[0]/sc-192,-shadeOff[1]/sc-192,W/sc+384,H/sc+384);g.restore()}
   }
   // 2) Abdunkelung und Vignette bei Unwetter
   if(cur.dark>.02){
    g.globalAlpha=1;g.fillStyle='rgba(8,14,24,'+(cur.dark*.3)+')';g.fillRect(0,0,W,H)
    if(!pDark){pDark=g.createRadialGradient(W/2,H*.55,Math.min(W,H)*.25,W/2,H*.55,Math.max(W,H)*.75);pDark.addColorStop(0,'rgba(5,10,18,0)');pDark.addColorStop(1,'rgba(5,10,18,1)')}
    g.globalAlpha=cur.dark*.6;g.fillStyle=pDark;g.fillRect(0,0,W,H);g.globalAlpha=1
   }
   // 3) Nebelbank: dicht am Horizont, mit ziehenden Schwaden
   if(cur.fog>.02){
    const fc=dark?'24,30,38':'226,231,235',gr=g.createLinearGradient(0,0,0,H)
    gr.addColorStop(0,'rgba('+fc+','+(cur.fog*.9)+')');gr.addColorStop(.38,'rgba('+fc+','+(cur.fog*.7)+')');gr.addColorStop(1,'rgba('+fc+','+(cur.fog*.32)+')')
    g.fillStyle=gr;g.fillRect(0,0,W,H)
    fogPat||=g.createPattern(tint(dark?'#3a4552':'#ffffff'),'repeat')
    fogOff[0]+=vx*(8+cur.wind*1.2)*dt;fogOff[1]+=vy*3*dt
    g.save();g.globalAlpha=cur.fog*.45;g.translate(fogOff[0],fogOff[1]);g.scale(3.2,1.4);g.fillStyle=fogPat;g.fillRect(-fogOff[0]/3.2-192,-fogOff[1]/1.4-192,W/3.2+384,H/1.4+384);g.restore()
   }
   const light=dark?'235,242,250':'40,58,80'
   // 4) Sichtbarer Wind: feine Schlieren in Windrichtung, schneller in Böen
   const nS=Math.min(streaks.length,Math.round(streaks.length*clamp((cur.wind-10)/45)*(.6+.4*Math.min(2,gf))))
   if(nS>0){
    g.lineCap='round';g.lineWidth=1.1
    for(let i=0;i<nS;i++){const s=streaks[i]
     s.l+=dt*(.35+s.z*.4);if(s.l>1){s.l=0;s.x=R();s.y=top/H+R()*(1-top/H);s.len=.5+R()}
     s.x+=vx*wpx*1.5*s.z*dt/W;s.y+=vy*wpx*1.5*s.z*dt/H
     if(s.x<-.2)s.x+=1.4;if(s.x>1.2)s.x-=1.4;if(s.y<0)s.y+=1;if(s.y>1)s.y-=1
     const a=Math.sin(Math.PI*s.l)*(.18+.3*s.z)*clamp(cur.wind/40,.4,1),L=(50+130*s.len)*s.z*Math.min(1.8,gf),x=s.x*W,y=s.y*H,px=-vy,py=vx
     g.strokeStyle='rgba('+light+','+a.toFixed(3)+')';g.beginPath();g.moveTo(x,y)
     for(let k=1;k<=6;k++){const t=k/6,w=Math.sin(t*Math.PI*2+time*3+s.len*9)*4*s.z;g.lineTo(x-vx*L*t+px*w,y-vy*L*t+py*w)}
     g.stroke()}
   }
   // 5) Regen in drei Tiefenebenen, schräg im Wind, mit Aufprall am Boden
   const nR=Math.round(drops.length*cur.rain)
   if(nR>0){
    const fall=1100,sx=vx*wpx*.85,sy=vy*wpx*.3
    for(let layer=0;layer<3;layer++){
     g.strokeStyle='rgba('+(dark?'200,215,235':'70,95,125')+','+(.18+layer*.14)+')';g.lineWidth=.7+layer*.45;g.beginPath()
     for(let i=layer;i<nR;i+=3){const d=drops[i],v=fall*(.55+d.z*.6)
      d.y+=(v+sy)*dt/H;d.x+=sx*d.z*dt/W
      if(d.y>1){d.y-=1+R()*.1;d.x=R();const sp=splash.find(q=>q.age>=1);if(sp&&R()<.5){sp.x=R()*W;sp.y=H*(.45+R()*.55);sp.age=0}}
      if(d.x<0)d.x+=1;if(d.x>1)d.x-=1
      const x=d.x*W,y=d.y*H,len=(10+16*d.z)*(1+cur.rain*.6)/v
      g.moveTo(x,y);g.lineTo(x-sx*len*d.z*.9,y-(v+sy)*len)}
     g.stroke()}
    g.strokeStyle='rgba('+(dark?'210,225,245':'60,85,115')+',.5)';g.lineWidth=.8
    for(const s of splash){if(s.age>=1)continue;s.age+=dt*4;const r=1.5+s.age*6;g.globalAlpha=(1-s.age)*.8;g.beginPath();g.ellipse(s.x,s.y,r,r*.35,0,0,7);g.stroke()}
    g.globalAlpha=1
   }
   // 6) Schnee: weiche Flocken, taumelnd, bei Sturm fast waagerecht
   const nF=Math.round(flakes.length*cur.snow)
   if(nF>0){
    const sx=vx*wpx*.9,sy=vy*wpx*.3
    for(let i=0;i<nF;i++){const f=flakes[i]
     f.y+=((38+60*f.z)+sy*.5)*dt/H;f.x+=(sx*f.z+Math.sin(time*1.6+f.p)*18)*dt/W
     if(f.y>1){f.y-=1;f.x=R()}if(f.y<0)f.y+=1;if(f.x<0)f.x+=1;if(f.x>1)f.x-=1
     const r=(1.6+3.2*f.z);g.globalAlpha=.45+.5*f.z;g.drawImage(flake,f.x*W-r,f.y*H-r,r*2,r*2)}
    g.globalAlpha=1
    if(cur.haze>.02){g.fillStyle='rgba(240,244,248,'+(cur.haze*.35)+')';g.fillRect(0,0,W,H)}
   }
   // 7) Sturm: Laub und kleine Zweige fliegen mit den Böen
   const nL=Math.round(leaves.length*cur.debris)
   if(nL>0){
    for(let i=0;i<nL;i++){const l=leaves[i]
     l.x+=vx*wpx*2.2*l.z*dt/W;l.y+=(vy*wpx*.8+Math.sin(time*4+l.s)*60)*l.z*dt/H;l.a+=dt*(6+l.z*8)
     if(l.x<-.05||l.x>1.05||l.y<-.05||l.y>1.05){l.x=vx>0?-.04:1.04;l.y=top/H+R()*(1-top/H)}
     g.save();g.translate(l.x*W,l.y*H);g.rotate(l.a);g.scale(1,Math.cos(l.a*1.7));g.fillStyle=l.c;g.globalAlpha=.85;g.beginPath();g.ellipse(0,0,4.5*l.z,2*l.z,0,0,7);g.fill();g.restore()}
    g.globalAlpha=1
   }
   // 8) Gewitter: verästelte Blitze, Aufhellen der ganzen Szene
   if(cur.thunder>.5&&flashes&&!still()&&dt>0){
    nextBolt-=dt
    if(nextBolt<=0){bolts.push(bolt(W,H));nextBolt=2.5+R()*6.5;flash=1;o.onFlash?.(1)}
   }
   if(flash>0){g.fillStyle='rgba(225,233,255,'+(flash*.32)+')';g.fillRect(0,0,W,H);flash=Math.max(0,flash-dt*3.2)}
   for(const b of bolts){
    b.age+=dt;const t=b.age,a=t<.05?1:t<.1?.25:t<.17?.95:Math.max(0,1-(t-.17)*4)
    if(t>.12&&t<.13)o.onFlash?.(.7)
    g.save();g.shadowColor='rgba(170,200,255,.95)';g.shadowBlur=18;g.strokeStyle='rgba(245,248,255,'+a+')';g.lineJoin='round'
    g.lineWidth=2.4;g.beginPath();b.main.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke()
    g.lineWidth=1.1;for(const br of b.br){g.beginPath();br.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke()}
    g.restore()
   }
   bolts=bolts.filter(b=>b.age<.45)
  }
  function destroy(){cancelAnimationFrame(raf);raf=0;cv.remove();on=false}
  addEventListener('resize',()=>{pDark=null})
  return {set,destroy,canvas:cv,flash:()=>{bolts.push(bolt(W,H));flash=1;o.onFlash?.(1)}}
 }
 // Vorschau ohne Abruf: typische Lagen zum Ausprobieren.
 const PRESETS={
  rain:{kind:'rain',label:'Regen',temp:9,feel:6,hum:94,precip:2.4,rain:2.4,wind:24,gust:41,dir:240,cloud:100,low:90,mid:70,high:40,vis:6000,pressure:1004},
  storm:{kind:'rain',label:'Regen · Sturm',temp:8,feel:2,hum:88,precip:3.5,rain:3.5,wind:68,gust:108,dir:260,cloud:95,low:85,mid:80,high:60,vis:5000,pressure:982},
  thunder:{kind:'storm',label:'Gewitter',temp:21,feel:22,hum:80,precip:7,rain:7,wind:30,gust:78,dir:220,cloud:100,low:70,mid:95,high:90,vis:4000,pressure:1001,thunder:true,code:95},
  snow:{kind:'snow',label:'Schnee',temp:-2,feel:-7,hum:92,precip:1.2,snow:1.6,snowDepth:.06,wind:18,gust:35,dir:40,cloud:100,low:95,mid:80,high:30,vis:2500,pressure:1012},
  blizzard:{kind:'snow',label:'Schneesturm',temp:-6,feel:-15,hum:90,precip:2,snow:3,snowDepth:.2,wind:62,gust:95,dir:20,cloud:100,low:100,mid:90,high:50,vis:400,pressure:990,fog:true},
  fog:{kind:'fog',label:'Nebel',temp:4,feel:2,hum:100,precip:0,wind:5,gust:9,dir:120,cloud:100,low:100,mid:10,high:0,vis:250,pressure:1022,fog:true},
  clouds:{kind:'cloud',label:'Wolkig',temp:16,feel:16,hum:60,precip:0,wind:22,gust:38,dir:280,cloud:55,low:50,mid:30,high:20,vis:30000,pressure:1016}}
 function preset(k,t){const p=PRESETS[k];if(!p)return null;const b=typeof Wx==='object'?Wx.bft:()=>0,w={...p}
  w.bft=b(w.wind);w.gustBft=b(w.gust);w.bftLabel=typeof Wx==='object'?Wx.BFTL[w.bft]:'';w.compass=typeof Wx==='object'?Wx.compass(w.dir):'';w.gale=w.gustBft>=9||w.bft>=8;w.windy=w.gustBft>=6
  w.fog=!!w.fog;w.thunder=!!w.thunder;w.time=t??Date.now();w.preview=true;return w}
 return {create,preset,PRESETS}
})()
