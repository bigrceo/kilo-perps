// KILO — price signer and liquidation keeper.
// /api/price?m=BTC  -> Hyperliquid mid, signed for KiloPerps (valid a few seconds on chain)
// /api/mids         -> the four mids, unsigned, for display
// Keeper (Durable Object): every 2 s, checks open positions against live mids and liquidates.
import { DurableObject } from "cloudflare:workers";
import { privateKeyToAccount } from "viem/accounts";
import { createPublicClient, createWalletClient, http, encodeAbiParameters, keccak256, stringToHex, parseAbi, defineChain } from "viem";

const HL = "https://api.hyperliquid.xyz/info";
const MARKETS = ["BTC", "ETH", "HYPE", "SOL"];
const ABI = parseAbi([
  "function positionCount() view returns (uint256)",
  "function positions(uint256) view returns (address owner, bytes8 market, bool long, bool open, uint32 leverage, uint64 openedAt, uint128 margin, uint128 entry)",
  "function liqPrice(uint256) view returns (uint256)",
  "function liquidate(uint256 id, uint256 price, uint256 ts, bytes sig)",
]);
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" } });
const m8 = (m) => stringToHex(m, { size: 8 });
let cache = { at: 0, mids: {} };
async function mids() {
  if (Date.now() - cache.at < 700) return cache.mids;
  const r = await fetch(HL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "allMids" }) });
  const all = await r.json(); const out = {};
  for (const m of MARKETS) if (all[m]) out[m] = all[m];
  cache = { at: Date.now(), mids: out }; return out;
}
const toPx = (s) => BigInt(Math.round(parseFloat(s) * 1e8));
export async function sign(env, market, price, ts) {
  const acct = privateKeyToAccount(env.ORACLE_KEY);
  const hash = keccak256(encodeAbiParameters(
    [{ type: "uint256" }, { type: "address" }, { type: "bytes8" }, { type: "uint256" }, { type: "uint256" }],
    [BigInt(env.CHAIN_ID), env.PERPS, m8(market), price, BigInt(ts)]));
  return acct.signMessage({ message: { raw: hash } });
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (!u.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    try {
      if (u.pathname === "/api/mids") return json({ mids: await mids(), t: Date.now() });
      if (u.pathname === "/api/price") {
        const m = (u.searchParams.get("m") || "").toUpperCase();
        if (!MARKETS.includes(m)) return json({ error: "unknown market" }, 400);
        const all = await mids(); if (!all[m]) return json({ error: "no price" }, 503);
        if (!env.ORACLE_KEY || !env.PERPS) return json({ market: m, price: toPx(all[m]).toString(), live: false });
        const ts = Math.floor(Date.now() / 1000), price = toPx(all[m]);
        env.KEEPER.get(env.KEEPER.idFromName("k")).fetch("https://k/wake").catch(() => {}); // keep the keeper armed
        return json({ market: m, price: price.toString(), ts, sig: await sign(env, m, price, ts), live: true });
      }
      if (u.pathname === "/api/keeper") return env.KEEPER.get(env.KEEPER.idFromName("k")).fetch("https://k/status");
      return json({ error: "not found" }, 404);
    } catch (e) { return json({ error: String(e.message || e).slice(0, 200) }, 500); }
  },
};

export class Keeper extends DurableObject {
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === "/wake" && !(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 1000);
    return json({ open: (await this.ctx.storage.get("open")) || [], scanned: (await this.ctx.storage.get("scanned")) || 0, liquidated: (await this.ctx.storage.get("liq")) || 0, last: (await this.ctx.storage.get("last")) || 0, error: (await this.ctx.storage.get("err")) || "" });
  }
  async alarm() {
    const env = this.env;
    try {
      if (!env.ORACLE_KEY || !env.PERPS) return;
      const chain = defineChain({ id: Number(env.CHAIN_ID), name: "Elysium", nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, rpcUrls: { default: { http: [env.RPC] } } });
      const pub = createPublicClient({ chain, transport: http(env.RPC) });
      const c = { address: env.PERPS, abi: ABI };
      let open = (await this.ctx.storage.get("open")) || [], scanned = (await this.ctx.storage.get("scanned")) || 0;
      const count = Number(await pub.readContract({ ...c, functionName: "positionCount" }));
      for (; scanned < count; scanned++) open.push(scanned);
      const all = await mids(); const still = []; let sent = 0;
      for (const id of open) {
        const p = await pub.readContract({ ...c, functionName: "positions", args: [BigInt(id)] });
        if (!p[3]) continue; // closed
        const market = Buffer.from(p[1].slice(2), "hex").toString().replace(/\0/g, "");
        const px = all[market] ? toPx(all[market]) : 0n;
        const lp = await pub.readContract({ ...c, functionName: "liqPrice", args: [BigInt(id)] });
        if (px > 0n && (p[2] ? px <= lp : px >= lp) && sent < 5) {
          const ts = Math.floor(Date.now() / 1000);
          const wallet = createWalletClient({ account: privateKeyToAccount(env.ORACLE_KEY), chain, transport: http(env.RPC) });
          await wallet.writeContract({ ...c, functionName: "liquidate", args: [BigInt(id), px, BigInt(ts), await sign(env, market, px, ts)] });
          sent++; await this.ctx.storage.put("liq", ((await this.ctx.storage.get("liq")) || 0) + 1);
          continue;
        }
        still.push(id);
      }
      await this.ctx.storage.put({ open: still, scanned, last: Date.now(), err: "" });
      // keep ticking only while positions are open; /api/price re-arms it
      if (still.length) await this.ctx.storage.setAlarm(Date.now() + 2000);
    } catch (e) {
      await this.ctx.storage.put("err", String(e.message || e).slice(0, 200));
      await this.ctx.storage.setAlarm(Date.now() + 5000);
    }
  }
}
