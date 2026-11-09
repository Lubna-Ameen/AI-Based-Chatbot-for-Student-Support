const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const root = path.resolve(__dirname, '../..');
const suites = [
  ['client', 'node_modules/vitest/vitest.mjs', ['run', '--reporter=json', '--outputFile=../docs/frontend-test-results.json']],
  ['server', 'node_modules/jest/bin/jest.js', ['--runInBand', '--json', '--testLocationInResults', '--outputFile=../docs/backend-test-results.json']],
];
let failed = false;
for (const [directory, cli, args] of suites) {
  const artifact = path.join(root, 'docs', directory === 'client' ? 'frontend-test-results.json' : 'backend-test-results.json');
  if (fs.existsSync(artifact)) fs.unlinkSync(artifact);
  const result = spawnSync(process.execPath, [cli, ...args], { cwd: path.join(root, directory), stdio: 'inherit', env: { ...process.env, NODE_ENV: 'test' } });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) failed = true;
}
const report = spawnSync(process.execPath, [path.join(__dirname, 'report.cjs')], { cwd: root, stdio: 'inherit' });
process.exitCode = failed || report.status !== 0 ? 1 : 0;
