import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const BACKEND_DIR = path.join(ROOT, 'backend');

const results = [];

function runStep(name, fn) {
  const start = performance.now();
  process.stdout.write(`\n▶ ${name}\n`);
  try {
    fn();
    const ms = Math.round(performance.now() - start);
    results.push({ name, ok: true, ms });
    console.log(`  ✓ PASS (${ms}ms)`);
  } catch (err) {
    const ms = Math.round(performance.now() - start);
    results.push({ name, ok: false, ms, error: err?.message || String(err) });
    console.error(`  ✗ FAIL (${ms}ms): ${err?.message || err}`);
  }
}

async function runStepAsync(name, fn) {
  const start = performance.now();
  process.stdout.write(`\n▶ ${name}\n`);
  try {
    await fn();
    const ms = Math.round(performance.now() - start);
    results.push({ name, ok: true, ms });
    console.log(`  ✓ PASS (${ms}ms)`);
  } catch (err) {
    const ms = Math.round(performance.now() - start);
    results.push({ name, ok: false, ms, error: err?.message || String(err) });
    console.error(`  ✗ FAIL (${ms}ms): ${err?.message || err}`);
  }
}

function execCmd(cmd, args, cwd = ROOT) {
  const isWin = process.platform === 'win32';
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: isWin,
  });
  if (res.status !== 0) {
    throw new Error(`Command "${cmd} ${args.join(' ')}" exited with code ${res.status}`);
  }
}

function collectJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectJsFiles(full));
    else if (entry.isFile() && /\.(js|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

// 1. Frontend lint (oxlint)
runStep('Frontend lint (oxlint)', () => {
  execCmd('npm', ['run', 'lint'], ROOT);
});

// 2. Backend lint (eslint)
runStep('Backend lint (eslint)', () => {
  execCmd('npm', ['--prefix', 'backend', 'run', 'lint'], ROOT);
});

// 3. Backend syntax check on every source file
runStep('Backend syntax check (node --check)', () => {
  const files = collectJsFiles(path.join(BACKEND_DIR, 'src'));
  assert.ok(files.length > 0, 'No backend source files found');
  for (const file of files) {
    const res = spawnSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    if (res.status !== 0) {
      throw new Error(`Syntax error in ${path.relative(ROOT, file)}: ${res.stderr.toString()}`);
    }
  }
  console.log(`  Checked ${files.length} backend JS files.`);
});

// 4. Backend unit tests (crypto, repo slug sanitizer, mailer helpers, User safe object)
await runStepAsync('Unit tests (backend utils & models)', async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-for-verify-script-only';

  const secretMod = await import(pathToFileURL(path.join(BACKEND_DIR, 'src/utils/secret.js')).href);
  const sample = 'gsk_test_1234567890abcdef';
  const encrypted = secretMod.encryptSecret(sample);
  assert.notEqual(encrypted, sample, 'Secret must not be stored in plaintext');
  assert.equal(secretMod.decryptSecret(encrypted), sample, 'Decrypted secret must match original');
  assert.equal(secretMod.decryptSecret(''), '', 'Empty secret must decrypt to empty string');

  const ghMod = await import(pathToFileURL(path.join(BACKEND_DIR, 'src/controllers/githubController.js')).href);
  assert.equal(ghMod.parseRepoSlug('https://github.com/h4nzdev/Tusk.git'), 'h4nzdev/Tusk');
  assert.equal(ghMod.parseRepoSlug('git@github.com:h4nzdev/Tusk.git'), 'h4nzdev/Tusk');
  assert.equal(ghMod.parseRepoSlug('h4nzdev/Tusk'), 'h4nzdev/Tusk');
  assert.equal(ghMod.parseRepoSlug('../evil/path'), '', 'Path traversal must be rejected');
  assert.equal(ghMod.parseRepoSlug('owner/..'), '', 'Dot-dot repo must be rejected');
  assert.equal(ghMod.parseRepoSlug('only-one-part'), '', 'Single segment must be rejected');

  const mailerMod = await import(pathToFileURL(path.join(BACKEND_DIR, 'src/utils/mailer.js')).href);
  const url = mailerMod.buildPortalUrl({ shareEnabled: true, shareToken: 'abc123' });
  assert.ok(url.endsWith('/client/abc123'), 'Portal URL should end with /client/<token>');
  assert.equal(mailerMod.buildPortalUrl({ shareEnabled: false, shareToken: 'abc123' }), '');

  const userMod = await import(pathToFileURL(path.join(BACKEND_DIR, 'src/models/User.js')).href);
  const mockUser = new userMod.User({
    name: 'Test Dev',
    username: 'testdev',
    email: 'test@example.com',
    password: 'password123',
    role: 'developer',
    plan: 'free',
    groqKeyConfigured: false,
    aiUsageDate: new Date().toISOString().slice(0, 10),
    aiUsageCount: 2,
    passcodeEnabled: true,
  });
  const safe = mockUser.toSafeObject();
  assert.equal(safe.username, 'testdev');
  assert.equal(safe.passcodeEnabled, true);
  assert.equal(safe.aiUsage.used, 2);
  assert.equal(safe.aiUsage.remaining, 3);
  assert.equal(safe.password, undefined, 'Password must never leak in toSafeObject');

  const authMw = await import(pathToFileURL(path.join(BACKEND_DIR, 'src/middleware/auth.js')).href);
  let freeErr = null;
  authMw.requirePaidPlan({ user: { plan: 'free', role: 'developer' } }, {}, (err) => { freeErr = err; });
  assert.equal(freeErr?.statusCode, 403, 'Free user must be blocked with 403 by requirePaidPlan');

  let paidErr = 'not-called';
  authMw.requirePaidPlan({ user: { plan: 'paid', role: 'developer' } }, {}, (err) => { paidErr = err; });
  assert.equal(paidErr, undefined, 'Paid user must pass requirePaidPlan');

  let adminErr = 'not-called';
  authMw.requirePaidPlan({ user: { plan: 'free', role: 'admin' } }, {}, (err) => { adminErr = err; });
  assert.equal(adminErr, undefined, 'Admin user must pass requirePaidPlan');

  const crypto = await import('node:crypto');
  const autopilotMod = await import(pathToFileURL(path.join(BACKEND_DIR, 'src/services/autopilotService.js')).href);
  const sampleBody = JSON.stringify({ ref: 'refs/heads/main' });
  const testSecret = 'whsec_tusk_test';
  const validSig = `sha256=${crypto.createHmac('sha256', testSecret).update(sampleBody, 'utf8').digest('hex')}`;
  assert.equal(autopilotMod.verifyGithubSignature(sampleBody, validSig, testSecret), true, 'Valid GitHub HMAC must pass');
  assert.equal(autopilotMod.verifyGithubSignature(sampleBody, 'sha256=bad', testSecret), false, 'Bad signature must fail');
  assert.equal(autopilotMod.verifyGithubSignature(sampleBody, '', testSecret), false, 'Missing signature must fail');

  const matched = autopilotMod.matchTasksDeterministic(
    [
      { _id: 't1', title: 'Build Stripe checkout billing page' },
      { _id: 't2', title: 'Design mobile dark mode icons' },
    ],
    [{ sha: 'abc1234', message: 'Finish Stripe checkout billing flow' }],
    ['src/pages/CheckoutBilling.jsx'],
  );
  assert.equal(matched.length, 1, 'Should match the one completed task');
  assert.equal(matched[0].taskId, 't1', 'Matched task ID must be t1');

  console.log('  All unit assertions passed (secret, parseRepoSlug, mailer, User.toSafeObject, requirePaidPlan, autopilot).');
});

// 5. Security hygiene check (.env files must not be tracked by git)
runStep('Git hygiene check (.env untracked)', () => {
  const res = spawnSync('git', ['ls-files', '.env', 'backend/.env'], {
    cwd: ROOT,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (res.status === 0 && res.stdout.trim()) {
    throw new Error(`Tracked secret file detected: ${res.stdout.trim()}`);
  }
  console.log('  Confirmed .env and backend/.env are not tracked by git.');
});

// 6. Frontend production build
runStep('Frontend production build (vite build)', () => {
  execCmd('npm', ['run', 'build'], ROOT);
});

// Summary
console.log('\n================ VERIFY SUMMARY ================');
let failed = 0;
for (const r of results) {
  const icon = r.ok ? '✓' : '✗';
  if (!r.ok) failed += 1;
  console.log(`${icon} ${r.name.padEnd(42)} ${r.ok ? 'PASS' : 'FAIL'} (${r.ms}ms)`);
}
console.log('================================================');

if (failed > 0) {
  console.error(`\n${failed} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll checks passed.');
