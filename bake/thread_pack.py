"""thread_pack.py: traced ridges -> strands with a kind and a thickness, laid on the pane -> data/thread.json. Run thread_trace.py first.
kinds: 0 net wall (from the formula, two knots), 1 fine mesh and ties, 2 row of cloth, 3 thin outline, 4 cord"""
import numpy as np, cv2, sys, time, json, gzip, base64, os
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
T0=time.time(); log=lambda *a: print(*a,round(time.time()-T0,1),'s',flush=True)
W=sys.argv[1] if len(sys.argv)>1 else '/tmp/thread'; SIZE=225.280710100629; N=4096; PPM=N/SIZE
L=np.load(W+'/lines.npz'); Nt=np.load(W+'/net.npz'); H=np.load(W+'/H.npy'); R=np.load(W+'/ratio.npy'); S11=np.load(W+'/S11.npy'); S24=np.load(W+'/S24.npy'); S1x=cv2.dilate(S11,np.ones((5,5),np.uint8)); cov=np.load(W+'/cov.npy'); Cl=cv2.GaussianBlur(np.maximum(cov,0),(0,0),4.5)      # Cl: how closed the cloth is around a point
def at(A,X):
    u=np.clip(X[...,0],0,N-1.001); v=np.clip(X[...,1],0,N-1.001); a=u.astype(int); b=v.astype(int); f=u-a; g=v-b; return (A[b,a]*(1-f)+A[b,a+1]*f)*(1-g)+(A[b+1,a]*(1-f)+A[b+1,a+1]*f)*g
sm=lambda x,s: gaussian_filter1d(x,s,axis=0,mode='nearest')
def smooth_open(X,s):                       # smooth a curve without pulling in its ends
    n=len(X); k=int(4*s)+1; P=np.concatenate([2*X[0]-X[1:k+1][::-1],X,2*X[-1]-X[-k-1:-1][::-1]]) if n>k+1 else X
    Y=gaussian_filter1d(P,s,axis=0,mode='nearest'); return Y[k:k+n] if n>k+1 else np.concatenate([X[:1],Y[1:-1],X[-1:]])
def resample(X,d,*attr):
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]; keep=np.r_[True,np.diff(s)>1e-6]; s=s[keep]; n=max(2,int(np.ceil(s[-1]/d-.02))+1); t=np.linspace(0,s[-1],n); return [np.column_stack([np.interp(t,s,X[keep,0]),np.interp(t,s,X[keep,1])])]+[np.interp(t,s,a[keep]) for a in attr]
def runs(m,gap,least):                      # stretches where m holds; short gaps are closed, short stretches dropped
    if not m.any(): return []
    e=np.diff(np.r_[0,m.astype(int),0]); a,b=np.where(e==1)[0],np.where(e==-1)[0]; out=[[a[0],b[0]]]
    for p,q in zip(a[1:],b[1:]):
        if p-out[-1][1]<gap: out[-1][1]=q
        else: out.append([p,q])
    return [(p,q) for p,q in out if q-p>=least]
RAD=lambda q: np.interp(q,[.55,.63,.70,.99,1.28,1.68,2.5,4.,6.6],[.036,.06,.07,.10,.12,.14,.166,.20,.22])
S=[]                                        # (kind, points px, radius mm)
# ---- cords
X,p=L['Xc'],L['pc']; r=np.minimum(at(R,X),8); r2=np.minimum(at(S24,X)/np.maximum(at(S1x,X),2e-3),6); h=at(H,X); C=[]
for a,b in zip(p[:-1],p[1:]):
    if b-a<14: continue
    q,q2,g=sm(r[a:b],6),sm(r2[a:b],6),sm(h[a:b],4)
    hi=(q>1.25)&(q2>1.30)&(g>.085)
    for u,v in runs((q>1.02)&(q2>1.08)&(g>.085),10,15):
        if hi[u:v].sum()<max(14,.30*(v-u)): continue
        x=smooth_open(X[a+u:a+v],3.0); t=sm(np.gradient(x,axis=0),3); an=np.abs(((np.arctan2(t[:,1],t[:,0])-.10+np.pi/2)%np.pi)-np.pi/2); nn=np.column_stack([-t[:,1],t[:,0]])/np.linalg.norm(t,axis=1,keepdims=True)
        both=np.minimum(at(Cl,x+nn*9),at(Cl,x-nn*9))
        if np.percentile(an,85)<.42 and (np.median(both)>.52 and v-u<140): continue        # a row of the cloth with a thick place in it
        rad=np.clip(np.maximum(RAD(q[u:v]),(g[u:v]*1.04-.07)/1.1),.105,.21); s1=np.median(at(S11,x)); C.append((x,sm(rad,10),3 if s1>.062 else 4))
