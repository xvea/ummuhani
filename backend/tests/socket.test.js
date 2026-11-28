import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import request from 'supertest';
import { SocketManager } from '../src/sockets/index.js';

// Proxy Next.js meneruskan /socket.io/ tanpa garis miring di akhir,
// jadi server Socket.io harus menerima kedua bentuk alamat.
test('Socket.io menerima alamat /socket.io dengan dan tanpa garis miring di akhir', { timeout: 5000 }, async () => {
  const server = http.createServer();
  const sockets = new SocketManager(server);
  try {
    for (const path of ['/socket.io/?EIO=4&transport=polling', '/socket.io?EIO=4&transport=polling']) {
      const res = await request(server).get(path).timeout(3000);
      assert.equal(res.status, 200, `${path} harus diterima`);
      assert.match(res.text, /"sid"/);
    }
  } finally {
    sockets.io.close();
  }
});
