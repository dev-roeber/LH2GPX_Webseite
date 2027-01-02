'use strict'
/* LH2GPX · 3D-Streckenlabor. Nutzt dieselbe Engine (Scene3D) wie alle 3D-Ansichten der Seite.
   Eigene Strecken: aus der Karte („3D“ im Player) oder als GPX-Datei; Gelände aus echten Höhenkacheln,
   wenn erlaubt (Einstellung „Echtes Gelände in 3D-Ansichten“). Beispieltouren: fiktives Alpengelände. */
;(()=>{
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const P={clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',home:'M3 11l9-7 9 7v10H3zM9 21v-6h6v6',map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17',calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',chart:'M3 21v-8h4v8zM10 21V8h4v13zM17 21V3h4v18Z',more:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12h.6m4 0h.6m4 0h.6',cube:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10',globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',moon:'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z',auto:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 3v18',dusk:'M3 18h18M6 14a6 6 0 0 1 12 0M12 4v3M4.2 8.2l2 2M19.8 8.2l-2 2',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',plus:'M4 12h16M12 4v16',minus:'M5 12h14',reset:'M4 4v6h6M4 10a8 8 0 1 1 1 7',mountain:'M2 20 9 7l4 6 3-4 6 11ZM7.5 11l1.5 1.5L11 10',play:'M6 3v18l15-9Z',pause:'M7 4v16m10-16v16',target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v5m0 12h0v5M1 12h5m12 0h5',photo:'M4 7h4l2-3h4l2 3h4v13H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',close:'M5 5l14 14M5 19 19 5',cloud:'M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18Z'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+P[k]+'"/></svg>'
all('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)))
const {sin,cos,hypot,floor,max,min,abs,round,PI}=Math,clamp=(n,a,b)=>max(a,min(n,b))
const fmt=(n,d=1)=>n.toLocaleString('de-DE',{maximumFractionDigits:d,minimumFractionDigits:d?1:0})
const root=document.documentElement,still=()=>Motion.still()

/* ---------- Design wie die Hauptseite ---------- */
const themes=['system','light','dark'],tIcons={system:'auto',light:'sun',dark:'moon'}
let theme=localStorage.getItem('lh2gpx-theme')||'system'
function paintTheme(){root.dataset.theme=theme;$('#themeToggle').innerHTML=icon(tIcons[theme]);$('#themeToggle').title='Design: '+{system:'System',light:'Hell',dark:'Dunkel'}[theme]+' · wechseln'}
$('#themeToggle').onclick=()=>{theme=themes[(themes.indexOf(theme)+1)%3];try{localStorage.setItem('lh2gpx-theme',theme)}catch{}paintTheme()}
paintTheme()
const nav=$('nav'),ink=$('.nav-ink')
function moveInk(){const a=$('nav a.active');if(!a)return;const n=nav.getBoundingClientRect(),b=a.getBoundingClientRect();ink.style.width=b.width+'px';ink.style.transform='translateX('+(b.left-n.left)+'px)'}
new ResizeObserver(moveInk).observe(nav)
addEventListener('scroll',()=>root.classList.toggle('scrolled',scrollY>4),{passive:true})
const allowDEM=()=>{try{return localStorage.getItem('lh2gpx-real-terrain')!=='0'&&navigator.onLine}catch{return false}}

/* ---------- Fiktives Alpengelände für Beispieltouren ---------- */
let seed=9753
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const DN=256,noiseT=Float32Array.from({length:65536},rand)
function smooth(x,z){let i=floor(x),j=floor(z),a=x-i,b=z-j;a*=a*(3-2*a);b*=b*(3-2*b);const n=(p,q)=>noiseT[(p&255)+(q&255)*256];return (1-b)*((1-a)*n(i,j)+a*n(i+1,j))+b*((1-a)*n(i,j+1)+a*n(i+1,j+1))}
let demo=null
function demoTerrain(){
 if(demo)return demo
 const H=new Float32Array(DN*DN);let hi=0
 for(let k=0;k<H.length;k++){
  const x=k%DN*2/(DN-1)-1,z=floor(k/DN)*2/(DN-1)-1,peak=(px,pz,s)=>max(0,1-hypot(x-px,z-pz)/s)
  const ridge=max(.92*peak(.23,-.68,.78),.7*peak(-.52,-.72,.69),.65*peak(.8,-.35,.67),.45*peak(-.85,.04,.48),.32*peak(.82,.5,.5),.23*peak(-.64,.8,.44))
  let m=0;for(let f=3;f<250;f*=2)m+=(.6-abs(smooth(x*f+43,z*f+15)-.5)*2)*(.29/(f**.8))
  const lake=hypot((x+.22+.05*sin(10*z))/.33,(z-.14)/.42)
  H[k]=max(0,.082+ridge*(.8+1.3*m)+m*(.51+ridge)-.24*max(0,1-lake*.72));hi=max(hi,H[k])
 }
 for(let k=0;k<H.length;k++)H[k]/=hi
 demo={H,at:(x,z)=>H[clamp(round((x+1)*(DN-1)/2),0,DN-1)+DN*clamp(round((z+1)*(DN-1)/2),0,DN-1)]}
 return demo
}
const tours=[
 ['Grünsee-Runde',12.4,642,[[-.24,.64],[-.48,.57],[-.63,.19],[-.57,-.19],[-.38,-.34],[-.05,-.27],[.22,-.12],[.37,.13],[.28,.39],[.03,.59],[-.24,.64]],['Start','Seeufer','Passhöhe','Ziel'],[0,.28,.61,1]],
 ['Am Gipfelgrat',8.6,935,[[-.68,.61],[-.61,.39],[-.72,.12],[-.57,-.21],[-.38,-.44],[-.22,-.48],[-.06,-.62],[.03,-.53],[.22,-.68]],['Hütte','Wald','Grat','Gipfel'],[0,.3,.7,1]],
 ['Durch das Tal',6.2,218,[[-.76,.7],[-.35,.73],[.05,.64],[.36,.41],[.58,.2],[.4,.03],[.56,-.1],[.71,-.25]],['Brücke','Wiese','Bach','Alm'],[0,.3,.65,1]]
]
function demoPath(knots){const out=[]
 for(let i=0;i<=500;i++){const q=i/500*(knots.length-1),k=min(knots.length-2,floor(q)),f=q-k
  const [x,z]=[0,1].map(j=>knots[k][j]*(1-f)+knots[k+1][j]*f+.019*sin(i*.27+j*7)*sin(PI*f));out.push([x,z,null])}
 return out}

/* ---------- GPX ---------- */
function parseGPX(xml){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Diese Datei enthält nicht unterstützte XML-Deklarationen.')
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 if(doc.documentElement.localName!=='gpx'||doc.getElementsByTagName('parsererror').length)throw Error('Die Datei ist kein lesbares GPX-Dokument.')
 const segs=[...doc.getElementsByTagNameNS('*','trkseg')];if(!segs.length)segs.push(...doc.getElementsByTagNameNS('*','rte'))
 const pts=[],dist=[];let total=0,up=0,last=null,missing=false
 const rad=PI/180
 for(const seg of segs){let prev=null
  for(const p of seg.children){
   if(!['rtept','trkpt'].includes(p.localName))continue
   const lat=Number(p.getAttribute('lat')?.trim()||NaN),lon=Number(p.getAttribute('lon')?.trim()||NaN)
   if(!(abs(lat)<=90&&abs(lon)<=180))throw Error('Mindestens ein Wegpunkt hat ungültige Koordinaten.')
   let ele=Number([...p.children].find(c=>c.localName==='ele')?.textContent.trim()||NaN);if(!Number.isFinite(ele)||abs(ele)>20000){ele=null;missing=true}
   const t=Date.parse([...p.children].find(c=>c.localName==='time')?.textContent.trim()||'')
   if(last){const a=sin((lat-last[0])*rad/2)**2+cos(lat*rad)*cos(last[0]*rad)*sin((lon-last[1])*rad/2)**2;if(prev)total+=12742000*Math.asin(min(1,Math.sqrt(a)))}
   if(prev&&ele!=null&&prev[3]!=null)up+=max(0,ele-prev[3])
   const q=[lat,lon,isFinite(t)?t:null,ele];pts.push(q);dist.push(total);prev=last=q
  }}
 if(pts.length<2||!total)throw Error('Keine Strecke gefunden. Wähle eine GPX-Datei mit Track oder Route.')
 return {pts,dist,km:total/1000,up:missing&&!pts.some(p=>p[3]!=null)?null:round(up),count:pts.length,missing}
}

/* ---------- Zustand ---------- */
let sel=0,scene=null,local=null,pct=0,playing=false,rate=1,follow=false,orbit=!still(),light=0,iso=false,profile=[],speeds=null,grades=[],series='ele',totalKm=0,stopsAt=[],names=[],playRaf=null,pin=null,touched=false
const lightNames=['Tag','Abend','Nacht','Uhrzeit'],lightIcons=['sun','dusk','moon','clock']
const stage=$('.lab-stage'),legendDemo='Die Beispiele zeigen erfundene Landschaften. Für deine Wege laden wir echte Geländehöhen.'
function freshCanvas(){const old=$('#relief'),c=old.cloneNode();old.replaceWith(c);return c}
/* Oberfläche, Spurfarbe, Licht und Überhöhung wie in allen Reliefs (reliefview.js) */
let look=null
function dress(){ReliefView.dress(scene,t=>{$('#lookNote').textContent=t},2048);light=ReliefView.prefs.light;iso=ReliefView.prefs.iso;paintLight();$('#iso').setAttribute('aria-pressed',iso);look?.sync();others()}
// Eigene Wege in derselben Gegend, einmal je Szene
let myWays=[],waysFor=null
function others(){const on=sel===3&&local?.recs&&ReliefView.prefs.ways&&scene?.geo;if(!on){if(waysFor)waysFor.setWays?.(null);waysFor=null;return}if(waysFor===scene)return;waysFor=scene;const [N,W]=scene.geo(-1,-1),[S,E]=scene.geo(1,1);scene.setWays(ReliefView.around(myWays,local.recs,{N,W,S,E}))}
function paintLight(){$('#light').innerHTML=icon(lightIcons[light])+lightNames[light]}
function applyState(){if(!scene)return;scene.setOrbit(orbit);scene.setLight(light);scene.setFollow(follow);dress();scene.setProgress(pct);scene.onframe=()=>pin?.()}
// Höhenprofil (300 Werte über die Distanz)
function resampleBy(dist,vals,n=300){const out=[],T=dist.at(-1)||1;let k=0
 for(let i=0;i<n;i++){const d=T*i/(n-1);while(k<dist.length-2&&dist[k+1]<d)k++;const a=vals[k],b=vals[k+1],f=clamp((d-dist[k])/((dist[k+1]-dist[k])||1),0,1);out.push(a==null||b==null?(a??b):a+(b-a)*f)}
 return out}
function select(n){
 if(n===3&&!local)return
 stopPlay();sel=n;pct=0
 all('.trackList button').forEach((b,i)=>b.setAttribute('aria-pressed',i===n))
 scene?.dispose()
 const c=freshCanvas(),opts={interactive:true,detail:150,orbit,light,side:()=>innerWidth<700?46:0}
 $('#dem').hidden=true;pin=null;$('#signs').replaceChildren();speeds=null
 if(n===3){
  const d=local
  $('#kind').textContent=d.kind||'Eigene Strecke';$('#legend').textContent=d.missing?'Fehlen aufgezeichnete Höhen, berechnen wir Höhenprofil und Aufstieg aus dem Gelände.':'Höhenprofil aus deiner Aufzeichnung.'
  totalKm=d.km;profile=resampleBy(d.dist,d.pts.map(p=>p[3]))
  stopsAt=[0,.25,.75,1];setInfo(d.name||'Meine Tour',d.km,d.up,['Start','25 %','75 %','Ziel'])
  scene=Scene3D.mount(c,d.pts,{...opts,stops:stopsAt,dem:allowDEM,key:d.pts,cuts:d.cuts})
  const V=scene?.info?.vals;if(V?.speed.some(v=>v!=null))speeds=resampleBy(V.d,V.speed)
  $('#terrainNote').innerHTML=allowDEM()?icon('mountain')+'Gelände wird geladen …':'Stilisiertes Gelände'
  if(!allowDEM()){$('#dem').hidden=false}
  if(scene)scene.onFail=()=>{$('#terrainNote').innerHTML=icon('mountain')+'Stilisiertes Gelände'}
  if(scene)scene.onReal=g=>{dress();$('#terrainNote').innerHTML=icon('mountain')+'Echtes Gelände';$('#legend').innerHTML='Gelände: '+(g.regional?Region3D.pilot.attribution+' · ':'')+'<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen Terrain</a> (AWS)'+(g.mask?', Karte © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>':'')+', überhöht dargestellt. '+(d.missing?'Profil aus dem Gelände.':'Profil aus deiner Aufzeichnung.')
   if(d.missing){const prep=Scene3D.prepare(d.pts),path=prep.path,dist=[0];for(let i=1;i<path.length;i++)dist.push(dist[i-1]+hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]))
    const vals=path.map(([x,z])=>{const i=clamp(round((x+1)/2*(g.hn-1)),0,g.hn-1),j=clamp(round((z+1)/2*(g.hn-1)),0,g.hn-1);return g.lo+g.heights[j*g.hn+i]*(g.hi-g.lo)})
    profile=resampleBy(dist,vals);let up=0;for(let i=1;i<profile.length;i++)up+=max(0,profile[i]-profile[i-1]);setInfo(d.name||'Meine Tour',d.km,d.up??round(up),['Start','25 %','75 %','Ziel']);analyse();paint()}}
 }else{
  const [name,km,up,knots,names,stops]=tours[n],T=demoTerrain(),path=demoPath(knots)
  $('#kind').textContent='Beispieltour';$('#legend').textContent=legendDemo
  const dist=[0];for(let i=1;i<path.length;i++)dist.push(dist[i-1]+hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]))
  profile=resampleBy(dist,path.map(([x,z])=>1040+T.at(x,z)*1250));totalKm=km;stopsAt=stops
  setInfo(name,km,up,names)
  scene=Scene3D.mount(c,null,{...opts,path,heights:T.H,hn:DN,relief:.95,water:.0175,stops,key:'demo'+n,dem:false})
  $('#terrainNote').innerHTML=icon('mountain')+'Fiktives Gelände'
 }
 stage.dataset.renderer=scene?.kind||'none'
 wxKey='';applyState();analyse();paint();weather()
 for(const b of all('#shelf button'))b.setAttribute('aria-pressed',n===3&&local?.id===b.dataset.way)
}
function setInfo(name,km,up,list){
 names=list
 $('#trailname').textContent=$('#trailname2').textContent=name
 $('#numbers').innerHTML='<div><strong>'+fmt(km)+' km</strong><small>Strecke</small></div><div><strong>'+(up==null?'–':fmt(up,0)+' m')+'</strong><small>Aufstieg</small></div>'
 $('.stops').replaceChildren(...stopsAt.map((v,j)=>{const b=document.createElement('button');b.className='stop';b.innerHTML='<i></i><b>'+names[j]+'</b><span>'+fmt(v*km)+' km</span>';b.onclick=()=>seek(v);return b}))
}

