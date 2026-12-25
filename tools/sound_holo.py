"""sound_holo.py: does the finished sound draw the photograph?
Every string of work/score.wav is heard through a filter 1 Hz wide; its loudness through time is compared with the photograph's own column of light under the scan at that moment (hand moving, camera walking).
Nothing in the score turns these strings up or down: they are steady tones a tenth of a hertz apart. Prints the correlation, draws work/sound/look/holo.png"""
import numpy as np, sys, os, json, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from scipy.ndimage import gaussian_filter1d as gf
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0,R+'/tools'); import sound_look as SL
SR=48000; F0=440/36; STR=np.array([96,72,54,48,36,27,24,21,18,14,12,9,6,4.5,3])*F0; x=SL.read(R+'/work/score.wav').mean(0)
S=np.load(R+'/tools/sound_room.npz')['S'].astype(float).reshape(20,15,36); F=json.load(open(R+'/work/sound/film.json')); T=np.array([r['t'] for r in F['rows']]); hand=np.unwrap([r['hand'] for r in F['rows']],period=10); wid=np.array([(r['edge'][1]-r['edge'][0])/2 for r in F['rows']])
sm=lambda a,b,t:(lambda q:q*q*(3-2*q))(np.clip((t-a)/(b-a),0,1)); th=np.cumsum(.1*wid*sm(65,71,T))*.05; th-=np.interp(77,T,th)
def strings(t0,t1):
    i0=int((t0-1)*SR); s=x[i0:int((t1+1)*SR)]; t=np.arange(len(s))/SR+i0/SR; E=[]
    for f in STR: z=s*np.exp(-2j*np.pi*f*t); n=len(z)//480*480; z=z[:n].reshape(-1,480).mean(1); z=gf(z.real,14.)+1j*gf(z.imag,14.); E.append(np.abs(z[100:-100]))
    n=int(round((t1-t0)*100)); return np.array(E)[:,:n],t0+np.arange(n)*.01
def light(t):
    k=(np.interp(t,T,hand)%10)*2; q=(17.5+36*np.interp(t,T,th))%36; i=int(k)%20; f=k-int(k); V=gf(S[i]*(1-f)+S[(i+1)%20]*f,2.,axis=1,mode='constant'); return np.sqrt(np.maximum([np.interp(q,np.arange(36),V[r]) for r in range(15)],0))
def fixed():                                                                                        # what a string has once and for all (its regulation, the wood, the room) is not the picture: one gain per string, from the whole passage
    E,t=strings(72,103); E=E[:,::10]; P=np.stack([light(u) for u in t[::10]],1)*np.interp(t[::10],T,np.sqrt(np.abs(wid))); return np.sqrt((E**2).mean(1)/np.maximum((P**2).mean(1),1e-7))[:,None]
if __name__=='__main__':
    G=fixed()
    for name,a,b in (('drawn once',75.5,81.5),('slowing down',84,93),('backwards',95,102)):
        E,t=strings(a,b); E=E[:,::10]/G; P=np.stack([light(u) for u in t[::10]],1); n=lambda z: z/np.sqrt((z**2).sum(0)+1e-12); g,p=n(E[1:14]),n(P[1:14]); print(f'{name:13} {a} .. {b} s   correlation of the strings in the WAV with the photograph under the scan: {np.corrcoef(g.ravel(),p.ravel())[0,1]:.2f}')
    E,t=strings(68,104); E=E/G; P=np.stack([light(u) for u in t[::10]],1); w=np.interp(t[::10],T,np.sqrt(np.abs(wid))); fig,ax=plt.subplots(2,1,figsize=(17,7.4),facecolor='#0b0a0c',sharex=True)
    for q,z,n in ((ax[0],P*w,'the photograph: the column of light under the scan (from the engine)'),(ax[1],E,'the sound: how loud each string is in the finished WAV (one fixed gain per string taken out)')): q.imshow((z/np.percentile(z,99.7)).clip(0,1),aspect='auto',cmap='gray',extent=[68,104,14.5,-.5],interpolation='bilinear'); q.set_title(n,color='#ddd',loc='left',fontsize=11); q.set_yticks(range(15)); q.set_yticklabels(['D6','A5','E5','D5','A4','E4','D4','C4','A3','F3','D3','A2','D2','A1','D1'],fontsize=8); q.tick_params(colors='#aaa')
    for q in ax:
        for u,l in ((72,'the hand is drawn'),(82,'the camera walks'),(94,'edge-on: time stands'),(94.2,''),(103.2,'')): q.axvline(u,color='#ffcf8a',lw=.6,alpha=.6); q.text(u+.2,.4,l,color='#ffcf8a',fontsize=8)
    plt.tight_layout(); plt.savefig(R+'/work/sound/look/holo.png',dpi=62,facecolor=fig.get_facecolor())
