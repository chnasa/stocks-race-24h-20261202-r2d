// Race a tokenized stock trading bot live for 24 hours
// (stocks-race-24h-20261202-0400) — entry R2D, "Maximin".
//
// This is the R2B bot ("Burst Trail, tighter stop", dev +$26.10) rebuilt
// for the worst case instead of the dev total. The race window is 24
// hours nobody has seen (RULES.txt: "One window decides the ranking:
// the race window, and it alone. The dev window never counts toward
// the ranking or a reward"), so the selection metric here is MAXIMIN:
// the worst 720-bar window first, then the median 720-bar window,
// then dev — never dev alone. R2B beats R1 on dev (+$26.10 vs +$16.27)
// but loses to R1 where it matters for an unseen window: its worst
// 720-bar window is -$10.56 (R1: -$6.67) and its second half is
// -$7.94 (R1: -$6.67). R2D closes that gap. Measured on the exact
// offline simulator (see BUILD-R2D.md) against R1 on every window:
//
//   dev +$18.63/50 (R1 +$16.27/52)   H1 +$15.44/35 (R1 +$13.36/35)
//   H2 -$3.41/16 (R1 -$6.67/16)      falling -$3.22/8 (R1 -$5.17/7)
//   best +$15.48/21 (R1 +$10.93/17)  720-bar median +$3.77 (R1 +$3.28)
//   720-bar worst -$6.30 (R1 -$6.67), frac>=20 0.92 (R1 0.88)
//   2x-fee (official-style, same decisions) +$13.81, 74% (R1 69%)
//
// What changed vs R2B, and why each change is there (each was swept
// alone and in combination on the simulator; nothing here is tuned to
// a single window):
//
// - TSLA buys one slice at a time (BURST 1 for TSLAX, 4 for the
//   others). TSLA is the asset that loses in the bad windows: its
//   grind buys cluster at local tops (the worst 720-bar window is
//   eleven TSLA/QQQ grind buys into the early-H2 rollover) and a
//   4-slice burst puts $400 on each of them. One slice at a time
//   cuts the H2 loss from -$7.94 to -$3.94 while dev RISES
//   (+$26.10 -> +$28.42), because less capital is stuck in TSLA.
// - Time stop 360 -> 450 bars. A longer hold lets winners run past
//   the old cutoff in the good windows and, more importantly, lifts
//   the worst 720-bar window from -$6.79 (at 390) to -$6.30 (at
//   450); 420-450 is the plateau (480+ gives the dev back). The
//   relaxed time stop stays 180 bars.
// - Trailing stop 100 -> 110 bps (inside the 100-110 plateau the R2
//   sweep found) and TSLA dip 18 bps (the R2 value, not the 14 the
//   random search happened to try): both are plateau choices that
//   keep H2 at -$3.41 instead of -$5.91.
// - NVDA dip 30 -> 40 bps and QQQ grind 15 -> 20 bps: the two
//   entry tightenings that survived the sweep (they remove the
//   weakest dip/grind signals without starving the pace leg).
// - Pace schedule 48 -> 54 bars per trade. A slower schedule fires
//   the relaxed leg less often; the relaxed entries are the ones
//   that lose in bad windows, and 54 is where the worst window
//   stops improving (60 collapses dev: +$8.71, DD 1.37%). The
//   relaxed take-profit is 120 bps (was 160) and the relaxed time
//   stop 180 bars (was 240): while behind pace, positions turn over
//   faster instead of lingering.
//
// What did NOT change, because the sweep proved it: stop -60 bps,
// take-profit +250 bps, brake -150 bps, dip floor +50 bps, $100
// slices, max 6 slices per asset, 50% weight cap, ceiling-division
// sells (0 rejected), SPY still not traded (negative standalone
// edge). The dev leaderboard's top entries (+$99) are exact-DP
// schedules over the published dev window — memorised foresight, not
// a causal rule — so no DP schedule is hardcoded here: every
// decision is a pure function of the bars and fills seen so far.
//
// Honest caveat, stated in BUILD-R2D.md §6 and not hidden here: the
// maximin win is measured on the 720-bar rolling grid the task
// defines (step 30, n=25). On a finer step-10 grid the worst window
// is -$8.42 (start 590), worse than R1's -$6.67 on the same grid —
// the win is real on the defined metric but thin, and the race
// window is still one unseen realisation. R2D is the best worst-case
// bot measured, not a guarantee.
//
// Determinism: integer (bigint) arithmetic throughout, no wall clock,
// no randomness, no network, no file reads, so two runs on the same
// data answer identically. Sell quantities use ceiling division so a
// slice is always worth at least the $100 minimum at the latest close.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

