import numpy as np, json, gzip, base64
R='/home/claude/eigen/'
class Geo:
    def __init__(s,path=R+'data/geo.json'):
        j=json.load(open(path)); s.M=j['meta']; s.raw=np.frombuffer(gzip.decompress(base64.b64decode(j['gz'])),np.uint8); s.c={}
    def get(s,n):
        if n in s.c: return s.c[n]
        t=s.M['streams'][n]; o,L,w,b=t['o'],t['len'],t['w'],t['b']; N=L//b; rows=N//w; pl=s.raw[o:o+L].reshape(b,N); v=np.zeros(N,np.uint32)
        for k in range(b): v|=pl[k].astype(np.uint32)<<(8*k)
        v=v.reshape(w,rows).T
        if b==4: d=((v>>1).astype(np.int64)^-(v&1).astype(np.int64)); a=np.cumsum(d,axis=0).astype(np.int64)&0xffffffff; a=a.astype(np.uint32)
        else: a=np.cumsum(v,axis=0,dtype=np.uint32)&(0xffff if b==2 else 0xff); a=a.astype(np.uint16 if b==2 else np.uint8)
        a=np.ascontiguousarray(a).view(np.dtype(t['t'])); s.c[n]=a; return a
    def mean(s,p): q=s.M['pools'][p]; return np.array(q['lo'])+np.array(q['size'])*s.get(p+'.m')/65535.
    def nmean(s,p): n=s.get(p+'.nm')/127.; return n/np.linalg.norm(n,axis=1,keepdims=True)
    def cat(s,t): K=s.M['keys']; k=(t/10%1)*K; i=int(k); f=k-i; return [(i+d)%K for d in (-1,0,1,2)],[.5*(-f+2*f*f-f**3),.5*(2-5*f*f+3*f**3),.5*(f+4*f*f-3*f**3),.5*(f**3-f*f)]
    def pos(s,p,t=0):
        q=s.M['pools'][p]; a,w=s.cat(t); W=sum(w[i]*np.array(q['w'][a[i]]) for i in range(4)); b=s.get(p+'.b').reshape(q['count'],q['rank'],3); return s.mean(p)+np.einsum('r,vrc->vc',W,b)
    def nrm(s,p,t=0):
        q=s.M['pools'][p]; a,w=s.cat(t); W=sum(w[i]*np.array(q['wn'][a[i]]) for i in range(4)); b=s.get(p+'.nb').reshape(q['count'],q['nrank'],3); n=s.get(p+'.nm')/127.+np.einsum('r,vrc->vc',W,b.astype(np.float32)); return n/np.linalg.norm(n,axis=1,keepdims=True)
    def tri(s,m): return s.get(m+'.v').ravel()[s.get(m+'.i').reshape(-1,3)]
    def attr(s,m,k): q=s.M['meshes'][m][k]; return np.array(q['lo'])+np.array(q['size'])*s.get(m+'.'+k)/65535.
def orb(az,el,d,at): a,e=np.radians(az),np.radians(el); at=np.array(at,float); eye=at+d*np.array([np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e)]); return eye,at
def project(P,eye,at,w,h,fov=20):
    z=(eye-at)/np.linalg.norm(eye-at); x=np.cross([0,1,0],z); x/=np.linalg.norm(x); y=np.cross(z,x); q=P-eye; X,Y,Z=q@x,q@y,-(q@z); f=h/2/np.tan(np.radians(fov/2)); return np.stack([w/2+X/Z*f,h/2-Y/Z*f],1),Z
def raster(P,F,C,eye,at,w=720,h=900,fov=20,N=None):
    import cv2
    s,Z=project(P,eye,at,w,h,fov); im=np.zeros((h,w,3),np.float32); zc=Z[F].mean(1); o=np.argsort(-zc); a=s[F]; ar=(a[:,1,0]-a[:,0,0])*(a[:,2,1]-a[:,0,1])-(a[:,2,0]-a[:,0,0])*(a[:,1,1]-a[:,0,1]); c=C[F].mean(1)
    for t in o:
        if ar[t]>=0: continue
        q=a[t]
        if q[:,0].max()<0 or q[:,0].min()>w or q[:,1].max()<0 or q[:,1].min()>h: continue
        cv2.fillConvexPoly(im,np.round(q*16).astype(np.int32),c[t].tolist(),shift=4)
    return im
def srgb(x): x=np.clip(x,0,1); return np.where(x<.0031308,12.92*x,1.055*x**(1/2.4)-.055)
