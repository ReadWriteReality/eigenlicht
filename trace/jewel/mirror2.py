import sys; sys.argv=['x']; exec(open('/home/claude/jw/mirror.py').read().split("if __name__")[0])
def at_key(k):
    Mk=np.array(m['ring'][k]).reshape(4,4).T; fo=np.array(m['focus'][k]); caps=np.array([[fo[i],fo[j]] for i,j in [[18,21],[21,24],[27,30],[30,33],[33,35],[9,12],[12,15],[46,49]]]); c=Mk[:3,:3]@PC+Mk[:3,3]; return Mk,caps,c
rows=[]
for az in (0,12,28,45):
    ims=[]
    for k in range(0,24,3):
        Mk,caps,c=at_key(k); CAPS=caps; i=view(az,4,160,7.5,tuple(c+np.array([-1.5,0,0])),W=200,H=250,ss=2,Mx=Mk); cv2.putText(i,f'key {k} az {az}  z.z {Mk[2,2]:.2f}',(4,12),0,.35,(120,220,255),1,cv2.LINE_AA); ims.append(i)
    rows.append(np.hstack(ims))
cv2.imwrite('/home/claude/jw/mirror2.png',np.vstack(rows))
