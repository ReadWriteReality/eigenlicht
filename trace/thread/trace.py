import numpy as np, cv2, time
from numba import njit
from scipy.ndimage import gaussian_filter
@njit(cache=True)
def points(gx,gy,xx,yy,xy,lo):
    h,w=gx.shape; ok=np.zeros((h,w),np.uint8); px=np.zeros((h,w),np.float32); py=np.zeros((h,w),np.float32); an=np.zeros((h,w),np.float32); st=np.zeros((h,w),np.float32)
    for y in range(1,h-1):
        for x in range(1,w-1):
            a,b,d=xx[y,x],xy[y,x],yy[y,x]; tr=(a+d)/2; q=((a-d)*.5)**2+b*b; q=q**.5; l1=tr-q; l2=tr+q
            s=-l1-max(l2,0.)*.0-max(-l2,0.)*.6                      # a bump (both negative) is less of a line
            if s<lo: continue
            # eigenvector of l1
            if abs(b)>1e-9: vx,vy=l1-d,b
            else: vx,vy=(1.,0.) if a<d else (0.,1.)
            n=(vx*vx+vy*vy)**.5; vx/=n; vy/=n
            den=a*vx*vx+2*b*vx*vy+d*vy*vy
            t=-(gx[y,x]*vx+gy[y,x]*vy)/den; ox,oy=t*vx,t*vy
            if abs(ox)<=.62 and abs(oy)<=.62: ok[y,x]=1; px[y,x]=x+ox; py[y,x]=y+oy; an[y,x]=np.arctan2(vx,-vy); st[y,x]=s   # direction along the line (perp to normal)
    return ok,px,py,an,st
@njit(cache=True)
def link(ok,px,py,an,st,hi,lo,maxn):
    h,w=ok.shape; vis=np.zeros((h,w),np.int32); idx=np.argsort(-st.ravel()); out=np.zeros((maxn,2),np.int32); ptr=[0]; n=0
    DX=np.array([1,1,0,-1,-1,-1,0,1]); DY=np.array([0,1,1,1,0,-1,-1,-1])
    lid=0
    for k in idx:
        y,x=k//w,k%w
        if st[y,x]<hi: break
        if not ok[y,x] or vis[y,x]: continue
        lid+=1; seg0=n
        both=np.zeros((2,20000,2),np.int32); cnt=np.zeros(2,np.int32)
        vis[y,x]=lid
        for side in range(2):
            cx,cy=x,y; dirx,diry=np.cos(an[y,x]),np.sin(an[y,x])
            if side: dirx,diry=-dirx,-diry
            while cnt[side]<19999:
                a=np.arctan2(diry,dirx); o=int(np.floor(a/(np.pi/4)+.5))%8; best=1e9; bx=by=-1; ends=False
                for m in (-1,0,1):
                    nx,ny=cx+DX[(o+m)%8],cy+DY[(o+m)%8]
                    if nx<1 or ny<1 or nx>=w-1 or ny>=h-1 or not ok[ny,nx] or st[ny,nx]<lo: continue
                    ddx,ddy=px[ny,nx]-px[cy,cx],py[ny,nx]-py[cy,cx]; d=(ddx*ddx+ddy*ddy)**.5
                    ca=np.cos(an[ny,nx])*dirx+np.sin(an[ny,nx])*diry; beta=np.arccos(min(1.,abs(ca)))
                    if beta>1.0: continue
                    f=d+1.3*beta
                    if f<best: best=f; bx,by=nx,ny
                if bx<0: break
                if vis[by,bx]: 
                    if vis[by,bx]!=lid: both[side,cnt[side],0]=bx; both[side,cnt[side],1]=by; cnt[side]+=1     # touch the line it runs into
                    break
                vis[by,bx]=lid; both[side,cnt[side],0]=bx; both[side,cnt[side],1]=by; cnt[side]+=1
                c,s=np.cos(an[by,bx]),np.sin(an[by,bx])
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
    g=lambda ox,oy: gaussian_filter(H,(s,s),order=(oy,ox)).astype(np.float32)
    gx,gy,xx,yy,xy=g(1,0),g(0,1),g(2,0)*s*s,g(0,2)*s*s,g(1,1)*s*s
    ok,px,py,an,st=points(gx*s*s,gy*s*s,xx,yy,xy,lo); P,ptr=link(ok,px,py,an,st,hi,lo,6000000)
    X=np.column_stack([px[P[:,1],P[:,0]],py[P[:,1],P[:,0]]]); S=st[P[:,1],P[:,0]]
    return [(X[a:b],S[a:b]) for a,b in zip(ptr[:-1],ptr[1:])]
if __name__=='__main__':
    H=np.load('dorsal_H.npy'); x0,y0,w,h=1650,1750,700,700; z=2
    for s,hi,lo,nm in ((2.4,.030,.010,'coarse'),(1.15,.007,.0028,'fine')):
        t=time.time(); L=lines(H[y0:y0+h,x0:x0+w].astype(np.float32),s,hi,lo); print(nm,len(L),'lines',round(time.time()-t,2),'s',np.percentile([len(l[0]) for l in L],[10,50,90,99]))
        im=cv2.cvtColor((np.clip(cv2.resize(H[y0:y0+h,x0:x0+w],None,fx=z,fy=z,interpolation=cv2.INTER_CUBIC)/.5,0,1)*255).astype(np.uint8),cv2.COLOR_GRAY2BGR); rng=np.random.default_rng(1)
        for X,S in L:
            if len(X)<(8 if nm=='coarse' else 3): continue
            col=tuple(int(q) for q in rng.integers(90,255,3)); cv2.polylines(im,[np.round((X+.5)*z*8).astype(np.int32).reshape(-1,1,2)],False,col,1,cv2.LINE_AA,3)
        cv2.imwrite(f'trace_{nm}.png',im[:1100,:1100])
