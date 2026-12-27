/* THE SHARED ROAD ON REAL CONNECTIONS (src/together/room.js is the road). What carries the messages is not known here: node.mjs and worker.js each hand it sockets with `send(data)`, what comes in on them, and the time. One
   highway to a server: the proof has one road and one room. */
import { newRoom, join, leave, hear, say, place, tickRoom, wordsFor, welcome } from "../src/together/room.js";
import { unpack } from "../src/together/wire.js";

const TICK = 50;            // ms: the traffic's own step (sim/traffic.js DT)
const CATCH_UP = 6;         // ticks run at once after a hiccup; more than that is let go, and the phones follow the clock
export const HOLD_MS = 8000;       // a person whose connection closed is kept this long, so a phone that comes back is still themselves
const MOST_BYTES = 8192, MOST_A_SEC = 120;   // what one phone may say

export function newLive({ seed, fill } = {}) {
  let room = null, last = null;
  const socks = new Map();   // sock -> { p, n, sec }
  const stats = { ticks: 0, worst: 0, let_go: 0 };
  const tell = (p, data) => { for (const [s, c] of socks) if (c.p === p) try { s.send(data); } catch { /* it is closing: its own close follows */ } };
  const clock = (now) => room.world.t + (last == null ? 0 : Math.min(1, (now - last) / 1000));
  return {
    stats,
    get people() { return room ? room.people.size : 0; },
    /* Who is driving now, for the page's first screen. */
    get names() { return room ? [...room.people.values()].map((p) => p.name) : []; },
    get busy() { return socks.size > 0 || (room?.people.size ?? 0) > 0; },
    open(sock) { socks.set(sock, { p: null, n: 0, sec: 0 }); },
    message(sock, data, now) {
      const c = socks.get(sock);
      if (!c) return;
      const sec = Math.floor(now / 1000);
      if (sec !== c.sec) { c.sec = sec; c.n = 0; }
      if (++c.n > MOST_A_SEC || (typeof data === "string" ? data.length : data.byteLength) > MOST_BYTES) return;
      if (typeof data !== "string") { if (c.p) { const m = unpack(room.table, data); if (m?.me) hear(room, c.p, m.me); } return; }
      let m; try { m = JSON.parse(data); } catch { return; }
      if (!m || typeof m !== "object") return;
      if (m.hello) {
        if (c.p) return;
        room ??= newRoom({ seed, fill });
        if (last == null || !room.people.size) last = now;
        const p = join(room, m.hello);
        if (!p) { sock.send(JSON.stringify({ full: true })); return; }
        for (const [s, o] of socks) if (o.p === p && s !== sock) { o.p = null; try { s.close?.(); } catch { /* gone already */ } }   // the same phone on a new connection
        c.p = p; p.gone = null;
        sock.send(JSON.stringify(welcome(room, p)));
        if (!p.here) sock.send(JSON.stringify(place(room, p)));   // back within moments: the drive simply goes on
        return;
      }
      if (!c.p) return;
      if (Number.isFinite(m.ping)) { sock.send(JSON.stringify({ pong: [m.ping, clock(now)] })); return; }
      const back = say(room, c.p, m);
      if (back) sock.send(JSON.stringify(back));
    },
    close(sock, now) { const c = socks.get(sock); socks.delete(sock); if (c?.p) c.p.gone = now; },
    /* Called often, at least once a tick. */
    beat(now) {
      if (!room || last == null) return;
      for (const p of [...room.people.values()]) if (p.gone != null && now - p.gone > HOLD_MS) leave(room, p);
      if (!room.people.size) { last = now; return; }   // nobody there: the road stands still
      for (let n = 0; now - last >= TICK; n++) {
        if (n >= CATCH_UP) { stats.let_go += Math.floor((now - last) / TICK); last = now; break; }
        last += TICK; stats.ticks++;
        for (const { to, msg } of tickRoom(room)) tell(to, JSON.stringify(msg));
        for (const w of wordsFor(room)) { if (w.json) tell(w.to, w.json); tell(w.to, w.bytes); }
      }
    },
  };
}