C.sort(key=lambda c:-len(c[0])); kept=[]; M=np.zeros((N,N),np.uint8)
for x,rad,kd_ in C:                         # the same yarn found twice (two crests of one cord) is drawn once
    ix=np.clip(np.round(x).astype(int),0,N-1); m=M[ix[:,1],ix[:,0]]==0
    for u,v in runs(m,6,9):
        u2,v2=max(0,u-4),min(len(x),v+4); kept.append((x[u2:v2],rad[u2:v2],kd_))
        cv2.polylines(M,[np.round((x[u2:v2])*16).astype(np.int32).reshape(-1,1,2)],False,1,max(3,int(round(2.4*np.median(rad)*PPM))),cv2.LINE_8,4)
pts=np.concatenate([k[0] for k in kept]); rr=np.concatenate([k[1] for k in kept])
log('cords',len(kept),'mm',round(sum(len(x) for x,_,_ in kept)/PPM))
T=cKDTree(pts); ids=np.concatenate([np.full(len(x),i) for i,(x,_,_) in enumerate(kept)]); led=0
for i,(x,rad,kd_) in enumerate(kept):       # an end that stops short of another cord is led on to it, if there is thread on the way
    for e in (0,-1):
        q=T.query_ball_point(x[e],34.); q=np.array([k for k in q if ids[k]!=i],int)
        if len(q)==0: continue
        g=x[e]-x[min(8,len(x)-1) if e==0 else max(-9,-len(x))]; g=g/(np.linalg.norm(g)+1e-9); w_=pts[q]-x[e]; d=np.linalg.norm(w_,axis=1)+1e-9; ca=(w_@g)/d; ok=(d<11)|(ca>.70); 
        if not ok.any(): continue
        q,d,ca=q[ok],d[ok],ca[ok]; k=int(np.argmin(d*(1.6-.6*ca))); B_=pts[q[k]]; d=d[k]
        if d<1.5: continue
        t=np.linspace(0,1,max(3,int(d/2)))[1:,None]; c1=x[e]+g*d*.4; Y=x[e]*(1-t)**2+2*c1*t*(1-t)+B_*t*t
        if d>9 and (np.mean(at(S24,Y)/np.maximum(at(S1x,Y),2e-3)>1.15)<.62 or np.mean(at(H,Y)>.085)<.8): continue
        led+=1
        if e==0: x=np.vstack([Y[::-1],x]); rad=np.r_[np.full(len(Y),rad[0]),rad]
        else: x=np.vstack([x,Y]); rad=np.r_[rad,np.full(len(Y),rad[-1])]
    y,q=resample(x,3.7,rad); S.append((kd_,smooth_open(y,.9) if len(y)>6 else y,q))
