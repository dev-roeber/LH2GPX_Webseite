const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path')
/* Ein Hash über dist/: Cache-Name in sw.js und Release-Kennung der Fehlermeldungen in report.js (erste 8 Stellen). */
const dir=path.join(__dirname,'../dist')
const marks={'sw.js':[/^const name='lh2gpx-web-[^']+'/m,h=>"const name='lh2gpx-web-"+h+"'"],'report.js':[/release:'ui-[^']+'/,h=>"release:'ui-"+h.slice(0,8)+"'"]}
const read=name=>fs.readFileSync(path.join(dir,name),'utf8')
for(const name in marks)if(!marks[name][0].test(read(name)))throw Error('Missing release marker in '+name)
const hash=crypto.createHash('sha256')
for(const name of fs.readdirSync(dir).sort()){
 const file=path.join(dir,name)
 if(!fs.statSync(file).isFile())throw Error('Unexpected non-file in dist: '+name)
 const mark=marks[name],bytes=mark?Buffer.from(read(name).replace(mark[0],mark[1]('0'.repeat(24)))):fs.readFileSync(file)
 hash.update(name+'\0'+bytes.length+'\0');hash.update(bytes)
}
const id=hash.digest('hex').slice(0,24)
for(const name in marks){
 const source=read(name),next=source.replace(marks[name][0],marks[name][1](id))
 if(process.argv.includes('--check')){if(source!==next){console.error('Run node scripts/cache-release.cjs and commit dist/sw.js and dist/report.js');process.exit(1)}}
 else fs.writeFileSync(path.join(dir,name),next)
}