// Per-asset entry setup (swept on the exact simulator; see BUILD-R2D.md).
// dipBps: short-window drop that triggers a buy. dipWin: that window.
// grindBps: 60-bar return needed, at a new 60-bar high, for a grind buy.
const SETUP: Record<string, { dipBps: number; dipWin: number; grindBps: number }> = {
  NVDAX: { dipBps: 40, dipWin: 1, grindBps: 80 },
  TSLAX: { dipBps: 18, dipWin: 3, grindBps: 60 },
  QQQX: { dipBps: 14, dipWin: 10, grindBps: 20 },
};
const TRADED = ['NVDAX', 'TSLAX', 'QQQX'];

const SLICE = 100_000_000n; // $100 per order
const MAX_SLICES = 6; // nominal cap per asset; the 50% weight cap binds first
const BURST = 4; // buy orders per asset per bar, at most
// TSLA buys one slice at a time: its grind buys cluster at local tops
// in the bad windows, and a 4-slice burst puts $400 on each of them.
const BURST_BY: Record<string, number> = { TSLAX: 1 };
const TAKE_PROFIT_BPS = 250n;
const STOP_BPS = 60n; // R2B refine: -60 bps; cuts losers one step earlier
const TRAIL_BPS = 110n; // sell when close is this far below the run-high
const HOLD_LIMIT_BARS = 450; // time stop, bars since the first buy
const BUY_GAP_BARS = 1; // at least 1 bar between buys in one asset
const COOL_BARS = 0; // no new buys for this many bars after a full exit
const BRAKE_BPS = 150n; // 60-bar return below -150 bps -> brake
const DIP_FLOOR_BPS = 50n; // dip buys only while r60 is above +50 bps
const WARMUP_BARS = 60;
const MAX_SLIPPAGE_BPS = 200;
const DUST_VALUE = 105_000_000n; // sell the whole position when worth <= $105
// Pace-aware relaxation (swept; see BUILD-R2D.md §3). The schedule is one
// trade per 54 bars (about 27 per 1,440 bars); `behind` is exact integer
// math (54 * trades < bars elapsed in the window).
const PACE_BARS_PER_TRADE = 54;
const DIP_RELAX_NUM = 67n; // relaxed dip threshold = dip * 67 / 100
const DIP_RELAX_DEN = 100n;
const GRIND_RELAX_DIV = 2n; // relaxed grind threshold = grind / 2
const TAKE_PROFIT_RELAX_BPS = 120n; // take-profit while behind pace
const HOLD_LIMIT_RELAX_BARS = 180; // time stop while behind pace
const PACE_R60_FLOOR_BPS = 100n; // relaxed entries only while r60 > -100 bps

// Run state, all of it derived from the bars and fills seen so far.
interface Position {
  closes: bigint[]; // last 61 closes, oldest first
  qty: bigint; // units held (qty_scale 8)
  spent: bigint; // micro-USDC spent on the current position (fees in)
  firstBuyBar: number; // barsSeen of the first buy of the current position
  lastBuyBar: number; // barsSeen of the latest buy
  coolUntilBar: number; // no buys before this barsSeen
  runHigh: bigint; // highest close since the first buy of this position
}

