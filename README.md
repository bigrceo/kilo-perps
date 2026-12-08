# KILO

Up to 1000x perps on Hyperliquid prices, against one USDC house vault, on Elysium (chain 99901).

- `contracts/src/KiloPerps.sol` — positions, house vault (kUSD shares), signed-price checks, liquidation. `npm test` → 12 forge tests (fees, wins, caps, loss never above margin, liquidation price, bad or stale signatures, exposure cap, LP exit delay, fuzzed vault solvency).
- `worker/index.js` — Cloudflare Worker. `/api/price?m=BTC` returns the Hyperliquid mid signed for the contract (valid 6 s). A Durable Object checks open positions every 2 s and liquidates.
- `public/` — site and trading desk. Brand, contract and CA live in `public/brand.js` only.

Hard limits in the contract: loss ≤ margin; profit ≤ 10x margin; the sum of all profit caps ≤ 30% of the vault; margin 1 to 500 USDC; fee 0.04% of size on open and close (30% to the fee address, 70% stays in the vault); LP exits wait one hour.

Deploy: `ORACLE=0x… FEE_TO=0x… forge script script/Deploy.s.sol --rpc-url elysium --broadcast --private-key $KEY` in `contracts/`, then `npx wrangler secret put ORACLE_KEY`, then `scripts/set-perps.sh 0x…`. The oracle address needs a little HYPE for liquidation gas.
