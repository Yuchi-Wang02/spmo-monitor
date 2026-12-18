<div align="center">

<img src="docs/assets/cover.png" alt="SPMO Momentum Monitor: desktop dashboard and mobile stock drawer" width="100%">

# SPMO Momentum Monitor

**A real-time, Apple-style dashboard for the Invesco S&P 500 Momentum ETF.**<br>
It answers one question every trading day: *is momentum still working, and who is driving it?*

[![Live demo](https://img.shields.io/badge/Live_demo-open-007aff?style=for-the-badge)](https://yuchi-wang02.github.io/spmo-monitor/)
&nbsp;
[![中文说明](https://img.shields.io/badge/中文说明-README-34c759?style=for-the-badge)](README.zh-CN.md)

![Python](https://img.shields.io/badge/Python-3.12+-3776AB?logo=python&logoColor=white)
![yfinance](https://img.shields.io/badge/data-yfinance-6001D2)
![No frameworks](https://img.shields.io/badge/front--end-vanilla_JS_+_SVG-f7df1e?logo=javascript&logoColor=black)
![License](https://img.shields.io/badge/license-MIT-lightgrey)

</div>

---

## Why this exists

Momentum ETFs look simple from the outside: buy what went up. Inside, SPMO holds about 100 stocks, and in 2026 roughly half of its weight sat in one theme, the AI data-center supply chain. When that trade unwinds, a momentum fund can fall 15% while the S&P 500 is flat. Brokerage apps show the price. They don't show *why*.

This dashboard puts the "why" on one page: which holdings moved the fund today, whether the market is rotating away from momentum, how concentrated the bet is, and what any single stock looks like up close. Everything updates every 60 seconds from free market data, and it runs on a laptop or a $6 server.

> The interface is in Chinese, written for a Chinese-speaking investor. The captions below explain each view in English.

## Tour

<table>
<tr>
<td width="50%"><img src="docs/assets/01-overview.png" alt="Price, intraday chart and key metrics"></td>
<td width="50%"><img src="docs/assets/03-heatmap.png" alt="Holdings heatmap grouped by sector"></td>
</tr>
<tr>
<td><b>Today at a glance.</b> Live price, intraday path against SPY, breadth, volume, excess return and days until the next rebalance.</td>
<td><b>99-stock heatmap.</b> Area is weight, colour is the chosen metric: today, a range, relative to SPY, momentum score, or distance from the 52-week high.</td>
</tr>
<tr>
<td><img src="docs/assets/02-rotation.png" alt="Style rotation, relative strength and dispersion"></td>
<td><img src="docs/assets/04-stock-drawer.png" alt="Stock detail drawer"></td>
</tr>
<tr>
<td><b>Factor rotation.</b> 13 style ETFs ranked, ratio lines against SPY, cross-sectional dispersion with its one-year percentile, a momentum-reversal test and the AI-chain split.</td>
<td><b>Click any ticker.</b> A drawer slides in with the intraday path, price and moving averages, returns against SPMO and SPY, the stock's weight and contribution, momentum rank, health checks, fundamentals and news.</td>
</tr>
<tr>
<td><img src="docs/assets/05-health.png" alt="Portfolio health check"></td>
<td>
<table><tr>
<td width="50%"><img src="docs/assets/06-mobile.png" alt="Mobile layout"></td>
<td width="50%"><img src="docs/assets/07-mobile-drawer.png" alt="Mobile stock drawer"></td>
</tr></table>
</td>
</tr>
<tr>
<td><b>Portfolio health.</b> Relative performance and drawdown, momentum-factor breadth, beta, tracking error, capture ratios, effective number of holdings, and the names most likely to drop out at the next rebalance.</td>
<td><b>Works on a phone.</b> Same page, single column; the stock drawer becomes a bottom sheet.</td>
</tr>
</table>

## What's on the page

The page is ordered the way you'd ask questions while watching the market. A sticky bar with the live price and section links appears once you scroll.

| Section | Question it answers | Highlights |
|---|---|---|
| **Today** | How is SPMO doing right now? | Price card, intraday vs SPY, 6 KPI tiles, index and sector board, top and bottom movers, rule-based market commentary |
| **Factor rotation** | Is money leaving momentum? | Style-ETF bars over 1/5/21/63 days, ETF ÷ SPY lines, dispersion percentile, Spearman reversal test, AI data-center chain vs the rest |
| **Holdings** | Who moved the fund? | Squarified treemap with 5 colour metrics, contribution in basis points, active sector weights vs the S&P 500 |
| **Portfolio health** | Is the factor still healthy? | Relative performance and drawdown, % above 50/200-day averages, z-score histogram, beta / correlation / tracking error / capture, rebalance watch-list |
| **News & watchpoints** | What should I keep an eye on? | Holding and market headlines, earnings in the next two weeks, rule-triggered alerts |
| **Stock drawer** | What about this one stock? | Opens from any ticker; `#stock=MU` links are shareable; ← → steps through holdings by weight; Esc closes |

## How it works

```mermaid
flowchart LR
    Y[(Yahoo Finance)] -->|1-min bars, 1-year daily, RSS| S
    H[holdings.csv<br/>Invesco full holdings] --> S
    subgraph S [server.py · background refresh thread]
      D[data.py<br/>returns, momentum z, breadth, RSI]
      A[analysis.py<br/>market, rotation, portfolio stats, commentary]
      K[stock.py<br/>on-demand stock detail]
    end
    S -->|/api/snapshot every 60 s| P[static/ page<br/>vanilla JS + hand-drawn SVG]
    S -->|/api/stock/T on click| P
    S -.->|tools/build_demo.py| G[docs/ static demo<br/>GitHub Pages]
```

- **One background thread, one snapshot.** `server.py` refreshes quotes every 60 s, daily history every 30 min and news every 10 min, and keeps the latest snapshot in memory. The page polls one JSON endpoint and redraws.
- **No front-end framework.** Every chart (treemap, diverging bars, line charts, histograms, crosshair tooltips) is drawn by hand in SVG, about 800 lines of JavaScript. The page has no build step.
- **Commentary without an LLM.** The Chinese market, portfolio and rotation write-ups are template sentences filled from the numbers, so they are deterministic and cheap to run.
- **The live demo is a frozen snapshot.** GitHub Pages can't run Python, so `tools/build_demo.py` exports the snapshot plus every clickable stock's detail into `docs/`. The page switches to demo mode and says so in a banner.

## Methodology notes

| Metric | Definition |
|---|---|
| Momentum z-score | 12-month return excluding the latest month, divided by annualised volatility, standardised across holdings. An approximation of the S&P Momentum Index score, not the official one. |
| Rotation regime | *Momentum reversal* when SPMO trails SPY by ≥ 3 pp over 21 days **and** the holdings' rank correlation between past momentum and 21-day return is ≤ −0.3. *Lagging* if only the first holds; *continuing* if SPMO leads by ≥ 3 pp with a non-negative correlation. |
| Dispersion | Cross-sectional standard deviation of holdings' daily returns, ranked against its own one-year history. |
| Reversal test | Spearman rank correlation (rank-then-Pearson, no SciPy) between 12−1 momentum and 1/5/21/63-day returns. Negative means yesterday's winners are today's losers. |
| AI data-center chain | A hand-maintained tag list in `analysis.py` (chips, memory, equipment, optics, servers, power and cooling, construction, cloud). Not an official classification. |
| Split guard | On a split day Yahoo can quote the new share count before history is adjusted. If price ÷ previous close is near 1/k for a common k, history is rescaled first. |

## Run it

```bash
git clone https://github.com/Yuchi-Wang02/spmo-monitor.git
cd spmo-monitor
./start.command          # creates .venv, installs requirements, starts the server
# open http://127.0.0.1:8765  (the first load takes about a minute)
```

To run it on a server, copy [`deploy/spmo-monitor.service`](deploy/spmo-monitor.service) into systemd and set `SPMO_HOST=0.0.0.0`. A 1-vCPU / 1 GB machine is plenty (about 130 MB resident). Steps are in the [Chinese README](README.zh-CN.md#部署到服务器).

To refresh the online demo, start the server and run `.venv/bin/python tools/build_demo.py`.

## Project layout

```
server.py            HTTP server + refresh loop (/api/snapshot, /api/stock/<T>)
data.py              downloads and per-holding metrics
analysis.py          market overview, news, earnings, portfolio stats, rotation, commentary
stock.py             on-demand stock detail with small TTL caches
holdings.csv         Invesco "Complete Holdings" export (replace after each March/September rebalance)
static/              index.html, style.css, app.js
tools/build_demo.py  exports the static GitHub Pages demo into docs/
deploy/              systemd unit template
```

## Disclaimer

For learning and research only. This is not investment advice. Market data comes from Yahoo Finance through `yfinance` and is delayed about a minute. Not affiliated with Invesco or S&P Dow Jones Indices.

---

<div align="center"><sub>Built by <a href="https://github.com/Yuchi-Wang02">@Yuchi-Wang02</a> · MIT License</sub></div>
