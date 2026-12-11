// 聚合测试入口：node tests/run-all.mjs
// 逐个运行 tests/*.test.js，汇总断言数；任一失败则退出码 1。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.test.js')).sort();
let passed = 0, failed = 0, badFiles = 0;
const rows = [];
for (const f of files) {
  const r = spawnSync(process.execPath, [path.join(DIR, f)], { encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  const m = out.match(/(\d+) passed,\s*(\d+) failed/);
  const p = m ? Number(m[1]) : 0;
  const q = m ? Number(m[2]) : 1;
  passed += p; failed += q;
  if (r.status !== 0) badFiles++;
  rows.push({ file: f, passed: p, failed: q, code: r.status });
  if (r.status !== 0) {
    console.error(`\n--- ${f} failed (exit ${r.status}) ---`);
    console.error(out.split('\n').slice(-20).join('\n'));
  }
}
for (const row of rows) {
  console.log(`${row.failed === 0 && row.code === 0 ? 'ok  ' : 'FAIL'} ${row.file.padEnd(24)} ${row.passed} passed, ${row.failed} failed`);
}
console.log(`\nTOTAL: ${passed} passed, ${failed} failed, ${badFiles} file(s) failed`);
process.exit(failed || badFiles ? 1 : 0);
