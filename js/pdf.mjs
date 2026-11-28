// PDF bertanda tangan: logo dan keterangan ringkas disematkan di margin bawah halaman terakhir,
// QR ditaruh di ruang tanda tangan atau di kanan footer, lalu bukti UOV (manifest, σ, kunci publik)
// ditempel sebagai pembaruan inkremental PDF yang sah.
//
// Yang ditandatangani: SHA-256 seluruh byte PDF sebelum pembaruan bukti. Penampil PDF membaca
// pembaruan itu sebagai objek biasa, jadi berkas tetap terbuka normal. Menyunting PDF lalu
// menyimpannya (menulis ulang atau menambah pembaruan) membuat verifikasi gagal.
// Butuh PDFLib global (pdf-lib dari cdnjs) dan fontkit global untuk font Plus Jakarta Sans.
import { sha256, signManifest, manifestBaru, b64, unb64 } from './protocol.mjs';

const PENANDA = '\n%SEGEL-BUKTI-v1\n';
const POLA_QR = /\/verifikasi\/#(?:[^"'<>()\s]*&)?a=([A-Za-z0-9_-]{22})&k=([A-Za-z0-9_-]{22})/;
const latin1 = new TextDecoder('latin1'), enc = new TextEncoder();

export const apakahPdf = (nama, bytes) => /\.pdf$/i.test(nama) || latin1.decode(bytes.subarray(0, 5)) === '%PDF-';

// Teks untuk font standar PDF (WinAnsi): huruf di luar itu diganti agar tidak gagal.
const aman = s => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '?');

let cachePjs = null;
async function muatPjs() {
  if (cachePjs) return cachePjs;
  const uReg = new URL('../font/PlusJakartaSans-Regular.ttf', import.meta.url);
  const uBold = new URL('../font/PlusJakartaSans-Bold.ttf', import.meta.url);
  if (uReg.protocol === 'file:') {
    const fs = await import('node:fs/promises');
    const [reg, bold] = await Promise.all([fs.readFile(uReg), fs.readFile(uBold)]);
    return (cachePjs = { reg: new Uint8Array(reg), bold: new Uint8Array(bold) });
  }
  const [r1, r2] = await Promise.all([fetch(uReg), fetch(uBold)]);
  if (!r1.ok || !r2.ok) throw Error('Gagal memuat font Plus Jakarta Sans.');
  return (cachePjs = { reg: new Uint8Array(await r1.arrayBuffer()), bold: new Uint8Array(await r2.arrayBuffer()) });
}

function apakahDominanTimes(pdf, hal, PDFName, PDFDict) {
  let nTimes = 0, nLain = 0;
  const ukur = nama => {
    if (!nama || /Symbol|ZapfDingbats|CMMI|CMSY|CMEX/i.test(nama)) return;
    if (/TimesNewRoman|Times-Roman|Times-Bold|Times-Italic|TimesRoman|NimbusRom/i.test(nama)) nTimes++;
    else nLain++;
  };
  const resFonts = hal.node.Resources()?.lookupMaybe(PDFName.of('Font'), PDFDict);
  if (resFonts) {
    for (const [, val] of resFonts.entries()) {
      const fd = pdf.context.lookupMaybe(val, PDFDict);
      if (fd) ukur(String(fd.get(PDFName.of('BaseFont')) || ''));
    }
  }
  if (nTimes === 0 && nLain === 0) {
    for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
      if (obj instanceof PDFDict && obj.get(PDFName.of('Type')) === PDFName.of('Font')) {
        ukur(String(obj.get(PDFName.of('BaseFont')) || ''));
      }
    }
  }
  return nTimes > 0 && nTimes >= nLain;
}

