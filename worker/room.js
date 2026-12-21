// A room of up to 8 riders (a Cloudflare Durable Object, on the free plan). It only passes small position packets between the phones
// in it: nothing is stored, and it sleeps when nobody is riding. worker/index.js checks the password before anyone gets here.
const MAX = 8, PACKET = 32, PER_SECOND = 20;

export class Room {
  constructor(ctx) { this.ctx = ctx; this.rate = new Map(); }

  others(ws) { return this.ctx.getWebSockets().filter((w) => w !== ws); }
  tell(list, msg) { for (const w of list) { try { w.send(msg); } catch { /* closing */ } } }

  async fetch() {
    const { 0: client, 1: server } = new WebSocketPair();
    const used = new Set(this.ctx.getWebSockets().map((w) => w.deserializeAttachment()?.id));
    let id = 1; while (used.has(id)) id++;
    if (id > MAX) { server.accept(); server.send('{"t":"full"}'); server.close(4000, 'full'); return new Response(null, { status: 101, webSocket: client }); }
    this.ctx.acceptWebSocket(server); server.serializeAttachment({ id });
    server.send(JSON.stringify({ t: 'hi', id, ids: [...used].filter(Boolean) }));
    this.tell(this.others(server), JSON.stringify({ t: 'in', id }));
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, msg) {
    if (!(msg instanceof ArrayBuffer) || msg.byteLength !== PACKET) return;
    const id = ws.deserializeAttachment()?.id, now = Date.now(), r = this.rate.get(id);
    if (!r || now - r.t >= 1000) this.rate.set(id, { t: now, n: 1 }); else if (++r.n > PER_SECOND) return;
    const out = new Uint8Array(PACKET + 1); out[0] = id; out.set(new Uint8Array(msg), 1);
    this.tell(this.others(ws), out);
  }

  gone(ws) {
    const id = ws.deserializeAttachment()?.id; if (!id) return;
    ws.serializeAttachment(null); this.rate.delete(id); this.tell(this.others(ws), JSON.stringify({ t: 'bye', id }));
  }
  webSocketClose(ws, code) { this.gone(ws); try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* closed */ } }
  webSocketError(ws) { this.gone(ws); }
}
