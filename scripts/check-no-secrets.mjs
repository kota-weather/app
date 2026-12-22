// Guardrail: blocks secrets and personal information before they reach a public repository.
// Usage: node scripts/check-no-secrets.mjs [--staged]
//   default  scans every file tracked by git
//   --staged scans only files staged for the next commit (used by the pre-commit hook)
// Private words (your name, email, school...) go in `.guardrails.local`, one per line.
// That file is ignored by git, so the words themselves never get published.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RULES = [
  { name: 'private key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'GitHub token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/ },
  { name: 'AWS access key id', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Slack token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'secret-style key', re: /\bsk-[A-Za-z0-9]{20,}\b/ },
  {
    name: 'hard-coded credential',
    re: /\b(?:api[_-]?key|secret|token|passw(?:or)?d)\b\s*[:=]\s*['"][^'"\s]{8,}['"]/i,
  },
  { name: 'login inside a web address', re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s\/:@'"]*:[^\s\/@'"]+@/i },
  { name: 'local file path', re: /(?:\/home\/[a-z0-9_.-]+\/|\/Users\/[^/\s]+\/|[A-Za-z]:\\Users\\[^\\\s]+)/ },
];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const ALLOWED_EMAIL = /@(?:users\.noreply\.github\.com|example\.(?:com|org))$/i;

export function scanText(file, text, privateWords = []) {
  const findings = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const rule of RULES) {
      if (rule.re.test(line)) findings.push({ file, line: i + 1, rule: rule.name });
    }
    for (const m of line.match(EMAIL) ?? []) {
      if (!ALLOWED_EMAIL.test(m)) findings.push({ file, line: i + 1, rule: 'email address' });
    }
    const lower = line.toLowerCase();
    for (const w of privateWords) {
      if (w && lower.includes(w.toLowerCase())) findings.push({ file, line: i + 1, rule: 'private word' });
    }
  });
  return findings;
}

// Only files that are not text. Everything else is read, this file and its tests included.
const SKIP = [/\.(png|jpe?g|gif|ico|woff2?|ttf|zip)$/i];

function listFiles(staged) {
  const args = staged ? ['diff', '--cached', '--name-only', '--diff-filter=ACM'] : ['ls-files'];
  return execFileSync('git', args, { encoding: 'utf8' }).split('\n').filter(Boolean);
}

function main() {
  const staged = process.argv.includes('--staged');
  const privateWords = existsSync('.guardrails.local')
    ? readFileSync('.guardrails.local', 'utf8').split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'))
    : [];
  const findings = [];
  for (const file of listFiles(staged)) {
    if (SKIP.some((re) => re.test(file)) || !existsSync(file)) continue;
    const text = staged
      ? execFileSync('git', ['show', `:${file}`], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 })
      : readFileSync(file, 'utf8');
    findings.push(...scanText(file, text, privateWords));
  }
  if (findings.length) {
    console.error('Blocked: possible secret or personal information found.');
    for (const f of findings) console.error(`  ${f.file}:${f.line}  ${f.rule}`);
    process.exit(1);
  }
  console.log(`Guardrail check passed (${privateWords.length} private words checked).`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
