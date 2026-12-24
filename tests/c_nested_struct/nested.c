typedef struct { struct { unsigned short value; } count; float weight; } Mixed;
typedef struct { struct { float value; } left; float right; } Pair;
Mixed half(Mixed m);
Mixed grow(Mixed m) { m.count.value += 2; m.weight += 1; m = half(m); m.weight += 100; return m; }
Pair swap(Pair p) { Pair r; r.left.value = p.right; r.right = p.left.value; return r; }
