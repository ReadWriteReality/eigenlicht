import json,sys,numpy as np
# the walk: az -> el, d eased between the brief's framings. The eye itself is (0,0,750.7): d 730.7 round (0,0,20), el 0
A=[0,-62,-88,-142]; EL=[0,7,5,9]; DD=[730.7,900,860,820]
azs=[float(a) for a in sys.argv[1].split(',')]; extra=json.loads(sys.argv[2]) if len(sys.argv)>2 else {}
def f(a,Y): return float(np.interp(-a,[-x for x in A],Y))
print(json.dumps([dict(n=('m%05.1f'%-a).replace('.','_'),az=a,el=round(f(a,EL),2),d=round(f(a,DD),1),**extra) for a in azs]))
