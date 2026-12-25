"""The glove lying flat on the glass: both pieces, seams closed (they meet halfway, the bend dies out within ~18 mm), turned and scaled to fit the pane.
Writes data/flat.json: per piece the flat place of every mesh vertex (uint16, base64) and the affine map uv -> mm that is right away from the seams."""
import numpy as np, json, base64, sys
from decode import *
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import splu
HW,HH=95.31,119.14
D_,P_=mesh('gloveD'),mesh('gloveP'); sD,sP=meta['uvsizeD'],meta['uvsizeP']; w0=pose('glove',0)[0]
fD=np.stack([D_['uv'][:,0]*sD,-D_['uv'][:,1]*sD],1); fP=np.stack([P_['uv'][:,0]*sP,-P_['uv'][:,1]*sP],1)
def rigid(A,B):
    a,b=A.mean(0),B.mean(0); U,S,Vt=np.linalg.svd((B-b).T@(A-a)); R=U@Vt; return R,b-R@a
RD,tD=rigid(fD,w0[D_['vid']][:,:2]); FD=fD@RD.T+tD
iD={v:i for i,v in enumerate(D_['vid'])}; pr=np.array([(iD[v],j) for j,v in enumerate(P_['vid']) if v in iD])
RP,tP=rigid(fP[pr[:,1]],FD[pr[:,0]]); FP=fP@RP.T+tP
def relax(F,tri,fix,disp,ell=18.):
    n=len(F); e=np.concatenate([tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]]); e=np.unique(np.sort(e,1),axis=0); l=np.linalg.norm(F[e[:,0]]-F[e[:,1]],axis=1)+1e-3; h=np.median(l); w=1/(l/h)
    A=coo_matrix((np.r_[w,w],(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n)).tocsr(); L=diags(np.asarray(A.sum(1)).ravel())-A; M=(L+diags(np.full(n,6*(h/ell)**2))).tolil(); b=np.zeros((n,2)); M=M.tocsr(); big=1e6; d=np.zeros(n); d[fix]=big; M=M+diags(d); b[fix]=big*disp; s=splu(M.tocsc()); return np.stack([s.solve(b[:,k]) for k in (0,1)],1)
mid=(FD[pr[:,0]]+FP[pr[:,1]])/2
uD=relax(FD,D_['index'],pr[:,0],mid-FD[pr[:,0]]); uP=relax(FP,P_['index'],pr[:,1],mid-FP[pr[:,1]]); GD,GP=FD+uD,FP+uP
print('seam gap after',np.abs(GD[pr[:,0]]-GP[pr[:,1]]).max(),'moved mean',np.linalg.norm(uD,axis=1).mean(),np.linalg.norm(uP,axis=1).mean())
al=np.concatenate([GD,GP]); best=None
for a in np.radians(np.arange(-60,61,1)):
    R=np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]]); q=al@R.T; ex=q.max(0)-q.min(0); s=min(2*(HW-5)/ex[0],2*(HH-9)/ex[1]); sc=s-0.0016*abs(np.degrees(a))
    if best is None or sc>best[0]: best=(sc,s,a,R,(q.max(0)+q.min(0))/2)
_,s,a,R,c=best; print('turn',np.degrees(a),'scale',s); X=lambda q:(q@R.T-c)*s
GD,GP=X(GD),X(GP); aff=lambda R0,t0:((s*R@R0).tolist(),((R@t0-c)*s).tolist())
out={'D':[*aff(RD,tD),sD],'P':[*aff(RP,tP),sP],'scale':s,'box':[[-HW,-HH],[2*HW,2*HH]]}
for k,g in (('D',GD),('P',GP)): q=np.round(np.clip((g+[HW,HH])/[2*HW,2*HH],0,1)*65535).astype(np.uint16); out['v'+k]=base64.b64encode(q.tobytes()).decode()
json.dump(out,open('../data/flat.json','w'))
import cv2
im=np.zeros((1191,953,3),np.uint8); q=lambda F:((F*[1,-1]+[HW,HH])*5).astype(int)
for F,m,cl in ((GP,P_,(120,140,255)),(GD,D_,(255,200,120))):
    for t in m['index'][::4]: cv2.polylines(im,[q(F[t]).reshape(-1,1,2)],True,cl,1)
cv2.imwrite('../shots/flat.png',im); print('D box',GD.min(0),GD.max(0))
