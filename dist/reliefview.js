'use strict'
/* LH2GPX · Relief-Ansicht: Bedienung für alle 3D-Reliefs (Tageseite, Großansicht, Streckenlabor, kleine Vorschauen).
   Oberfläche, Spurfarbe, Licht und Überhöhung gelten für alle Reliefs auf diesem Gerät (localStorage lh2gpx-relief).
   ReliefView.mount(host,{pts,cuts,title,embed,onseek}) → {set(f),scene,dispose()}
   ReliefView.open({pts,cuts,title})  Großansicht als Dialog
   ReliefView.dress(scene)            Einstellungen auf eine Vorschau anwenden
   ReliefView.panel(host,scene,save)  nur die Einstellungen
   ReliefView.around(records,own,bounds)  andere eigene Wege im Ausschnitt, für scene.setWays
   ReliefView.tag(scene,pts)          Start, Ziel und einige Ortsnamen in eine kleine Vorschau
   Luftbilder werden erst geladen, wenn „Luftbild“ gewählt ist. Quelle steht immer dabei. */
const ReliefView=(()=>{
 const KEY='lh2gpx-relief',BASE={look:0,color:'',light:3,ex:1,iso:false,labels:true,map:true,ways:true,orbit:true}
 let prefs;try{prefs={...BASE,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{prefs={...BASE}}
 const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(prefs))}catch{}}
 const LOOKS=[['Natur','Wiesen, Fels und Schnee nach Höhe gefärbt, frei gestaltet.'],['Luftbild','Echte Bilder von oben, auf das Gelände gelegt. Dafür laden wir Bilder für diesen Ausschnitt.'],['Höhenstufen','Farbe zeigt die Höhe: grün unten, braun und weiß oben.'],['Hangneigung','Farbe zeigt, wie steil es ist: grün flach, rot sehr steil.'],['Papier','Wie eine gedruckte Wanderkarte mit Höhenlinien.']]
 const CODE=[0,4,1,2,3] // Reihenfolge in der Auswahl → Oberfläche in Scene3D
 const COLORS=[['','Verlauf','Der gelaufene Teil leuchtet grün.'],['speed','Tempo','Blau langsam, rot schnell. Grau: keine Zeit aufgezeichnet.'],['ele','Höhe','Blau tief, rot hoch. Grau: keine Höhe aufgezeichnet.'],['grade','Steigung','Blau bergab, rot bergauf.']]
 const LIGHT=[[3,'Echte Uhrzeit','Die Sonne steht wie zur Aufnahmezeit an diesem Ort. Beim Abspielen wandern die Schatten.'],[0,'Tag',''],[1,'Abend',''],[2,'Nacht','']]
 const D={play:'M8 5v14l11-7z',pause:'M8 5v14M16 5v14',tune:'M4 7h10m4 0h2M4 17h2m4 0h10M14 4v6M6 14v6',big:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',photo:'M4 7h4l2-3h4l2 3h4v13H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7Z',close:'M6 6l12 12M18 6 6 18'}
 const svg=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+D[k]+'"/></svg>'
 const n=(v,d=0)=>v.toLocaleString('de-DE',{maximumFractionDigits:d}),miles=()=>typeof cfg==='object'&&cfg.unit==='mi',unit=()=>miles()?1609.344:1000
 const far=m=>n(m/unit(),m<10*unit()?1:0)+(miles()?' mi':' km')
 const pace=v=>n(miles()?v/1.609344:v,v<10?1:0)+(miles()?' mph':' km/h')
 const safe=t=>String(t??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
 const online=()=>navigator.onLine&&(typeof cfg!=='object'||cfg.realTerrain!==false)

 /* ---------- Luftbild: Ausschnitt laden und auf das Längen-/Breitengitter des Reliefs entzerren ---------- */
 const drapes=new Map(),merc=lat=>Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI // -1…1
 const load=src=>new Promise((ok,no)=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>ok(i);i.onerror=()=>no(Error('Luftbild nicht verfügbar'));i.src=src})
 // Jenseits der Landesgrenze liefert der Dienst Weiß. Dann lieber das Satellitenbild für den ganzen Ausschnitt.
 function blank(src){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(src,0,0,64,64);const d=g.getImageData(0,0,64,64).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>252&&d[i+1]>252&&d[i+2]>252)n++;return n>20}
 function drape(geo,size){
  const [N,W]=geo(-1,-1),[S,E]=geo(1,1),key=[N,W,S,E].map(v=>v.toFixed(5)).join()+size;if(drapes.has(key))return drapes.get(key)
  const job=(async()=>{
   if(Math.abs(N)>84||Math.abs(S)>84||W<-180||E>180)throw Error('Kein Luftbild für diesen Ausschnitt')
   const y0=merc(N),y1=merc(S),R=20037508.342789,ni=typeof Region3D==='object'&&Region3D.bounds?.('ni-dop20'),wide=(E-W)*111.32*Math.cos(N*Math.PI/180)
   const src=document.createElement('canvas');src.width=src.height=size;const g=src.getContext('2d');let from
   const fine=ni&&W>=ni[0]&&S>=ni[1]&&E<=ni[2]&&N<=ni[3]&&wide<25
   if(fine)try{g.drawImage(await load('https://opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ni_dop20&STYLES=&CRS=EPSG:3857&BBOX='+[W/180*R,y1*R,E/180*R,y0*R].map(v=>v.toFixed(2)).join()+'&WIDTH='+size+'&HEIGHT='+size+'&FORMAT=image/jpeg'),0,0,size,size);if(blank(src))g.clearRect(0,0,size,size);else from='Luftbild © LGLN ('+new Date().getFullYear()+'), CC BY 4.0'}catch(e){console.warn(e)}
   if(!from){
    const z=Math.max(1,Math.min(13,Math.ceil(Math.log2(size/256*360/(E-W)))-1)),k=2**z,X=l=>(l+180)/360*k,Y=y=>(1-y)/2*k,x0=X(W),x1=X(E),t0=Y(y0),t1=Y(y1),jobs=[]
    for(let x=Math.floor(x0);x<=Math.floor(x1);x++)for(let y=Math.floor(t0);y<=Math.floor(t1);y++)jobs.push(load('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/'+z+'/'+y+'/'+x+'.jpg').then(i=>g.drawImage(i,(x-x0)/(x1-x0)*size,(y-t0)/(t1-t0)*size,size/(x1-x0)+.5,size/(t1-t0)+.5)))
    await Promise.all(jobs);g.globalCompositeOperation='lighter';g.globalAlpha=.75;g.drawImage(src,0,0);from='Satellitenbild © EOX, Sentinel-2 cloudless 2016, CC BY 4.0'
   }
   const out=document.createElement('canvas');out.width=out.height=size;const o=out.getContext('2d'),step=8
   for(let j=0;j<size;j+=step){const at=v=>(y0-merc(N+(S-N)*v/size))/(y0-y1)*size,a=at(j),b=at(j+step);o.drawImage(src,0,a,size,Math.max(.01,b-a),0,j,size,step)}
   return {img:out,from}
  })()
  job.catch(()=>drapes.delete(key));if(drapes.size>3)drapes.delete(drapes.keys().next().value);drapes.set(key,job);return job
 }

 /* Einstellungen anwenden. Rückruf note(text) meldet Quelle oder Fehler des Luftbilds. */
 function exFor(sc){return prefs.ex==='true'?sc.info?.tru||1:prefs.ex}
 function dress(sc,note=()=>{},size=1024){
  if(!sc||sc.kind!=='webgl')return
  const code=CODE[prefs.look]??0,real=sc.real||code!==2;sc.setLook(real?code:0);sc.setColor(prefs.color);sc.setLight(prefs.light);sc.setContours(prefs.iso);sc.setInk?.(prefs.map);sc.setScale(exFor(sc))
  if(code!==4){sc.drapeKey='';sc.setDrape(null);note('');return}
  if(!sc.geo||!online()){note('Luftbild braucht eine Internetverbindung und echtes Gelände in den Einstellungen.');return}
  if(sc.drapeKey==='on')return
  const T=typeof Tier==='object'?Tier.level():2,my=sc.drapeKey='on';note('Luftbild wird geladen …')
  drape(sc.geo,T<1?512:T<2?Math.min(1024,size):size).then(d=>{if(sc.drapeKey!==my||!sc.canvas.isConnected)return;sc.setDrape(d.img);note(d.from)}).catch(()=>{if(sc.drapeKey===my){sc.drapeKey='';note('Für diesen Ausschnitt ist gerade kein Luftbild verfügbar.')}})
 }

 /* ---------- Einstellungen ---------- */
 let uid=0
 function panel(host,get,change,o={}){
  const id='rv'+(++uid),chips=(name,k,list,cur)=>'<fieldset class="rv-set"><legend>'+name+'</legend><div class="rv-chips">'+list.map(([v,t])=>'<label><input type="radio" name="'+id+k+'" data-rv="'+k+'" value="'+v+'"'+(String(v)===String(cur)?' checked':'')+'><span>'+t+'</span></label>').join('')+'</div><small data-hint="'+k+'"></small></fieldset>'
  const tick=(k,t)=>'<label class="rv-tick"><input type="checkbox" data-rv="'+k+'"'+(prefs[k]?' checked':'')+'><span>'+t+'</span></label>'
  host.innerHTML=chips('Oberfläche','look',LOOKS.map((l,i)=>[i,l[0]]),prefs.look)+chips('Farbe der Spur','color',COLORS,prefs.color)+chips('Licht','light',LIGHT,prefs.light)+
   '<div class="rv-set"><label for="'+id+'ex">Überhöhung <output></output></label><div class="rv-ex"><input id="'+id+'ex" type="range" min="-2.3" max="1.6" step="0.05"><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-true>Naturgetreu</button></div><small>Macht Berge deutlicher, als sie sind. „Naturgetreu“ zeigt das echte Verhältnis.</small></div>'+
   '<div class="rv-ticks">'+tick('iso','Höhenlinien betonen')+tick('labels','Start, Ziel und Kilometer')+tick('map','Orte, Gewässer und Grenzen')+(o.ways?tick('ways','Meine anderen Wege hier'):'')+tick('orbit','Langsam drehen')+'</div>'
  const range=host.querySelector('[type=range]'),out=host.querySelector('output'),real=host.querySelector('[data-true]')
  function sync(){
   const sc=get(),tru=sc?.real&&sc.info?.tru,ex=sc?exFor(sc):1
   range.value=Math.log2(ex);const f=tru?ex/tru:0;out.textContent=tru?(Math.abs(f-1)<.04?'naturgetreu':n(f,f<10?1:0)+'-fach'):'×'+n(ex,1);range.setAttribute('aria-valuetext',out.textContent)
   real.disabled=!tru;real.setAttribute('aria-pressed',prefs.ex==='true')
   for(const i of host.querySelectorAll('[data-rv=color]'))i.disabled=!!i.value&&!(sc&&sc.scaleOf(i.value))
   for(const i of host.querySelectorAll('[data-rv=look]'))i.disabled=i.value==='3'&&!sc?.real||i.value==='1'&&!sc?.geo
   host.querySelector('[data-hint=look]').textContent=LOOKS[prefs.look][1];host.querySelector('[data-hint=color]').textContent=(COLORS.find(c=>c[0]===prefs.color)||COLORS[0])[2]
   host.querySelector('[data-hint=light]').textContent=prefs.light===3&&sc&&!sc.timed?'Für diesen Weg fehlen Uhrzeiten oder er dauert mehrere Tage. Deshalb scheint die Sonne wie am Tag.':LIGHT.find(l=>l[0]===prefs.light)?.[2]||''
  }
  host.oninput=e=>{const k=e.target.dataset.rv;if(e.target===range)prefs.ex=2**range.value;else if(!k)return;else prefs[k]=e.target.type==='checkbox'?e.target.checked:k==='color'?e.target.value:+e.target.value;store();sync();change(k||'ex')}
  real.onclick=()=>{prefs.ex=prefs.ex==='true'?1:'true';store();sync();change('ex')}
  sync();return {sync}
 }

 /* Schilder über der Spur: list = [{v: Anteil der Strecke, text, c: Klasse, rank}]. Dazu Orte, Gewässer und Gipfel aus sc.info.names, sobald das echte Gelände da ist.
    o.free: Elemente, die kein Schild verdeckt · o.max: höchstens so viele Namen · o.least: ab welchem Rang. Liefert die Funktion, die sie je Bild setzt. */
 function signs(host,sc,list,o={}){
  host.replaceChildren();let S=[],from=null,rects=[],tick=0
  const make=s=>{const e=document.createElement('span');e.className='rv-sign off '+s.c;if(s.name)e.translate=false;e.textContent=s.text;host.append(e);return {...s,e}},own=list.map(make)
  function gather(){
   from=sc.info.names;for(const s of S)if(s.name)s.e.remove()
   const near=(sc.info.names||[]).filter(f=>f.rank>=(o.least||0)).slice(0,o.max||99).map(f=>make({...f,name:true,c:['geo',f.c].join(' '),text:f.c==='peak'?'▲ '+f.text+(f.h!=null?' '+n(f.h)+' m':''):f.text}))
   S=[...own,...near].sort((a,b)=>b.rank-a.rank)
  }
  gather()
  return ()=>{
   host.hidden=!prefs.labels&&!prefs.map;if(host.hidden||!sc.cam)return;if(from!==sc.info.names)gather()
   if(o.free&&tick++%40===0){const b=host.getBoundingClientRect();rects=o.free.filter(e=>e?.isConnected&&!e.hidden).map(e=>{const r=e.getBoundingClientRect();return [r.left-b.left-3,r.top-b.top-3,r.right-b.left+3,r.bottom-b.top+3]})}
   const used=[],W=sc.cam.w,K=sc.cam.h-(o.max?6:30)
   for(const s of S){
    if(!(s.name?prefs.map:prefs.labels)){s.e.classList.add('off');continue}
    const a=s.name?[s.x,sc.ground(s.x,s.z),s.z]:sc.at(s.v),p=sc.project(a[0],a[1]+(s.rank===3?.05:.02),a[2]),w=s.w||=s.e.offsetWidth,l=p&&p.x-w/2,t=p&&p.y-30
    const bad=!p||p.hidden&&s.rank!==3||l<0||l+w>W||p.y<24||p.y>K||used.some(u=>Math.abs(u[0]-p.x)<(u[2]+w)/2+4&&Math.abs(u[1]-p.y)<24)||rects.some(r=>l<r[2]&&l+w>r[0]&&t<r[3]&&t+24>r[1])
    s.e.classList.toggle('off',!!bad);if(!bad){used.push([p.x,p.y,w]);s.at=[l,t];s.e.style.transform='translate('+l.toFixed(1)+'px,'+t.toFixed(1)+'px)'}}
  }
 }
 // Start und Ziel als Schilder. Liegen beide beieinander, wird es eines.
 function tips(sc,pts){const total=sc.info.vals?.d.at(-1)||0;if(!total)return [];const near=C2(pts)<Math.max(60,total*.02);return near?[{v:0,text:'Start & Ziel',c:'s',rank:3}]:[{v:0,text:'Start',c:'s',rank:3},{v:1,text:'Ziel',c:'z',rank:3}]}
 // Kleine Vorschau: Start, Ziel und höchstens vier Namen
 function tag(sc,pts,free=[]){
  if(sc?.kind!=='webgl')return;const box=sc.canvas.parentElement;box.querySelector('.rv-labels')?.remove()
  const e=document.createElement('div');e.className='rv-labels rv-mini';e.setAttribute('aria-hidden','true');box.append(e);sc.onframe=signs(e,sc,tips(sc,pts),{max:4,least:1.2,free});sc.redraw()
 }
 // Sichtbare Schilder ins Bild übernehmen
 function print(g,host,k){
  g.save();g.scale(k,k);g.textBaseline='middle';g.textAlign='center'
  for(const e of host.querySelectorAll('.rv-sign:not(.off)')){const m=/translate\(([-\d.]+)px, ?([-\d.]+)px/.exec(e.style.transform);if(!m)continue;const S=getComputedStyle(e),x=+m[1],y=+m[2],w=e.offsetWidth,h=e.offsetHeight
   g.font=S.fontStyle+' '+S.fontWeight+' '+S.fontSize+' DM,system-ui,sans-serif'
   if(e.classList.contains('geo')){g.lineWidth=3;g.lineJoin='round';g.strokeStyle='#07141dcc';g.strokeText(e.textContent,x+w/2,y+h/2)}else{g.fillStyle=S.backgroundColor;g.beginPath();g.roundRect(x,y,w,h,9);g.fill()}
   g.fillStyle=S.color;g.fillText(e.textContent,x+w/2,y+h/2)}
  g.restore()
 }
 /* Bild der aktuellen Ansicht mit Titel und Quelle speichern */
 function photograph(sc,title,note,host){
  const s=sc.snapshot();if(!s)return;const w=Math.max(1200,s.width),h=Math.round(w*s.height/s.width),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d'),k=w/1200,b=g.createRadialGradient(w/2,0,0,w/2,h*.3,w*.8)
  b.addColorStop(0,'#1f4a5a');b.addColorStop(1,'#0a1a26');g.fillStyle=b;g.fillRect(0,0,w,h);g.drawImage(s,0,0,w,h);if(host&&!host.hidden)print(g,host,w/sc.cam.w);g.fillStyle='#fff';g.font='700 '+34*k+'px DM,system-ui,sans-serif';g.fillText(title||'LH2GPX',36*k,58*k,w-72*k);g.font=18*k+'px DM,system-ui,sans-serif';g.fillStyle='#d6e6ea';g.fillText('LH2GPX · '+note+(sc.real?' · Höhen: Mapzen Terrain, LGLN'+(sc.info.osm?' · Karte © OpenStreetMap':''):''),36*k,h-28*k,w-72*k)
  c.toBlob(x=>{if(!x)return;const a=document.createElement('a');a.href=URL.createObjectURL(x);a.download='LH2GPX-3D.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3e4)},'image/png')
 }

 /* ---------- Ansicht ---------- */
 function mount(host,o){
  host.classList.add('rv');host.classList.toggle('rv--embed',!!o.embed)
  host.innerHTML='<div class="rv-stage viewport relief-card"><div class="relief"><canvas tabindex="0" role="application" aria-label="3D-Relief '+safe(o.title)+'. Ziehen dreht, Pfeiltasten drehen und neigen, Plus und Minus zoomen."></canvas></div><div class="rv-labels" aria-hidden="true"></div><div class="rv-tip" hidden aria-hidden="true"></div>'+
   '<button type="button" class="rv-north" aria-label="Ansicht zurücksetzen, Norden oben" title="Zurücksetzen"><i>N</i></button>'+
   '<div class="rv-info"><span data-ground>Gelände wird vorbereitet …</span><span data-wx hidden></span><span data-sun hidden></span><span data-ways hidden></span><span data-key hidden></span></div></div>'+
   '<div class="rv-bar"><button type="button" class="ui-btn ui-btn--primary ui-btn--icon icon" data-do="play" aria-label="Strecke abfahren">'+svg('play')+'</button><input type="range" class="rv-seek" min="0" max="1000" value="1000" aria-label="Stelle auf der Strecke"><button type="button" class="ui-btn ui-btn--secondary" data-do="tune" aria-label="Ansicht einstellen" aria-expanded="false">'+svg('tune')+'<span>Ansicht</span></button><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon icon" data-do="photo" aria-label="Bild speichern" title="Bild speichern">'+svg('photo')+'</button>'+(o.embed?'<button type="button" class="ui-btn ui-btn--secondary ui-btn--icon icon" data-do="big" aria-label="Großansicht" title="Großansicht">'+svg('big')+'</button>':'')+'</div>'+
   '<output class="rv-now"></output><div class="rv-panel" hidden></div>'
  const q=s=>host.querySelector(s),cv=q('canvas'),seek=q('.rv-seek'),now=q('.rv-now'),tip=q('.rv-tip'),labels=q('.rv-labels'),pan=q('.rv-panel'),key=q('[data-key]'),ground=q('[data-ground]')
  const sc=Scene3D.mount(cv,o.pts,{interactive:true,embed:o.embed,cuts:o.cuts,key:o.pts,light:prefs.light,orbit:prefs.orbit,detail:128,dem:online})
  if(!sc){host.hidden=true;return null}
  let f=1,stop=null,photo='',setup=null,dead=false
  const V=sc.info.vals,total=V?.d.at(-1)||0,plain=sc.kind!=='webgl'
  for(const b of ['tune','photo'])if(plain)q('[data-do='+b+']').hidden=true
  if(plain){q('.rv-north').hidden=true;ground.textContent='Einfache Darstellung ohne 3D'}
  // Werte an der Stelle f (Anteil der Strecke)
  function at(v){const T=v*total,d=V.d;let a=0,b=d.length-1;while(b-a>1){const m=(a+b)>>1;d[m]<=T?a=m:b=m}
   const u=Math.min(1,Math.max(0,(T-d[a])/((d[b]-d[a])||1))),i=u>.5?b:a,A=o.pts[sc.info.src[a]],B=o.pts[sc.info.src[b]],t=A[2]!=null&&B[2]!=null&&!sc.info.breaks.has(b)?A[2]+(B[2]-A[2])*u:(u>.5?B:A)[2]
   return {m:T,i,src:sc.info.src[i],t,ele:V.ele[i],speed:V.speed[i],grade:V.grade[i]}}
  const words=p=>[far(p.m),p.t!=null&&typeof clock==='function'?clock(p.t).replace(/ \S+$/,''):'',p.ele!=null?n(p.ele)+' m':'',p.speed!=null?pace(p.speed):''].filter(Boolean)
  function show(v,by){f=Math.min(1,Math.max(0,v));sc.setProgress(f);const p=at(f),t=words(p).join(' · ');now.textContent=t;seek.value=Math.round(f*1000);seek.setAttribute('aria-valuetext',t);seek.style.setProperty('--p',f);sunny();if(by!=='out')o.onseek?.({...p,f})}
  function halt(){stop?.();stop=null;const b=q('[data-do=play]');b.innerHTML=svg('play');b.setAttribute('aria-label','Strecke abfahren')}
  function play(){if(stop)return halt();if(f>=.999)show(0);const b=q('[data-do=play]');b.innerHTML=svg('pause');b.setAttribute('aria-label','Anhalten');const s=Math.min(45,Math.max(14,sc.info.path.length/25));stop=Motion.loop(dt=>{if(dead||!host.isConnected){halt();return false}show(f+dt/1000/s);if(f>=1){halt();return false}})}
  seek.oninput=()=>{halt();show(seek.value/1000)}

  /* Beschriftung: Start, Ziel, höchster Punkt und runde Kilometer. Verdeckte Schilder verschwinden, enge weichen aus. */
  const list=[];if(!plain&&total){
   const add=(v,text,c,rank)=>list.push({v,text,c,rank})
   list.push(...tips(sc,o.pts))
   let hi=-1;V.ele.forEach((e,i)=>{if(e!=null&&(hi<0||e>V.ele[hi]))hi=i});if(hi>=0&&sc.info.hasEle)add(V.d[hi]/total,'▲ '+n(V.ele[hi])+' m','top',2)
   const step=[.5,1,2,5,10,20,50,100,200,500,1000,2000].find(k=>total/unit()/k<=5.5)||5000;for(let k=step;k*unit()<total*.97;k+=step)add(k*unit()/total,n(k,1)+(miles()?' mi':' km'),'km',1)
  }
  const pin=signs(labels,sc,list,{free:[q('.rv-north'),q('.rv-info')]})
  let sunText='';const sunE=q('[data-sun]');function sunny(){const s=sc.sun,t=!s?'':s.alt>=0?'Sonne '+Math.max(1,Math.round(s.alt))+'° hoch':s.alt>-6?'Dämmerung':'Nacht';if(t===sunText)return;sunText=t;sunE.hidden=!t;sunE.textContent=t}
  sc.onframe=()=>{if(sc.cam)q('.rv-north i').style.transform='rotate('+sc.cam.ang+'rad)';pin()}
  function legend(){
   const c=prefs.color&&sc.scaleOf(prefs.color),fmt={speed:pace,ele:v=>n(v)+' m',grade:v=>n(v)+' %'}[prefs.color];key.hidden=!c;if(c)key.innerHTML='<small>'+fmt(c.lo)+'</small><i class="rv-ramp"></i><small>'+fmt(c.hi)+'</small>'
   ground.textContent=(sc.real?(sc.info.regional?'Amtliches Gelände':'Echtes Gelände')+(sc.info.lo!=null?' '+n(sc.info.lo)+' bis '+n(sc.info.hi)+' m':'')+(sc.info.osm?' · Karte © OpenStreetMap':''):plain?'Einfache Darstellung ohne 3D':'Gelände frei gestaltet')+(photo?' · '+photo:'')
  }
  // Andere eigene Wege im Ausschnitt: einmal suchen, dann nur noch ein- und ausblenden.
  let around=null,shown=null
  function others(){
   if(!o.others||plain||!sc.geo)return;const want=!!prefs.ways;if(want===shown)return;shown=want
   if(!want){sc.setWays(null);q('[data-ways]').hidden=true;return}
   const put=()=>{if(dead||shown!==true)return;const [N,W]=sc.geo(-1,-1),[S,E]=sc.geo(1,1);around??=o.others({N,W,S,E});sc.setWays(around);const e=q('[data-ways]');e.hidden=!around.length;e.textContent=around.length===1?'1 weiterer Weg':n(around.length)+' weitere Wege'}
   typeof requestIdleCallback==='function'?requestIdleCallback(put,{timeout:900}):setTimeout(put,200)
  }
  const paint=()=>{dress(sc,t=>{photo=t;legend()},o.embed?1024:2048);sc.setOrbit(prefs.orbit&&!stop);legend();sunny();others();setup?.sync()}
  sc.onReal=()=>{if(!dead)paint()}
  q('.rv-north').onclick=()=>{sc.reset();sc.redraw()}
  // Zeigen und Antippen: Werte an der nächsten Stelle der Spur
  let down=null
  cv.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY]})
  cv.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||e.buttons||plain)return;const k=sc.nearest(e.clientX,e.clientY);tip.hidden=!k;if(k){tip.textContent=words(at(k.f)).join(' · ');const b=cv.getBoundingClientRect();tip.style.transform='translate('+Math.min(b.width-90,Math.max(90,e.clientX-b.left))+'px,'+Math.max(34,e.clientY-b.top-12)+'px) translate(-50%,-100%)'}})
  cv.addEventListener('pointerleave',()=>{tip.hidden=true})
  cv.addEventListener('click',e=>{if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])>6)return;const k=sc.nearest(e.clientX,e.clientY);if(k){halt();show(k.f)}})
  host.onclick=e=>{const b=e.target.closest('[data-do]'),k=b?.dataset.do;if(k==='play')play();else if(k==='big')open(o);else if(k==='photo')shot();else if(k==='tune'){pan.hidden=!pan.hidden;b.setAttribute('aria-expanded',!pan.hidden);if(!pan.hidden&&!setup)setup=panel(pan,()=>sc,()=>paint(),{ways:!!o.others})}}
  const shot=()=>photograph(sc,o.title,ground.textContent,labels)
  if(o.embed)listeners.add(paint)
  paint();show(1,'out')
  const mid=o.pts[Math.floor(o.pts.length/2)]
  if(typeof Wx==='object'&&cfg.weather3d!==false&&Wx.allowed()&&mid?.[2]!=null)Wx.at(mid[0],mid[1],mid[2]).then(w=>{if(dead)return;sc.setWeather(w);const e=q('[data-wx]');e.hidden=false;e.textContent=Wx.chip(w)}).catch(()=>{})
  // Stelle von außen setzen: Anteil der Strecke oder Index in pts
  return {scene:sc,set:v=>{halt();show(v,'out')},index:i=>{halt();show(sc.fraction(i),'out')},paint,dispose(){dead=true;listeners.delete(paint);halt();sc.dispose()}}
 }
 function C2(p){const a=p[0],b=p.at(-1);return 111320*Math.hypot(b[0]-a[0],(b[1]-a[1])*Math.cos(a[0]*Math.PI/180))}
 function open(o){
  const d=document.createElement('dialog');d.className='rv-full';d.setAttribute('aria-label','3D-Relief '+(o.title||''))
  d.innerHTML='<div class="rv-top"><b>'+safe(o.title)+'</b><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon icon" aria-label="Großansicht schließen">'+svg('close')+'</button></div><div class="rv-host"></div>'
  document.body.append(d);d.showModal();const v=mount(d.querySelector('.rv-host'),{...o,embed:false});d.querySelector('.rv-top button').onclick=()=>d.close()
  if(v&&innerWidth>900)d.querySelector('[data-do=tune]').click()
  d.addEventListener('close',()=>{v?.dispose();d.remove();for(const l of [...listeners])l()})
 }
 // Nach der Großansicht übernehmen offene Ansichten die neuen Einstellungen.
 const listeners=new Set()
 /* Alle Wege aus list ohne own, die durch den Ausschnitt führen: nur die Stücke darin, null trennt sie. */
 function around(list,own,{N,W,S,E}){
  const skip=new Set(own.map(r=>r.id??r)),out=[]
  for(const r of list){if(r.kind!=='track'||skip.has(r.id??r)||!(r.pts?.length>1))continue
   const l=[];let near=false,last=null;for(const p of r.pts){const on=p[0]<=N&&p[0]>=S&&p[1]>=W&&p[1]<=E;if(on||near){if(!near&&last)l.push(last);if(last&&Engine.gap(last,p))l.push(null);l.push(p);if(!on)l.push(null)}near=on;last=p}
   if(l.filter(Boolean).length>1&&out.push(l)>=3000)break}
  return out
 }
 /* Mehrere Aufzeichnungen zu einer Spur verbinden, mit Schnitten zwischen den Teilen und an GPS-Lücken. */
 function join(tracks){const pts=[],cuts=new Set();for(const r of tracks){r.pts.forEach((p,i)=>{if(!i?pts.length:Engine.gap(r.pts[i-1],p))cuts.add(pts.length);pts.push(p)})}return {pts,cuts}}
 return {mount,open,dress,panel,around,signs,tag,photograph,join,drape,listeners,save:store,get prefs(){return prefs}}
})()
