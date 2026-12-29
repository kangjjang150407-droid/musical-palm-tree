"""저해상도 원본 프레임을 애니메이션용 Real-ESRGAN(6B)으로 4배 복원한다.
사용법: upscale.py <가중치.pth> <추출폴더> <출력폴더> [이름...]"""
import torch,torch.nn as nn,torch.nn.functional as F,cv2,numpy as np,sys,os,time
torch.set_num_threads(int(os.environ.get('TH','4')))
class RDB(nn.Module):
    def __init__(s,n=64,g=32):
        super().__init__(); s.conv1=nn.Conv2d(n,g,3,1,1); s.conv2=nn.Conv2d(n+g,g,3,1,1); s.conv3=nn.Conv2d(n+2*g,g,3,1,1); s.conv4=nn.Conv2d(n+3*g,g,3,1,1); s.conv5=nn.Conv2d(n+4*g,n,3,1,1)
    def forward(s,x):
        L=[x]
        for c in (s.conv1,s.conv2,s.conv3,s.conv4): L.append(F.leaky_relu(c(torch.cat(L,1)),.2))
        return s.conv5(torch.cat(L,1))*.2+x
class RRDB(nn.Module):
    def __init__(s): super().__init__(); s.rdb1,s.rdb2,s.rdb3=RDB(),RDB(),RDB()
    def forward(s,x): return s.rdb3(s.rdb2(s.rdb1(x)))*.2+x
class Net(nn.Module):
    def __init__(s):
        super().__init__(); c=lambda a,b:nn.Conv2d(a,b,3,1,1); s.conv_first=c(3,64); s.body=nn.Sequential(*[RRDB() for _ in range(6)]); s.conv_body=c(64,64); s.conv_up1=c(64,64); s.conv_up2=c(64,64); s.conv_hr=c(64,64); s.conv_last=c(64,3)
    def forward(s,x):
        f=s.conv_first(x); f=f+s.conv_body(s.body(f)); l=lambda t:F.leaky_relu(t,.2); u=lambda t:F.interpolate(t,scale_factor=2,mode='nearest')
        return s.conv_last(l(s.conv_hr(l(s.conv_up2(u(l(s.conv_up1(u(f)))))))))
w,src,out,*names=sys.argv[1:]; net=Net(); net.load_state_dict(torch.load(w,map_location='cpu',weights_only=True)['params_ema']); net.eval(); net=net.to(memory_format=torch.channels_last)
def up(im):   # BGR 0..1, 큰 그림은 조각내서 처리
    h,w=im.shape[:2]; o=np.zeros((h*4,w*4,3),np.float32); T,P=384,16
    for y in range(0,h,T):
        for x in range(0,w,T):
            y0,x0,y1,x1=max(y-P,0),max(x-P,0),min(y+T+P,h),min(x+T+P,w); t=torch.from_numpy(im[y0:y1,x0:x1,::-1].copy()).permute(2,0,1)[None].float()
            with torch.inference_mode(),torch.autocast('cpu',torch.bfloat16): r=net(t.contiguous(memory_format=torch.channels_last))[0].float().permute(1,2,0).numpy()[...,::-1]
            ye,xe=min(y+T,h),min(x+T,w); o[y*4:ye*4,x*4:xe*4]=r[(y-y0)*4:(ye-y0)*4,(x-x0)*4:(xe-x0)*4]
    return np.clip(o,0,1)
for n in names:
    t0=time.time(); im=cv2.imread(f'{src}/{n}.png',-1)
    if im is None: print('없음',n); continue
    if im.shape[2]==3: cv2.imwrite(f'{out}/{n}.png',(up(im.astype(np.float32)/255)*255).round().astype(np.uint8)); continue
    a=im[...,3]; ys,xs=np.where(a>0); P=8; im=cv2.copyMakeBorder(im,P,P,P,P,cv2.BORDER_CONSTANT); y0,y1,x0,x1=ys.min(),ys.max()+2*P+1,xs.min(),xs.max()+2*P+1; c=im[y0:y1,x0:x1]; al=c[...,3:].astype(np.float32)/255
    rgb=up(c[...,:3].astype(np.float32)/255*al); A=up(np.repeat(al,3,2)).mean(2); A=np.clip((A-.5)*1.25+.5,0,1); A[A<.02]=0
    q=np.dstack([np.clip(rgb/np.maximum(A[...,None],.25),0,1),A]); np.savez(f'{out}/{n}.npz',off=[x0-P,y0-P]); cv2.imwrite(f'{out}/{n}.png',(q*255).round().astype(np.uint8)); print(n,q.shape,round(time.time()-t0,1),'초',flush=True)