/* ---------- Höhenprofil + Wiedergabe ---------- */
const graph=$('#profile'),gc=graph.getContext('2d')
const pace=v=>fmt(v,v<10?1:0)+' km/h',perc=v=>(v>0?'+':v<0?'−':'')+fmt(abs(v),0)+' %'
const BIN=[-8,-2,2,8],bin=g=>{let k=0;while(k<4&&g>=BIN[k])k++;return k},BINS=['#3d6fd1','#58b5cf','#57ae78','#e59a35','#d3492f']
const here=(list,f=pct)=>{const v=list?.[round(f*(list.length-1))];return v!=null&&isFinite(v)?v:null}
function paint(){
 const r=graph.getBoundingClientRect(),d=min(2,devicePixelRatio||1),W=graph.width=max(1,round(r.width*d)),H=graph.height=max(1,round(r.height*d))
 const list=series==='speed'?speeds||[]:series==='grade'?grades:profile,vals=list.filter(v=>v!=null),css=getComputedStyle(root)
 let lo=min(...vals),hi=max(...vals);if(series==='speed')lo=0;if(series==='grade'){hi=max(8,abs(lo),abs(hi));lo=-hi}
 const acc=css.getPropertyValue('--accent').trim()||'#6fd08f',n=list.length-1,X=i=>W*i/n
 gc.clearRect(0,0,W,H)
 if(vals.length>1&&hi-lo>.5){
  const y=v=>H-6*d-(v-lo)/(hi-lo)*(H-16*d),base=series==='grade'?y(0):H
  if(series==='speed'){const fill=gc.createLinearGradient(0,0,0,H);fill.addColorStop(0,acc+'66');fill.addColorStop(1,acc+'00');gc.fillStyle=fill;gc.beginPath();gc.moveTo(0,H);list.forEach((v,i)=>gc.lineTo(X(i),y(v??lo)));gc.lineTo(W,H);gc.fill()}
  // Höhe und Steigung: Fläche in den Farben der Steigungsklassen
  else for(let i=0;i<n;i++){const a=list[i],b=list[i+1];if(a==null||b==null)continue;gc.fillStyle=BINS[bin(grades[i]??0)]+(series==='grade'?'':'99');gc.beginPath();gc.moveTo(X(i),base);gc.lineTo(X(i),y(a));gc.lineTo(X(i+1)+.6,y(b));gc.lineTo(X(i+1)+.6,base);gc.fill()}
  if(series!=='grade'){gc.beginPath();let pen=false;list.forEach((v,i)=>{if(v==null){pen=false;return}pen?gc.lineTo(X(i),y(v)):gc.moveTo(X(i),y(v));pen=true});gc.lineWidth=2*d;gc.strokeStyle=acc;gc.stroke()}
 }else{gc.fillStyle=css.getPropertyValue('--ink-2');gc.font=13*d+'px DM,system-ui';gc.fillText(series==='speed'?'Keine Zeiten aufgezeichnet':'Keine Höhendaten',10*d,H/2+4*d)}
 $('#seriesNote').textContent=vals.length<2?'':series==='speed'?'0 bis '+pace(hi):series==='grade'?'Nach oben bergauf, nach unten bergab, in Prozent':fmt(lo,0)+' bis '+fmt(hi,0)+' m. Farben zeigen die Steigung.'
 $('.lab-player .profile').style.setProperty('--p',pct)
 $('#position').value=round(pct*1000)
 $('#kilometers').textContent=fmt(pct*totalKm)+' / '+fmt(totalKm)+' km'
 $('#altitude').textContent=words(pct,false)
 $('#position').setAttribute('aria-valuetext',words(pct))
 for(const [i,b] of $('.stops').children.length?[...$('.stops').children].entries():[])b.classList.toggle('passed',pct>=stopsAt[i]-.001)
}
function words(f,km=true){const e=here(profile,f),v=here(speeds,f),g=e==null?null:here(grades,f);return [km?fmt(f*totalKm)+' km':'',e==null?'keine Höhe':fmt(e,0)+' m Höhe',g==null?'':perc(g)+' Steigung',v==null?'':pace(v)].filter(Boolean).join(' · ')}

