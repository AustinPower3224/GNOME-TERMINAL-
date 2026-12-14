# GNOME TERMINAL

![CI](https://github.com/YOUR_USERNAME/gnome-terminal/actions/workflows/ci.yml/badge.svg)
![License](https://img.shields.io/badge/license-MIT-39ff6a)
![Node](https://img.shields.io/badge/node-%3E%3D18-39ff6a)

> A disposable, end-to-end encrypted chatroom disguised as a haunted terminal.

Open it, create a room, share the link, talk, leave — and the room stops existing.
Inspired by [COCOON](https://github.com/varien199x/COCOON), but with a deliberately
smaller scope: no post-quantum cryptography here, no Rust, no WASM. It's a Node.js
relay plus a single-page client, small enough that you can read it, modify it, and
understand all of it in an afternoon.

## What it actually does

- **Real end-to-end encryption**: every pair of people in the room negotiates its own
  key via ECDH (P-256) and encrypts with AES-GCM-256 in the browser. The server never
  sees plaintext or private keys.
- **Content-blind relay**: `server.js` only forwards opaque blobs (`signal` and
  `message`) to the peer named by their id. It never interprets, stores, or logs them.
- **No persistence**: everything lives in process memory. When the process stops, or
  when the last member leaves a room, that room disappears. There is no database.
- **Terminal / haunted-gnome aesthetic**: CRT scanlines, flicker, an ASCII gnome with
  glowing red eyes, and occasional whispered lines during silence.

## What it is NOT (so there are no surprises)

- Not post-quantum (COCOON uses ML-KEM/ML-DSA; this uses classic ECDH P-256).
- No offline encrypted `.cocoon` archives, no file transfer.
- No external cryptographic audit and no formal verification (ProVerif, etc.).
- The relay sees network metadata (IP, timing) like any WebSocket server — the same
  caveat COCOON's own README gives about its own relay.

## Running it

```bash
npm install
npm start
```

Open `http://localhost:8420`, click **create new room**, and share the link that
appears (it carries the room id in the URL hash, e.g. `#room=3fa1c9`). The other
person opens it and the browser does the rest.

To run it on another machine on your network, or on a server, just expose port
`8420` (or change `PORT` as an environment variable) behind your own proxy/TLS.

## Structure

```
server.js          # WebSocket relay + static server, no crypto dependencies
public/index.html  # the entire client: UI, styling and encryption logic in one file
package.json
```

## Publishing to GitHub

```bash
cd gnome-terminal
git init
git add .
git commit -m "gnome terminal: disposable encrypted chatroom with a haunted-terminal theme"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/gnome-terminal.git
git push -u origin main
```

Replace `YOUR_USERNAME` with your GitHub username (also in the badges above).
`node_modules/` is already in `.gitignore`, so it won't be pushed — anyone who clones
the repo only needs `npm install && npm start`.

## Ideas to keep iterating

- Add encrypted file transfer (like COCOON Drop), chunked over the wire.
- Export/import a locally encrypted room archive (like the offline `.cocoon` files).
- Swap ECDH P-256 for a post-quantum hybrid if you want to get closer to the original.
- Sign messages in addition to encrypting them, to detect impersonation inside a room.
