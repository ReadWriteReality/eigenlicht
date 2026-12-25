"""thread_trace.py: the lace of the back piece as curves instead of pixels.

lace.py (MIT) drew the glove strand by strand, but only its picture was published: a 4096 px map, 18 texels to the millimetre. The film goes to where a pixel is
a thousandth of a millimetre, so the strands are recovered from the map:
  1. the map's normals are integrated (Poisson, DCT) to the true height of the thread in mm; on that height every strand is a clean ridge on zero;
  2. the hexagonal net needs no tracing: lace.py's formula gives every knot, the map only the 0.03 mm the machine was off (least squares, three walls a knot);
  3. everything else is traced as ridge lines with sub-pixel accuracy (Steger 1998), wide yarns first, then the fine ones;
  4. all of it is laid on the pane through the flat mesh and written as data/thread.json.
Usage: nice python3 thread_trace.py [work folder]"""
import numpy as np, cv2, sys, time, json, gzip, base64, os
import scipy.fft as F
from numba import njit
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from scipy.spatial import cKDTree
from scipy.special import erf
T0=time.time(); log=lambda *a: print(*a,round(time.time()-T0,1),'s',flush=True)
W=sys.argv[1] if len(sys.argv)>1 else '/tmp/thread'; os.makedirs(W,exist_ok=True)
SIZE=225.280710100629; N=4096; PPM=N/SIZE; TALL=1.24; PITCH=.80
SRC='/home/claude/dl/glove/dorsal.webp'
# ---------------------------------------------------------------- 1. height
im=cv2.imread(SRC,cv2.IMREAD_UNCHANGED); cov=im[...,0].astype(np.float32)/255; lev=im[...,3].astype(np.float32)/255; a=-(im[...,2].astype(np.float32)/255-.5)*2; b=-(im[...,1].astype(np.float32)/255-.5)*2; del im
a[np.abs(a)<.006]=0; b[np.abs(b)<.006]=0; k=np.sqrt(np.maximum(1-a*a-b*b,.02)); gx,gy=a/k,b/k
div=((np.roll(gx,-1,1)-np.roll(gx,1,1))+(np.roll(gy,-1,0)-np.roll(gy,1,0)))*.5/PPM; w=np.sin(np.pi*np.arange(N)/N).astype(np.float32)**2; w2=(2-2*np.cos(np.pi*np.arange(N)/N)).astype(np.float32)
D=F.dctn(div,type=2,workers=2); den=-(.85*(w[None]+w[:,None])+.15*(w2[None]+w2[:,None])); den[0,0]=1; D/=den; D[0,0]=0; H=F.idctn(D,type=2,workers=2).astype(np.float32); H-=np.median(H[cov<.01]); del D,div,gx,gy,a,b,k; log('height',H.min(),H.max())
@njit(cache=True)
def _at(A,x,y,o):
    h,w=A.shape
    for i in range(len(x)):
        u=min(max(x[i],0.),w-1.001); v=min(max(y[i],0.),h-1.001); a=int(u); b=int(v); f=u-a; g=v-b; o[i]=(A[b,a]*(1-f)+A[b,a+1]*f)*(1-g)+(A[b+1,a]*(1-f)+A[b+1,a+1]*f)*g
def at(A,X):
    o=np.empty(X[...,0].size,np.float32); _at(A,X[...,0].astype(np.float32).ravel(),X[...,1].astype(np.float32).ravel(),o); return o.reshape(X.shape[:-1])
# ---------------------------------------------------------------- 2. net
def warp(q):
    x,y=q[:,0],q[:,1]; k=2*np.pi/97.; f=lambda a,b,c: np.sin(a*k*x+b*y/17.+c); g=lambda a,b,c: np.sin(a*k*x+b*y/4.+c)
    return q+1.7*np.column_stack([.42*f(3,1,0)+.20*f(7,-2.3,1)+.08*f(15,5.1,2)+.04*g(29,1.1,3)+.02*g(41,-2.2,.4), .42*f(2,1.4,2)+.20*f(9,1.7,4)+.08*f(13,-4.3,5)+.04*g(23,1.4,1)+.02*g(37,2.6,2.4)])
