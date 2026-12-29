"""효과음과 음악은 모두 여기서 직접 합성하고, 대사 파일만 외부에서 읽는다.  사용법: audio.py <대사폴더> <출력.wav>"""
import sys,os,glob,json,subprocess,numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
VO,OUT=sys.argv[1:3]; SR=48000; here=os.path.dirname(os.path.abspath(__file__)); rg=np.random.default_rng(11); TAU=2*np.pi
def load(f): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ar',str(SR),'-ac','1','-f','f32le','-'],capture_output=True,check=True).stdout,np.float32)
js=lambda b:json.loads(subprocess.run(['node','--input-type=module','-e',f"import * as T from 'file://{here}/src/timeline.js';console.log(JSON.stringify({b}))"],capture_output=True,text=True,check=True).stdout)
tl=js('{DUR:T.DUR,VOICE:T.VOICE}'); DUR=tl['DUR']; N=int(DUR*SR)
# ── 합성 부품 ──
T=lambda d:np.arange(int(d*SR))/SR
nz=lambda d:rg.standard_normal(int(d*SR))
def bp(x,l,h,o=2): return sosfilt(butter(o,[l,min(h,23000)],'band',fs=SR,output='sos'),x)
def lp(x,h,o=2): return sosfilt(butter(o,h,'low',fs=SR,output='sos'),x)
def hp(x,l,o=2): return sosfilt(butter(o,l,'high',fs=SR,output='sos'),x)
def nrm(x,g=1.): return x/(np.abs(x).max()+1e-9)*g
def mix(*L):
    o=np.zeros(max(int(s*SR)+len(x) for s,x in L))
    for s,x in L: i=int(s*SR); o[i:i+len(x)]+=x
    return o
