import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isGuestImportActive } from '../dist/guest-expiry.mjs';

test('expires 60 minutes after completion', () => {
  assert.equal(isGuestImportActive(1000, 1000), true);
  assert.equal(isGuestImportActive(1000, 3600999), true);
  assert.equal(isGuestImportActive(1000, 3601000), false);
});

test('rejects invalid and future completion times', () => {
  for (const value of [null, undefined, '1000', -1, 1001]) {
    assert.equal(isGuestImportActive(value, 1000), false);
  }
});
