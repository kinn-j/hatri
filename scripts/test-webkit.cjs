const {spawnSync} = require('node:child_process');

const result = spawnSync(process.execPath, [
  '--test',
  // This is a file-level timeout; the complete WebKit suite normally takes
  // several minutes. Set a ceiling below the GitHub job's 20-minute limit.
  '--test-timeout=720000',
  'tests/regression.cjs',
], {
  stdio: 'inherit',
  env: {...process.env, HATRI_BROWSER: 'webkit'},
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