/* ---------- Auswertung: Steigungsklassen und besondere Stellen ---------- */
function analyse(){
 const n=profile.length-1,m=totalKm*1000/n,known=profile.filter(v=>v!=null).length>n*.5
 // Steigung über mindestens 100 m, damit einzelne Messsprünge nicht zählen
 const k=max(1,Math.ceil(50/m));grades=profile.map((_,i)=>{const a=max(0,i-k),b=min(n,i+k);return profile[a]==null||profile[b]==null?null:clamp((profile[b]-profile[a])/((b-a)*m)*100,-60,60)})
 const part=[0,0,0,0,0];let sum=0;for(const g of grades)if(g!=null){part[bin(g)]++;sum++}
 const T=['steil bergab','bergab','flach','bergauf','steil bergauf'],R=['über 8 %','2 bis 8 %','unter 2 %','2 bis 8 %','über 8 %'],show=known&&sum>0
 $('#slope').hidden=$('#slopeKey').hidden=!show
 $('#checkNote').textContent=show?'So verteilt sich die Strecke auf flache und steile Abschnitte. Tippe auf eine Stelle, dann springt die Ansicht dorthin.':'Für diese Strecke gibt es noch keine Höhen, deshalb fehlen die Steigungen.'
 if(show){$('#slope').innerHTML=part.map((v,i)=>v?'<i class="k'+i+'" style="--w:'+v+'"></i>':'').join('');$('#slopeKey').innerHTML=part.map((v,i)=>'<li><i class="k'+i+'"></i><b>'+T[i]+'</b><small>'+R[i]+' · '+fmt(v/sum*totalKm)+' km</small></li>').join('')}
 const top=(list,s=1)=>{let b=-1;list?.forEach((v,i)=>{if(v!=null&&(b<0||v*s>list[b]*s))b=i});return b},spots=[],at=(t,i,f)=>{if(i>=0)spots.push([t,f,i/n])}
 if(show){const h=top(profile),l=top(profile,-1),u=top(grades),d=top(grades,-1);at('Höchster Punkt',h,fmt(profile[h],0)+' m');at('Tiefster Punkt',l,fmt(profile[l],0)+' m');if(grades[u]>1)at('Steilster Anstieg',u,perc(grades[u]));if(grades[d]<-1)at('Steilster Abstieg',d,perc(grades[d]))}
 const q=top(speeds);if(q>=0)at('Schnellste Stelle',q,pace(speeds[q]))
 const plain=[],p=sel===3&&local?.pts
 if(p){const t=p.filter(x=>x[2]!=null),dt=t.length>1?t.at(-1)[2]-t[0][2]:0;if(dt>0){plain.push(['Dauer',Math.floor(dt/36e5)+' h '+String(Math.floor(dt/6e4)%60).padStart(2,'0')+' min','mit Pausen']);plain.push(['Schnitt',pace(totalKm/(dt/36e5)),'mit Pausen'])}plain.push(['Messpunkte',fmt(p.length,0),'aufgezeichnet'])}
 $('#spots').replaceChildren(...spots.map(([t,v,f])=>{const b=document.createElement('button');b.type='button';b.innerHTML='<small>'+t+'</small><b>'+v+'</b><small>bei km '+fmt(f*totalKm)+'</small>';b.onclick=()=>{stopPlay();seek(f);if(stage.getBoundingClientRect().bottom<80)stage.scrollIntoView({block:'center',behavior:still()?'auto':'smooth'})};return b}),...plain.map(([t,v,x])=>{const e=document.createElement('div');e.innerHTML='<small>'+t+'</small><b>'+v+'</b><small>'+x+'</small>';return e}))
 for(const b of all('#series button'))b.disabled=b.dataset.series==='speed'&&!speeds||b.dataset.series==='grade'&&!show
 if($('#series [aria-pressed=true]').disabled)pick('ele')
 // Schilder im Gelände
 if(scene?.kind==='webgl'){const L=stopsAt.map((v,i)=>({v,text:names[i],c:i?i===stopsAt.length-1?'z':'km':'s',rank:i&&i<stopsAt.length-1?1:3}));if(sel===3&&hypot(...(({0:a,length:n})=>[a[0]-local.pts[n-1][0],a[1]-local.pts[n-1][1]])(local.pts))<.0008){L[0].text='Start & Ziel';L.pop()}
  if(show)for(const x of spots)if(x[0]==='Höchster Punkt')L.push({v:x[2],text:'▲ '+x[1],c:'top',rank:2});pin=ReliefView.signs($('#signs'),scene,L,{free:[$('.lab-zoom'),...all('.lab-tools button'),...all('.lab-stage .caption>*')]});scene.redraw()}
}
function pick(k){series=k;for(const b of all('#series button'))b.setAttribute('aria-pressed',b.dataset.series===k)}
for(const b of all('#series button'))b.onclick=()=>{pick(b.dataset.series);paint()}
function seek(v){pct=clamp(v,0,1);scene?.setProgress(pct);paint();weather()}
// Wetter zur Zeit und zum Ort der aktuellen Position (nur eigene Strecken mit Zeitstempeln)
const wxAllowed=()=>typeof Wx!=='undefined'&&Wx.allowed()
let wxKey=''
function weather(){
 const note=$('#wxNote')
 if(sel!==3||!local||!wxAllowed()){note.hidden=true;scene?.setWeather(null);wxKey='';return}
 const T=local.dist.at(-1)*pct;let i=local.dist.findIndex(d=>d>=T);if(i<0)i=local.pts.length-1
 let p=local.pts[i];if(p[2]==null)p=local.pts.find(q=>q[2]!=null)
 if(!p||p[2]==null){note.hidden=true;return}
 const key=p[0].toFixed(1)+','+p[1].toFixed(1)+','+Math.floor(p[2]/36e5);if(key===wxKey)return;wxKey=key
 Wx.at(p[0],p[1],p[2]).then(w=>{if(key!==wxKey)return;scene?.setWeather(w);note.hidden=false;note.innerHTML=icon(w.kind==='clear'?'sun':'cloud')+Wx.chip(w)+' · '+new Date(w.time).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})}).catch(()=>{note.hidden=true})
}
function stopPlay(){playing=false;playRaf?.();playRaf=null;$('#go').innerHTML=icon('play');$('#go').setAttribute('aria-label','Tour abspielen')}
function play(){if(pct>=1)pct=0;playing=true;$('#go').innerHTML=icon('pause');$('#go').setAttribute('aria-label','Pause')
 playRaf=Motion.loop(dt=>{if(!playing)return false;pct=min(1,pct+dt/1000*rate/40);scene?.setProgress(pct);paint();weather();if(pct>=1){stopPlay();return false}})}
