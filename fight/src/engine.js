// WebGL2 VFX 엔진: HDR 장면 → 블룸 → 왜곡/색수차/반사 합성
export const W = 2560, H = 1440;
const NOISE = `uniform sampler2D uN; // R:fbm G:비늘 경계 B:비늘 번호 A:세로줄
float ss(float a,float b,float x){return smoothstep(a,b,x);}`;
const VWORLD = `uniform vec4 uCam; // x,y,배율,회전
vec4 proj(vec2 w){vec2 p=(w-uCam.xy)*uCam.z;float c=cos(uCam.w),s=sin(uCam.w);p=vec2(c*p.x-s*p.y,s*p.x+c*p.y);return vec4(p.x/960.,-p.y/540.,0,1);}`;
const FS = `#version 300 es
layout(location=0) in vec2 a;out vec2 uv;void main(){uv=a*.5+.5;gl_Position=vec4(a,0,1);}`;
const HEAD = `#version 300 es
precision highp float;precision highp int;`;

const SH = {
  bg: [FS, HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uT;${NOISE}uniform vec4 uCam;uniform float uTime,uDim,uPaper;
uniform vec4 uL[8];uniform vec3 uLC[8];
void main(){vec2 s=vec2(uv.x*2.-1.,1.-uv.y*2.)*vec2(960.,540.)/uCam.z;float c=cos(-uCam.w),n=sin(-uCam.w);s=vec2(c*s.x-n*s.y,n*s.x+c*s.y);vec2 w=s+uCam.xy;
 if(uPaper>.5){float f=texture(uN,uv*vec2(3.,1.7)).r*.05+texture(uN,uv*vec2(11.,1.)).a*.02;o=vec4(vec3(.97,.965,.95)-f-.10*pow(length(uv-.5)*1.25,3.),1);return;}
 float by=500.+w.y/1.5;float pf=by<330.?.35:mix(.35,1.,(by-330.)/170.);
 float bx=640.+(w.x-uCam.x*(1.-pf))/1.5;vec2 q=vec2(bx/1280.,clamp(by/768.,.002,.998));q.x=abs(mod(q.x+1.,2.)-1.);
 vec3 col=pow(texture(uT,q).rgb,vec3(1.75))*1.55;float g=ss(330.,360.,by);
 // 흐르는 안개
 float f1=texture(uN,vec2(bx/900.+uTime*.012,by/500.-uTime*.004)).r,f2=texture(uN,vec2(bx/520.-uTime*.02,by/300.)).r;
 float band=exp(-pow((by-345.)/70.,2.))*.9+exp(-pow((by-470.)/150.,2.))*.3;col+=vec3(.10,.15,.145)*band*ss(.35,.8,f1*.6+f2*.5)*.8;
 col*=uDim;
 // 동적 조명: 바닥은 납작한 타원, 벽은 약하게
 for(int i=0;i<8;i++){vec2 d=w-uL[i].xy;if(g>.5)d.y=(w.y-0.)*2.2;float a=exp(-dot(d,d)/(uL[i].z*uL[i].z));
  float tex=.25+2.6*dot(texture(uT,q).rgb,vec3(.4));col+=uLC[i]*a*uL[i].w*tex*(g>.5?.34:.13);}
 o=vec4(col,1);}`],
  // 캐릭터 스프라이트
  spr: [`#version 300 es
layout(location=0) in vec2 a;out vec2 uv;out vec2 wp;uniform vec4 uR;uniform vec4 uP;uniform vec2 uK;${VWORLD}
// uR: 발 기준 사각형, uP: x,y,회전,반전  uK: 가로세로 신축
void main(){uv=a*.5+.5;vec2 p=(uR.xy+uv*uR.zw)*uK;p.x*=uP.w;float c=cos(uP.z),s=sin(uP.z);vec2 h=vec2(0.,-110.);p-=h;p=vec2(c*p.x-s*p.y,s*p.x+c*p.y)+h;wp=uP.xy+p;gl_Position=proj(wp);}`,
  HEAD + `in vec2 uv,wp;out vec4 o;uniform sampler2D uT;${NOISE}uniform vec4 uTint;uniform vec4 uRim;uniform float uA,uDis,uFlat;uniform vec2 uPx;
uniform vec4 uL[8];uniform vec3 uLC[8];uniform float uFlip;
void main(){vec4 t=texture(uT,uv);float al=t.a;vec3 c=pow(t.rgb/max(t.a,.001),vec3(1.9))*1.75;
 float n=texture(uN,wp/420.).r;float e=1.;if(uDis>0.){float k=n+.0001-uDis*1.15+.1;e=ss(0.,.03,k);c+=uRim.rgb*6.*(1.-ss(.03,.13,k));al*=e;}
 vec2 r=vec2(fwidth(uv.x),fwidth(uv.y))*2.2;float aL=texture(uT,uv-vec2(r.x,0)).a,aR=texture(uT,uv+vec2(r.x,0)).a,aU=texture(uT,uv-vec2(0,r.y)).a;
 float rim=clamp(1.-min(aU,min(aL,aR)),0.,1.);c+=uRim.rgb*rim*uRim.a;
 for(int i=0;i<8;i++){vec2 d=wp-uL[i].xy;float f=uL[i].w*exp(-dot(d,d)/(uL[i].z*uL[i].z));float side=d.x>0.?(1.-(uFlip>0.?aL:aR)):(1.-(uFlip>0.?aR:aL));c+=uLC[i]*f*(.55*side+.10+c*.55);}
 c=mix(c,uTint.rgb,uTint.a);if(uFlat>.5)c=uTint.rgb;
 al*=uA;o=vec4(c*al,al);}`],
  // 리본(참격·찌르기·꼬리·먹선)
  rib: [`#version 300 es
layout(location=0) in vec2 a;layout(location=1) in vec4 b;out vec2 uv;out vec2 wp;out float sd;${VWORLD}
void main(){uv=b.xy;sd=b.z;wp=a;gl_Position=proj(a);}`,
  HEAD + `in vec2 uv,wp;in float sd;out vec4 o;${NOISE}uniform float uTime,uLife,uHead,uTail,uType,uLen,uSeed,uI,uSide;uniform vec3 uC1,uC2,uC3;
void main(){float u=uv.x,v=uv.y;if(uSide>.5&&sd>0.)discard;if(uSide<-.5&&sd<=0.)discard;
 float L=u*uLen;float hd=ss(uHead,uHead-.05,u);float tl=ss(uTail-.02,uTail+.25,u);float ends=ss(0.,.04,u)*1.;
 float fb=texture(uN,vec2(L/520.-uTime*.7+uSeed,v*.35+uSeed)).r;float st=texture(uN,vec2(L/1500.-uTime*1.1+uSeed*3.,v*.55+uSeed)).a;float st2=texture(uN,vec2(L/700.-uTime*1.6,v*1.3+uSeed*2.)).a;
 vec3 c=vec3(0);float al=0.;
 if(uType<.5){ // 뱀 비늘 참격
  vec2 q=vec2(L/330.-uTime*.55+uSeed,v*.42+uSeed+.04*sin(L/60.+uTime*9.));vec4 z=texture(uN,q);float edge=1.-ss(.0,.16,z.g);float core=ss(.10,.5,z.g);
  float strand=st*.62+st2*.38;float body=ss(.0,.30,v*1.15+(strand-.62)*1.5)*ss(1.02,.93-.10*(1.-strand),v);float hot=ss(.80,.96,v)*ss(1.,.97,v);
  float age=clamp(uLife*1.35+(uHead-u)*.30,0.,1.);
  vec3 A=mix(uC1,uC2,age);vec3 deep=mix(vec3(.55,.0,.07),vec3(.10,.0,.42),age);
  float dk=.30+.70*ss(.30,.72,strand);
  c=deep*(.25+1.0*core*z.b)*dk+A*edge*1.05*dk+A*pow(strand,3.)*2.1+mix(uC3,A,.45)*hot*1.35*(1.-uLife)+vec3(.9,.0,.12)*pow(1.-v,2.)*.55*dk*(1.-age);
  c+=uC3*ss(.78,.92,strand)*.9*(1.-uLife);
  float er=uLife*1.55-.40;float k=fb*.50+strand*.55+(.20*v-.07)-er;float m=ss(0.,.06,k);c+=mix(uC2,uC1,.35)*2.6*m*(1.-ss(.05,.17,k))*step(-.30,er);
  float a=m*body*hd*tl*ends;c*=a;al=a*.90;
 }else if(uType<1.5){ // 백열 검광 + 붓결 잔상
  float edge=ss(.90,.955,v)*ss(1.,.985,v);float glow=pow(ss(.35,1.,v),5.)*ss(1.,.97,v);float age=uLife;
  float sr=st*.6+st2*.4;float br=ss(.22+age*.6,.50+age*.5,sr*.8+v*.30)*ss(0.,.30,v+(sr-.5)*.5);
  c=uC2*br*(.35+1.1*sr*v);al=br*.80*(1.-age*.8);c+=uC1*pow(sr,4.)*1.3*v*(1.-age);
  float hf=(1.-ss(.35,.95,age));c+=(uC3*edge*4.2+uC1*glow*1.0)*hf*ss(0.,.5,1.-(uHead-u)*.6);
  float a=hd*tl*ends;c*=a;al*=a;al=max(al,edge*a*hf);
 }else if(uType<2.5){ // 척추 꼬리
  float seg=fract(L/19.);float x=abs(v-.5)*2.;float sh=1.-ss(.80,.98,x+pow(abs(seg-.5)*2.,3.)*.18);float gap=ss(.0,.10,seg)*ss(1.,.88,seg);
  float rd=1.-x;c=mix(uC2*.35,uC1,ss(.15,.8,rd))*(.55+.9*gap)+uC3*pow(rd,4.)*.5*gap;c+=uC1*.9*(1.-gap)*.4;c*=.75+.35*sin(L/70.-uTime*11.);
  al=sh*hd*tl;c*=al*(.35+.9*gap);c+=uC2*.5*(1.-ss(.0,1.,x))*hd*tl*.35;
 }else if(uType<3.5){ // 먹 붓선
  float dry=st*.6+st2*.4;float k=dry+.55*(1.-u)+.25-uLife*.95-pow(abs(v-.5)*2.,4.)*.55;al=ss(.36,.46,k)*hd*tl;c=vec3(.012)*al;
 }else if(uType<4.5){ // 직선 섬광
  float x=abs(v-.5)*2.;float cr=exp(-x*x*26.),gl=exp(-x*x*4.)*(1.-x);float f=(1.-uLife);f*=f;c=(uC3*cr*7.+uC1*gl*1.7*(.6+.6*st))*f*hd*tl*ss(0.,.18,u)*ss(1.,.82,u);al=cr*f*hd*tl*.8;
 }else{ // 바람(흰 회오리)
  float x=abs(v-.5)*2.;float k=st*.55+st2*.35+fb*.4-.55-uLife*.3;float m=ss(0.,.45,k)*(1.-ss(.15,1.,x));c=uC1*m*1.15;al=m*.45;float a=hd*tl*ss(0.,.12,u)*ss(1.,.88,u);c*=a;al*=a;
 }
 o=vec4(c*uI,al*min(uI,1.));}`],
  // 인스턴스 입자
  par: [`#version 300 es
layout(location=0) in vec2 a;layout(location=1) in vec4 p;layout(location=2) in vec4 q;layout(location=3) in vec4 r;out vec2 uv;out vec4 col;out vec2 ts;${VWORLD}
void main(){uv=a;col=r;ts=q.yz;vec2 v=a*p.zw;float c=cos(q.x),s=sin(q.x);gl_Position=proj(p.xy+vec2(c*v.x-s*v.y,s*v.x+c*v.y));}`,
  HEAD + `in vec2 uv;in vec4 col;in vec2 ts;out vec4 o;${NOISE}uniform float uTime;
float h(float x){return fract(sin(x*91.7)*4373.5);}
void main(){int T=int(ts.x+.5);float sd=ts.y;float r=length(uv);vec3 c=vec3(0);float al=0.;
 if(T==0){float t=uv.x*.5+.5;float w=mix(.12,1.,t)*sqrt(max(1.-uv.x*uv.x,0.));float d=abs(uv.y)/max(w,.01);float b=ss(1.,.15,d);c=mix(col.rgb,vec3(1.,.95,.85)*max(col.r,max(col.g,col.b)),ss(.6,.0,d)*.75)*b*col.a;}
 else if(T==1){float b=exp(-r*r*5.)*ss(1.,.7,r);c=col.rgb*b*col.a;}
 else if(T==2){float an=atan(uv.y,uv.x)+sd*6.;float R=.62+.07*cos(an*5.+sd*9.)+.09*cos(an*2.+sd*5.);float m=ss(R,R-.10,r);float rm=ss(R-.38,R-.08,r);c=col.rgb*(.25+1.7*rm)*m*col.a;al=m*col.a*.7;}
 else if(T==3||T==4){vec2 q=uv*.27+vec2(h(sd),h(sd+3.))+vec2(0,uTime*.05);float n=texture(uN,q).r*.65+texture(uN,q*2.3+.3).r*.35;float m=ss(.12,.55,n-r*.62+.10)*ss(1.,.55,r);
   if(T==3){c=col.rgb*m*col.a*(.35+1.5*n*n*2.);al=m*col.a*.35;}else{c=col.rgb*(.55+.8*n)*m*col.a;al=m*col.a;}}
 else if(T==5){float an=atan(uv.y,uv.x);float sg=6.2832/(5.+floor(h(sd)*3.));float a0=(floor(an/sg)+.5)*sg;float k=.78+.18*h(floor(an/sg)+sd);float d=r*cos(an-a0)/(k*cos(sg*.5));float m=ss(1.,.93,d);float ln=ss(.86,.78,d);float f=.45+.55*h(floor(an/sg)*1.7+sd);c=col.rgb*f*ln*m*col.a;al=m*col.a;}
 else if(T==6){float n=texture(uN,uv*.22+h(sd)).r;float m=ss(.0,.05,n*1.35-r*.75-.18);float e=1.-ss(.05,.16,n*1.35-r*.75-.18);c=col.rgb*(.7+1.6*e)*m*col.a;al=m*col.a*.6;}
 else if(T==7){float m=ss(.12,.0,abs(r-.78));float hi=exp(-dot(uv-vec2(-.35,-.4),uv-vec2(-.35,-.4))*40.);c=col.rgb*(m*1.4+hi*1.6+.10*ss(.8,.2,r))*col.a;}
 else if(T==8){float x=abs(uv.x),y=abs(uv.y);float b=exp(-y*y/(.0035+.03*pow(1.-x,4.)))*pow(1.-x,2.2);b+=.45*exp(-r*r*40.);c=(col.rgb*b*1.6+vec3(1.)*pow(b,3.)*2.)*col.a;}
 else if(T==9){float d=abs(r-.86);c=col.rgb*(exp(-d*d*900.)*1.5+exp(-d*d*60.)*.4*step(r,.9))*ss(1.,.93,r)*col.a;}
 else if(T==10){vec2 q=uv*vec2(.21,.21)+h(sd);q+=(vec2(texture(uN,uv*.35+sd).r,texture(uN,uv*.35+sd+.4).r)-.5)*.22;float g=texture(uN,q).g+.05*texture(uN,q*5.).r-.02;float n=texture(uN,q*1.4).r;float R=1.-col.a*0.;float m=ss(.05,.0,g-.035*(1.2-r))*ss(1.,.25,r+n*.35);c=col.rgb*m*col.a*2.2;float dk=ss(.12,.02,g)*ss(1.,.35,r+n*.3);al=dk*min(col.a*1.4,.85);}
 else if(T==11){float b=ss(1.,.0,r);al=b*b*col.a;c=vec3(0);}
 else if(T==12){float an=uv.x*3.1416;float fl=texture(uN,vec2(uv.x*.35+h(sd),uv.y*.30+uTime*1.15+sd)).r;float y=uv.y*.5+.5;float m=ss(.0,.35,fl*1.25-abs(uv.x)*(.55+.75*(1.-y))-(1.-y)*.52)*ss(0.,.10,1.-y+.0)*1.;m*=ss(1.,.9,abs(uv.x));c=col.rgb*m*(.5+1.5*m*fl)*col.a;}
 o=vec4(c,al);}`],
  // 글자·뱀 머리용 텍스처 판
  tex: [`#version 300 es
layout(location=0) in vec2 a;out vec2 uv;uniform vec4 uQ;uniform vec3 uM;uniform float uScr;${VWORLD}
void main(){uv=vec2(a.x*.5+.5,a.y*.5+.5);vec2 v=a*uQ.zw;v.y*=uM.y;float c=cos(uM.x),s=sin(uM.x);v=uQ.xy+vec2(c*v.x-s*v.y,s*v.x+c*v.y);gl_Position=uScr>.5?vec4(v.x/960.,-v.y/540.,0,1):proj(v);}`,
  HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uT;${NOISE}uniform float uKind,uA,uDis,uTime,uSeed;uniform vec3 uC1,uC2;
void main(){vec4 t=texture(uT,uv);
 if(uKind<.5){float a=t.a;float n=texture(uN,uv*vec2(1.7,1.)+uSeed).r;float k=n-uDis*1.1+.08;float m=ss(0.,.03,k);float e=(1.-ss(.03,.12,k))*step(.01,uDis);vec3 c=uC1+uC2*e*2.;a*=m*uA;o=vec4(c*a,a);}
 else if(uKind<1.5){ // 뱀 머리: R 몸통 G 외곽 B 눈/송곳니
  float a=t.a;vec4 z=texture(uN,uv*vec2(1.0,.9)+vec2(-uTime*.25,uSeed));float edge=1.-ss(0.,.14,z.g);float n=texture(uN,uv*1.3+uSeed-uTime*.1).r;float k=n-uDis*1.15+.1;float m=ss(0.,.05,k);
  vec3 c=vec3(.42,.0,.20)*t.r*(.5+z.b)+uC1*edge*t.r*1.35+uC1*t.g*2.4+uC2*pow(texture(uN,uv*vec2(.4,2.)-vec2(uTime*.7,0)).a,2.)*1.1*t.r+vec3(1.,.92,1.)*t.b*4.5;c+=uC2*4.*(1.-ss(.05,.16,k))*step(.01,uDis);
  a*=m*uA;o=vec4(c*a,a*.85);}
 else o=vec4(t.rgb,t.a)*uA;}`],
  bright: [FS, HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uT;void main(){vec3 c=min(texture(uT,uv).rgb,vec3(14.));float m=max(c.r,max(c.g,c.b));o=vec4(c*max(m-.95,0.)/max(m,.001),1);}`],
  down: [FS, HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;void main(){vec2 p=uPx;vec3 c=texture(uT,uv).rgb*4.;
 c+=texture(uT,uv+p*vec2(1,1)).rgb*2.+texture(uT,uv+p*vec2(-1,1)).rgb*2.+texture(uT,uv+p*vec2(1,-1)).rgb*2.+texture(uT,uv-p).rgb*2.;o=vec4(c/12.,1);}`],
  up: [FS, HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uT,uB;uniform vec2 uPx;uniform float uK;void main(){vec2 p=uPx;vec3 c=vec3(0);
 c+=texture(uT,uv+p*vec2(1,1)).rgb+texture(uT,uv+p*vec2(-1,1)).rgb+texture(uT,uv+p*vec2(1,-1)).rgb+texture(uT,uv-p).rgb;
 c+=2.*(texture(uT,uv+p*vec2(1.4,0)).rgb+texture(uT,uv-p*vec2(1.4,0)).rgb+texture(uT,uv+p*vec2(0,1.4)).rgb+texture(uT,uv-p*vec2(0,1.4)).rgb);o=vec4(c/12.*uK+texture(uB,uv).rgb,1);}`],
  comp: [FS, HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uT,uBl,uBs,uN;uniform vec4 uRing[4];uniform float uCA,uBlur,uFlash,uInv,uFade,uBar,uGround,uTime,uVig,uPaper,uLine;uniform vec3 uFlashC;uniform vec2 uFocus;
float ss(float a,float b,float x){return smoothstep(a,b,x);}
void main(){vec2 p=uv;vec2 as=vec2(16./9.,1.);vec2 off=vec2(0);
 for(int i=0;i<4;i++){vec2 d=(p-uRing[i].xy)*as;float r=length(d);float w=.055+uRing[i].z*.12;float x=(r-uRing[i].z)/w;off-=normalize(d+1e-5)*exp(-x*x)*x*uRing[i].w/as;}
 p+=off;vec2 dir=(p-uFocus);float ca=uCA*(.3+length(dir))+length(off)*.25;vec3 c;
 if(uBlur>.001){c=vec3(0);float tw=0.;for(int i=0;i<10;i++){float f=float(i)/9.;float w=1.-f*.6;vec2 q=p-dir*uBlur*f;c+=w*vec3(texture(uT,q+dir*ca).r,texture(uT,q).g,texture(uT,q-dir*ca).b);tw+=w;}c/=tw;}
 else c=vec3(texture(uT,p+dir*ca).r,texture(uT,p).g,texture(uT,p-dir*ca).b);
 if(uPaper<.5){c+=texture(uBl,p).rgb*.21;
  // 젖은 돌길 반사
  if(p.y<uGround){float d=uGround-p.y;vec2 q=vec2(p.x+(texture(uBs,p).r)*.0,uGround+d*.9);vec3 r=texture(uBs,q).rgb;float l=dot(texture(uT,p).rgb,vec3(.33));c+=r*min(l*2.2+.03,.45)*exp(-d*3.2)*ss(0.,.05,d);}
  c=max(c,0.);float m=max(c.r,max(c.g,c.b));vec3 h=c/max(m,1e-4);float tm=m<.65?m:.65+.35*(1.-exp(-(m-.65)/.75));c=h*tm;c=mix(c,vec3(tm),ss(2.6,8.,m)*.80);}
 c*=1.-uVig*pow(length((uv-.5)*vec2(1.15,1.)),2.2)*1.7;
 c=pow(max(c,0.),vec3(1./1.75));if(uPaper>.5)c=pow(c,vec3(1.75));
 // 집중선
 if(uLine>.01){vec2 d=(uv-uFocus)*as;float r=length(d),an=atan(d.y,d.x)/6.2832+.5;float s=floor(uTime*24.)*.137;float n=texture(uN,vec2(an*9.,s)).r*.55+texture(uN,vec2(an*31.,s+.4)).r*.45;float k=ss(.50,.60,n+(r-.62)*.34)*ss(.40,.85,r);c=mix(c,vec3(.02,.012,.03),k*uLine*.8);}
 c=mix(c,uFlashC,uFlash);if(uInv>.5){float l=dot(c,vec3(.3,.5,.2));l=ss(.38,.80,l);c=vec3(1.-l);}
 float n=fract(sin(dot(uv*vec2(1920,1080)+uTime*61.,vec2(12.9898,78.233)))*43758.5453);c+=(n-.5)*.007*(1.-uPaper);
 c*=uFade;if(abs(uv.y-.5)>.5-uBar)c=vec3(0);o=vec4(c,1);}`],
};

