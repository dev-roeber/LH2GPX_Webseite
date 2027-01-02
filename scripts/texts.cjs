/* Sammelt alle sichtbaren deutschen Texte aus dist/, für das englische Wörterbuch dist/lang-en.js.
   Zusammengesetzte Texte werden zu Mustern mit {} an der Stelle jedes Wertes: 'Noch '+n+' Tage' → „Noch {} Tage“.
   node scripts/texts.cjs           listet, was im Wörterbuch noch fehlt
   node scripts/texts.cjs --all     listet alles */
const fs=require('node:fs'),path=require('node:path'),acorn=require('acorn')
const DIST=path.join(__dirname,'../dist')
/* Bleibt deutsch: Verwaltung, Rechtstexte und Ratgeber; en.html und die englischen Ratgeber sind schon englisch. */
const SKIP=/^(maplibre|mediabunny|lang|pdf|perf|scene3d|report|sw\.js|admin|datenschutz|impressum|neuigkeiten|whats-new|google-zeitachse|gps-heatmap|json-zu-gpx|convert\.js|en\.html|google-timeline|export-google|entdecken|redirect)/
const ATTR=/\s(?:aria-label|title|placeholder|alt|aria-valuetext|aria-description|label)=(?:"([^"]*)"|'([^']*)')/g
const ent=s=>s.replace(/&nbsp;/g,'\u00a0').replace(/&(amp|lt|gt|quot|shy|#39);/g,(_,k)=>({amp:'&',lt:'<',gt:'>',quot:'"',shy:'\u00ad','#39':"'"})[k])
const norm=s=>ent(s).replace(/[\s\u00a0]+/g,' ').replace(/(\{\}){2,}/g,'{}').trim()
const GERMAN=/[äöüßÄÖÜ„“]|\b(der|die|das|und|nicht|mit|von|vom|ein|eine|einen|kein|keine|für|bitte|auf|zum|zur|im|am|je|pro|nur|noch|aus|ab|bis|ist|sind|wird|hier|dein|deine|neu|alle|oder|ohne|beim|bei|seit|um|an|in|du|es|zu|vor|nach|als|gegen|insgesamt|gesamt)\b/
/* Wörter, die nur in den deutschen Texten des Wörterbuchs vorkommen, verraten auch kurze oder klein geschriebene Texte. */
const wordsOf=s=>s.toLowerCase().match(/[a-zäöüß]{3,}/g)||[]
let vocab=null
function known(t){
 if(!vocab){let d={};try{d=require(path.join(DIST,'lang-en.js'))}catch{}
  const en=new Set(Object.entries(d).flatMap(([k,v])=>wordsOf(v||k)));vocab=new Set(Object.keys(d).flatMap(wordsOf).filter(w=>!en.has(w)))}
 const bare=t.replace(/\{\}/g,' ').trim()
 if(!/[ A-ZÄÖÜäöüß]/.test(bare)||/[<>{}$]|\w[=(]|;\S|[-\w]+:[-\w#]|=>|^[.#\/&?]\S|\S\[/.test(bare)||/^\S+\.\w+$/.test(bare)||/[a-z]_[A-Z]/.test(bare)||/^([a-z]+[-_][\w-]*\s*)+$/.test(bare))return false
 return wordsOf(bare).some(w=>vocab.has(w))
}
/* Sichtbar ist, was nach Sprache aussieht; Kennungen, Klassen, Pfade und CSS nicht. */
function visible(t){
 if(/^[A-Za-z0-9+\/=]{200,}$/.test(t))return false // eingebettete Daten
 if(/^\S+\.(\w{3,4}|\{\})$/.test(t)&&/-/.test(t))return false
 if(known(t))return true
 const bare=t.replace(/\{\}/g,' ').trim()
 if(!/[A-Za-zÄÖÜäöüß]{2}/.test(bare))return false
 if(/^(https?:|\.|#|--|\/|data:|image\/|application\/|text\/)/.test(bare)||/[{}<>;=]|\w\(|=>|\$/.test(bare))return false
 if(/^[\w-]*[a-z\d][-_.:/][\w./:-]*\w$/.test(bare)&&!/^[A-Z][a-z]+(-[A-Z][a-z]+)+$/.test(bare))return false
 if(/^([A-Z][a-z]+){2,}$|^[a-z]+[A-Z]\w*$|^\{?\}? ?([kMG]B|km|km\/h|min|m|MB\/s|KB\/s)$/.test(bare))return false
 if(/[äöüßÄÖÜ„“…]/.test(bare)||GERMAN.test(bare))return true
 if(/^[A-ZÄÖÜ][a-zäöüß]{2,}/.test(bare))return true
 if(/^(Mo|Di|Mi|Do|Fr|Sa|So|Ja|An|Nr\.?|Std\.?|Min\.?|Uhr\.?)$/.test(bare)||/ [a-z]{4,}\b/.test(bare)&&/[A-Z]/.test(bare))return true
 return /^\{\} ?[a-zA-Z]{2,}|[a-z]{2,} \{\}|· /.test(t)&&/ /.test(t)
}
function split(text,put){
 if(/<[a-z/!]/i.test(text)||/^[^<]*>/.test(text)&&/["'=]/.test(text)){
  for(const m of text.matchAll(ATTR))put(norm(m[1]??m[2]))
  for(const part of text.replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/g,'<>').replace(/<!--[\s\S]*?-->/g,'<>').split(/<[^>]*>|^[^<>]*>|<[^>]*$/))put(norm(part))
 }else put(norm(text))
}
/* Alle Lesarten eines Ausdrucks als Text, höchstens 24. */
function forms(n){
 if(!n)return['{}']
 if(n.type==='Literal')return typeof n.value==='string'?[n.value]:['{}']
 if(n.type==='TemplateLiteral'){let out=[n.quasis[0].value.cooked];n.expressions.forEach((e,i)=>{out=cross(out,forms(e)).map(s=>s+n.quasis[i+1].value.cooked)});return out}
 if(n.type==='BinaryExpression'&&n.operator==='+')return cross(forms(n.left),forms(n.right))
 if(n.type==='ConditionalExpression')return[...new Set([...forms(n.consequent),...forms(n.alternate)])]
 if(n.type==='LogicalExpression'&&n.operator!=='&&')return[...new Set([...forms(n.left),...forms(n.right)])]
 if(n.type==='LogicalExpression')return[...new Set(['',...forms(n.right)])]
 return['{}']
}
// Zu viele Lesarten: Teile einzeln melden statt weglassen und mit einem Platzhalter weitermachen.
let spill=[]
const cross=(a,b)=>{if(a.length*b.length>24){spill.push(...a,...b);return['{}']}const out=[];for(const x of a)for(const y of b)out.push(x+y);return out}
function walk(n,put){
 if(!n||typeof n.type!=='string')return
 const text=['Literal','TemplateLiteral','ConditionalExpression','LogicalExpression'].includes(n.type)||n.type==='BinaryExpression'&&n.operator==='+'
 if(text){spill=[];const all=forms(n);for(const s of [...all,...spill])split(s,put)}
 if(n.type==='TaggedTemplateExpression')return
 const child=(c,inside)=>inside(c)
 const visit=c=>{ // Teile einer Kette nicht noch einmal einzeln melden, wohl aber, was tiefer in Werten steckt
  if(!c||typeof c.type!=='string')return
  if(text&&(c.type==='Literal'||c.type==='TemplateLiteral'||c.type==='ConditionalExpression'||c.type==='LogicalExpression'||c.type==='BinaryExpression'&&c.operator==='+'))inner(c)
  else walk(c,put)
 }
 const inner=c=>{if(c.type==='ConditionalExpression')walk(c.test,put);for(const k in c)each(c[k],visit)}
 const each=(v,f)=>{if(Array.isArray(v))v.forEach(f);else if(v&&typeof v==='object'&&v.type)f(v)}
 for(const k in n)if(k!=='key'||n.computed)each(n[k],visit)
}
function collect(){
 const out=new Map(),add=file=>t=>{t=t.replace(/^(\{\} ?)+(?=[·,;:|] )|( ?[·|])$/g,'').trim();for(const p of t.split(' · '))if(visible(p.trim())&&!out.has(p.trim()))out.set(p.trim(),file)}
 for(const file of fs.readdirSync(DIST).sort()){
  if(SKIP.test(file))continue
  const src=()=>fs.readFileSync(path.join(DIST,file),'utf8')
  if(file.endsWith('.js'))walk(acorn.parse(src(),{ecmaVersion:'latest',sourceType:/^\s*(import|export)\s/m.test(src())?'module':'script'}),add(file))
  if(file.endsWith('.html'))split(src(),add(file))
 }
 return out
}
module.exports={collect,norm}
if(require.main===module){
 let known={};try{known=require(path.join(DIST,'lang-en.js'))}catch{}
 let last='';for(const [t,f] of collect())if(process.argv.includes('--all')||!(t in known)){if(f!==last)console.log('## '+(last=f));console.log(t)}
}
