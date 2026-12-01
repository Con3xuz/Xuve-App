const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ALLOWED_DANGEROUS_HTML_FILE = path.join(ROOT, 'app', '+html.tsx');
const SOURCE_EXTENSIONS = new Set(['.js', '.jsx', '.ts', '.tsx']);
const IGNORED_DIRS = new Set([
  '.agents',
  '.expo',
  '.git',
  'coverage',
  'dist',
  'node_modules',
]);
const IGNORED_FILES = new Set([
  path.join(ROOT, 'scripts', 'security-guard.js'),
  path.join(ROOT, 'eslint-report.json'),
]);

const DANGEROUS_PATTERNS = [
  { name: 'innerHTML', pattern: /\binnerHTML\b/ },
  { name: 'outerHTML', pattern: /\bouterHTML\b/ },
  { name: 'insertAdjacentHTML', pattern: /\binsertAdjacentHTML\b/ },
  { name: 'document.write', pattern: /\bdocument\.write\s*\(/ },
  { name: 'eval', pattern: /\beval\s*\(/ },
  { name: 'new Function', pattern: /\bnew\s+Function\s*\(/ },
  { name: 'WebView HTML source', pattern: /source\s*=\s*\{\s*\{\s*html\b/ },
  { name: 'injectJavaScript', pattern: /\binjectJavaScript\b/ },
];

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        walk(path.join(dir, entry.name), files);
      }
      continue;
    }
    const filePath = path.join(dir, entry.name);
    if (SOURCE_EXTENSIONS.has(path.extname(entry.name)) && !IGNORED_FILES.has(filePath)) {
      files.push(filePath);
    }
  }
  return files;
}

function lineNumberForIndex(content, index) {
  return content.slice(0, index).split(/\r?\n/).length;
}

const violations = [];
for (const filePath of walk(ROOT)) {
  const content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('dangerouslySetInnerHTML')) {
    if (filePath !== ALLOWED_DANGEROUS_HTML_FILE || content.includes('${')) {
      violations.push({
        filePath,
        line: lineNumberForIndex(content, content.indexOf('dangerouslySetInnerHTML')),
        name: 'dangerouslySetInnerHTML',
      });
    }
  }
  for (const { name, pattern } of DANGEROUS_PATTERNS) {
    const match = pattern.exec(content);
    if (match) {
      violations.push({
        filePath,
        line: lineNumberForIndex(content, match.index),
        name,
      });
    }
  }
}

if (violations.length > 0) {
  console.error('Potential DOM XSS sinks found:');
  for (const violation of violations) {
    console.error(
      `- ${path.relative(ROOT, violation.filePath)}:${violation.line} ${violation.name}`
    );
  }
  process.exit(1);
}

console.log('No unauthorized DOM XSS sinks found.');
