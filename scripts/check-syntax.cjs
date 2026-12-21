const {readdirSync}=require('node:fs'),{spawnSync}=require('node:child_process')
for(const f of readdirSync('dist').filter(f=>f.endsWith('.js'))){
 const r=spawnSync(process.execPath,['--check','dist/'+f],{stdio:'inherit'})
 if(r.status!==0)process.exit(1)
}

if(spawnSync(process.execPath,['scripts/cache-release.cjs','--check'],{stdio:'inherit'}).status!==0)process.exit(1)
