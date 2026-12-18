# SPMO vs MTUM: same factor, different rules, different results

*Data 2016-01-04 → 2026-12-18 · script: [`spmo_vs_mtum.py`](spmo_vs_mtum.py) · raw numbers: [`spmo_vs_mtum.json`](spmo_vs_mtum.json)*

## Summary

- **Both ETFs buy "stocks that went up", and their daily returns are 0.92 correlated. Yet $1 in SPMO grew to $5.67 and $1 in MTUM to $4.25.** That is 17.2% a year against 14.1%; MTUM did no better than the S&P 500 (14.2%).
- **SPMO won 8 of 11 calendar years** and led on 68% of rolling one-year windows (median lead +3.2 pp).
- **The gap comes from index rules, not from "better momentum".** SPMO allows bigger single positions, looks back only 12 months, rebalances on a different calendar and picks only from the S&P 500.

## Performance

![Growth of $1](img/mtum_growth.png)

| 2016-01-04 → 2026-12-18 | SPMO | MTUM | SPY |
|---|---:|---:|---:|
| Total return | +467% | +325% | +329% |
| Annual return | 17.2% | 14.1% | 14.2% |
| Volatility | 21.0% | 21.9% | 17.8% |
| Max drawdown | −30.9% | −34.1% | −33.7% |
| Beta vs SPY | 1.00 | 1.07 | 1.00 |

![Calendar years](img/mtum_calendar.png)

The gap is not steady. MTUM won 2017, 2019 and 2020; SPMO won big in 2021, 2022, 2023 and 2024 (+9, +8, +8, +13 pp). Those were years when the market's leadership sat in a few mega-caps, which SPMO's rules let it hold in size. In 2016 both returned 7.2%; early SPMO traded thinly, so its price did not move for days at a time.

## Why the rules matter

| | SPMO (S&P 500 Momentum) | MTUM (MSCI USA Momentum SR Variant) |
|---|---|---|
| Universe | S&P 500 | MSCI USA large and mid caps |
| Momentum signal | 12-month return, skipping the latest month | Average of 6- and 12-month returns, each skipping the latest month |
| Risk adjustment | ÷ volatility of daily returns over the same 12 months | ÷ 3-year volatility of weekly returns |
| Holdings | About 100 | Fixed at 125, with a buffer for existing holdings |
| Weighting | Market cap × momentum score | Parent-index weight × momentum score |
| Single-stock cap | Large (positions near 9% were observed after the 2026 rebalances) | 5% per issuer |
| Rebalance | 3rd Friday of March and September | End of May and November, plus extra rebalances when volatility spikes |

Sources: MSCI Momentum Indexes methodology; S&P Momentum Indices methodology; issuer holdings files. The SPMO cap is inferred from observed weights, not quoted from the rulebook.

How each rule shows up in the results:

1. **Concentration.** SPMO's top ten were about 51% of the fund in late 2026, compared with about 34% for MTUM (issuer holdings files, November 2026). When a few mega-caps lead, SPMO keeps more of them. That is the 2023–2024 gap.
2. **Signal speed.** MTUM's 6-month component reacts faster. That helps in sharp turns (2020) and hurts after short shocks. MTUM's late-May 2025 rebalance came right after the April tariff sell-off. A rolling regression shows its exposure tilting toward low-volatility stocks, and it trailed SPMO by about 5.5 pp over June and July as AI stocks rebounded.
3. **Calendar.** The two funds trade at different times of the year, so each is periodically "stuck" with an older list. In autumn 2026 SPMO held its September list through the whole unwind ([note 1](01-momentum-unwind-2026.md)).

## What this means

Choosing between "momentum ETFs" is really choosing a set of rules: how fast the signal moves, how concentrated it can get, and when it trades. Over this decade SPMO's rules happened to fit a market led by a few giant winners. If leadership broadens, MTUM's caps and faster signal may hold up better.

*Not investment advice. Past performance does not predict future results.*
