import { describe, it, expect } from 'vitest';
import { scanText } from '../scripts/check-no-secrets.mjs';

// Fake secrets are assembled from pieces so this file never trips the scanner itself.
const fakeGithubToken = 'gh' + 'p_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8';
const fakeAwsKey = 'AK' + 'IA' + 'ABCDEFGHIJKLMNOP';
const email = 'someone' + '@gmail.com';
const keyHeader = '-----' + 'BEGIN RSA PRIVATE' + ' KEY-----';

describe('scanText', () => {
  it('passes clean text', () => {
    expect(scanText('a.js', 'const x = 1; // weather')).toEqual([]);
  });
  it('detects a GitHub token', () => {
    expect(scanText('a.js', `const t = "${fakeGithubToken}";`).length).toBe(1);
  });
  it('detects an AWS access key id', () => {
    expect(scanText('a.js', fakeAwsKey).length).toBe(1);
  });
  it('detects a private key header', () => {
    expect(scanText('k.txt', keyHeader).length).toBe(1);
  });
  it('detects a hard-coded password assignment', () => {
    expect(scanText('a.js', 'const pass' + 'word = "hunter2hunter2";').length).toBe(1);
  });
  it('detects an email but allows GitHub no-reply and example addresses', () => {
    expect(scanText('a.md', `contact: ${email}`).length).toBe(1);
    expect(scanText('a.md', '123+user@users.noreply.github.com').length).toBe(0);
    expect(scanText('a.md', 'me@example.com').length).toBe(0);
  });
  it('detects local file paths that reveal a machine or user name', () => {
    expect(scanText('a.md', 'saved in /ho' + 'me/someone/project').length).toBe(1);
    expect(scanText('a.md', 'saved in C:\\Us' + 'ers\\Someone\\Documents').length).toBe(1);
  });
  it('detects private words supplied by the owner, ignoring case', () => {
    expect(scanText('a.md', 'Hello Secretname', ['secretname']).length).toBe(1);
  });
  it('detects a login inside a web address, as in a lockfile', () => {
    expect(scanText('package-lock.json', '"resolved": "https://me:' + 'pass@' + 'registry.example.com/x.tgz"').map((f) => f.rule)).toContain('login inside a web address');
    expect(scanText('package-lock.json', '"resolved": "https://registry.npmjs.org/@scope/x/-/x-1.0.0.tgz"')).toEqual([]);
  });
  it('reports the line number', () => {
    const f = scanText('a.md', `ok\nok\n${email}`);
    expect(f[0].line).toBe(3);
  });
});
