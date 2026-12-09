const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function createPasscodeStore(encFilename, keyFilename) {
  const PASSCODE_FILE = path.join(__dirname, encFilename);
  const KEY_FILE = path.join(__dirname, keyFilename);

  function getOrCreateKey() {
    if (fs.existsSync(KEY_FILE)) {
      const raw = fs.readFileSync(KEY_FILE, 'utf8').trim();
      const buf = Buffer.from(raw, 'hex');
      if (buf.length === 32) return buf;
    }
    const key = crypto.randomBytes(32);
    fs.writeFileSync(KEY_FILE, key.toString('hex'), { mode: 0o600 });
    return key;
  }

  function hasPasscode() {
    return fs.existsSync(PASSCODE_FILE);
  }

  function savePasscode(passcode) {
    if (typeof passcode !== 'string' || !passcode.trim()) {
      throw new Error('Passcode cannot be empty.');
    }
    const clean = passcode.trim().slice(0, 128);
    const key = getOrCreateKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const payload = JSON.stringify({
      passcode: clean,
      updatedAt: new Date().toISOString(),
    });
    const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    const record = {
      alg: 'aes-256-gcm',
      iv: iv.toString('hex'),
      tag: tag.toString('hex'),
      data: encrypted.toString('hex'),
    };
    fs.writeFileSync(PASSCODE_FILE, JSON.stringify(record, null, 2), { mode: 0o600 });
  }

  function clearPasscode() {
    if (fs.existsSync(PASSCODE_FILE)) {
      fs.unlinkSync(PASSCODE_FILE);
    }
  }

  function verifyPasscode(candidate) {
    if (!hasPasscode()) return true;
    if (typeof candidate !== 'string') return false;
    try {
      const rawKey = fs.readFileSync(KEY_FILE, 'utf8').trim();
      const key = Buffer.from(rawKey, 'hex');
      const record = JSON.parse(fs.readFileSync(PASSCODE_FILE, 'utf8'));
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from(record.iv, 'hex')
      );
      decipher.setAuthTag(Buffer.from(record.tag, 'hex'));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(record.data, 'hex')),
        decipher.final(),
      ]).toString('utf8');
      const parsed = JSON.parse(decrypted);
      const expectedHash = crypto.createHash('sha256').update(String(parsed.passcode || '')).digest();
      const candidateHash = crypto.createHash('sha256').update(candidate.trim()).digest();
      return crypto.timingSafeEqual(expectedHash, candidateHash);
    } catch {
      return false;
    }
  }

  return {
    PASSCODE_FILE,
    KEY_FILE,
    hasPasscode,
    savePasscode,
    clearPasscode,
    verifyPasscode,
  };
}

// Web app passcode store (used by localhost:5173)
const webAppStore = createPasscodeStore('passcode.enc', '.passcode.key');
// Employer passcode store (used only for Server Manager critical settings)
const employerStore = createPasscodeStore('employer-passcode.enc', '.employer-passcode.key');

module.exports = {
  ...webAppStore,
  webAppStore,
  employerStore,
};
