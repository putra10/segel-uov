// node test-segel.mjs: cek mesin UOV nyata + format bukti.
import assert from 'node:assert/strict';
import * as uov from './js/uov.mjs';
import { signFile, check, toToken, fromToken, unb64, kunciAcak, buka, tutup } from './js/protocol.mjs';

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
const k0 = kunciAcak(), proof = await signFile(file, 'sk.pdf', '3201000000000001', keys, k0);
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
const kk = kunciAcak(), p2 = await signFile(file, 'sk rahasia.pdf', '3201234567890001', keys, kk);
assert.equal(p2.manifest.v, 2);
assert.ok(p2.manifest.signer.startsWith('e1:') && !JSON.stringify(p2.manifest).includes('3201234567890001'), 'NIK tidak tampil di manifest');
assert.equal(await buka(p2.manifest.signer, kk), '3201234567890001');
assert.equal(await buka(p2.manifest.name, kk), 'sk rahasia.pdf');
assert.equal(await buka(p2.manifest.signer, kunciAcak()), null, 'kunci lain tidak bisa membuka NIK');
r = await check({ ...p2, publicKey: pk, fileBytes: file });
assert.deepEqual([r.signatureValid, r.fileMatches], [true, true], 'manifest v2 sah');
r = await check({ ...p2, manifest: { ...p2.manifest, signer: p2.manifest.signer.slice(0, -2) + (p2.manifest.signer.endsWith('AA') ? 'BB' : 'AA') }, publicKey: pk, fileBytes: file });
assert.equal(r.signatureValid, false, 'ciphertext NIK diubah ditolak');
r = await check({ ...fromToken(toToken(p2)), publicKey: pk, fileBytes: file });
assert.equal(r.signatureValid, true, 'token QR manifest v2');
console.log('ok: manifest v2, NIK dan nama file terenkripsi');

// Dokumen lama (manifest v1, nama polos) tetap bisa diperiksa.
const { signManifest, sha256, fingerprint, ALGORITHM } = await import('./js/protocol.mjs');
const v1 = await signManifest({ v: 1, alg: ALGORITHM, name: 'lama.pdf', size: file.length, sha256: await sha256(file), signer: 'Bob', at: new Date().toISOString(), key: await fingerprint(keys.publicKey) }, keys);
r = await check({ ...v1, publicKey: pk, fileBytes: file });
assert.deepEqual([r.signatureValid, r.fileMatches], [true, true], 'manifest v1 lama');
assert.equal(await buka(v1.manifest.signer, null), 'Bob');
console.log('ok: dokumen lama (v1) tetap sah');
