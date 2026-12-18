# The autumn 2026 momentum unwind: one theme, half the fund, almost all the damage

*Data through 2026-12-18 · script: [`momentum_unwind.py`](momentum_unwind.py) · raw numbers: [`momentum_unwind.json`](momentum_unwind.json)*

## Summary

- **From its June 22 peak to the November 20 trough, SPMO fell 26.8%. The S&P 500 (SPY) fell 7.1%, and the equal-weight S&P 500 (RSP) barely moved (−0.7%).**
- **The loss came from one theme.** After the September 18 rebalance, 28 "AI data-center chain" stocks made up 49.6% of the fund. They returned −24.0% through December 18; the other 71 holdings returned −0.1%. The AI chain accounts for −11.9 pp of the basket's −12.0 pp.
- **Momentum reversed inside the fund, not just against the market.** From November 2 to December 1, the rank correlation between each holding's past momentum and its last-21-day return was at or below −0.3 on 18 trading days. Over that stretch, the stocks that had risen most were falling most.
- **Nothing in the index rules could react before March.** SPMO only changes its holdings on the third Friday of March and September, so the September list rode the whole drawdown.

## 1. What happened to prices

![Indexed paths](img/unwind_paths.png)

| Indexed to Jun 22 peak | SPMO | MTUM | SMH (semis) | SPY | RSP (equal-weight) |
|---|---:|---:|---:|---:|---:|
| Peak → Nov 20 trough | −26.8% | −30.0% | −40.2% | −7.1% | −0.7% |
| Peak → Dec 18 | −19.8% | −21.7% | −30.0% | −2.2% | +3.1% |
| Trough → Dec 18 | +9.6% | +11.9% | +17.0% | +5.2% | +3.8% |

Both momentum ETFs tracked semiconductors, not the market. The equal-weight index, which owns the "average" S&P 500 stock, held near its high the whole time. This was a narrow sell-off in last year's winners, not a broad bear market.

## 2. Where the loss came from

![AI chain vs rest](img/unwind_ai_vs_rest.png)

The holdings list is fixed between rebalances, so from Sep 18 onward a buy-and-hold basket of the current list is a fair stand-in for the fund.

| Since Sep 18 rebalance | Stocks | Weight | Return | Contribution to the basket |
|---|---:|---:|---:|---:|
| AI data-center chain | 28 | 49.6% | −24.0% | −11.9 pp |
| Everything else | 71 | 50.4% | −0.1% | −0.1 pp |
| All holdings | 99 | 100% | −12.0% | −12.0 pp |

At the November 20 low the AI chain was down 36.3% while the rest was down only 3.2%.

- **Worst holdings since the rebalance:** SNDK −60.1%, INTC −46.4%, DELL −37.7%, TER −32.9%, LRCX −31.7%. All five are memory, chips, servers or chip equipment.
- **Best holdings:** BIIB +39.0%, PANW +34.1%, CASY +30.7%, MPWR +26.1%, DD +20.2%. Only one of these is in the AI chain.

The "AI data-center chain" is my own tag list (chips, memory, equipment, optics, servers, power and cooling, construction, cloud), kept in `analysis.py`. It is not an official classification.

## 3. Did momentum reverse inside the fund?

![Rank correlation](img/unwind_rank_corr.png)

Each day I rank the holdings by their 12-minus-1-month risk-adjusted momentum and by their last 21-day return, and correlate the two rankings (Spearman). Positive means winners keep winning; negative means yesterday's winners are today's losers.

- **Since Sep 18:** the correlation fell to −0.49 on November 5, and was at or below −0.3 on 18 of 65 trading days, all between November 2 and December 1.
- **Earlier, in July:** it reached −0.72. Treat that with care. Before September 18 the chart applies today's list backwards, so those stocks were partly *selected because* they survived the summer (look-ahead).
- **Now:** by mid-December it was back near zero (−0.10). The reversal has paused, though prices have not recovered.

## What this means

1. **A momentum ETF is a bet on whatever has been working.** In 2026 that was one theme. Diversification across 99 names hid a single concentrated exposure of about 50%.
2. **"Momentum vs SPY" alone is not enough to monitor.** The useful signals were the theme split, the equal-weight index and the rank correlation inside the fund. That is why they are on the dashboard.
3. **Rebalance timing matters.** The index cannot cut the theme until the March 2027 rebalance. MTUM, which rebalances in May and November, had a chance to respond in late November (see [note 2](02-spmo-vs-mtum.md)).

*Limitations: daily closes, buy-and-hold weights from the Oct 28 holdings file, no transaction costs. Not investment advice.*
