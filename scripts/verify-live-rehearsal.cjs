#!/usr/bin/env node
'use strict';
// Operator-only, read-only probe. Never run with the owner's account.
// The token is read from stdin, never argv, logs, files, or URLs.
const URL = 'https://hatri-api.kinjangid09.workers.dev/private/rehearsal';
const ORIGIN = 'https://kinn-j.github.io';
const deniedReasons = new Set(['account_disabled','session_revoked','session_invalid']);
async function probe(token, expected, fetcher = globalThis.fetch) {
  if (!['allowed','forbidden','revoked','disabled'].includes(expected)) return false;
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return false;
  const response = await fetcher(URL, {
    method: 'GET',
    headers: {Authorization: 'Bearer ' + token, Origin: ORIGIN},
    redirect: 'error',
    signal: AbortSignal.timeout(15000)
  });
  const body = await response.json();
  if (expected === 'allowed') return response.status === 200 && body.revision === 0 && body.preferences === null;
  if (expected === 'forbidden') return response.status === 403 && body.error === 'forbidden';
  // Require a verified identity and explicit account-status rejection; do not
  // count expired JWTs, network errors or generic failures as a passing test.
  if (response.status !== 403 || body.error !== 'account_check_failed' || !deniedReasons.has(body.reason)) return false;
  return expected === 'disabled'
    ? body.reason === 'account_disabled' || body.reason === 'session_invalid'
    : body.reason === 'session_revoked' || body.reason === 'session_invalid';
}
async function main() {
  const expected = process.argv[2];
  if (process.argv.length !== 3 || !['allowed','forbidden','revoked','disabled'].includes(expected) || process.stdin.isTTY) {
    console.error('Usage: supply the dedicated test ID token privately on stdin and specify allowed, forbidden, revoked or disabled.');
    process.exitCode = 2;
    return;
  }
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 16384) { console.error('FAIL: invalid input.'); process.exitCode = 2; return; }
  }
  try {
    const ok = await probe(input.trim(), expected);
    console.log(ok ? 'PASS: ' + expected : 'FAIL: unexpected response; no security gate passed.');
    process.exitCode = ok ? 0 : 1;
  } catch {
    console.error('FAIL: request or response validation failed.');
    process.exitCode = 1;
  }
}
module.exports = {probe};
if (require.main === module) void main();
