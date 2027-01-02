/* Eine Quelle für die Version: der oberste Eintrag in releases.json. Dieses Skript trägt die Nummer überall ein und
   schreibt die Seiten neuigkeiten.html und whats-new.html. Ablauf für eine Änderung: docs/VERSIONEN.md
   node scripts/version.cjs                  eintragen und Seiten schreiben
   node scripts/version.cjs --check          nur prüfen
   node scripts/version.cjs --since <Commit> verlangt eine höhere Version, wenn sich Website oder Backend geändert haben
   node scripts/version.cjs --notes          Text der neuesten Version für das GitHub-Release */
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process')
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8')
const BASE='https://lh2gpx.devroeber.de/',RE=/^(\d+)\.(\d+)\.(\d+)(?:-([a-z]+)\.(\d+))?$/,ARTS=['neu','besser','behoben']
const key=v=>{const m=v.match(RE);return[+m[1],+m[2],+m[3],m[4]?0:1,+(m[5]||0)]}
const compare=(a,b)=>{const x=key(a),y=key(b);for(let i=0;i<5;i++)if(x[i]!==y[i])return x[i]-y[i];return 0}
function validate(list){
 const bad=m=>{throw Error('releases.json: '+m)}
 if(!Array.isArray(list)||!list.length)bad('leer')
 list.forEach((r,i)=>{
  if(!RE.test(r.version))bad('Version '+r.version);if(!/^\d{4}-\d\d-\d\d$/.test(r.datum)||isNaN(Date.parse(r.datum)))bad(r.version+': Datum')
  if(!r.de||!r.en)bad(r.version+': Titel auf Deutsch und Englisch nötig');if(!r.punkte?.length)bad(r.version+': mindestens ein Punkt')
  for(const p of r.punkte)if(!ARTS.includes(p.art)||!p.de||!p.en)bad(r.version+': Punkt braucht art ('+ARTS.join(', ')+'), de und en')
  const n=list[i+1];if(n&&(compare(r.version,n.version)<=0||r.datum<n.datum))bad(r.version+' muss neuer sein als '+n.version)
 });return list
}
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const T={
 de:{file:'neuigkeiten.html',from:'impressum.html',title:'Neuigkeiten und Versionen · LH2GPX',desc:'Was sich bei LH2GPX geändert hat: alle Versionen der Website mit Datum, neuen Funktionen und behobenen Fehlern.',h1:'Neuigkeiten',tag:'Versionen',lead:'Was sich auf der Website geändert hat, die neueste Version zuerst.',now:'Aktuelle Version',days:'Nach Tagen',arts:{neu:'Neu',besser:'Besser',behoben:'Behoben'},
  how:'Die erste Zahl steigt bei einem großen Umbau, die zweite bei neuen Funktionen, die dritte bei Verbesserungen und behobenen Fehlern. Die Nummern 1.1.0 bis 2.53.1 wurden am 2. Januar 2027 nachträglich vergeben. Die Apps für iPhone und Android haben eigene Nummern.',how1:'So sind die Nummern aufgebaut',count:n=>n===1?'1 Version':n+' Versionen',locale:'de-DE',app:'App öffnen'},
 en:{file:'whats-new.html',from:'export-google-timeline.html',title:'What’s New and Version History · LH2GPX',desc:'What has changed in LH2GPX: every version of the website with its date, new features and bug fixes.',h1:'What’s new',tag:'Versions',lead:'What has changed on the website, newest version first.',now:'Current version',days:'By day',arts:{neu:'New',besser:'Better',behoben:'Fixed'},
  how:'The first number goes up for a major rebuild, the second for new features, the third for improvements and bug fixes. Numbers 1.1.0 to 2.53.1 were assigned afterwards, on 2 January 2027. The iPhone and Android apps have their own numbers.',how1:'How the numbers work',count:n=>n===1?'1 version':n+' versions',locale:'en-GB',app:'Open app'}
}
const PARTNER={de:T.en.file,en:T.de.file}
function page(lang,list){
 const t=T[lang],src=read('dist/'+t.from),part=tag=>src.match(new RegExp('<'+tag+'[ >].*?</'+tag+'>','s'))[0].replaceAll(' aria-current="page"','')
 const url=BASE+t.file,alt=BASE+PARTNER[lang],day=(d,o)=>new Intl.DateTimeFormat(t.locale,{timeZone:'UTC',...o}).format(new Date(d))
 const long=d=>day(d,{day:'numeric',month:'long',year:'numeric'}),short=d=>day(d,{day:'numeric',month:'short'})
 let foot=part('footer').replace('href="'+t.file+'"','href="'+t.file+'" aria-current="page"')
 foot=foot.replace(lang==='de'?/href="[^"]+"( hreflang="en" lang="en")/:/href="[^"]+"( hreflang="de" lang="de")/,'href="'+PARTNER[lang]+'"$1')
 const days=[];for(const r of list){if(days.at(-1)?.d!==r.datum)days.push({d:r.datum,list:[]});days.at(-1).list.push(r)}
 const entry=r=>'<section class="rel" id="v'+r.version+'"><h3><a href="#v'+r.version+'">'+r.version+'</a> '+esc(r[lang])+'</h3><ul>'+[...r.punkte].sort((a,b)=>ARTS.indexOf(a.art)-ARTS.indexOf(b.art)).map(p=>'<li><span class="rel-tag rel-tag--'+p.art+'">'+t.arts[p.art]+'</span><span>'+esc(p[lang])+'</span></li>').join('')+'</ul></section>'
 const meta=[['property','og:type','website'],['property','og:site_name','LH2GPX'],['property','og:locale',lang==='de'?'de_DE':'en_US'],['property','og:locale:alternate',lang==='de'?'en_US':'de_DE'],['property','og:url',url],['property','og:title',t.title],['property','og:description',t.desc],['property','og:image',BASE+'og.png'],['property','og:image:secure_url',BASE+'og.png'],['property','og:image:type','image/png'],['property','og:image:width','1200'],['property','og:image:height','630'],['property','og:image:alt','LH2GPX'],['name','twitter:card','summary_large_image'],['name','twitter:title',t.title],['name','twitter:description',t.desc],['name','twitter:image',BASE+'og.png'],['name','twitter:image:alt','LH2GPX']].map(([a,k,v])=>'<meta '+a+'="'+k+'" content="'+esc(v)+'">').join('')
 const links='<link rel="canonical" href="'+url+'">'+[['de',T.de],['en',T.en],['x-default',T.en]].map(([l,x])=>'<link rel="alternate" hreflang="'+l+'" href="'+BASE+x.file+'">').join('')
 const now=list[0]
 return '<!doctype html><!-- Erzeugt von scripts/version.cjs aus releases.json, nicht von Hand ändern --><html lang="'+lang+'"'+(lang==='en'?' data-lang-page="en"':'')+' data-theme="system"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#f6f1e6" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0f1611" media="(prefers-color-scheme: dark)"><title>'+t.title+'</title><meta name="description" content="'+t.desc+'">'+links+meta+'<link rel="icon" href="mark.svg" type="image/svg+xml"><link rel="icon" href="app-192.png" sizes="192x192" type="image/png"><link rel="apple-touch-icon" href="app-180.png"><link rel="stylesheet" href="tokens.css"><link rel="stylesheet" href="components.css"><link rel="stylesheet" href="web.css"><link rel="stylesheet" href="showcase.css"><script src="report.js"></script><script src="motion.js"></script><script defer src="theme-sync.js"></script><script defer src="analytics.js"></script><script defer src="aura.js"></script></head>\n'+
 '<body class="show">'+src.match(/<a class="ui-skip.*?<\/a>/)[0]+'\n'+part('header')+'\n<main id="inhalt" class="show-main solo solo--wide" tabindex="-1"><article class="card md-box stack guide"><span class="tag">'+t.tag+'</span>\n<h1>'+t.h1+'</h1>\n<p class="g-lead">'+t.lead+'</p>\n'+
 '<p class="rel-now"><span>'+t.now+'</span><b data-app-version>'+now.version+'</b><time datetime="'+now.datum+'">'+long(now.datum)+'</time></p>\n'+
 '<div class="g-toc rel-days" role="navigation" aria-label="'+t.days+'">'+days.map(x=>'<a href="#d'+x.d+'">'+short(x.d)+'</a>').join('')+'</div>\n'+
 days.map((x,i)=>'<details class="rel-day" id="d'+x.d+'"'+(i<3?' open':'')+'><summary><h2>'+long(x.d)+'</h2><span>'+t.count(x.list.length)+'</span></summary>\n'+x.list.map(entry).join('\n')+'\n</details>').join('\n')+
 '\n<div class="g-faq"><details><summary>'+t.how1+'</summary><p>'+t.how+'</p></details></div>\n</article></main>'+foot+'</body></html>\n'
}
function outputs(list){
 const v=list[0].version,out=new Map(),swap=(f,re,to)=>{const s=out.get(f)??read(f);if(!re.test(s))throw Error(f+': Stelle für die Version fehlt');out.set(f,s.replace(re,(...m)=>m[1]+to+m[2]))}
 swap('package.json',/("version": ")[^"]+(")/,v)
 swap('package-lock.json',/(^\{\s*"name": "[^"]+",\s*"version": ")[^"]+(")/,v);swap('package-lock.json',/("packages": \{\s*"": \{\s*"name": "[^"]+",\s*"version": ")[^"]+(")/,v)
 swap('backend/app/version.py',/(VERSION = ")[^"]+(")/,v)
 for(const f of ['index.html','en.html','impressum.html'])swap('dist/'+f,/(data-app-version>)[^<]*(<)/,v)
 for(const l of ['de','en'])out.set('dist/'+T[l].file,page(l,list))
 return out
}
/** Der oberste nummerierte Abschnitt im technischen Protokoll, ohne Überschrift. */
const section=(log,v)=>log.split(/^(?=## )/m).find(s=>s.startsWith('## '+v+' · '))
module.exports={compare,validate,outputs,section,T}
if(require.main===module){
 const arg=process.argv[2],list=validate(JSON.parse(read('releases.json'))),now=list[0],die=m=>{console.error(m);process.exit(1)}
 if(!section(read('CHANGELOG.md'),now.version))die('CHANGELOG.md braucht einen Abschnitt „## '+now.version+' · '+now.datum.split('-').reverse().join('.')+' · …“')
 if(arg==='--notes')process.stdout.write(now.punkte.map(p=>'- '+T.de.arts[p.art]+': '+p.de).join('\n')+'\n\n'+section(read('CHANGELOG.md'),now.version).replace(/^.*\n/,'### Technisch\n'))
 else if(arg==='--since'){
  const git=(...a)=>execFileSync('git',a,{cwd:root,encoding:'utf8',maxBuffer:1<<26}),ref=process.argv[3]
  const changed=git('diff','--name-only',ref,'--','dist','backend',':!backend/tests').trim();if(!changed){console.log('Website und Backend unverändert, keine neue Version nötig');process.exit()}
  const old=JSON.parse(git('show',ref+':package.json')).version
  if(compare(now.version,old)<=0)die('Website oder Backend geändert, aber die Version ist noch '+old+'. Neuen Eintrag oben in releases.json und CHANGELOG.md anlegen, dann node scripts/version.cjs (docs/VERSIONEN.md).')
  console.log('Version '+old+' → '+now.version)
 }else for(const [f,s] of outputs(list)){
  if(arg==='--check'){if(!fs.existsSync(path.join(root,f))||read(f)!==s)die(f+' passt nicht zu Version '+now.version+'. node scripts/version.cjs ausführen.')}
  else fs.writeFileSync(path.join(root,f),s)
 }
}
