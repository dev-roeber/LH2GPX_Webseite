'use strict'
/* LH2GPX · Plastische Wolken, Regenschleier, Talnebel, Lichtbündel, Blitze und Sternenhimmel für die geneigte 3D-Karte.
   Strahlenverfolgung (Raymarching) in einem kleinen Bild, das weich über die Karte gelegt wird. Eine Längeneinheit ist
   der Abstand der Kamera zur Bildmitte, damit alles in jeder Zoomstufe lesbar bleibt; die Muster hängen trotzdem fest am Ort.
   Menge und Schicht der Wolken, Regen, Sicht, Wind, Sonne und Mond kommen aus Wetterwerten und Uhrzeit.
   Form, Höhe und Größe sind gestaltet, nicht gemessen. Berge verdecken Wolken, Nebel liegt in den Tälern.
   Lesbarkeit: Über der Bildmitte bleibt der Raum frei, über nahem Boden ist die Deckkraft begrenzt.
   Sterne: Yale Bright Star Catalogue, 5. Ausgabe (gemeinfrei), 758 Sterne bis Größe 4,35.
   Rechnet das Gerät zu langsam, wird das Bild gröber und zuletzt abgeschaltet; dann zeichnet wxsky.js die einfachen Wolken. */
const WxVol=(()=>{
 const rad=Math.PI/180,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,mod=(v,m)=>((v%m)+m)%m,step=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
 const STARS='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'
 /* ---------- Rechnen ---------- */
 // Auge und Blickrichtungen aus der Kameramatrix (Spalten zuerst): Richtung(x,y) = c + x·a + y·b, x und y von −1 bis 1.
 function rays(R){
  const m=[[R[0],R[4],R[8]],[R[1],R[5],R[9]],[R[3],R[7],R[11]]],t=[R[12],R[13],R[15]]
  const [a,b,c]=m,cr=(u,v)=>[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],bc=cr(b,c),ca=cr(c,a),ab=cr(a,b),det=a[0]*bc[0]+a[1]*bc[1]+a[2]*bc[2]
  if(!det)return null
  const col=(x,y,w)=>[0,1,2].map(i=>(bc[i]*x+ca[i]*y+ab[i]*w)/det)
  return {eye:col(-t[0],-t[1],-t[2]),a:col(1,0,0),b:col(0,1,0),c:col(0,0,1)}
 }
 const dir=(alt,az)=>[Math.sin(az*rad)*Math.cos(alt*rad),Math.cos(az*rad)*Math.cos(alt*rad),Math.sin(alt*rad)]
 // Drehung vom Horizont (Ost, Nord, oben) zum Himmelsäquator für Ort und Zeit; Zeilen: Richtungen zu RA 0 h, RA 6 h, Himmelspol.
 function celestial(t,lat,lon){
  const d=t/864e5-10957.5,st=(280.46061837+360.98564736629*d+lon)*rad,s=Math.sin(lat*rad),c=Math.cos(lat*rad),S=Math.sin(st),K=Math.cos(st)
  const up=[c*K,c*S,s],east=[-S,K,0],north=[-s*K,-s*S,c]
  return [0,1,2].map(i=>[east[i],north[i],up[i]])
 }
 const eq=(ra,de)=>[Math.cos(de*rad)*Math.cos(ra*rad),Math.cos(de*rad)*Math.sin(ra*rad),Math.sin(de*rad)]
 const POLE=eq(192.8595,27.1283),CORE=eq(266.405,-28.936) // Nordpol und Mitte der Milchstraße (J2000)
 const into=(C,v)=>[0,1,2].map(k=>C[0][k]*v[0]+C[1][k]*v[1]+C[2][k]*v[2])
 // Zwei Größenstufen des Musters: Nur im Übergang werden beide gerechnet.
 function scales(D){const t=Math.log2(Math.max(1,D)),n=Math.floor(t);return {a:2**n,b:2**(n+1),w:step(.35,.65,t-n)}}
 // Nebelobergrenze: knapp über den Tälern. In flachem Land eine dünne Schicht über dem Boden.
 function valley(h){const s=Array.from(h).filter(Number.isFinite).sort((a,b)=>a-b);if(!s.length)return null;const q=p=>s[Math.min(s.length-1,Math.floor(p*s.length))];return {lo:q(.12),hi:q(.9)}}
 /* ---------- Shader ---------- */
 const FULL=`#version 300 es
 out vec2 v;void main(){v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(v,0.,1.);}`
 const NOISE=`#version 300 es
 precision highp float;in vec2 v;uniform float z;out vec4 o;
 vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
 float grad(vec3 p,float n){vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);float r=0.;
  for(int k=0;k<8;k++){vec3 c=vec3(k&1,(k>>1)&1,k>>2),g=h3(mod(i+c,n)+n*7.)*2.-1.;vec3 w=mix(1.-u,u,c);r+=w.x*w.y*w.z*dot(g,f-c);}return r;}
 float cell(vec3 p,float n){vec3 i=floor(p),f=p-i;float d=1.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int k=-1;k<2;k++){vec3 c=vec3(x,y,k),q=c+h3(mod(i+c,n)+n*3.)-f;d=min(d,dot(q,q));}return 1.-sqrt(d);}
 void main(){vec3 p=vec3(v*.5+.5,z);
  float g=grad(p*4.,4.)+grad(p*8.,8.)*.5+grad(p*16.,16.)*.25,w=cell(p*4.,4.)*.625+cell(p*8.,8.)*.25+cell(p*16.,16.)*.125;
  g=clamp(g*.9+.5,0.,1.);float b=clamp((g-(1.-w)*.55)/(1.-(1.-w)*.55),0.,1.);
  o=vec4(b,cell(p*8.,8.)*.65+cell(p*16.,16.)*.35,clamp((grad(p*3.+5.,3.)+grad(p*6.,6.)*.5)*1.1+.5,0.,1.),w);}`
 const LAND=`uniform highp sampler2D near,far;uniform vec3 areaN,areaF;uniform vec3 lift;
 float ground(vec2 p){if(lift.z<.5)return 0.;vec2 u=(p-areaN.xy)/areaN.z+.5,k=abs(u-.5);
  if(max(k.x,k.y)<.49)return texture(near,vec2(u.x,1.-u.y)).r*lift.x-lift.y;
  u=clamp((p-areaF.xy)/areaF.z+.5,0.,1.);return texture(far,vec2(u.x,1.-u.y)).r*lift.x-lift.y;}
 float landed(vec3 e,vec3 d){float t=.3,a=.3;if(lift.z<.5)return d.z<-.0005?-e.z/d.z:1e3;
  for(int i=0;i<26;i++){vec3 p=e+d*t;if(p.z<ground(p.xy)){for(int k=0;k<4;k++){float m=(a+t)*.5;vec3 q=e+d*m;if(q.z<ground(q.xy))t=m;else a=m;}return t;}a=t;t*=1.185;}
  return d.z<-.004?min(60.,max(t,-e.z/d.z)):1e3;}
 `
 const SKY=`#version 300 es
 precision highp float;precision highp sampler3D;in vec2 v;out vec4 o;
 uniform sampler3D vol;uniform vec3 eye,ra,rb,rc,sun,see,sunC,ambT,ambB,bow,gp,gc,glow;uniform vec4 l0,l1,flash,air;uniform vec2 slab,wind;
 uniform float mixL,cover,mid,high,storm,rain,fog,fogZ,fogD,t,beam,cap,shadeA,night,snow,disc;uniform int N;
 ${LAND}
 float hg(float c,float g){return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.0796;}
 float clear(vec3 p){return smoothstep(.6,1.05,distance(p,eye))*smoothstep(8.,5.,distance(p,eye));}
 float body(vec3 p,vec4 l,float h,float lod,bool fine){vec2 u=p.xy*l.z+l.xy;
  float c=textureLod(vol,vec3(u*.25,.31),0.).b,m=clamp(cover*1.2-.16+(c-.5)*(2.4-cover*1.6),0.,1.)*mix(.60,1.,smoothstep(.45,.9,cover))*smoothstep(.03,.22,cover);
  float top=mix(.45,1.,c)*mix(.75,1.,cover);
  float s=textureLod(vol,vec3(u,p.z*l.z+t*.004),lod).r*smoothstep(0.,.10,h)*(1.-smoothstep(top*.45,top,h));
  if(fine&&s>.02){float e=textureLod(vol,vec3(u*2.9+t*.006,p.z*l.z*2.9),lod*1.3).g*.62+textureLod(vol,vec3(u*7.7-t*.01,p.z*l.z*7.7),lod*1.7).g*.38;s+=(e-.52)*.62;}
  float d=clamp((s-mix(.78,.10,m))/.20,0.,1.)*mix(.55,1.,m)*step(.01,h);
  return d;}
 float dens(vec3 p,float lod,bool fine){float h=(p.z-slab.x)/(slab.y-slab.x);if(h<=0.||h>=1.)return 0.;
  float d=mixL<.99?body(p,l0,h,lod,fine):0.;if(mixL>.01)d=mix(d,body(p,l1,h,lod,fine),mixL);return d;}
 float column(vec2 q){return clamp(dens(vec3(q,mix(slab.x,slab.y,.28)),2.2,false)*1.5,0.,1.);}
 float lane(vec2 q,float s){float k=max(0.,log2(s)*1.3);vec2 u=q*l0.z+l0.xy;float c=textureLod(vol,vec3(u*.25,.31),k).b;if(mixL>.5)c=textureLod(vol,vec3((q*l1.z+l1.xy)*.25,.31),k).b;return smoothstep(.46-rain*.2,.66,c);}
 vec3 band(float x){x=clamp(x,0.,1.);return clamp(vec3(1.5-abs(x*4.-3.4),1.5-abs(x*4.-2.1),1.4-abs(x*4.-.9))+vec3(x<.18?.35:0.,0.,0.),0.,1.);}
 void main(){
  vec3 d=normalize(rc+ra*v.x+rb*v.y);float hit=landed(eye,d),T=1.,mu=dot(d,see);vec3 C=vec3(0.);
  // Streuraster gegen Stufen. Es steht fest: Wechselt es von Bild zu Bild, flimmern ferne Wolken.
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float phase=hg(mu,.55)*.75+hg(mu,-.2)*.35+hg(mu,.9)*.10;
  bool sky=hit>900.,under=eye.z<slab.x;float reach=min(hit,16.);
  // Schleier unter den Wolken: Talnebel, Regenfahnen und Lichtbündel.
  vec3 LC=vec3(0.);float LT=1.;
  if(fog+rain+snow+beam+air.w>.01){
   float a=.28,b=reach;if(eye.z>slab.x&&d.z<0.)a=max(a,(slab.x-eye.z)/d.z);if(d.z>0.)b=min(b,max(a,(slab.x-eye.z)/d.z));
   if(b>a){float r=pow(b/a,1./16.),s=a*pow(r,j);float last=a;
    for(int i=0;i<16;i++){vec3 p=eye+d*s;float dt=s*(r-1.)/r;dt=min(dt,s-last+.4);last=s;
     float far=smoothstep(.3,.9,s),e=0.;vec3 q=vec3(p.xy*l0.z+l0.xy,p.z*2.);
     if(fog>.01){float g=ground(p.xy),n=textureLod(vol,q*vec3(1.4,1.4,1.)+vec3(wind*t*.003,t*.004),0.).b;float lid=max(fogZ,g*.25+fogZ*.75)+(n-.5)*fogD*1.6;e+=fog*far*3.4*smoothstep(lid,lid-fogD*.9,p.z)*(.35+n);}
     if(rain+snow>.01){vec2 u=p.xy-wind*(slab.x-p.z)*.5;float c=lane(u,s);if(c>.01){float n=textureLod(vol,vec3((u*l0.z+l0.xy)*5.,p.z*.7+t*.12),clamp(1.6+log2(max(s,.5))*1.2,1.,5.)).g;e+=(rain*1.15+snow*.8)*c*far*smoothstep(.9,1.8,s)*(.35+n*1.1);}}
     e+=air.w*far;
     float tr=exp(-e*dt);vec3 col=mix(ambB,ambT,.62)*1.02+sunC*(mix(.10,.42,clamp(fog*2.,0.,1.))+phase*.35);if(rain>.01)col=mix(col,ambB*1.25,rain*.45*(1.-clamp(fog*2.,0.,1.)));
     LC+=LT*(1.-tr)*(col+flash.w*.5*vec3(.75,.82,1.)*exp(-dot(p-flash.xyz,p-flash.xyz)*1.6));
     if(beam>.01&&p.z>ground(p.xy)){vec2 q2=p.xy+sun.xy*(slab.x-p.z)/max(sun.z,.22);float open=1.-column(q2);LC+=LT*sunC*open*beam*dt*far*(.012+phase*.16)*exp(-s*.12);}
     LT*=tr;s*=r;}}
  }
  // Wolkenkörper
  vec3 K=vec3(0.);float KT=1.;
  if(cover>.02){float a=.6,b=min(reach,8.);
   if(abs(d.z)>.0004){float t0=(slab.x-eye.z)/d.z,t1=(slab.y-eye.z)/d.z;a=max(a,min(t0,t1));b=min(b,max(t0,t1));}else if(eye.z<slab.x||eye.z>slab.y)b=0.;
   if(b>a){float n=float(N),r=pow(b/a,1./n),s=a*pow(r,j);
    for(int i=0;i<N;i++){vec3 p=eye+d*s;float ds=s*(r-1.),c=clear(p);
     if(c>.01){float lod=clamp(log2(ds*l0.z*64.)-1.,0.,4.),x=dens(p,lod,true)*c;
      if(x>.004){float od=0.,h=(p.z-slab.x)/(slab.y-slab.x);od=dens(p+sun*.016,lod,true)*.022;for(int k=1;k<4;k++){float q=float(k)*float(k)*.024+.016;od+=dens(p+sun*q,max(1.,lod),false)*.030*float(k);}
       float light=exp(-od*42.)*.78+exp(-od*9.)*.22,edge=1.-exp(-x*9.);
       vec3 L=sunC*light*(.74+min(phase,.6)*.8)*mix(1.,edge,.4)+mix(ambB,ambT,h)*(.55+.35*h);
       L+=flash.w*vec3(.72,.80,1.)*2.2*exp(-dot(p-flash.xyz,p-flash.xyz)*2.2);
       float tr=exp(-x*ds*85.);K+=KT*(1.-tr)*L;KT*=tr;if(KT<.02){KT=0.;break;}}}
     s*=r;}
    float hz=1.-exp(-max(0.,a-1.1)*mix(.12,.42,smoothstep(.45,.9,cover)));K=mix(K,glow*(1.-KT),mix(hz*.9,1.,smoothstep(2.5,7.5,a)));}}
  // Geschlossene Decke: Hinter den gerechneten Wolken geht sie in Dunst über. Sonst stünde am Horizont ein heller Streifen.
  // Ferner Boden verschwindet im selben Dunst, sonst trennt eine harte Linie Himmel und Boden.
  float hazy=0.;if(under&&cover>.4){hazy=smoothstep(.45,.85,cover)*(sky?smoothstep(2.2,5.2,d.z>.0005?(slab.x-eye.z)/d.z:1e3):smoothstep(2.6,9.,hit));K+=KT*hazy*glow;KT*=1.-hazy;}
  // Hohe Schichten: Schäfchen- und Federwolken, nur am freien Himmel
  vec3 H=vec3(0.);float HT=1.;
  if(sky&&d.z>.004){
   float th=(1.7-eye.z)/d.z;vec2 q=(eye+d*th).xy;vec2 w=normalize(wind+vec2(.001,.0007));vec2 u=vec2(dot(q,w),dot(q,vec2(-w.y,w.x)));
   float c=textureLod(vol,vec3(u*vec2(.05,.24)+t*.0012,.2),0.).b*.65+textureLod(vol,vec3(u*vec2(.16,.9)+t*.002,.6),0.).b*.35;
   float x=high*smoothstep(.62-high*.22,.95,c+.12)*exp(-th*.035);H=x*(ambT*.9+sunC*(.42+phase*.9));HT=1.-x*.9;
   th=(.85-eye.z)/d.z;q=(eye+d*th).xy;c=textureLod(vol,vec3(q*.42+l0.xy*.3,.45),0.).r*(.55+.9*textureLod(vol,vec3(q*.09,.7),0.).b);
   x=mid*smoothstep(.40-mid*.24,.72,c)*exp(-th*.05)*.9;H=mix(H,ambT*.75+ambB*.2+sunC*(.42+phase*.7),x);HT*=1.-x;
   if(night>.01){float el=min(1.5,asin(d.z)*3.);vec3 d=vec3(normalize(d.xy)*cos(el),sin(el));float b=dot(d,gp),m=exp(-b*b*26.),core=.45+.55*max(0.,dot(d,gc)),n=textureLod(vol,d*1.7+.5,0.).b,dust=smoothstep(.02,.16,abs(b+(n-.5)*.16));H+=HT*night*m*core*(.35+n)*(.35+.65*dust)*vec3(.20,.22,.30)*smoothstep(0.,.18,d.z);}
  }
  // Sonnenscheibe und Hof
  if(disc>.01&&sky){H+=HT*disc*sunC*(smoothstep(.99955,.99985,mu)*3.+pow(max(mu,0.),900.)*.7+pow(max(mu,0.),60.)*.13+pow(max(mu,0.),8.)*.035);}
  // Wolkenschatten auf dem Boden, passend zu den Wolken darüber
  float S=0.;if(shadeA>.01&&hit<9.){vec3 p=eye+d*hit;vec2 q=p.xy+sun.xy*(slab.x-p.z)/max(sun.z,.3);S=column(q)*shadeA*exp(-hit*.16);}
  if(flash.w>.01&&!sky){vec3 p=eye+d*hit-flash.xyz;H+=flash.w*vec3(.5,.6,.85)*.35*exp(-dot(p.xy,p.xy)*1.8);}
  vec3 A=H;float TT=HT;
  // Kamera unter der Wolkendecke: erst der Schleier, dahinter die Wolken
  if(under){A=LC+LT*(K+KT*A);}else{A=K+KT*(LC+LT*A);}TT*=LT*KT;
  float al=1.-TT,f=sky?1.:mix(mix(.10,cap,smoothstep(1.02,1.75,hit)),.97,smoothstep(1.9,4.6,hit));
  f=max(f,hazy);
  A*=f;
  // Regenbogen: rund um den Gegenpunkt der Sonne, hinter dem nahen Boden
  if(bow.z>.01){vec3 f=normalize(vec3(-sun.xy,0.)*sqrt(max(0.,1.-bow.y*bow.y))/max(.001,length(sun.xy))+vec3(0.,0.,bow.y));float an=acos(clamp(dot(d,f),-1.,1.)),x=(an-bow.x)/.036,y=(an-bow.x-.13)/.055;
   float m=bow.z*LT*KT*smoothstep(.95,1.5,min(hit,6.))*(.78+.22*smoothstep(.3,.7,textureLod(vol,vec3(d.xy*1.3,.4),1.).b));
   vec3 b=band(x+.5)*smoothstep(1.,.55,abs(x)*2.)*.50+band(.5-y)*smoothstep(1.,.5,abs(y)*2.)*.14;b+=vec3(.05)*smoothstep(bow.x,bow.x-.25,an)*step(an,bow.x);A+=b*m;}
  al=1.-(1.-al*f)*(1.-S);o=vec4(A,al);o.rgb=min(o.rgb,vec3(1.4));o.rgb+=(j-.5)/255.*o.a;}`
 const COPY=`#version 300 es
 precision mediump float;in vec2 v;uniform sampler2D pic;uniform vec2 px;out vec4 o;
 // 3 × 3 Punkte: So weit reicht ein Durchlauf des Streurasters, danach ist sein Muster weg.
 void main(){vec2 u=v*.5+.5;o=vec4(0.);for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)o+=texture(pic,u+px*vec2(x,y));o/=9.;}`
 const STAR=`#version 300 es
 precision highp float;layout(location=0)in vec4 s;uniform mat4 m;uniform vec3 eye;uniform vec2 px;uniform float t,on;uniform mat3 turn;out vec2 q;out vec4 k;
 ${LAND}
 void main(){int i=gl_VertexID%6;q=vec2(i==0||i==2||i==3?-1.:1.,i==0||i==1||i==4?-1.:1.);vec3 d=turn*s.xyz;float al=asin(clamp(d.z,-1.,1.))/3.;d=vec3(normalize(d.xy)*cos(al),sin(al));gl_Position=vec4(2.,2.,2.,1.);k=vec4(0.);if(d.z<.004)return;
  vec4 A=m*vec4(d,0.);if(A.w<=0.||abs(A.x)>A.w*1.02||abs(A.y)>A.w*1.02||landed(eye,d)<900.)return;
  float mag=floor(s.w)/40.-1.6,c=fract(s.w)*1.02,b=pow(10.,-.4*(mag-1.2)*.62);float tw=1.+.28*sin(t*(2.+fract(s.x*91.)*3.)+s.y*200.)*smoothstep(.23,.0,d.z);
  float r=clamp(1.05+b*1.25,1.1,4.2);k=vec4(mix(vec3(1.,.80,.62),vec3(.74,.84,1.),smoothstep(.05,.75,c)),clamp(b*1.5,.16,1.)*tw*on*smoothstep(0.,.02,d.z));
  gl_Position=vec4(A.xy+q*r*2.*px*A.w,0.,A.w);}`
 const STARF=`#version 300 es
 precision mediump float;in vec2 q;in vec4 k;out vec4 o;void main(){float r=dot(q,q);float a=(exp(-r*7.)+exp(-r*2.2)*.22)*(1.-smoothstep(.7,1.,r))*k.a;o=vec4(k.rgb*a,a*.6);}`
 const BOLT=`#version 300 es
 precision highp float;layout(location=0)in vec4 a;layout(location=1)in vec4 b;uniform mat4 m;uniform vec3 off;uniform vec2 px;uniform float w;out float q,g;
 void main(){int i=gl_VertexID%6;float e=(i==0||i==1||i==4)?0.:1.;q=(i==0||i==2||i==3)?-1.:1.;vec4 A=m*vec4(a.xyz+off,1.),B=m*vec4(b.xyz+off,1.);g=a.w;if(A.w<.05||B.w<.05){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec2 d=(B.xy/B.w-A.xy/A.w)/px;d=length(d)>.001?normalize(d):vec2(0.,1.);vec4 P=e>.5?B:A;gl_Position=vec4(P.xy+(vec2(-d.y,d.x)*q+d*(e*2.-1.)*.12)*w*a.w*px*P.w,0.,P.w);}`
 const BOLTF=`#version 300 es
 precision mediump float;in float q,g;uniform float on;out vec4 o;void main(){float x=abs(q),c=smoothstep(.20,.06,x),h=exp(-x*x*9.)*(1.-smoothstep(.8,1.,x));float a=(c+h*.42)*on;o=vec4(mix(vec3(.45,.55,1.),vec3(1.),c)*a,a*.5);}`
 /* ---------- Gelände: ein feines Feld um die Bildmitte, ein grobes bis zum Horizont ---------- */
 function field(g,prog,n,tiles){
  const tex=g.createTexture();let got=null,want='',busy=false,dead=false
  const put=(w,d)=>{g.bindTexture(g.TEXTURE_2D,tex);g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);g.texImage2D(g.TEXTURE_2D,0,g.R16F,w,w,0,g.RED,g.FLOAT,d)}
  put(1,new Float32Array([0]));for(const k of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,k,g.LINEAR);for(const k of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,k,g.CLAMP_TO_EDGE)
  // v: Ort und Weltmeter der Bildmitte; size: gewünschte Kantenlänge in Metern
  function at(v,size,changed){
   const dx=got?v.wx-got.wx:0,dy=got?v.wy-got.wy:0
   if(!busy&&(!got||Math.hypot(dx,dy)>got.size*.13||got.size/size>1.9||size/got.size>1.1)){const span=size*1.3,key=[v.lng.toFixed(3),v.lat.toFixed(3),Math.round(span)].join()
    if(key!==want){want=key;busy=true;const pts=[],c=Math.max(.05,Math.cos(v.lat*rad)),at={wx:v.wx,wy:v.wy,size:span}
     for(let j=0;j<n;j++)for(let i=0;i<n;i++)pts.push([clamp(v.lat+(.5-j/(n-1))*span/111320,-85,85),v.lng+(i/(n-1)-.5)*Math.min(300,span/(111320*c))])
     DEM.sample(pts,{maxTiles:tiles}).then(q=>{if(dead)return;at.v=valley(q.heights);for(let k=0;k<q.heights.length;k++)if(!Number.isFinite(q.heights[k]))q.heights[k]=0;put(n,q.heights);got=at;changed?.()}).catch(()=>{}).finally(()=>{busy=false})}}
   return got&&{x:got.wx-v.wx,y:got.wy-v.wy,size:got.size,v:got.v}
  }
  return {at,tex,end(){dead=true;g.deleteTexture(tex)}}
 }
 const BUDGET=[0,46e3,95e3,17e4],STEPS=[0,28,46,72]
 function create(g,{prog,level=3,changed}={}){
  let Q,C,B,S,n3,dead=false,lv=level,slow=0,fastest=0,n=0
  const need=(v,f)=>prog(v,f)
  try{const N=need(FULL,NOISE);Q=need(FULL,SKY);C=need(FULL,COPY);S=need(STAR,STARF);B=need(BOLT,BOLTF)
   // Dreidimensionales Rauschen einmalig auf der Grafikkarte erzeugen (64³).
   const K=64;n3=g.createTexture();g.bindTexture(g.TEXTURE_3D,n3);g.texStorage3D(g.TEXTURE_3D,5,g.RGBA8,K,K,K)
   const fb=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,fb);g.viewport(0,0,K,K);g.disable(g.BLEND);g.useProgram(N.p)
   for(let i=0;i<K;i++){g.framebufferTextureLayer(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,n3,0,i);g.uniform1f(N.u.z,(i+.5)/K);g.drawArrays(g.TRIANGLES,0,3)}
   g.bindFramebuffer(g.FRAMEBUFFER,null);g.deleteFramebuffer(fb);g.deleteProgram(N.p);g.generateMipmap(g.TEXTURE_3D)
   g.texParameteri(g.TEXTURE_3D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
  }catch(e){console.warn(e);return null}
  const pic=g.createTexture(),fbo=g.createFramebuffer(),none=g.createVertexArray();let pw=0,ph=0
  const near=field(g,prog,129,12),far=field(g,prog,129,12)
  // Sterne: Rektaszension, Deklination, Helligkeit, Farbtemperatur
  const raw=Uint8Array.from(atob(STARS),c=>c.charCodeAt(0)),V=new DataView(raw.buffer),real=raw.length/6,count=real+2600,st=new Float32Array(count*4)
  for(let i=0;i<real;i++){const e=eq(V.getUint16(i*6,true)/65535*360,V.getUint16(i*6+2,true)/65535*180-90);st.set(e,i*4);st[i*4+3]=raw[i*6+4]+raw[i*6+5]/260}
  // Schwächere Sterne sind nur gestreut, nicht verzeichnet.
  {let q=7;const rnd=()=>(q=q*16807%2147483647)/2147483647;for(let i=real;i<count;i++){const z=rnd()*2-1,a=rnd()*2*Math.PI,l=Math.sqrt(1-z*z);st.set([l*Math.cos(a),l*Math.sin(a),z,Math.floor((4.4+rnd()*1.7+1.6)*40)+rnd()*.95],i*4)}}
  const sva=g.createVertexArray(),sb=g.createBuffer();g.bindVertexArray(sva);g.bindBuffer(g.ARRAY_BUFFER,sb);g.bufferData(g.ARRAY_BUFFER,st,g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,4,g.FLOAT,false,16,0);g.vertexAttribDivisor(0,1)
  const MAXB=220,bdata=new Float32Array(MAXB*8),bva=g.createVertexArray(),bb=g.createBuffer();g.bindVertexArray(bva);g.bindBuffer(g.ARRAY_BUFFER,bb);g.bufferData(g.ARRAY_BUFFER,bdata.byteLength,g.DYNAMIC_DRAW)
  for(let i=0;i<2;i++){g.enableVertexAttribArray(i);g.vertexAttribPointer(i,4,g.FLOAT,false,32,i*16);g.vertexAttribDivisor(i,1)}
  g.bindVertexArray(null)
  let slabNow=[.22,.6],bolts=[],drift=[0,0],time=0,frame=0,sig=''
  const land=(U,v,F)=>{const L=v.land;g.uniform3f(U.lift,L?L.ex/v.D:0,v.z0/v.D,L?1:0);g.uniform1i(U.near,1);g.uniform1i(U.far,2);const a=F.n||{x:0,y:0,size:1e9},b=F.f||a;g.uniform3f(U.areaN,a.x/v.D,a.y/v.D,a.size/v.D);g.uniform3f(U.areaF,b.x/v.D,b.y/v.D,b.size/v.D)
   g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,near.tex);g.activeTexture(g.TEXTURE2);g.bindTexture(g.TEXTURE_2D,far.tex);g.activeTexture(g.TEXTURE0)}
  /* Blitz im Raum: aus der Wolke zum Boden. Orte in Weltmetern, damit er beim Drehen stehen bleibt. */
  function strike(v,ground){
   const r=rays(v.R),R=Math.random;let best=null
   for(let k=0;k<10&&!best;k++){const x=(R()*2-1)*.75,d=[0,1].map(i=>r.c[i]+r.a[i]*x),l=Math.hypot(d[0],d[1]),s=1.7+R()*2.4,p=[r.eye[0]/v.D+d[0]/l*s,r.eye[1]/v.D+d[1]/l*s];if(Math.hypot(p[0],p[1])<.75)continue
    const up=(x,y)=>(ground(x*v.D,y*v.D)-v.z0)/v.D,z=up(...p),e=[r.eye[0]/v.D,r.eye[1]/v.D,(r.eye[2]-v.z0)/v.D];let free=true
    for(const f of [.4,.6,.8])if(up(e[0]+(p[0]-e[0])*f,e[1]+(p[1]-e[1])*f)>e[2]+(z+.12-e[2])*f)free=false
    if(free)best=[...p,z]}
   if(!best)return false
   const seg=[],top=v.slab[0]+.05,go=(a,b,off,depth,w)=>{if(!depth){if(seg.length<MAXB)seg.push([...a,w,...b,w]);return}const m=a.map((q,i)=>(q+b[i])/2+(i<2?(R()-.5)*off:(R()-.5)*off*.3));go(a,m,off*.52,depth-1,w);go(m,b,off*.52,depth-1,w)}
   const from=[best[0]+(R()-.5)*.25,best[1]+(R()-.5)*.25,top];go(from,best,.16,6,1)
   for(let k=0;k<3;k++){const s=seg[8+(R()*34|0)],e=[s[0]+(R()-.5)*.34,s[1]+(R()-.5)*.34,Math.max(best[2]+.01,s[2]-.05-R()*.09)];go(s.slice(0,3),e,.07,4,.5)}
   bolts=[{seg,wx:v.wx,wy:v.wy,D:v.D,at:[(from[0]+best[0])/2,(from[1]+best[1])/2,top],age:0}];return true
  }
  /* v: {R,D,z0,wx,wy,lng,lat,W,H,w,h,cur,wind:[x,y],sunAlt,sunAz,moon,time,dt,land:{ex}|null,dark,clear,sky} */
  function draw(v){
   if(dead||lv<1)return false
   const cur=v.cur,D=v.D,r=rays(v.R);if(!r)return false
   // Tempo messen: gröber rechnen, wenn das Gerät nicht mitkommt.
   if(v.dt>0&&v.real>0&&v.real<.25){n++;if(v.real>.042)slow++;if(n>=70){if(slow>n*.45){lv--;pw=0;if(lv<1){n=slow=0;changed?.();return false}}n=slow=0}}
   time=(time+v.dt)%3600;for(const i of [0,1])drift[i]+=v.wind[i]*(.004+cur.wind*.0004)*D*v.dt
   const F=v.land?{n:near.at(v,D*5.5,changed),f:far.at(v,Math.min(D*30,3e6),changed)}:{},L=v.land&&F.n?v.land:null
   const lift=.18*step(.21,.09,(r.eye[2]-v.z0)/D);slabNow=[.15+.02*clamp(cur.thunder)+lift,.37+.06*cur.low+.34*clamp(cur.thunder)+lift*1.5]
   const u=[[r.eye[0]/D,r.eye[1]/D,(r.eye[2]-v.z0)/D],r.a,r.b,r.c],s=scales(D),tower=clamp(cur.thunder),slab=slabNow
   // Sonne am Tag, Mond in der Nacht
   const al=v.sunAlt,nt=clamp((-al-2)/7),mo=v.moon&&v.moon.alt>0?v.moon:null,sun=nt>.6&&mo?dir(Math.max(8,mo.alt),mo.az):dir(Math.max(al,2),v.sunAz)
   // Über dem Horizont ist auf der Karte nur ein schmaler Streifen Himmel zu sehen. Sonne und Sterne stehen darum in der wahren Richtung, aber auf ein Drittel ihrer Höhe gestaucht.
   const see=nt>.6&&mo?dir(mo.alt/3,mo.az):dir(al>0?al/3:al,v.sunAz)
   const mix=(a,b,t)=>a.map((q,i)=>q+(b[i]-q)*t),gold=clamp((16-al)/16)*(1-nt),storm=clamp(cur.dark*1.35),red=clamp((5-al)/8)*(1-nt)
   let sc=mix(mix([1.06,1.03,.98],[1.30,.90,.58],gold),[1.15,.55,.36],red*.6),at=mix([.60,.69,.80],[.62,.58,.66],gold),ab=mix([.40,.47,.56],[.43,.40,.49],gold)
   sc=mix(sc,[.36,.39,.44],storm*.8);at=mix(at,[.33,.37,.44],storm*.75);ab=mix(ab,[.19,.22,.28],storm*.85)
   const ml=mo?mo.illum:0;sc=mix(sc,[.10+.17*ml,.12+.20*ml,.17+.27*ml],nt);at=mix(at,[.085,.10,.15],nt);ab=mix(ab,[.045,.055,.085],nt)
   const deep=clamp(cur.low);if(deep>.7){const k=(deep-.7)/.3*(1-nt)*.35;sc=mix(sc,[.74,.77,.80],k)}
   const glow=mix(mix([.88,.92,.95],[1,.80,.62],gold),mix([.43,.46,.50],[.09,.11,.16],nt),Math.max(nt,storm*.8,(1-nt)*.42*clamp((cur.low-.6)/.3)))
   const cap=v.clear?.62:.8,bolt=bolts[0];let fl=[0,0,0,0]
   if(bolt){bolt.age+=v.dt;const a=bolt.age,on=a<.06?1:a<.11?.3:a<.18?.95:Math.max(0,1-(a-.18)*3.2);if(on<=0)bolts=[];else{const k=bolt.D/D;bolt.on=on;bolt.off=[(bolt.wx-v.wx)/D,(bolt.wy-v.wy)/D,0];fl=[bolt.at[0]*k+bolt.off[0],bolt.at[1]*k+bolt.off[1],bolt.at[2]*k,on*(v.flashes===false?0:1)]}}
   // Grob rechnen, weich vergrößern. Steht die Karte still, reicht jedes zweite Bild.
   const k=Math.min(1,Math.sqrt(BUDGET[lv]/(v.w*v.h))),w=Math.max(2,Math.round(v.w*k)),h=Math.max(2,Math.round(v.h*k)),now=[v.R[0],v.R[5],v.R[12],v.R[13],v.wx,v.wy].map(x=>x.toPrecision(7)).join()
   frame++
   if(w!==pw||h!==ph){pw=w;ph=h;sig='';g.bindTexture(g.TEXTURE_2D,pic);g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,w,h,0,g.RGBA,g.UNSIGNED_BYTE,null);for(const q of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,q,g.LINEAR);for(const q of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,q,g.CLAMP_TO_EDGE)
    g.bindFramebuffer(g.FRAMEBUFFER,fbo);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,pic,0)}
   const cel=celestial(v.time,v.lat,v.lng),starry=clamp(cur.stars)
   if(now!==sig||frame%2||!(v.dt>0)||bolt){sig=now
    g.bindFramebuffer(g.FRAMEBUFFER,fbo);g.viewport(0,0,w,h);g.disable(g.BLEND);g.useProgram(Q.p);g.bindVertexArray(none);const U=Q.u,f1=(k,x)=>g.uniform1f(U[k],x),f3=(k,x)=>g.uniform3f(U[k],x[0],x[1],x[2])
    g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_3D,n3);g.uniform1i(U.vol,0);land(U,{...v,land:L},F)
    f3('eye',u[0]);f3('ra',u[1]);f3('rb',u[2]);f3('rc',u[3]);f3('sun',sun);f3('see',see);f3('sunC',sc);f3('ambT',at);f3('ambB',ab);f3('glow',glow)
    // Musterlage: Weltmeter durch Musterbreite, nur der Rest zählt, damit nichts springt
    const lay=(k,S)=>{const P=S*1.6;g.uniform4f(U[k],mod((v.wx-drift[0])/P/4,1)*4,mod((v.wy-drift[1])/P/4,1)*4,D/P,0)};lay('l0',s.a);lay('l1',s.b);f1('mixL',s.w)
    g.uniform2f(U.slab,slab[0],slab[1]);g.uniform2f(U.wind,v.wind[0]*clamp(cur.wind/45,0,1.4),v.wind[1]*clamp(cur.wind/45,0,1.4));g.uniform4f(U.flash,...fl)
    f1('cover',deep);f1('mid',clamp(cur.mid)*.95);f1('high',clamp(cur.high)*.9);f1('storm',storm)
    f1('rain',Math.max(cur.rain,cur.drizzle*.35)*(.6+.4*clamp(cur.shower+tower))*1.0);f1('snow',Math.max(cur.snow,cur.grains*.4)*.9);g.uniform4f(U.air,0,0,0,clamp(cur.rain*.05+cur.snow*.10+cur.haze*.18))
    const val=F.n?.v,fz=L&&val?((val.lo+Math.min(val.hi-val.lo,D*.3)*.42)*L.ex-v.z0)/D:0
    f1('fog',clamp(cur.fog));f1('fogZ',Math.max(fz,L?fz:0)+.045);f1('fogD',.05);f1('t',time)
    f1('beam',clamp(cur.rays)*(1-nt)*1.0);f1('cap',cap);f1('shadeA',clamp(cur.shade>.02?.25*(1-storm*.4)*(1-.6*step(.7,1,deep)):0)*clamp((al+1)/9));f1('night',starry);f1('disc',nt<.6?clamp((al+2)/3)*(1-clamp(deep*1.1-.35))*(1-clamp(cur.fog)):0);g.uniform1i(U.N,STEPS[lv])
    const bw=clamp(cur.bow)*(al>-1?1:0),view=Math.asin(clamp(r.c[2]/Math.hypot(...r.c),-1,1));f3('bow',[.46,Math.sin(Math.max(-1.3,view-.24)),bw])
    f3('gp',into(cel,POLE));f3('gc',into(cel,CORE))
    g.drawArrays(g.TRIANGLES,0,3);g.bindFramebuffer(g.FRAMEBUFFER,null)}
   g.viewport(0,0,v.w,v.h);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA)
   if(starry>.02&&v.sky!==false){g.useProgram(S.p);g.bindVertexArray(sva);const U=S.u;g.uniformMatrix4fv(U.m,false,v.R);g.uniform3f(U.eye,...u[0]);g.uniform2f(U.px,1/v.W,1/v.H);g.uniform1f(U.t,time);g.uniform1f(U.on,starry);land(U,{...v,land:L},F)
    g.uniformMatrix3fv(U.turn,false,cel.flat())
    g.drawArraysInstanced(g.TRIANGLES,0,6,count)}
   g.useProgram(C.p);g.bindVertexArray(none);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,pic);g.uniform1i(C.u.pic,0);g.uniform2f(C.u.px,1./w,1./h);g.drawArrays(g.TRIANGLES,0,3)
   if(bolt?.on>0){const seg=bolt.seg;seg.forEach((q,i)=>bdata.set(q,i*8));g.useProgram(B.p);g.bindVertexArray(bva);g.bindBuffer(g.ARRAY_BUFFER,bb);g.bufferSubData(g.ARRAY_BUFFER,0,bdata,0,seg.length*8)
    // Blitzpunkte stehen in Kameraabständen zur Zeit des Einschlags
    const m=Float32Array.from(v.R);for(let i=0;i<12;i++)m[i]*=bolt.D;for(let i=0;i<4;i++)m[12+i]+=v.R[8+i]*v.z0;g.uniformMatrix4fv(B.u.m,false,m);g.uniform3f(B.u.off,(bolt.wx-v.wx)/bolt.D,(bolt.wy-v.wy)/bolt.D,0);g.uniform2f(B.u.px,2/v.W,2/v.H);g.uniform1f(B.u.w,9);g.uniform1f(B.u.on,bolt.on);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);g.drawArraysInstanced(g.TRIANGLES,0,6,seg.length)}
   return true
  }
  return {draw,strike,slab:()=>slabNow,level:()=>lv,busy:()=>bolts.length>0,end(){dead=true;near.end();far.end()}}
 }
 return {create,rays,celestial,eq,scales,valley,dir,into}
})()
if(typeof module==='object')module.exports=WxVol