p=PITCH; dy=p*1.5/np.sqrt(3)*TALL; R=p/np.sqrt(3); NX,NY=int(SIZE/p)+3,int(SIZE/dy)+3
# two knots a cell: k=0 at 30 degrees (to the right, down in the map), k=1 at 90 degrees. id = (j*NX+i)*2+k
J,I=np.meshgrid(np.arange(NY),np.arange(NX),indexing='ij'); cx=(I+.5*(J%2))*p; cy=J*dy
Q=np.stack([np.stack([cx+R*np.cos(np.pi/6),cy+R*TALL*.5],-1),np.stack([cx,cy+R*TALL],-1)],2).reshape(-1,2); V0=warp(Q)*PPM-.5
vid=lambda i,j,k: np.where((i>=0)&(i<NX)&(j>=0)&(j<NY),(j*NX+i)*2+k,-1); odd=J%2
# walls of a cell: right side (its lower knot 0 to the knot 330 = knot 1 of the cell up right), lower right (0-1), lower left (1 to knot 150 = knot 0 of the left neighbour)
WL=np.concatenate([np.stack([vid(I,J,0),vid(I+odd,J-1,1)],-1).reshape(-1,2),np.stack([vid(I,J,0),vid(I,J,1)],-1).reshape(-1,2),np.stack([vid(I,J,1),vid(I-1,J,0)],-1).reshape(-1,2)]); WL=WL[(WL>=0).all(1)]
A,B=V0[WL[:,0]],V0[WL[:,1]]; m=((A>6)&(A<N-7)&(B>6)&(B<N-7)).all(1); WL,A,B=WL[m],A[m],B[m]
# the third knot of the neighbour above: check that lengths are what a wall is
L=np.linalg.norm(A-B,axis=1)/PPM; log('walls',len(WL),'length mm',np.percentile(L,[1,50,99]).round(2))
T=(B-A)/np.linalg.norm(B-A,axis=1,keepdims=True); Nn=np.stack([-T[:,1],T[:,0]],1); s=np.linspace(.16,.84,11); o=np.arange(-4.5,4.51,.25)
HF=H+.045*np.minimum(gaussian_filter(cov,.7),.9); X=A[:,None,None]+(B-A)[:,None,None]*s[None,:,None,None]+Nn[:,None,None]*o[None,None,:,None]; prof=at(HF,X); mean=prof.mean(1); k0=np.abs(o)<=2.3; oi=np.where(k0)[0]; pk=oi[np.argmax(mean[:,oi],1)]; pk=np.clip(pk,1,len(o)-2); r_=np.arange(len(pk)); y0,y1,y2=mean[r_,pk-1],mean[r_,pk],mean[r_,pk+1]; off=o[pk]+.25*np.clip(.5*(y0-y2)/np.minimum(y0-2*y1+y2,-1e-9),-1,1)
def local(prof,pk):
    c=prof[r_,:,pk]; q=lambda d: prof[r_,:,np.clip(pk+d,0,len(o)-1)]; side=np.maximum(np.minimum(q(9),q(11)),np.minimum(q(-9),q(-11))); return c,side      # 2.25 .. 2.75 px beside the crest
c,side=local(prof,pk); ridge=(c>side+.016)&(c>.03)&(c<.19); frac=ridge.mean(1); sharp=(mean[r_,pk]-np.minimum(mean[r_,np.clip(pk-11,0,99)],mean[r_,np.clip(pk+11,0,len(o)-1)])); have=frac>=.50; log('present',have.sum(),'offset px',off[have].std().round(2))
# knots: least squares of the measured offsets of the walls that meet there
nv=len(V0); M=np.zeros((nv,2,2)); g_=np.zeros((nv,2)); wt=have.astype(float)
for e in (0,1):
    np.add.at(M,WL[:,e],wt[:,None,None]*Nn[:,:,None]*Nn[:,None,:]); np.add.at(g_,WL[:,e],(wt*off)[:,None]*Nn)
M+=np.eye(2)*.12; d=np.linalg.solve(M,g_[...,None])[...,0]; V1=V0+np.clip(d,-2.5,2.5); log('moved px',np.linalg.norm(d[np.unique(WL[have])],axis=1).mean().round(2))
np.savez(W+'/net.npz',V=V1,W=WL,have=have,frac=frac,off=off)
# ---------------------------------------------------------------- 3. ridges
@njit(cache=True)
def points(gx,gy,xx,yy,xy,lo):
    h,w=gx.shape; ok=np.zeros((h,w),np.uint8); px=np.zeros((h,w),np.float32); py=np.zeros((h,w),np.float32); an=np.zeros((h,w),np.float32); st=np.zeros((h,w),np.float32)
    for y in range(1,h-1):
        for x in range(1,w-1):
            a,b,d=xx[y,x],xy[y,x],yy[y,x]; tr=(a+d)/2; q=(((a-d)*.5)**2+b*b)**.5; l1=tr-q; l2=tr+q; s=-l1-max(-l2,0.)*.6
            if s<lo: continue
            if abs(b)>1e-9: vx,vy=l1-d,b
            else: vx,vy=(1.,0.) if a<d else (0.,1.)
            n=(vx*vx+vy*vy)**.5; vx/=n; vy/=n; den=a*vx*vx+2*b*vx*vy+d*vy*vy; t=-(gx[y,x]*vx+gy[y,x]*vy)/den; ox,oy=t*vx,t*vy
            if abs(ox)<=.62 and abs(oy)<=.62: ok[y,x]=1; px[y,x]=x+ox; py[y,x]=y+oy; an[y,x]=np.arctan2(vx,-vy); st[y,x]=s
    return ok,px,py,an,st