log('ends led on',led)
# ---- net: walls that are there
V,WL,have=Nt['V'],Nt['W'],Nt['have']; f=Nt['frac']
# ---- everything finer
X,p=L['Xf'],L['pf']; h=at(H,X); d,j=T.query(X); inc=d<.80*rr[j]*PPM; near=d<1.55*rr[j]*PPM; hc=at(H,pts)[j]
A,B=V[WL[have,0]],V[WL[have,1]]; s=np.linspace(0,1,13)[None,:,None]; Np=(A[:,None]*(1-s)+B[:,None]*s).reshape(-1,2); Tn=cKDTree(Np); dn,_=Tn.query(X); onnet=dn<1.45
nf=dict(row=0,tie=0,thin=0,hair=0,net=0); lens=[]
for a,b in zip(p[:-1],p[1:]):
    if b-a<3: continue
    x,g=X[a:b],h[a:b]; t=x[-1]-x[0]; an=abs(np.arctan2(t[1],t[0])); an=min(an,np.pi-an)
    free=~inc[a:b]&~(near[a:b]&(g<.62*hc[a:b])&(an>.45))                    # flanks of a cord are not threads
    if onnet[a:b].mean()>.55 and np.median(g)<.115: nf['net']+=1; continue
    for u,v in runs(free,3,3):
        u,v=max(0,u-1),min(b-a,v+1); y,q=x[u:v],g[u:v]; ln=np.linalg.norm(np.diff(y,axis=0),axis=1).sum()
        if ln<3.0 or (onnet[a+u:a+v].mean()>.62 and np.median(q)<.115): continue
        t=y[-1]-y[0]; an=abs(np.arctan2(t[1],t[0])); an=min(an,np.pi-an); md=np.median(q)
        if md<.016: continue
        open_=np.median(at(Cl,y))<.40 and onnet[a+u:a+v].mean()>.15
        s1=np.median(at(S11,y))
        if md>.115 and an<.60 and ln>7 and not (s1>.056 and np.ptp(np.unwrap(2*np.arctan2(*np.gradient(smooth_open(y,2.),axis=0).T[::-1])))>1.6): k=2; rad=np.clip(sm(q,2)*1.03-.075,.055,.14); st,sp=1.8,5.0
        elif md>.15 and ln>12: k=3; rad=np.full(len(y),.076); st,sp=1.8,3.6
        elif open_ and ln<22: k=5; rad=np.full(len(y),.013); st,sp=1.4,4.0
        else: k=1; rad=np.interp(q,[.02,.035,.06,.10,.16],[.036,.043,.056,.068,.078]); st,sp=1.1,4.2
        if len(y)>4: y=smooth_open(y,st)
        z,q=resample(y,sp,rad); S.append((k,z,q)); nf[('','tie','row','thin','','hair')[k]]+=1; lens.append(ln)
log(nf,'length m',round(sum(lens)/PPM/1000,1))
# ---- walls: short spurs that hang free are left out; a wall counts if both its knots are held by something or it is clearly there
np.savez(W+'/strands.npz',kind=np.array([s[0] for s in S]),n=np.array([len(s[1]) for s in S]),X=np.concatenate([s[1] for s in S]),r=np.concatenate([s[2] for s in S]),V=V,W=WL[have])
kd=np.array([s[0] for s in S]); nn=np.array([len(s[1]) for s in S]); log('strands',np.bincount(kd),'points',[int(nn[kd==k].sum()) for k in range(6)],'walls',have.sum())
# ---------------------------------------------------------------- on to the pane: affine map + the bend that closes the seams (from the flat mesh)
fl=json.load(open('../data/flat.json')); (Ma,ta,sz)=fl['D'][0],fl['D'][1],fl['D'][2]; Ma=np.array(Ma); ta=np.array(ta); HW,HH=95.31,119.14
from decode import mesh
m_=mesh('gloveD'); uv=np.asarray(m_['uv'],float)*SIZE; tri=np.asarray(m_['index']).reshape(-1,3); G=(np.frombuffer(base64.b64decode(fl['vD']),np.uint16).reshape(-1,2)/65535*2-1)*[HW,HH]
aff=lambda q: (q*[1,-1])@Ma.T+ta
dsp=G-aff(uv); log('bend at the seams, mm: mean',np.linalg.norm(dsp,axis=1).mean().round(2),'max',np.linalg.norm(dsp,axis=1).max().round(2))
from matplotlib.tri import Triangulation
tg=Triangulation(uv[:,0],uv[:,1],tri); find=tg.get_trifinder(); kv=cKDTree(uv)
def pane(Xpx):
    q=(Xpx+.5)/PPM; t=find(q[:,0],q[:,1]); a,b,c=(uv[tri[t,k]] for k in range(3)); v0,v1,v2=b-a,c-a,q-a; den=v0[:,0]*v1[:,1]-v1[:,0]*v0[:,1]; w1=(v2[:,0]*v1[:,1]-v1[:,0]*v2[:,1])/den; w2=(v0[:,0]*v2[:,1]-v2[:,0]*v0[:,1])/den
    d=dsp[tri[t,0]]*(1-w1-w2)[:,None]+dsp[tri[t,1]]*w1[:,None]+dsp[tri[t,2]]*w2[:,None]; o=t<0
    if o.any(): D_,J_=kv.query(q[o],k=4); w=1/(D_+.05)**2; d[o]=(dsp[J_]*(w/w.sum(1,keepdims=True))[...,None]).sum(1)
    return aff(q)+d
