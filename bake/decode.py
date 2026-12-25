"""Decode the MIT-licensed lace-glove scene.bin into plain arrays for any key."""
import json, numpy as np
D='/home/claude/dl/glove/'
meta=json.load(open(D+'scene.json'))
raw=np.memmap(D+'scene.bin',dtype=np.uint8,mode='r')
f32=lambda q: np.frombuffer(raw[q[0]:q[0]+4*q[1]].tobytes(),np.float32)
u32=lambda q: np.frombuffer(raw[q[0]:q[0]+4*q[1]].tobytes(),np.uint32)
NK=meta['keys']
_pool={}
def pool(name):
    if name not in _pool:
        p=meta['pools'][name]; _pool[name]=u32(p['data']).reshape(NK,p['n'],4)
    return _pool[name]
def pose(name,k):
    p=meta['pools'][name]; w=pool(name)[k]
    P=np.stack([w[:,0]&0xffff,w[:,0]>>16,w[:,1]&0xffff],1)/65535.
    P=np.array(p['lo'])+P*np.array(p['size'])
    e=np.stack([w[:,1]>>16,w[:,2]&0xffff],1)/65535.*2-1
    n=np.concatenate([e,(1-np.abs(e).sum(1))[:,None]],1)
    t=np.maximum(-n[:,2],0)
    n[:,0]+=np.where(n[:,0]>=0,-t,t); n[:,1]+=np.where(n[:,1]>=0,-t,t)
    n/=np.linalg.norm(n,axis=1,keepdims=True)
    return P,n,w
def mesh(name):
    m=meta['meshes'][name]
    if 'vid' in m:
        return dict(pool=m['pool'],vid=u32(m['vid']),index=u32(m['index']).reshape(-1,3),uv=f32(m['uv']).reshape(-1,2),
                    attr={k:f32(a).reshape(-1,a[2]) for k,a in m['attr'].items()})
    return dict(position=f32(m['position']).reshape(-1,3),normal=f32(m['normal']).reshape(-1,3),index=u32(m['index']).reshape(-1,3),light=f32(m['light']).reshape(-1,3))
def ring(k): return np.array(meta['ring'][k]).reshape(4,4).T
if __name__=='__main__':
    for n in ['skinD','skinP','skinA','gloveD','gloveP','fold','nail','band','ruffle']:
        m=mesh(n); P,N,_=pose(m['pool'],0); Q=P[m['vid']]
        print(n,len(m['vid']),len(m['index']),'uv',m['uv'].min(0),m['uv'].max(0),'lo',Q.min(0).round(1),'hi',Q.max(0).round(1))
    for n in ['gold','pearl']:
        m=mesh(n); Q=m['position']; print(n,len(Q),len(m['index']),Q.min(0),Q.max(0))
    print(ring(0))
