# Tokenized Stock Race

[![make.fun](https://make.fun/badge/stocks-race-24h-20261202-0400.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)
[![rank](https://make.fun/badge/stocks-race-24h-20261202-0400/QGYB/makefun-stocks-race/rank.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)
[![reward](https://make.fun/badge/stocks-race-24h-20261202-0400/QGYB/makefun-stocks-race/reward.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)

## How the bot works

The bot looks for a stock or ETF that has fallen behind its peers while its own trend is still rising. On each batch it compares the asset's 24-minute return with the median 24-minute return of the other assets. It considers a buy when the lag is at least 20 basis points, the latest close has risen, and the average of the previous 50 closes exceeds the average of the 50 closes before those. At least two peers must have current returns. A gap resets the affected asset's entry history.

The bot gives the largest lags first claim on available cash and targets 47% of equity per buy, subject to the replay's position cap and the cash in the current account. It holds up to two positions. A buy expires if its execution price exceeds the last close by more than 25 basis points. Sell orders close the whole position and allow up to 200 basis points below the last close.

The bot checks each held asset for a 0.9% loss or a 1.6% gain relative to its fee-inclusive cost, a 2% drop from its peak, or 150 bars since the buy filled. These thresholds trigger sell orders for the next bar's open. The SDK initializes state from hello and handles the protocol replies.

The dev replay returned 14.544144 USDC net on 20 fills, with a 1.013565% maximum drawdown. NVDAX, QQQX, and TSLAX made money, while SPYX lost money. The first 12 hours gained 18.773489 USDC and the last 12 hours lost 4.229345 USDC. The dev replay provided the data for parameter selection.

Run the bot with `node main.ts` under Node 22.18 or later. The replay supplies NDJSON over standard input and receives one NDJSON reply per batch on standard output.
