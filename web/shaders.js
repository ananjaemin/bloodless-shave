// 모든 셰이더. 조명 방향과 색은 LIGHT 한곳에만 있다.
const LIGHT = `#version 300 es
precision highp float; precision highp sampler2DShadow;
// 피부 지도의 크기와 펼친 각도(가로, 세로). game/shop.blood와 같다. GRAIN은 무늬 크기를 맞추는 배율이다.
const vec2 MAP=vec2(832.,544.), SPAN=vec2(5.2,2.992), GRAIN=vec2(1.3,1.36);
const vec3 KEY=normalize(vec3(-.55,.72,.80)), KEY_C=vec3(1.,.87,.70)*2.15;
const vec3 RIM=normalize(vec3(.62,.58,-.62)), RIM_C=vec3(1.,.70,.38)*3.1;
const vec3 RIM2=normalize(vec3(-.85,.25,-.55)), RIM2_C=vec3(.62,.80,.72)*.95;
vec3 sky(vec3 n){ return mix(vec3(.15,.125,.085),vec3(.36,.42,.41),n.y*.5+.5); }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 film(vec3 x){ x*=.92; x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); return pow(clamp(x,0.,1.),vec3(1./2.2)); }
uniform float uWire;
vec3 wireTint(vec3 col,vec3 N,vec3 V,float grid){
  if(uWire<=.001) return col;
  float fr=pow(1.-abs(dot(N,V)),1.65);
  float rim=clamp(dot(N,normalize(vec3(-.35,.78,.52)))*.5+.5,0.,1.);
  vec3 w=vec3(.018,.002,.003)+vec3(.96,.10,.08)*(fr*.95+grid*.85+rim*.26);
  return mix(col,w,uWire);
}
`
// 머리 좌표를 월드로. 목 아래로 갈수록 덜 돌고, 면도기 둘레의 피부는 날에 딸려 밀린다.
const POSE = `
uniform vec2 uPose; uniform vec3 uAt,uTug; uniform float uPress,uWince,uFace[12];
uniform float uBowl; uniform mat4 uBowlM;
// 0 왼눈썹 1 오른눈썹 2 미간 3 안쪽들림 4 왼꺼풀 5 오른꺼풀 6 조임 7 입꼬리 8 벌림 9 이악묾 10 눈동자. game/mood.blood와 같다.
const float LIP=-.591;
float parted(float ax){ return max(uFace[8],uFace[9]*.44)*clamp(1.-pow(ax/mix(.185,.140,clamp(uFace[8],0.,1.)),mix(2.,3.4,clamp(uFace[8],0.,1.))),0.,1.); }
vec3 emote(vec3 p){ float front=smoothstep(.15,.40,p.z); if(front<=0.) return p; vec3 q=p; float a=abs(q.x),s=sign(q.x),m=q.y-LIP;
  p.y+=(q.x<0.?uFace[0]:uFace[1])*.070*exp(-pow((q.y-.30)/.125,2.))*smoothstep(0.,.10,a)*front;
  float in_=exp(-pow((a-.16)/.11,2.)-pow((q.y-.285)/.11,2.))*front; p.y+=(uFace[3]*.055-uFace[2]*.050)*in_; p.x-=s*uFace[2]*.028*in_;
  float cor=exp(-pow((a-.185)/.085,2.)-pow(m/.085,2.))*front; p.y+=uFace[7]*.066*cor; p.x+=s*uFace[7]*.030*cor;
  float ck=exp(-pow((a-.36)/.15,2.)-pow((q.y+.22)/.16,2.))*front; p.y+=(max(uFace[7],0.)*.032+uFace[6]*.020)*ck; p.z+=max(uFace[7],0.)*.020*ck;
  float up=smoothstep(-.010,.010,m); p.y+=parted(a)*front*mix(-.088*exp(-pow(m/.26,2.)),.032*exp(-pow(m/.10,2.)),up);
  p.y-=max(uFace[8],0.)*.030*exp(-pow((m+.26)/.20,2.))*(1.-smoothstep(.15,.50,a))*front; return p; }
mat3 turnBy(float yaw,float pitch){ float s=sin(-pitch),c=cos(-pitch),a=sin(yaw),b=cos(yaw);
  return mat3(vec3(b,0,-a),vec3(a*s,c,b*s),vec3(a*c,-s,b*c)); }
mat3 poseAt(float y){ float w=smoothstep(-1.66,-1.04,y); return turnBy(uPose.x*w,uPose.y*w); }
vec3 sever(vec3 p){ if(uBowl<.5) return p; float t=smoothstep(-.74,-1.18,p.y); vec3 cap=vec3(0.,-.82,-.08); return mix(p,cap+normalize(p-cap+vec3(0,0,1e-4))*vec3(.34,.14,.34),t); }
vec3 pull(vec3 p,vec3 n){ if(uBowl>.5) return sever(emote(p)); vec3 d=p-uAt; float q=dot(d,d);
  p+=uTug*exp(-q/.050)-n*uPress*(.014*exp(-q/.010)-.006*exp(-q/.045));
  float m=exp(-dot((p-vec3(0,-.60,.8))*vec3(3.2,7.,3.),(p-vec3(0,-.60,.8))*vec3(3.2,7.,3.)));
  p.x*=1.+uWince*.22*m; p.y-=uWince*.030*m*abs(p.x)*6.; return emote(p); }
vec3 place(vec3 p,mat3 R){ const vec3 c=vec3(0,-.95,-.12); return R*(p-c)+c; }
`
const SHADOW = `
uniform highp sampler2DShadow uShadow; uniform mat4 uLight;
float lit(vec3 p,vec3 n,float bias){ vec4 q=uLight*vec4(p+n*.012,1.); vec3 s=q.xyz*.5+.5; float t=0.;
  float r=6.2832*h21(gl_FragCoord.xy); mat2 m=mat2(cos(r),sin(r),-sin(r),cos(r));
  const vec2 k[6]=vec2[6](vec2(.1,.3),vec2(-.6,.4),vec2(.7,-.2),vec2(-.3,-.8),vec2(.5,.8),vec2(-.95,-.25));
  for(int i=0;i<6;i++) t+=texture(uShadow,vec3(s.xy+m*k[i]*.0026,s.z-bias)); return t/6.; }
`
// 얼굴과 눈꺼풀이 같이 쓰는 살빛과 조명
const FLESH = `
const vec3 SKIN=vec3(.224,.121,.087);
float ggx(float nh,float r){ float a=r*r,a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(3.1416*d*d); }
vec3 flesh(vec3 alb,vec3 N,vec3 V,float sh,float ao,float r,vec3 wrap,float gain){
  float nl=dot(N,KEY); vec3 dif=clamp((nl+wrap)/(1.+wrap),0.,1.); dif*=dif*.35+.65;
  vec3 shc=pow(vec3(sh),vec3(.62,.95,1.1)),aoc=pow(vec3(ao),vec3(.75,1.05,1.2));
  vec3 col=alb*(KEY_C*dif*shc*mix(.6,1.,ao)+sky(N)*aoc*.92);
  float ndr=dot(N,RIM),fr=pow(1.-max(dot(N,V),0.),2.2);
  col+=alb*RIM_C*pow(clamp((ndr+.25)/1.25,0.,1.),1.6)*.85*ao+RIM_C*fr*clamp(ndr+.35,0.,1.)*.20*ao;
  col+=alb*RIM2_C*clamp((dot(N,RIM2)+.3)/1.3,0.,1.)*ao;
  vec3 H=normalize(KEY+V); float F=.035+.965*pow(1.-max(dot(H,V),0.),5.);
  col+=KEY_C*ggx(max(dot(N,H),0.),r)*F*clamp(nl,0.,1.)*sh*gain*.32;
  col+=RIM_C*ggx(max(dot(N,normalize(RIM+V)),0.),r)*.05*clamp(ndr,0.,1.)*ao; return col; }
`
const MESH_IN = `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aM;\n`

