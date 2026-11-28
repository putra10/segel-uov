// node test-segel.mjs: cek mesin UOV nyata + format bukti.
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import * as uov from './js/uov.mjs';
import { signFile, check, toToken, fromToken, b64, unb64, kunciAcak, buka, tutup, identitasBaru, cocokNik, samarkanNik } from './js/protocol.mjs';
import { bacaPdf, cariTautanPdf } from './js/pdf.mjs';

assert.equal(uov.PK_BYTES, 412160); assert.equal(uov.SIG_BYTES, 96);
const keys = uov.generateKeyPair(), other = uov.generateKeyPair();
assert.equal(keys.publicKey.length, uov.PK_BYTES); assert.equal(keys.secretKey.length, uov.SK_BYTES);

const msg = new TextEncoder().encode('halo');
for (let i = 0; i < 5; i++) assert.ok(await uov.verify(msg, await uov.sign(msg, keys.secretKey), keys.publicKey));
const sig = await uov.sign(msg, keys.secretKey);
assert.equal(await uov.verify(new TextEncoder().encode('hal0'), sig, keys.publicKey), false, 'pesan diubah');
assert.equal(await uov.verify(msg, sig, other.publicKey), false, 'kunci lain');
const bent = sig.slice(); bent[3] ^= 1;
assert.equal(await uov.verify(msg, bent, keys.publicKey), false, 'σ diubah');

const file = new TextEncoder().encode('SK Dekan No. 12/2026');
const k0 = kunciAcak(), proof = await signFile(file, 'sk.pdf', await identitasBaru('Bob', '3201000000000001'), keys, k0);
const pk = unb64(proof.publicKey);
let r = await check({ ...proof, publicKey: pk, fileBytes: file });
assert.deepEqual([r.signatureValid, r.fileMatches, r.trusted], [true, true, null]);
r = await check({ ...proof, publicKey: pk, fileBytes: new TextEncoder().encode('SK Dekan No. 22/2026') });
assert.deepEqual([r.signatureValid, r.fileMatches], [true, false], 'file diubah terdeteksi');
r = await check({ ...proof, manifest: { ...proof.manifest, signer: await tutup('3201999999999999', k0) }, publicKey: pk, fileBytes: file });
assert.equal(r.signatureValid, false, 'NIK penanda tangan diganti');
r = await check({ ...proof, publicKey: other.publicKey, fileBytes: file });
assert.deepEqual([r.keyMatches, r.signatureValid], [false, false], 'kunci publik ditukar');
r = await check({ ...proof, publicKey: pk, fileBytes: file, trustedFp: r.fingerprint.slice(0, 16) });
assert.equal(r.trusted, false, 'fingerprint kunci lain tidak dipercaya');
r = await check({ ...proof, publicKey: pk, fileBytes: file, trustedFp: proof.manifest.key.slice(0, 16) });
assert.equal(r.trusted, true);

const tok = fromToken(toToken(proof));
r = await check({ ...tok, publicKey: pk, fileBytes: file });
assert.deepEqual([r.signatureValid, r.fileMatches], [true, true], 'jalur QR');
console.log(`ok: UOV-Ip sign/verify, bukti, token QR (${toToken(proof).length} karakter)`);

// Manifest v2: NIK dan nama file terenkripsi; kuncinya k hanya di QR dan di bukti dalam file.
// Manifest v3: nama + NIK tersamar + bukti Argon2, terenkripsi; NIK lengkap tidak tersimpan di mana pun.
assert.equal(samarkanNik('3271150395120001'), '*27* *5** ***2 ***1');
const id2 = await identitasBaru('  Putra   Rafy ', '3271150395120001');
assert.equal(id2.nama, 'Putra Rafy');
const kk = kunciAcak(), p2 = await signFile(file, 'sk rahasia.pdf', id2, keys, kk);
assert.equal(p2.manifest.v, 3);
assert.ok(p2.manifest.signer.startsWith('e1:'));
const isi2 = await buka(p2.manifest.signer, kk);
assert.ok(!isi2.includes('3271150395120001') && !JSON.stringify(p2).includes('3271150395120001'), 'NIK lengkap tidak tersimpan');
assert.deepEqual(JSON.parse(isi2), id2);
assert.equal(await cocokNik('3271150395120001', id2), true, 'NIK benar cocok');
assert.equal(await cocokNik('3271150395120002', id2), false, 'NIK lain tidak cocok');
assert.equal(await cocokNik('3271150395120001', { ...id2, bukti: { ...id2.bukti, salt: (await identitasBaru('x', '3271150395120001')).bukti.salt } }), false, 'salt lain');
assert.notEqual((await identitasBaru('Putra Rafy', '3271150395120001')).bukti.hash, id2.bukti.hash, 'salt baru tiap dokumen');
await assert.rejects(identitasBaru('', '3271150395120001'));
assert.equal(await buka(p2.manifest.name, kk), 'sk rahasia.pdf');
assert.equal(await buka(p2.manifest.signer, kunciAcak()), null, 'kunci lain tidak bisa membuka NIK');
r = await check({ ...p2, publicKey: pk, fileBytes: file });
assert.deepEqual([r.signatureValid, r.fileMatches], [true, true], 'manifest v2 sah');
r = await check({ ...p2, manifest: { ...p2.manifest, signer: p2.manifest.signer.slice(0, -2) + (p2.manifest.signer.endsWith('AA') ? 'BB' : 'AA') }, publicKey: pk, fileBytes: file });
assert.equal(r.signatureValid, false, 'ciphertext NIK diubah ditolak');
r = await check({ ...fromToken(toToken(p2)), publicKey: pk, fileBytes: file });
assert.equal(r.signatureValid, true, 'token QR manifest v2');
console.log('ok: manifest v3, nama + NIK tersamar + bukti Argon2, terenkripsi');

