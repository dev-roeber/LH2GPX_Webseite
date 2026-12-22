// Baut dist/demo-year.json: Strecken der Demo-Woche und der Weltreise mit echter Geländehöhe.
// Wege: © OpenStreetMap-Mitwirkende (ODbL), schon geroutet in demo-week-routes.js und demo-world.json.
// Höhen: Terrarium-Kacheln (Mapzen/AWS), einmalig abgelesen und leicht geglättet. Die Seite fragt dafür nichts ab.
// Aufruf: node scripts/build-demo-year.cjs   (braucht Playwright zum Lesen der PNG-Kacheln)
const {execFileSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const {chromium}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const dist=f=>path.join(__dirname,'..','dist',f),Z=13
const src=fs.readFileSync(dist('demo-week.js'),'utf8'),routes=vm.runInNewContext(fs.readFileSync(dist('demo-week-routes.js'),'utf8')+';DemoRoutes')
const dec=vm.runInNewContext('('+src.match(/function dec\(s\)\{.*\}\n/)[0].trim()+')')
const NAMES={'home,bhf,schloss,dobben,uni':['uni','Mit dem Rad zur Uni','Rad'],'uni,dobben,schloss,home':['heim','Mit dem Rad nach Hause','Rad'],'home,bhf,lappan,markt,schloss,hafen,home':['altstadt','Altstadtrunde','Zu Fuß'],'dobben,evh,evh2,evh3,evh,dobben':['holz','Laufen im Eversten Holz','Laufen'],'uni,wechloy,uni,dobben,home':['umweg','Heimweg über Wechloy','Rad'],'home,stau,hafen,markt,home':['hafen','Abends am Hafen','Zu Fuß'],'home,schloss,uni,wechloy,ofen,kayhauserfeld,zw1,zw,meer':['meer','Radtour nach Bad Zwischenahn','Rad'],'meer,zw,zw1,ofen,wechloy,uni,dobben,home':['meer2','Rückweg vom Zwischenahner Meer','Rad'],'home,schloss,garten,garten2,garten,schloss,home':['garten','Spaziergang im Schlossgarten','Zu Fuß']}
const MODE={car:'Auto',bike:'Rad',foot:'Zu Fuß'},metres=(a,b)=>{const r=Math.PI/180;return 12742000*Math.asin(Math.sqrt(Math.sin((a[0]-b[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((a[1]-b[1])*r/2)**2))}
// gleichmäßige Punkte, höchstens 260 je Weg; Ecken bleiben erhalten
function resample(L){let total=0;for(let i=1;i<L.length;i++)total+=metres(L[i-1],L[i]);const step=Math.max(25,total/200),out=[]
 for(let i=0;i<L.length-1;i++){const d=metres(L[i],L[i+1]);if(d<4&&i)continue;const n=Math.max(1,Math.round(d/step));for(let k=0;k<n;k++)out.push([L[i][0]+(L[i+1][0]-L[i][0])*k/n,L[i][1]+(L[i+1][1]-L[i][1])*k/n])}
 out.push(L.at(-1));return out}
;(async()=>{
 const list=[]
 for(const [k,v] of Object.entries(NAMES)){if(!routes[k])throw Error('Route fehlt: '+k);list.push({id:v[0],name:v[1],mode:v[2],pts:resample(dec(routes[k]))})}
 for(const s of JSON.parse(fs.readFileSync(dist('demo-world.json'))).stations)list.push({id:s.id,name:s.name,mode:MODE[s.mode],trip:1,pts:resample(s.pts)})
 const browser=await chromium.launch(),page=await browser.newPage(),tiles=new Map()
 async function tile(x,y){const k=x+'/'+y;if(tiles.has(k))return tiles.get(k)
  const png=execFileSync('curl',['-sf','-m','30','https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+Z+'/'+k+'.png'],{maxBuffer:1e7}).toString('base64')
  const b=await page.evaluate(async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.drawImage(i,0,0);return [...g.getImageData(0,0,256,256).data].filter((_,i)=>i%4<3)},png)
  tiles.set(k,b);return b}
 async function height([la,lo]){const n=2**Z,s=Math.sin(la*Math.PI/180),X=(lo+180)/360*n*256-.5,Y=(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n*256-.5,x=Math.floor(X),y=Math.floor(Y),fx=X-x,fy=Y-y
  const at=async(i,j)=>{const t=await tile(i>>8,j>>8),q=((j&255)*256+(i&255))*3;return t[q]*256+t[q+1]+t[q+2]/256-32768}
  return (await at(x,y)*(1-fx)+await at(x+1,y)*fx)*(1-fy)+(await at(x,y+1)*(1-fx)+await at(x+1,y+1)*fx)*fy}
 for(const r of list){const h=[];for(const p of r.pts)h.push(await height(p))
  const w=r.id==='stelvio'?2:6,smooth=h.map((_,i)=>{const a=h.slice(Math.max(0,i-w),i+w+1);return a.reduce((x,y)=>x+y,0)/a.length})
  r.pts=r.pts.map((p,i)=>[+p[0].toFixed(5),+p[1].toFixed(5),+Math.max(0,smooth[i]).toFixed(1)])
  console.log(r.id,r.pts.length+' Punkte',Math.min(...r.pts.map(p=>p[2]))+'–'+Math.max(...r.pts.map(p=>p[2]))+' m')}
 await browser.close()
 fs.writeFileSync(dist('demo-year.json'),JSON.stringify({source:'Wege © OpenStreetMap-Mitwirkende (ODbL) · Höhen Mapzen Terrain (AWS)',routes:list}))
 console.log(fs.statSync(dist('demo-year.json')).size+' Bytes')
})()