const HEAD_VS = LIGHT + POSE + MESH_IN + `uniform mat4 uView; centroid out vec3 vP,vN,vL; centroid out vec4 vM;
void main(){ vL=aP; vM=aM; if(uBowl>.5){ mat3 R=mat3(uBowlM); vec3 ln=normalize(mix(aN,vec3(0,-1,0),smoothstep(-.78,-1.12,aP.y))); vN=R*ln; vP=(uBowlM*vec4(pull(aP,aN),1.)).xyz; } else { mat3 R=poseAt(aP.y); vN=R*aN; vP=place(pull(aP,aN),R); } gl_Position=uView*vec4(vP,1.); }`
const HEAD_FS = LIGHT + SHADOW + FLESH + `
uniform float uFace[12];
centroid in vec3 vP,vN,vL; centroid in vec4 vM; uniform vec3 uEye; uniform sampler2D uSkin; uniform float uWince; out vec4 o;
vec2 uvOf(vec3 p){ vec3 d=p-vec3(0,-.2,.05); return vec2(atan(d.x,d.z)/SPAN.x+.5,(asin(clamp(d.y/length(d),-1.,1.))+1.5)/SPAN.y); }
void main(){
  vec3 N=normalize(vN),V=normalize(uEye-vP); vec2 uv=uvOf(vL),gv=uv*GRAIN; vec2 tx=1./MAP;
  bool in_=uv.x>.002&&uv.x<.998&&uv.y>.002&&uv.y<.998; vec4 m=in_?texture(uSkin,uv):vec4(0);
  // 살결
  float g2=vn(gv*vec2(260.,170.)); vec3 T=normalize(cross(vec3(0,1,0),N)),B=cross(N,T);
  N=normalize(N+(T*(vn(gv*vec2(700.,430.))-.5)+B*(vn(gv*vec2(700.,430.)+9.)-.5))*.085);
  vec3 alb=SKIN*(.95+.10*g2);
  alb=mix(alb,alb*vec3(.62,.50,.47),vM.w*.62);
  alb=mix(alb,vec3(.280,.100,.074),vM.z*.40);
  alb=mix(alb,vec3(.262,.106,.104),vM.y*.82);
  alb=mix(alb,vec3(.46,.13,.105),m.b*.42);
  // 벌어진 입: 어두운 속, 윗니와 아랫니, 혀
  float gap=max(uFace[8],uFace[9]*.44)*clamp(1.-pow(abs(vL.x)/mix(.185,.140,clamp(uFace[8],0.,1.)),mix(2.,3.4,clamp(uFace[8],0.,1.))),0.,1.);
  float lv=(vL.y+.591)/.020+.5; float maw=vL.z>.6?smoothstep(.10,.22,gap)*smoothstep(-.06,.06,lv)*smoothstep(1.06,.94,lv):0.;
  vec3 maw_=vec3(.050,.010,.010); float grit=clamp(uFace[9]-uFace[8]*2.,0.,1.),tooth=smoothstep(.10,.20,abs(fract(vL.x*22.+.5)-.5)*2.);
  maw_=mix(maw_,vec3(.30,.07,.065),smoothstep(.34,.10,lv+vL.x*vL.x*14.)*(1.-grit)); float teeth=max(smoothstep(.72,.80,lv),grit*smoothstep(.03,.09,abs(lv-.5))); maw_=mix(maw_,vec3(.62,.58,.50)*mix(.45,1.,tooth),teeth);
  // 수염 그늘: 빽빽한 곳은 어둡게, 한 번 민 곳은 점점이 거뭇하게
  float full=smoothstep(.50,.80,m.r),stub=smoothstep(.10,.36,m.r)*(1.-full);
  vec2 c=uv*MAP*1.05; vec2 id=floor(c),f=fract(c)-.5; float rnd=h21(id);
  float dots=smoothstep(.34,.12,length(f-(vec2(rnd,h21(id+7.))-.5)*.6))*step(.18,rnd);
  alb=mix(alb,alb*vec3(.66,.72,.80),stub*.72); alb=mix(alb,vec3(.060,.052,.052),stub*dots*.55);
  alb=mix(alb,vec3(.0095,.0082,.0080),full*.95);
  // 피: 두께를 높이로 보고 빛을 받게 한다
  float h=m.g; float hx=texture(uSkin,uv+vec2(tx.x,0)).g-texture(uSkin,uv-vec2(tx.x,0)).g,hy=texture(uSkin,uv+vec2(0,tx.y)).g-texture(uSkin,uv-vec2(0,tx.y)).g;
  float wet=in_?smoothstep(.05,.20,h):0.; N=normalize(N-(T*hx+B*hy)*1.5*wet);
  alb=mix(alb,mix(vec3(.30,.014,.013),vec3(.16,.003,.005),smoothstep(.2,.8,h)),wet);
  alb=mix(alb,maw_,maw); float sh=lit(vP,N,.0022),fr=pow(1.-max(dot(N,V),0.),2.2);
  vec3 wrap=mix(vec3(.42,.16,.08),vec3(.05),max(wet,full));
  N=normalize(mix(N,V,maw*.8));
  float r=mix(mix(.46,.36,smoothstep(.45,1.0,vL.y)),.42,vM.y); r=mix(r,.62,max(full,stub*.5)); r=mix(r,.13,wet); float slick=in_?smoothstep(.03,.11,m.a)*(1.-full):0.; r=mix(r,.24,slick*.8);
  vec3 col=flesh(alb,N,V,sh,vM.x,r,wrap,.9+wet*1.6+slick*.5);
  col+=wet*sky(reflect(-V,N))*(.04+fr*.35);
  float wg=max(smoothstep(.90,.98,abs(sin(vL.y*22.))),smoothstep(.92,.99,abs(sin(atan(vL.x,vL.z)*12.))));
  o=vec4(wireTint(film(col),N,V,wg*.55),1.);
}`

