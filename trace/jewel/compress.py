"""Pearl light matrix: body = K (light inside) x Tirr (light arriving). Rank-R factorisation, int8. Writes blob parts."""
import numpy as np, sys; sys.path.insert(0,'/home/claude/jw'); import shape as SH
RANK=int(sys.argv[1]) if len(sys.argv)>1 else 14
K=np.load('/home/claude/jw/K.npy'); T=np.load('/home/claude/jw/Tirr.npy').astype(np.float32)[...,:3]; NK,n,NT,_=T.shape; V,F=SH.sphere(5)
# a little smoothing of the walk's noise along the surface, then the product per colour
B=np.zeros_like(T); 
for c in range(3):
    for k in range(NK): B[k,:,:,c]=K[c]@T[k,:,:,c]
np.save('/home/claude/jw/body.npy',B.astype(np.float16))
lamp=np.fromfile('/home/claude/jw/box/work/lampdump_0.00.f32',np.float32).reshape(-1,4)[:180,:3]; mul=np.array([1,1.23,1.39])
w=np.sqrt(lamp.mean(1)/lamp.mean()+.35)                    # tents that are usually bright count more; every tent can be the one lit pixel
A=(B*w[None,None,:,None]).transpose(1,0,2,3).reshape(n,-1); 
C=A.T@A if A.shape[1]<n else None
U,S,Vt=np.linalg.svd(A,full_matrices=False); print('singular values',(S[:24]/S[0]).round(4))
for R in (6,8,10,12,14,16,20):
    E=(U[:,:R]*S[:R])@Vt[:R]; E=E.reshape(n,NK,NT,3).transpose(1,0,2,3)/w[None,None,:,None]; e0=np.einsum('kntc,tc->knc',E,lamp); t0=np.einsum('kntc,tc->knc',B,lamp); print(R,'rel rms with the picture',(np.sqrt(((e0-t0)**2).mean())/t0.mean()).round(4),'max',(np.abs(e0-t0).max()/t0.mean()).round(3),'| single tents rel rms',(np.sqrt(((E-B)**2).mean())/np.sqrt((B**2).mean())).round(3))
R=RANK; u=U[:,:R]*S[:R]; v=Vt[:R].reshape(R,NK,NT,3)/w[None,None,:,None]; su=np.abs(u).max(0); uq=np.round(u/su*127).astype(np.int8); v=v*su[:,None,None,None]; sv=np.abs(v).max(axis=(1,2,3)); vq=np.round(v/sv[:,None,None,None]*127).astype(np.int8)
E=np.einsum('nr,rktc->kntc',uq/127.,vq/127.*sv[:,None,None,None]); e0=np.einsum('kntc,tc->knc',E,lamp); print('quantised, rank',R,'rel rms',(np.sqrt(((e0-t0)**2).mean())/t0.mean()).round(4),'max',(np.abs(e0-t0).max()/t0.mean()).round(3)); print('body with the picture, key 0: min/mean/max',t0[0].min(0).round(3),t0[0].mean(0).round(3),t0[0].max(0).round(3))
uq.tofile('/home/claude/jw/blob/pu.i8'); vq.transpose(1,0,2,3).tofile('/home/claude/jw/blob/pv.i8'); np.savetxt('/home/claude/jw/blob/ps.txt',sv,fmt='%.5g'); import gzip; b=uq.T.tobytes()+vq.tobytes(); print('bytes',len(b),'gz',len(gzip.compress(b,9)))
