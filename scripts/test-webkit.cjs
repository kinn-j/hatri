const {spawnSync} = require('node:child_process');

const result = spawnSync(process.execPath, [
  '--test',
  // Allow the complete WebKit suite several minutes while keeping its
  // timeout below the CI step limit.
  '--test-timeout=720000',
  'tests/regression.cjs', 'tests/explore-browser.test.cjs',
], {
  stdio: 'inherit',
  env: {...process.env, HATRI_BROWSER: 'webkit'},
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