def sweep(d,f0,f1,q=.5,c=1.):   # 중심 주파수가 움직이는 바람 소리 (단기 푸리에 합성)
    n=int(d*SR); H=512; W=2048; w=np.hanning(W); o=np.zeros(n+W*2); f=np.fft.rfftfreq(W,1/SR)+1
    for i in range(0,n+W,H): p=min(i/n,1)**c; fc=f0*(f1/f0)**p; g=np.exp(-(np.log2(f/fc)/q)**2/2)/np.sqrt(fc); o[i:i+W]+=np.fft.irfft(np.fft.rfft(rg.standard_normal(W)*w)*g)*w
    return nrm(o[W//2:W//2+n])
def drop(d,f0,f1,k,dec): t=T(d); return np.sin(TAU*(f1*t+(f0-f1)*(1-np.exp(-k*t))/k))*np.exp(-t*dec)
def modes(d,F,D,A): t=T(d); return sum(a*np.sin(TAU*f*t+rg.random()*6)*np.exp(-t*k) for f,k,a in zip(F,D,A))
def grains(d,rate,l,h,dec,shape=lambda p:1.):  # 비늘·불똥·파편의 잔 알갱이
    n=int(d*SR); o=np.zeros(n+4800)
    for s in np.sort(rg.random(int(rate*d))): 
        i=int(s*n); L=int(rg.uniform(.004,.022)*SR); t=np.arange(L)/SR; f=np.exp(rg.uniform(np.log(l),np.log(h))); o[i:i+L]+=np.sin(TAU*f*t+rg.random()*6)*np.exp(-t*dec*rg.uniform(.6,1.6))*rg.uniform(.2,1)*shape(s)
    return nrm(o[:n])
sat=lambda x,g:np.tanh(x*g)/np.tanh(g)
hump=lambda d,p=.35,a=1.4:(lambda u:np.where(u<p,(u/p)**a,np.clip(1-(u-p)/(1-p),0,1)**1.7))(T(d)/d)
# ── 효과음 ──
def whoosh(d=.32,f0=500,f1=2600): return sweep(d,f0,f1,.75)*hump(d,.55,2)
def thump(k=1): d=.55+.35*k; return sat(drop(d,170,46,26,6.5/k)+.7*drop(d,95,62,12,8/k)+.35*lp(nz(d),260)*np.exp(-T(d)*16),1.8)
def crack(): d=.16; return nrm(bp(nz(d),900,9000)*np.exp(-T(d)*42))+.6*nrm(hp(nz(d),4500)*np.exp(-T(d)*90))
def wood(k=1): d=.4; return nrm(modes(d,[176,318,497,842,1460,2310],[13,17,22,34,48,70],[1,.95,.7,.45,.3,.2]))+.5*np.pad(crack(),(0,int(d*SR)-int(.16*SR)))
def debris(d=1.0): return grains(d,120,500,3800,120,lambda p:(1-p)**2)*.6+nrm(bp(nz(d),200,1400)*np.exp(-T(d)*5))*.3
def snake(d=.62): # 비늘 참격: 낮은 울림 + 비늘 마찰 + 쉭 소리
    t=T(d); body=nrm(bp(sat(sum(np.sin(TAU*(f*(1+.35*np.exp(-t*9)))*t+3*np.sin(TAU*31*t)) for f in(262,349,415)),2.5),220,760))*hump(d,.22)
    return .55*body+.75*whoosh(d,420,3600)+.55*grains(d,330,2200,8500,260,lambda p:np.sin(np.pi*min(1,p*1.15))**.7)+.35*nrm(bp(nz(d),4200,9500))*hump(d,.3)*(.6+.4*np.sin(TAU*38*t))
def fire(d=1.0): t=T(d); return .7*nrm(lp(nz(d),700))*np.exp(-t*3.6)*(1-np.exp(-t*60))+.45*grains(d,170,900,6000,330,lambda p:(1-p)**1.3)+.4*sweep(d,1800,300,.9)*np.exp(-t*4.5)
def steel(d=1.0): t=T(d); return .8*np.pad(whoosh(.22,1500,7500),(0,len(t)-int(.22*SR)))+.22*modes(d,[2870,4130,5370,6890,8210],[5,6,8,10,13],[1,.8,.7,.5,.4])+.35*nrm(hp(nz(d),6000))*np.exp(-t*11)
def H(kind,k=1.):
    L=[(0,thump(k)*.95),(0,crack()*.55)]
    if kind=='snake': L+=[(-0.0,snake(.5)*.5),(.02,debris(.7)*.25*k)]
    if kind=='fire': L+=[(0,wood()*.55),(.01,fire(.7+.4*k)*.5)]
    if kind=='white': L+=[(0,steel()*.65),(.03,debris(.6)*.18*k)]
    return mix(*L)*k**.6
def boom(d=2.6): t=T(d); return sat(1.1*drop(d,120,30,7,1.7)+.9*lp(nz(d),420)*np.exp(-t*3)*3+.5*nrm(bp(nz(d),700,7000))*np.exp(-t*4.2)+.4*nrm(hp(nz(d),3500))*np.exp(-t*2.2)*(1-np.exp(-t*7)),1.6)+.3*np.pad(debris(1.8),(int(.15*SR),len(t)-int(.15*SR)-int(1.8*SR)))
def gleam(d=.9): t=T(d); return modes(d,[2093,3136,4699,6272,7902],[4.5,5,6,7,9],[.6,1,.7,.5,.4])*(1-np.exp(-t*50))*(.8+.2*np.sin(TAU*17*t))*.35
def gulp(): # 술 넘기는 소리와 물 튀는 소리
    b=lambda f:np.sin(TAU*np.cumsum(f*(1+1.3*T(.10)/.10))/SR)*np.sin(np.pi*T(.10)/.10)**1.5
    return mix((0,b(270)),(.19,b(310)),(.40,b(285)),(.02,grains(.75,90,1700,4300,150,lambda p:1-p)*.45),(0,nrm(bp(nz(.5),1800,4200))*hump(.5,.12)*.22))
def vanish(): d=1.0; t=T(d); return .8*sweep(d,250,5200,.8)*np.exp(-((t-.18)/.16)**2)+.5*sweep(d,5000,700,.6)*np.exp(-t*3.2)+.5*drop(d,60,190,5,7)
def tornado(d=1.9): t=T(d); return (.8*sweep(d,300,1100,.7)+.5*sweep(d,1600,5200,.5))*(.55+.45*np.sin(TAU*(6*t+2.2*t*t)))*hump(d,.25)
def spin(d=.65): t=T(d); return (.8*sweep(d,350,1500,.7)+.35*grains(d,240,2300,7000,260))*(.35+.65*np.clip(np.sin(TAU*(8*t+5*t*t)),0,1))*hump(d,.7)
def brush(d=.55): t=T(d); return nrm(bp(nz(d),280,2600)*(.6+.4*lp(nz(d),60)*6))*hump(d,.25)*.7+.8*drop(d,130,58,18,9)
def serpent(d=2.2): # 뱀의 포효: 낮은 으르렁 + 쉭
    t=T(d); f=62*(1+.35*np.sin(np.pi*np.clip(t/d,0,1)))+4*np.sin(TAU*7*t); ph=TAU*np.cumsum(f)/SR; g=sum(np.sin(k*ph+.7*np.sin(ph*.5))/k**.7 for k in range(1,16)); g=nrm(bp(g,90,420)+.8*bp(g,650,1150)+.4*bp(g,2100,2900))*(.65+.35*np.sin(TAU*27*t+2*np.sin(TAU*5*t)))
    return sat(g*1.4,1.5)*hump(d,.55,1.2)*.8+.5*nrm(bp(nz(d),3000,8800))*(.55+.45*np.sin(TAU*23*t))*hump(d,.62,2)+.3*grains(d,150,1800,6000,220,lambda p:p)
def riser(d): t=T(d); return (sweep(d,180,5200,.8)*.7+.4*np.sin(TAU*np.cumsum(55*2**(2*t/d))/SR)*(.6+.4*np.sin(TAU*(5*t+7*t*t/d))))*(t/d)**2.4
def lock(d): t=T(d); return (.5*nrm(bp(nz(d),700,2600))*(.5+.5*np.sign(np.sin(TAU*43*t)))+.6*grains(d,160,1500,6500,150)+.35*modes(d,[211,433,655],[.4,.5,.6],[1,.7,.5]))*(.35+.65*(t/d)**1.5)
def rumble(d): t=T(d); return nrm(lp(nz(d),110,3))*hump(d,.75,1.1)
def heart(): return mix((0,drop(.35,75,44,20,15)),(.17,drop(.35,68,40,20,17)*.7))
def braam(d=1.7,f=36.7): t=T(d); return nrm(lp(sat(sum(2*((f*m*(1+x)*t+.13*i)%1)-1 for i,(m,x) in enumerate(((1,0),(1,.006),(2,-.004),(2,.007),(3,.003)))),1.4),900))*(1-np.exp(-t*45))*np.exp(-t*2.1)
def taiko(k=1): d=.75; t=T(d); return drop(d,128,58,30,6.5)+.35*nrm(bp(nz(d),180,900))*np.exp(-t*38)+.10*crack().sum()*0
# ── 배치 (연출 시각 b, 소리, 크기, 좌우) ──
EV=[(11.25,whoosh(.28),.5,-.4),(11.25,whoosh(.28),.5,.4),(11.52,H('fire',.8),.7,0),(11.88,H('snake',.8),.7,.1),(12.2,H('fire',1.4),.85,0),
 *[(b-.16,whoosh(.17,700,4200),.5,-s) for b,s in((70.25,-.4),(70.55,.5),(70.85,0),(71.12,-.6),(71.36,.4),(71.6,-.3),(71.95,0))],
 *[(b,H('snake' if i%2 else 'fire',k),.68,s) for i,(b,s,k) in enumerate(((70.25,-.35,.7),(70.55,.4,.7),(70.85,0,.75),(71.12,-.55,.8),(71.36,.35,.8),(71.6,-.2,.9),(71.95,.05,1.3)))],
 (71.98,lock(.62),.55,0),(72.78,H('fire',1.6),.95,0),(72.78,snake(.7),.45,0),
 (13.45,whoosh(.25),.5,.3),(13.78,H('fire',.9),.75,-.3),(14.25,whoosh(.3,300,1500),.5,-.2),(14.62,H('fire',1.5),.9,-.3),(14.64,fire(1.2),.4,-.3),
 (15.5,snake(),.6,-.3),(15.72,H('snake',.9),.75,-.1),(16.35,snake(.5),.45,-.2),(16.6,H('snake',1.6),.92,-.1),(17.52,gulp(),.55,.15),(18.95,gleam(),.35,.15),(19.38,vanish()*.6,.4,0),
 (19.68,H('fire',.9),.75,-.3),(20.05,H('fire',1),.75,-.35),(20.4,whoosh(.18,900,5000),.45,-.5),(20.54,H('fire',1),.78,-.4),(20.95,whoosh(.25,300,1600),.5,-.3),(21.15,H('fire',1.5),.92,-.2),(21.17,fire(1.3),.4,-.2),
 (21.88,spin(.8),.55,-.1),(22.76,snake(),.6,-.2),(22.88,H('snake',1.1),.8,-.3),(23.48,snake(.5),.5,-.2),(23.6,H('snake',1),.75,-.35),(23.85,whoosh(.25,3500,500),.6,-.3),(24.05,H('snake',1.6),.95,-.45),(24.28,vanish(),.4,.2),(26.02,whoosh(.15,900,4500),.5,.2),(26.1,H('fire',1.4),.9,-.1),
 (26.95,gleam(1.2),.3,.2),(27.2,riser(1.1),.28,0),(28.28,vanish(),.65,.2),(28.8,heart(),.75,0),(29.45,heart(),.85,0),(30.4,heart(),.95,0),(31.1,heart(),1.,0),
 (32.22,boom(2.2),.55,0),(32.22,steel(1.4),.85,-.3),(32.25,tornado(),.5,.1),*[(32.25+q,H('white',.75),.5,s) for q,s in((.28,-.3),(.5,.3),(.7,0),(.88,-.2),(1.06,.4),(1.25,0))],(33.75,H('white',1.5),.85,0),
 (35.55,whoosh(.18,900,6000),.5,-.4),(35.76,H('white',1.2),.85,-.1),(35.8,braam(.9),.35,0),(36.96,H('white',1.3),.88,0),(37.0,braam(.9,41.2),.35,0),(37.75,riser(1.0),.35,0),(38.96,H('white',1.8),.98,.1),(39.0,braam(1.4,32.7),.5,0),(40.15,gleam(1.0),.4,-.2),
 (40.92,brush(.7),.9,0),*[(b,brush(.42),.75,s) for b,s in((41.65,-.3),(42.0,.2),(42.35,-.15),(42.7,.35))],(43.08,brush(.5),.95,0),(43.5,steel(1.5),.9,0),(43.52,boom(2.2),.6,0),
 (44.5,rumble(1.2),.45,0),(45.35,gleam(1.2),.45,0),(45.85,spin(.6),.6,0),(46.55,whoosh(.2,500,5200),.7,.1),(46.7,H('snake',1.7),1.,.2),(46.72,snake(.8),.55,.3),
 *[(47.45+.22*i,snake(.3),.35,(-1)**i*.3) for i in range(5)],*[(47.55+.22*i,H('snake',.8),.62,.2+(-1)**i*.25) for i in range(5)],(48.67,H('snake',1.5),.9,.25),
 (49.3,rumble(2.6),.75,0),(49.4,grains(1.6,220,1800,7000,220,lambda p:p),.22,0),(49.32,H('snake',1.2),.8,-.2),(49.52,H('snake',1.),.7,-.5),(49.77,H('snake',.9),.7,.3),(49.6,serpent(1.9),.95,.1),(49.75,serpent(1.7),.5,-.5),(50.6,riser(1.5),.42,0),(51.95,whoosh(.3,300,3500),.8,.2),
 (52.3,H('snake',1.4),.85,.2),(52.4,H('snake',1.5),.7,.35),(52.5,boom(3.4),1.1,.15),(52.5,braam(2.4,30.9),.6,0),(53.12,H('snake',.8),.7,-.1),(53.3,wood(),.5,.5),(53.55,debris(1.4),.3,.4)]
bs=[e[0] for e in EV]; ts=js(f'{json.dumps(bs)}.map(T.tOf)'); assert min(ts)>=0,[b for b,t in zip(bs,ts) if t<0]
sfx=np.zeros((N+SR*4,2)); 
def put(buf,t,x,g=1,p=0): i=int(t*SR); x=x[:len(buf)-i]; buf[i:i+len(x),0]+=x*g*np.cos((p+1)*np.pi/4)*1.2; buf[i:i+len(x),1]+=x*g*np.sin((p+1)*np.pi/4)*1.2
for t,(b,x,g,p) in zip(ts,EV): put(sfx,t,x,g*.66,p)
put(sfx,1.05,gleam(),.16); put(sfx,.05,heart(),.45); put(sfx,.75,heart(),.5); put(sfx,1.35,heart(),.55); put(sfx,1.0,riser(1.1),.13)
ir=np.stack([nz(1.5)*np.exp(-T(1.5)*4.6) for _ in(0,1)],1); ir[:int(.012*SR)]=0; ir=np.stack([lp(ir[:,c],5200) for c in(0,1)],1); ir/=np.sqrt((ir**2).sum(0))
rev=lambda x,g:x+g*np.stack([fftconvolve(x[:,c],ir[:,c])[:len(x)] for c in(0,1)],1)
sfx=rev(sfx,.20)
# ── 전투 음악: 북 + 낮은 현 반복 (150bpm, 라단조) ──
mus=np.zeros_like(sfx); q=60/150/2; tk=taiko(); note=lambda f,d:lp(sum(2*((f*(1+x)*T(d)+o)%1)-1 for x,o in((0,0),(.005,.3),(-.006,.7)))*np.exp(-T(d)*9)*(1-np.exp(-T(d)*300)),1500)
tb=lambda b:js(f'T.tOf({b})')
SEG=[(tb(11.2),tb(17.35),.8),(tb(18.95),tb(26.8),1.),(tb(34.6),tb(40.0),1.),(tb(45.4),tb(48.8),1.1),(tb(49.3),tb(52.2),1.3)]
R=[36.7*2]*6+[36.7*2*2**(1/12)]*2; pat=[1,.25,.45,.8,.3,.9,.4,.55]
for a,z,g in SEG:
    k=0
    while a+k*q<z-.05:
        j=k%8; t=a+k*q; up=1+.35*(t-a)/(z-a); put(mus,t,tk,.26*pat[j]*g*up); f=R[(k//2)%8]*(2 if j in(3,6) else 1); put(mus,t,note(f,.24),.045*g*up,-.3); put(mus,t,note(f*2,.2),.026*g*up,.35)
        if j%2: put(mus,t,hp(nz(.05),7000)*np.exp(-T(.05)*90),.018*g,.2)
        k+=1
t=np.arange(len(mus))/SR; dr=sum(np.sin(TAU*f*t+p)*a for f,p,a in((36.7,0,.5),(55,1,.3),(73.5,2,.22),(77.8,1.1,.10)))*(.7+.3*np.sin(TAU*.13*t)); mus+=(dr*.05)[:,None]; mus+=(lp(rg.standard_normal(len(t)),700)*(.6+.4*np.sin(TAU*.21*t))*.02)[:,None]
g=np.ones(len(t))
for a,z,v in((tb(29.9),tb(32.2),.12),(tb(40.9),tb(43.4),.15)): g[int(a*SR):int(z*SR)]=v
g=np.convolve(g,np.ones(2400)/2400,'same'); mus=rev(mus*g[:,None],.12)
# ── 대사 ──
vo=np.zeros_like(sfx); cache={}
for t0,f,who,p,z,s in tl['VOICE']:
    if f not in cache:
        a=load(glob.glob(f'{VO}/{f}.wav')[0]); act=np.abs(a)>.02; cache[f]=a*.17/np.sqrt(np.mean(a[act]**2)+1e-9)
    a=cache[f][int(p*SR):int(z*SR)].copy(); m=int(.012*SR); a[:m]*=np.linspace(0,1,m); a[-m:]*=np.linspace(1,0,m); a=hp(a,90); a=np.tanh(a*1.3)/1.15; put(vo,t0,a,1/.8485/1.2*1.2*.85)
vo=rev(vo,.09)
env=np.convolve((np.abs(vo).max(1)>.02).astype(float),np.ones(7200)/7200,'same'); env=np.clip(env*2,0,1)
lowmid=lambda x:np.stack([bp(x[:,c],350,5000,1) for c in(0,1)],1)   # 대사 중에는 목소리 대역만 눌러 타격의 저음은 남긴다
duck=lambda x,a:x-a*env[:,None]*lowmid(x)-.25*env[:,None]*x
s2,m2=duck(sfx,.50),duck(mus*1.5,.5); o=(s2+m2+vo)[:N]; e=np.ones(N); L=int(1.6*SR); e[-L:]=np.linspace(1,0,L)**1.5; o*=e[:,None]; o=np.tanh(o*1.15)*.93
db=lambda x:20*np.log10(np.sqrt((x**2).mean())+1e-9); print('최대',round(float(np.abs(o).max()),3))
for t0,f,_,p,z,s in tl['VOICE']:
    w=slice(int(t0*SR),int((t0+z-p)*SR)); v=lambda x:db(np.stack([bp(x[:,0],350,5000,1)],1)[w]); print(f'{t0:5.2f} {s[:12]:14} 대사-나머지(목소리 대역) {v(vo)-v(s2+m2):+.1f}dB')
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','pcm_s16le',OUT],input=o.astype(np.float32).tobytes(),check=True)
