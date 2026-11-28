// Kepala, kaki, dan tema yang sama di setiap halaman.

// σ sebagai 160 batang: satu batang per elemen GF(16), tinggi = nilainya (0..15).
export function batang(sig) {
  let h = '';
  for (let i = 0; i < 160; i++) {
    const v = (sig[i >> 1] >> ((i & 1) * 4)) & 15;
    h += `<i style="--h:${8 + v * 6}%;--n:${i}"></i>`;
  }
  return h;
}
export const NAMA = 'Segel';
const BERANDA = new URL('../', import.meta.url);
const TAUTAN = [['tandatangani/', 'Tanda tangani'], ['verifikasi/', 'Periksa'], ['cara-kerja/', 'Cara kerja'], ['about/', 'Tentang']];

export const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" style="fill:oklch(47% 0.165 22)"/><circle cx="16" cy="16" r="8.6" fill="none" style="stroke:#fff" stroke-width="1.5" stroke-dasharray="2.1 1.7"/><circle cx="16" cy="16" r="4.3" style="fill:#fff"/></svg>`;

// Tanda hasil di kartu Periksa. Utuh: lingkaran merah lak dengan centang. Retak: cincin dengan silang.
export const cap = (kelas = '') => kelas === 'retak'
  ? '<svg class="cap retak" viewBox="0 0 64 64" aria-hidden="true"><circle class="cincin" cx="32" cy="32" r="27"/><path class="silang" d="M23 23l18 18M41 23L23 41"/></svg>'
  : '<svg class="cap" viewBox="0 0 64 64" aria-hidden="true"><circle class="lilin" cx="32" cy="32" r="28"/><path class="centang" d="M21 32.5l7.5 7.5L44 24.5"/></svg>';

const ikonTerang = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const ikonGelap = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

function simpanTema(t) { try { localStorage.setItem('segel-tema', t); } catch {} }
function bacaTema() { try { return localStorage.getItem('segel-tema'); } catch { return null; } }
function pasangTema(t) {
  document.documentElement.classList.toggle('gelap', t === 'gelap');
  document.querySelectorAll('.tema button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tema === t)));
}

// Segel bisa dipasang sebagai aplikasi (PWA) supaya muncul di menu Bagikan HP: lihat manifest.webmanifest dan sw.js.
// Tautan manifest ada di <head> tiap halaman; di sini hanya mendaftarkan service worker.
function pasangAplikasi() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register(new URL('../sw.js', import.meta.url), { scope: new URL('../', import.meta.url).pathname }).catch(() => {});
}

