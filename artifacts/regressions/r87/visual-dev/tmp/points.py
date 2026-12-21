import json,sys
from collections import Counter,defaultdict
jets=['f16c','f15c','fa18c','f5e','mig29a','su27s']
def data(jet):
 pts,fs=json.load(open('tmp/'+jet+'.json'))[0]
 return {k:(x,y,z) for k,x,y,z in pts}, fs
if __name__=='__main__':
 for jet in sys.argv[1:] or jets:
  pts,fs=data(jet)
  byX=defaultdict(list)
  for i,(x,y,z) in pts.items():
   if x>{'f16c':1.1,'f15c':2,'fa18c':1.5,'f5e':.79,'mig29a':1.75,'su27s':2.15}[jet] and z<1:
    byX[round(x,3)].append((round(y,3),round(z,3),i))
  print(jet,len(byX),'rows',len(sum(byX.values(),[])),'pts')
  print(', '.join(f'{k}: {len(a)}' for k,a in sorted(byX.items(),key=lambda it:-len(it[1]))[:25]))
  for k,a in sorted(byX.items()):
   if len(a)<4 or max(y for y,z,i in a)-min(y for y,z,i in a)<.7:continue
   print(k, " ".join(f'{y},{z}' for y,z,i in sorted(a)[-7:]))