// 거품 결과 빛. 날에 뭉친 덩이와 얼굴의 거품이 같이 쓴다.
const SUDS = `
vec3 suds(vec3 N,vec3 V,float sh,float ao,vec3 tint){ float nl=dot(N,KEY); vec3 wrap=clamp((nl+vec3(.55,.48,.44))/vec3(1.55,1.48,1.44),0.,1.);
  vec3 alb=vec3(.80,.795,.775)*tint; vec3 col=alb*(KEY_C*wrap*mix(.42,1.,sh)*.60*mix(.7,1.,ao)+sky(N)*ao*.95);
  col+=alb*RIM_C*pow(clamp((dot(N,RIM)+.35)/1.35,0.,1.),1.5)*.34*ao+alb*RIM2_C*clamp((dot(N,RIM2)+.3)/1.3,0.,1.)*.6*ao;
  col+=KEY_C*pow(max(dot(N,normalize(KEY+V)),0.),40.)*.035*sh; return col; }
`
// 피부 지도의 a(거품 두께)만큼 부풀린 껍질. 정점은 번호로만 그리고 자리는 텍스처에서 읽는다.
const FOAM_VS = LIGHT + POSE + `
uniform mat4 uView; uniform highp sampler2D uShell; uniform sampler2D uSkin; out vec3 vP,vN; out vec2 vUv; out float vF,vH;
vec4 spot(ivec2 q){ q=clamp(q,ivec2(0),ivec2(319,199)); vec4 s=texelFetch(uShell,q,0); vec2 uv=(vec2(q*2)+vec2(96.5,.5))/MAP,gv=uv*GRAIN; vec2 e=vec2(2.6,1.7)/MAP; vec4 m=(textureLod(uSkin,uv,0.)*2.+textureLod(uSkin,uv+e,0.)+textureLod(uSkin,uv-e,0.)+textureLod(uSkin,uv+vec2(e.x,-e.y),0.)+textureLod(uSkin,uv+vec2(-e.x,e.y),0.)+textureLod(uSkin,uv+vec2(e.x*1.5,0),0.)+textureLod(uSkin,uv-vec2(e.x*1.5,0),0.))/8.;
  float hairy=smoothstep(.38,.92,m.r),f=smoothstep(.02,.95,m.a); f=f*(2.-f); if(s.w<0.){ f=0.; s.w=0.; } vec3 d=normalize(s.xyz-vec3(0,-.2,.05));
  float lump=vn(gv*vec2(34.,21.)+2.)*.030+vn(gv*vec2(84.,52.)+7.)*.013+vn(gv*vec2(190.,118.)+3.)*.004;
  float h=f*(mix(.024,s.w*.62+.040,hairy)+(lump-.023)*mix(.45,1.,hairy))-(1.-f)*.016; return vec4(s.xyz+d*h,f); }
void main(){ ivec2 q=ivec2(gl_VertexID%320,gl_VertexID/320); vec4 c=spot(q); vec3 r=texelFetch(uShell,q,0).xyz;
  vec3 dx=spot(q+ivec2(1,0)).xyz-spot(q-ivec2(1,0)).xyz,dy=spot(q+ivec2(0,1)).xyz-spot(q-ivec2(0,1)).xyz; vec3 n=normalize(cross(dx,dy)+1e-7);
  vec3 o=normalize(r-vec3(0,-.2,.05)); vUv=(vec2(q*2)+vec2(96.5,.5))/MAP; vF=c.w; vH=length(c.xyz-r);
  if(uBowl>.5){ mat3 R=mat3(uBowlM); vN=R*n; vP=(uBowlM*vec4(pull(c.xyz,o),1.)).xyz; if(r.y<-1.02) vF=0.; } else { mat3 R=poseAt(r.y); vN=R*n; vP=place(pull(c.xyz,o),R); } gl_Position=uView*vec4(vP,1.); }`
const FOAM_FS = LIGHT + SHADOW + SUDS + `
in vec3 vP,vN; in vec2 vUv; in float vF,vH; uniform vec3 uEye; uniform sampler2D uSkin; out vec4 o;
void main(){ vec2 gv=vUv*GRAIN; float g=vn(gv*vec2(520.,325.)),g2=vn(gv*vec2(1100.,690.)+5.); if(vF<.16+.16*g) discard;
  vec3 N=normalize(vN),V=normalize(uEye-vP); if(dot(N,V)<0.&&!gl_FrontFacing) N=-N; vec3 T=normalize(cross(vec3(0,1,0),N)),B=cross(N,T);
  float e=.0016; float gx=vn((gv+vec2(e,0))*vec2(520.,325.))-g,gy=vn((gv+vec2(0,e*1.6))*vec2(520.,325.))-g; N=normalize(N-(T*gx+B*gy)*.20);
  float pore=smoothstep(.78,.95,g2); float blood=texture(uSkin,vUv).g; vec3 tint=mix(vec3(1.),vec3(.86,.20,.18),smoothstep(.04,.55,blood)*.82)*(1.-.10*pore);
  o=vec4(wireTint(film(suds(N,V,lit(vP,N,.004),mix(.72,1.,smoothstep(.0,.05,vH))*(.90+.10*g),tint)),N,V,.25),1.); }`
const FOAM_Z = LIGHT + `in float vF; void main(){ if(vF<.24) discard; }`

