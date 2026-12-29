/* Baut dist/beispiel-zeitachse.json: die erfundene Demo-Woche im Format des Android-Exports, für den Konverter. */
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),d=path.join(__dirname,'../dist')
const metres=require(d+'/camera.js').metres,read=f=>fs.readFileSync(d+'/'+f,'utf8')
const week=vm.runInNewContext(read('demo-week-routes.js')+'\n'+read('demo-week.js')+'\nDemoWeek.WEEK',{ShowMap:{metres}})
const iso=t=>new Date(t).toISOString(),at=p=>p[0].toFixed(5)+'°, '+p[1].toFixed(5)+'°',segments=[]
for(const day of week)for(const seg of day.segs){
 const pts=seg.filter((p,i)=>i%4===0||i===seg.length-1)
 segments.push({startTime:iso(pts[0][2]),endTime:iso(pts.at(-1)[2]),timelinePath:pts.map(p=>({point:at(p),time:iso(p[2])}))})
}
fs.writeFileSync(d+'/beispiel-zeitachse.json',JSON.stringify({semanticSegments:segments}))