// Dokumen v2 (NIK polos terenkripsi) tetap sah.
const { signManifest: sm2, manifestBaru: mb, sha256: h2 } = await import('./js/protocol.mjs');
const mv2 = await mb({ nama: 'lama2.pdf', penanda: 'x', k: kk, size: file.length, sha: await h2(file), waktu: new Date(), publicKey: keys.publicKey });
mv2.v = 2; mv2.signer = await tutup('3201234567890001', kk);
r = await check({ ...await sm2(mv2, keys), publicKey: pk, fileBytes: file });
assert.equal(r.signatureValid, true, 'manifest v2 lama');

// Dokumen lama (manifest v1, nama polos) tetap bisa diperiksa.
const { signManifest, sha256, fingerprint, ALGORITHM } = await import('./js/protocol.mjs');
const v1 = await signManifest({ v: 1, alg: ALGORITHM, name: 'lama.pdf', size: file.length, sha256: await sha256(file), signer: 'Bob', at: new Date().toISOString(), key: await fingerprint(keys.publicKey) }, keys);
r = await check({ ...v1, publicKey: pk, fileBytes: file });
assert.deepEqual([r.signatureValid, r.fileMatches], [true, true], 'manifest v1 lama');
assert.equal(await buka(v1.manifest.signer, null), 'Bob');
console.log('ok: dokumen lama (v1) tetap sah');

// Deteksi tautan QR & objek bukti PDF saat editor menulis ulang berkas (tanpa jaringan).
const idUji = 'AbCdEfGhIjKlMnOpQrSt01', kUji = 'ZyXwVuTsRqPoNmLkJiHg23';
const urlUji = `https://segel-uov.vercel.app/verifikasi/#a=${idUji}&k=${kUji}`;
const enc = new TextEncoder();

const pdfBiasa = enc.encode(`%PDF-1.4\n1 0 obj<< /Type /Action /S /URI /URI (${urlUji}) >>endobj\n%%EOF`);
assert.deepEqual(await cariTautanPdf(pdfBiasa), { id: idUji, k: kUji }, 'PDF ASCII /URI');

const utf16Hex = 'FEFF' + [...urlUji].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
const pdfHex = enc.encode(`%PDF-1.4\n1 0 obj<< /Type /Action /S /URI /URI <${utf16Hex}> >>endobj\n%%EOF`);
assert.deepEqual(await cariTautanPdf(pdfHex), { id: idUji, k: kUji }, 'PDF UTF-16BE hex /URI');

const kompr = zlib.deflateSync(enc.encode(`1 0 obj<< /Type /Action /S /URI /URI (${urlUji}) >>endobj`));
const pdfObjStm = Buffer.concat([
  Buffer.from(`%PDF-1.5\n5 0 obj<< /Type /ObjStm /Filter /FlateDecode /Length ${kompr.length} >>\r\nstream\r\n`),
  kompr,
  Buffer.from('\r\nendstream\r\nendobj\r\n%%EOF'),
]);
assert.deepEqual(await cariTautanPdf(pdfObjStm), { id: idUji, k: kUji }, 'PDF /FlateDecode /ObjStm');

assert.equal(await cariTautanPdf(enc.encode('%PDF-1.4\n1 0 obj<< /Type /Catalog >>endobj\n%%EOF')), null, 'PDF polos tanpa tautan Segel');

const buktiPdf = { ...p2, manifest: { ...p2.manifest, profil: 'pdf-v1' } };
const isiBukti = b64(enc.encode(JSON.stringify(buktiPdf)));
const pdfTanpaKomentar = enc.encode(`%PDF-1.4\n9 0 obj\n<< /Type /SegelBukti /Length ${isiBukti.length} >>\nstream\n${isiBukti}\nendstream\nendobj\n%%EOF`);
const hasilPdf = await bacaPdf(pdfTanpaKomentar);
assert.equal(hasilPdf?.isiCocok, false, 'objek /Type /SegelBukti tanpa komentar penanda terdeteksi berubah');
assert.equal(hasilPdf?.bukti?.signature, buktiPdf.signature);
console.log('ok: ekstraksi tautan QR & deteksi rewrite PDF (ASCII, UTF-16 hex, FlateDecode ObjStm, SegelBukti)');
