#!/usr/bin/env node
// W 项目检查脚本：结构 + 语法体检
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const issues = [];
const needDirs = ['docs/specs', 'docs/reviews', 'src', 'tests', 'tools', 'public/data/vocab_banks', '.shared/cache', '.shared/knowledge', '.local'];
for (const d of needDirs) {
  if (!fs.existsSync(path.join(root, d))) issues.push(`missing dir: ${d}`);
}
for (const f of ['AGENTS.md', 'CLAUDE.md', 'orca.yaml', '.worktreeinclude']) {
  if (!fs.existsSync(path.join(root, f))) issues.push(`missing file: ${f}`);
}
// syntax-check all JS files in src and tools
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.js')) {
      try {
        execFileSync(process.execPath, ['--check', p], { stdio: 'pipe' });
      } catch (err) {
        const msg = err.stderr ? err.stderr.toString().trim() : err.message;
        issues.push(`syntax error in ${path.relative(root, p)}: ${msg.split('\n')[0]}`);
      }
    }
  }
}
walk(path.join(root, 'src'));
walk(path.join(root, 'tools'));
if (issues.length) {
  console.error('check failed:');
  issues.forEach(i => console.error('  x ' + i));
  process.exit(1);
}
console.log('check wb-workbench: OK');
