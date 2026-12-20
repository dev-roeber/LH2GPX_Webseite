// Mobile emulation uses Lighthouse's standard mobile network and CPU throttling.
const {ci}=require('./lighthouserc.cjs')
module.exports={ci:{
 ...ci,
 collect:{...ci.collect,url:['/index.html','/login.html'],numberOfRuns:3,
  settings:{chromeFlags:ci.collect.settings.chromeFlags,formFactor:'mobile'}},
 assert:{assertions:{
  'largest-contentful-paint':['error',{maxNumericValue:4000,aggregationMethod:'median'}],
  'cumulative-layout-shift':['error',{maxNumericValue:.1,aggregationMethod:'median'}],
  'total-blocking-time':['error',{maxNumericValue:600,aggregationMethod:'median'}],
  'resource-summary:total:size':['error',{maxNumericValue:3000*1024,aggregationMethod:'median'}],
 }},
 upload:{target:'filesystem',outputDir:'.lighthouseci-mobile'}
}}