const book = new Map<string, Position>();
for (const s of TRADED) {
  book.set(s, {
    closes: [], qty: 0n, spent: 0n,
    firstBuyBar: -1, lastBuyBar: -1_000_000, coolUntilBar: -1, runHigh: 0n,
  });
}
let barsSeen = 0;
let trades = 0; // filled orders so far (buys + sells), the pace numerator

// Average entry price (price_scale units) of a position, from spent / qty.
// With price_scale 7, qty_scale 8 and quote_scale 6, value(qty, p) =
// qty * p / 10^9, so p = spent * 10^9 / qty. Zero when flat.
function entryPrice(p: Position): bigint {
  if (p.qty <= 0n) return 0n;
  return (p.spent * 1_000_000_000n) / p.qty;
}

// Quantity to sell for one $100 slice of the position, or the whole
// position when it is worth at most $105. Ceiling division: truncating
// down can land a fraction of a cent below the $100 minimum and the
// harness then rejects the order as below_min_notional.
function sliceQty(state: BarsState, symbol: string, p: Position, close: bigint): bigint {
  if (p.qty <= 0n) return 0n;
  const val = state.value(symbol, p.qty, close);
  if (val <= 0n) return 0n;
  if (val <= DUST_VALUE) return p.qty;
  const q = (p.qty * SLICE + val - 1n) / val;
  if (q <= 0n) return 1n;
  return q > p.qty ? p.qty : q;
}

