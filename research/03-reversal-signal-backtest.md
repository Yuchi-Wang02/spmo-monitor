# Does the "momentum lagging" signal predict anything? (No, and that is useful to know)

*Data 2015-11 → 2026-12-18 · script: [`reversal_backtest.py`](reversal_backtest.py) · raw numbers: [`reversal_backtest.json`](reversal_backtest.json)*

## Question

The dashboard labels momentum as **lagging** when SPMO trails SPY by 3 percentage points or more over 21 trading days. It adds **reversal** when, at the same time, the holdings' past momentum and recent returns are negatively rank-correlated.

Does a lagging signal tell you SPMO will keep trailing, or bounce back? I can test the ETF half over ten years. The rank-correlation half needs historical holdings lists, which are not freely available, so it is not tested here.

## Method

- Compute the daily 21-day return gap, SPMO minus SPY.
- An **event** is the first day the gap falls to −3 pp or below. Further days in the same episode, within 21 trading days, are ignored so one sell-off is not counted many times.
- Measure SPMO's return relative to SPY over the next 21 and 63 trading days.
- Compare with the same measure on every day (the baseline), and with the mirror signal: the gap first rising to +3 pp or above ("leading").

![Events](img/reversal_gap_events.png)

## Results

| Next … trading days, SPMO minus SPY | Lagging signal | Leading signal | Any day |
|---|---:|---:|---:|
| Events | 20 | 29 | 2,772 days |
| 21 days, average | −0.43 pp | +0.56 pp | +0.24 pp |
| 21 days, share of events where SPMO trailed | 55% | 38% | 44% |
| 21 days, t-statistic of the average | −0.7 | +0.9 | |
| 63 days, average | +0.14 pp | +0.92 pp | +0.81 pp |
| 63 days, share where SPMO trailed | 47% | 38% | 42% |

![Forward returns](img/reversal_forward_returns.png)

- **After a lagging signal, SPMO did slightly worse than usual over the next month** (−0.4 pp against +0.2 pp on an average day), and trailed SPY in 55% of cases. The difference is small and well within noise (t = −0.7, 20 events).
- **Over three months there was no effect at all.** After a lagging signal SPMO beat SPY by +0.1 pp on average; the baseline was +0.8 pp.
- **The leading signal looks a little better** (+0.6 pp over 21 days, +0.9 pp over 63), but it is not significant either.

## What this means

1. **The signal describes; it does not forecast.** "Momentum is lagging" is a true statement about the past month, not a prediction for the next. On the dashboard it belongs in the context panel, not in a buy or sell rule. That is how it is used.
2. **Twenty events in ten years is very little evidence.** Even a real effect of 1–2 pp would be hard to detect. A bigger test would need the full index history or other momentum funds.
3. **What would make it predictive?** The untested half, the rank correlation inside the fund, is the more specific signal: it separates "the market rotated away" from "the factor itself broke". Testing it needs point-in-time holdings, which is the obvious next step.

*Overlapping windows inflate the "any day" t-statistic, so it is not reported. No transaction costs. Not investment advice.*
