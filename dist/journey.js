'use strict'
/* LH2GPX · Reisen vergleichen (Atlas 2.0, A06). Zwei Zeiträume von mehreren Tagen, Reisetag gegen Reisetag.
   Rechnet nur mit den Tageswerten (days), lädt nichts nach. Tage ohne Aufzeichnung bleiben „keine Daten“ und werden nicht zu 0. */
const Journey=(()=>{
 const E=typeof Engine==='object'?Engine:require('./engine.js'),K=typeof Core==='object'?Core:require('./core.js'),R=typeof Rhythm==='object'?Rhythm:require('./rhythm.js')
 const DAY=864e5,AWAY=30e3,PAUSE=3,LONG=120 // ab 30 km gilt eine Nacht als auswärts, bis zu 3 Tage Abstand gehören zusammen
 const dated=ds=>ds.filter(d=>/^\d{4}-/.test(d.day)).sort((a,b)=>a.day.localeCompare(b.day))
 const VALUES={m:{name:'Strecke',get:d=>d.m},up:{name:'Aufstieg',get:d=>d.ele===false?null:d.up},moving:{name:'In Bewegung',get:d=>d.moving||(d.m>0?null:0)}}
 // Letzter bekannter Ort des Tages.
 function night(d){let t=-Infinity,p=null;for(const r of d.items){const q=r.pts?.at(-1),e=r.end??r.start;if(q&&e!=null&&e>=t){t=e;p=q}}return p}
 /* Häufigster Ort je Jahr, bei wenigen Tagen der über alle Jahre. So stört ein Umzug nicht. */
 function homes(ds){
  const all=R.home(ds),years=new Map();for(const d of ds){const y=d.day.slice(0,4);years.has(y)?years.get(y).push(d):years.set(y,[d])}
  const at=new Map([...years].map(([y,a])=>[y,a.length>=60?R.home(a):all]));return day=>at.get(day.slice(0,4))||all
 }
 /* Reisen erkennen: aufeinanderfolgende Nächte weiter als 30 km vom häufigsten Ort. Der Rückreisetag zählt dazu. */
 function find(ds){
  ds=dated(ds);if(!ds.length)return []
  const by=new Map(ds.map(d=>[d.day,d])),home=homes(ds),away=d=>{const p=night(d),h=home(d.day);return !!(p&&h&&K.meters(p,h)>AWAY)}
  const out=[];let run=null
  const close=()=>{if(!run)return;const next=R.iso(run.b+DAY);if(by.has(next)&&!away(by.get(next)))run.b+=DAY;const n=(run.b-run.a)/DAY+1;if(n>=2&&n<=LONG)out.push({from:R.iso(run.a),to:R.iso(run.b)});run=null}
  for(const d of ds){const t=R.ms(d.day);if(away(d)){if(run&&t-run.b<=PAUSE*DAY)run.b=t;else{close();run={a:t,b:t}}}else if(night(d))close()}
  close();return out.reverse()
 }
 /* Ein Zeitraum als Liste von Reisetagen, null = keine Aufzeichnung. */
 function trip(ds,from,to){
  const a=R.ms(from),n=Math.round((R.ms(to)-a)/DAY)+1,by=new Map(ds.map(d=>[d.day,d])),list=Array.from({length:Math.max(0,n)},(_,i)=>by.get(R.iso(a+i*DAY))||null)
  return {from,to,n,list,has:list.filter(Boolean)}
 }
 const series=(t,key)=>t.list.map(d=>d&&VALUES[key].get(d))
 function total(v){let s=0;return v.map(x=>s+=x??0)}
 const tracks=t=>t.has.flatMap(d=>d.items.filter(r=>r.kind==='track'&&r.pts?.length>1))
 function facts(t){
  const add=k=>{const v=series(t,k).filter(x=>x!=null);return v.length?v.reduce((a,b)=>a+b,0):null},m=add('m'),best=t.has.reduce((a,d)=>!a||d.m>a.m?d:a,null)
  const first=t.has.flatMap(d=>d.items).filter(r=>r.pts?.length).sort((a,b)=>(a.start??Infinity)-(b.start??Infinity))[0]?.pts[0];let far=null
  if(first)for(const d of t.has)for(const r of d.items)for(const p of r.pts||[])far=Math.max(far||0,K.meters(first,p))
  const modes={};for(const d of t.has)for(const [k,v] of Object.entries(d.modes||{}))modes[k.slice(2)]=(modes[k.slice(2)]||0)+v.m
  return {days:t.n,has:t.has.length,m,mean:t.has.length?m/t.has.length:null,up:add('up'),moving:add('moving'),best:best?.m>0?best:null,far,mode:Object.entries(modes).sort((a,b)=>b[1]-a[1])[0]?.[0]||null}
 }
 /* Wege in Metern um die Mitte, an GPS-Lücken getrennt. Wege rund um den häufigsten Ort (home) entfallen,
    sonst schrumpft bei einer Flugreise der Urlaubsort zu einem Punkt. */
 function sketch(t,home=null,limit=2600){
  let rs=tracks(t);const far=p=>K.meters(p,home)>AWAY,out=home?rs.filter(r=>r.pts.some(far)):[];if(out.length)rs=out;const kept=out.length?far:()=>true
  const n=rs.reduce((s,r)=>s+r.pts.length,0),step=Math.max(1,Math.ceil(n/limit)),ref=rs[0]?.pts[0];if(!ref)return null
  const cos=Math.cos(ref[0]*Math.PI/180),at=p=>[E.wrap(p[1]-ref[1])*111320*cos,-(p[0]-ref[0])*111320],lines=[],nights=[]
  for(const r of rs){let l=[];r.pts.forEach((p,i)=>{const cut=i&&E.gap(r.pts[i-1],p);if(cut){if(l.length>1)lines.push(l);l=[]}if(!l.length||i%step===0||i===r.pts.length-1||E.gap(p,r.pts[i+1]||p))l.push(at(p))});if(l.length>1)lines.push(l)}
  for(const d of t.has.slice(0,-1)){const p=night(d);if(p&&kept(p))nights.push(at(p))}
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const [x,y] of [...lines.flat(),...nights]){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  return lines.length?{lines,nights,start:lines[0][0],end:lines.at(-1).at(-1),x:(x0+x1)/2,y:(y0+y1)/2,w:x1-x0,h:y1-y0}:null
 }
 // Vorschlag für B: ähnlich lange Reise.
 const twin=(list,a)=>list.filter(x=>x!==a).reduce((b,x)=>{const s=Math.abs(Math.log(len(x)/len(a)));return !b||s<b.s?{s,x}:b},null)?.x
 const len=x=>(R.ms(x.to)-R.ms(x.from))/DAY+1

 /* ---------- Ansicht ---------- */
 const S={a:null,b:null,key:'m',sum:false,own:false};let root=null,all=[],found=[],home=()=>null,A=null,B=null,cur=-1,ro=null
 const span=x=>x.from===x.to?date(x.from):date(x.from)+' bis '+date(x.to),plural=n=>n+(n===1?' Tag':' Tage')
 const show=(v,k)=>v==null?'keine Daten':k==='m'?dist(v):k==='up'?num(v,0)+' m':time(v),time=v=>v<5400?num(v/60,0)+' min':num(v/3600,1)+' h'
 function defaults(){
  // Eigene Wahl behalten, auch wenn ältere Jahre nachladen.
  if(S.own&&S.a&&S.b)return
  const last=all.at(-1).day,back=n=>R.iso(R.ms(last)-n*DAY)
  S.a=found[0]?{...found[0]}:{from:back(6),to:last};const t=found[0]&&twin(found,found[0]),n=len(S.a)
  S.b=t?{...t}:{from:R.iso(R.ms(S.a.from)-n*DAY),to:R.iso(R.ms(S.a.from)-DAY)}
 }
 function mount(el,every){
  ro?.disconnect();root=el;if(!root)return
  all=dated(every);if(all.length<4){root.remove();document.querySelector('[data-goto=tripDays]')?.remove();return}
  found=find(all);home=homes(all);defaults()
  const picker=w=>'<fieldset class="jr-side" data-side="'+w+'"><legend><i class="tc-'+w+'"></i>Reise '+w.toUpperCase()+'</legend><label class="jr-trip">Erkannte Reisen<select data-trip></select></label><label>Von<input type="date" data-from></label><label>Bis<input type="date" data-to></label></fieldset>'
  root.innerHTML='<div class="row spread vl-head"><h2>Reisen vergleichen</h2><div class="seg" role="group" aria-label="Vergleichswert">'+Object.entries(VALUES).map(([k,v])=>'<button type="button" data-jv="'+k+'" aria-pressed="'+(S.key===k)+'">'+v.name+'</button>').join('')+'</div></div>'+
   '<p class="muted">'+(found.length?'Als Reise gilt, wenn du mindestens eine Nacht weiter als '+dist(AWAY)+' von deinem häufigsten Ort warst. Du kannst auch jeden anderen Zeitraum wählen.':'Bisher ist keine Reise mit Übernachtung erkannt. Wähle zwei Zeiträume, die du vergleichen willst.')+'</p>'+
   '<div class="jr-pick">'+picker('a')+picker('b')+'</div><p class="jr-error" role="alert" hidden></p><div class="jr-maps"></div><div class="jr-mode"><div class="seg" role="group" aria-label="Darstellung"><button type="button" data-sum="0" aria-pressed="'+!S.sum+'">Je Tag</button><button type="button" data-sum="1" aria-pressed="'+S.sum+'">Aufsummiert</button></div></div>'+
   '<div class="vl-plot jr-plot"></div><div class="tc-facts jr-facts"></div><div class="row wrap vl-foot"><a class="pill" href="#reisen">Alle Reisen</a><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-open="a">Tage von Reise A</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-open="b">Tage von Reise B</button></div>'
  root.onchange=e=>{const w=e.target.closest('[data-side]')?.dataset.side;if(!w)return
   if('trip' in e.target.dataset){const t=found[+e.target.value];if(e.target.value===''||!t)return;S[w]={...t}}
   else{const s=root.querySelector('[data-side='+w+']'),from=s.querySelector('[data-from]').value,to=s.querySelector('[data-to]').value,bad=!from||!to?'Bitte beide Tage angeben.':to<from?'Der letzte Tag liegt vor dem ersten.':len({from,to})>LONG?'Bitte höchstens '+LONG+' Tage wählen.':''
    const er=root.querySelector('.jr-error');er.textContent=bad;er.hidden=!bad;if(bad)return;S[w]={from,to}}
   S.own=true;load()}
  root.onclick=e=>{const q=k=>e.target.closest('[data-'+k+']')?.dataset[k],k=q('jv'),s=q('sum'),o=q('open')
   if(k||s){if(k)S.key=k;else S.sum=s==='1';for(const b of root.querySelectorAll('[data-jv]'))b.setAttribute('aria-pressed',b.dataset.jv===S.key);for(const b of root.querySelectorAll('[data-sum]'))b.setAttribute('aria-pressed',(b.dataset.sum==='1')===S.sum);draw()}
   else if(o){const t=S[o];selectedDay=trip(all,t.from,t.to).has.at(0)?.day||selectedDay;filter={s:t.from,u:t.to};page=0;location.hash='tage'}}
  let w=0;ro=new ResizeObserver(()=>{if(!root.isConnected)return ro.disconnect();if(root.clientWidth&&root.clientWidth!==w){w=root.clientWidth;requestAnimationFrame(()=>{if(root.isConnected){maps(false);draw()}})}});load();w=root.clientWidth;ro.observe(root)
 }
 function load(){
  for(const w of ['a','b']){const s=root.querySelector('[data-side='+w+']'),t=S[w],k=found.findIndex(x=>x.from===t.from&&x.to===t.to),sel=s.querySelector('select')
   sel.innerHTML=(k<0?'<option value="" selected>Eigener Zeitraum</option>':'')+found.map((x,i)=>'<option value="'+i+'"'+(i===k?' selected':'')+'>'+esc(span(x))+' · '+plural(len(x))+'</option>').join('')
   s.querySelector('.jr-trip').hidden=!found.length
   for(const [f,v] of [['from',t.from],['to',t.to]]){const i=s.querySelector('[data-'+f+']');i.min=all[0].day;i.max=all.at(-1).day;i.value=v}}
  const er=root.querySelector('.jr-error');er.hidden=true;er.textContent=''
  A=trip(all,S.a.from,S.a.to);B=trip(all,S.b.from,S.b.to);cur=-1;maps(true);draw()
 }
 /* Beide Reisen als Linie, im selben Maßstab nebeneinander. */
 function maps(fresh){
  const el=root.querySelector('.jr-maps'),s=[sketch(A,home(A.from)),sketch(B,home(B.from))];if(!s[0]&&!s[1]){el.innerHTML='';return}
  const gap=12,W=Math.max(130,Math.floor((root.querySelector('.jr-plot').clientWidth-gap)/2)),H=Math.round(Math.min(280,W*.8)),P=20,k=Math.max(200,...s.filter(Boolean).flatMap(q=>[q.w/(W-2*P),q.h/(H-2*P-14)]).map(v=>v*100))/100
  const unit=cfg.unit==='mi'?1609.344:1000,most=W*.4*k/unit,p=10**Math.floor(Math.log10(most)),bar=[5,2,1].map(q=>q*p).find(q=>q<=most)||p,px=bar*unit/k
  el.innerHTML=s.map((q,i)=>{const w='ab'[i],t=i?B:A;if(!q)return '<figure><div class="jr-none" style="height:'+H+'px">Kein aufgezeichneter Weg</div><figcaption>'+esc(span(t))+'</figcaption></figure>'
   const x=v=>(W/2+(v-q.x)/k).toFixed(1),y=v=>((H-14)/2+(v-q.y)/k).toFixed(1),d=q.lines.map(l=>'M'+l.map(p=>x(p[0])+' '+y(p[1])).join('L')).join('')
   return '<figure><svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Wege von Reise '+w.toUpperCase()+', '+esc(span(t))+'"><path class="jr-way '+w+(fresh&&!Motion.still()?' in':'')+'" pathLength="1" d="'+d+'"/>'+q.nights.map(n=>'<circle class="jr-night '+w+'" cx="'+x(n[0])+'" cy="'+y(n[1])+'" r="3.5"/>').join('')+
    '<circle class="jr-start '+w+'" cx="'+x(q.start[0])+'" cy="'+y(q.start[1])+'" r="5"/><path class="jr-bar" d="M'+(W-12-px).toFixed(1)+' '+(H-14)+'v4h'+px.toFixed(1)+'v-4"/><text x="'+(W-12)+'" y="'+(H-20)+'" text-anchor="end">'+num(bar,bar<1?1:0)+' '+cfg.unit+'</text></svg><figcaption>'+esc(span(t))+'</figcaption></figure>'}).join('')+'<p class="muted jr-note">Gleicher Maßstab. Großer Punkt: Beginn der Linie, kleine Punkte: Übernachtungen. Wege in der Nähe deines häufigsten Orts sind weggelassen.</p>'
 }
 const known=m=>m&&MODES[modeKey(m)]?m:null // ohne erkannte Fortbewegung steht dort nur die Quelle, etwa „GPX“
 function table(){
  const a=facts(A),b=facts(B),row=(n,p,q,f,diff=true)=>p==null&&q==null?'':'<tr><th scope="row">'+n+'</th><td>'+(p==null?'–':f(p))+'</td><td>'+(q==null?'–':f(q))+'</td><td>'+(!diff||p==null||q==null?'–':(q-p>0?'+':q-p<0?'−':'')+f(Math.abs(q-p)))+'</td></tr>',m=v=>num(v,0)+' m'
  root.querySelector('.jr-facts').innerHTML='<div class="vl-table" tabindex="0" role="region" aria-label="Reisen im Vergleich"><table><thead><tr><th scope="col">Wert</th><th scope="col">Reise A</th><th scope="col">Reise B</th><th scope="col">Unterschied</th></tr></thead><tbody>'+
   row('Dauer',a.days,b.days,plural)+row('Tage mit Daten',a.has,b.has,v=>num(v,0))+row('Strecke',a.m,b.m,dist)+row('Strecke je Tag mit Daten',a.mean,b.mean,dist)+row('Aufstieg',a.up,b.up,m)+row('In Bewegung',a.moving,b.moving,time)+row('Längster Tag',a.best?.m,b.best?.m,dist)+row('Am weitesten vom Start',a.far,b.far,dist)+row('Meist unterwegs',known(a.mode),known(b.mode),v=>esc(modeName(v)),false)+'</tbody></table></div>'
 }
 function draw(){
  if(!root||!A)return;table()
  const plot=root.querySelector('.jr-plot'),V=VALUES[S.key],raw=[series(A,S.key),series(B,S.key)],v=S.sum?raw.map(total):raw,n=Math.max(A.n,B.n),f=S.key==='m'?(cfg.unit==='mi'?1609.344:1000):S.key==='moving'?3600:1,unit=S.key==='m'?cfg.unit:S.key==='moving'?'h':'m'
  if(!raw.flat().some(x=>x!=null)){plot.innerHTML='<p class="muted">Für beide Zeiträume liegt hier kein Messwert vor.</p>';return}
  const W=Math.max(260,plot.clientWidth),H=W<520?220:260,L=46,Q=10,T=18,F=36,top=Math.max(...v.flat().map(x=>x||0))/f||1,p=10**Math.floor(Math.log10(top/3)),step=[1,2,2.5,5,10].map(k=>k*p).find(k=>top/k<=4.5),hi=Math.ceil(top/step-1e-9)*step
  const cw=(W-L-Q)/n,x=i=>L+cw*(i+.5),y=q=>H-F-(H-F-T)*q/f/hi,bw=Math.max(1,Math.min(22,cw*.36)),every=Math.ceil(n/Math.max(2,Math.floor((W-L-Q)/34)))
  const bars=(s,w)=>s.map((q,i)=>{const c=x(i)+(w==='a'?-bw-.75:.75);return q==null?(i<(w==='a'?A:B).n?'<circle class="jr-gap" cx="'+(c+bw/2).toFixed(1)+'" cy="'+(H-F-4)+'" r="2"/>':''):q>0?'<rect class="jr-col '+w+'" x="'+c.toFixed(1)+'" y="'+y(q).toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+Math.max(1,H-F-y(q)).toFixed(1)+'" rx="'+Math.min(4,bw/3).toFixed(1)+'"/>':''}).join('')
  const line=(s,w)=>'<path class="tc-line '+w+'" d="M'+s.map((q,i)=>x(i).toFixed(1)+' '+y(q).toFixed(1)).join('L')+'"/><circle class="jr-start '+w+'" cx="'+x(s.length-1).toFixed(1)+'" cy="'+y(s.at(-1)).toFixed(1)+'" r="4"/>'
  plot.innerHTML='<svg class="vl-svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" tabindex="0" role="slider" aria-label="'+V.name+(S.sum?' aufsummiert':' je Reisetag')+' für beide Reisen, mit Pfeiltasten durchgehen" aria-valuemin="1" aria-valuemax="'+n+'" aria-valuenow="1"><g class="vl-grid">'+Array.from({length:Math.round(hi/step)+1},(_,i)=>i*step).map(q=>'<line x1="'+L+'" x2="'+(W-Q)+'" y1="'+y(q*f).toFixed(1)+'" y2="'+y(q*f).toFixed(1)+'"/><text x="'+(L-7)+'" y="'+(y(q*f)+4).toFixed(1)+'" text-anchor="end">'+num(q,step<1?(step<.1?2:1):step%1?1:0)+'</text>').join('')+'<text x="0" y="10">'+unit+'</text></g><rect class="jr-cur" y="'+T+'" width="'+cw.toFixed(1)+'" height="'+(H-F-T)+'" hidden/>'+
   (S.sum?line(v[1],'b')+line(v[0],'a'):bars(v[0],'a')+bars(v[1],'b'))+'<g class="vl-ax">'+Array.from({length:n},(_,i)=>i%every?'':'<text x="'+x(i).toFixed(1)+'" y="'+(H-F+16)+'" text-anchor="middle">'+(i+1)+'</text>').join('')+'<text x="'+(W-Q)+'" y="'+(H-3)+'" text-anchor="end">Reisetag</text></g></svg><div class="vl-tip" hidden></div>'
  const svg=plot.querySelector('svg'),tip=plot.querySelector('.vl-tip'),mark=plot.querySelector('.jr-cur')
  const at=i=>{cur=i;if(i<0){tip.hidden=true;mark.setAttribute('hidden','');return}
   mark.removeAttribute('hidden');mark.setAttribute('x',(x(i)-cw/2).toFixed(1))
   const say=k=>{const t=k?B:A;return i>=t.n?'schon zu Ende':(S.sum?show(v[k][i],S.key)+(t.list[i]?'':', heute keine Daten'):show(raw[k][i],S.key))},day=k=>{const t=k?B:A;return i<t.n?date(R.iso(R.ms(t.from)+i*DAY)):''}
   svg.setAttribute('aria-valuenow',i+1);svg.setAttribute('aria-valuetext','Reisetag '+(i+1)+', A '+say(0)+', B '+say(1))
   tip.innerHTML='<span>Reisetag '+(i+1)+'</span>'+[0,1].map(k=>'<b class="tc-v"><i class="tc-'+'ab'[k]+'"></i>'+say(k)+'</b>'+(day(k)?'<span>'+day(k)+'</span>':'')).join('');tip.hidden=false
   const w=tip.offsetWidth,l=x(i)+cw/2+8+w>W?x(i)-cw/2-w-8:x(i)+cw/2+8;tip.style.transform='translate('+Math.max(0,l).toFixed(0)+'px,'+T+'px)'}
  const hit=e=>{const r=svg.getBoundingClientRect(),i=Math.floor(((e.clientX-r.left)*W/r.width-L)/cw);return i<0||i>=n?-1:i}
  svg.onpointermove=svg.onpointerdown=e=>at(hit(e));svg.onpointerleave=e=>{if(e.pointerType==='mouse'&&!svg.matches(':focus'))at(-1)}
  svg.onkeydown=e=>{const i=Math.max(0,cur),j={ArrowRight:i+(cur<0?0:1),ArrowLeft:i-1,PageUp:i+7,PageDown:i-7,Home:0,End:n-1}[e.key];if(j!=null){e.preventDefault();at(Math.max(0,Math.min(n-1,j)))}else if(e.key==='Escape')at(-1)}
  if(cur>=0)at(Math.min(cur,n-1))
 }
 return {mount,find,homes,trip,series,total,facts,sketch,twin,get state(){return {...S,found}}}
})()
if(typeof module==='object')module.exports=Journey
