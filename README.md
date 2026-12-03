# Race a tokenized stock trading bot live for 24 hours — R2D "Maximin"

[![make.fun · stocks-race-24h-20261202-0400](https://make.fun/badge/stocks-race-24h-20261202-0400.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)
[![rank](https://make.fun/badge/stocks-race-24h-20261202-0400/chnasa/stocks-race-24h-20261202-r2d/rank.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)
[![reward](https://make.fun/badge/stocks-race-24h-20261202-0400/chnasa/stocks-race-24h-20261202-r2d/reward.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)

Entry R2D for make.fun bounty `stocks-race-24h-20261202-0400` ($100, free).
Bot trading 3 tokenized stocks (NVDAx, TSLAx, QQQx) on Solana, 1-minute bars,
$1000 capital, long-only. Chosen NOT for maximum dev score but for the best
worst case (maximin): burst TSLA 1 slice (not 4, because TSLA grind stacked
at local tops), time-stop 450 bars, trailing 110 bps, dip NVDA 40 bps /
TSLA 18 bps / QQQ 14 bps, grind NVDA 80 / TSLA 60 / QQQ 20, TP +250 bps /
SL −60 bps / brake r60 below −150 bps, pace-aware relaxation (1 trade / 54
bars schedule, keeping at least 20 trades per 1440 bars). The trailing stop
is 110 bps from the best gain since entry. SPYX is not traded
(negative edge). Purely causal bot: every decision is a function of bars and
fills already seen — no hardcoded schedule, no clock/random/network; bigint
arithmetic, deterministic 2× byte-identical.

## Verified results (grade-local, official)

Entry `main.ts` SHA256
`dbbc10c7f1648ae87a39a5a085e9384bfec26b0a7aa37485cd36e23114ffcb68`;
vendor SDK `vendor/makefun-bars.ts` byte-for-byte the kit SDK (SHA256
`9677370b0ab7e759c486a929afc95a11fb0fb32c7ec37053d3ebabd426aec5c8`).
Independently re-verified (VERIF-R2D.md): all 5 windows match the builder's
numbers to 6 decimals, all 5 action-log SHAs match in full, dev deterministic
2× byte-identical.

| Window | Net PnL | Trades | $/trade | Win rate | Max DD | PnL 2x fees | Rejected |
|---|---:|---:|---:|---:|---:|---:|---:|
| Dev, 1440 bars | **+$18.628097** | 50 | +$0.373 | 0.833 | 0.547% | **+$13.787949 (74%)** | 0 |
| Falling slice, 240 bars idx 1175 | −$3.220714 | 8 | −$0.403 | 0.000 | 0.322% | −$4.014197 | 0 |
| Best slice, 240 bars idx 221 | +$15.483682 | 21 | +$0.737 | 1.000 | 0.478% | +$12.451810 | 0 |
| Split-half 1, 720 bars | +$15.439496 | 35 | +$0.441 | 0.800 | 0.547% | +$11.006682 | 0 |
| Split-half 2, 720 bars | −$3.407637 | 16 | −$0.213 | 0.000 | 0.382% | −$5.001353 | 0 |

Action log SHA256 (full): dev
`2ff3966370120ee7ae5a6a4481fc562e859d1eac1f01841c099bdc03cba6e89a`, falling
`47d2abf5e03393f0a01838d7f9002e54815f0e9cf2291c5e8633982681930e59`, best
`1b015a820b731cb021fe99870faaeb9a2d4d8e814b845cb8e9b2e57727e32c08`, H1
`4d3269c81ee9fb244030e4ca135873916c4534c805c0af31ddeb3e05f3a0c144`, H2
`9233c6328bfc57fc085dde758ed2b64bc96b3a02a555574111d5f700c4afd9a2`.

Rolling 720-bar windows (validated simulator, step 30, n=25): median PnL
+$3.77, MIN −$6.30, median trades 32, min 16, frac ≥20 trades 0.92, 64%
of windows positive.

## vs the already-submitted R1 entry (maximin, 6 criteria)

R2D beats R1 on all six strict criteria: rolling-720 MIN −$6.30 vs −$6.67;
H2 −$3.41 vs −$6.67; rolling-720 median +$3.77 vs +$3.28; dev +$18.63 vs
+$16.27; falling −$3.22 vs −$5.17; 2x-fee 74% vs 69%. Max drawdown is the
lowest of the three entries built for this bounty (0.547% dev, ≤0.547%
every window).

## Caveat (stated, not hidden)

The maximin margins are thin: rolling-MIN only +$0.37 and median only
+$0.49 above R1. On a finer step-10 grid the worst 720-bar window of R2D
is −$8.42 (start 590) vs R1 −$6.67 on the same grid — so the maximin win
is real on the task's step-30 metric but not robust to every way of
measuring worst case. H2 is still negative (−$3.41, win rate 0.000) and
36% of 720-bar windows are still negative; the bot still loses in
prolonged downtrends. Sim 2x-fee re-decides is at the 60% floor
(+$11.19); the official replay figure is 74%.

## Files

- `main.ts` — the bot (TypeScript, Node 22)
- `vendor/makefun-bars.ts` — make.fun bars SDK, byte-for-byte from the kit
- `BUILD-R2D.md` — full build report (sweeps, official grade-local runs,
  maximin comparison vs R1/R2B)
- `LICENSE` — MIT

Bounty: https://make.fun/bounty/stocks-race-24h-20261202-0400
