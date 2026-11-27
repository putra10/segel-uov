// Format bukti Segel. Yang ditandatangani bukan file mentah, tetapi manifest kanonik
// yang memuat SHA-256 file, sehingga nama penanda tangan, waktu, dan kunci ikut terikat.
import * as uov from './uov.mjs';

export const ALGORITHM = 'Segel-UOV-Ip-GF16-SHA256-v1';
const enc = new TextEncoder(), dec = new TextDecoder();

export const hex = a => Array.from(a, x => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async bytes => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
export function b64(a) { let s = ''; for (let i = 0; i < a.length; i += 16384) s += String.fromCharCode(...a.subarray(i, i + 16384)); return btoa(s); }
export function unb64(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(s)) throw Error('Base64 tidak valid');
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}
const b64url = a => b64(a).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = s => unb64(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));

export const fingerprint = async publicKey => sha256(publicKey);
export const shortFp = fp => fp.slice(0, 16).replace(/(.{4})(?=.)/g, '$1 ');

// NIK dan nama file disimpan terenkripsi (AES-GCM) di manifest v2. Kunci k (128 bit acak per dokumen)
// hanya ada di fragmen tautan QR (#k=..., tidak pernah dikirim ke server) dan di bukti di dalam file.
// Jadi arsip hanya menyimpan ciphertext, sedangkan pemegang dokumen atau QR bisa membacanya.
export const kunciAcak = () => b64url(crypto.getRandomValues(new Uint8Array(16)));
export const POLA_K = /^[A-Za-z0-9_-]{22}$/;
const aes = (k, guna) => crypto.subtle.importKey('raw', unb64url(k), 'AES-GCM', false, [guna]);
export async function tutup(teks, k) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(k, 'encrypt'), enc.encode(teks)));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return 'e1:' + b64url(out);
}
// Teks biasa (manifest v1) dikembalikan apa adanya. Ciphertext tanpa kunci yang benar: null.
export async function buka(nilai, k) {
  if (!String(nilai).startsWith('e1:')) return nilai;
  if (!k || !POLA_K.test(k)) return null;
  try {
    const isi = unb64url(nilai.slice(3));
    return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: isi.subarray(0, 12) }, await aes(k, 'decrypt'), isi.subarray(12)));
  } catch { return null; }
}
export const POLA_NIK = /^\d{16}$/;

// Urutan kunci tetap: inilah byte yang ditandatangani dan diverifikasi.
export function canonical(m) {
  if (!m || (m.v !== 1 && m.v !== 2) || m.alg !== ALGORITHM) throw Error('Format bukti tidak dikenal');
  const terenkripsi = s => typeof s === 'string' && /^e1:[A-Za-z0-9_-]+$/.test(s);
  const ok = /^[a-f0-9]{64}$/.test(m.sha256) && /^[a-f0-9]{64}$/.test(m.key) && Number.isSafeInteger(m.size) && m.size >= 0
    && (m.v === 1 ? typeof m.name === 'string' && m.name.length <= 255 && typeof m.signer === 'string' && m.signer.length <= 120
      : terenkripsi(m.name) && m.name.length <= 600 && terenkripsi(m.signer) && m.signer.length <= 120)
    && typeof m.at === 'string' && Number.isFinite(Date.parse(m.at));
  if (!ok || (m.profil !== undefined && !['docx-v1', 'pdf-v1'].includes(m.profil))) throw Error('Isi manifest tidak valid');
  const isi = { v: m.v, alg: ALGORITHM, name: m.name, size: m.size, sha256: m.sha256, signer: m.signer, at: m.at, key: m.key };
  // Profil docx-v1: sha256 adalah hash isi paket DOCX (tanpa bagian bukti), bukan hash file mentah.
  if (m.profil) isi.profil = m.profil;
  return enc.encode(JSON.stringify(isi));
}

export async function signManifest(manifest, keys) {
  const signature = await uov.sign(canonical(manifest), keys.secretKey);
  return { manifest, publicKey: b64(keys.publicKey), signature: b64(signature) };
}

// Manifest v2: nama file dan NIK dienkripsi dengan k. Dipakai juga oleh docx.mjs dan pdf.mjs.
export async function manifestBaru({ nama, nik, k, size, sha, waktu, publicKey, profil }) {
  const m = { v: 2, alg: ALGORITHM, name: await tutup(nama, k), size, sha256: sha, signer: await tutup(nik, k), at: waktu.toISOString(), key: await fingerprint(publicKey) };
  if (profil) m.profil = profil;
  return m;
}

// k ikut di bukti (bukan di manifest) supaya pemegang file bisa membaca NIK tanpa QR.
export async function signFile(fileBytes, fileName, nik, keys, k) {
  const m = await manifestBaru({ nama: fileName, nik, k, size: fileBytes.length, sha: await sha256(fileBytes), waktu: new Date(), publicKey: keys.publicKey });
  return { ...await signManifest(m, keys), k };
}

// Token QR: manifest + σ tanpa kunci publik (412 KB tidak muat di QR).
export const toToken = proof => b64url(enc.encode(JSON.stringify({ m: proof.manifest, s: proof.signature })));
export function fromToken(token) {
  const x = JSON.parse(dec.decode(unb64url(token)));
  canonical(x.m);
  return { manifest: x.m, signature: x.s };
}

// Hasil per pemeriksaan: true / false / null (belum bisa diperiksa).
export async function check({ manifest, signature, publicKey, fileBytes, trustedFp }) {
  const msg = canonical(manifest), pk = publicKey ?? null, sig = unb64(signature);
  const fp = pk ? await fingerprint(pk) : null;
  const keyMatches = pk ? fp === manifest.key : null;
  const signatureValid = pk ? keyMatches && await uov.verify(msg, sig, pk) : null;
  const fileMatches = fileBytes ? fileBytes.length === manifest.size && await sha256(fileBytes) === manifest.sha256 : null;
  const t = (trustedFp || '').replace(/\s/g, '').toLowerCase();
  const trusted = t.length >= 16 ? !!fp && fp.startsWith(t) : null; // < 16 karakter: belum dinilai
  return { signatureValid, keyMatches, fileMatches, trusted, fingerprint: fp ?? manifest.key };
}
