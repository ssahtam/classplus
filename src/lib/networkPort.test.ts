import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GET } from '../app/api/network-ip/route';

test('P3-2: GET /api/network-ip defaults to port 3000 when PORT is not set', async () => {
  const origPort = process.env.PORT;
  try {
    delete process.env.PORT;
    const res = await GET();
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(typeof data.port, 'number');
    assert.equal(data.port, 3000);
    assert.equal(typeof data.lanIp, 'string');
    assert.equal(typeof data.hasLanIp, 'boolean');
  } finally {
    if (origPort !== undefined) process.env.PORT = origPort;
  }
});

test('P3-2: GET /api/network-ip returns configured PORT 4100 as a number', async () => {
  const origPort = process.env.PORT;
  try {
    process.env.PORT = '4100';
    const res = await GET();
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(typeof data.port, 'number');
    assert.equal(data.port, 4100);
  } finally {
    if (origPort !== undefined) process.env.PORT = origPort;
    else delete process.env.PORT;
  }
});

test('P3-2: GET /api/network-ip falls back to 3000 on invalid non-numeric PORT', async () => {
  const origPort = process.env.PORT;
  try {
    process.env.PORT = 'invalid-port';
    const res = await GET();
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(typeof data.port, 'number');
    assert.equal(data.port, 3000);
  } finally {
    if (origPort !== undefined) process.env.PORT = origPort;
    else delete process.env.PORT;
  }
});

test('P3-2: URL generation uses dynamic port on localhost and preserves cloud/domain on production', () => {
  // Scenario A: Localhost with LAN IP and API returned port 4100
  const lanIp = '192.168.1.50';
  const networkPort = 4100;
  const simulatedLocalhost = {
    hostname: 'localhost',
    port: '',
    protocol: 'http:',
    origin: 'http://localhost',
  };

  const localActivePort = simulatedLocalhost.port || networkPort || '3000';
  const localUrl = `${simulatedLocalhost.protocol}//${lanIp}:${localActivePort}/play/live-quiz?pin=1234`;
  assert.equal(localUrl, 'http://192.168.1.50:4100/play/live-quiz?pin=1234');

  // Scenario B: Production / Custom domain HTTPS
  const simulatedCloud = {
    hostname: 'classplus.app',
    port: '',
    protocol: 'https:',
    origin: 'https://classplus.app',
  };

  const isLocal = simulatedCloud.hostname === 'localhost' || simulatedCloud.hostname === '127.0.0.1';
  let cloudOrigin = simulatedCloud.origin;
  if (isLocal && lanIp) {
    cloudOrigin = `${simulatedCloud.protocol}//${lanIp}:${simulatedCloud.port || networkPort || '3000'}`;
  }
  const cloudUrl = `${cloudOrigin}/play/live-quiz?pin=1234`;
  // Preserves HTTPS and domain; no LAN IP or port injected
  assert.equal(cloudUrl, 'https://classplus.app/play/live-quiz?pin=1234');
});
