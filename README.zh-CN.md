# SPMO 动量监控台

[English](README.md) · **中文** · [在线演示](https://yuchi-wang02.github.io/spmo-monitor/?lang=zh) · [研究笔记](research/README.md)

![SPMO 动量监控台](docs/assets/cover.png)

Invesco S&P 500 Momentum ETF（SPMO）的实时监控页，加上三篇用同一套数据做的研究笔记。页面按看盘的问题顺序分六块：今日行情（价格、大盘、板块、涨跌榜）→ 风格轮动（钱往哪流、分化度、AI 链）→ 持仓（热力图、贡献度、板块偏离）→ 组合体检（相对表现、动量因子、组合指标、超额收益归因、再平衡观察）→ 新闻与看点 → 数据说明。滚动后顶部有一条带现价的吸顶导航，点任意代码可打开个股抽屉，筛选栏右侧可以切换中文 / English。行情来自 Yahoo Finance（通过 `yfinance`），在本机运行，浏览器打开即可。

## 研究发现

2026 年秋天，监控页和[研究笔记](research/README.md)看到的三件事：

1. **一个主题，半个基金，几乎全部的损失。** 9 月 18 日再平衡后，28 只 AI 数据中心链股票占 49.6% 权重，到 12 月 18 日跌 24.0%；其余 71 只是 −0.1%。组合 −12.0 pp 里有 −11.9 pp 来自这条链。[笔记 1](research/01-momentum-unwind-2026.md)
2. **同是动量 ETF，结果差很多。** 2016 年以来 1 美元在 SPMO 变成 5.67 美元，在 MTUM 是 4.25 美元，两者日收益相关性 0.92。差距来自指数规则：单股上限、信号快慢和换仓时点。[笔记 2](research/02-spmo-vs-mtum.md)
3. **"动量落后"是描述，不是预测。** 2015 年以来 20 次落后信号之后，SPMO 下一个月相对 SPY 平均 −0.4 pp（t = −0.7）。所以页面把它当背景信息，不当交易规则。[笔记 3](research/03-reversal-signal-backtest.md)

## 我的角色

我是王语迟（Yuchi Wang），约翰斯·霍普金斯大学凯瑞商学院商业分析与人工智能硕士在读，本科是俄亥俄州立大学工商管理（会计、物流管理）。我提出问题、定义每个指标（贡献度、轮动状态、分化度、反转检验、Brinson 归因），用 Invesco 持仓文件和指数方法论文件等独立来源核对数字，写研究笔记，并主导和审阅整个开发。代码是在 AI 编程助手（Claude Code）协助下写的，所以提交记录里有 Claude 作为合作者。

## 运行

1. 第一次使用：双击 `start.command`（或在终端里执行下面的命令）。脚本会自动创建虚拟环境并安装依赖。

   ```bash
   git clone https://github.com/Yuchi-Wang02/spmo-monitor.git
   cd spmo-monitor && ./start.command
   ```

2. 看到 `SPMO 监控台已启动：http://127.0.0.1:8765` 后，在浏览器打开这个地址。第一次加载约需 1 分钟（要逐只查询成分股的板块归属，之后会缓存到 `sectors_cache.json`）。
3. 关闭：在终端按 `Ctrl+C`。

## 部署到服务器

同一套代码可以常驻在任何一台 Linux 服务器上（1 核 1 GB 足够，实际占用约 130 MB）：

1. 把项目放到 `/opt/spmo-monitor`，建一个独立用户：`sudo useradd --system --home /opt/spmo-monitor --shell /usr/sbin/nologin spmo`。
2. 建虚拟环境并安装依赖：`python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`，然后 `sudo chown -R spmo:spmo /opt/spmo-monitor`。
3. 复制 [`deploy/spmo-monitor.service`](deploy/spmo-monitor.service) 到 `/etc/systemd/system/`，执行 `sudo systemctl daemon-reload && sudo systemctl enable --now spmo-monitor`。
4. 监听地址由环境变量 `SPMO_HOST` 决定（服务器上设 `0.0.0.0`，本机默认 `127.0.0.1`），端口由 `SPMO_PORT` 决定。

页面没有登录，知道地址的人都能看；需要的话在前面加一层 nginx 基本认证。服务器上的 Yahoo 请求来自数据中心 IP，偶尔会被限流，页面会显示上一次成功的数据。

## 在线演示是怎么做的

GitHub Pages 只能放静态文件，跑不了 Python。[`tools/build_demo.py`](tools/build_demo.py) 会从正在运行的本地服务导出一份快照（主快照 + 所有可点击股票的详情）放进 `docs/`，页面检测到 `window.SPMO_DEMO` 时改读这些 JSON，并在顶部提示"这是静态快照"。演示默认英文，地址后加 `?lang=zh` 切到中文。

每个美股交易日收盘后，GitHub Action（[`.github/workflows/refresh-demo.yml`](.github/workflows/refresh-demo.yml)）会自动启动服务、导出快照并直接发布到 Pages（不往仓库里加提交），所以在线演示每天更新；如果 Yahoo 拦截了 GitHub 的服务器，就沿用 `docs/` 里已有的快照。手动更新：

```bash
.venv/bin/python tools/build_demo.py   # 先启动 server.py
```

## 文件

| 文件 | 作用 |
|---|---|
| `server.py` | 本地服务。后台线程定时刷新，前台提供页面和 `/api/snapshot` |
| `data.py` | 取数据与算指标：分钟线、日线、动量 z 值、均线宽度、52 周高、贡献度等 |
| `analysis.py` | 今日市场（指数、板块 ETF）、热点新闻（Yahoo RSS + Google News）、财报日历、组合指标（贝塔、相关性、跟踪误差、回撤、集中度）、风格轮动（风格 ETF 强弱、相对 SPY 强弱、分化度、动量反转检验、AI 数据中心链拆分），以及按数据套句生成的市场解读、组合解读、轮动解读和看点（不调用 AI） |
| `commentary_en.py` | 英文版的市场解读、组合解读、看点和轮动解读，规则与中文版一致 |
| `static/i18n.js` | 中英文切换：切到 English 时按词典把页面上的中文换成英文，切回时还原 |
| `research/` | 三篇研究笔记、生成图表和数字的脚本 |
| `stock.py` | 个股详情：点开某只股票时按需组装（区间收益、相对 SPMO / SPY、在组合里的权重与贡献、动量排名、均线 / RSI / 贝塔 / 回撤、基本面、新闻），供 `/api/stock/<代码>` |
| `holdings.csv` | 持仓名单与权重（见下） |
| `static/index.html` | 页面（苹果风格），每 60 秒从本机读取一次快照 |
| `sectors_cache.json` | 自动生成的板块归属缓存，可删除后重建 |
| `earnings_cache.json` | 自动生成的财报日期缓存，每天更新一次 |
| `start.command` | 双击启动 |
| `tools/build_demo.py` | 导出 GitHub Pages 用的静态演示到 `docs/` |
| `deploy/spmo-monitor.service` | Linux 服务器上的 systemd 配置模板 |

## 更新持仓名单

`holdings.csv` 现在是 Invesco 官网的 Complete Holdings 文件（截至 2026-10-28，99 只股票，权重合计 100%）。货币基金、现金、借券等非股票行会被自动跳过。以后更新：

1. 到 Invesco 官网 SPMO 产品页下载 Complete Holdings（CSV）。
2. 把下载的文件改名为 `holdings.csv` 覆盖本文件即可，程序能识别 Invesco 的表头（`Ticker`、`Company`、`% TNA`、`Class of shares`）。
3. 在文件末尾加一行备注说明日期，例如 `#as_of,2026-11-01,Invesco 官网`，页面会显示出来。

SPMO 每年 3 月和 9 月第三个周五收盘后再平衡，之后记得更新一次名单。程序每半小时会自动重读这个文件，不用重启。

## 参数

都在 `server.py` 开头：

- `PORT` / `HOST`：端口与监听地址，默认 8765、127.0.0.1，可用环境变量 `SPMO_PORT`、`SPMO_HOST` 覆盖。
- `QUOTE_INTERVAL`：报价刷新间隔，默认 60 秒。再短容易被 Yahoo 限流。
- `DAILY_INTERVAL`：日线、板块权重、规模的刷新间隔，默认 30 分钟。
- `NEWS_INTERVAL`：热点新闻的刷新间隔，默认 10 分钟。

## 数据说明与限制

- Yahoo 的美股报价约有 1 分钟延迟，分钟线按整分钟聚合。
- "盘中 / 盘前 / 盘后"按美东时间判断，不含交易所节假日；休市日会显示最近一个交易日的数据。
- 动量 z 值 = 近 12 个月（剔除最近 1 个月）收益 ÷ 年化波动，再在成分股之间标准化，是 S&P 动量指数方法的近似，不是官方得分。
- 板块偏离用 SPY 的板块权重代表 S&P 500，板块归属取自 Yahoo 的分类（与 GICS 略有差异）。
- 规模来自 Yahoo 的 `totalAssets`；费率字段若取不到则不显示。
- 超额收益归因（Brinson-Fachler）：用当前权重近似。基准的板块权重用 SPY，板块收益用 11 只 SPDR 板块 ETF；配置效应 = (组合板块权重 − 基准板块权重) × (板块收益 − 基准总收益)，选股效应 = 基准板块权重 × (持仓板块收益 − 板块收益)，交互效应 = 两个差的乘积。三者相加正好等于模型的超额收益，旁边同时显示两只 ETF 的实际收益作对照。
- 英文界面：页面的标签、说明和图表文字按 `static/i18n.js` 的词典替换；解读段落由服务器直接生成英文版（`commentary_en.py`）；英文界面下隐藏中文新闻标题。
- 热点新闻：持仓股新闻来自 Yahoo Finance RSS（前 15 大权重加当日异动前 5），大盘新闻来自 Google News（中文搜"美股 标普500"，英文搜 "stock market today S&P 500"）。标题里的持仓标签靠代码或公司名匹配，偶尔会漏标。
- 市场解读、组合解读、看点都是按当前数字套固定句式生成的，不是 AI 写的，也不是投资建议。
- 组合指标用 SPMO 自身的一年日线相对 SPY 计算：贝塔、相关性、跟踪误差、上行/下行捕获、最大回撤；集中度用持仓名单的权重算前十大占比和有效持股数（1 ÷ HHI）。
- 风格轮动：风格用 ETF 代表（MTUM 动量、RSP 等权、VTV 价值、VUG 成长、SPLV 低波、SPHB 高贝塔、IWM 小盘、SMH 半导体、IGV 软件），现价每分钟取，历史每半小时取。"轮动状态"按 SPMO 21 日相对 SPY 的差距和持仓内部的秩相关判定：跑输 3 pp 以上且秩相关 ≤ −0.3 为"动量反转"，只跑输为"动量落后"，跑赢 3 pp 以上为"动量延续"。
- 分化度 = 当前持仓名单单日收益的横截面标准差，历史部分按现在的名单回算（不是当时的名单）；板块极差 = 11 只板块 ETF 当日涨跌的最大值减最小值。
- 动量反转检验：持仓过去 12 个月（剔除最近 1 个月）的收益，与今日 / 5 日 / 21 日 / 63 日收益做 Spearman 秩相关；负值越大，说明"过去的赢家正在变成输家"。
- 个股详情（点击热力图、持仓快照条、涨跌榜、贡献度、AI 链表格里的代码，右侧滑出抽屉；Esc 关闭，← → 按权重顺序切换上一只 / 下一只，地址栏带 `#stock=代码` 可直接分享）：数字九成来自已有的快照和日线，只有该股新闻（Yahoo RSS，缓存 10 分钟）和市值 / 市盈率 / 行业（Yahoo 基本面，缓存 1 天）是点开时才取。"21 日贡献"用当前权重 × 21 日涨跌近似。非持仓的风向标（如 NVDA）也能点开，只是没有"在 SPMO 里的角色"。
- 拆股保护：ETF 拆股当天（如 2026-11-05 MTUM 4 拆 1），Yahoo 的现价已按新股本报价而日线历史可能还没调整，程序发现现价 ÷ 昨收接近 1/2、1/3、1/4、1/5、1/6、1/8、1/10、1/20（或反过来）时，会把历史按同一倍数折算后再算涨跌；等 Yahoo 调整完历史，保护自动失效。
- "AI 数据中心链"是本工具自定的标签（芯片、存储、设备、光网络、服务器、电力冷却、基建、云），在 `analysis.py` 的 `AI_CHAIN` 里维护，不是官方分类；表里标"非持仓"的是额外观察的风向标。
- 本页不构成投资建议。

> 本项目与 Invesco、S&P Dow Jones Indices 无关；行情来自 Yahoo Finance，仅供学习与研究。
