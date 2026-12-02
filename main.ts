import { BPS, runBars, type OrderInput } from './vendor/makefun-bars.ts';

const RETURN_BARS = 24;
const TREND_BARS = 50;
const HISTORY_BARS = 2 * TREND_BARS + 1;
const LAG_TRIGGER = 0.002;
const WEIGHT_BPS = 4700n;
const MAX_POSITIONS = 2;
const STOP = -0.009;
const TARGET = 0.016;
const TRAIL = 0.02;
const HOLD_BARS = 150;

type Series = { closes: number[]; lastSeq: number };
type Trade = { openedSeq: number; peak: number };
type Signal = { symbol: string; lag: number };
const series = new Map<string, Series>();
const trades = new Map<string, Trade>();

function mean(closes: number[], start: number, end: number): number {
  let sum = 0;
  for (let i = start; i < end; i++) sum += closes[i];
  return sum / (end - start);
}

function entrySignals(seq: number): Signal[] {
  const returns = new Map<string, number>();
  const recovering: string[] = [];
  for (const [symbol, history] of series) {
    const { closes, lastSeq } = history;
    if (lastSeq !== seq || closes.length !== HISTORY_BARS) continue;
    const close = closes[HISTORY_BARS - 1];
    returns.set(symbol, close / closes[HISTORY_BARS - 1 - RETURN_BARS] - 1);
    if (close > closes[HISTORY_BARS - 2] &&
        mean(closes, TREND_BARS, 2 * TREND_BARS) > mean(closes, 0, TREND_BARS)) {
      recovering.push(symbol);
    }
  }
  const signals: Signal[] = [];
  for (const symbol of recovering) {
    const peers = [...returns].filter(([peer]) => peer !== symbol).map(([, value]) => value);
    if (peers.length < 2) continue;
    peers.sort((a, b) => a - b);
    const middle = Math.floor(peers.length / 2);
    const median = (peers[middle] + peers[Math.floor((peers.length - 1) / 2)]) / 2;
    const lag = median - returns.get(symbol)!;
    if (lag >= LAG_TRIGGER) signals.push({ symbol, lag });
  }
  return signals.sort((a, b) => b.lag - a.lag);
}

await runBars({
  onHello(state) {
    for (const { symbol } of state.hello.symbols) {
      series.set(symbol, { closes: [], lastSeq: -2 });
    }
  },
  onBatch(state, batch) {
    const orders: OrderInput[] = [];
    let slots = Math.min(MAX_POSITIONS, state.hello.caps.max_open_positions) - state.positions.size;
    const orderCap = state.hello.caps.max_orders_per_bar;
    for (const bar of batch.bars) {
      const history = series.get(bar.symbol)!;
      if (history.lastSeq !== batch.seq - 1) history.closes.length = 0;
      history.closes.push(Number(bar.c));
      if (history.closes.length > HISTORY_BARS) history.closes.shift();
      history.lastSeq = batch.seq;
    }
    for (const fill of batch.fills) {
      if (fill.status !== 'filled') continue;
      if (fill.side === 'sell') trades.delete(fill.symbol);
      else trades.set(fill.symbol, {
        // The fill arrives with the batch for the bar where it executed.
        openedSeq: batch.seq,
        peak: Number(state.latest.get(fill.symbol)!.o),
      });
    }
    if (state.warmingUp) return orders;

    for (const bar of batch.bars) {
      const { symbol } = bar;
      const position = state.positions.get(symbol);
      const trade = trades.get(symbol);
      if (!position || !trade || orders.length >= orderCap) continue;
      const close = Number(bar.c);
      trade.peak = Math.max(trade.peak, close);
      const gain = Number(state.value(symbol, position.qty)) / Number(position.cost) - 1;
      if (gain <= STOP || gain >= TARGET || close / trade.peak - 1 <= -TRAIL ||
          batch.seq - trade.openedSeq >= HOLD_BARS) {
        orders.push({ side: 'sell', symbol, qty: position.qty, max_slippage_bps: 200 });
      }
    }

    let cash = state.cash;
    const stake = state.equity * WEIGHT_BPS / BPS;
    const minimum = BigInt(state.hello.fees.min_notional_quote_units);
    for (const { symbol } of entrySignals(batch.seq)) {
      if (slots <= 0 || orders.length >= orderCap || cash * 5n < stake * 4n) break;
      if (state.positions.has(symbol)) continue;
      const amount = [stake, cash, state.weightRoom(symbol)].reduce((a, b) => a < b ? a : b);
      if (amount < minimum) continue;
      orders.push({ side: 'buy', symbol, notional_quote_units: amount, max_slippage_bps: 25 });
      cash -= amount;
      slots--;
    }
    return orders;
  },
});
