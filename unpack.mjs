// 把 public/ 密文还原成 source/ 明文（换机后补新笔记用）。node unpack.mjs
// 已存在的明文不覆盖，保证本地未上传的改动不丢。
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';

const { subtle } = globalThis.crypto;
const ROOT = process.cwd();
const SRC = join(ROOT, 'source');
const PUB = join(ROOT, 'docs');

const unb64 = (s) => Buffer.from(s, 'base64');
const enc = new TextEncoder();

function readSecret() {
  const p = join(ROOT, '.secret');
  if (!existsSync(p)) { console.error('缺少 .secret（密码文件）'); process.exit(1); }
  const v = readFileSync(p, 'utf8').replace(/\r?\n$/, '');
  if (!v) { console.error('.secret 为空'); process.exit(1); }
  return v;
}
async function deriveKey(pwd, salt, iters) {
  const km = await subtle.importKey('raw', enc.encode(pwd), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: iters, hash: 'SHA-256' },
    km, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}

(async () => {
  const mp = join(PUB, 'manifest.json');
  if (!existsSync(mp)) { console.error('没有 public/manifest.json，先 build'); process.exit(1); }
  const manifest = JSON.parse(readFileSync(mp, 'utf8'));
  const salt = unb64(manifest.kdf.salt);
  const key = await deriveKey(readSecret(), salt, manifest.kdf.iterations);

  let n = 0, skip = 0;
  for (const f of manifest.files) {
    const out = join(SRC, f.path);
    if (existsSync(out)) { skip++; continue; }
    const ct = unb64(readFileSync(join(PUB, f.id + '.enc'), 'utf8').trim());
    const pt = new TextDecoder().decode(
      await subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, key, ct));
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, pt);
    n++;
  }
  console.log(`还原 ${n} 篇新笔记（跳过已存在 ${skip} 篇）`);
})();