const EYE_VS = LIGHT + POSE + MESH_IN + `uniform mat4 uView; uniform vec3 uBall; centroid out vec3 vP,vN,vD;
void main(){ vD=aN; if(uBowl>.5){ vN=mat3(uBowlM)*aN; vP=(uBowlM*vec4(uBall+aN*.162,1.)).xyz; } else { mat3 R=turnBy(uPose.x,uPose.y); vN=R*aN; vP=place(uBall+aN*.162,R); } gl_Position=uView*vec4(vP,1.); }`
// 아몬드꼴로 뜬 눈. 눈꺼풀은 눈알에 칠하고 얼굴과 같은 살빛을 쓴다. 윗꺼풀이 눈동자를 조금 덮어 무심해 보인다.
const EYE_FS = LIGHT + SHADOW + FLESH + `
centroid in vec3 vP,vN,vD; uniform vec3 uEye,uLook,uBall; uniform float uBlink,uWince,uFace[12]; out vec4 o;
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP),d=normalize(vD); float sd=sign(uBall.x),x=d.x*sd;
  vec3 L=normalize(uLook-vec3(uBall.x*.16,0,0));
  float open=1.-uBlink,w=clamp(1.-pow(abs(x+.02)/.90,2.2),0.,1.),mid=-.06-x*.07;
  float wide=sd<0.?uFace[4]:uFace[5],hi=.22+min(L.y,.1)*.40+max(wide,0.)*.40+min(wide,0.)*.34+x*(uFace[2]*.20-uFace[3]*.16),lo=.31+min(L.y,0.)*.10+max(wide,0.)*.22-uFace[6]*.20;
  float top=mid+w*mix(-.16,max(hi,-.10),open*(1.-uWince*.35)),low=mid-w*mix(.16,max(lo,.02),open*(1.-uWince*.2));
  float lid=max(smoothstep(top-.012,top+.012,d.y),smoothstep(low+.012,low-.012,d.y));
  float a=acos(clamp(dot(d,L),-1.,1.))/(1.+uFace[10]*.55);
  vec3 iris=mix(vec3(.034,.016,.009),vec3(.075,.036,.018),smoothstep(.12,.34,a)); vec3 e=mix(iris,vec3(.50,.465,.43),smoothstep(.36,.42,a));
  e=mix(vec3(.004),e,smoothstep(.150,.175,a)); e*=mix(1.,.36,smoothstep(.0,.17,d.y-top+.17)); e=mix(e,vec3(.40,.20,.165),smoothstep(.50,.85,abs(d.x))*.55);
  // 쌍꺼풀 주름, 속눈썹, 눈 밑 주름
  float up=d.y-top,dn=low-d.y; vec3 skin=SKIN*vec3(.80,.72,.70);
  float crease=exp(-pow((up-.20-w*.05)/.045,2.))*smoothstep(-.05,.35,w)*open; skin*=1.-.46*crease;
  skin*=1.-.30*exp(-pow((dn-.20)/.05,2.))*w; skin=mix(skin,SKIN*vec3(.95,.72,.66),exp(-pow((dn-.03)/.035,2.))*.8);
  float line=exp(-pow((up-.014)/.044,2.))+.30*exp(-pow((dn-.004)/.018,2.)); skin=mix(skin,vec3(.012,.008,.007),clamp(line,0.,1.)*.95);
  float sh=lit(vP,N,.003); vec3 col=flesh(skin,N,V,sh,.86-.3*crease,.50,vec3(.42,.16,.08),.8);
  float nl=max(dot(N,KEY)*.7+.3,0.); vec3 ball=e*(KEY_C*nl*mix(.35,1.,sh)*.80+sky(N)*.70);
  float s=pow(max(dot(N,normalize(KEY+V)),0.),420.)*6.+pow(max(dot(N,normalize(vec3(.5,.6,.8)+V)),0.),160.)*.25; ball+=s;
  o=vec4(wireTint(film(mix(ball,col,lid)),N,V,.2),1.); }`

// 가닥 하나를 카메라를 보는 띠로 그린다. uFree=1이면 잘려서 떨어지는 털이다.
const HAIR_VS = LIGHT + POSE + `layout(location=0) in vec4 aR; layout(location=1) in vec4 aW; layout(location=2) in vec4 aB;
uniform mat4 uView; uniform vec3 uEye; uniform float uFree,uTime,uFat; centroid out vec3 vP,vT,vN; centroid out float vK,vU,vS,vStub,vGray;
void main(){ float k=float(gl_VertexID>>1)/6.,s=float(gl_VertexID&1)*2.-1.; float L=aB.w; mat3 R=mat3(1.); vec3 root=aR.xyz,n=aW.xyz,d=aB.xyz; float w=aW.w;
  if(uFree>.5){ n=d; w=.0080; } else if(uBowl>.5){ R=mat3(uBowlM); root=pull(root-n*.006,n); root=(uBowlM*vec4(root,1.)).xyz; n=R*n; d=R*d; if(aR.y<-1.02) L=0.; } else { R=turnBy(uPose.x,uPose.y); root=pull(root-n*.006,n); root=place(root,R); n=R*n; d=R*d; }
  vec3 side=normalize(cross(d,vec3(.31,.5,.8))+1e-4),up=cross(side,d); float a=aR.w*40.;
  vec3 mid=root+normalize(n+d*.7)*L*.46,tip=root+d*L; float idle=uFree>.5?0.:.010*L*sin(uTime*1.3+root.x*4.+root.y*3.);
  tip+=side*(sin(a)*.10*L+idle)+up*cos(a)*.10*L; vec3 p=mix(mix(root,mid,k),mix(mid,tip,k),k); vec3 t=normalize(mix(mid-root,tip-mid,k)+1e-5);
  float wave=sin(k*8.+a)*.013*smoothstep(.06,.30,L)*k; p+=side*wave;
  vec3 v=normalize(uEye-p); vec3 x=normalize(cross(t,v)); p+=x*s*w*uFat*.5*mix(1.,.22,k*k*k);
  vP=p; vT=t; vN=normalize(mix(n,normalize(p-(R*vec3(0,.33,.32)+vec3(0,-.95,-.12))),.45)); vK=k; vU=s; vS=aR.w; vGray=uFree>.5||aR.y>.1?0.:step(.90,fract(aR.w*57.3))*smoothstep(.40,.58,abs(aR.x))*smoothstep(-1.,-.72,aR.y); vStub=smoothstep(.06,.03,L); if(uFree<.5&&L<.035) L=0.;
  gl_Position=L<=0.?vec4(2.,2.,2.,1.):uView*vec4(p,1.); }`