export function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function noiseTex() { // 이음매 없는 노이즈 512²
  const N = 512, d = new Uint8Array(N * N * 4), R = rng(7);
  const grid = n => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = R(); return g; };
  const samp = (g, nx, ny, x, y) => { x *= nx; y *= ny; let i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); const a = (p, q) => g[(p % nx) + ((q % ny) * nx)]; return (a(i, j) * (1 - f) + a(i + 1, j) * f) * (1 - h) + (a(i, j + 1) * (1 - f) + a(i + 1, j + 1) * f) * h; };
  const O = [4, 8, 16, 32, 64, 128].map(n => [n, grid(n)]);
  const S = [[3, 32], [6, 64], [12, 128], [24, 256]].map(([a, b]) => { const g = new Float32Array(a * b); for (let i = 0; i < g.length; i++) g[i] = R(); return [a, b, g]; });
  const C = 13, px = [], py = [], id = []; for (let i = 0; i < C * C; i++) { const row = Math.floor(i / C); px.push(((i % C) + .5 * (row % 2) + .1 + .55 * R())); py.push(row + .15 + .6 * R()); id.push(R()); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let f = 0, a = .5, t = 0; for (const [n, g] of O) { f += a * samp(g, n, n, u, v); t += a; a *= .55; } f = Math.min(1, Math.max(0, (f / t - .5) * 1.7 + .5));
    let s = 0, b = .5, q = 0; for (const [n, m, g] of S) { s += b * samp(g, n, m, u, v); q += b; b *= .75; } s = Math.min(1, Math.max(0, (s / q - .5) * 1.9 + .5));
    let f1 = 9, f2 = 9, k = 0; const cx = Math.floor(u * C), cy = Math.floor(v * C);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const ii = (cx + i + C) % C, jj = (cy + j + C) % C, n = jj * C + ii; let dx = px[n] - ii + cx + i - u * C, dy = py[n] - jj + cy + j - v * C; const e = Math.hypot(dx, dy); if (e < f1) { f2 = f1; f1 = e; k = n; } else if (e < f2) f2 = e; }
    const o = (y * N + x) * 4; d[o] = f * 255; d[o + 1] = Math.min(1, (f2 - f1)) * 255; d[o + 2] = id[k] * 255; d[o + 3] = s * 255;
  }
  return { N, d };
}

