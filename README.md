<div align="center">

<img src="docs/assets/cover.png" alt="SPMO Momentum Monitor: desktop dashboard and mobile stock drawer" width="100%">

# SPMO Momentum Monitor

**A real-time dashboard and research notebook for the Invesco S&P 500 Momentum ETF.**<br>
It answers one question every trading day: *is momentum still working, and who is driving it?*

[![Live demo](https://img.shields.io/badge/Live_demo-open-007aff?style=for-the-badge)](https://yuchi-wang02.github.io/spmo-monitor/)
&nbsp;
[![Research notes](https://img.shields.io/badge/Research-3_notes-ff9500?style=for-the-badge)](research/README.md)
&nbsp;
[![中文说明](https://img.shields.io/badge/中文说明-README-34c759?style=for-the-badge)](README.zh-CN.md)

![Python](https://img.shields.io/badge/Python-3.12+-3776AB?logo=python&logoColor=white)
![yfinance](https://img.shields.io/badge/data-yfinance-6001D2)
![No frameworks](https://img.shields.io/badge/front--end-vanilla_JS_+_SVG-f7df1e?logo=javascript&logoColor=black)
![Demo refresh](https://img.shields.io/badge/demo-refreshed_every_trading_day-34c759)
![License](https://img.shields.io/badge/license-MIT-lightgrey)

</div>

---

## Why this exists

Momentum ETFs look simple from the outside: buy what went up. Inside, SPMO holds about 100 stocks, and in 2026 half of its weight sat in one theme, the AI data-center supply chain. When that trade unwound, the fund fell 27% while the S&P 500 fell 7%. Brokerage apps show the price. They don't show *why*.

This project puts the "why" on one page: which holdings moved the fund, whether money is rotating away from momentum, how much of the excess return came from sector bets versus stock picks, and what any single stock looks like up close. It updates every 60 seconds from free market data, runs on a laptop or a $6 server, and switches between Chinese and English.

## Findings

What the dashboard and the [research notes](research/README.md) showed in autumn 2026:

<img src="research/img/unwind_ai_vs_rest.png" alt="AI data-center chain vs the rest of SPMO's holdings since the September 2026 rebalance" width="100%">

1. **One theme, half the fund, almost all the damage.** After the Sep 18 rebalance, 28 AI data-center stocks were 49.6% of the fund. They returned −24.0% through Dec 18; the other 71 holdings returned −0.1%. The theme explains −11.9 of the basket's −12.0 pp. [Note 1 →](research/01-momentum-unwind-2026.md)
2. **Two momentum ETFs, very different results.** Since 2016, $1 in SPMO grew to $5.67 and $1 in MTUM to $4.25, even though their daily returns are 0.92 correlated. The gap comes from index rules: position caps, signal speed and rebalance timing. [Note 2 →](research/02-spmo-vs-mtum.md)
3. **"Momentum is lagging" describes, it does not forecast.** Across 20 lagging episodes since 2015, SPMO's next month relative to SPY averaged −0.4 pp (t = −0.7). The dashboard therefore shows the signal as context, not as a trading rule. [Note 3 →](research/03-reversal-signal-backtest.md)

## Tour

<table>
<tr>
<td valign="top"><img src="docs/assets/01-overview.png" width="430" alt="Price, intraday chart and key metrics"><br><b>Today at a glance.</b> Live price, intraday path against SPY, breadth, volume, excess return and days until the next rebalance.</td>
<td valign="top"><img src="docs/assets/03-heatmap.png" width="430" alt="Holdings heatmap grouped by sector"><br><b>99-stock heatmap.</b> Area is weight; colour is today, a range, relative to SPY, momentum score, or distance from the 52-week high.</td>
</tr>
<tr>
<td valign="top"><img src="docs/assets/02-rotation.png" width="430" alt="Style rotation, relative strength and dispersion"><br><b>Factor rotation.</b> 13 style ETFs ranked, ratio lines against SPY, dispersion with its one-year percentile, a momentum-reversal test and the AI-chain split.</td>
<td valign="top"><img src="docs/assets/04-stock-drawer.png" width="430" alt="Stock detail drawer"><br><b>Click any ticker.</b> A drawer with the intraday path, price and moving averages, returns against SPMO and SPY, weight and contribution, momentum rank, health checks, fundamentals and news.</td>
</tr>
<tr>
<td valign="top"><img src="docs/assets/08-attribution.png" width="430" alt="Brinson excess-return attribution"><br><b>Where the excess return came from.</b> Brinson attribution splits SPMO's return over the S&P 500 into sector allocation, stock selection and interaction, by sector and window.</td>
<td valign="top"><img src="docs/assets/05-health.png" width="430" alt="Portfolio health check"><br><b>Portfolio health.</b> Relative performance and drawdown, momentum breadth, beta, tracking error, capture ratios, and the names likely to drop at the next rebalance.</td>
</tr>
<tr>
<td valign="top"><img src="docs/assets/06-mobile.png" width="208" alt="Mobile layout"> <img src="docs/assets/07-mobile-drawer.png" width="208" alt="Mobile stock drawer"><br><b>Works on a phone.</b> Same page in one column; the stock drawer becomes a bottom sheet.</td>
<td valign="top"><img src="research/img/mtum_growth.png" width="430" alt="SPMO vs MTUM growth of $1"><br><b>Research notes.</b> Each note has a script that reproduces every number and chart from public data.</td>
</tr>
</table>

## What's on the page

The page is ordered the way you'd ask questions while watching the market. A sticky bar with the live price and section links appears once you scroll, and a 中文 / EN switch sits in the filter row.

| Section | Question it answers | Highlights |
|---|---|---|
| **Today** | How is SPMO doing right now? | Price card, intraday vs SPY, 6 KPI tiles, index and sector board, top and bottom movers, rule-based market commentary |
| **Factor rotation** | Is money leaving momentum? | Style-ETF bars over 1/5/21/63 days, ETF ÷ SPY lines, dispersion percentile, Spearman reversal test, AI data-center chain vs the rest |
| **Holdings** | Who moved the fund? | Squarified treemap with 5 colour metrics, contribution in basis points, active sector weights vs the S&P 500 |
| **Portfolio health** | Is the factor still healthy, and why did the fund beat or trail the market? | Relative performance and drawdown, breadth, z-score histogram, beta / tracking error / capture, Brinson attribution, rebalance watch-list |
| **News & watchpoints** | What should I keep an eye on? | Holding and market headlines, earnings in the next two weeks, rule-triggered alerts |
| **Stock drawer** | What about this one stock? | Opens from any ticker; `#stock=MU` links are shareable; ← → steps through holdings by weight; Esc closes |

## My role and how it was built

I'm Yuchi Wang, an M.S. student in Business Analytics and AI at Johns Hopkins Carey Business School, with a B.S. in Business Administration (Accounting, Logistics Management) from Ohio State. I started this project to understand a fund I was watching, and kept adding the views I found myself wanting.

- **What I did:** framed the questions, chose and defined every metric (contribution, rotation regime, dispersion, the reversal test, Brinson attribution), checked numbers against independent sources such as Invesco's holdings file and the index methodology documents, wrote the research notes, and directed and reviewed the build.
- **How the code was written:** with an AI coding assistant (Claude Code), which is why Claude appears as a co-author on the commits. I owned the questions, the definitions and the verification; the assistant sped up the implementation.

## How it works

```mermaid
flowchart LR
    Y[(Yahoo Finance)] -->|1-min bars, 1-year daily, RSS| S
    H[holdings.csv<br/>Invesco full holdings] --> S
    subgraph S [server.py · background refresh thread]
      D[data.py<br/>returns, momentum z, breadth, RSI]
      A[analysis.py<br/>market, rotation, attribution, commentary]
      K[stock.py<br/>on-demand stock detail]
    end
    S -->|/api/snapshot every 60 s| P[static/ page<br/>vanilla JS + hand-drawn SVG]
    S -->|/api/stock/T on click| P
    S -.->|tools/build_demo.py, daily GitHub Action| G[docs/ static demo<br/>GitHub Pages]
```

- **One background thread, one snapshot.** `server.py` refreshes quotes every 60 s, daily history every 30 min and news every 10 min, and keeps the latest snapshot in memory. The page polls one JSON endpoint and redraws.
- **No front-end framework.** Every chart (treemap, diverging bars, line charts, histograms, crosshair tooltips) is drawn by hand in SVG. The page has no build step.
- **Commentary without an LLM.** The market, portfolio and rotation write-ups are template sentences filled from the numbers, in Chinese and English, so they are deterministic and cheap to run.
- **Two languages, one renderer.** The page draws in Chinese; `static/i18n.js` swaps phrases for English from a dictionary as the page renders and restores them when you switch back.
- **A demo that refreshes itself.** GitHub Pages can't run Python, so a GitHub Action starts the server after each US trading day, exports a snapshot plus every clickable stock's detail, and publishes it to Pages without adding commits to the repository.

## Methodology notes

| Metric | Definition |
|---|---|
| Momentum z-score | 12-month return excluding the latest month, divided by annualised volatility, standardised across holdings. An approximation of the S&P Momentum Index score, not the official one. |
| Rotation regime | *Momentum reversal* when SPMO trails SPY by ≥ 3 pp over 21 days **and** the holdings' rank correlation between past momentum and 21-day return is ≤ −0.3. *Lagging* if only the first holds; *continuing* if SPMO leads by ≥ 3 pp with a non-negative correlation. |
| Dispersion | Cross-sectional standard deviation of holdings' daily returns, ranked against its own one-year history. |
| Reversal test | Spearman rank correlation (rank-then-Pearson, no SciPy) between 12−1 momentum and 1/5/21/63-day returns. Negative means yesterday's winners are today's losers. |
| Brinson attribution | Brinson-Fachler with current weights. Benchmark sector weights come from SPY; sector returns from the 11 SPDR sector ETFs. Allocation = (w<sub>p</sub> − w<sub>b</sub>)(R<sub>b,s</sub> − R<sub>b</sub>), selection = w<sub>b</sub>(R<sub>p,s</sub> − R<sub>b,s</sub>), interaction = (w<sub>p</sub> − w<sub>b</sub>)(R<sub>p,s</sub> − R<sub>b,s</sub>). The three sum exactly to the model's excess return; the gap to the ETFs' actual returns is shown next to it. |
| AI data-center chain | A hand-maintained tag list in `analysis.py` (chips, memory, equipment, optics, servers, power and cooling, construction, cloud). Not an official classification. |
| Split guard | On a split day Yahoo can quote the new share count before history is adjusted. If price ÷ previous close is near 1/k for a common k, history is rescaled first. |

## Run it

```bash
git clone https://github.com/Yuchi-Wang02/spmo-monitor.git
cd spmo-monitor
./start.command          # creates .venv, installs requirements, starts the server
# open http://127.0.0.1:8765  (the first load takes about a minute); add ?lang=en for English
```

To run it on a server, copy [`deploy/spmo-monitor.service`](deploy/spmo-monitor.service) into systemd and set `SPMO_HOST=0.0.0.0`. A 1-vCPU / 1 GB machine is plenty (about 130 MB resident). Steps are in the [Chinese README](README.zh-CN.md#部署到服务器).

The online demo is rebuilt by [`.github/workflows/refresh-demo.yml`](.github/workflows/refresh-demo.yml) after each trading day. To rebuild it by hand, start the server and run `.venv/bin/python tools/build_demo.py`.

## Project layout

```
server.py            HTTP server + refresh loop (/api/snapshot, /api/stock/<T>)
data.py              downloads and per-holding metrics
analysis.py          market overview, news, earnings, portfolio stats, rotation, attribution, commentary
commentary_en.py     English versions of the rule-based commentary
stock.py             on-demand stock detail with small TTL caches
holdings.csv         Invesco "Complete Holdings" export (replace after each March/September rebalance)
static/              index.html, style.css, app.js, i18n.js
research/            three notes, their scripts and charts
tools/build_demo.py  exports the static GitHub Pages demo into docs/
deploy/              systemd unit template
```

## Disclaimer

For learning and research only. This is not investment advice. Market data comes from Yahoo Finance through `yfinance` and is delayed about a minute. Not affiliated with Invesco, MSCI or S&P Dow Jones Indices.

---

<div align="center"><sub>Built by <a href="https://github.com/Yuchi-Wang02">@Yuchi-Wang02</a> · MIT License</sub></div>
