'use strict'
/* LH2GPX · Wettereffekte über der 3D-Karte: Regen in drei Tiefenebenen mit Aufprall, Schnee mit Verwirbelung,
   sichtbarer Wind mit Böen, Sturm mit Laub und Abdunkelung, Gewitter mit verästelten Blitzen, ziehende
   Wolkenschatten und Nebelbänke. Ein Canvas über der Karte, Wind relativ zur Kartendrehung.
   Alle Werte blenden weich über, damit Wiedergabe und Kameraflug ruhig durch das Wetter fahren.
   Leistung: Mengen nach Gerätestufe (Tier) und Einstellung „Stärke“; pausiert in Hintergrund-Tabs;
   bei reduzierter Bewegung nur ein ruhendes Bild ohne Blitze. */
const WxFx=(()=>{
 const rad=Math.PI/180,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,R=Math.random
 let tile=null,pat2=null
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
 function flakeSprite(){const c=document.createElement('canvas');c.width=c.height=16;const g=c.getContext('2d'),r=g.createRadialGradient(8,8,0,8,8,8);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.5,'rgba(255,255,255,.95)');r.addColorStop(.72,'rgba(110,130,150,.45)');r.addColorStop(1,'rgba(110,130,150,0)');g.fillStyle=r;g.fillRect(0,0,16,16);return c}
 // Blitz: Mittelpunktverschiebung, dazu zwei bis drei Äste.
 function bolt(W,H){
  const seg=(a,b,off,n,out)=>{if(n===0){out.push(b);return}const m=[(a[0]+b[0])/2+(R()-.5)*off,(a[1]+b[1])/2+(R()-.5)*off*.25];seg(a,m,off/2,n-1,out);seg(m,b,off/2,n-1,out)}
  const x=W*(.15+R()*.7),a=[x,-10],b=[x+(R()-.5)*W*.25,H*(.35+R()*.3)],main=[a];seg(a,b,W*.12,6,main)
  const br=[];for(let k=0;k<2+(R()*2|0);k++){const s=main[(main.length*(.2+R()*.5))|0],e=[s[0]+(R()-.5)*W*.22,s[1]+H*(.08+R()*.15)],p=[s];seg(s,e,W*.05,4,p);br.push(p)}
  return {main,br,age:0}
 }
 function create(map,o={}){
  const host=map.getContainer(),cv=document.createElement('canvas');cv.className='mx-wx3-fx';cv.setAttribute('aria-hidden','true');
  const sky=o.deep&&typeof WxSky==='object'?WxSky.create(map,host,noise()):null;host.append(cv);let hide={},sunAlt=30
  const g=cv.getContext('2d'),flake=flakeSprite()
  const Z=()=>({rain:0,snow:0,wind:0,gust:0,fog:0,shade:0,dark:0,thunder:0,debris:0,haze:0,night:0,drizzle:0,hail:0,freeze:0,shower:0,heat:0,frost:0,stars:0,rays:0,bow:0,cover:0,wet:0,grains:0,deck:0,low:0,mid:0,high:0,moon:0,aurora:0})
  let tgt=Z(),cur=Z(),dir=0,tdir=0,raf=0,last=0,time=0,W=0,H=0,dpr=1,on=false,settle=0
  let stars=[],hail=[],glints=[],drops=[],flakes=[],streaks=[],leaves=[],splash=[],bolts=[],flash=0,nextBolt=2+R()*3,shadeOff=[0,0],fogOff=[0,0],deckOff=0,deckPat=null,deckGrey=null,mo={phase:.5,illum:1,alt:30,az:180},pat=null,fogPat=null,pDark=null,amount=1,flashes=true,dark=false
  let when=null,sunAz=null,real=0
  // Licht und Zeit für die räumliche Darstellung
  const lit=()=>({sunAlt,sunAz:sunAz??o.sunAz?.()??200,moon:mo,time:when??Date.now(),vol:T()>1&&o.vol!==false,clear:!!o.clear,flashes,real})
  // Blitz im Raum; sonst flach über der Karte
  function hit(){nextBolt=2.5+R()*6.5;o.onFlash?.(1);if(sky?.strike())return;bolts.push(bolt(W,H));flash=1}
  const T=()=>o.tier?o.tier():2,still=()=>!!o.still?.()
  let anchor=null
  const onMove=()=>{const c=map.getCenter();if(anchor){const a=map.project(anchor),b=map.project(c);shadeOff[0]+=a.x-b.x;shadeOff[1]+=a.y-b.y;fogOff[0]+=(a.x-b.x)*.6;fogOff[1]+=(a.y-b.y)*.6}anchor=c}
  map.on('move',onMove)
  // Ruhendes Wetter (Pause, reduzierte Bewegung) muss der Kamera trotzdem folgen, sonst klebt es am Bildschirm.
  let hold=0;let idle=false;const onRender=()=>{if(!sky||!on||!still()&&!idle||hold)return;hold=requestAnimationFrame(()=>{hold=0;if(on)draw(0)})}
  map.on('render',onRender)
  // Plastische Wolken oder ihr Gelände sind nachgeladen: ein ruhendes Bild noch einmal zeichnen.
  sky?.ready(()=>{if(on&&still())onRender()})
  function pools(){
   const k=(T()>1?1:.45)*amount
   const mk=(n,f)=>Array.from({length:Math.round(n*k)},f)
   drops=mk(900,()=>({x:R(),y:R(),z:.35+R()*.65}));flakes=mk(520,()=>({x:R(),y:R(),z:.3+R()*.7,p:R()*7}))
   streaks=mk(90,()=>({x:R(),y:R(),z:.4+R()*.6,l:R(),len:.5+R()}));leaves=mk(T()>1?46:0,()=>({x:R(),y:R(),z:.5+R()*.5,a:R()*7,s:R()*7,c:R()<.5?'#6b4a22':R()<.5?'#8a6a2a':'#4f6b2a'}))
   stars=mk(160,()=>({x:R(),y:R(),p:R()*7,s:.4+R()}));hail=mk(160,()=>({x:R(),y:R(),z:.5+R()*.5,vy:0,g:.55+R()*.45,b:0}));glints=mk(70,()=>({x:R(),y:.35+R()*.65,p:R()*7}))
   splash=Array.from({length:Math.round(140*k)},()=>({x:0,y:0,age:9}))
  }
  function resize(){
   dpr=Math.min(devicePixelRatio||1,T()>1?1.5:1);const w=cv.clientWidth,h=cv.clientHeight
   if(w!==W||h!==H||cv.width!==Math.round(w*dpr)){W=w;H=h;cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
  }
  // Aus dem Wetterobjekt (weather3d.js pick) werden Zielwerte 0…1.
  // dim (0 bis 1): Die Wetter-Vorschau zeigt Nachtstunden auf der hellen Karte und dunkelt sie dafür stärker ab.
  let dim=0
  function set(w,opt={}){
   amount={low:.55,mid:1,high:1.6}[opt.amount]||1;flashes=opt.flashes!==false;hide=opt.hide||{};sunAlt=opt.sunAlt??30;dark=!!opt.dark;when=opt.time??null;dim=opt.dim||0;sunAz=opt.sunAz??null
   const day=(opt.sunAlt??30)>-2
   if(opt.moon)mo=opt.moon
   if(!w){tgt=Z()}else{
    const k=w.kind,c=w.code,pr=w.precip||0,sn=w.snow!=null?w.snow:k==='snow'?pr/.7:0,sleet=w.sleet,night=!day,cl=(w.cloud??0)/100
    const rainI={61:.4,63:.65,65:.95,66:.5,67:.85,80:.45,81:.7,82:1,95:.75,96:.85,99:1}[c]??clamp(.3+pr/4)
    const snowI={71:.45,73:.72,75:1,85:.6,86:1}[c]??clamp(.3+sn/1.4)
    tgt={
     rain:(k==='rain'&&!w.drizzle)||k==='storm'?rainI:sleet?.45:0,
     drizzle:w.drizzle?({51:.5,53:.75,55:1,56:.6,57:.9}[c]??.6):0,
     snow:k==='snow'&&!w.grains?snowI:sleet?.45:0,grains:w.grains?.8:0,
     hail:w.hail?(c===99?1:.7):0,freeze:w.freezing?1:0,shower:w.shower?1:0,
     wind:w.wind||0,gust:Math.max(w.gust||0,w.wind||0),
     fog:w.fog?clamp(w.vis!=null?1.15-w.vis/1600:.75,.45,1):w.vis!=null&&w.vis<5000?.25:k==='rain'?.14:0,
     shade:day&&!w.fog?clamp(cl*(1-cl*.45)*1.25):0,
     dark:k==='storm'?.6:w.gale?.38:k==='rain'?clamp(.14+pr/10,0,.38):k==='snow'?.1:cl>.85?.14:0,
     thunder:w.thunder?1:0,debris:w.gustBft>=9?clamp((w.gust-70)/50,.3,1):0,haze:k==='snow'&&w.wind>35?.4:0,
     heat:w.heat?clamp((w.temp-27)/8,.35,1):0,frost:w.rime?1:w.temp!=null&&w.temp<=0?clamp(-w.temp/10,.25,1):0,
     stars:night&&!w.fog&&cl<.4?1-cl/.4:0,rays:day&&!w.fog&&k!=='rain'&&k!=='storm'&&k!=='snow'&&cl>.15&&cl<.85?.9:0,
     bow:day&&(opt.sunAlt??30)<42&&(w.shower||w.drizzle||(k==='rain'&&pr<2))&&cl<.95?.85:0,
     deck:w.fog?0:cl,low:w.fog?0:Math.max(clamp((w.low??w.cloud??0)/100),k==='storm'?.92:k==='rain'||k==='snow'||w.drizzle?w.shower?.62:.82:0),mid:clamp((w.mid??0)/100),high:clamp((w.high??0)/100),
     moon:night&&!w.fog&&mo.alt>-1?clamp((1-cl*1.1)*(.25+.75*mo.illum)):0,aurora:night&&!w.fog?clamp((opt.aurora||0)*(1-cl*1.05)):0,
     night:night?1:0,cover:w.snowDepth>.005||k==='snow'?clamp(.45+(w.snowDepth||0)*6):0,wet:k==='rain'||k==='storm'||w.drizzle||w.freezing?1:0}
    // Einzeln abschaltbare Anteile (Kartenstil → 3D)
    if(hide.rain)tgt.rain=tgt.drizzle=tgt.snow=tgt.grains=tgt.hail=tgt.freeze=tgt.wet=0
    if(hide.wind)tgt.wind=tgt.gust=tgt.debris=tgt.haze=0
    if(hide.clouds)tgt.shade=tgt.deck=tgt.rays=tgt.low=tgt.mid=tgt.high=0
    if(hide.fog)tgt.fog=0
    if(hide.sky)tgt.stars=tgt.moon=tgt.aurora=tgt.bow=0
    tdir=(w.dir||0)
   }
   if(!on){on=true;cur={...tgt};dir=tdir;pools()}
   else if(opt.reset){pools()}
   pDark=null;settle=0;grade()
   if(still()){cancelAnimationFrame(raf);raf=0;resize();cur={...tgt};dir=tdir;draw(0);return}
   idle=false;if(!raf&&!manual){last=performance.now();raf=requestAnimationFrame(tick)}
  }
  // Film: Das Wetter läuft im Takt der Bilder statt in Echtzeit. advance() rechnet genau ein Bild weiter.
  let manual=false
  function advance(dt){manual=true;cancelAnimationFrame(raf);raf=0;if(!on)return;for(let left=dt;left>1e-6;left-=.05)grow(Math.min(.05,left));resize();draw(dt)}
  function release(){if(!manual)return;manual=false;if(on&&!still()){last=performance.now();raf=requestAnimationFrame(tick)}}
  function grow(dt){time+=dt;const e=Math.min(1,dt*1.2);let moving=0
   for(const k in cur){const d=tgt[k]-cur[k];cur[k]+=d*e;moving+=Math.abs(d)}
   const dd=((tdir-dir+540)%360)-180;dir=(dir+dd*e+360)%360;return moving}
  // Karte passend zum Wetter einfärben: CSS-Filter auf dem Karten-Canvas, weich überblendet.
  const mc=map.getCanvas?.(),mcF=mc?.style.filter||''
  if(mc)mc.style.transition='filter 1.6s ease'
  function grade(){
   if(!mc)return;const t=tgt
   // clear: Auf der Arbeitskarte dürfen Nacht und Unwetter nur so weit abdunkeln und entfärben, dass Namen, Grenzen und Wasser lesbar bleiben.
   const lo=o.clear?.86:0,ls=o.clear?.75:.25,lc=o.clear?.95:0
   const br=Math.max(lo,1-t.night*.25+t.moon*.08-t.dark*.32+t.cover*.07+t.heat*.04-t.wet*.04)*(1-.36*dim),sa=1-.3*t.wet-.5*t.cover-.3*t.fog-.25*t.dark+.3*t.heat-.15*t.frost,ct=Math.max(lc,1+.1*t.dark-.18*t.fog+.04*t.cover)
   const hue=t.frost*-10+t.heat*-6+t.night*12,sp=t.heat*.22
   mc.style.filter=t===null?'':'brightness('+br.toFixed(3)+') saturate('+clamp(sa,ls,1.4).toFixed(3)+') contrast('+ct.toFixed(3)+')'+(sp>.01?' sepia('+sp.toFixed(2)+')':'')+(Math.abs(hue)>.5?' hue-rotate('+hue.toFixed(1)+'deg)':'')
  }
  function tick(now){
   raf=0;if(manual)return
   if(document.hidden){raf=requestAnimationFrame(tick);last=now;return}
   const dt=Math.min(.05,(now-last)/1000||.016);real=(now-last)/1000;last=now;const moving=grow(dt)
   resize();draw(dt)
   const idle=Object.entries(tgt).every(([k,v])=>k==='wind'||k==='gust'?v<12:!v)
   if(idle&&moving<.01){if(++settle>30){idle=true;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);sky?.draw(cur,{dir,gust:1,dt:0,dark,amount,...lit()});return}}
   raf=requestAnimationFrame(tick)
  }
  // Böen: zwei überlagerte langsame Wellen ergeben Stoßzeiten von einigen Sekunden.
  function gustF(){const base=Math.max(1,cur.wind),r=cur.gust/base-1,n=.5+.5*Math.sin(time*.9)*Math.sin(time*.37+1.3);return 1+r*Math.pow(Math.max(0,n),2)*1.4}
  // Horizont in Pixeln von oben: Kameramitte (mit Kartenpadding) minus Brennweite mal Neigungsrest
  const hor=(pitch,half)=>{const pd=map.getPadding?.()||{},cy=(H-(pd.top||0)-(pd.bottom||0))/2+(pd.top||0);return cy-(H/2)/Math.tan(half)*Math.min(Math.tan(Math.PI/2-pitch)*.85,Math.tan(89.25*rad-pitch))} // wie MapLibre (Himmel beginnt dort)
  function draw(dt){
   g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H)
   if(!W||!H)return
   const bear=map.getBearing?.()||0,pitch=(map.getPitch?.()||0)*rad
   const to=(dir+180-bear)*rad,gf=gustF(),wpx=(14+cur.wind*8.5)*gf
   const vx=Math.sin(to),vy=-Math.cos(to)*(1-Math.sin(pitch)*.55)
   const top=H*(pitch>.6?.18:.05)
   const got=sky?.draw(cur,{dir,gust:gf,dt,dark,amount:T()>1?amount:amount*.45,...lit()}),deep=!!got,vol=got===2
   // 1) Wolkenschatten ziehen mit dem Wind über den Boden (dezent, damit Tracks ungetrübt bleiben)
   if(!vol&&cur.shade>.02){
    pat||=g.createPattern(tint('#0b1622'),'repeat')
    shadeOff[0]+=vx*wpx*.05*dt;shadeOff[1]+=vy*wpx*.05*dt
    const sc=Math.max(W,H)/192*1.6
    for(let i=0;i<5;i++){const y0=top+(H-top)*i/5,y1=top+(H-top)*(i+1)/5
     g.save();g.beginPath();g.rect(0,y0,W,y1-y0);g.clip();g.globalAlpha=cur.shade*.08*(.35+.65*(i+1)/5)
     g.translate(shadeOff[0],shadeOff[1]);g.scale(sc,sc*(1-Math.sin(pitch)*.35));g.fillStyle=pat;g.fillRect(-shadeOff[0]/sc-192,-shadeOff[1]/sc-192,W/sc+384,H/sc+384);g.restore()}
   }
   // 1b) Echte Wolkendecke (Open-Meteo: Bedeckung gesamt und tief) als Wolkenband am Horizont der geneigten Karte.
   //     Dichte nach Bedeckung, tiefe Wolken grau und schwer, zieht mit dem Wind; nachts dunkel angestrahlt.
   if(!deep&&cur.deck>.03&&pitch>.7){
    const fv=map.getVerticalFieldOfView?.()??map.transform?.fov,half=((fv>3?fv*rad:fv)||.6435)/2,yh=hor(pitch,half)
    if(yh>6){
     const band=Math.min(H,yh+H*.025),nt=cur.night
     deckPat||=g.createPattern(tint('#ffffff'),'repeat');deckGrey||=g.createPattern(tint('#6d7782'),'repeat')
     deckOff+=(vx*wpx*.02+6)*dt
     g.save();g.beginPath();g.rect(0,0,W,band);g.clip()
     for(let i=0;i<6;i++){const y0=band*i/6,y1=band*(i+1)/6,sc=2.8-i*.36,dens=cur.deck*(.35+.65*cur.deck)
      g.save();g.beginPath();g.rect(0,y0,W,y1-y0+1);g.clip();g.globalAlpha=Math.min(.92,dens*(.42+.55*i/5))*(1-nt*.55)
      g.translate(deckOff*(.4+i*.12)%(192*sc),0);g.scale(sc,sc*.55);g.fillStyle=cur.low>.5?deckGrey:deckPat;g.fillRect(-192,y0/(sc*.55)-192,W/sc+384,(y1-y0)/(sc*.55)+384);g.restore()}
     const gr=g.createLinearGradient(0,0,0,band);const base=nt>.5?'20,26,36':cur.low>.4?'120,128,138':'235,240,246'
     gr.addColorStop(0,'rgba('+base+','+(cur.deck*cur.low*.55)+')');gr.addColorStop(1,'rgba('+base+','+(cur.deck*.25)+')')
     g.globalAlpha=1;g.fillStyle=gr;g.fillRect(0,0,W,band);g.restore()
    }
   }
   // 2) Abdunkelung und Vignette bei Unwetter (nur sanft am Rand, Kartenmitte & Tracks bleiben klar)
   if(cur.dark>.02){
    g.globalAlpha=1;g.fillStyle='rgba(8,14,24,'+(cur.dark*.06)+')';g.fillRect(0,0,W,H)
    if(!pDark){pDark=g.createRadialGradient(W/2,H*.55,Math.min(W,H)*.38,W/2,H*.55,Math.max(W,H)*.82);pDark.addColorStop(0,'rgba(5,10,18,0)');pDark.addColorStop(1,'rgba(5,10,18,1)')}
    g.globalAlpha=cur.dark*.26;g.fillStyle=pDark;g.fillRect(0,0,W,H);g.globalAlpha=1
   }
   // 3) Nebelbank: vor allem am Horizont, über den Tracks im Vordergrund fast transparent
   if(!vol&&cur.fog>.02){
    const fc=dark?'24,30,38':'226,231,235',gr=g.createLinearGradient(0,0,0,H)
    gr.addColorStop(0,'rgba('+fc+','+(cur.fog*.42)+')');gr.addColorStop(.28,'rgba('+fc+','+(cur.fog*.18)+')');gr.addColorStop(.62,'rgba('+fc+','+(cur.fog*.04)+')');gr.addColorStop(1,'rgba('+fc+',0)')
    g.fillStyle=gr;g.fillRect(0,0,W,H)
    fogPat||=g.createPattern(tint(dark?'#3a4552':'#ffffff'),'repeat')
    fogOff[0]+=vx*(8+cur.wind*1.2)*dt;fogOff[1]+=vy*3*dt
    g.save();g.beginPath();g.rect(0,0,W,H*.42);g.clip();g.globalAlpha=cur.fog*.14;g.translate(fogOff[0],fogOff[1]);g.scale(3.2,1.4);g.fillStyle=fogPat;g.fillRect(-fogOff[0]/3.2-192,-fogOff[1]/1.4-192,W/3.2+384,H/1.4+384);g.restore()
   }
   const light=dark?'235,242,250':'40,58,80'
   const cell=cur.shower>.02?1-cur.shower*.55*(.5+.5*Math.sin(time*.22)):1
   if(cur.night>.02){g.fillStyle='rgba(8,16,42,'+(cur.night*.05)+')';g.fillRect(0,0,W,H)}
   // Sterne über dem Horizont bei klarer Nacht
   // Mond mit echter Phase und Polarlicht (Kp-Index) am Himmel der geneigten Karte
   if(cur.moon>.02||cur.aurora>.02){
    const fv=map.getVerticalFieldOfView?.()??map.transform?.fov,half=((fv>3?fv*rad:fv)||.6435)/2,yh=pitch>.5?hor(pitch,half):-1
    if(cur.aurora>.02){
     const rel=((0-bear+540)%360)-180,face=Math.max(0,Math.cos(rel*rad)),base=yh>8?yh:0,hgt=yh>8?Math.min(yh*.95,H*.42):H*.3,cx=W/2+Math.sin(rel*rad)*W*.8
     g.save();g.globalCompositeOperation='lighter'
     for(let x=0;x<W;x+=5){const d=Math.abs(x-cx)/W,f=Math.max(0,1-d*1.4)*face;if(f<.02)continue
      const wv=.5+.5*Math.sin(x*.013+time*.7)*Math.sin(x*.031-time*.45+1.7),hh=hgt*(.45+.55*wv),a=cur.aurora*f*(.3+.42*wv)
      const sky=yh>8,y0=sky?base:0,y1=sky?base-hh:hh,gr=g.createLinearGradient(0,y0,0,y1)
      gr.addColorStop(0,'rgba(80,255,160,'+(a*.9).toFixed(3)+')');gr.addColorStop(.55,'rgba(60,220,150,'+(a*.5).toFixed(3)+')');gr.addColorStop(1,'rgba(170,90,255,0)')
      g.fillStyle=gr;g.fillRect(x,Math.min(y0,y1),5.5,hh)}
     g.restore()
    }
    if(cur.moon>.02&&yh>H*.08){
     const rel=((mo.az-bear+540)%360)-180
     if(Math.abs(rel)<70){
      const x=W/2+Math.tan(rel*rad)/(Math.tan(half)*W/H)*W/2,y=yh-Math.max(.12,Math.min(.85,(mo.alt+4)/40))*yh,r=Math.max(9,Math.min(W,H)*.028),k=Math.cos(2*Math.PI*mo.phase),sd=mo.phase<.5?1:-1
      g.save();g.globalAlpha=cur.moon;g.shadowColor='rgba(240,236,220,.85)';g.shadowBlur=r*1.6
      g.fillStyle='rgba(230,232,240,.14)';g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
      g.fillStyle='#f5f2e6';g.beginPath();g.arc(x,y,r,-Math.PI/2,Math.PI/2,sd<0);g.ellipse(x,y,r*Math.abs(k),r,0,Math.PI/2,-Math.PI/2,(sd===1)===(k>0));g.fill();g.restore()
     }
    }
   }
   if(!vol&&cur.stars>.02){for(const s of stars){const a=cur.stars*(.35+.45*Math.sin(time*2*s.s+s.p));if(a<=0)continue;g.fillStyle='rgba(255,255,255,'+a.toFixed(3)+')';g.fillRect(s.x*W,s.y*top*1.3,1.8*s.s,1.8*s.s)}}
   // Sonnenstrahlen durch Wolkenlücken
   if(!vol&&cur.rays>.02){const sx=W*(.5+.45*Math.sin(((o.sunAz?.()??200)-bear)*rad)),sy=-H*.15
    g.save();g.globalCompositeOperation='lighter'
    for(let i=0;i<7;i++){const an=Math.PI/2+(i-3)*.17+Math.sin(time*.07+i)*.05,len=H*1.5,wd=.05+.03*Math.sin(i*2.3)
     const gr=g.createLinearGradient(sx,sy,sx+Math.cos(an)*len,sy+Math.sin(an)*len);gr.addColorStop(0,'rgba(255,240,200,'+(cur.rays*.34*(.6+.4*Math.sin(time*.3+i)))+')');gr.addColorStop(1,'rgba(255,240,200,0)')
     g.fillStyle=gr;g.beginPath();g.moveTo(sx,sy);g.lineTo(sx+Math.cos(an-wd)*len,sy+Math.sin(an-wd)*len);g.lineTo(sx+Math.cos(an+wd)*len,sy+Math.sin(an+wd)*len);g.fill()}
    g.restore()}
   // Hitze: warmer Dunst am Horizont und flimmernde Luft
   if(cur.heat>.02){const gr=g.createLinearGradient(0,top*.6,0,H*.75);gr.addColorStop(0,'rgba(255,196,120,'+(cur.heat*.32)+')');gr.addColorStop(1,'rgba(255,196,120,0)');g.fillStyle=gr;g.fillRect(0,0,W,H)
    g.strokeStyle='rgba(255,235,200,'+(cur.heat*.16)+')';g.lineWidth=1.2
    for(let j=0;j<9;j++){const y=top+H*.05+j*H*.035;g.beginPath();for(let x=0;x<=W;x+=24){const yy=y+Math.sin(x*.025+time*2.2+j)*3;x?g.lineTo(x,yy):g.moveTo(x,yy)}g.stroke()}}
   // Schneedecke und Raureif (nur sehr dezent, damit Tracks immer scharf bleiben)
   if(cur.cover>.02){pat2||=g.createPattern(tint('#ffffff'),'repeat');g.save();g.beginPath();g.rect(0,top,W,H-top);g.clip();g.globalAlpha=cur.cover*.10;g.scale(2.4,1.6);g.fillStyle=pat2;g.fillRect(0,0,W/2.4+192,H/1.6+192);g.restore()
    g.fillStyle='rgba(245,248,252,'+(cur.cover*.04)+')';g.fillRect(0,top,W,H-top)}
   if(cur.frost>.02){g.fillStyle='rgba(185,210,240,'+(cur.frost*.04)+')';g.fillRect(0,0,W,H)
    const v=g.createRadialGradient(W/2,H/2,Math.min(W,H)*.42,W/2,H/2,Math.max(W,H)*.82);v.addColorStop(0,'rgba(230,240,255,0)');v.addColorStop(1,'rgba(230,240,255,'+(cur.frost*.18)+')');g.fillStyle=v;g.fillRect(0,0,W,H)}
   // Nässe: Glanz auf dem Boden, bei Eisregen glitzernd
   if(cur.wet>.02){const gr=g.createLinearGradient(0,top,0,H);gr.addColorStop(0,'rgba(200,215,235,'+(cur.wet*.05)+')');gr.addColorStop(.45,'rgba(200,215,235,0)');g.fillStyle=gr;g.fillRect(0,top,W,H-top)}
   if(cur.freeze>.02){g.fillStyle='rgba(170,205,240,'+(cur.freeze*.04)+')';g.fillRect(0,top,W,H-top)
    for(const q of glints){const a=Math.max(0,Math.sin(time*3+q.p*5))**8*cur.freeze;if(a<.05)continue;const x=q.x*W,y=q.y*H;g.strokeStyle='rgba(255,255,255,'+a.toFixed(2)+')';g.lineWidth=1;g.beginPath();g.moveTo(x-4,y);g.lineTo(x+4,y);g.moveTo(x,y-4);g.lineTo(x,y+4);g.stroke()}}
   // Regenbogen bei Schauern und tiefer Sonne
   if(!vol&&cur.bow>.02){const cx=W*.5,cy=top+H*.7,r0=Math.min(W,H*1.3)*.5,cols=['255,60,60','255,150,40','255,230,60','80,200,90','60,140,255','90,80,220','150,70,200']
    g.save();g.lineWidth=Math.max(3,r0*.018);cols.forEach((c,i)=>{g.strokeStyle='rgba('+c+','+(cur.bow*.22)+')';g.beginPath();g.arc(cx,cy,r0-i*g.lineWidth,Math.PI*1.05,Math.PI*1.95);g.stroke()});g.restore()}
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
   const nR=Math.round(drops.length*Math.max(cur.rain,cur.drizzle)*cell*(vol?.14:deep?.22:1)),fine=cur.drizzle>cur.rain
   if(nR>0){
    const fall=fine?650:1150,sx=vx*wpx*.85,sy=vy*wpx*.3
    for(let layer=0;layer<3;layer++){
     g.strokeStyle='rgba('+(dark?'205,220,240':vol?'92,116,146':'45,70,105')+','+(fine?.22+layer*.12:.3+layer*(vol?.1:.18))+')';g.lineWidth=fine?.6+layer*.25:.9+layer*.55;g.beginPath()
     for(let i=layer;i<nR;i+=3){const d=drops[i],v=fall*(.55+d.z*.6)
      d.y+=(v+sy)*dt/H;d.x+=sx*d.z*dt/W
      if(d.y>1){d.y-=1+R()*.1;d.x=R();const sp=splash.find(q=>q.age>=1);if(sp&&R()<.5){sp.x=R()*W;sp.y=H*(.45+R()*.55);sp.age=0}}
      if(d.x<0)d.x+=1;if(d.x>1)d.x-=1
      const x=d.x*W,y=d.y*H,len=(fine?4+5*d.z:12+20*d.z)*(1+cur.rain*.6)/v
      g.moveTo(x,y);g.lineTo(x-sx*len*d.z*.9,y-(v+sy)*len)}
     g.stroke()}
    g.strokeStyle='rgba('+(dark?'210,225,245':'60,85,115')+',.5)';g.lineWidth=.8
    for(const s of splash){if(s.age>=1)continue;s.age+=dt*4;const r=1.5+s.age*6;g.globalAlpha=(1-s.age)*.8;g.beginPath();g.ellipse(s.x,s.y,r,r*.35,0,0,7);g.stroke()}
    g.globalAlpha=1
   }
   // 6) Schnee: weiche Flocken, taumelnd, bei Sturm fast waagerecht
   const nF=Math.round(flakes.length*Math.max(cur.snow,cur.grains)*cell*(deep?.25:1)),gr2=cur.grains>cur.snow
   if(nF>0){
    const sx=vx*wpx*.9,sy=vy*wpx*.3
    for(let i=0;i<nF;i++){const f=flakes[i]
     f.y+=((gr2?160:38)+(gr2?120:60)*f.z+sy*.5)*dt/H;f.x+=(sx*f.z+Math.sin(time*1.6+f.p)*18)*dt/W
     if(f.y>1){f.y-=1;f.x=R()}if(f.y<0)f.y+=1;if(f.x<0)f.x+=1;if(f.x>1)f.x-=1
     const r=gr2?1+1.4*f.z:(2+3.8*f.z);g.globalAlpha=.45+.5*f.z;g.drawImage(flake,f.x*W-r,f.y*H-r,r*2,r*2)}
    g.globalAlpha=1
    if(cur.haze>.02){g.fillStyle='rgba(240,244,248,'+(cur.haze*.06)+')';g.fillRect(0,0,W,H*.5)}
   }
   // Hagel: schnelle Körner, die am Boden aufspringen
   const nH=Math.round(hail.length*cur.hail)
   if(nH>0){for(let i=0;i<nH;i++){const h=hail[i]
     if(!h.b){h.vy=(900+500*h.z);h.y+=h.vy*dt/H;h.x+=vx*wpx*.4*dt/W;if(h.y>h.g){h.b=1;h.vy=-h.vy*.28}}
     else{h.vy+=2600*dt;h.y+=h.vy*dt/H;if(h.y>h.g+.02){h.b=0;h.y=-R()*.3;h.x=R();h.g=.55+R()*.45}}
     const r=1.6+2.4*h.z;g.globalAlpha=.95;g.drawImage(flake,h.x*W-r,h.y*H-r,r*2,r*2)}
    g.globalAlpha=1}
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
    if(nextBolt<=0)hit()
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
  function destroy(){cancelAnimationFrame(raf);raf=0;sky?.destroy();cv.remove();on=false;map.off('move',onMove);map.off('render',onRender);cancelAnimationFrame(hold);removeEventListener('resize',onSize);if(mc)mc.style.filter=mcF}
  const onSize=()=>{pDark=null};addEventListener('resize',onSize)
  return {set,destroy,advance,release,canvas:cv,flash:()=>hit(),sky}
 }
 // Vorschau ohne Abruf: typische Lagen zum Ausprobieren.
 const P=(label,code,temp,precip,wind,gust,dir,cloud,vis,x={})=>({label,code,temp,feel:temp-(wind>20?4:1),hum:precip>0?92:60,precip,wind,gust,dir,cloud,low:Math.min(100,cloud),mid:Math.round(cloud*.7),high:Math.round(cloud*.4),vis,pressure:precip>3||gust>70?992:1014,...x})
 const PRESETS={
  clear:P('Sonnig',0,22,0,8,14,200,5,40000),rays:P('Sonne und Wolken',2,18,0,14,24,250,50,30000),night:P('Sternenklare Nacht',0,3,0,5,9,90,0,30000,{night:true}),aurora:P('Polarlicht',0,-4,0,6,10,20,5,30000,{night:true,kp:7.7}),
  overcast:P('Bedeckt',3,11,0,16,28,240,100,20000),heat:P('Hitze',0,34,0,6,12,160,0,25000),
  drizzle:P('Niesel',53,10,.3,12,20,230,100,6000),rain:P('Regen',63,9,2.4,24,41,240,100,6000),heavy:P('Starkregen',65,14,9,30,55,230,100,2500),
  showers:P('Regenschauer mit Regenbogen',81,13,2,20,42,270,70,12000),freezing:P('Eisregen',66,-1,1.5,15,28,90,100,4000),
  hail:P('Gewitter mit Hagel',96,19,10,35,85,220,100,3000),thunder:P('Gewitter',95,21,7,30,78,220,100,4000),
  storm:P('Sturm',63,8,3.5,68,108,260,95,5000),hurricane:P('Orkan',65,7,6,95,135,250,100,2000),
  snow:P('Schneefall',73,-2,1.2,18,35,40,100,2500,{snowDepth:.06}),heavysnow:P('Starker Schneefall',75,-4,2.5,20,38,30,100,800,{snowDepth:.25}),
  blizzard:P('Schneesturm',75,-6,2,62,95,20,100,300,{snowDepth:.2}),grains:P('Schneegriesel',77,-3,.4,12,20,60,100,5000),
  sleet:P('Schneeregen',63,1,1.5,20,35,300,100,3000,{snow:.4}),fog:P('Nebel',45,4,0,5,9,120,100,250),rime:P('Raureifnebel',48,-4,0,4,8,100,100,200,{snowDepth:.01})}
 function preset(k,t){const p=PRESETS[k];if(!p)return null;const X=typeof Wx==='object'?Wx:null,c=p.code,w={...p}
  w.kind=c>=95?'storm':(c>=71&&c<=77)||c===85||c===86?'snow':c>=51?'rain':c>=45?'fog':c>=2?'cloud':'clear'
  w.bft=X?X.bft(w.wind):0;w.gustBft=X?X.bft(w.gust):0;w.bftLabel=X?X.BFTL[w.bft]:'';w.compass=X?X.compass(w.dir):''
  w.gale=w.gustBft>=9||w.bft>=8;w.windy=w.gustBft>=6;w.fog=c===45||c===48||w.vis<1000;w.thunder=c>=95;w.hail=c===96||c===99
  w.drizzle=c>=51&&c<=57;w.freezing=[56,57,66,67].includes(c);w.grains=c===77;w.shower=c>=80&&c<=86;w.rime=c===48;w.heat=w.temp>=30;w.frost=w.temp<=-5&&w.kind!=='snow';w.sleet=!!w.snow&&w.kind==='rain'
  w.snowDepth=w.snowDepth||0;w.time=t??Date.now();w.preview=true;return w}
 // Mond (nach SunCalc, V. Agafonkin, BSD): Stand und Phase für Zeit und Ort. phase 0 Neumond, .5 Vollmond.
 function moon(t,lat,lon){
  const d=t/864e5-.5+2440588-2451545,e=rad*23.4397,ra=(l,b)=>Math.atan2(Math.sin(l)*Math.cos(e)-Math.tan(b)*Math.sin(e),Math.cos(l)),de=(l,b)=>Math.asin(Math.sin(b)*Math.cos(e)+Math.cos(b)*Math.sin(e)*Math.sin(l))
  const L=rad*(218.316+13.176396*d),M=rad*(134.963+13.064993*d),F=rad*(93.272+13.22935*d),l=L+rad*6.289*Math.sin(M),b=rad*5.128*Math.sin(F),dist=385001-20905*Math.cos(M)
  const mra=ra(l,b),mde=de(l,b),H=rad*(280.16+360.9856235*d)+rad*lon-mra,ph=rad*lat
  const alt=Math.asin(Math.sin(ph)*Math.sin(mde)+Math.cos(ph)*Math.cos(mde)*Math.cos(H)),az=Math.atan2(Math.sin(H),Math.cos(H)*Math.sin(ph)-Math.tan(mde)*Math.cos(ph))
  const SM=rad*(357.5291+.98560028*d),C=rad*(1.9148*Math.sin(SM)+.02*Math.sin(2*SM)+.0003*Math.sin(3*SM)),SL=SM+C+rad*102.9372+Math.PI,sra=ra(SL,0),sde=de(SL,0)
  const phi=Math.acos(Math.sin(sde)*Math.sin(mde)+Math.cos(sde)*Math.cos(mde)*Math.cos(sra-mra)),inc=Math.atan2(149598000*Math.sin(phi),dist-149598000*Math.cos(phi))
  const ang=Math.atan2(Math.cos(sde)*Math.sin(sra-mra),Math.sin(sde)*Math.cos(mde)-Math.cos(sde)*Math.sin(mde)*Math.cos(sra-mra))
  return {alt:alt/rad,az:(az/rad+180)%360,illum:(1+Math.cos(inc))/2,phase:.5+.5*inc*(ang<0?-1:1)/Math.PI}
 }
 // Polarlicht-Stärke 0…1 aus Kp und Breite: sichtbar etwa ab 66,5° − 2,2·Kp (Kp 7 ≈ Norddeutschland).
 const aurora=(kp,lat)=>kp==null?0:clamp((Math.abs(lat)-(66.5-2.2*kp))/4)
 const moonName=p=>p<.03||p>.97?'Neumond':p<.22?'Zunehmende Sichel':p<.28?'Erstes Viertel':p<.46?'Zunehmender Mond':p<.54?'Vollmond':p<.72?'Abnehmender Mond':p<.78?'Letztes Viertel':'Abnehmende Sichel'
 return {create,preset,PRESETS,moon,aurora,moonName}
})()
