/* THE SHARED HIGHWAY ON ONE'S OWN COMPUTER, or on any small server that runs Node: the built page and the road from one address, nothing installed.
     node server/node.mjs [port] [folder of the built page]
   The WebSocket is the standard one (RFC 6455), as much of it as a browser uses. `--late ms --uneven ms` holds every message up, for trying a bad line on a good one. */
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { newLive } from "./live.js";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".glb": "model/gltf-binary", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".woff2": "font/woff2" };
const MOST = 65536, BACKED_UP = 131072;

export function serve({ port = 8787, folder = null, late = 0, uneven = 0, pace = 1, live = newLive(), log = () => {} } = {}) {
  const http = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (path === "/status") { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ people: live.names, ...live.stats })); return; }
    if (!folder) { res.writeHead(404).end(); return; }
    const root = resolve(folder), file = normalize(join(root, path === "/" ? "/together.html" : path));
    if (file !== root && !file.startsWith(root + "/")) { res.writeHead(403).end(); return; }
    try { const b = await readFile(file); res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }); res.end(b); } catch { res.writeHead(404).end(); }
  });
  const open = new Set(), clock = () => performance.now() * pace;   // `pace`: the road's own time against the wall's, for a check on a computer too slow to draw it live
  http.on("upgrade", (req, tcp) => {
    const key = req.headers["sec-websocket-key"];
    if (new URL(req.url, "http://x").pathname !== "/road" || !key) { tcp.destroy(); return; }
    tcp.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash("sha1").update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64")}\r\n\r\n`);
    tcp.setNoDelay(true); open.add(tcp);
    const write = (op, body) => {
      if (tcp.destroyed) return;
      const n = body.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : null;
      if (head) { tcp.write(head); tcp.write(body); }
    };
    /* held up in order: a late message holds up those behind it */
    const line = () => { let at = 0; return (fn) => { if (!late && !uneven) return fn(); const now = performance.now(); at = Math.max(at, now + late + Math.random() * uneven); setTimeout(fn, at - now); }; };
    const down = line(), up = line();
    const sock = { send(d) { const text = typeof d === "string"; if (!text && tcp.writableLength > BACKED_UP) return; down(() => write(text ? 1 : 2, text ? Buffer.from(d) : Buffer.from(d))); }, close() { write(8, Buffer.alloc(0)); tcp.end(); } };
    let held = Buffer.alloc(0), parts = [], partOp = 0, done = false;
    const end = () => { if (done) return; done = true; open.delete(tcp); live.close(sock, clock()); };
    live.open(sock);
    tcp.on("data", (b) => {
      held = held.length ? Buffer.concat([held, b]) : b;
      while (held.length >= 2) {
        const fin = held[0] & 0x80, op = held[0] & 15, masked = held[1] & 0x80; let n = held[1] & 127, o = 2;
        if (n === 126) { if (held.length < 4) return; n = held.readUInt16BE(2); o = 4; } else if (n === 127) { tcp.destroy(); return; }
        if (!masked || n > MOST) { tcp.destroy(); return; }
        if (held.length < o + 4 + n) return;
        const mask = held.subarray(o, o + 4), body = Buffer.from(held.subarray(o + 4, o + 4 + n));
        for (let i = 0; i < n; i++) body[i] ^= mask[i & 3];
        held = held.subarray(o + 4 + n);
        if (op === 8) { sock.close(); return; }
        if (op === 9) { write(10, body); continue; }
        if (op === 10) continue;
        if (op) { partOp = op; parts = []; }
        parts.push(body);
        if (!fin) { if (parts.length > 64) { tcp.destroy(); return; } continue; }
        const whole = parts.length === 1 ? parts[0] : Buffer.concat(parts), data = partOp === 1 ? whole.toString("utf8") : whole;
        up(() => live.message(sock, data, clock()));
      }
    });
    tcp.on("close", end); tcp.on("error", end);
  });
  const beat = setInterval(() => { const t0 = performance.now(); live.beat(clock()); live.stats.worst = Math.max(live.stats.worst, performance.now() - t0); }, 10);
  return new Promise((ok) => http.listen(port, () => { log(`the shared highway: http://localhost:${http.address().port}/`); ok({ port: http.address().port, live, stop: () => new Promise((r) => { clearInterval(beat); for (const t of open) t.destroy(); http.close(r); }) }); }));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const a = process.argv.slice(2), num = (k) => { const i = a.indexOf(k); return i < 0 ? 0 : Number(a.splice(i, 2)[1]) || 0; }, late = num("--late"), uneven = num("--uneven");
  serve({ port: Number(a[0]) || 8787, folder: a[1] ?? "dist", late, uneven, log: console.log });
}
