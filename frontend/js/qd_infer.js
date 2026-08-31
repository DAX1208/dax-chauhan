// Reine JS-Inferenz fuer das QuickDraw-CNN (kein Framework noetig).
(function (root) {
  function b64ToBytes(b64) {
    if (typeof atob === 'function') {
      const s = atob(b64); const a = new Int8Array(s.length);
      for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) << 24 >> 24;
      return a;
    }
    return new Int8Array(Buffer.from(b64, 'base64').buffer.slice(0));
  }
  function b64ToF32(b64) {
    let buf;
    if (typeof atob === 'function') {
      const s = atob(b64); buf = new ArrayBuffer(s.length);
      const v = new Uint8Array(buf); for (let i = 0; i < s.length; i++) v[i] = s.charCodeAt(i);
    } else { const nb = Buffer.from(b64, 'base64'); buf = nb.buffer.slice(nb.byteOffset, nb.byteOffset + nb.length); }
    return new Float32Array(buf);
  }
  function loadModel(json) {
    const L = {};
    for (const name of ['c1', 'c2', 'c3', 'd1', 'd2']) {
      const l = json.layers[name];
      const q = b64ToBytes(l.w); const w = new Float32Array(q.length);
      for (let i = 0; i < q.length; i++) w[i] = q[i] * l.scale;
      L[name] = { w, b: b64ToF32(l.b), shape: l.shape };
    }
    // d1relu: ob die Dense-Schicht d1 relu anwendet (der Export ermittelt das
    // gegen m.predict; das geladene .keras rechnet d1 je nach Version linear)
    return { L, cats: json.cats, d1relu: !!json.d1relu, prompts: json.prompts || null };
  }
  function conv(x, dims, ker, ks, bias) {   // 3x3 'same' pad1 stride1 + relu
    const [kh, kw, inC, outC] = ks, H = dims.h, W = dims.w, pad = 1;
    const out = new Float32Array(H * W * outC);
    for (let oy = 0; oy < H; oy++) for (let ox = 0; ox < W; ox++) {
      for (let oc = 0; oc < outC; oc++) {
        let sum = bias[oc];
        for (let ky = 0; ky < kh; ky++) {
          const iy = oy + ky - pad; if (iy < 0 || iy >= H) continue;
          for (let kx = 0; kx < kw; kx++) {
            const ix = ox + kx - pad; if (ix < 0 || ix >= W) continue;
            const xb = (iy * W + ix) * inC, wb = ((ky * kw + kx) * inC) * outC + oc;
            for (let ic = 0; ic < inC; ic++) sum += x[xb + ic] * ker[wb + ic * outC];
          }
        }
        out[(oy * W + ox) * outC + oc] = sum > 0 ? sum : 0;
      }
    }
    return { data: out, dims: { h: H, w: W, c: outC } };
  }
  function pool(x, dims) {                   // max 2x2 stride2 valid
    const H = dims.h, W = dims.w, C = dims.c, OH = H >> 1, OW = W >> 1;
    const out = new Float32Array(OH * OW * C);
    for (let oy = 0; oy < OH; oy++) for (let ox = 0; ox < OW; ox++) for (let c = 0; c < C; c++) {
      let mx = -Infinity;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const v = x[(((oy * 2 + dy) * W) + (ox * 2 + dx)) * C + c]; if (v > mx) mx = v;
      }
      out[(oy * OW + ox) * C + c] = mx;
    }
    return { data: out, dims: { h: OH, w: OW, c: C } };
  }
  function dense(x, w, ws, b, relu) {
    const [inD, outD] = ws, out = new Float32Array(outD);
    for (let o = 0; o < outD; o++) { let s = b[o]; for (let i = 0; i < inD; i++) s += x[i] * w[i * outD + o]; out[o] = relu && s < 0 ? 0 : s; }
    return out;
  }
  function predict(model, input28) {         // input28: Float32Array(784), 0..1
    let t = conv(input28, { h: 28, w: 28, c: 1 }, model.L.c1.w, model.L.c1.shape, model.L.c1.b); t = pool(t.data, t.dims);
    t = conv(t.data, t.dims, model.L.c2.w, model.L.c2.shape, model.L.c2.b); t = pool(t.data, t.dims);
    t = conv(t.data, t.dims, model.L.c3.w, model.L.c3.shape, model.L.c3.b); t = pool(t.data, t.dims);
    let v = dense(t.data, model.L.d1.w, model.L.d1.shape, model.L.d1.b, model.d1relu);
    v = dense(v, model.L.d2.w, model.L.d2.shape, model.L.d2.b, false);
    let mx = -Infinity; for (const z of v) if (z > mx) mx = z;
    let sum = 0; const e = new Array(v.length);
    for (let i = 0; i < v.length; i++) { e[i] = Math.exp(v[i] - mx); sum += e[i]; }
    for (let i = 0; i < e.length; i++) e[i] /= sum;
    return e;
  }
  // wie predict, gibt aber die Zwischen-Aktivierungen fuer die Visualisierung
  // mit zurueck (c1/c2/c3 = Faltungs-Feature-Maps nach relu, d1 = FC-Schicht)
  function forward(model, input28) {
    const c1 = conv(input28, { h: 28, w: 28, c: 1 }, model.L.c1.w, model.L.c1.shape, model.L.c1.b);
    let t = pool(c1.data, c1.dims);
    const c2 = conv(t.data, t.dims, model.L.c2.w, model.L.c2.shape, model.L.c2.b);
    t = pool(c2.data, c2.dims);
    const c3 = conv(t.data, t.dims, model.L.c3.w, model.L.c3.shape, model.L.c3.b);
    t = pool(c3.data, c3.dims);
    const d1 = dense(t.data, model.L.d1.w, model.L.d1.shape, model.L.d1.b, model.d1relu);
    let v = dense(d1, model.L.d2.w, model.L.d2.shape, model.L.d2.b, false);
    let mx = -Infinity; for (const z of v) if (z > mx) mx = z;
    let sum = 0; const e = new Array(v.length);
    for (let i = 0; i < v.length; i++) { e[i] = Math.exp(v[i] - mx); sum += e[i]; }
    for (let i = 0; i < e.length; i++) e[i] /= sum;
    return { probs: e, c1: c1, c2: c2, c3: c3, d1: d1 };
  }
  const api = { loadModel, predict, forward };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.QDNet = api;
})(typeof window !== 'undefined' ? window : globalThis);
