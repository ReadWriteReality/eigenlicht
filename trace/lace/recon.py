import cv2, numpy as np
exec(open('calib.py').read().split("for hq in")[0])
# what a magnified thread could look like: threshold + relief from height, lit from upper left at a raking angle
def shade(k,x,y,s,up,th):
    c,z=np.load(f'c{k}.npy'),np.load(f'z{k}.npy'); C=c[y*k:(y+s)*k,x*k:(x+s)*k]; Z=z[y*k:(y+s)*k,x*k:(x+s)*k]
    b,g=bsp(C,up//k),bsp(Z,up//k); a=ss(th-.14,th+.14,b)
    px=.11/up                                                   # mm per output pixel
    H=(g-.25)*.55+b*.16; gy,gx=np.gradient(H,px); n=np.dstack([-gx,-gy,np.ones_like(H)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
    l=np.array([-.62,-.62,.48]); l/=np.linalg.norm(l); d=np.clip((n@l),0,None)/l[2]
    skin=np.array([.38,.50,.80])*.45; col=np.array([.86,.90,.93])*np.clip(.35+.65*d,0,2)[...,None]*.62
    im=skin*(1-a[...,None])+col*a[...,None]; return np.clip(255*np.clip(im,0,1)**(1/2.2),0,255).astype(np.uint8)
A=shade(1,730,1170,50,16,.475); B=shade(2,730,1170,50,16,.50); m=min(A.shape[0],B.shape[0]); cv2.imwrite('recon.png',np.hstack([A[:m,:m],B[:m,:m]]))
