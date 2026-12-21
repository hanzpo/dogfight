import sys

def cut(path, names):
    s = open(path).read()
    for name in names:
        marker = f'  it("{name}"'
        if marker not in s:
            print(f"  ! not found: {name}")
            continue
        start = s.index(marker)
        head = s.rfind("\n\n", 0, start)
        probe = s[head:start]
        if "*/" in probe:
            head = s.rfind("\n\n", 0, s.rindex("/**", 0, start))
        depth = 0
        i = s.index("{", start)
        while True:
            if s[i] == "{": depth += 1
            elif s[i] == "}": depth -= 1
            if depth == 0: break
            i += 1
        end = s.index("\n", s.index(";", i)) + 1
        s = s[:head + 1] + s[end:]
        print(f"  cut: {name}")
    open(path, "w").write(s)

if __name__ == "__main__":
    cut(sys.argv[1], sys.argv[2:])
