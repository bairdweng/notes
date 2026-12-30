// 把 source/ 下的明文笔记加密成 public/ 密文站点。node build.mjs
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';

const { subtle } = globalThis.crypto;          // node 22 自带，与浏览器同一套 API
const ROOT = process.cwd();
const SRC = join(ROOT, 'source');
const PUB = join(ROOT, 'docs');
const ITER = 250000;                            // PBKDF2 迭代次数

const b64 = (buf) => Buffer.from(buf).toString('base64');
const unb64 = (s) => Buffer.from(s, 'base64');
const enc = new TextEncoder();

function readSecret() {
  const p = join(ROOT, '.secret');
  if (!existsSync(p)) die('缺少 .secret（密码文件）');
  const v = readFileSync(p, 'utf8').replace(/\r?\n$/, '');
  if (!v) die('.secret 为空');
  return v;
}
function readSalt() {
  const p = join(ROOT, '.salt');               // salt 不是秘密，首次生成后固定并提交
  if (existsSync(p)) return unb64(readFileSync(p, 'utf8').trim());
  const s = randomBytes(16);
  writeFileSync(p, b64(s) + '\n');
  return s;
}
async function deriveKey(pwd, salt, iters) {
  const km = await subtle.importKey('raw', enc.encode(pwd), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: iters, hash: 'SHA-256' },
    km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
function walk(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.name.endsWith('.md') && e.name !== '_template.md') out.push(p);
  }
  return out;
}
const titleOf = (md, fb) => (md.match(/^#\s+(.+)$/m) || [, fb])[1].trim();
const dateOf = (md, fb) => (md.match(/(\d{4}-\d{2}-\d{2})/) || [, fb])[1];
// 笔记里的“时间：HH:MM”；缺时间时按当天 0 点兜底（不用会被同步刷新的文件修改时间，避免旧文件被顶到顶部）
const timeOf = (md) => {
  const m = md.match(/(?:时间|time)\s*[：:]\s*(\d{1,2}:\d{2})/i);
  return m ? m[1].padStart(5, '0') : '';
};
function tsOf(md, date, file) {
  const hm = timeOf(md);
  if (date && hm) {
    const t = new Date(`${date}T${hm}:00`).getTime();
    if (!Number.isNaN(t)) return t;
  }
  if (date) {
    const d = new Date(`${date}T00:00:00`).getTime();
    if (!Number.isNaN(d)) return d;
  }
  try { return statSync(file).mtimeMs; } catch { return 0; }
}
function die(msg) { console.error(msg); process.exit(1); }

(async () => {
  mkdirSync(PUB, { recursive: true });
  const pwd = readSecret();
  const salt = readSalt();
  const key = await deriveKey(pwd, salt, ITER);
  const files = walk(SRC).sort();
  const manifest = { kdf: { alg: 'PBKDF2-SHA256', iterations: ITER, salt: b64(salt) }, files: [] };

  for (const f of files) {
    const rel = relative(SRC, f).split(sep).join('/');
    const md = readFileSync(f, 'utf8');
    const iv = randomBytes(12);
    const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(md));
    const id = createHash('sha1').update(rel).digest('hex').slice(0, 12);
    writeFileSync(join(PUB, id + '.enc'), b64(ct) + '\n');
    const name = rel.split('/').pop().replace(/\.md$/, '');
    const date = dateOf(md, '');
    const ts = tsOf(md, date, f);
    const hm = timeOf(md) || (ts ? new Date(ts).toTimeString().slice(0, 5) : '');
    manifest.files.push({ id, path: rel, title: titleOf(md, name), date, time: hm, ts, iv: b64(iv) });
  }
  // 新的在上：先按精确时间戳倒序，同一天内也按时间倒序；无时间戳才退回标题
  manifest.files.sort((a, b) =>
    (b.ts || 0) - (a.ts || 0) ||
    (b.date || '').localeCompare(a.date || '') ||
    a.title.localeCompare(b.title));
  writeFileSync(join(PUB, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`加密 ${files.length} 篇 -> docs/`);
})();
