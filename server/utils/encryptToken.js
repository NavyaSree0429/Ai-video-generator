const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

/**
 * Derive a 32-byte key from TOKEN_ENCRYPTION_KEY env variable.
 * Supports 64-char hex keys directly or hashes arbitrary strings via SHA-256.
 */
const getEncryptionKey = () => {
  const raw = process.env.TOKEN_ENCRYPTION_KEY || 'dev_fallback_token_encryption_key_2026';
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
};

/**
 * Encrypts a plain-text OAuth access token using AES-256-GCM.
 * Returns colon-delimited string: iv:authTag:cipherText (all hex-encoded).
 */
const encryptToken = (plainText) => {
  if (!plainText || typeof plainText !== 'string') {
    throw new Error('Token plaintext must be a non-empty string');
  }
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
};

/**
 * Decrypts an AES-256-GCM encrypted token produced by encryptToken().
 */
const decryptToken = (encryptedPayload) => {
  if (!encryptedPayload || typeof encryptedPayload !== 'string') {
    throw new Error('Encrypted token payload must be a non-empty string');
  }

  const parts = encryptedPayload.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted token format');
  }

  const [ivHex, authTagHex, cipherTextHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

  let decrypted = decipher.update(cipherTextHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
};

module.exports = {
  encryptToken,
  decryptToken
};
