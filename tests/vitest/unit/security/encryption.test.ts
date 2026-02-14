import { describe, expect, it } from 'vitest';

import { decryptSecret, encryptSecret } from '../../../../src/lib/security/encryption';

describe('encryption', () => {
  it('encrypts and decrypts secret using v1 format', () => {
    const key = 'A'.repeat(32);
    const plaintext = 'sk-live-test-secret';

    const encrypted = encryptSecret(plaintext, key);
    const decrypted = decryptSecret(encrypted, key);

    expect(encrypted.startsWith('enc:v1:')).toBe(true);
    expect(decrypted).toBe(plaintext);
  });

  it('throws for invalid key length', () => {
    expect(() => encryptSecret('secret', 'short')).toThrow('encryption_key_invalid');
  });
});
