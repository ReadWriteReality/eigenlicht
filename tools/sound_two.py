"""sound_two.py: two first pixels, one chord? Three answers in one table.
picture : the measured matrix itself, half the L1 distance between the two pictures after k passes (tools/sound_room.npz)
state   : what the score is given: the picture, and the first tone with the share the second eigenvalue leaves it
sound   : the same strings as in the score, 4 s of every pass rendered from both starts, half the L1 distance of their power spectra (12-cent bands, 30 Hz..6 kHz)"""
import sys, os, json, numpy as np
sys.argv=['sound_render.py','--only','none']; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import sound_render as R
E4=R.STR[5]; tc=R.tc; SR=R.SR
def start(px,py): gx=(px/95.31*.5+.5)*12-.5; gy=(.5-py/119.14*.5)*15-.5; return int(round(np.clip(gy,0,14))),float(np.clip(gx,0,10.99))
STARTS={'(-52, 26)':(-52,26),'(60, 80)':(60,80),'(-70,-100)':(-70,-100),'(80,-90)':(80,-90)}; KS=[0,1,2,3,4,6,8,12,16]
P={k:R.passes(*start(*v)) for k,v in STARTS.items()}; bands=np.geomspace(30,6000,int(np.log2(200)*100)+1)
def sound(name,k):                                                                               # 4 s: every string with the light it has after pass k, no scan, no pushes: only what is there
    row,_=start(*STARTS[name]); X=P[name][k]; sh=R.SHARE[k]; out=np.zeros((2,R.N),np.float32); on=np.where((tc>1)&(tc<5.5),R.S(1,1.4,tc)*(1-R.S(5.1,5.5,tc)),0).astype(np.complex64); g=1-.62**k
    for r in range(15):
        if k==0: break
        Z=np.zeros((3,2,R.NC),np.complex64)
        for s in range(3): v=np.sqrt((1-sh)*X[s,r*12:r*12+12].sum()); Z[s,0]+=on*v; Z[s,1]+=on*v
        R.strings(out,R.STR[r],Z*R.tilt(R.STR[r]),np.full(R.NC,170+900*g**1.6),np.zeros(R.NC),100+r,p=1.05+.22*R.sat((130-R.STR[r])/60))
    F=R.STR[row]; a=(on.real*np.sqrt(sh)*R.tilt(F)); R.glide(out,np.full(R.NC,F),a,a,0.,0,R.NC,1.); x=out[0,int(1.5*SR):int(5*SR)].astype(float); f=np.fft.rfftfreq(len(x)*2,1/SR); h=np.histogram(f,bands,weights=np.abs(np.fft.rfft(x*np.hanning(len(x)),len(x)*2))**2)[0]; return h/h.sum()
half=lambda a,b: float(np.abs(a-b).sum()/2); T={}; ref='(-52, 26)'
for n in list(STARTS)[1:]:
    pic=[half(P[ref][k],P[n][k]) for k in KS]; st=[]
    for k in KS: a,b=((1-R.SHARE[k])*P[q][k] for q in (ref,n)); st.append(min(1.,half(a,b)+float(R.SHARE[k])))
    T[n]=dict(picture=pic,state=st)
snd={q:[sound(q,k) for k in KS] for q in STARTS}
for n in list(STARTS)[1:]: T[n]['sound']=[half(snd[ref][i],snd[n][i]) for i in range(len(KS))]
print('second eigenvalue',round(R.KEEP,4)); print('pass'.ljust(22),*[f'{k:7d}' for k in KS]); 
for n,d in T.items():
    for q in ('picture','state','sound'): print((n+' '+q).ljust(22),*[f'{v:7.4f}' for v in d[q]])
print('second eigenvalue^k'.ljust(22),*[f'{R.KEEP**k:7.4f}' for k in KS]); json.dump(dict(passes=KS,start=ref,second=R.KEEP,table=T),open(R.WK+'two.json','w'))
