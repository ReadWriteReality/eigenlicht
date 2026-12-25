"""Ours against Cycles, in linear light, at a quarter of the resolution. And the loop's lamp against numpy's eigenvector."""
import numpy as np, sys, cv2, json
D='/home/claude/eigen/audit/data/'; t=sys.argv[1] if len(sys.argv)>1 else '0'
a=np.fromfile(f'{D}pic_{t}.f32',np.float32).reshape(540,432,4)[...,:3]; b=np.load(f'{D}cycles_{t}.npy'); lamp=np.fromfile(f'{D}lamp_{t}.f32',np.float32).reshape(-1,4); gain=lamp[180,:3]
def box(x,k=4): return x.reshape(540//k,k,432//k,k,3).mean((1,3))
A,B=box(a),box(b); m=(B.max(2)>0.02*B.max()); print('pixels compared',int(m.sum()),'of',m.size)
s=np.array([(A[m][:,c]*B[m][:,c]).sum()/(B[m][:,c]**2).sum() for c in range(3)]); print('ours / Cycles, best single factor per colour:',np.round(s,3))
print('total light ours/Cycles per colour:',np.round(A[m].sum(0)/B[m].sum(0),3))
for c in range(3): print('rgb'[c],'correlation',round(float(np.corrcoef(A[m][:,c],B[m][:,c])[0,1]),4))
L=B.sum(2); hi=m&(L>np.median(L[m])); lo=m&~hi
for n,q in (('brighter half',hi),('darker half',lo)):
    e=np.abs(A[q]-B[q]).sum(0)/B[q].sum(0); es=np.abs(A[q]/s-B[q]).sum(0)/B[q].sum(0); print(n,'mean difference %',np.round(100*e,1),' after the factor',np.round(100*es,1))
def show(x):
    y=x/gain*np.array([1,.86,.72])*1.0; y=y*1.5; y=y/(1+y)*1.25; y=np.clip(y,0,1); return np.where(y<=.0031308,12.92*y,1.055*np.maximum(y,1e-9)**(1/2.4)-.055)
pair=np.concatenate([show(a),show(b)],1); cv2.imwrite(f'/home/claude/eigen/audit/pair_{t}.png',(pair[...,::-1]*255+.5).astype(np.uint8))
df=(A-B)/np.percentile(B[m],95); cv2.imwrite(f'/home/claude/eigen/audit/diff_{t}.png',cv2.resize((np.clip(.5+df,0,1)[...,::-1]*255).astype(np.uint8),(432,540),interpolation=cv2.INTER_NEAREST))
if t=='0':
    M=np.load('/home/claude/eigen/tools/sound_room.npz')['A'].astype(np.float64); L=lamp[:180,:3].astype(np.float64)
    for c in range(3):
        best=None
        for X in (M[c],M[c].T):
            w,v=np.linalg.eig(X); i=np.argsort(-abs(w)); u=np.abs(v[:,i[0]].real); u/=u.sum(); l=L[:,c]/L[:,c].sum(); r=np.abs(u-l).sum()/2; best=min(best,(r,abs(w[i[1]])/abs(w[i[0]]),(X<0).sum(),X.min()/X.max())) if best else (r,abs(w[i[1]])/abs(w[i[0]]),(X<0).sum(),X.min()/X.max())
        print('rgb'[c],'eigenvector (numpy) against the lamp the loop found: %.2f %% apart; second/first eigenvalue %.3f; negative entries %d (smallest/largest %.1e)'%(100*best[0],*best[1:]))