function gambarLogoSegel(hal, lx, ly, s, rgb) {
  const kotak = 'M9 0 H23 A9 9 0 0 1 32 9 V23 A9 9 0 0 1 23 32 H9 A9 9 0 0 1 0 23 V9 A9 9 0 0 1 9 0 Z';
  hal.drawSvgPath(kotak, { x: lx, y: ly + s, scale: s / 32, color: rgb(0.64, 0.19, 0.17) });
  const cx = lx + s / 2, cy = ly + s / 2, rad = 8.6 * (s / 32), tebalGaris = 1.5 * (s / 32);
  hal.drawCircle({ x: cx, y: cy, size: 4.3 * (s / 32), color: rgb(1, 1, 1) });
  for (let d = 0; d < 14; d++) {
    const a0 = (d * 2 * Math.PI) / 14, a1 = a0 + 0.55 * (2 * Math.PI / 14);
    hal.drawLine({
      start: { x: cx + rad * Math.cos(a0), y: cy + rad * Math.sin(a0) },
      end: { x: cx + rad * Math.cos(a1), y: cy + rad * Math.sin(a1) },
      thickness: tebalGaris, color: rgb(1, 1, 1),
    });
  }
}

function gambarKotakQR(pdf, hal, qr, qx, qy, s, PDFName, PDFArray, PDFString, rgb) {
  const n = qr.q.getModuleCount(), sel = s / n;
  hal.drawRectangle({ x: qx - 2, y: qy - 2, width: s + 4, height: s + 4, color: rgb(1, 1, 1) });
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.q.isDark(r, c))
    hal.drawRectangle({ x: qx + c * sel, y: qy + (n - 1 - r) * sel, width: sel * 1.02, height: sel * 1.02, color: rgb(0, 0, 0) });
  const tautan = pdf.context.register(pdf.context.obj({
    Type: 'Annot', Subtype: 'Link', Rect: [qx, qy, qx + s, qy + s], Border: [0, 0, 0],
    A: { Type: 'Action', S: 'URI', URI: PDFString.of(qr.tautan) },
  }));
  const annots = hal.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  if (annots) annots.push(tautan);
  else hal.node.set(PDFName.of('Annots'), pdf.context.obj([tautan]));
}

// qr: { q: objek qrcode-generator, tautan, letak?: { hal, rx, ry, s } }.
// QR hanya memuat ID arsip dan kunci dokumen (bukan σ), jadi bisa digambar sebelum hash dihitung.
async function sematkanCap(bytes, asalSitus, qr) {
  const { PDFDocument, StandardFonts, rgb, PDFName, PDFDict, PDFArray, PDFString } = PDFLib;
  let pdf;
  try { pdf = await PDFDocument.load(bytes); }
  catch { throw Error('PDF ini tidak bisa dibaca, mungkin terkunci kata sandi atau rusak.'); }
  const akhir = pdf.getPage(pdf.getPageCount() - 1);
  const box = akhir.getCropBox();
  const sudut = (akhir.getRotation().angle % 360 + 360) % 360;
  // Taruh sebagai footer ringkas di margin bawah halaman terakhir; hanya tambah halaman baru bila halaman diputar atau terlalu kecil.
  const buatBaru = sudut !== 0 || box.width < 400 || box.height < 400;
  const hal = buatBaru ? pdf.addPage([Math.max(box.width, 420), Math.max(box.height, 420)]) : akhir;
  const { x: bx, y: by, width, height } = hal.getCropBox();

  let biasa, tebal, sz1, sz2;
  if (apakahDominanTimes(pdf, akhir, PDFName, PDFDict)) {
    tebal = await pdf.embedFont(StandardFonts.TimesRomanBold);
    biasa = await pdf.embedFont(StandardFonts.TimesRoman);
    sz1 = 9.8; sz2 = 8.8;
  } else if (typeof globalThis.fontkit !== 'undefined') {
    pdf.registerFontkit(globalThis.fontkit);
    const pjs = await muatPjs();
    tebal = await pdf.embedFont(pjs.bold, { subset: true });
    biasa = await pdf.embedFont(pjs.reg, { subset: true });
    sz1 = 9.0; sz2 = 8.1;
  } else {
    tebal = await pdf.embedFont(StandardFonts.HelveticaBold);
    biasa = await pdf.embedFont(StandardFonts.Helvetica);
    sz1 = 9.2; sz2 = 8.3;
  }

  const merah = rgb(0.56, 0.16, 0.14), abu = rgb(0.35, 0.3, 0.28);
  const fx = bx + 56, fy = buatBaru ? by + height - 96 : by + 18;
  gambarLogoSegel(hal, fx, fy + 1, 24, rgb);
  const gx = fx + 24 + 8;
  hal.drawRectangle({ x: gx, y: fy + 1, width: 1.3, height: 24, color: merah });
  const tx = gx + 8;

  let qxFooter = null;
  if (qr) {
    if (qr.letak && Number.isInteger(qr.letak.hal) && qr.letak.hal >= 0 && qr.letak.hal < pdf.getPageCount()) {
      const halQR = pdf.getPage(qr.letak.hal), bQR = halQR.getCropBox(), sQR = qr.letak.s || 48;
      const qx = bQR.x + Math.max(8, Math.min(bQR.width - sQR - 8, qr.letak.rx * bQR.width));
      const qy = bQR.y + Math.max(8, Math.min(bQR.height - sQR - 8, qr.letak.ry * bQR.height));
      gambarKotakQR(pdf, halQR, qr, qx, qy, sQR, PDFName, PDFArray, PDFString, rgb);
    } else {
      const sQR = 42;
      qxFooter = bx + width - 56 - sQR;
      gambarKotakQR(pdf, hal, qr, qxFooter, Math.max(by + 10, fy - 8), sQR, PDFName, PDFArray, PDFString, rgb);
    }
  }

  const maxW = Math.max(160, (qxFooter !== null ? qxFooter - 12 : bx + width - 56) - tx);
  hal.drawText('Ditandatangani secara elektronik dengan Segel (UOV).', { x: tx, y: fy + 14.5, size: sz1, font: tebal, color: merah, maxWidth: maxW });
  const ket = qr
    ? 'Klik atau pindai kode QR untuk memeriksa keaslian dan keutuhan dokumen.'
    : aman(`Buka berkas ini di ${asalSitus}/verifikasi/ untuk memeriksa keaslian dan keutuhan dokumen.`);
  hal.drawText(ket, { x: tx, y: fy + 3.5, size: sz2, font: biasa, color: abu, maxWidth: maxW, lineHeight: 11 });
  return pdf.save({ useObjectStreams: false });
}

