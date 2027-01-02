'use strict'
/* Barrierefreiheit: axe-core gegen WCAG 2.0/2.1/2.2 A+AA auf allen Seiten, hell und dunkel. */
let bad=0
const {chromium}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright');const http=require('http'),fs=require('fs'),path=require('path')
const dir='dist',axe=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8')
const srv=http.createServer((q,r)=>{let f=path.join(dir,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':{'.css':'text/css','.js':'text/javascript','.html':'text/html'}[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0,'127.0.0.1',async()=>{
 const b=await chromium.launch()
 for(const pg of['index.html','index.html#karte','demo.html','login.html','tour.html','datenschutz.html','impressum.html','neuigkeiten.html','whats-new.html','json-zu-gpx.html','google-zeitachse-exportieren.html','google-timeline-to-gpx.html','export-google-timeline.html','404.html','freigaben.html','share.html']){for(const theme of['light','dark']){
  const p=await b.newPage({locale:'de-DE',viewport:{width:390,height:844},colorScheme:theme});await p.goto('http://127.0.0.1:'+srv.address().port+'/'+pg).catch(()=>{});await p.waitForTimeout(1800)
  await p.addScriptTag({content:axe});const r=await p.evaluate(()=>axe.run({runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}))
  bad+=r.violations.length;for(const v of r.violations)console.log(pg,theme,v.id,v.impact,v.nodes.length,v.nodes.slice(0,3).map(n=>n.target.join(' ')+(n.any[0]?' :: '+n.any[0].message.slice(0,110):'')).join(' | '))
  await p.close()}}
 await b.close();srv.close();if(bad){console.error('FAIL: a11y',bad);process.exit(1)}console.log('PASS: a11y (axe WCAG 2.2 AA, 7 Seiten, hell+dunkel)')})
