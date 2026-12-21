import re, sys, math
rows = []
for line in open(sys.argv[1]):
    m = re.search(r"miss\s+(\d+).*shoot\s+(\d+)%", line)
    if m: rows.append((int(m.group(1)), int(m.group(2))))
near = [s for miss, s in rows if miss <= 30]
far  = [s for miss, s in rows if miss >= 500]
print(f"n={len(rows)}")
print(f"miss <=30 m : n={len(near):3d} mean shoot {sum(near)/max(1,len(near)):.0f}%")
print(f"miss >=500 m: n={len(far):3d} mean shoot {sum(far)/max(1,len(far)):.0f}%")
print(f"false-alarm: shoot>=20% while miss>=500 m: {sum(1 for s in far if s>=20)}/{len(far)}")
