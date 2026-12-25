# peek.py out cols name...: a contact sheet of film stills (picture part only)
import sys; from PIL import Image
o,cols=sys.argv[1],int(sys.argv[2]); ims=[Image.open(f'film/still_{float(t):05.1f}.png').convert('RGB') for t in sys.argv[3:]]
w,h=ims[0].size; top=round(h*.066/2)*2; H=round(w*1.25); ims=[i.crop((0,top,w,top+H)) for i in ims]; rows=-(-len(ims)//cols)
s=Image.new('RGB',(w*cols,H*rows))
for i,m in enumerate(ims): s.paste(m,((i%cols)*w,(i//cols)*H))
s.save(o); print(s.size)
