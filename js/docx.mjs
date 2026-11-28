// DOCX bertanda tangan: blok tanda tangan yang terlihat di akhir dokumen, ditambah bukti UOV
// (manifest, σ, dan kunci publik) yang disisipkan di dalam paket DOCX.
//
// Yang ditandatangani adalah "hash isi": setiap berkas di dalam paket (kecuali bagian bukti),
// diurutkan menurut nama. Jadi DOCX bisa dibuka dan diperiksa tanpa file lain, dan menyunting
// isinya di Word membuat verifikasi gagal.
// Butuh JSZip global (dimuat dari cdnjs di halaman).
import { sha256, signManifest, manifestBaru, b64, unb64 } from './protocol.mjs';

export const BAGIAN_BUKTI = 'customXml/segel-bukti.xml';
// Berkas gambar QR dan bagian bukti dikecualikan dari hash isi; tabel, logo, relasi, dan tipe kontennya tetap ikut di-hash.
export const GAMBAR_QR = 'word/media/segel-qr.gif';
const GAMBAR_LOGO = 'word/media/segel-logo.png';
const RID_QR = 'rIdSegelQR', RID_LOGO = 'rIdSegelLogo', RID_URL = 'rIdSegelURL';
const QR_EMU = 558800, LOGO_EMU = 266700; // QR ~44 pt, logo ~21 pt
const enc = new TextEncoder();
const xml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

let cacheLogo = null;
async function muatLogoPng() {
  if (cacheLogo) return cacheLogo;
  const u = new URL('../ikon/segel-192.png', import.meta.url);
  if (u.protocol === 'file:') {
    const fs = await import('node:fs/promises');
    return (cacheLogo = new Uint8Array(await fs.readFile(u)));
  }
  const r = await fetch(u);
  if (!r.ok) throw Error('Gagal memuat logo Segel.');
  return (cacheLogo = new Uint8Array(await r.arrayBuffer()));
}

export const apakahDocx = (nama, bytes) => /\.docx$/i.test(nama) && bytes[0] === 0x50 && bytes[1] === 0x4b;

async function hashIsi(zip) {
  const nama = Object.keys(zip.files).filter(n => !zip.files[n].dir && n !== BAGIAN_BUKTI && n !== GAMBAR_QR).sort();
  let baris = '';
  for (const n of nama) baris += n + '\0' + await sha256(await zip.file(n).async('uint8array')) + '\n';
  return sha256(enc.encode(baris));
}

// Sisipkan blok tanda tangan sebelum sectPr terakhir milik body (atau sebelum </w:body>).
function sisipkanBlok(dokXml, blok) {
  const akhirBody = dokXml.lastIndexOf('</w:body>');
  if (akhirBody < 0) throw Error('word/document.xml tidak punya <w:body>.');
  const sect = dokXml.lastIndexOf('<w:sectPr', akhirBody);
  const titik = sect > dokXml.lastIndexOf('</w:p>', akhirBody) ? sect : akhirBody;
  return dokXml.slice(0, titik) + blok + dokXml.slice(titik);
}

