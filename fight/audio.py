"""효과음(원본 스킬 영상)·대사·배경 드론을 연출 시각에 맞춰 합친다.  사용법: audio.py <영상폴더> <대사폴더> <출력.wav>"""
import sys,os,re,glob,json,subprocess,numpy as np
VID,VO,OUT=sys.argv[1:4]; SR=48000; here=os.path.dirname(os.path.abspath(__file__))
def load(f,ch=2): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ar',str(SR),'-ac',str(ch),'-f','f32le','-'],capture_output=True,check=True).stdout,np.float32).reshape(-1,ch)
tl=json.loads(subprocess.run(['node','--input-type=module','-e',f"import {{B,DUR,VOICE}} from 'file://{here}/src/timeline.js';console.log(JSON.stringify({{B,DUR,VOICE}}))"],capture_output=True,text=True,check=True).stdout)
B,DUR=tl['B'],tl['DUR']; N=int(DUR*SR); sfx=np.zeros((N,2),np.float32); vo=sfx.copy(); bgm=sfx.copy()
V={k:load(f'{VID}/{k}.mp4') for k in 'm1 m2 m31 m32 d1 d2 d31 d32 d33'.split()}
def put(b,v,a,z,g=1.0,fade=.18,base=B):
    s=V[v][int(a*SR):int(z*SR)].copy(); n=len(s); f=int(fade*SR); s[-f:]*=np.linspace(1,0,f)[:,None]; s[:96]*=np.linspace(0,1,96)[:,None]
    i=int((b+base)*SR); n=min(n,N-i); sfx[i:i+n]+=s[:n]*g
E=[ # 전투시각, 파일, 시작, 끝, 크기
 (11.2,'d1',.2,.68,.5),(11.5,'d1',.69,1.3,.8),(11.86,'m1',.73,1.3,.7),(12.18,'d1',1.96,3.0,.95),
 (13.7,'d1',.68,1.35,.95),(14.55,'d1',1.93,3.4,1.0),(15.6,'m1',.72,1.65,1.0),(16.48,'m1',1.70,3.4,1.0),
 (17.5,'d2',.50,1.2,.9),(18.95,'d2',1.2,1.55,.8),(19.6,'d2',1.52,2.03,.95),(20.0,'d2',2.05,2.57,.95),(20.48,'d2',2.6,3.28,.9),(21.08,'d2',3.73,5.3,1.0),
 (21.9,'m2',.44,1.32,.95),(22.78,'m2',1.33,1.95,1.0),(23.5,'m2',1.67,2.18,.95),(23.98,'m2',2.2,3.4,1.0),(24.28,'d32',5.2,5.9,.5),(26.02,'d31',.64,1.9,.95),
 (26.95,'d32',3.75,4.5,.8),(28.28,'d32',5.2,6.6,1.0),(32.22,'d32',9.27,12.8,1.0),
 (35.68,'d33',2.5,3.5,1.0),(36.9,'d33',3.57,4.46,1.0),(38.9,'d33',4.48,6.1,1.0),(40.15,'d33',6.5,7.2,.7),(40.86,'d33',7.25,8.6,1.0),(41.65,'d33',9.22,9.75,.7),(42.0,'d33',9.22,9.75,.7),(42.35,'d33',9.22,9.75,.75),(42.7,'d33',9.22,9.75,.8),(43.08,'d33',9.22,10.0,1.0),(43.5,'d33',11.86,14.4,1.0),
 (44.6,'m2',3.62,4.6,.5),(45.85,'m2',.44,1.05,.9),(46.6,'m31',2.72,3.36,1.0),(46.7,'m31',3.37,4.6,.8),
 *[(47.5+.22*i,'m32',3.15+.02*i,3.62,.72) for i in range(5)],(48.62,'m32',6.86,8.0,.95),(49.3,'m31',4.73,5.3,.6),(50.0,'m2',3.62,5.2,.45),(51.95,'m32',1.99,2.6,.8),(52.3,'m32',8.0,8.78,.95),(52.5,'d32',9.27,11.5,.75),(52.52,'m32',8.79,11.0,1.0),(53.1,'m31',5.34,7.4,.8)]
