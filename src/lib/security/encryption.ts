import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ENCRYPTION_PREFIX = 'enc:v1:';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

function toKeyBuffer(rawKey: string): Buffer {
  const key = Buffer.from(rawKey, 'utf8');
  if (key.length !== 32) {
    throw new Error('encryption_key_invalid');
  }
  return key;
}

export function isEncryptedSecret(value: string): boolean {
  return value.startsWith(ENCRYPTION_PREFIX);
}

export function encryptSecret(plaintext: string, encryptionKey: string): string {
  const key = toKeyBuffer(encryptionKey);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv('aes-256-gcm', key, iv);

  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const packed = Buffer.concat([iv, authTag, encrypted]).toString('base64');

  return `${ENCRYPTION_PREFIX}${packed}`;
}

export function decryptSecret(ciphertext: string, encryptionKey: string): string {
  if (!isEncryptedSecret(ciphertext)) {
    throw new Error('secret_not_encrypted');
  }

  const key = toKeyBuffer(encryptionKey);
  const packed = Buffer.from(ciphertext.slice(ENCRYPTION_PREFIX.length), 'base64');

  if (packed.length <= IV_LENGTH + AUTH_TAG_LENGTH) {
    throw new Error('encrypted_secret_invalid');
  }

  const iv = packed.subarray(0, IV_LENGTH);
  const authTag = packed.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
  const encrypted = packed.subarray(IV_LENGTH + AUTH_TAG_LENGTH);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  try {
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    throw new Error('encrypted_secret_invalid');
  }
}