function gambarInline(id, nama, rid, emu, klik = false) {
  const pic = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
  return `<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${emu}" cy="${emu}"/><wp:docPr id="${id}" name="${nama}">${klik ? `<a:hlinkClick xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="${RID_URL}"/>` : ''}</wp:docPr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="${pic}"><pic:pic xmlns:pic="${pic}"><pic:nvPicPr><pic:cNvPr id="${id}" name="${nama}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu}" cy="${emu}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}
const gambarQR = klik => gambarInline(9701, 'QR verifikasi Segel', RID_QR, QR_EMU, klik);
const gambarLogo = () => gambarInline(9702, 'Logo Segel', RID_LOGO, LOGO_EMU, false);

function sisipkanTagQR(dokXml, runQR) {
  const polaRun = /<w:r>(?:(?!<\/w:r>)[\s\S])*?<w:t(?:\s[^>]*)?>\s*(?:\[QR\]|\{\{QR\}\})\s*<\/w:t>(?:(?!<\/w:r>)[\s\S])*?<\/w:r>/;
  if (polaRun.test(dokXml)) return { xml: dokXml.replace(polaRun, runQR), diganti: true };
  // Tangani kasus Word memecah "[QR]" ke beberapa run dalam satu paragraf khusus placeholder.
  let diganti = false;
  const hasil = dokXml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, p => {
    if (diganti) return p;
    const polos = p.replace(/<[^>]+>/g, '').trim();
    if (polos !== '[QR]' && polos !== '{{QR}}') return p;
    diganti = true;
    const pPr = (/<w:pPr>[\s\S]*?<\/w:pPr>/.exec(p) || [''])[0];
    return `<w:p>${pPr}${runQR}</w:p>`;
  });
  return { xml: hasil, diganti };
}

function blokSegel(ket, qrDiFooter, klik) {
  const tanpaGaris = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map(s => `<w:${s} w:val="none" w:sz="0" w:space="0" w:color="auto"/>`).join('');
  const tanpaBatasSel = '<w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>';
  const spasi = '<w:p><w:pPr><w:spacing w:before="200" w:after="0"/></w:pPr></w:p>';
  const tnr = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';
  const selLogo = `<w:tc><w:tcPr><w:tcW w:w="560" w:type="dxa"/><w:tcBorders>${tanpaBatasSel}</w:tcBorders><w:tcMar><w:right w:w="140" w:type="dxa"/></w:tcMar><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>${gambarLogo()}</w:p></w:tc>`;
  const pJudul = `<w:p><w:pPr><w:spacing w:before="0" w:after="40"/></w:pPr><w:r><w:rPr>${tnr}<w:b/><w:color w:val="8F2A24"/><w:sz w:val="19"/></w:rPr><w:t xml:space="preserve">Ditandatangani secara elektronik dengan Segel (UOV).</w:t></w:r></w:p>`;
  const pKet = `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:rPr>${tnr}<w:color w:val="5A4A45"/><w:sz w:val="17"/></w:rPr><w:t xml:space="preserve">${xml(ket)}</w:t></w:r></w:p>`;
  const wTeks = qrDiFooter ? 7420 : 8460;
  const selTeks = `<w:tc><w:tcPr><w:tcW w:w="${wTeks}" w:type="dxa"/><w:tcBorders><w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="10" w:space="0" w:color="8F2A24"/></w:tcBorders><w:tcMar><w:left w:w="140" w:type="dxa"/>${qrDiFooter ? '<w:right w:w="160" w:type="dxa"/>' : ''}</w:tcMar><w:vAlign w:val="center"/></w:tcPr>${pJudul}${pKet}</w:tc>`;
  const selQR = qrDiFooter
    ? `<w:tc><w:tcPr><w:tcW w:w="1040" w:type="dxa"/><w:tcBorders>${tanpaBatasSel}</w:tcBorders><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>${gambarQR(klik)}</w:p></w:tc>`
    : '';
  const grid = `<w:gridCol w:w="560"/><w:gridCol w:w="${wTeks}"/>${qrDiFooter ? '<w:gridCol w:w="1040"/>' : ''}`;
  return `${spasi}<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${tanpaGaris}</w:tblBorders><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid><w:tr>${selLogo}${selTeks}${selQR}</w:tr></w:tbl>`;
}

// buatQR(bukti) -> Uint8Array GIF. Jika tidak diberikan, DOCX disegel tanpa QR.
// tautanKlik: tautan saat QR diklik di Word. Ikut di-hash, jadi tidak boleh bergantung pada σ.
// penanda: hasil identitasBaru (nama, NIK tersamar, bukti NIK). k: kunci acak dokumen untuk mengenkripsi identitas dan nama file di manifest.
export async function tandatanganiDocx(bytes, nama, penanda, kunci, k, asalSitus, buatQR = null, tautanKlik = null) {
  const zip = await JSZip.loadAsync(bytes);
  const dok = zip.file('word/document.xml');
  if (!dok) throw Error('Ini bukan dokumen Word yang lengkap (word/document.xml tidak ada).');
  if (zip.file(BAGIAN_BUKTI)) throw Error('Dokumen ini sudah disegel. Segel berkas aslinya, bukan hasilnya.');

  const rels = zip.file('word/_rels/document.xml.rels');
  if (!rels) throw Error('DOCX ini tidak punya word/_rels/document.xml.rels.');

  let dokXml = await dok.async('string');
  let qrDiIsi = false;
  if (buatQR) {
    const res = sisipkanTagQR(dokXml, gambarQR(!!tautanKlik));
    dokXml = res.xml; qrDiIsi = res.diganti;
  }

  const ket = buatQR
    ? 'Klik atau pindai kode QR untuk memeriksa keaslian dan keutuhan dokumen.'
    : `Buka berkas ini di ${asalSitus}/verifikasi/ untuk memeriksa keaslian dan keutuhan dokumen.`;
  const blok = blokSegel(ket, !!buatQR && !qrDiIsi, !!tautanKlik);
  zip.file('word/document.xml', sisipkanBlok(dokXml, blok));
  zip.file(GAMBAR_LOGO, await muatLogoPng());

  zip.file('word/_rels/document.xml.rels', (await rels.async('string')).replace('</Relationships>',
    `<Relationship Id="${RID_LOGO}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/segel-logo.png"/>`
    + (buatQR ? `<Relationship Id="${RID_QR}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/segel-qr.gif"/>` : '')
    + (buatQR && tautanKlik ? `<Relationship Id="${RID_URL}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xml(tautanKlik)}" TargetMode="External"/>` : '')
    + '</Relationships>'));

  // Pastikan tipe konten xml, png, dan gif dikenali Word.
  const ct = zip.file('[Content_Types].xml');
  if (ct) {
    let isi = await ct.async('string');
    if (!/Extension="xml"/i.test(isi)) isi = isi.replace(/(<Types[^>]*>)/, '$1<Default Extension="xml" ContentType="application/xml"/>');
    if (!/Extension="png"/i.test(isi)) isi = isi.replace(/(<Types[^>]*>)/, '$1<Default Extension="png" ContentType="image/png"/>');
    if (buatQR && !/Extension="gif"/i.test(isi)) isi = isi.replace(/(<Types[^>]*>)/, '$1<Default Extension="gif" ContentType="image/gif"/>');
    zip.file('[Content_Types].xml', isi);
  }

  const waktu = new Date();

  const manifest = await manifestBaru({ nama, penanda, k, size: 0, sha: await hashIsi(zip), waktu, publicKey: kunci.publicKey, profil: 'docx-v1' });
  const bukti = { ...await signManifest(manifest, kunci), k };
  if (buatQR) zip.file(GAMBAR_QR, buatQR(bukti));
  zip.file(BAGIAN_BUKTI, `<?xml version="1.0" encoding="UTF-8"?>\n<segel xmlns="urn:segel:bukti:v1">${b64(enc.encode(JSON.stringify(bukti)))}</segel>`);
  const hasil = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  return { hasil, bukti };
}

// null jika DOCX tidak membawa bukti Segel. isiCocok: hash isi sekarang sama dengan yang ditandatangani.
export async function bacaDocx(bytes) {
  let zip;
  try { zip = await JSZip.loadAsync(bytes); } catch { return null; }
  const bagian = zip.file(BAGIAN_BUKTI);
  if (!bagian) return null;
  const m = /<segel[^>]*>([A-Za-z0-9+/=\s]+)<\/segel>/.exec(await bagian.async('string'));
  if (!m) throw Error('Bagian bukti di dalam DOCX rusak.');
  const bukti = JSON.parse(new TextDecoder().decode(unb64(m[1].replace(/\s/g, ''))));
  if (bukti?.manifest?.profil !== 'docx-v1') throw Error('Bukti di dalam DOCX memakai format yang tidak dikenal.');
  return { bukti, isiCocok: await hashIsi(zip) === bukti.manifest.sha256 };
}

const POLA_QR = /\/verifikasi\/#(?:[^"'<>()\s]*&(?:amp;)?)?a=([A-Za-z0-9_-]{22})&(?:amp;)?k=([A-Za-z0-9_-]{22})/;

// Jika editor DOCX (mis. Google Docs / LibreOffice) menulis ulang arsip hingga customXml/segel-bukti.xml
// terhapus, tautan QR di relasi dokumen biasanya tetap tersisa.
export async function cariTautanDocx(bytes) {
  let zip;
  try { zip = await JSZip.loadAsync(bytes); } catch { return null; }
  for (const n of Object.keys(zip.files)) {
    if (!/\.rels$|^word\/document\.xml$/i.test(n) || zip.files[n].dir) continue;
    const m = POLA_QR.exec(await zip.file(n).async('string'));
    if (m) return { id: m[1], k: m[2] };
  }
  return null;
}
