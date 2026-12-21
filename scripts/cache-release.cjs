const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path')
const dir=path.join(__dirname,'../dist'),sw=path.join(dir,'sw.js')
const source=fs.readFileSync(sw,'utf8'),pattern=/^const name='lh2gpx-web-[^']+'/m
if(!pattern.test(source))throw Error('Missing service worker cache marker')
const hash=crypto.createHash('sha256')
for(const name of fs.readdirSync(dir).sort()){
 const file=path.join(dir,name)
 if(!fs.statSync(file).isFile())throw Error('Unexpected non-file in dist: '+name)
 const bytes=name==='sw.js'?Buffer.from(source.replace(pattern,"const name='lh2gpx-web-CACHE'")):fs.readFileSync(file)
 hash.update(name+'\0'+bytes.length+'\0');hash.update(bytes)
}
const next=source.replace(pattern,"const name='lh2gpx-web-"+hash.digest('hex').slice(0,24)+"'")
if(process.argv.includes('--check')){if(source!==next){console.error('Run node scripts/cache-release.cjs and commit dist/sw.js');process.exit(1)}}
else fs.writeFileSync(sw,next)