function trailer(dasar) {
  const ekor = latin1.decode(dasar.subarray(Math.max(0, dasar.length - 4096)));
  const sx = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(ekor);
  const tr = ekor.lastIndexOf('trailer');
  const dict = tr >= 0 ? ekor.slice(tr) : '';
  const size = /\/Size\s+(\d+)/.exec(dict), root = /\/Root\s+(\d+\s+\d+\s+R)/.exec(dict);
  if (!sx || !size || !root) throw Error('Struktur PDF tidak dikenali.');
  return { prev: +sx[1], size: +size[1], root: root[1] };
}

// penanda: hasil identitasBaru (nama, NIK tersamar, bukti NIK). k: kunci acak dokumen untuk mengenkripsi identitas dan nama file di manifest.
export async function tandatanganiPdf(bytes, nama, penanda, kunci, k, asalSitus, qr = null) {
  if (latin1.decode(bytes).includes(PENANDA.trim())) throw Error('PDF ini sudah disegel. Segel berkas aslinya, bukan hasilnya.');
  const waktu = new Date();
  const dasar = await sematkanCap(bytes, asalSitus, qr);
  const manifest = await manifestBaru({ nama, penanda, k, size: dasar.length, sha: await sha256(dasar), waktu, publicKey: kunci.publicKey, profil: 'pdf-v1' });
  const bukti = { ...await signManifest(manifest, kunci), k };

  const { prev, size, root } = trailer(dasar);
  const isi = b64(enc.encode(JSON.stringify(bukti)));
  const kepala = PENANDA, offObj = dasar.length + kepala.length;
  const obj = `${size} 0 obj\n<< /Type /SegelBukti /Length ${isi.length} >>\nstream\n${isi}\nendstream\nendobj\n`;
  const offXref = offObj + obj.length;
  const ekor = `xref\n0 1\n0000000000 65535 f \n${size} 1\n${String(offObj).padStart(10, '0')} 00000 n \ntrailer\n<< /Size ${size + 1} /Root ${root} /Prev ${prev} >>\nstartxref\n${offXref}\n%%EOF\n`;
  const tambahan = enc.encode(kepala + obj + ekor);
  const hasil = new Uint8Array(dasar.length + tambahan.length);
  hasil.set(dasar); hasil.set(tambahan, dasar.length);
  return { hasil, bukti };
}

