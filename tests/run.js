'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const JS_DIR = path.join(ROOT_DIR, 'js');
const TESTS_DIR = __dirname;

const args = process.argv.slice(2);
const verbose = args.includes('--verbose') || args.includes('-v');

function collectJsFiles() {
  const files = [];
  for (const name of fs.readdirSync(JS_DIR).sort()) {
    if (name.endsWith('.js')) {
      files.push(path.join(JS_DIR, name));
    }
  }
  const swPath = path.join(ROOT_DIR, 'sw.js');
  if (fs.existsSync(swPath)) files.push(swPath);
  return files;
}

function runSyntaxChecks(files) {
  const failures = [];
  for (const file of files) {
    const res = spawnSync(process.execPath, ['--check', file], {
      encoding: 'utf8',
    });
    if (res.status !== 0) {
      failures.push({
        file: path.relative(ROOT_DIR, file),
        stderr: (res.stderr || res.stdout || '').trim(),
      });
    }
  }
  return failures;
}

function main() {
  const start = Date.now();
  const jsFiles = collectJsFiles();
  const syntaxFailures = runSyntaxChecks(jsFiles);

  if (syntaxFailures.length > 0) {
    console.error(`FAIL syntax check (${syntaxFailures.length}/${jsFiles.length} files):`);
    for (const f of syntaxFailures) {
      console.error(`  ${f.file}\n${f.stderr}`);
    }
    process.exit(1);
  }

  const testFiles = fs
    .readdirSync(TESTS_DIR)
    .filter((f) => f.endsWith('.test.js'))
    .sort()
    .map((f) => path.join(TESTS_DIR, f));

  const reporter = verbose ? 'spec' : 'dot';
  const res = spawnSync(
    process.execPath,
    ['--test', `--test-reporter=${reporter}`, ...testFiles],
    {
      cwd: ROOT_DIR,
      stdio: 'inherit',
    }
  );

  const elapsedMs = Date.now() - start;
  if (res.status !== 0) {
    console.error(`\nTests FAILED in ${elapsedMs}ms (syntax OK: ${jsFiles.length} files).`);
    process.exit(res.status || 1);
  }

  console.log(`\nOK: ${jsFiles.length} JS files syntax-checked, all tests passed in ${elapsedMs}ms.`);
}

main();
