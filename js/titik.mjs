// Cap segel dari ~2000 titik halftone (default) atau karakter ASCII ({ ascii: true }) di kanvas.
// Ukuran titik / karakter tiap sel dipilih dari satu elemen GF(16) dari σ (0..15), jadi polanya berbeda untuk setiap tanda tangan.
// Kondisi: 'proses' (redup berdenyut), 'utuh' (terbang masuk, lalu satu pita cahaya menyapu),
// 'retak' (pecah menjadi beberapa keping dari satu titik benturan; di mode ASCII cahaya merah bocor dari retakan).
export function segelTitik(kanvas, { ascii = false } = {}) {
  const ctx = kanvas.getContext('2d');
  const diam = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let S = 8.5; // jarak grid titik, px (sedikit lebih renggang di layar sempit)
  let W = 0, H = 0, R = 0, cx = 0, cy = 0, titik = [], nilai = new Uint8Array(160), kondisi = 'proses';
  let tAtur = performance.now(), tetikus = { x: -1e4, y: -1e4 }, terlihat = true, raf = 0, t0 = performance.now();

  const garis = (pts) => pts.map(([x, y]) => [cx + x * R, cy + y * R]);
  function jarak(px, py, pts) {
    let m = Infinity, sisi = 1;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
      const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
      if (d < m) { m = d; sisi = Math.sign(dx * (py - ay) - dy * (px - ax)) || 1; }
    }
    return [m, sisi];
  }

  function bangun() {
    const lama = titik; titik = [];
    const centang = garis([[-0.25, 0.01], [-0.07, 0.19], [0.27, -0.17]]);
    // Retakan: beberapa garis bergerigi memancar dari satu titik benturan, membagi cap menjadi keping.
    const ix = cx - R * 0.12, iy = cy - R * 0.05, SUDUT = [-1.75, -0.35, 0.85, 2.2, 3.55];
    const sinar = SUDUT.map((a, i) => { const pts = [[ix, iy]];
      for (let j = 1; j <= 6; j++) { const d = R * 1.4 * j / 6, z = (j % 2 ? 1 : -1) * R * 0.03 * (1 + i % 2); pts.push([ix + Math.cos(a) * d - Math.sin(a) * z, iy + Math.sin(a) * d + Math.cos(a) * z]); }
      return pts; });
    let k = 0;
    for (let y = cy - R * 1.08; y <= cy + R * 1.08; y += S) for (let x = cx - R * 1.08; x <= cx + R * 1.08; x += S) {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), rel = d / R;
      if (d > R * (1 + 0.045 * Math.cos(16 * Math.atan2(dy, dx)))) continue; // tepi lilin bergelombang
      if (rel > 0.6 && rel < 0.675) continue;                                 // cincin
      if (jarak(x, y, centang)[0] < R * 0.07) continue;                       // centang terukir
      let dr = Infinity, arah = 0;
      SUDUT.forEach((a, i) => { const d = jarak(x, y, sinar[i])[0]; if (d < dr) { dr = d; arah = a; } });
      // Keping: sektor sudut di sekitar titik benturan. Tiap keping bergeser keluar dan sedikit berputar.
      let a = Math.atan2(y - iy, x - ix); while (a < SUDUT[0]) a += 6.283;
      let kp = 0; while (kp < SUDUT.length - 1 && a >= SUDUT[kp + 1]) kp++;
      const tengah = (SUDUT[kp] + (SUDUT[kp + 1] ?? SUDUT[0] + 6.283)) / 2, putar = (kp % 2 ? 1 : -1) * 0.035, geser = R * (0.06 + 0.02 * (kp % 3));
      const rx = ix + Math.cos(putar) * (x - ix) - Math.sin(putar) * (y - iy) + Math.cos(tengah) * geser;
      const ry = iy + Math.sin(putar) * (x - ix) + Math.cos(putar) * (y - iy) + Math.sin(tengah) * geser;
      const kar = ['-', String.fromCharCode(92), '|', '/'][Math.round(((arah % Math.PI) + Math.PI) % Math.PI / (Math.PI / 4)) % 4];
      const p = lama[k];
      titik.push({ hx: x, hy: y, x: p ? p.x : x, y: p ? p.y : y, a: p ? p.a : 0, r: p ? p.r : 0, k, rx, ry, kar, celah: dr < S * 1.6, garis: dr < S * 0.55, fase: Math.random() * 6.283, rel });
      k++;
    }
  }

  function ukur() {
    const kotak = kanvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    W = kotak.width; H = kotak.height;
    S = ascii ? (W < 460 ? 10 : 8.5) : Math.max(5.5, Math.min(8.5, W / 48));
    kanvas.width = Math.round(W * dpr); kanvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = Math.min(W, H) * 0.4; cx = W / 2; cy = H / 2;
    bangun();
  }

  function tebar() { for (const p of titik) { const a = Math.random() * 6.283, d = R * (1.2 + Math.random() * 1.6); p.x = cx + Math.cos(a) * d; p.y = cy + Math.sin(a) * d; p.a = 0; } }

  function mulai() { if (!raf && terlihat && !document.hidden) { gambar.lalu = undefined; raf = requestAnimationFrame(gambar); } }
  function hentikan() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

  function gambar(now) {
    raf = 0;
    if (!terlihat || document.hidden) return;
    // Laju berbasis waktu: kalau bingkai jarang (laptop lambat, tab di latar), titik tetap sampai di tempatnya.
    const t = (now - t0) / 1000, dt = Math.min(1, (now - (gambar.lalu ?? now)) / 1000) || 1 / 60;
    gambar.lalu = now;
    const laju = diam ? 1 : 1 - Math.pow(0.88, dt * 60);
    const adaTetikus = tetikus.x > -1e3;
    ctx.clearRect(0, 0, W, H);
    // Warna titik diambil dari CSS (color dan --titik-retak) supaya ikut tema terang dan gelap.
    const gaya = getComputedStyle(kanvas);
    if (ascii) { ctx.font = `500 ${Math.round(S * 1.2)}px "IBM Plex Mono", ui-monospace, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; }
    const merah = gaya.color, s = (now - tAtur) / 1000;
    ctx.fillStyle = kondisi === 'retak' ? (gaya.getPropertyValue('--titik-retak').trim() || gaya.color) : gaya.color;
    for (const p of titik) {
      const v = nilai[p.k % 160] / 15;
      let tx = p.hx, ty = p.hy, ta, tr;
      if (kondisi === 'proses') { ta = 0.16 + 0.1 * Math.sin(t * 3 + p.fase); tr = 1.3; }
      else if (kondisi === 'redup') { ta = 0.32; tr = 1.8; } // menunggu dokumen: bayangan cap
      else if (kondisi === 'retak') {
        if (!p.celah) { tx = p.rx; ty = p.ry; }
        ta = p.celah ? 0 : (ascii ? 0.55 + v * 0.4 : 0.38 + v * 0.38); tr = 0.7 + v * S * 0.3;
      } else { ta = (ascii ? 0.3 + v * 0.7 : 0.45 + v * 0.55) - Math.max(0, p.rel - 0.9) * 2; tr = 0.7 + v * S * 0.36; }
      if (adaTetikus) {
        const mx = p.x - tetikus.x, my = p.y - tetikus.y, md = Math.hypot(mx, my);
        if (md < 80 && md > 0.01) { const dorong = (80 - md) * 0.35; tx += mx / md * dorong; ty += my / md * dorong; }
      }
      p.x += (tx - p.x) * laju; p.y += (ty - p.y) * laju; p.a += (ta - p.a) * laju; p.r += (tr - p.r) * laju;
      // Cahaya merah dari retakan (mode ASCII): terang sesaat, lalu meredup menjadi garis tipis yang berkedip.
      if (ascii && kondisi === 'retak' && p.garis) {
        ctx.globalAlpha = Math.min(1, (diam ? 0.4 : 0.4 + 0.6 * Math.exp(-s * 1.2)) + 0.08 * Math.sin(t * 9 + p.fase));
        const f = ctx.fillStyle; ctx.fillStyle = merah; ctx.fillText(p.kar, p.x, p.y); ctx.fillStyle = f; continue;
      }
      if (p.a < 0.01 || p.r < 0.2) continue;
      ctx.globalAlpha = Math.min(1, p.a * (0.9 + 0.1 * Math.sin(t * 1.4 + p.fase)));
      const ch = ascii ? (kondisi === 'proses' || kondisi === 'redup' ? '·' : '.:-=+*#%@'[Math.round(v * 8)]) : '';
      if (ascii) ctx.fillText(ch, p.x, p.y);
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); }
      // Sah: satu pita cahaya putih menyapu diagonal setelah elemen mendarat.
      if (kondisi === 'utuh' && !diam) {
        const u = ((p.hx - cx) + (p.hy - cy)) / (2 * R), kuat = Math.max(0, 1 - Math.abs(u - (-1.3 + (s - 1.1) * 1.5)) / 0.14);
        if (kuat > 0.02) {
          const f = ctx.fillStyle; ctx.fillStyle = '#fff'; ctx.globalAlpha = kuat * 0.9;
          if (ascii) ctx.fillText(ch, p.x, p.y);
          else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); }
          ctx.fillStyle = f;
        }
      }
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(gambar);
  }

  new ResizeObserver(ukur).observe(kanvas);
  new IntersectionObserver(([e]) => { terlihat = e.isIntersecting; if (terlihat) mulai(); else hentikan(); }).observe(kanvas);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hentikan(); else mulai(); });
  const wadah = kanvas.parentElement;
  wadah.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const k = kanvas.getBoundingClientRect();
    tetikus = { x: e.clientX - k.left, y: e.clientY - k.top };
  });
  wadah.addEventListener('pointerleave', () => { tetikus = { x: -1e4, y: -1e4 }; });
  ukur(); mulai();

  return {
    atur(sig, k) {
      if (sig) for (let i = 0; i < 160; i++) nilai[i] = (sig[i >> 1] >> ((i & 1) * 4)) & 15;
      if (k === 'utuh' && sig && !diam) tebar();
      kondisi = k; tAtur = performance.now();
      mulai();
    },
  };
}
