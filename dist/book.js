'use strict'
/* LH2GPX · Reisebuch: eine Reise als PDF zum Drucken. Titelseite, Überblick, je Reisetag 3D-Relief, Zahlen, Höhenprofil,
   Wetter, Orte und Fotos. Entsteht ganz im Browser, das Buch wird nirgends hochgeladen. Wird erst beim Öffnen geladen.
   Fehlende Werte bleiben weg, Tage ohne Aufzeichnung stehen nur im Überblick. */
const Book=(()=>{
 const INK='#14211b',SOFT='#5b6b63',LINE='#d5ddd8',PALE='#eef3f0',DARK='#0a1a26',PX=1600,DAY=864e5
 const FORMATS={a4:{name:'A4 hoch',w:210,h:297},square:{name:'Quadrat, 21 × 21 cm',w:210,h:210}},M=16
 let fonts=null
 const wait=ms=>new Promise(ok=>setTimeout(ok,ms)),day3=(t,k)=>new Date(Rhythm.ms(t.from)+k*DAY).toISOString().slice(0,10)
 const long=d=>new Date(d+'T12:00Z').toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
 const hours=s=>s<5400?num(s/60,0)+' min':num(s/3600,1)+' h',plural=(n,a,b)=>num(n,0)+' '+(n===1?a:b)
 async function type(){const get=async f=>{const r=await fetch(f);if(!r.ok)throw Error('Die Schrift konnte nicht geladen werden.');return Pdf.font(await r.arrayBuffer())};fonts||=Promise.all(['DMSans_400Regular.woff','DMSans_700Bold.woff'].map(get)).catch(e=>{fonts=null;throw e});const [regular,bold]=await fonts;return {regular:{...regular,used:new Map()},bold:{...bold,used:new Map()}}}
 const bytes=(c,q=.88)=>new Promise((ok,no)=>c.toBlob(async b=>b?ok({data:new Uint8Array(await b.arrayBuffer()),w:c.width,h:c.height}):no(Error('Das Bild konnte nicht gespeichert werden.')),'image/jpeg',q))

 /* 3D-Relief auf dunklem Grund als fertiges Bild. null ohne WebGL, dann zeichnet das Buch den Weg als Linie. */
 async function relief(host,rows,aspect,{wx,credit,zoom=1,alive}){
  const j=ReliefView.join(rows),d=Math.min(devicePixelRatio||1,[1,1.5,2][Tier.level()]),box=document.createElement('div'),cv=document.createElement('canvas')
  box.className='bk-scene';box.style.width=PX/d+'px';box.style.height=PX/aspect/d+'px';box.append(cv);host.append(box);let sc=null
  try{
   const dem=cfg.realTerrain!==false&&navigator.onLine;sc=Scene3D.mount(cv,j.pts,{cuts:j.cuts,key:j.pts,dem,interactive:true,noIntro:true,orbit:false,detail:128});if(!sc||sc.kind!=='webgl')return null
   if(dem)await Promise.race([new Promise(ok=>{if(sc.real)ok();sc.onReal=sc.onFail=ok}),wait(15000)]);if(!alive())return null
   if(sc.real)credit('Höhen: Mapzen Terrain'+(sc.info.regional?', LGLN (dl-de/by-2-0)':''));if(sc.info.osm)credit('Gewässer: © OpenStreetMap-Mitwirkende (ODbL), OpenMapTiles')
   await Promise.race([new Promise(ok=>ReliefView.dress(sc,t=>{if(/geladen/.test(t))return;if(t.includes('©'))credit(t);ok()},1024)),wait(15000)])
   sc.setOrbit(false);sc.setProgress(1);if(wx)sc.setWeather(wx);if(zoom!==1)sc.zoom(zoom)
   // Licht, Luftbild und Abstand gleiten je Bild ein Stück: ein paar Bilder rechnen, dann aufnehmen.
   let shot;for(let i=0;i<14;i++){if(!alive())return null;shot=sc.snapshot();await wait(80)}
   const c=document.createElement('canvas'),g=c.getContext('2d');c.width=PX;c.height=Math.round(PX/aspect);const b=g.createRadialGradient(PX/2,0,0,PX/2,c.height*.4,PX*.75)
   b.addColorStop(0,'#1f4a5a');b.addColorStop(1,DARK);g.fillStyle=b;g.fillRect(0,0,c.width,c.height);g.drawImage(shot,0,0,c.width,c.height);return c
  }catch(e){console.warn(e);return null}finally{sc?.dispose();box.remove()}
 }
 async function picture(p){
  const b=await p.blob();if(!b)return null;const u=URL.createObjectURL(b)
  try{const i=new Image();i.src=u;await i.decode();const k=Math.min(1,1700/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas'),g=c.getContext('2d');c.width=Math.max(1,Math.round(i.naturalWidth*k));c.height=Math.max(1,Math.round(i.naturalHeight*k));g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(i,0,0,c.width,c.height);return await bytes(c,.86)}
  catch{return null}finally{URL.revokeObjectURL(u)}
 }
 // Gleichmäßig über den Tag verteilt auswählen.
 const spread=(a,n)=>a.length<=n?a:Array.from({length:n},(_,i)=>a[Math.round(i*(a.length-1)/Math.max(1,n-1))])
 /* Fotos ungeschnitten in Reihen gleicher Höhe setzen. */
 function rows(list,W,maxH,per,gap=4){const out=[];for(let i=0;i<list.length;i+=per){const r=list.slice(i,i+per),h=Math.min(maxH,(W-gap*(r.length-1))/r.reduce((s,p)=>s+p.w/p.h,0));out.push({r,h})}return out}
 // Höhe über Strecke, an GPS-Lücken und fehlenden Höhen getrennt.
 function profile(tracks){
  let m=0;const parts=[];let l=[];const end=()=>{if(l.length>1)parts.push(l);l=[]}
  for(const r of tracks){r.pts.forEach((p,i)=>{if(i){if(Engine.gap(r.pts[i-1],p))end();else m+=Core.meters(r.pts[i-1],p)}if(p[3]==null||!isFinite(p[3]))end();else l.push([m,p[3]])});end()}
  const all=parts.flat();if(!all.length||!m)return null;let lo=Infinity,hi=-Infinity;for(const p of all){lo=Math.min(lo,p[1]);hi=Math.max(hi,p[1])}
  if(hi-lo<10)return null;const step=Math.max(1,Math.ceil(all.length/900));return {parts:parts.map(a=>a.filter((_,i)=>i%step===0||i===a.length-1)),m,lo,hi}
 }

 /* Das Buch. o: {title,note,format,photos}, say(text,anteil,bild), alive() */
 async function make(t,o,host,say,alive){
  const {w:W,h:H}=FORMATS[o.format],I=W-2*M,pdf=Pdf.create({title:o.title,fonts:await type()}),credits=new Set(),credit=s=>credits.add(s),stop=()=>{if(!alive())throw Object.assign(Error('Abgebrochen'),{name:'AbortError'})}
  const f=Journey.facts(t),list=t.list.map((d,k)=>({d,k,day:day3(t,k),color:ShowMap.COLORS[k%ShowMap.COLORS.length]})),steps=t.has.length+2;let done=0
  const tell=(s,c)=>say(s,done/steps,c)
  tell('Fotos und Wetter werden geholt …');const shots=o.photos?await Trips.pictures(t).catch(()=>[]):[];stop()
  const wx=new Map(),jobs=typeof Wx==='object'&&Wx.allowed()&&cfg.weather3d!==false?list.filter(x=>x.d):[]
  const fetchWx=async()=>{for(let x;(x=jobs.shift())&&alive();)try{const r=Trips.tracks([x.d])[0]||x.d.items.find(r=>r.pts?.length),p=r?.pts[r.pts.length>>1];if(!p)continue
   const at=Date.parse(x.day+'T12:00Z'),h=await Wx.day(p[0],p[1],at),v=(h.temperature_2m||[]).filter(q=>q!=null);if(!v.length)continue
   wx.set(x.k,{lo:Math.min(...v),hi:Math.max(...v),rain:(h.precipitation||[]).reduce((a,b)=>a+(b||0),0),now:Wx.pick(h,at)})}catch{}}
  await Promise.all([fetchWx(),fetchWx(),fetchWx()]);stop();if(wx.size)credit('Wetter: Modellwerte von Open-Meteo, CC BY 4.0')
  const foot=()=>{pdf.text(M,H-8,o.title,{size:8,color:SOFT,max:I-20});pdf.text(W-M,H-8,String(pdf.pages),{size:8,color:SOFT,align:'right'})}
  const sheet=()=>{pdf.page(W,H);foot()}
  const facts=(y,cells)=>{cells=cells.filter(c=>c[0]!=null);const w=I/Math.max(1,cells.length);cells.forEach(([v,s],i)=>{pdf.text(M+i*w,y+6,v,{size:15,bold:true,max:w-3});pdf.text(M+i*w,y+11,s,{size:8.5,color:SOFT,max:w-3})});return y+16}
  const sketch=(x,y,w,h)=>{const q=Journey.sketch(t,Trips.homeAt(t));if(!q)return false
   pdf.rect(x,y,w,h,PALE);const k=Math.max(q.w/(w-16),q.h/(h-16),1),P=([a,b])=>[x+w/2+(a-q.x)/k,y+h/2+(b-q.y)/k];for(const l of q.lines)pdf.line(l.map(P),{color:'#d2491a',w:.7});for(const c of q.nights)pdf.circle(...P(c),1.3,'#ffffff',INK);return true}

  /* Titelseite */
  tell('Titelseite wird gestaltet …');const away=Trips.away(t),CH=Math.round(H*.68)
  const cover=away.length?await relief(host,away,W/CH,{credit,alive}):null;stop();pdf.page(W,H);pdf.rect(0,0,W,H,DARK)
  if(cover){const b=await bytes(cover,.9);pdf.image(pdf.jpeg(b.data,b.w,b.h),0,0,W,CH);tell('Titelseite ist fertig.',cover)}else sketch(M,M,I,CH-M)
  let y=CH+14;for(const l of pdf.wrap(o.title,30,true,I,2)){pdf.text(M,y,l,{size:30,bold:true,color:'#ffffff'});y+=12.5}
  pdf.text(M,y-2,t.n>1?date(t.from)+' bis '+date(t.to):date(t.from),{size:12,color:'#c9dbe0'});y+=8
  if(o.note)for(const l of pdf.wrap(o.note,11,false,I,o.format==='a4'?4:1)){pdf.text(M,y,l,{size:11,color:'#ffffff'});y+=5.4}
  pdf.text(W-M,H-10,'LH2GPX',{size:9,bold:true,color:'#c9dbe0',align:'right'});done++

  /* Überblick: Zahlen, Weg, Strecke je Tag */
  sheet();pdf.text(M,M+8,'Die Reise im Überblick',{size:20,bold:true});y=facts(M+14,[[plural(t.n,'Tag','Tage'),'Dauer'],[f.m==null?null:dist(f.m),'Strecke'],[f.up?num(f.up,0)+' m':null,'Aufstieg'],[f.far?dist(f.far):null,'Am weitesten vom Start']])
  const mh=H-y-14-(o.format==='a4'?92:56);if(sketch(M,y,I,mh)){y+=mh+4;pdf.circle(M+1.3,y+.4,1.1,'#ffffff',INK);pdf.text(M+5,y+1.6,'Übernachtung',{size:8.5,color:SOFT})}
  const top=Math.max(...list.map(x=>x.d?.m||0));if(top>0){
   const bh=H-20-(y+20),by=H-20,cw=I/list.length,every=Math.ceil(list.length/16),bw=Math.min(12,cw*.7);pdf.text(M,y+12,'Strecke je Tag',{size:11,bold:true})
   list.forEach((x,i)=>{const cx=M+cw*(i+.5),h=bh*(x.d?.m||0)/top;if(h>0)pdf.rect(cx-bw/2,by-h,bw,h,x.color);if(!x.d)pdf.circle(cx,by-1.2,.6,LINE);if(cw>13&&x.d?.m)pdf.text(cx,by-h-1.4,dist(x.d.m),{size:7.5,color:SOFT,align:'center'});if(i%every===0)pdf.text(cx,by+4.2,String(i+1),{size:8,color:SOFT,align:'center'})})
   pdf.line([[M,by],[W-M,by]],{color:LINE});if(list.some(x=>!x.d))pdf.text(W-M,y+12,'Punkt: keine Aufzeichnung',{size:8.5,color:SOFT,align:'right'})}
  done++

  /* Je Tag eine Seite, weitere Fotos auf eigenen Seiten */
  for(const x of list){if(!x.d)continue;stop()
   const {d,k}=x,tr=Trips.tracks([d]),w=wx.get(k),places=Trips.stays(d,Trips.homeAt(t)),name='Tag '+(k+1);tell(name+' von '+t.n+' …')
   const pics=[];for(const p of spread(shots.filter(p=>p.day===x.day),o.photos)){stop();const q=await picture(p).catch(()=>null);if(q)pics.push({...q,i:pdf.jpeg(q.data,q.w,q.h)})}
   if(tr.length||places.length||pics.length){
    sheet();pdf.rect(0,0,5,H,x.color);pdf.text(M,M+3,name,{size:11,bold:true,color:SOFT});pdf.text(M,M+12,long(x.day),{size:20,bold:true,max:I});y=M+18
    if(tr.length){// Ohne Fotos darf das Relief den Platz nutzen.
     const rh=o.format==='a4'?(pics.length?108:165):pics.length?82:104,c=await relief(host,tr,I/rh,{credit,alive,wx:w?.now});stop()
     if(c){const b=await bytes(c);pdf.image(pdf.jpeg(b.data,b.w,b.h),M,y,I,rh);y+=rh+3;tell(name+' ist fertig.',c)}
     else{const q=Journey.sketch({has:[d]});if(q){pdf.rect(M,y,I,rh,PALE);const s=Math.max(q.w/(I-16),q.h/(rh-16),1);for(const l of q.lines)pdf.line(l.map(([a,b])=>[W/2+(a-q.x)/s,y+rh/2+(b-q.y)/s]),{color:x.color,w:.8});y+=rh+3}}}
    y=facts(y,[[d.m?dist(d.m):null,'Strecke'],[d.ele!==false&&d.up>=1?num(d.up,0)+' m':null,'Aufstieg'],[d.moving?hours(d.moving):null,'In Bewegung'],[w?num(w.lo,0)+' bis '+num(w.hi,0)+' °C':null,w&&(w.rain>=.5?num(w.rain,1)+' mm Niederschlag':w.now.label)]])
    const pr=profile(tr);if(pr){const ph=o.format==='a4'?22:15,X=m=>M+I*m/pr.m,Y=e=>y+ph-(ph-1)*(e-pr.lo)/(pr.hi-pr.lo);for(const a of pr.parts){const q=a.map(p=>[X(p[0]),Y(p[1])]);pdf.line([[q[0][0],y+ph],...q,[q.at(-1)[0],y+ph]],{fill:PALE});pdf.line(q,{color:x.color,w:.5})}
     pdf.line([[M,y+ph],[W-M,y+ph]],{color:LINE});pdf.text(M,y+ph+4,'Höhe '+num(pr.lo,0)+' bis '+num(pr.hi,0)+' m',{size:8.5,color:SOFT});pdf.text(W-M,y+ph+4,dist(d.m),{size:8.5,color:SOFT,align:'right'});y+=ph+9}
    if(places.length){for(const l of pdf.wrap('Orte: '+places.join(' · '),10,false,I,2)){pdf.text(M,y+3,l,{size:10});y+=5}y+=3}
    const place=(r,h,top)=>{const full=r.reduce((s,p)=>s+p.w/p.h*h,0)+4*(r.length-1);let px=M+(I-full)/2;for(const p of r){pdf.image(p.i,px,top,p.w/p.h*h,h);px+=p.w/p.h*h+4}}
    const room=H-15-y;let rest=pics;if(room>38&&pics.length){const n=Math.min(3,pics.length),q=rows(pics.slice(0,n),I,room,n)[0];place(q.r,q.h,y);rest=pics.slice(n)}
    // Fotoseiten: so viele Reihen, wie passen, senkrecht mittig.
    const many=rows(rest,I,(H-2*M-14)/2,2);while(many.length){let h=0;const now=[];while(many.length&&h+many[0].h<=H-2*M-8){h+=many[0].h+4;now.push(many.shift())}
     sheet();pdf.rect(0,0,5,H,x.color);let py=(H-6-h+4)/2;for(const q of now){place(q.r,q.h,py);py+=q.h+4}}
   }
   done++}

  /* Quellen klein auf einer eigenen Schlussseite */
  sheet();pdf.text(M,M+8,'Über dieses Buch',{size:14,bold:true});y=M+17
  for(const s of ['Erstellt mit LH2GPX am '+date(new Date().toISOString().slice(0,10))+' aus aufgezeichneten Wegen. Strecken, Höhen und Zeiten sind Messwerte des Geräts und können abweichen.',...[...credits].filter((s,_,a)=>!a.some(q=>q!==s&&q.startsWith(s)))])for(const l of pdf.wrap(s,9.5,false,I)){pdf.text(M,y,l,{size:9.5,color:SOFT});y+=5}
  stop();return {blob:pdf.blob(),pages:pdf.pages}
 }

 function open(t){
  let run=0,url=''
  show('Reisebuch','<form id="bookForm" class="stack"><p>Aus dieser Reise wird ein PDF zum Drucken: Titelseite, Überblick und je Tag 3D-Relief, Zahlen, Wetter, Orte und Fotos. Es entsteht in deinem Browser und wird nirgends hochgeladen.</p>'+
   '<label>Titel<input name="title" maxlength="80" required></label><label>Text auf der Titelseite (freiwillig)<input name="note" maxlength="240"></label>'+
   '<div class="grid"><label>Format<select name="format">'+Object.entries(FORMATS).map(([k,f])=>'<option value="'+k+'">'+f.name+'</option>').join('')+'</select></label><label>Fotos je Tag<select name="photos"><option value="3">Bis zu 3</option><option value="9" selected>Bis zu 9</option><option value="30">Bis zu 30</option><option value="0">Keine</option></select></label></div>'+
   '<button class="ui-btn ui-btn--primary">PDF erstellen</button></form><div class="bk-run" hidden><div class="bk-view" aria-hidden="true"></div><progress max="1" value="0" aria-label="Fortschritt"></progress><p role="status"></p><div class="row wrap bk-acts"></div></div>')
  const form=$('#bookForm'),box=body.querySelector('.bk-run'),say=box.querySelector('p'),acts=box.querySelector('.bk-acts'),view=box.querySelector('.bk-view'),bar=box.querySelector('progress');form.elements.title.value=Trips.title(t)
  const gone=()=>{run++;if(url)URL.revokeObjectURL(url);url=''},button=(text,kind,fn)=>{const b=document.createElement('button');b.type='button';b.className='ui-btn ui-btn--'+kind;b.textContent=text;b.onclick=fn;acts.append(b);return b}
  const back=()=>{gone();box.hidden=true;form.hidden=false;view.replaceChildren()}
  modal.addEventListener('close',gone,{once:true})
  form.onsubmit=async e=>{e.preventDefault();const my=++run,alive=()=>my===run&&modal.open&&box.isConnected,v=form.elements,o={title:v.title.value.trim()||Trips.title(t),note:v.note.value.trim(),format:v.format.value,photos:+v.photos.value}
   form.hidden=true;box.hidden=false;bar.hidden=false;bar.value=0;acts.replaceChildren();button('Abbrechen','secondary',back)
   try{
    const r=await make(t,o,box,(s,q,c)=>{if(!alive())return;say.textContent=s;bar.value=q;if(c){c.className='bk-page';view.replaceChildren(c)}},alive);if(!alive())return
    const name='LH2GPX-Reisebuch-'+t.from+'.pdf';url=URL.createObjectURL(r.blob);bar.hidden=true;say.textContent='Fertig: '+plural(r.pages,'Seite','Seiten')+', '+num(r.blob.size/1e6,1)+' MB.';acts.replaceChildren()
    button('PDF speichern','primary',()=>download(r.blob,name)).focus();const a=document.createElement('a');a.className='ui-btn ui-btn--secondary';a.href=url;a.target='_blank';a.rel='noopener';a.textContent='Ansehen';acts.append(a);button('Ändern','secondary',back)
   }catch(err){if(!alive())return;console.warn(err);bar.hidden=true;say.textContent='Das Buch konnte nicht erstellt werden. '+(err.message||'');acts.replaceChildren();button('Zurück','secondary',back)}}
 }
 return {open,make,rows,spread,profile}
})()
if(typeof module==='object')module.exports=Book