export function pasangShell() {
  pasangAplikasi();
  const kini = location.pathname.replace(/\/index\.html$/, '/');
  const tautan = ([rute, nama]) => {
    const { pathname } = new URL(rute, BERANDA);
    return `<a href="${pathname}"${kini === pathname ? ' aria-current="page"' : ''}>${nama}</a>`;
  };
  const semuaItem = [['', 'Beranda'], ...TAUTAN];
  const menu = TAUTAN.map(tautan).join('');
  const semua = semuaItem.map(tautan).join('');
  document.body.insertAdjacentHTML('afterbegin', `
    <header class="kepala"><div class="wadah">
      <a href="${BERANDA.pathname}" class="logo" aria-label="${NAMA}, ke beranda">${LOGO}${NAMA}</a>
      <nav class="menu" aria-label="Menu utama">${menu}</nav>
      <div class="tema" role="group" aria-label="Tema"><button data-tema="terang" aria-label="Tema terang">${ikonTerang}</button><button data-tema="gelap" aria-label="Tema gelap">${ikonGelap}</button></div>
      <button class="tombol-menu" type="button" aria-label="Buka menu" aria-expanded="false" aria-controls="laci-menu"><span></span><span></span></button>
    </div></header>
    <div class="laci-latar" aria-hidden="true"></div>
    <nav class="laci-menu" id="laci-menu" aria-label="Menu" inert><div class="wadah">
      ${semua}
    </div></nav>`);
  document.body.insertAdjacentHTML('beforeend', `
    <footer class="kaki"><div class="wadah">
      <p><b>Segel</b>, prototipe tanda tangan dokumen dengan UOV.<br>Tugas Pemodelan Matematika, Kelompok 3B, Departemen Matematika FMIPA UI, 2026.</p>
      <nav aria-label="Navigasi kaki halaman">${semua}</nav>
    </div></footer>`);

  // Lewati ke konten.
  const utama = document.querySelector('main');
  if (utama) { utama.id ||= 'isi'; document.body.insertAdjacentHTML('afterbegin', '<a class="lompat" href="#isi">Lewati ke konten</a>'); }

  pasangTema(bacaTema() || (matchMedia('(prefers-color-scheme: dark)').matches ? 'gelap' : 'terang'));
  document.querySelectorAll('.tema button').forEach(b => b.onclick = () => { pasangTema(b.dataset.tema); simpanTema(b.dataset.tema); });
  const kepala = document.querySelector('.kepala'), cek = () => kepala.classList.toggle('bergulir', scrollY > 4);
  addEventListener('scroll', cek, { passive: true }); cek();
  // Cegah pinch-zoom di Safari iOS dan Ctrl/Cmd+scroll/keyboard zoom.
  addEventListener('gesturestart', e => e.preventDefault());
  addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].includes(e.key)) e.preventDefault(); });
  // Drawer menu ponsel: buka/tutup dari tombol kepala, latar redup, atau tombol Escape.
  const tombolMenu = document.querySelector('.tombol-menu');
  const laciMenu = document.querySelector('.laci-menu');
  const laciLatar = document.querySelector('.laci-latar');
  if (tombolMenu && laciMenu && laciLatar) {
    const aturMenu = buka => {
      document.body.classList.toggle('menu-buka', buka);
      tombolMenu.setAttribute('aria-expanded', String(buka));
      tombolMenu.setAttribute('aria-label', buka ? 'Tutup menu' : 'Buka menu');
      laciMenu.inert = !buka;
    };
    tombolMenu.onclick = () => aturMenu(!document.body.classList.contains('menu-buka'));
    laciLatar.onclick = () => aturMenu(false);
    addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('menu-buka')) { aturMenu(false); tombolMenu.focus(); } });
    matchMedia('(min-width: 641px)').addEventListener('change', e => { if (e.matches) aturMenu(false); });
  }
}

// Utilitas kecil yang dipakai halaman aplikasi.
export const ukuran = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1).replace('.', ',') + ' KB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB';
export const waktuLokal = (d, bulan = 'long') => new Date(d).toLocaleString('id-ID', {
  day: 'numeric', month: bulan, year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
});
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function unduh(nama, isi, tipe = 'application/octet-stream') {
  const u = URL.createObjectURL(new Blob([isi], { type: tipe })), a = document.createElement('a');
  a.href = u; a.download = nama; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000);
}
// QR hitam di atas putih dengan zona tenang 4 modul, siap dicetak atau ditempel.
export async function qrPng(teks, sel = 8, tepi = 4) {
  const q = qrcode(0, 'L'); q.addData(teks); q.make();
  const n = q.getModuleCount(), w = (n + tepi * 2) * sel, c = document.createElement('canvas');
  c.width = c.height = w;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, w); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + tepi) * sel, (y + tepi) * sel, sel, sel);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

export const ekstensi = nama => (nama.split('.').pop() || 'file').slice(0, 4);
// Zona jatuh: klik atau seret berkas. cb(file) dipanggil saat berkas dipilih.
export function zonaJatuh(el, cb) {
  const input = el.querySelector('input');
  input.onchange = () => input.files[0] && cb(input.files[0]);
  el.ondragover = e => { e.preventDefault(); el.classList.add('di-atas'); };
  el.ondragleave = () => el.classList.remove('di-atas');
  el.ondrop = e => { e.preventDefault(); el.classList.remove('di-atas'); e.dataTransfer.files[0] && cb(e.dataTransfer.files[0]); };
}
