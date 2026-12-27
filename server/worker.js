/* THE SHARED HIGHWAY ON CLOUDFLARE: the built page and the road from one address. The road is one Durable Object, a small program that stays in one place while anybody is connected and forgets everything when they have all gone: no
   names, no scores and nothing else is stored. wrangler.jsonc says how it is put together. */
import { newLive } from "./live.js";

const BEAT = 10;   // ms

export class Road {
  constructor(ctx) { this.ctx = ctx; this.live = newLive(); this.timer = null; }
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname === "/status") return Response.json({ people: this.live.names, ...this.live.stats });
    if (pathname !== "/road" || req.headers.get("upgrade") !== "websocket") return new Response(null, { status: 426 });
    const { 0: theirs, 1: ours } = new WebSocketPair(), { live } = this;
    ours.accept(); ours.binaryType = "arraybuffer";
    live.open(ours);
    let done = false;
    const end = () => { if (done) return; done = true; live.close(ours, Date.now()); };
    ours.addEventListener("message", (e) => live.message(ours, e.data, Date.now()));
    ours.addEventListener("close", () => { end(); try { ours.close(); } catch { /* already */ } });
    ours.addEventListener("error", end);
    this.timer ??= setInterval(() => { live.beat(Date.now()); if (!live.busy) { clearInterval(this.timer); this.timer = null; } }, BEAT);
    return new Response(null, { status: 101, webSocket: theirs });
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/road" || url.pathname === "/status") return env.ROAD.get(env.ROAD.idFromName("one")).fetch(req);
    if (url.pathname === "/") return env.ASSETS.fetch(new Request(new URL("/together.html", url), req));
    return env.ASSETS.fetch(req);
  },
};
