import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createSessionToken, verifySessionToken } from './session.js';

describe('analytics session tokens', () => {
  it('accepts a signed user session and rejects tampered tokens', () => {
    const token = createSessionToken('user-123');
    const [payload, signature] = token.split('.');
    const tamperedSignature = `${signature[0] === 'A' ? 'B' : 'A'}${signature.slice(1)}`;

    assert.equal(verifySessionToken(token), 'user-123');
    assert.equal(verifySessionToken(`${payload}.${tamperedSignature}`), null);
    assert.equal(verifySessionToken(`${payload}.invalid.extra`), null);
  });
});
