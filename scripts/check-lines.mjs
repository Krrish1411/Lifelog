import fs from 'node:fs';
import path from 'node:path';

const SOFT_TARGET = 300;
const HARD_CAP = 350;
const EXEMPT_PATTERNS = [
  /\/types\.ts$/,
  /\/featureFlags\.ts$/,
  /\/wordlist\.ts$/,
  /\/sampleWorkspaceGenerator\.ts$/,
  /\.test\.tsx?$/,
];

const warnings = [];
const failures = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      const rel = fullPath.replaceAll('\\', '/');
      if (EXEMPT_PATTERNS.some((re) => re.test(rel))) continue;
      const lineCount = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/).length;
      if (lineCount > HARD_CAP) {
        failures.push(`${rel}: ${lineCount} lines (exceeds hard cap ${HARD_CAP})`);
      } else if (lineCount > SOFT_TARGET) {
        warnings.push(`${rel}: ${lineCount} lines (above soft target ${SOFT_TARGET})`);
      }
    }
  }
}

if (fs.existsSync('src')) {
  walk('src');
}

for (const w of warnings) console.warn('WARN:', w);
if (failures.length > 0) {
  for (const f of failures) console.error('FAIL:', f);
  process.exit(1);
}
console.log('check-lines OK');
