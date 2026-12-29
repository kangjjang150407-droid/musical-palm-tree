"""첨부 원본에서 뽑은 스프라이트를 확대·정리해 assets/spr 에 저장한다.  사용법: prepare.py <추출폴더>"""
import cv2,numpy as np,sys,os,json,glob
src=sys.argv[1]; out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'assets/spr'); meta={}
# 발 기준점(px)과 월드 배율. 두 캐릭터 모두 GIF 1px = 월드 1단위
PIV={'m1':(400,418),'m2':(483,533),'m31':(385,437),'m32':(385,514),'d1':(200,272),'d2':(155,260),'d31':(155,260)}
ONE={'midle':(490,1580,.258),'mmove':(170,103,2.1),'mguard':(210,890,.488),'mevade':(320,815,.519),'mhurt':(430,570,.5),
     'didle':(88,234,1),'dhurt':(120,236,1),'dmove':(130,187,1),'dguard':(75,221,1),'devade':(130,229,1)}
for f in sorted(glob.glob(src+'/*.png')):
    n=os.path.basename(f)[:-4]
    if '_' not in n: continue
    g,i=n.rsplit('_',1)
    if g in PIV: p=PIV[g]; k=1; up=2.5; key=n
    elif g in ONE: *p,k=ONE[g]; up={'mmove':4}.get(g,2.5 if k==1 else 1); key=g
    else: continue
    im=cv2.imread(f,-1); a=im[:,:,3]
    if a.max()==0: continue
    ys,xs=np.where(a>0); x0,y0=max(xs.min()-3,0),max(ys.min()-3,0); im=im[y0:ys.max()+4,x0:xs.max()+4].astype(np.float32)/255
    im=cv2.copyMakeBorder(im,6,6,6,6,cv2.BORDER_CONSTANT); x0-=6;y0-=6
    im[...,:3]*=im[...,3:]                      # 미리 곱한 알파
    if up>1:
        im=cv2.resize(im,None,fx=up,fy=up,interpolation=cv2.INTER_CUBIC); im=cv2.GaussianBlur(im,(0,0),up*.33)
        al=np.clip((im[...,3]-.5)*1.9+.5,0,1); rgb=im[...,:3]/np.maximum(im[...,3:],.02)
        b=cv2.GaussianBlur(rgb,(0,0),up*.8); rgb=np.clip(rgb+(rgb-b)*.7,0,1); im=np.dstack([rgb*al[...,None],al])
    if im.shape[1]>2000: im=cv2.resize(im,None,fx=.75,fy=.75,interpolation=cv2.INTER_AREA); up*=.75
    al=np.maximum(im[...,3:],1e-3); im=np.dstack([im[...,:3]/al,im[...,3]])
    cv2.imwrite(f'{out}/{key}.png',(np.clip(im,0,1)*255).round().astype(np.uint8))
    h,w=im.shape[:2]; s=k/up; meta[key]=[round((x0-p[0])*k,2),round((y0-p[1])*k,2),round(w*s,2),round(h*s,2)]   # 발 기준 사각형(월드 단위)
json.dump({k:[float(x) for x in v] for k,v in meta.items()},open(out+'/meta.json','w'))
bg=cv2.imread(src+'/bg_0.png',1); cv2.imwrite(out+'/bg.jpg',cv2.resize(bg,None,fx=2,fy=2,interpolation=cv2.INTER_CUBIC),[1,94]); print(len(meta))
