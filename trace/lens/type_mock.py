import sys; sys.path.insert(0,'/home/claude/eigen/trace/lens')
from curves import *; from PIL import Image, ImageDraw, ImageFont
s=load('a_hero'); p=s['p']; LM='/usr/share/texmf/fonts/opentype/public/lm/'
F={'LM Roman 10':LM+'lmroman10-regular.otf','LM Roman 8':LM+'lmroman8-regular.otf','LM Roman 17':LM+'lmroman17-regular.otf','Inter Light':'/usr/share/fonts/opentype/inter/Inter-Light.otf','Cardo':None,'Gyre Pagella':'/usr/share/texmf/fonts/opentype/public/tex-gyre/texgyrepagella-regular.otf'}
import subprocess; F['Cardo']=subprocess.run(['fc-match','-f','%{file}','Cardo'],capture_output=True,text=True).stdout
cx,cy=320,222; W,H=540,675; outs=[]
for name,f in F.items():
    q=H/4.6; im=Image.new('RGB',(W,H)); dr=ImageDraw.Draw(im); fs=q*0.088; ft=ImageFont.truetype(f,int(round(fs)))
    for dy in range(-3,4):
        for dx in range(-3,4):
            v=p[cy+dy,cx+dx]; x0=W/2+(dx-.5)*q; y0=H/2+(dy-.5)*q; c=np.clip(hp(v[None],film,.12)[0],0,1); e=(srgb(c)*255).round().astype(int); dr.rectangle([x0,y0,x0+q,y0+q],fill=tuple(int(k) for k in e))
            L=lum(c); t=c*.42 if L>.2 else c+np.array([1,.86,.72])*(.05+.35*min(L/.2,1)**.5*.4); te=tuple(int(k) for k in (srgb(t)*255).round())
            for k in range(3): dr.text((x0+q*(k+.5)/3,y0+q/2),f'{v[k]:.3f}',font=ft,fill=te,anchor='mm')
    dr.text((8,6),name,fill=(120,220,255)); outs.append(np.array(im))
Image.fromarray(np.vstack([np.hstack(outs[:3]),np.hstack(outs[3:])])).save('shots/lens_type_mock.png')