for e in E: put(*e)
rmsv=[]
for t0,f,who,_ in tl['VOICE']:
    p=glob.glob(f'{VO}/{f}.wav')[0]; a=load(p,1)[:,0]; act=np.abs(a)>.02; g=.145/np.sqrt(np.mean(a[act]**2)+1e-9)*1.35; i=int(t0*SR); n=min(len(a),N-i); vo[i:i+n]+=(a[:n]*g)[:,None]
    d=int(.11*SR); w=.10                                     # 폐허 울림
    for k in (1,2,3):
        j=i+d*k; m=min(len(a),N-j); vo[j:j+m]+=(a[:m]*g*w*.6**(k-1))[:,None]
# 배경: 저음 드론 + 바람 + 북
t=np.arange(N)/SR; rg=np.random.default_rng(1)
dr=sum(np.sin(2*np.pi*f*t+p)*a for f,p,a in((36.7,0,.5),(55.0,1,.3),(73.6,2,.22),(110.2,.5,.08)))*(.75+.25*np.sin(2*np.pi*.07*t))
w=rg.standard_normal(N); F=np.fft.rfft(w); fr=np.fft.rfftfreq(N,1/SR); F*=np.exp(-((fr-420)/260)**2); w=np.fft.irfft(F,N); w/=np.abs(w).max(); w*=.35+.65*np.clip(np.sin(2*np.pi*.11*t)+.3*np.sin(2*np.pi*.27*t),0,1)
bgm+=(dr*.075+w*.055)[:,None]
def drum(at,g):
    i=int(at*SR); n=int(.9*SR); 
    if i<0 or i+n>N: return
    u=np.arange(n)/SR; bgm[i:i+n]+=(np.sin(2*np.pi*(46*u+22*(1-np.exp(-u*18))/18*2.2))*np.exp(-u*5.5)*g+rg.standard_normal(n)*np.exp(-u*60)*g*.18)[:,None]
q=60/104
for a,z in((10.7,26.6),(35.0,40.0),(45.6,52.0)):
    k=0
    while a+k*q/2<z:
        pat=[1,0,.35,.5,.8,0,.5,.35][k%8]
        if pat: drum(B+a+k*q/2,.17*pat)
        k+=1
for b in (28.8,29.6): drum(B+b,.16); drum(B+b+.16,.09)      # 심장 고동
qt=np.ones(N); 
for a,z in((30.0,32.2),(41.0,43.4)): qt[int((a+B)*SR):int((z+B)*SR)]=.25
k=np.ones(4800)/4800; qt=np.convolve(qt,k,'same'); bgm*=qt[:,None]
env=np.convolve((np.abs(vo[:,0])>.015).astype(float),np.ones(9600)/9600,'same'); sfx*=(1-.42*np.clip(env*1.8,0,1))[:,None]; bgm*=(1-.35*np.clip(env*1.8,0,1))[:,None]
m=sfx*.62+vo*1.0+bgm; e=np.ones(N); e[-int(1.9*SR):]=np.linspace(1,0,int(1.9*SR)); m*=e[:,None]; m=np.tanh(m*1.05)*.94
print('최대',np.abs(m).max(),'RMS dB',20*np.log10(np.sqrt((m**2).mean())),'대사/효과 겹침 확인용', [round(float(20*np.log10(np.sqrt((vo[int(a*SR):int((a+1)*SR)]**2).mean())/(np.sqrt((sfx[int(a*SR):int((a+1)*SR)]**2).mean())*.62+1e-4))),1) for a,*_ in tl['VOICE']])
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','pcm_s16le',OUT],input=m.astype(np.float32).tobytes(),check=True)
