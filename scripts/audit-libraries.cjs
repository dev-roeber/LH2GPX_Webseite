/* Fragt die offene Schwachstellen-Datenbank OSV (osv.dev) nach allen festgelegten Bibliotheken:
   Backend (requirements.txt), Werkzeuge (package-lock.json) und die in dist/ mitgelieferten Dateien.
   Endet mit Fehler, sobald eine bekannte Lücke gemeldet ist. Läuft wöchentlich über .github/workflows/audit.yml. */
const fs=require('node:fs'),path=require('node:path')
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8')
// Geprüft und hier nicht ausnutzbar. Gilt nur, solange es keine korrigierte Version gibt; danach meldet sich die Lücke wieder.
const accepted={'GHSA-rr9w-vmjp-9cg9':'Pillow ImageMath: Das Backend benutzt ImageMath nicht (28.12.2026).'}
function libraries(){
 const list=[],add=(ecosystem,name,version,from)=>list.push({ecosystem,name,version,from})
 for(const m of read('backend/requirements.txt').matchAll(/^([\w.-]+)(?:\[[^\]]*\])?==([^\s;\\]+)/gm))add('PyPI',m[1],m[2],'backend/requirements.txt')
 for(const [key,p] of Object.entries(JSON.parse(read('package-lock.json')).packages))if(key&&p.version)add('npm',key.split('node_modules/').pop(),p.version,'package-lock.json')
 for(const [file,name,mark] of [['maplibre-gl.js','maplibre-gl',/maplibre-gl-js\/blob\/v(\d+\.\d+\.\d+)\//],['mediabunny.js','mediabunny',/mediabunny (\d+\.\d+\.\d+) /]]){
  const m=mark.exec(read('dist/'+file).slice(0,1000));if(!m)throw Error('Keine Version im Kopf von dist/'+file)
  add('npm',name,m[1],'dist/'+file)
 }
 return list
}
async function ask(url,body){
 for(let i=1;;i++)try{
  const r=await fetch(url,{method:body?'POST':'GET',body:body&&JSON.stringify(body),signal:AbortSignal.timeout(30000)})
  if(!r.ok)throw Error('OSV antwortet mit '+r.status)
  return await r.json()
 }catch(e){if(i===3)throw e;await new Promise(ok=>setTimeout(ok,i*5000))}
}
async function main(){
 const list=libraries(),{results}=await ask('https://api.osv.dev/v1/querybatch',{queries:list.map(l=>({package:{ecosystem:l.ecosystem,name:l.name},version:l.version}))})
 if(results?.length!==list.length)throw Error('OSV-Antwort unvollständig')
 let found=0
 for(const [i,r] of results.entries())for(const {id} of r.vulns||[]){
  const l=list[i],v=await ask('https://api.osv.dev/v1/vulns/'+encodeURIComponent(id))
  if(v.withdrawn)continue
  const fixed=(v.affected||[]).filter(a=>a.package?.name===l.name).flatMap(a=>a.ranges||[]).filter(x=>x.type!=='GIT').flatMap(x=>x.events).map(e=>e.fixed).filter(Boolean)
  if(accepted[id]&&!fixed.length){console.log(`Bekannt und hier ohne Wirkung: ${id} ${accepted[id]}`);continue}
  found++;console.log(`${l.name} ${l.version} (${l.from}): ${id} ${v.summary||''}${fixed.length?' · behoben in '+[...new Set(fixed)].join(', '):''} · https://osv.dev/${id}`)
 }
 console.log(`${list.length} Bibliotheken geprüft, ${found} offene Lücken`)
 if(found)process.exitCode=1
}
module.exports={libraries}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})