SC=np.linalg.norm(Ma[0]); inside=lambda P: (np.abs(P)<[HW-.01,HH-.01]).all(1)
quant=lambda P: np.round((P/[HW,HH]*.5+.5)*65535).astype(np.int64)
def b64(*arr): return base64.b64encode(gzip.compress(b''.join(a.tobytes() for a in arr),9)).decode()
u16=lambda x: (lambda y: np.concatenate([(y&255).astype(np.uint8),(y>>8).astype(np.uint8)]))(np.asarray(x).astype(np.int64)&65535)
dlt=lambda x: np.diff(np.r_[0,x])
# ---- net
Wk=WL[have]; Pv=pane(V); used=np.unique(Wk); ok=inside(Pv[used]); good=np.zeros(len(V),bool); good[used[ok]]=True; Wk=Wk[good[Wk].all(1)]; used=np.unique(Wk); cid=-np.ones(len(V),np.int64); cid[used]=np.arange(len(used)); qv=quant(Pv[used]); wl=cid[Wk]; o=np.lexsort((wl[:,1],wl[:,0])); wl=wl[o]
net=dict(verts=len(used),walls=len(wl),gz=b64(u16(dlt(qv[:,0])),u16(dlt(qv[:,1])),u16(dlt(wl[:,0])),u16(wl[:,1]-wl[:,0]))); log('net',net['verts'],net['walls'],'bytes',len(net['gz']))
# ---- strands, sorted by kind, then by tiles of 10 mm (rows of tiles, then columns), so that a window is a few ranges
TILE=10.; out=[]; allP=pane(np.concatenate([s_[1] for s_ in S])); o0=0
for k_,x_,r_ in S:
    P=allP[o0:o0+len(x_)]; o0+=len(x_)
    if not inside(P).all(): continue
    st=np.linalg.norm(np.diff(P,axis=0),axis=1)
    if st.max()>.29: P,r_=resample(P,.25,r_)                                  # near a seam the cloth is stretched
    if len(P)>250: P,r_=P[:250],r_[:250]
    c=P.mean(0); out.append((k_,int((c[1]+HH)//TILE),int((c[0]+HW)//TILE),P,r_*SC))
out.sort(key=lambda e:(e[0],e[1],e[2])); K=np.array([e[0] for e in out],np.uint8); n_=np.array([len(e[3]) for e in out]); Q=[quant(e[3]) for e in out]; assert n_.max()<256
start=np.stack([q[0] for q in Q]); D1=np.concatenate([np.diff(q,axis=0) for q in Q]); big=np.abs(D1).max(); assert big<128,big; rad=np.concatenate([np.clip(np.round(e[4]*1000),1,255) for e in out]).astype(np.int64); rd=np.concatenate([np.diff(np.r_[a_,b_]) for a_,b_ in ((0,np.clip(np.round(e[4]*1000),1,255)) for e in out)]).astype(np.int8)
D2=np.concatenate([np.diff(np.vstack([[0,0],np.diff(q,axis=0)]),axis=0) for q in Q]); D2=(D2&255).astype(np.uint8)      # second differences: curves bend little
yarn=dict(strands=len(out),points=int(n_.sum()),kinds=np.bincount(K,minlength=6).tolist(),gz=b64(K,n_.astype(np.uint8),u16(dlt(start[:,0])),u16(dlt(start[:,1])),D2[:,0],D2[:,1],rd))
FL=pane(np.array([[607,690],[417,690],[284,560],[203,385],[322,410],[430,380],[525,555],[230,735],[272,885],[470,870],[617,912],[790,790],[325,1015],[350,1150],[495,1110],[632,1058],[752,1000],[735,455],[737,165],[872,137],[1022,535],[1057,880],[920,1040],[945,1235],[65,720],[165,565]])/1400*4096)
json.dump(dict(pane=[HW,HH],tile=TILE,scale=float(SC),net=net,yarn=yarn,hearts=np.round(FL,2).tolist()),open('../data/thread.json','w'),separators=(',',':')); log('data/thread.json',round(os.path.getsize('../data/thread.json')/1e6,2),'MB',yarn['kinds'],yarn['points'])
