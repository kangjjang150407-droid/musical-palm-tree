"""첨부 원본에서 뽑은 스프라이트를 확대·정리해 assets/spr 에 저장한다.  사용법: prepare.py <추출폴더> [upscale.py 출력폴더]"""
import cv2,numpy as np,sys,os,json,glob
src=sys.argv[1]; ups=sys.argv[2] if len(sys.argv)>2 else None; out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'assets/spr'); meta={}
# 발 기준점(px)과 월드 배율. 두 캐릭터 모두 GIF 1px = 월드 1단위
PIV={'m1':(400,418),'m2':(483,533),'m31':(385,437),'m32':(385,514),'d1':(200,272),'d2':(155,260),'d31':(155,260)}
ONE={'midle':(490,1580,.258),'mmove':(170,103,2.1),'mguard':(210,890,.488),'mevade':(320,815,.519),'mhurt':(430,570,.5),
     'didle':(88,234,1),'dhurt':(120,236,1),'dmove':(130,187,1),'dguard':(75,221,1),'devade':(130,229,1),'ddead':(228,466,.80)}
for f in sorted(glob.glob(src+'/*.png')):
    n=os.path.basename(f)[:-4]
    if '_' not in n: continue
    g,i=n.rsplit('_',1)
    if g in PIV: p=PIV[g]; k=1; key=n
    elif g in ONE: *p,k=ONE[g]; key=g
    else: continue
    hi=ups and os.path.exists(f'{ups}/{n}.npz')
    im=cv2.imread(f'{ups}/{n}.png' if hi else f,-1)
    if im[:,:,3].max()==0: continue
    if hi: ox,oy=np.load(f'{ups}/{n}.npz')['off']; up=4.
    else: ox=oy=0; up=1.
    im=cv2.copyMakeBorder(im,8,8,8,8,cv2.BORDER_CONSTANT).astype(np.float32)/255; x0,y0=ox-8/up,oy-8/up
    im[...,:3]*=im[...,3:]                      # 미리 곱한 알파로 줄여야 가장자리가 깨끗하다
    want=4.2                                    # 월드 1단위당 최대 픽셀
    q=min(1.,want*k/up,3800/im.shape[1])
    if q<.98: im=cv2.resize(im,None,fx=q,fy=q,interpolation=cv2.INTER_AREA); up*=q
    if hi: b=cv2.GaussianBlur(im,(0,0),1.4); im=np.clip(im+(im-b)*.45,0,1)   # 선을 또렷하게
    im=np.dstack([im[...,:3]/np.maximum(im[...,3:],1e-3),im[...,3]])
    cv2.imwrite(f'{out}/{key}.png',(np.clip(im,0,1)*255).round().astype(np.uint8))
    h,w=im.shape[:2]; s=k/up; meta[key]=[round((x0-p[0])*k,2),round((y0-p[1])*k,2),round(w*s,2),round(h*s,2)]   # 발 기준 사각형(월드 단위)
json.dump({k:[float(x) for x in v] for k,v in meta.items()},open(out+'/meta.json','w'))
hb=ups and os.path.exists(ups+'/bg_0.png'); bg=cv2.imread((ups if hb else src)+'/bg_0.png',1); bg=bg[32:-32,32:-32] if hb else bg   # 복원 때 붙은 여백 제거
cv2.imwrite(out+'/bg.jpg',cv2.resize(bg,(3840,2304),interpolation=cv2.INTER_AREA if hb else cv2.INTER_CUBIC),[1,95]); print(len(meta))
