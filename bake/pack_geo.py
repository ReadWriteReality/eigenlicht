"""Geometry pack. Every animated vertex is mean + sum_j w_j(t) * mode_j (positions in 5 micron steps, normals in 1/120 steps).
Writes data/geo.json (meta + base64(gzip(byte-shuffled streams)))."""
import numpy as np, json, gzip, base64, sys
from decode import *
OUT='../data/'
RANK={'skin':8,'nail':8,'glove':10,'fold':8,'band':6,'ruffle':14}; NRANK={'skin':6,'nail':4,'glove':8,'fold':6,'band':4,'ruffle':12}
ORDER=['skin','nail','glove','fold','band','ruffle']
streams={}; meta={'keys':NK,'loop':meta['loop'],'pools':{},'meshes':{},'ring':None}
def put(name,a):
    a=np.ascontiguousarray(a); streams[name]=a; return {'s':name,'t':str(a.dtype),'n':int(a.size)}
def modes(X,r):                                    # X: K,V,3 -> mean V,3 ; modes r,V,3 ; weights K,r
    m=X.mean(0); A=(X-m).reshape(NK,-1); U,S,Vt=np.linalg.svd(A,full_matrices=False)
    w=U[:,:r]*S[:r]; B=Vt[:r].reshape(r,-1,3); s=np.abs(B).max(axis=(1,2)); return m,B/s[:,None,None],w*s   # modes with max 1, weights in mm
STEP=.005
base=0
for n in ORDER:
    X=np.stack([pose(n,k)[0] for k in range(NK)]); N_=np.stack([pose(n,k)[1] for k in range(NK)]); V=X.shape[1]
    r,q=RANK[n],NRANK[n]; m,B,w=modes(X,r); lo,hi=m.min(0),m.max(0)
    mu=np.round((m-lo)/(hi-lo)*65535).astype(np.uint16)
    # a mode moves a vertex by at most amp mm: quantise in steps of 5 microns of movement (never finer than int16 allows)
    amp=np.abs(w).max(0); lev=np.minimum(np.ceil(amp/STEP),32767); Bq=np.round(B*lev[:,None,None]).astype(np.int16)
    R=m+np.einsum('kr,rvc->kvc',w,Bq/lev[:,None,None]); e=np.linalg.norm(R-X,axis=2)
    mn,Bn,wn=modes(N_,q); ln=np.minimum(np.ceil(np.abs(wn).max(0)*110),127); Bnq=np.round(Bn*ln[:,None,None]).astype(np.int8); mnq=np.round(np.clip(mn,-1,1)*127).astype(np.int8)
    Rn=mnq/127+np.einsum('kr,rvc->kvc',wn,Bnq/ln[:,None,None]); Rn/=np.linalg.norm(Rn,axis=2,keepdims=True); ang=np.degrees(np.arccos(np.clip((Rn*N_).sum(2),-1,1)))
    print(f'{n:7s} V={V} pos rms {np.sqrt((e**2).mean())*1000:.0f} um max {e.max():.2f} mm | nrm mean {ang.mean():.2f} deg p99 {np.percentile(ang,99):.2f}')
    meta['pools'][n]=dict(base=base,count=V,rank=r,nrank=q,lo=lo.tolist(),size=(hi-lo).tolist(),w=(w/lev).tolist(),wn=(wn/ln).tolist(),
        mean=put(n+'.m',mu),modes=put(n+'.b',Bq.transpose(1,0,2)),nmean=put(n+'.nm',mnq),nmodes=put(n+'.nb',Bnq.transpose(1,0,2)))
    base+=V
meta['verts']=base
q16=lambda a: (lambda lo,hi: (dict(lo=lo.tolist(),size=(hi-lo).tolist()),np.round((a-lo)/np.maximum(hi-lo,1e-9)*65535).astype(np.uint16)))(a.min(0),a.max(0))
def oct8(n):
    n=n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9); p=n/np.abs(n).sum(1,keepdims=True); e=p[:,:2].copy(); f=p[:,2]<0; sg=np.where(e>=0,1,-1); e[f]=((1-np.abs(p[:,1::-1]))*sg)[f]; return np.round(e*127).astype(np.int8)
for n in ['skinD','skinP','skinA','nail','gloveD','gloveP','fold','band','ruffle']:
    m=mesh(n); d=dict(pool=m['pool'],verts=len(m['vid']),tris=len(m['index']),vid=put(n+'.v',m['vid'].astype(np.uint32)),index=put(n+'.i',m['index'].astype(np.uint32).ravel()))
    r,u=q16(m['uv'].astype(np.float64)); d['uv']=dict(put(n+'.uv',u),**r)
    for k,a in m['attr'].items():
        if k=='tan': d['tan']=put(n+'.tan',oct8(a)); continue
        r,u=q16(a.astype(np.float64)); d[k]=dict(put(n+'.'+k,u),dim=int(a.shape[1]),**r)
    meta['meshes'][n]=d
R=np.load('../work/ring_lod.npz')
for n in ('gold','pearl'):
    p,nn,f=R[n+'_hi_p'],R[n+'_hi_n'],R[n+'_hi_f']; r,u=q16(p.astype(np.float64)); meta['meshes'][n]=dict(verts=len(p),tris=len(f),position=dict(put(n+'.p',u),**r),normal=put(n+'.n',oct8(nn)),index=put(n+'.i',f.astype(np.uint32).ravel()))
S=json.load(open(D+'scene.json')); meta['ring']=S['ring']; meta['tendons']=S['tendons']; meta['focus']=S['focus']; meta['uvsizeD']=S['uvsizeD']; meta['uvsizeP']=S['uvsizeP']; meta['ruffleCols']=S['pools']['ruffle']['cols']
# --- byte streams: delta along vertices, then byte planes, then gzip
blob=[]; off=0; table={}
for name,a in streams.items():
    w={'.v':1,'.i':3}.get(name[name.rindex('.'):],None)
    if w is None: w=a.shape[1:] and int(np.prod(a.shape[1:])) or 1
    x=a.reshape(-1,w); ut={1:np.uint8,2:np.uint16,4:np.uint32}[a.dtype.itemsize]; x=x.astype(a.dtype).view(ut) if a.dtype.itemsize>0 else x
    dl=np.empty_like(x); dl[0]=x[0]; dl[1:]=x[1:]-x[:-1]
    if a.dtype.itemsize==4:   # zigzag
        s=dl.view(np.int32); dl=((s<<1)^(s>>31)).view(np.uint32)
    by=dl.T.copy().view(np.uint8).reshape(-1,a.dtype.itemsize).T.tobytes()         # column by column, byte plane by byte plane
    blob.append(by); table[name]=dict(o=off,len=len(by),w=w,b=a.dtype.itemsize,t=str(a.dtype)); off+=len(by)
raw=b''.join(blob); gz=gzip.compress(raw,9); meta['streams']=table
json.dump(dict(meta=meta,gz=base64.b64encode(gz).decode()),open(OUT+'geo.json','w'),separators=(',',':'))
print('raw',round(len(raw)/1e6,1),'MB gz',round(len(gz)/1e6,2),'MB; verts',base)
