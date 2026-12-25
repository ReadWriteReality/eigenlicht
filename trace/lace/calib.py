import cv2, numpy as np
D='/home/claude/eigen/data/'
def load(n):
    im=cv2.imread(D+n+'.webp',cv2.IMREAD_UNCHANGED); g=im[...,1]; h=g.shape[0]//2; return g[:h].astype(np.float32)/255,g[h:].astype(np.float32)/255
def bsp(P,up):
    # uniform cubic B-spline (no prefilter), sampled up x per texel
    n=P.shape[0]; x=(np.arange((n-4)*up)+.5)/up+1.5; i=np.floor(x-.5).astype(int); f=(x-.5-i)[:,None]
    w=np.concatenate([(1-f)**3,3*f**3-6*f**2+4,-3*f**3+3*f**2+3*f+1,f**3],1)/6
    A=np.zeros((len(x),n),np.float32); 
    for k in range(4): A[np.arange(len(x)),np.clip(i-1+k,0,n-1)]+=w[:,k]
    return A@P@A.T
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
for hq in (0,1):
    c,z=load('lace_dorsal'+('_hq' if hq else '')); k=2 if hq else 1
    # patches in 2048 coordinates
    for name,(x,y,s) in dict(net=(900,1100,96),petal=(845,1105,36),flower=(730,1170,128),cord=(812,1110,60)).items():
        C=c[y*k:(y+s)*k,x*k:(x+s)*k]; Z=z[y*k:(y+s)*k,x*k:(x+s)*k]; B=bsp(C,8//k); inner=C[2:-2,2:-2]
        row=[f'{ss(th-.14,th+.14,B).mean():.3f}' for th in (.30,.35,.40,.45,.50)]
        print('hq' if hq else '2k',name,'mean cov',round(float(inner.mean()),3),'code',round(float(Z.mean()),3),'peak p90',round(float(np.percentile(B,90)),2),'  thr .30 .35 .40 .45 .50 ->',*row)
    np.save(f'/tmp/lace/c{k}.npy',c); np.save(f'/tmp/lace/z{k}.npy',z)
# coverage statistic by kind, over the piece
c,z=np.load('/tmp/lace/c1.npy'),np.load('/tmp/lace/z1.npy')
w=cv2.GaussianBlur(c,(0,0),4); wz=cv2.GaussianBlur(z,(0,0),4)
print('blurred coverage where plain net (wz<.30, w>.1):',w[(wz<.30)&(w>.12)].mean().round(3),' petals (.40<wz<.55):',w[(wz>.40)&(wz<.55)].mean().round(3))
cv2.imwrite('patches.png',np.clip(np.hstack([cv2.resize(bsp(c[y:y+s,x:x+s],8),(720,720)) for x,y,s in ((900,1100,60),(730,1170,60))])*255,0,255).astype(np.uint8))