@njit(cache=True)
def link(ok,px,py,an,st,hi,lo,idx,maxn):
    h,w=ok.shape; vis=np.zeros((h,w),np.int32); out=np.zeros((maxn,2),np.int32); ptr=[0]; n=0; DX=np.array([1,1,0,-1,-1,-1,0,1]); DY=np.array([0,1,1,1,0,-1,-1,-1]); lid=0; both=np.zeros((2,20000,2),np.int32); cnt=np.zeros(2,np.int32)
    for k in idx:
        y,x=k//w,k%w
        if vis[y,x]: continue
        lid+=1; cnt[:]=0; vis[y,x]=lid
        for side in range(2):
            cx,cy=x,y; dirx,diry=np.cos(an[y,x]),np.sin(an[y,x])
            if side: dirx,diry=-dirx,-diry
            while cnt[side]<19999:
                o=int(np.floor(np.arctan2(diry,dirx)/(np.pi/4)+.5))%8; best=1e9; bx=by=-1
                for m in (-1,0,1):
                    nx,ny=cx+DX[(o+m)%8],cy+DY[(o+m)%8]
                    if nx<1 or ny<1 or nx>=w-1 or ny>=h-1 or not ok[ny,nx] or st[ny,nx]<lo: continue
                    ddx,ddy=px[ny,nx]-px[cy,cx],py[ny,nx]-py[cy,cx]; beta=np.arccos(min(1.,abs(np.cos(an[ny,nx])*dirx+np.sin(an[ny,nx])*diry)))
                    if beta>1.0: continue
                    f=(ddx*ddx+ddy*ddy)**.5+1.3*beta
                    if f<best: best=f; bx,by=nx,ny
                if bx<0: break
                if vis[by,bx]:
                    if vis[by,bx]!=lid: both[side,cnt[side],0]=bx; both[side,cnt[side],1]=by; cnt[side]+=1
                    break
                vis[by,bx]=lid; both[side,cnt[side],0]=bx; both[side,cnt[side],1]=by; cnt[side]+=1; c,s=np.cos(an[by,bx]),np.sin(an[by,bx])
                if c*dirx+s*diry<0: c,s=-c,-s
                dirx,diry=.5*dirx+.5*c,.5*diry+.5*s; q=(dirx*dirx+diry*diry)**.5; dirx/=q; diry/=q; cx,cy=bx,by
        tot=cnt[0]+cnt[1]+1
        if n+tot>=maxn: break
        for i in range(cnt[1]-1,-1,-1): out[n]=both[1,i]; n+=1
        out[n,0]=x; out[n,1]=y; n+=1
        for i in range(cnt[0]): out[n]=both[0,i]; n+=1
        ptr.append(n)
    return out[:n],np.array(ptr)
def lines(H,s,hi,lo):
    g=lambda ox,oy: gaussian_filter(H,(s,s),order=(oy,ox)).astype(np.float32)*s*s
    gx,gy,xx,yy,xy=g(1,0),g(0,1),g(2,0),g(0,2),g(1,1); ok,px,py,an,st=points(gx,gy,xx,yy,xy,lo); f=np.where((st.ravel()>=hi)&(ok.ravel()>0))[0]; f=f[np.argsort(-st.ravel()[f],kind='stable')]
    P,ptr=link(ok,px,py,an,st,hi,lo,f,12000000); X=np.column_stack([px[P[:,1],P[:,0]],py[P[:,1],P[:,0]]]).astype(np.float64); return X,ptr,st
Xc,pc,sc=lines(H,2.4,.028,.010); log('wide lines',len(pc)-1)
HF=H+.045*np.minimum(gaussian_filter(cov,.7),.9); Xf,pf,sf=lines(HF,1.15,.0075,.0034); log('fine lines',len(pf)-1)
g=lambda s: (lambda xx,yy,xy: -((xx+yy)/2-np.sqrt(((xx-yy)/2)**2+xy**2)))(*[gaussian_filter(H,(s,s),order=q).astype(np.float32)*s*s for q in ((0,2),(2,0),(1,1))])
S34=g(3.4); S11=g(1.15); np.savez(W+'/lines.npz',Xc=Xc,pc=pc,Xf=Xf,pf=pf); np.save(W+'/H.npy',H); np.save(W+'/ratio.npy',(S34/np.maximum(S11,1e-3)).astype(np.float32)); np.save(W+'/S11.npy',S11); np.save(W+'/S24.npy',g(2.4).astype(np.float32)); np.save(W+'/cov.npy',cov); log('saved')
