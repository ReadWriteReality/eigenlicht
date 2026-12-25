import numpy as np, json, gzip, base64, sys
R='/home/claude/eigen/'
def load(path=R+'data/light.json'):
    j=json.load(open(path)); raw=gzip.decompress(base64.b64decode(j['gz'])); rows,rk=j['rows'],j['rank']; cd=np.frombuffer(raw[:rows*rk],np.uint8).reshape(rk,rows).T; c=np.cumsum(cd,axis=0,dtype=np.uint8).astype(np.int8)
    B=np.frombuffer(raw[rows*rk:],np.float16).reshape(j['keys'],rk,180,6).astype(np.float32); return j,c,B
j,c,B=load(); lamp=np.fromfile(R+'work/lamp_0.00.f32',np.float32).reshape(-1,4)[:180,:3]
Y=np.array([.2126,.7152,.0722]); ly=lamp@Y
w=np.concatenate([np.einsum('rtc,tc->rc',B[0][:,:,:3],lamp),np.einsum('rtc,t->rc',B[0][:,:,3:],ly)],1)
nv=69908; dec=(c[:nv]/127.)@w
T=np.load(R+'work/TS_00.npy',mmap_mode='r')[:nv].astype(np.float32); tr=np.concatenate([np.einsum('vtc,tc->vc',T[:,:,:3],lamp),np.einsum('vtc,t->vc',T[:,:,3:],ly)],1)
RAW=np.load(R+'work/T_00.npy',mmap_mode='r')[:nv].astype(np.float32); rw=np.concatenate([np.einsum('vtc,tc->vc',RAW[:,:,:3],lamp),np.einsum('vtc,t->vc',RAW[:,:,3:],ly)],1)
np.savez('light0.npz',dec=dec,ts=tr,raw=rw,coef=c[:nv],w=w)
print('lamp max',lamp.max(0),'dec mean',dec.mean(0),'ts mean',tr.mean(0),'err mean abs',np.abs(dec-tr).mean(0))
lsb=np.abs(w)/127.; print('quantisation: rms of one LSB/sqrt12 over all ranks',np.sqrt(((lsb**2)/12).sum(0)))