$('#go').onclick=()=>{touched=true;playing?stopPlay():play()}
$('#rate').onclick=()=>{rate=rate>=8?1:rate*2;$('#rate').textContent=rate+'×'}
$('#position').oninput=e=>{stopPlay();seek(e.target.value/1000)}
$('#follow').onclick=()=>{follow=!follow;$('#follow').setAttribute('aria-pressed',follow);scene?.setFollow(follow)}
$('#orbit').onclick=()=>{orbit=!orbit;$('#orbit').setAttribute('aria-pressed',orbit);scene?.setOrbit(orbit)}
const keep=()=>{ReliefView.save();if(!$('#lookPanel').hidden)openLook();dress()}
$('#light').onclick=()=>{ReliefView.prefs.light=(light+1)%4;keep()}
$('#iso').onclick=()=>{ReliefView.prefs.iso=!iso;keep()}
function openLook(){look=ReliefView.panel($('#lookPanel'),()=>scene,k=>{dress();if(k==='orbit'){orbit=ReliefView.prefs.orbit;$('#orbit').setAttribute('aria-pressed',orbit);scene?.setOrbit(orbit)}},{ways:true})}
$('#look').onclick=()=>{const p=$('#lookPanel');p.hidden=!p.hidden;$('#look').setAttribute('aria-expanded',!p.hidden);if(!p.hidden){openLook();p.scrollIntoView({block:'nearest',behavior:still()?'auto':'smooth'})}}
$('#zin').onclick=()=>scene?.zoom(1.25);$('#zout').onclick=()=>scene?.zoom(.8);$('#zreset').onclick=()=>{scene?.reset();follow=false;$('#follow').setAttribute('aria-pressed',false)}
function wide(on){if(!on)endCine();document.body.classList.toggle('lab-wide',on);$('#wide').setAttribute('aria-pressed',on);$('#wide').setAttribute('aria-label',on?'Großansicht schließen':'Großansicht');if(!on)stage.scrollIntoView({block:'center'})}
$('#wide').onclick=()=>wide(!document.body.classList.contains('lab-wide'))
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('lab-wide'))wide(false)})
// Kinofahrt: groß, Kamera folgt, von vorn abspielen. Zweiter Druck oder Esc beendet.
let cine=false
$('#cine').onclick=()=>{touched=true;if(cine)return wide(false);wide(true);cine=true;$('#cine').lastChild.data='Beenden';follow=true;scene?.setFollow(true);$('#follow').setAttribute('aria-pressed',true);pct=0;stopPlay();play()}
function endCine(){if(!cine)return;cine=false;$('#cine').lastChild.data='Kinofahrt';stopPlay();follow=false;scene?.setFollow(false);$('#follow').setAttribute('aria-pressed',false)}
$('#photo').onclick=()=>{if(scene)ReliefView.photograph(scene,$('#trailname').textContent,[fmt(totalKm)+' km',$('#terrainNote').textContent,$('#lookNote').textContent].filter(Boolean).join(' · '),$('#signs'))}
// Zeigen und Antippen auf der Spur (Ereignisse am Rahmen, weil die Leinwand je Strecke neu ist)
{const box=$('.lab-stage .relief'),tip=$('#tip');let down=null
 box.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];touched=true})
 box.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||e.buttons)return;const k=scene?.nearest(e.clientX,e.clientY);tip.hidden=!k;if(k){tip.textContent=words(k.f);const b=box.getBoundingClientRect();tip.style.transform='translate('+min(b.width-130,max(130,e.clientX-b.left))+'px,'+max(40,e.clientY-b.top-12)+'px) translate(-50%,-100%)'}})
 box.addEventListener('pointerleave',()=>{tip.hidden=true})
 box.addEventListener('click',e=>{if(down&&hypot(e.clientX-down[0],e.clientY-down[1])>6)return;const k=scene?.nearest(e.clientX,e.clientY);if(k){stopPlay();seek(k.f)}})}