const HAIR_FS = LIGHT + SHADOW + `
centroid in vec3 vP,vT,vN; centroid in float vK,vU,vS,vStub,vGray; uniform vec3 uEye; uniform float uFree; out vec4 o;
void main(){ vec3 V=normalize(uEye-vP),T=normalize(vT),N=normalize(vN+cross(T,V)*vU*.55);
  float deep=mix(smoothstep(-.05,.75,vK),1.,max(uFree*.7,vStub)); float sh=lit(vP,N,.0035);
  vec3 alb=mix(vec3(.0022,.0020,.0022),vec3(.0070,.0058,.0055),vS*vS*.75+vK*.25); alb=mix(alb,vec3(.16,.155,.15),vGray*.85);
  float tl=dot(T,KEY),df=sqrt(max(1.-tl*tl,0.))*clamp(dot(N,KEY)*.65+.35,0.,1.);
  vec3 H=normalize(KEY+V); float th=dot(T,H)+(vS-.5)*.16; float sp=pow(sqrt(max(1.-th*th,0.)),70.),sp2=pow(sqrt(max(1.-(th+.12)*(th+.12),0.)),18.);
  vec3 col=alb*(KEY_C*df*sh+sky(N)*.85)*mix(.22,1.,deep);
  col+=KEY_C*(sp*.020*vec3(1.,.95,.90)+sp2*alb*1.1)*sh*deep*clamp(dot(N,KEY)+.3,0.,1.);
  float tr=dot(T,RIM); vec3 HR=normalize(RIM+V); float rs=pow(sqrt(max(1.-pow(dot(T,HR),2.),0.)),24.);
  col+=RIM_C*sqrt(max(1.-tr*tr,0.))*clamp(dot(N,RIM)+.15,0.,1.)*(alb*1.6+rs*.026)*deep;
  col+=RIM2_C*clamp(dot(N,RIM2),0.,1.)*(alb+.003)*deep;
  o=vec4(wireTint(film(col),N,V,.15),1.); }`

const ENV = `
vec3 env(vec3 d){ float t=d.y*.5+.5; vec3 c=mix(vec3(.10,.085,.055),vec3(.34,.38,.32),smoothstep(.30,.55,t)); c=mix(c,vec3(1.25,1.18,1.02),smoothstep(.60,.95,t));
  float a=atan(d.x,d.z); float trunk=smoothstep(.35,.0,abs(fract(a*1.6+.2)-.5))*smoothstep(.72,.45,t)*smoothstep(.2,.42,t); c*=1.-trunk*.72;
  c+=KEY_C*1.7*pow(max(dot(d,KEY),0.),90.)+RIM_C*1.6*pow(max(dot(d,RIM),0.),50.); return c; }
`
const RAZOR_VS = LIGHT + MESH_IN + `uniform mat4 uView,uModel; centroid out vec3 vP,vN,vL; centroid out vec4 vM;
void main(){ vL=aP; vM=aM; vN=mat3(uModel)*aN; vP=(uModel*vec4(aP,1.)).xyz; gl_Position=uView*vec4(vP,1.); }`
const RAZOR_FS = LIGHT + SHADOW + ENV + `
centroid in vec3 vP,vN,vL; centroid in vec4 vM; uniform vec3 uEye; uniform float uStrain; out vec4 o;
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP),R=reflect(-V,N); 
  float len=vL.y*.70+vL.z*.714-.0084,an=atan(vL.z*.70-vL.y*.714,vL.x); vec2 kn=vec2(len*46.+an*3.,len*46.-an*3.);
  vec3 bump=cross(N,normalize(vec3(.3,1.,.2))); N=normalize(N+vM.y*(bump*cos(kn.x*6.2832)+cross(N,bump)*cos(kn.y*6.2832))*.20); R=reflect(-V,N);
  float fr=pow(1.-max(dot(N,V),0.),4.);
  vec3 f0=mix(vec3(.74,.76,.78),vec3(.95,.62,.26),smoothstep(.4,.6,vM.y)); float sh=lit(vP,N,.004);
  vec3 col=env(R)*mix(f0,vec3(1.),fr)*mix(.45,1.,vM.x)*mix(.62,1.,sh); col+=f0*KEY_C*pow(max(dot(N,normalize(KEY+V)),0.),130.)*1.8*sh;
  col+=f0*sky(N)*.10; col=mix(col,vec3(1.5,1.55,1.6)*(.5+.5*sh),smoothstep(.4,.7,vM.z)*.55);
  o=vec4(film(col),1.); }`

// 거품솔: 오소리털, 놋쇠 고리, 붉은 수지 손잡이
const BRUSH_FS = LIGHT + SHADOW + ENV + SUDS + `
centroid in vec3 vP,vN,vL; centroid in vec4 vM; uniform vec3 uEye; out vec4 o;
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP); float sh=lit(vP,N,.004),y=vM.z,fr=pow(1.-max(dot(N,V),0.),4.); vec3 col;
  if(vM.y<.5){ float s=vn(vec2(vM.w*46.,y*9.)),s2=vn(vec2(vM.w*110.,y*22.)); vec3 alb=mix(vec3(.62,.54,.42),vec3(.055,.040,.030),smoothstep(.075,.115,y+s*.02)*smoothstep(.20,.15,y+s*.02)); alb*=.62+.5*s2;
    col=alb*(KEY_C*clamp(dot(N,KEY)*.7+.3,0.,1.)*mix(.3,1.,sh)+sky(N)*vM.x)+alb*RIM_C*max(dot(N,RIM),0.)*.5; float f=smoothstep(.085,.045,y+(s-.5)*.05); col=mix(col,suds(normalize(N+(s2-.5)*.5),V,sh,1.,vec3(1.)),f); }
  else if(vM.y<1.5){ vec3 f0=vec3(.95,.62,.26); col=env(reflect(-V,N))*mix(f0,vec3(1.),fr)*mix(.45,1.,vM.x)*mix(.6,1.,sh)+f0*sky(N)*.1; }
  else { vec3 alb=vec3(.23,.012,.012); col=alb*(KEY_C*clamp(dot(N,KEY)*.8+.2,0.,1.)*mix(.3,1.,sh)+sky(N)*vM.x)+env(reflect(-V,N))*(.05+fr*.5)+KEY_C*pow(max(dot(N,normalize(KEY+V)),0.),220.)*1.4*sh; }
  o=vec4(film(col),1.); }`