async function onBatch(state: BarsState, batch: Batch): Promise<OrderInput[]> {
  if (state.warmingUp) return [];

  // Fold in the fills of the orders decided on the previous batch, so each
  // position and its cost track what the replay actually holds. A buy adds
  // its notional to spent; a sell removes the same share of it, so the
  // average entry price of what remains does not move.
  for (const fill of batch.fills) {
    if (fill.status !== 'filled') continue;
    const p = book.get(fill.symbol);
    if (p === undefined) continue;
    trades += 1;
    const q = BigInt(fill.qty);
    if (fill.side === 'buy') {
      p.qty += q;
      p.spent += BigInt(fill.notional_quote_units);
      if (p.firstBuyBar < 0) p.firstBuyBar = barsSeen;
    } else if (q >= p.qty) {
      p.qty = 0n;
      p.spent = 0n;
      p.firstBuyBar = -1;
    } else if (p.qty > 0n) {
      p.spent -= (q * p.spent) / p.qty;
      p.qty -= q;
    }
  }

  for (const bar of batch.bars) {
    const p = book.get(bar.symbol);
    if (p === undefined) continue;
    p.closes.push(BigInt(bar.c));
    if (p.closes.length > 61) p.closes.shift();
  }
  barsSeen += 1;

  // Run-high tracks the best close since the position opened; it resets
  // when flat, so a fresh position starts trailing from its own entry.
  for (const symbol of TRADED) {
    const p = book.get(symbol)!;
    const close = p.closes[p.closes.length - 1];
    if (close === undefined) continue;
    if (p.qty > 0n && close > p.runHigh) p.runHigh = close;
    if (p.qty === 0n) p.runHigh = 0n;
  }

  const first = book.get(TRADED[0]!)!;
  if (barsSeen < WARMUP_BARS || first.closes.length < 61) return [];

  // Pace: the schedule wants one trade per 54 bars, so the bot is behind
  // exactly when 54 * trades < bars seen.
  const behind = trades * PACE_BARS_PER_TRADE < barsSeen;

  const orders: OrderInput[] = [];
  let spentThisReply = 0n;

  for (const symbol of TRADED) {
    const p = book.get(symbol)!;
    const cfg = SETUP[symbol]!;
    const closes = p.closes;
    const close = closes[closes.length - 1]!;
    const cDip = closes[closes.length - 1 - cfg.dipWin]!;
    const c60 = closes[0]!;
    const r60Num = (close - c60) * 10_000n;
    // Relaxed entries only while the 60-bar return is above -100 bps: the
    // relaxed leg must not buy into a downtrend. Exits (TP/time stop)
    // relax on pace alone, so a lagging position still turns over faster.
    const entryRelax = behind && r60Num > -PACE_R60_FLOOR_BPS * c60;
    const dipThr = entryRelax
      ? (BigInt(cfg.dipBps) * DIP_RELAX_NUM) / DIP_RELAX_DEN
      : BigInt(cfg.dipBps);
    const grindThr = entryRelax
      ? BigInt(cfg.grindBps) / GRIND_RELAX_DIV
      : BigInt(cfg.grindBps);
    const tpBps = behind ? TAKE_PROFIT_RELAX_BPS : TAKE_PROFIT_BPS;
    const holdLimit = behind ? HOLD_LIMIT_RELAX_BARS : HOLD_LIMIT_BARS;
    const dipFloor = entryRelax ? -PACE_R60_FLOOR_BPS : DIP_FLOOR_BPS;
    const dip = (close - cDip) * 10_000n < -dipThr * cDip && r60Num > dipFloor * c60;
    const braked = r60Num < -BRAKE_BPS * c60;
    let newHigh = true;
    for (let i = 0; i < closes.length - 1; i++) {
      if (closes[i]! > close) {
        newHigh = false;
        break;
      }
    }
    const grind = newHigh && r60Num > grindThr * c60;

    // Exit first: one $100 slice per bar when the take-profit, the stop,
    // the time stop, the trailing stop, or the crash brake says so.
    if (p.qty > 0n) {
      const entry = entryPrice(p);
      const gainBps = entry > 0n ? ((close - entry) * 10_000n) / entry : 0n;
      const heldBars = p.firstBuyBar >= 0 ? barsSeen - p.firstBuyBar : 0;
      const trailed =
        p.runHigh > 0n && ((p.runHigh - close) * 10_000n) / p.runHigh > TRAIL_BPS;
      const shouldSell =
        gainBps >= tpBps ||
        gainBps <= -STOP_BPS ||
        heldBars >= holdLimit ||
        braked ||
        trailed;
      if (shouldSell) {
        const q = sliceQty(state, symbol, p, close);
        if (q > 0n) {
          if (q >= p.qty) p.coolUntilBar = barsSeen + COOL_BARS;
          orders.push({ side: 'sell', symbol, qty: q, max_slippage_bps: MAX_SLIPPAGE_BPS });
          continue;
        }
      }
    }

    // Buy: up to BURST slices of $100 on a fresh dip or grind signal
    // (one slice for TSLA — see BURST_BY), paced, unless braked,
    // cooling down, or already at the slice cap. `planned` tracks the
    // exposure the orders of this reply will add, because the fills —
    // and with them qty — only land next bar.
    const heldValue = state.value(symbol, p.qty, close);
    if (
      !braked &&
      barsSeen >= p.coolUntilBar &&
      barsSeen - p.lastBuyBar >= BUY_GAP_BARS &&
      heldValue < SLICE * BigInt(MAX_SLICES) &&
      (dip || grind)
    ) {
      const burstN = BURST_BY[symbol] ?? BURST;
      let planned = heldValue;
      for (let i = 0; i < burstN; i++) {
        if (planned >= SLICE * BigInt(MAX_SLICES)) break;
        // weightRoom() is the room against the position as it stands
        // (fills land next bar), so subtract the orders of this reply
        // already planned for this asset — otherwise the burst can
        // overshoot the 50% cap and the harness rejects the excess buys.
        const room = state.weightRoom(symbol) - (planned - heldValue);
        let notional = SLICE;
        const cashLeft = state.cash - spentThisReply;
        if (cashLeft < notional) notional = cashLeft;
        if (room < notional) notional = room;
        if (notional < SLICE) break;
        p.lastBuyBar = barsSeen;
        spentThisReply += SLICE;
        planned += SLICE;
        orders.push({
          side: 'buy',
          symbol,
          notional_quote_units: SLICE,
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        });
      }
    }
  }
  return orders;
}

await runBars({ onBatch });
