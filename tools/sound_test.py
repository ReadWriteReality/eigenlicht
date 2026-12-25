"""sound_test.py: judge what tools/sound_test.mjs recorded from the live strings, and the same question asked of the score's own room.
Two first pixels, one chord? The distance is half the L1 distance between the power spectra (third-of-a-semitone bands, 30 Hz .. 6 kHz, each normalised to 1): 1 = nothing in common, 0 = the same sound."""
import numpy as np, json, os, sys, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); W=ROOT+'/work/sound/'; sys.path.insert(0,ROOT+'/tools'); import sound_look as SL; SR=48000
M=json.load(open(W+'toy.json')); rd=lambda n: np.fromfile(W+f'toy_{n}.f32',np.float32).reshape(-1,2).T; bands=np.geomspace(30,6000,int(np.log2(200)*36)+1)
def spec(x,t0,t1): s=x[:,int(t0*SR):int(t1*SR)]; w=np.hanning(s.shape[1]); n=max(65536,s.shape[1]); P=(np.abs(np.fft.rfft(s*w,n,axis=1))**2).sum(0); f=np.fft.rfftfreq(n,1/SR); h=np.histogram(f,bands,weights=P)[0]; return h/h.sum()
X={m['n']:rd(m['n']) for m in M}; ps=M[0]['passes']; print('toy: peak',{n:round(20*np.log10(np.abs(x).max()+1e-9),1) for n,x in X.items()}); print('loudness of the tone (0.6..1.4 s) and of the chord (6..12 s), LUFS:',{n:(round(float(np.median(SL.momentary(x)[7:13])),1),round(float(np.median(SL.momentary(x)[60:120])),1)) for n,x in X.items()})
print('spectral distance to start 0 in the sound itself, 0.5 s windows'); wins=[('tone',.7,1.4)]+[(f'pass {k}',ps[k-1]+.06,ps[k-1]+.06+max(.32,min(.5,.5))) for k in (1,2,4,8,16)]+[('1 s on',ps[15]+1,ps[15]+1.5),('3 s on',ps[15]+3,ps[15]+3.5)]
for n,a,b in wins: print(f'  {n:8}',[round(float(np.abs(spec(X[0],a,b)-spec(X[i],a,b)).sum()/2),4) for i in (1,2,3,4)])
fig,ax=plt.subplots(2,4,figsize=(26,11),facecolor='#0b0a0c')
for a,(n,x) in zip(ax.flat,X.items()): Z,fr,ts=SL.spect(x,0,x.shape[1]/SR,30,6000,360,500); a.imshow(Z,origin='lower',aspect='auto',vmin=-105,vmax=-25,cmap='inferno',extent=[0,x.shape[1]/SR,0,1]); a.set_title(f'{n}  from {M[[m["n"] for m in M].index(n)]["seed"]}',color='#ddd'); a.tick_params(colors='#999'); yt=[55,110,220,330,440,880,1760,3520]; a.set_yticks([np.log(f/30)/np.log(200) for f in yt]); a.set_yticklabels(yt); L=SL.momentary(x); a.plot(np.arange(len(L))*.1+.1,(L+70)/70,color='#7fb4ff',lw=1)
plt.tight_layout(); plt.savefig(W+'look/toy.png',dpi=46); print(W+'look/toy.png')