// 젖은 수건: 도톰한 올과 청록 줄무늬
const TOWEL_FS = LIGHT + SHADOW + `
centroid in vec3 vP,vN,vL; centroid in vec4 vM; uniform vec3 uEye; out vec4 o;
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP); vec2 q=vL.xz; float a=vn(q*vec2(210.,210.)),b=vn(q*210.+17.); N=normalize(N+(vec3(a,b,a*b)-vec3(.5,.5,.25))*.55); float sh=lit(vP,N,.004);
  float s=abs(abs(vL.x)-.118); vec3 alb=mix(vec3(.66,.67,.64),vec3(.10,.24,.26),smoothstep(.012,.008,s)+.8*smoothstep(.0045,.0025,abs(s-.021))); alb*=.72+.42*a;
  vec3 col=alb*(KEY_C*clamp(dot(N,KEY)*.7+.3,0.,1.)*mix(.3,1.,sh)*.8+sky(N)*vM.x*.9)+alb*RIM_C*max(dot(N,RIM),0.)*.45*vM.x; col+=KEY_C*pow(max(dot(N,normalize(KEY+V)),0.),36.)*.05*sh; o=vec4(film(col),1.); }`

const CAPE_VS = LIGHT + MESH_IN + `uniform mat4 uView; centroid out vec3 vP,vN; centroid out vec4 vM; void main(){ vP=aP; vN=aN; vM=aM; gl_Position=uView*vec4(aP,1.); }`
const CAPE_FS = LIGHT + SHADOW + `
centroid in vec3 vP,vN; centroid in vec4 vM; uniform vec3 uEye; uniform vec3 uStain[24]; out vec4 o;
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP); float a=vM.y,r=vM.z;
  float w=fwidth(a)*1.2; float s=abs(fract(a*7.0/6.2832*6.)-.5); float line=smoothstep(.055+w*7.,.055,s)+.75*smoothstep(.02+w*7.,.02,abs(s-.13));
  vec3 alb=mix(vec3(.80,.755,.655),vec3(.10,.20,.23),clamp(line,0.,1.)*.86*smoothstep(.30,.34,r));
  alb*=.97+.05*vn(vP.xz*240.);
  float b=0.; for(int i=0;i<24;i++){ vec3 q=uStain[i]; if(q.z<=0.) continue; vec2 d=vP.xz-q.xy; float an=atan(d.y,d.x); float e=length(d)/(q.z*(1.+.16*sin(an*5.+q.x*90.)+.08*sin(an*11.+q.y*70.))); b=max(b,smoothstep(1.,.86,e)*(.80+.2*smoothstep(.5,1.,e))); }
  alb=mix(alb,vec3(.40,.018,.016),b);
  if(vM.w>.5){ float seam=smoothstep(.010,.004,abs(vM.z-.93))+smoothstep(.010,.004,abs(vM.z-.52)); alb=vec3(.020,.028,.026)*(.86+.28*vn(vP.xy*170.+vP.zz*90.)); alb=mix(alb,vec3(.055,.070,.064),seam*.6); if(!gl_FrontFacing) alb*=.55; }
  float sh=lit(vP,N,.004); vec3 col=alb*(KEY_C*max(dot(N,KEY)*.75+.25,0.)*mix(.18,1.,sh)*.72+sky(N)*vM.x*.80)+alb*RIM_C*max(dot(N,RIM),0.)*.34*vM.x;
  o=vec4(film(col),1.); }`

const BLOB_VS = LIGHT + MESH_IN + `layout(location=3) in vec4 aI; layout(location=4) in vec4 aJ; layout(location=5) in vec4 aK; uniform mat4 uView; centroid out vec3 vP,vN,vL; centroid out vec4 vK; centroid out float vKind;
void main(){ vec3 up=aJ.xyz,x=normalize(cross(up,vec3(.12,.05,1.))+1e-4),z=cross(x,up); vec3 l=aN; float an=atan(l.z,l.x)+aK.y*6.; vKind=aJ.w; vK=aK; vL=l; vec3 q;
  if(aJ.w<.5){ float t=aK.x; q=vec3(l.x,l.y*t,l.z); vec3 n=normalize(vec3(l.x,l.y/t,l.z)); vN=x*n.x+up*n.y+z*n.z; }
  else if(aJ.w>1.5){ float b=1.+.16*sin(l.x*5.+aK.y*30.)*sin(l.y*6.+aK.y*11.)*sin(l.z*5.+aK.y*7.)+.05*sin(l.x*17.+l.y*13.); q=l*b; vN=x*l.x+up*l.y+z*l.z; }
  else { float e=1.+.13*cos(an*4.)+.07*sin(an*3.+aK.y*30.)+.05*sin(an*9.); float bump=sin(l.x*9.+aK.y*20.)*sin(l.z*11.)*.05; float body=pow(max(1.-l.x*l.x-l.z*l.z,0.),.18); q=vec3(l.x*e,(l.y>0.?1.:-1.)*body*.075+bump+.05,l.z*e);
    vec3 n=normalize(vec3(-cos(l.x*9.+aK.y*20.)*sin(l.z*11.)*.55+l.x*.3,1.,-sin(l.x*9.+aK.y*20.)*cos(l.z*11.)*.65+l.z*.3)); vN=x*n.x+up*n.y+z*n.z; }
  vP=aI.xyz+(x*q.x+up*q.y+z*q.z)*aI.w; gl_Position=uView*vec4(vP,1.); }`
const BLOB_FS = LIGHT + SHADOW + ENV + SUDS + `
centroid in vec3 vP,vN,vL; centroid in vec4 vK; centroid in float vKind; uniform vec3 uEye; out vec4 o;
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP); float sh=lit(vP,N,.004); vec3 col;
  if(vKind<.5){ float fr=pow(1.-max(dot(N,V),0.),4.); col=vec3(.23,.005,.007)*(KEY_C*max(dot(N,KEY)*.7+.3,0.)*mix(.4,1.,sh)+sky(N)); col+=env(reflect(-V,N))*(.045+fr*.45); col+=KEY_C*pow(max(dot(N,normalize(KEY+V)),0.),300.)*2.2; }
  else if(vKind>1.5){ N=normalize(N+(vn(vL.xy*9.+vK.y*40.+vL.z*7.)-.5)*.5); col=suds(N,V,sh,1.,vec3(1.)); }
  else { float r=length(vL.xz)+.10*sin(atan(vL.z,vL.x)*4.+vK.y*9.); float s=smoothstep(vK.x*.62+.02,vK.x*.40,r)*step(.02,vK.x); vec3 alb=mix(vec3(.88,.86,.82),vec3(.62,.045,.040),s*.92); alb=mix(alb,vec3(.80,.30,.26),smoothstep(vK.x*.80+.02,vK.x*.55,r)*(1.-s)*.6); col=alb*(KEY_C*max(dot(N,KEY)*.7+.3,0.)*mix(.4,1.,sh)*.72+sky(N)*.75); }
  o=vec4(wireTint(film(col),N,V,.25),1.); }`

