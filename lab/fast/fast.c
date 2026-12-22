// The follower's three hot loops in C, for lab runs only: the same double arithmetic in the same order (no fused
// multiply-add), so every result is bit for bit the JavaScript's. Built by mk.sh; used through mkfast.mjs.
#define NAPI_VERSION 8
#include <node_api.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <immintrin.h>
typedef struct { int M; float *C[12], *O[12]; double *ob, *w, *son; } Tab;
static void *arr(napi_env e, napi_value v, size_t *len) { void *d; napi_typedarray_type t; size_t n, off; napi_value ab; napi_get_typedarray_info(e, v, &t, &n, &d, &ab, &off); if (len) *len = n; return d; }
static double num(napi_env e, napi_value v) { double x = 0; napi_get_value_double(e, v, &x); return x; }
static void freeTab(napi_env e, void *p, void *h) { Tab *t = p; for (int q = 0; q < 12; q++) { free(t->C[q]); free(t->O[q]); } free(t->ob); free(t->w); free(t->son); free(t); }
static double *al(int n) { return aligned_alloc(64, ((n + 16) * 8 + 63) / 64 * 64); }
// table(chroma, onset, sound, w, M)
static napi_value table(napi_env e, napi_callback_info i) {
  size_t n = 5; napi_value a[5], r; napi_get_cb_info(e, i, &n, a, 0, 0);
  float *c = arr(e, a[0], 0), *o = arr(e, a[1], 0); unsigned char *s = arr(e, a[2], 0); double *w = arr(e, a[3], 0); int M = (int)num(e, a[4]);
  Tab *t = calloc(1, sizeof(Tab)); t->M = M; t->ob = al(M); t->w = al(M); t->son = al(M);
  for (int q = 0; q < 12; q++) { t->C[q] = (float *)al(M); t->O[q] = (float *)al(M); for (int j = 0; j < M; j++) { t->C[q][j] = c[j * 12 + q]; t->O[q][j] = o[j * 12 + q]; } }
  for (int j = 0; j < M; j++) { double x = 0; for (int q = 0; q < 12; q++) x += o[j * 12 + q]; t->ob[j] = x; t->w[j] = w[j]; t->son[j] = s[j] == 1 ? 1 : 0; }
  napi_create_external(e, t, freeTab, 0, &r); return r;
}
static void costs(const Tab *t, const float *qc, const float *qo, int sa, double sil, int lo, int hi, double *restrict out) {
  const double *restrict ob = t->ob, *restrict w = t->w, *restrict son = t->son;
  if (!sa) { for (int j = lo; j < hi; j++) out[j] = son[j] == 1 ? sil : 0; return; }
  // notes that aren't sounding add exactly 0, so only the others are summed, in the same order, a block of places at a time
  int na = 0, nb = 0, qa[12], qb[12]; double oa = 0; for (int q = 0; q < 12; q++) { if (qc[q] != 0) qa[na++] = q; if (qo[q] != 0) qb[nb++] = q; oa += (double)qo[q]; }
  const int on = oa > 0;
  enum { B = 256 }; double dc[B] __attribute__((aligned(64))), dn[B] __attribute__((aligned(64)));
  for (int s = lo; s < hi; s += B) {
    const int n = hi - s < B ? hi - s : B;
    memset(dc, 0, sizeof dc); memset(dn, 0, sizeof dn);
    for (int k = 0; k < na; k++) { const float *restrict c = t->C[qa[k]] + s; const double a = qc[qa[k]]; for (int j = 0; j < n; j++) dc[j] += a * (double)c[j]; }
    for (int k = 0; k < nb; k++) { const float *restrict c = t->O[qb[k]] + s; const double a = qo[qb[k]]; for (int j = 0; j < n; j++) dn[j] += a * (double)c[j]; }
    const double *restrict obs = ob + s, *restrict ws = w + s, *restrict ss = son + s; double *restrict o = out + s;
#pragma GCC ivdep
    for (int j = 0; j < n; j++) {
      double one = on ? 0.6 : (obs[j] > 0 ? 0.6 : 0.0), od = (on & (obs[j] > 0)) ? 1 - dn[j] : one, c = (1 - ws[j]) * (1 - dc[j]) + ws[j] * od;
      o[j] = ss[j] == 1 ? c : sil;
    }
  }
}
// row(table, qChroma, qOnset, at, sounding, silenceCost, out)
static napi_value row(napi_env e, napi_callback_info i) {
  size_t n = 7; napi_value a[7]; napi_get_cb_info(e, i, &n, a, 0, 0); Tab *t; napi_get_value_external(e, a[0], (void **)&t);
  int at = (int)num(e, a[3]); costs(t, (float *)arr(e, a[1], 0) + at, (float *)arr(e, a[2], 0) + at, num(e, a[4]) == 1, num(e, a[5]), 0, t->M, arr(e, a[6], 0)); return 0;
}
static inline void step(const double *restrict p, const double *restrict pr, double *restrict cur, const int *restrict first, double stay, double s2, double s3, int lo, int hi) {
  int j = lo;
  for (; j < hi && j < 3; j++) { double b = p[j] + stay; if (j - 1 >= first[j] && p[j - 1] < b) b = p[j - 1]; if (j - 2 >= first[j] && p[j - 2] + s2 < b) b = p[j - 2] + s2; if (j - 3 >= first[j] && p[j - 3] + s3 < b) b = p[j - 3] + s3; cur[j] = b + pr[j]; }
  const __m512d S1 = _mm512_set1_pd(stay), S2 = _mm512_set1_pd(s2), S3 = _mm512_set1_pd(s3); const __m256i i0 = _mm256_setr_epi32(0, 1, 2, 3, 4, 5, 6, 7);
  for (; j < hi; j += 8) {
    const __mmask8 in = hi - j >= 8 ? 0xff : (1 << (hi - j)) - 1;
    const __m256i back = _mm256_sub_epi32(_mm256_add_epi32(_mm256_set1_epi32(j), i0), _mm256_maskz_loadu_epi32(in, first + j)); // how far from the section's start
    __m512d b = _mm512_add_pd(_mm512_maskz_loadu_pd(in, p + j), S1), x;
    x = _mm512_maskz_loadu_pd(in, p + j - 1); b = _mm512_mask_mov_pd(b, _mm512_mask_cmp_pd_mask(_mm256_cmpge_epi32_mask(back, _mm256_set1_epi32(1)), x, b, _CMP_LT_OQ), x);
    x = _mm512_add_pd(_mm512_maskz_loadu_pd(in, p + j - 2), S2); b = _mm512_mask_mov_pd(b, _mm512_mask_cmp_pd_mask(_mm256_cmpge_epi32_mask(back, _mm256_set1_epi32(2)), x, b, _CMP_LT_OQ), x);
    x = _mm512_add_pd(_mm512_maskz_loadu_pd(in, p + j - 3), S3); b = _mm512_mask_mov_pd(b, _mm512_mask_cmp_pd_mask(_mm256_cmpge_epi32_mask(back, _mm256_set1_epi32(3)), x, b, _CMP_LT_OQ), x);
    _mm512_mask_storeu_pd(cur + j, in, _mm512_add_pd(b, _mm512_maskz_loadu_pd(in, pr + j)));
  }
}
// dtw(prev, cur, costs, first, stay, skip2, skip3, M)
static napi_value dtw(napi_env e, napi_callback_info i) {
  size_t n = 8; napi_value a[8]; napi_get_cb_info(e, i, &n, a, 0, 0);
  step(arr(e, a[0], 0), arr(e, a[2], 0), arr(e, a[1], 0), arr(e, a[3], 0), num(e, a[4]), num(e, a[5]), num(e, a[6]), 0, (int)num(e, a[7])); return 0;
}
// track(table, D, next, first, chroma, onset, sounding, silenceCost, stay, skip2, skip3, lo, hi, tmp, position) -> best place
static napi_value track(napi_env e, napi_callback_info i) {
  size_t n = 15; napi_value a[15], r; napi_get_cb_info(e, i, &n, a, 0, 0); Tab *t; napi_get_value_external(e, a[0], (void **)&t);
  int lo = (int)num(e, a[11]), hi = (int)num(e, a[12]) + 1, bj = (int)num(e, a[14]); double *tmp = arr(e, a[13], 0), *next = arr(e, a[2], 0);
  costs(t, arr(e, a[4], 0), arr(e, a[5], 0), num(e, a[6]) == 1, num(e, a[7]), lo, hi, tmp);
  step(arr(e, a[1], 0), tmp, next, arr(e, a[3], 0), num(e, a[8]), num(e, a[9]), num(e, a[10]), lo, hi);
  __m512d m = _mm512_set1_pd(INFINITY); int j = lo; for (; j + 8 <= hi; j += 8) m = _mm512_min_pd(m, _mm512_loadu_pd(next + j));
  double best = _mm512_reduce_min_pd(m); for (; j < hi; j++) if (next[j] < best) best = next[j];
  if (best < INFINITY) for (j = lo; j < hi; j++) if (next[j] == best) { bj = j; break; } // the first of the best, as in the JavaScript
  napi_create_int32(e, bj, &r); return r;
}
#define F(name) { napi_value f; napi_create_function(e, #name, NAPI_AUTO_LENGTH, name, 0, &f); napi_set_named_property(e, x, #name, f); }
NAPI_MODULE_INIT() { napi_env e = env; napi_value x = exports; F(table) F(row) F(dtw) F(track) return x; }
