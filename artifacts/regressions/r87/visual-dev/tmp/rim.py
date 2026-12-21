from points import *
cuts={
 'f16c': [('Flaperon',(1.67,2.71,-.028),(4.512,3.02,-.062))],
 'f15c': [('Flap',(2.16,4.28,-.013),(3.98,4.67284,-.117)),('Aileron',(3.98,4.67284,-.117),(5.82,5.07,-.238))],
 'f5e': [('Flap',(1.14,2.5735,.06),(2.189,2.6695,.06))],
 'mig29a': [('Flap',(2.16,3.44225,-.023),(4.08,4.09475,-.091)),('Aileron',(4.08,4.09475,-.091),(5.54,4.59352,-.129))],
 'su27s': [('Flaperon',(3.03,4.08,.296),(7.05,5.76,-.014))],
}
for jet,items in cuts.items():
 pts,fs=data(jet)
 print(jet)
 for name,(a,b,c),(d,e,f) in items:
  ff=[]
  for face in fs:
   x,y,z=[sum(pts[i][k] for i in face)/len(face)for k in range(3)]
   if a<=x<=d and y>=b+(e-b)*(x-a)/(d-a) and abs(z-c)<.55 and y<b+2.6 and all(abs(pts[i][2])<.78 for i in face):ff.append(face)
  ec=Counter(tuple(sorted([i,F[k-1]])) for F in ff for k,i in enumerate(F))
  rim={i for E,n in ec.items() if n==1 for i in E}
  diffs={i:min(abs(x-a),abs(x-d),abs(y-b-(e-b)*(x-a)/(d-a))) for i in rim for x,y,z in [pts[i]]}
  print(name,len(ff),len(rim),'Max errors',round(max(diffs.values()),5),':',' '.join(f'{i}:{pts[i][0]},{pts[i][1]}' for i,j in diffs.items()if j>.005)[:540])
