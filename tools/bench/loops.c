#include <dlfcn.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

typedef uint32_t (*kernel)(const uint32_t *, int64_t);

static uint32_t sum(const uint32_t *a, int64_t n) {
    uint32_t s = 0;
    for (int64_t i = 0; i < n; i++) s += a[i];
    return s;
}

static uint32_t parity(const uint32_t *a, int64_t n) {
    uint32_t s = 0;
    for (int64_t i = 0; i < n; i++) s ^= a[i];
    return s;
}

static uint32_t masked(const uint32_t *a, int64_t n) {
    uint32_t s = 0;
    for (int64_t i = 0; i < n; i++) s += a[i] & 0x00ff00ffu;
    return s;
}

static uint32_t weighted(const uint32_t *a, int64_t n) {
    uint32_t s = 0;
    for (int64_t i = 0; i < n; i++) s += a[i] * (uint32_t)i;
    return s;
}

static uint32_t quotient(const uint32_t *a, int64_t n) {
    uint32_t s = 0;
    for (int64_t i = 0; i < n; i++) s += a[i] / 7;
    return s;
}

static uint32_t recurrence(const uint32_t *a, int64_t n) {
    uint32_t s = 0;
    for (int64_t i = 0; i < n; i++) s = (s + a[i]) * 31;
    return s;
}

static int64_t nanos(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return t.tv_sec * INT64_C(1000000000) + t.tv_nsec;
}

int main(int argc, char **argv) {
    if (argc != 3) return 1;
    void *libs[] = {dlopen(argv[1], RTLD_NOW), dlopen(argv[2], RTLD_NOW)};
    if (!libs[0] || !libs[1]) {
        fprintf(stderr, "cannot load shared library %s; check that both Flag libraries exist\n", libs[0] ? argv[2] : argv[1]);
        return 1;
    }
    enum {size = 16384, runs = 501, rounds = 21};
    _Alignas(64) uint32_t a[size + 1];
    uint32_t x = 31;
    for (int i = 0; i <= size; i++) a[i] = x = x * 1664525u + 1013904223u;
    const char *names[] = {"sum", "parity", "masked", "weighted", "quotient", "recurrence"};
    kernel refs[] = {sum, parity, masked, weighted, quotient, recurrence};
    puts("ns/element       base     new   clang");
    for (size_t k = 0; k < sizeof refs / sizeof *refs; k++) {
        kernel f[] = {dlsym(libs[0], names[k]), dlsym(libs[1], names[k]), refs[k]};
        if (!f[0] || !f[1]) return 1;
        for (int n = 0; n < 512; n++) {
            const uint32_t *p = a + size + 1 - n;
            if (f[0](p, n) != f[2](p, n) || f[1](p, n) != f[2](p, n)) {
                fprintf(stderr, "%s does not match the C reference at length %d\n", names[k], n);
                return 1;
            }
        }
        uint32_t expected = f[2](a, size) * runs;
        int64_t times[3][rounds];
        for (int r = 0; r < rounds; r++) {
            for (int j = 0; j < 3; j++) {
                int m = (r + j) % 3;
                uint32_t result = 0;
                int64_t start = nanos();
                for (int i = 0; i < runs; i++) result += f[m](a, size);
                int64_t elapsed = nanos() - start;
                if (result != expected) return 1;
                int i = r;
                while (i > 0 && times[m][i - 1] > elapsed) {
                    times[m][i] = times[m][i - 1];
                    i--;
                }
                times[m][i] = elapsed;
            }
        }
        printf("%-14s", names[k]);
        for (int j = 0; j < 3; j++) printf(" %7.4f", (double)times[j][rounds / 2] / runs / size);
        puts("");
    }
}