const DEPTH_FS = `#version 300 es
precision mediump float; void main(){}`

// 안개 낀 침엽수 숲. 화면 크기가 바뀔 때 한 번만 그려 둔다.
const WOOD_VS = `#version 300 es
in vec2 q; out vec2 v; void main(){ v=q; gl_Position=vec4(q,.9999,1.); }`
const WOOD_FS = LIGHT + `
in vec2 v; uniform float uAspect; out vec4 o;
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.1+3.)*.27+vn(p*4.3+9.)*.15+vn(p*8.7+1.)*.08; }
void main(){ vec2 p=vec2(v.x*uAspect,v.y); 
  vec3 fog=mix(vec3(.23,.245,.185),vec3(.62,.60,.47),smoothstep(-.9,1.1,p.y*.75+p.x*.30)); vec3 c=fog;
  for(int k=0;k<4;k++){ float z=float(k),sc=mix(3.6,.74,z/3.),blur=mix(.050,.085,z/3.); float x=p.x*sc+z*7.31+.3; float id=floor(x),f=fract(x)-.5; float r=h21(vec2(id,z+3.)),w=mix(.10,.25,h21(vec2(id,z+11.)));
    float off=(r-.5)*(1.-2.*w-2.*blur)*.8+(vn(vec2(p.y*1.1+id*5.,z))-.5)*.05; float q=f-off; float e=smoothstep(w+blur,w-blur,abs(q)+p.y*.012);
    vec3 bark=mix(vec3(.060,.034,.020),vec3(.185,.105,.060),fbm(vec2(x*16.,p.y*2.6+id)))*(.55+1.3*smoothstep(-w,w,q)); c=mix(c,mix(fog*.62,bark,mix(.12,.90,z/3.)),e*mix(.55,.97,z/3.)*step(.30,r)); }
  float ground=smoothstep(-.42,-1.05,p.y+fbm(p*2.2)*.34); c=mix(c,vec3(.062,.068,.030),ground*.85);
  for(int i=0;i<34;i++){ float a=h21(vec2(i,1.)),b=h21(vec2(i,2.)),s=h21(vec2(i,3.)); vec2 q=vec2((a*2.-1.)*uAspect*1.05,-.95+b*b*1.15); q.x+=sign(q.x)*.18; float R=.03+s*.085; float d=length((p-q)*vec2(1.,1.15)); c=mix(c,mix(vec3(.17,.23,.045),vec3(.50,.50,.15),h21(vec2(i,5.))),smoothstep(R,R*.55,d)*.26*(1.-.35*smoothstep(R*.8,0.,d))); }
  vec2 s=p-vec2(1.1,1.5); float an=atan(s.x,-s.y); float ray=fbm(vec2(an*8.,2.))*fbm(vec2(an*21.,7.)); c+=vec3(1.,.86,.58)*smoothstep(.10,.42,ray)*smoothstep(2.9,.2,length(s))*.55;
  c+=vec3(1.,.82,.50)*exp(-dot(s,s)*.75)*.40; c*=1.-.32*smoothstep(.7,2.3,length(p*vec2(.72,1.)));
  c+=(h21(gl_FragCoord.xy)-.5)*.006; o=vec4(film(c*.92),1.); }`
const COPY_FS = `#version 300 es
precision mediump float; in vec2 v; uniform sampler2D uTex; out vec4 o; void main(){ o=texture(uTex,v*.5+.5); }`

// 볼링 핀 (10개 인스턴스). 빨간 2줄 띠와 8/ORBIT 엠블럼.
const PIN_VS = LIGHT + MESH_IN + `layout(location=3) in vec4 aM0; layout(location=4) in vec4 aM1; layout(location=5) in vec4 aM2; layout(location=6) in vec4 aM3;
uniform mat4 uView; centroid out vec3 vP,vN; centroid out vec4 vM;
void main(){ float live=aM0.w; mat3 R=mat3(aM0.xyz,aM1.xyz,aM2.xyz); vec3 wp=aM3.xyz+R*aP; vP=wp; vN=R*aN; vM=aM;
  gl_Position=live<.5?vec4(2.,2.,2.,1.):uView*vec4(wp,1.); }`
const PIN_FS = LIGHT + SHADOW + `
centroid in vec3 vP,vN; centroid in vec4 vM; uniform vec3 uEye; out vec4 o;
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP); float t=vM.y,an=vM.z;
  // 흰 래커 + 빨간 목 띠 2줄 + 배 앞면 빨간 8 오마주
  float band=smoothstep(.008,.0,abs(t-.635)-.018)+smoothstep(.008,.0,abs(t-.712)-.018);
  vec2 em=vec2(an*.46,(t-.40)*3.8);
  float r1=abs(length(em-vec2(0.,.075))-.065),r2=abs(length(em-vec2(0.,-.075))-.082);
  float badge=smoothstep(.022,.008,min(r1,r2))*smoothstep(.55,.35,abs(an));
  vec3 alb=mix(vec3(.88,.865,.83),vec3(.68,.032,.028),clamp(band+badge*.85,0.,1.));
  float sh=lit(vP,N,.003);
  vec3 L1=normalize(vec3(-.28,.85,.45)),L2=normalize(vec3(.40,.75,-.50));
  vec3 col=alb*(vec3(1.15,1.08,.98)*max(dot(N,L1)*.72+.28,0.)*mix(.42,1.,sh)+vec3(.24,.26,.30)*vM.x);
  col+=vec3(.9,.88,.95)*pow(max(dot(N,normalize(L1+V)),0.),160.)*.95*sh;
  col+=vec3(.7,.75,.85)*pow(max(dot(N,normalize(L2+V)),0.),80.)*.32;
  float fr=pow(1.-max(dot(N,V),0.),3.2); col+=vec3(.35,.34,.32)*fr*.45;
  float wg=max(smoothstep(.90,.98,abs(sin(t*36.))),smoothstep(.92,.99,abs(sin(an*8.))));
  o=vec4(wireTint(film(col),N,V,wg*.75),1.); }`

