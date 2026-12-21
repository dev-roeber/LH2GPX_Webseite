const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
test('grant, deny, re-grant and protected app scope',()=>{
 const scripts=[],handlers={},store=new Map(),root={classList:{contains:()=>true}}
 const ctx={window:{},location:{origin:'https://example.test',pathname:'/',hash:'',search:'',href:'https://example.test/'},document:{documentElement:root,readyState:'complete',addEventListener(){},createElement(){return {}},head:{append:s=>scripts.push(s)}},navigator:{webdriver:true},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},addEventListener:(k,f)=>handlers[k]=f,URL}
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('dist/analytics.js','utf8'),ctx)
 const c=ctx.window.LH2GPXConsent,queue=()=>ctx.window.dataLayer.map(x=>Array.from(x))
 assert.equal(scripts.length,0);c.grant();assert.equal(scripts.length,1);c.deny();assert.equal(c.track('lh_page_view'),false);c.grant()
 assert.equal(scripts.length,1);assert.equal(queue().filter(x=>x[0]==='consent'&&x[1]==='update').at(-1)[2].analytics_storage,'granted')
 ctx.location.hash='#karte';handlers.hashchange();assert.equal(c.track('lh_page_view'),false);assert.equal(ctx.window['ga-disable-'+c.GA_ID],true)
 assert.equal(c.track('anything',{location:'secret'}),false)
})