// null jika PDF tidak membawa bukti Segel. isiCocok: byte sebelum bukti sama persis dengan yang ditandatangani,
// dan tidak ada pembaruan lain yang ditempel sesudah bukti.
export async function bacaPdf(bytes) {
  const teks = latin1.decode(bytes), i = teks.lastIndexOf(PENANDA);
  if (i < 0) {
    const s = /\/Type\s*\/SegelBukti\b[\s\S]{0,200}?stream\r?\n([A-Za-z0-9+/=\r\n]+?)\r?\nendstream/.exec(teks);
    if (!s) return null;
    try {
      const bukti = JSON.parse(new TextDecoder().decode(unb64(s[1].replace(/\s+/g, ''))));
      return bukti?.manifest?.profil === 'pdf-v1' ? { bukti, isiCocok: false } : null;
    } catch { return null; }
  }
  const m = /stream\n([A-Za-z0-9+/=]+)\nendstream/.exec(teks.slice(i));
  if (!m) throw Error('Bagian bukti di dalam PDF rusak.');
  const bukti = JSON.parse(new TextDecoder().decode(unb64(m[1])));
  if (bukti?.manifest?.profil !== 'pdf-v1') throw Error('Bukti di dalam PDF memakai format yang tidak dikenal.');
  const sesudah = teks.slice(i);
  const satuPembaruan = (sesudah.match(/%%EOF/g) || []).length === 1 && /%%EOF\s*$/.test(sesudah);
  const dasar = bytes.subarray(0, i);
  const isiCocok = satuPembaruan && dasar.length === bukti.manifest.size && await sha256(dasar) === bukti.manifest.sha256;
  return { bukti, isiCocok };
}

// Jika editor PDF menulis ulang berkas hingga bagian bukti terhapus, tautan anotasi QR
// (#a=ID&k=K) di lembar tanda tangan biasanya masih tersimpan (sebagai teks biasa, UTF-16/hex,
// atau di dalam object stream FlateDecode).
export async function cariTautanPdf(bytes) {
  const cocok = s => { const m = POLA_QR.exec(s); return m ? { id: m[1], k: m[2] } : null; };
  const teks = latin1.decode(bytes);
  let h = cocok(teks) || cocok(teks.replace(/\0/g, ''));
  if (h) return h;
  for (const hm of teks.matchAll(/<([0-9A-Fa-f\s]{80,800})>/g)) {
    const hex = hm[1].replace(/\s+/g, '');
    if (hex.length % 2) continue;
    let s = '';
    for (let j = 0; j < hex.length; j += 2) s += String.fromCharCode(parseInt(hex.slice(j, j + 2), 16));
    if ((h = cocok(s) || cocok(s.replace(/\0/g, '')))) return h;
  }
  if (typeof DecompressionStream === 'function') {
    for (const sm of teks.matchAll(/\/FlateDecode\b[\s\S]{0,300}?stream\r?\n/g)) {
      if (/\/Subtype\s*\/Image\b/.test(sm[0])) continue;
      const awal = sm.index + sm[0].length, akhir = teks.indexOf('endstream', awal);
      if (akhir < 0 || akhir - awal > 524288) continue;
      let raw = bytes.subarray(awal, akhir);
      if (raw[raw.length - 1] === 10) raw = raw.subarray(0, raw[raw.length - 2] === 13 ? -2 : -1);
      else if (raw[raw.length - 1] === 13) raw = raw.subarray(0, -1);
      for (const fmt of ['deflate', 'deflate-raw']) {
        try {
          const ds = new DecompressionStream(fmt), w = ds.writable.getWriter();
          w.write(raw).catch(() => {}); w.close().catch(() => {});
          const s = latin1.decode(new Uint8Array(await new Response(ds.readable).arrayBuffer()));
          if ((h = cocok(s) || cocok(s.replace(/\0/g, '')))) return h;
          break;
        } catch {}
      }
    }
  }
  return null;
}