// 볼링장: 반짝이는 나무 레인, 거터, 어두운 벽, 천장 조명, 핏자국·거품 트레일, 조준선.
const ALLEY_VS = LIGHT + MESH_IN + `uniform mat4 uView; out vec3 vP,vN; out vec4 vM;
void main(){ vP=aP; vN=aN; vM=aM; gl_Position=uView*vec4(aP,1.); }`
const ALLEY_FS = LIGHT + SHADOW + `
in vec3 vP,vN; in vec4 vM; uniform vec3 uEye; uniform vec4 uTracks[48]; uniform vec4 uAim; uniform vec3 uBall; out vec4 o;
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP); float part=vM.y,sh=lit(vP,N,.0035);
  // 공 아래 부드러운 접지 그림자
  float bsh=1.-smoothstep(.35,1.35,length(vP.xz-uBall.xz))*smoothstep(1.9,.2,uBall.y)*.62;
  vec3 col=vec3(.04); float wg=0.;
  if(part<.5){ // 광택 나무 레인
    float bx=vP.x*5.06+19.5; float id=floor(bx),fx=fract(bx);
    float seam=smoothstep(.04,.0,min(fx,1.-fx));
    float gr=vn(vec2(id*3.7+fx*.9,vP.z*.65))+vn(vec2(bx*3.2,vP.z*2.4))*.35;
    vec3 wood=mix(vec3(.36,.20,.095),vec3(.62,.40,.20),clamp(h21(vec2(id,2.))*.55+gr*.38,0.,1.));
    wood*=1.-seam*.28;
    // 파울선, 도트, 7개 화살표 표식
    float foul=smoothstep(.07,.02,abs(vP.z+1.5)); wood=mix(wood,vec3(.08,.04,.03),foul*.88);
    float arr=0.;
    for(int i=-3;i<=3;i++){ float ax=float(i)*.86,az=-7.8-abs(float(i))*.42; vec2 q=vec2(vP.x-ax,vP.z-az);
      float tri=smoothstep(.04,.0,abs(q.x)-(q.y+.52)*.26)*step(-.52,q.y)*step(q.y,.12); arr=max(arr,tri); }
    wood=mix(wood,vec3(.11,.06,.04),arr*.72);
    // 핏자국(kind 0) 및 거품 자국(kind 1) 트레일
    float blood=0.,foam=0.;
    for(int i=0;i<48;i++){ vec4 tr=uTracks[i]; if(tr.z<=.01) continue; vec2 d=(vP.xz-tr.xy)*vec2(1.,.48);
      float e=length(d)/(tr.z*(.85+.25*vn(vP.xz*5.+float(i)))); float m=smoothstep(1.,.35,e);
      if(tr.w<.5) blood=max(blood,m); else foam=max(foam,m); }
    wood=mix(wood,vec3(.24,.006,.008),blood*.94);
    wood=mix(wood,vec3(.86,.85,.82),foam*.82);
    // 천장 형광 띠 반사 + 핀덱 조명
    vec3 R=reflect(-V,N);
    float strip=smoothstep(.35,.04,abs(abs(vP.x+R.x*6.)-2.4))*.30+smoothstep(.50,.06,abs(vP.x+R.x*5.))*.22;
    float pindeck=smoothstep(-16.,-27.,vP.z);
    float sheen=pow(max(dot(N,normalize(vec3(0.,.55,-.85)+V)),0.),28.)*(.45-blood*.30-foam*.25);
    col=wood*(vec3(.92,.86,.78)*(.58+pindeck*.55)*mix(.45,1.,sh)*bsh)+vec3(1.,.96,.90)*(strip*.22*(1.-blood*.65)+sheen*.22)*mix(.5,1.,sh);
    // 조준 가이드라인 (uAim: x, ang, hook, active)
    if(uAim.w>.5&&vP.z<-1.2&&vP.z>-24.0){
      float dz=-1.2-vP.z,t=dz/22.8;
      float cx=uAim.x+sin(uAim.y)*dz+uAim.z*t*t*3.2;
      float d=abs(vP.x-cx);
      float dash=smoothstep(.15,.03,d)*smoothstep(.1,.3,fract(vP.z*.55))*smoothstep(23.5,4.,dz);
      col=mix(col,vec3(.95,.18,.14),dash*.85);
    }
    // 와이어프레임 레인 격자
    float gx=smoothstep(.045,.0,abs(fract(vP.x*.82)-.5)),gz=smoothstep(.045,.0,abs(fract(vP.z*.38)-.5));
    float edge=smoothstep(.09,.0,abs(abs(vP.x)-3.85));
    wg=max(max(gx,gz)*.55,edge);
  } else if(part<1.5){ // 거터
    col=vec3(.028,.030,.034)*mix(.45,1.,sh)*bsh+vec3(.12,.13,.15)*pow(max(dot(N,normalize(vec3(0.,1.,-.3)+V)),0.),24.)*.35;
    wg=smoothstep(.05,.0,abs(fract(vP.z*.35)-.5))*.5;
  } else if(part<2.5){ // 볼링장 벽·천장
    float panel=smoothstep(.03,.0,abs(fract(vP.y*.42)-.5))*.18+smoothstep(.03,.0,abs(fract(vP.z*.25)-.5))*.12;
    vec3 wall=vec3(.055,.058,.066)*(1.-panel)+vec3(.03,.032,.038)*smoothstep(-32.,-6.,vP.z);
    // 천장 LED 조명 띠
    float ceil_light=step(9.8,vP.y)*(smoothstep(.28,.06,abs(abs(vP.x)-2.4))+smoothstep(.22,.05,abs(vP.x))*.7);
    float wall_strip=smoothstep(.12,.02,abs(vP.y-3.4))*step(abs(vP.x),6.5)*step(5.5,abs(vP.x))*.35;
    col=wall+vec3(1.15,1.10,1.05)*ceil_light+vec3(.90,.16,.12)*wall_strip;
    wg=smoothstep(.04,.0,abs(fract(vP.z*.22)-.5))*.25;
  } else { // 뒤쪽 피트 & 핀세터 후드
    float neon=smoothstep(.16,.02,abs(vP.y-4.85))*step(vP.z,-31.4)*step(-32.2,vP.z)*step(abs(vP.x),3.8);
    col=vec3(.022,.022,.026)+vec3(1.2,.12,.10)*neon;
    wg=neon*.9;
  }
  float fog=smoothstep(18.,58.,length(vP-uEye));
  col=mix(col,vec3(.025,.026,.030),fog*.65);
  o=vec4(wireTint(film(col),N,V,wg),1.); }`
