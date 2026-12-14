// GNOME TERMINAL relay
// Content-blind: forwards opaque ciphertext blobs between peers in a room.
// Nothing is written to disk. Nothing survives a process restart.
// The server never sees plaintext, private keys, or derived session keys.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8420;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ico': 'image/x-icon',
};

// room id -> Set of sockets currently in that room
const rooms = new Map();

function roomSize(roomId) {
  const r = rooms.get(roomId);
  return r ? r.size : 0;
}

function broadcast(roomId, fromSocket, payload) {
  const members = rooms.get(roomId);
  if (!members) return;
  const data = JSON.stringify(payload);
  for (const sock of members) {
    if (sock !== fromSocket && sock.readyState === sock.OPEN) {
      sock.send(data);
    }
  }
}

function leaveRoom(sock) {
  const roomId = sock.roomId;
  if (!roomId) return;
  const members = rooms.get(roomId);
  if (!members) return;
  members.delete(sock);
  broadcast(roomId, sock, { type: 'peer-left', peerId: sock.peerId });
  if (members.size === 0) {
    rooms.delete(roomId); // room vanishes, nothing left behind
  }
  sock.roomId = null;
}

const server = http.createServer((req, res) => {
  let reqPath = decodeURIComponent(req.url.split('?')[0]);
  if (reqPath === '/') reqPath = '/index.html';
  const filePath = path.join(PUBLIC_DIR, reqPath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('forbidden');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'",
    });
    res.end(content);
  });
});

const wss = new WebSocketServer({ server });

wss.on('connection', (sock) => {
  sock.peerId = crypto.randomBytes(6).toString('hex');
  sock.roomId = null;

  sock.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return; // not our problem, drop malformed frames
    }

    switch (msg.type) {
      case 'join': {
        const roomId = String(msg.room || '').slice(0, 64);
        if (!roomId) return;
        leaveRoom(sock);
        sock.roomId = roomId;
        if (!rooms.has(roomId)) rooms.set(roomId, new Set());
        const members = rooms.get(roomId);
        const existingPeers = Array.from(members).map((s) => s.peerId);
        members.add(sock);

        sock.send(JSON.stringify({
          type: 'joined',
          peerId: sock.peerId,
          room: roomId,
          peerCount: roomSize(roomId),
          existingPeers,
        }));
        broadcast(roomId, sock, { type: 'peer-joined', peerId: sock.peerId });
        break;
      }

      // 'signal' carries public keys for the per-pair ECDH handshake.
      // 'message' carries AES-GCM ciphertext, individually encrypted per recipient.
      // The relay treats both as opaque bytes and only ever routes by peerId.
      case 'signal':
      case 'message': {
        if (!sock.roomId) return;
        const out = { type: msg.type, from: sock.peerId, payload: msg.payload };
        if (msg.to) {
          const members = rooms.get(sock.roomId);
          if (!members) return;
          for (const peer of members) {
            if (peer.peerId === msg.to && peer.readyState === peer.OPEN) {
              peer.send(JSON.stringify(out));
            }
          }
        } else {
          broadcast(sock.roomId, sock, out);
        }
        break;
      }

      case 'leave':
        leaveRoom(sock);
        break;
    }
  });

  sock.on('close', () => leaveRoom(sock));
});

server.listen(PORT, () => {
  console.log(`gnome terminal relay listening on http://localhost:${PORT}`);
});