$('#dem').onclick=()=>{try{localStorage.setItem('lh2gpx-real-terrain','1')}catch{}select(sel)}
all('.trackList button').forEach((b,i)=>b.onclick=()=>{touched=true;if(i===3)local=mine;select(i)})
new ResizeObserver(paint).observe(graph)

/* ---------- Eigene Strecke ---------- */
let revision=0,mine=null
async function openFile(file,name){
 if(!file)return
 const id=++revision
 try{
  if(file.size>8*1024*1024)throw Error('Die Datei ist größer als 8 MB. Bitte wähle einen kürzeren Track.')
  if(!/\.gpx$/i.test(file.name))throw Error('Bitte wähle eine Datei mit der Endung .gpx.')
  const xml=await file.text();if(id!==revision)return
  local=mine={...parseGPX(xml),name:name||'Meine Tour'};touched=true
  $('#mine').hidden=$('#forget').hidden=false
  $('#result').textContent=local.count.toLocaleString('de-DE')+' Punkte eingelesen. Die Datei bleibt auf deinem Gerät.'
  select(3);stage.scrollIntoView({block:'center',behavior:still()?'auto':'smooth'})
 }catch(e){$('#result').textContent=e.message}
}
$('#pick').onclick=()=>$('#gpx').click()
$('#gpx').onchange=e=>{openFile(e.target.files[0]);e.target.value=''}
function bridge(fn){try{const r=indexedDB.open('lh2gpx-web-v1');r.onupgradeneeded=()=>r.transaction.abort();r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();if(!db.objectStoreNames.contains('bridge'))return db.close();fn(db)}}catch{}}
$('#forget').onclick=()=>{bridge(db=>{const t=db.transaction('bridge','readwrite');t.objectStore('bridge').delete('track');t.oncomplete=t.onabort=()=>db.close()});revision++;local=mine=null;$('#mine').hidden=$('#forget').hidden=true;$('#result').textContent='Die eigene Tour wurde entfernt.';select(0)}
const upload=$('#upload')
upload.ondragover=e=>{e.preventDefault();upload.classList.add('drag')}
upload.ondragleave=()=>upload.classList.remove('drag')
upload.ondrop=e=>{e.preventDefault();upload.classList.remove('drag');openFile(e.dataTransfer.files[0])}

