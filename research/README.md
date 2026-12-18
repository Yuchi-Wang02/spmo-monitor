# Research notes

Short studies that use the same data as the dashboard. Each note has a script that reproduces every number and chart.

| Note | Question | Headline |
|---|---|---|
| [01 · The autumn 2026 momentum unwind](01-momentum-unwind-2026.md) | Where did SPMO's 27% drawdown come from? | One theme, half the fund: the AI data-center chain explains −11.9 of −12.0 pp since the Sep rebalance |
| [02 · SPMO vs MTUM](02-spmo-vs-mtum.md) | Same factor, why such different results? | $1 → $5.67 vs $4.25 since 2016; the gap comes from caps, signal speed and rebalance timing |
| [03 · Does the lagging signal predict anything?](03-reversal-signal-backtest.md) | Is "momentum lagging" a forecast? | No: −0.4 pp over the next month, t = −0.7, 20 events in ten years. A description, not a trading rule |

Run them from this folder with the project's virtual environment:

```bash
pip install -r requirements.txt
python momentum_unwind.py
python spmo_vs_mtum.py
python reversal_backtest.py
```
