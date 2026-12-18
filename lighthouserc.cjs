/* Leistungsbudget (Phase 2): Lighthouse CI gegen die statischen Seiten in dist/.
   Fehler = CI rot; Warnung = nur Hinweis im Log. Berichte bleiben lokal (.lighthouseci/). */
module.exports={ci:{
 collect:{staticDistDir:'./dist',url:['/index.html','/demo.html','/login.html','/datenschutz.html'],numberOfRuns:1,
  settings:{preset:'desktop',chromeFlags:'--no-sandbox --headless=new --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader'}},
 assert:{assertions:{
  'categories:accessibility':['error',{minScore:.95}],
  'categories:best-practices':['error',{minScore:.9}],
  'categories:seo':['warn',{minScore:.9}],
  'categories:performance':['warn',{minScore:.7}],
  'largest-contentful-paint':['warn',{maxNumericValue:3000}],
  'cumulative-layout-shift':['error',{maxNumericValue:.1}],
  'total-blocking-time':['warn',{maxNumericValue:400}],
  /* Übertragene Bytes (komprimiert je nach Server) */
  'resource-summary:script:size':['error',{maxNumericValue:1100*1024}],
  'resource-summary:stylesheet:size':['error',{maxNumericValue:200*1024}],
  'resource-summary:total:size':['warn',{maxNumericValue:3000*1024}],
 }},
 upload:{target:'filesystem',outputDir:'.lighthouseci'}
}}