/* ---------- Wege aus dem Webkonto ---------- */
const mini=pts=>{const s=max(1,floor(pts.length/40)),q=pts.filter((_,i)=>i%s===0);let a=1/0,b=-1/0,c=1/0,d=-1/0;for(const p of q){a=min(a,p[0]);b=max(b,p[0]);c=min(c,p[1]);d=max(d,p[1])}const k=cos((a+b)/2*PI/180),w=max((d-c)*k,b-a)||1e-6
 return '<svg aria-hidden="true" viewBox="0 0 24 24"><polyline points="'+q.map(p=>(12+(p[1]-(c+d)/2)*k/w*19).toFixed(1)+','+(12-(p[0]-(a+b)/2)/w*19).toFixed(1)).join(' ')+'" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>'}
let sample=null,ways=[],days=[],wayKind='way',limit=24
const dayName=(k,o={day:'numeric',month:'short',year:'numeric'})=>/^\d/.test(k)?new Date(k+'T12:00Z').toLocaleDateString('de-DE',{...o,timeZone:'UTC'}):k
function collect(recs){
 ways=recs.filter(r=>r.kind==='track'&&r.pts?.length>3&&r.m>200).map(r=>({id:r.id,day:r.day,t:r.start??0,km:r.m/1000,up:r.up,hi:r.hi,recs:[r]}))
 const by=new Map();for(const w of ways)by.has(w.day)?by.get(w.day).push(w):by.set(w.day,[w])
 days=[...by].map(([day,l])=>{l.sort((a,b)=>a.t-b.t);const e=l.filter(w=>w.hi!=null);return {id:'day:'+day,day,t:l[0].t,km:l.reduce((a,w)=>a+w.km,0),up:l.reduce((a,w)=>a+(w.up||0),0),hi:e.length?max(...e.map(w=>w.hi)):null,recs:l.map(w=>w.recs[0])}})
}
function shelf(){
 const list=wayKind==='day'?days:ways,by=$('#waysSort').value,year=$('#waysYear').value,L=list.filter(w=>!year||w.day.startsWith(year)).sort((a,b)=>(b[by]??-1e9)-(a[by]??-1e9))
 $('#shelf').replaceChildren(...L.slice(0,limit).map(w=>{const b=document.createElement('button');b.type='button';b.dataset.way=w.id;b.setAttribute('aria-pressed',sel===3&&local?.id===w.id)
  b.innerHTML=mini(w.recs.length>1?w.recs.slice().sort((a,b)=>b.m-a.m)[0].pts:w.recs[0].pts)+'<span><b>'+fmt(w.km)+' km</b><small>'+dayName(w.day)+'</small><small>'+(by==='hi'&&w.hi!=null?'bis '+fmt(w.hi,0)+' m':w.hi==null?'ohne Höhen':fmt(w.up||0,0)+' m bergauf')+'</small></span>';if(w.recs.length===1&&w.recs[0].title){const n=document.createElement('small');n.translate=false;n.textContent=w.recs[0].title;b.querySelector('b').after(n)};b.onclick=()=>{touched=true;openWay(w)};return b}))
 if(L.length>limit){const b=document.createElement('button');b.type='button';b.innerHTML='<span style="grid-column:1/3"><b>Mehr zeigen</b><small>noch '+fmt(L.length-limit,0)+'</small></span>';b.onclick=()=>{const n=limit;limit+=24;shelf();$('#shelf').children[n]?.focus()};$('#shelf').append(b)}
 $('#waysNote').textContent=L.length?'':'Für diese Auswahl gibt es keine Wege.'
}
async function openWay(w){
 const id=++revision,note=$('#waysNote');note.textContent='Strecke wird geladen …'
 // Volle Auflösung holen. Klappt das nicht, reicht die vereinfachte Spur.
 let simple=false;const recs=await Promise.all(w.recs.map(r=>Cloud.full(r).catch(()=>{simple=true;return r})));if(id!==revision)return
 const {pts,cuts}=ReliefView.join(recs),dist=[0];for(let i=1;i<pts.length;i++)dist.push(dist[i-1]+(cuts.has(i)?0:Core.meters(pts[i-1],pts[i])))
 const heights=pts.some(p=>p[3]!=null);note.textContent=simple?'Die genaue Spur war nicht erreichbar, du siehst eine vereinfachte.':''
 local={id:w.id,recs:w.recs,pts,cuts,dist,km:w.km,up:heights?round(w.up||0):null,count:pts.length,missing:!heights,kind:sample?(w.recs.length>1?'Beispieltag':'Beispieltour'):w.recs.length>1?'Ganzer Tag aus deinem Webkonto':'Aus deinem Webkonto',name:(w.recs.length===1&&(w.recs[0].title||sample&&w.recs[0].name)?(w.recs[0].title||w.recs[0].name)+' · ':'')+dayName(w.day,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}
 select(3)
}
const redo=()=>{limit=24;shelf();$('#shelf').scrollLeft=0}
$('#waysSort').onchange=$('#waysYear').onchange=redo
for(const b of all('#waysKind button'))b.onclick=()=>{wayKind=b.dataset.kind;for(const x of all('#waysKind button'))x.setAttribute('aria-pressed',x===b);redo()}
let fresh=true // noch kein eigener Weg geladen
function fill(recs){
 myWays=recs;collect(recs);if(!ways.length){$('#waysNote').innerHTML='Noch keine Wege im Webkonto. <a href="./#mehr">Daten importieren</a> oder unten eine GPX-Datei öffnen.';return}
 const y=$('#waysYear'),was=y.value;y.innerHTML='<option value="">Alle Jahre</option>'+[...new Set(ways.map(w=>w.day.slice(0,4)))].sort().reverse().map(v=>'<option>'+v+'</option>').join('');y.value=was
 // Das neueste Jahr lädt zuerst und kann leer sein (Jahresanfang): dann zählt das erste Jahr mit Wegen.
 const first=fresh;fresh=false;if(first)$('#waysNote').textContent=''
 for(const e of ['#waysKind','#waysSort','#waysYear','#shelf'])$(e).hidden=false
 shelf()
 // Statt der Beispieltour gleich den schönsten der letzten Wege zeigen, solange niemand etwas gewählt hat.
 if(first&&!touched&&!shared&&sel===0)openWay(sample&&ways.find(w=>w.recs[0]===sample)||ways.slice().sort((a,b)=>b.t-a.t).slice(0,5).sort((a,b)=>b.km-a.km)[0])
}
const shared=new URLSearchParams(location.search).get('track')==='local'
let member=false;try{member=localStorage.getItem('lh2gpx-acct')==='1'}catch{}
// Ohne Konto füllen die Beispieljahre das Regal: erfundene Tage, echte Wege und Höhen.
const guest=()=>{const hint='Beispieljahre: Die Tage sind erfunden, Wege und Höhen echt. Angemeldet wählst du hier deine eigenen Wege. <a href="login.html?next=%2Ftour.html">Anmelden</a>'
 $('#waysHint').innerHTML=hint;$('#waysHint').hidden=false;$('#waysNote').textContent=''
 DemoYear.load(Core.record).then(l=>{const recs=l.map(Engine.metrics);sample=DemoYear.best(recs,'Stilfser');$('#waysSort').value='hi';fill(recs)}).catch(e=>console.warn(e))}
select(0)
if(!member)guest()
else{
 $('#waysNote').textContent='Deine Wege werden geladen …'
 const load=()=>Cloud.records().then(r=>Cloud.state()==='guest'?guest():fill(r)).catch(e=>{$('#waysNote').textContent='Deine Wege konnten nicht geladen werden. '+e.message})
 Cloud.onupdate=load;load()
}
// Aus der Karte übergebene Strecke: bleibt erhalten, bis eine neue kommt oder „Tour entfernen“.
if(shared)bridge(db=>{
 const t=db.transaction('bridge','readonly'),q=t.objectStore('bridge').get('track')
 t.oncomplete=t.onabort=()=>db.close()
 q.onsuccess=()=>{if(q.result?.xml)openFile(new File([q.result.xml],'Tour.gpx'),q.result.name)}
})
})()
