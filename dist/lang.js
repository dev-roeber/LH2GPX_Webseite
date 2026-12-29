'use strict'
/* Sprache der Oberfläche: Deutsch oder Englisch. Der Code bleibt deutsch geschrieben. Auf Englisch übersetzt diese Datei alles,
   was auf der Seite erscheint, nach dem Wörterbuch lang-en.js, noch bevor es gezeichnet wird. Auf Deutsch tut sie nichts.
   Texte außerhalb der Seite (PDF, umbrochener Text auf Zeichenflächen) laufen über Lang.t(). translate="no" nimmt Bereiche aus.
   Reihenfolge: ?lang= in der Adresse, gespeicherte Wahl, sonst die Browsersprache. Die gilt nur auf Seiten, die nicht in Suchmaschinen
   stehen, und für Angemeldete: Google liest mit englischem Browser und soll die deutschen Seiten deutsch sehen. */
const Lang=(()=>{
 const KEY='lh2gpx-lang',root=document.documentElement,ok=v=>v==='de'||v==='en'?v:null
 let stored=null,acct=false
 try{const q=ok(new URLSearchParams(location.search).get('lang'));if(q)localStorage.setItem(KEY,q);stored=q||ok(localStorage.getItem(KEY));acct=localStorage.getItem('lh2gpx-acct')==='1'}catch{}
 const guess=()=>(acct||document.querySelector('meta[name=robots][content*=noindex]'))&&!/^de\b/i.test(navigator.language||'de')?'en':'de'
 const lang=stored||guess()
 function set(v){if(!ok(v)||v===lang)return
  try{localStorage.setItem(KEY,v)}catch{}
  const u=new URL(location.href);u.searchParams.delete('lang');if(u.href!==location.href)history.replaceState(history.state,'',u);location.reload()} // Neuladen statt umbauen: Karte, Zahlen und Texte kommen so aus einem Guss
 /* data-lang="en": Auswahl in den Einstellungen. data-lang-toggle: Knopf „English“/„Deutsch“; als Link führt er Gäste von der deutschen
    Startseite auf en.html. Von dort (data-lang-page) geht es in derselben Sprache weiter. */
 const page=ok(root.dataset.langPage),keep=v=>{try{localStorage.setItem(KEY,v)}catch{}}
 addEventListener('click',e=>{const b=e.target.closest?.('[data-lang],[data-lang-toggle],a[href]');if(!b)return
  if(page){if(b.localName==='a'&&b.origin===location.origin&&!b.getAttribute('href').startsWith('#'))keep(b.dataset.langTo||page)}
  else if(b.dataset.lang){e.preventDefault();set(b.dataset.lang)}
  else if('langToggle' in b.dataset){if(lang==='de'&&b.localName==='a')return keep('en');e.preventDefault();set(lang==='de'?'en':'de')}
 })
 if(page||lang==='de')return {lang:page||lang,set,t:s=>s}

 root.lang='en'
 let exact=null,patterns=[]
 const words=s=>s.replace(/\{\}|[^A-Za-zÄÖÜäöüß]/g,'').length
 function learn(){
  if(exact)return true
  if(typeof LANG_EN==='undefined')return false
  exact=new Map(Object.entries(LANG_EN))
  for(const [de,en] of [...exact])if(de.startsWith('· ')&&!exact.has(de.slice(2)))exact.set(de.slice(2),en&&en.slice(2)) // auch ohne den Trennpunkt davor
  for(const [de,en] of exact)if(de.includes('{}')){
   const parts=de.split('{}'),last=parts.length-2
   patterns.push({en:en||de,need:parts.reduce((a,b)=>b.length>a.length?b:a),weight:words(de),
    re:new RegExp('^'+parts.map(p=>p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).reduce((a,p,i)=>a+(i-1===last?'(.*)':'(.*?)')+p)+'$','s')})
  }
  patterns.sort((a,b)=>b.weight-a.weight);return true
 }
 const seen=new Map()
 // Kurze Muster wie „in {}“ gelten nur, wenn ein Wert eine Zahl oder selbst bekannt ist, sonst träfen sie fremde Namen.
 function match(s,use){
  for(const p of patterns){
   if(!use(p)||!s.includes(p.need))continue
   const m=p.re.exec(s);if(!m)continue
   let sure=p.weight>5;const vals=m.slice(1).map(v=>{const t=v.trim()?whole(v):v;if(t!==v||/\d/.test(v))sure=true;return t})
   if(!sure)continue
   let i=0;const out=p.en.replace(/\{\}/g,()=>vals[i++]??'');return p.en.startsWith('{}')&&m[1]!==s.slice(0,m[1].length)?out[0].toUpperCase()+out.slice(1):out
  }
 }
 function find(s){ // s ohne Rand, Leerzeichen vereinheitlicht; undefined = unbekannt
  const hit=exact.get(s);if(hit!==undefined)return hit||s
  const strong=match(s,p=>p.weight>5);if(strong!==undefined)return strong
  if(s.includes(' · ')){const a=s.split(' · '),b=a.map(x=>x.trim()?whole(x):x);if(a.some((x,i)=>x!==b[i]))return b.join(' · ')}
  const when=/^(.+), (\S+ \d{4})$/.exec(s);if(when){const a=whole(when[1]),b=whole(when[2]);if(a!==when[1]||b!==when[2])return a+', '+b} // „Sylt, Nordsee, Juli 2025“
  const edge=/^([^A-Za-zÄÖÜäöüß\d]+)(.+)$/s.exec(s)||/^()(.+?)( ·|:|,)$/s.exec(s)
  if(edge){const t=find(edge[2]);if(t!==undefined)return edge[1]+t+(edge[3]||'')}
  const count=/^(\D+) (\d[\d.,]*( \S{1,4})?)$/.exec(s);if(count&&exact.get(count[1]))return exact.get(count[1])+' '+count[2] // „Zu Fuß 1,3 km“
  if(s.includes(', ')){const a=s.split(', '),b=a.map(whole);if(a.every((x,i)=>x!==b[i]||!/[a-zäöüß]{3}/i.test(x)||x in LANG_EN)&&a.some((x,i)=>x!==b[i]))return b.join(', ')} // Aufzählung: nur wenn jeder Teil bekannt ist
  const lines=s.split(/(?<=[^.\d][.!?]) (?=[A-ZÄÖÜ])/);if(lines.length>1){const b=lines.map(whole);if(b.some((x,i)=>x!==lines[i]))return b.join(' ')} // mehrere Sätze
  if(s.length<90)return match(s,p=>p.weight<=5)
 }
 function whole(raw){
  const s=raw.replace(/[\s\u00a0]+/g,' ').trim();if(!s||!/[A-Za-zÄÖÜäöüß]{2}/.test(s))return raw
  let out=seen.get(s)
  if(out===undefined){out=find(s)??null;if(seen.size>4000)seen.clear();seen.set(s,out)}
  return out===null||out===s?raw:raw.match(/^[\s\u00a0]*/)[0]+out+raw.match(/[\s\u00a0]*$/)[0]
 }
 const t=s=>typeof s==='string'&&s&&learn()?whole(s):s

 /* Zahlen, Daten und Ländernamen: der Code fragt nach Deutsch, bekommt hier englische Formate (Tag vor Monat, 24 Stunden). */
 const loc=l=>typeof l==='string'&&/^de\b/i.test(l)||Array.isArray(l)&&/^de\b/i.test(l[0])?'en-GB':l
 for(const [o,names] of [[Number.prototype,['toLocaleString']],[Date.prototype,['toLocaleString','toLocaleDateString','toLocaleTimeString']],[String.prototype,['toLocaleUpperCase','toLocaleLowerCase']]])
  for(const n of names){const f=o[n];o[n]=function(l,...a){return f.call(this,loc(l),...a)}}
 for(const n of ['NumberFormat','DateTimeFormat','Collator','PluralRules','RelativeTimeFormat','ListFormat','DisplayNames'])if(Intl[n])
  Intl[n]=new Proxy(Intl[n],{construct:(C,[l,...a],N)=>Reflect.construct(C,[loc(l),...a],N),apply:(C,me,[l,...a])=>Reflect.apply(C,me,[loc(l),...a])})
 for(const n of ['alert','confirm','prompt']){const f=window[n];if(f)window[n]=(s,...a)=>f.call(window,t(s),...a)}
 if(navigator.share){const f=navigator.share.bind(navigator);try{navigator.share=d=>f(d?.text?{...d,text:d.text.split('\n').map(t).join('\n')}:d)}catch{}}
 for(const C of [window.CanvasRenderingContext2D,window.OffscreenCanvasRenderingContext2D])if(C)
  for(const n of ['fillText','strokeText','measureText']){const f=C.prototype[n];C.prototype[n]=function(s,...a){return f.call(this,t(s),...a)}}

 const ATTR=['aria-label','title','placeholder','alt','aria-valuetext','aria-description','label'],SKIP='script,style,textarea,[translate=no]'
 const done=new WeakMap(),attrs=new WeakMap()
 function text(n){
  if(done.get(n)===n.data)return
  const v=whole(n.data);if(v===n.data)return
  const p=n.parentElement;if(!p||p.closest(SKIP))return
  if(p.localName==='option'&&!p.hasAttribute('value'))p.setAttribute('value',p.value) // sonst wäre der übersetzte Text der Wert
  done.set(n,v);n.data=v
 }
 function attr(el,k){
  const raw=el.getAttribute(k);if(!raw)return
  let own=attrs.get(el);if(own?.[k]===raw)return
  const v=whole(raw);if(v===raw||el.closest('[translate=no]'))return
  if(!own)attrs.set(el,own={});own[k]=v;el.setAttribute(k,v)
 }
 function tree(n){
  if(n.nodeType===3)return text(n)
  if(n.nodeType!==1&&n.nodeType!==11)return
  if(n.nodeType===1){if(n.localName==='script'||n.localName==='style')return;for(const k of ATTR)if(n.hasAttribute(k))attr(n,k)}
  for(let c=n.firstChild;c;c=c.nextSibling)tree(c)
 }
 const watch=new MutationObserver(list=>{if(!learn())return
  for(const m of list){if(m.type==='characterData')text(m.target);else if(m.type==='attributes')attr(m.target,m.attributeName);else for(const n of m.addedNodes)tree(n)}})
 watch.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTR})
 // Das Wörterbuch lädt vor dem Seiteninhalt, damit kein deutscher Text aufblitzt.
 const own=document.currentScript?.src,src=own?own.replace(/lang\.js/,'lang-en.js'):'lang-en.js'
 if(document.readyState==='loading')document.write('<script src="'+src+'"><\/script>')
 addEventListener('DOMContentLoaded',()=>{if(learn())tree(root)
  for(const b of document.querySelectorAll('[data-lang-toggle]')){b.translate=false;b.lang='de';b.textContent='Deutsch'}})
 return {lang,set,t}
})()