export class Engine {
  constructor(cv) {
    const gl = this.gl = cv.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
    gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_color_buffer_half_float');
    this.P = {}; for (const k in SH) this.P[k] = this.prog(k, ...SH[k]);
    this.vaoQ = gl.createVertexArray(); gl.bindVertexArray(this.vaoQ); const b = this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.vaoR = gl.createVertexArray(); gl.bindVertexArray(this.vaoR); this.bufR = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufR); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);
    this.vaoP = gl.createVertexArray(); gl.bindVertexArray(this.vaoP); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); this.bufP = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufP);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i + 1, 1); }
    const n = noiseTex(); this.noise = this.tex(n.d, n.N, n.N, true);
    this.scene = this.fbo(W, H); this.mips = []; let w = W, h = H; for (let i = 0; i < 6; i++) { w >>= 1; h >>= 1; this.mips.push(this.fbo(w, h)); } this.ups = this.mips.slice(0, 5).map(m => this.fbo(m.w, m.h));
    this.T = {}; this.lights = [];
  }
  prog(name, vs, fs) { const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error('셰이더 오류 ' + name + ': ' + gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('링크 오류 ' + name + gl.getProgramInfoLog(p)); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, a.name); } return { p, u }; }
  tex(src, w, h, rep) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); if (src instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); else { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); } gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); const m = rep ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, m); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, m); t.w = w || src.width; t.h = h || src.height; return t; }
  fbo(w, h) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; }
  use(k, u = {}, T = {}) { const gl = this.gl, P = this.P[k]; gl.useProgram(P.p); let i = 0; const all = { uN: this.noise, ...T }; for (const n in all) if (P.u[n] !== undefined) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, all[n]); gl.uniform1i(P.u[n], i++); }
    const g = { uCam: this.cam, uTime: this.time, uL: this._L, uLC: this._LC, ...u }; for (const n in g) { const l = P.u[n]; if (l === undefined || l === null) continue; const v = g[n]; if (typeof v === 'number') gl.uniform1f(l, v); else if (n === 'uL' || n === 'uRing') gl.uniform4fv(l, v); else if (n === 'uLC') gl.uniform3fv(l, v); else gl['uniform' + v.length + 'fv'](l, v); } }
  target(f) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f ? f.f : null); gl.viewport(0, 0, f ? f.w : W, f ? f.h : H); }
  quadDraw() { const gl = this.gl; gl.bindVertexArray(this.vaoQ); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  begin(time, cam, post) { const gl = this.gl; this.time = time; this.cam = cam; this.post = post; const L = this.lights.slice().sort((a, b) => b[3] - a[3]).slice(0, 8); this._L = new Float32Array(32).fill(0).map((_, i) => i % 4 === 2 ? 1 : 0); this._LC = new Float32Array(24); L.forEach((l, i) => { this._L.set(l.slice(0, 4), i * 4); this._LC.set(l.slice(4, 7), i * 3); });
    this.target(this.scene); gl.disable(gl.BLEND); this.use('bg', { uDim: post.dim, uPaper: post.paper }, { uT: this.T.bg }); this.quadDraw(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
  sprite(s) { const t = this.T[s.n]; if (!t) throw Error('스프라이트 없음 ' + s.n); this.use('spr', { uR: s.rect, uP: [s.x, s.y, s.rot || 0, s.dir], uK: s.k || [1, 1], uTint: s.tint || [0, 0, 0, 0], uRim: s.rim || [0, 0, 0, 0], uA: s.a ?? 1, uDis: s.dis || 0, uFlat: s.flat ? 1 : 0, uPx: [1 / t.w, 1 / t.h], uFlip: s.dir }, { uT: t }); this.quadDraw(); }
  ribbon(r, side) { const gl = this.gl; this.use('rib', { uLife: r.life, uHead: r.head ?? 1.1, uTail: r.tail ?? -.5, uType: r.type, uLen: r.len, uSeed: r.seed || 0, uI: r.i ?? 1, uSide: side || 0, uC1: r.c1, uC2: r.c2, uC3: r.c3 || [1, 1, 1] }); gl.bindVertexArray(this.vaoR); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufR); gl.bufferData(gl.ARRAY_BUFFER, r.v, gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, r.v.length / 6); }
  particles(a) { if (!a.length) return; const gl = this.gl; this.use('par'); gl.bindVertexArray(this.vaoP); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufP); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, a.length / 12); }
  plate(p) { this.use('tex', { uQ: [p.x, p.y, p.w / 2, p.h / 2], uM: [p.rot || 0, p.fy || 1, 0], uScr: p.scr ? 1 : 0, uKind: p.kind || 0, uA: p.a ?? 1, uDis: p.dis || 0, uSeed: p.seed || 0, uC1: p.c1 || [1, 1, 1], uC2: p.c2 || [1, 1, 1] }, { uT: p.t }); this.quadDraw(); }
  end() { const gl = this.gl, q = this.post; gl.disable(gl.BLEND); let src = this.scene;
    if (!q.paper) { this.mips.forEach((m, i) => { this.target(m); if (i === 0) this.use('bright', {}, { uT: src.t }); else this.use('down', { uPx: [1 / src.w, 1 / src.h] }, { uT: src.t }); this.quadDraw(); src = m; }); for (let i = 4; i >= 0; i--) { this.target(this.ups[i]); this.use('up', { uPx: [1 / src.w, 1 / src.h], uK: .86 }, { uT: src.t, uB: this.mips[i].t }); this.quadDraw(); src = this.ups[i]; } }
    this.target(null); const R = new Float32Array(16); (q.rings || []).slice(0, 4).forEach((r, i) => R.set(r, i * 4));
    this.use('comp', { uRing: R, uCA: q.ca, uBlur: q.blur, uFlash: q.flash, uFlashC: q.flashC || [1, 1, 1], uInv: q.inv ? 1 : 0, uFade: q.fade, uBar: q.bar, uGround: q.ground, uVig: q.vig, uLine: q.line || 0, uPaper: q.paper, uFocus: q.focus || [.5, .5] }, { uT: this.scene.t, uBl: this.ups[0].t, uBs: this.ups[2].t }); this.quadDraw(); }
  overlay(p) { const gl = this.gl; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.plate({ ...p, scr: 1, kind: 2 }); }
}
