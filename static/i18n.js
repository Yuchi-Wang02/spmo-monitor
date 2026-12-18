/* i18n.js —— 中英文切换。
   页面本身按中文绘制；切到 English 时，这里监视页面变化，把每段中文按词典换成英文（最长的词组先换），
   切回中文时还原。较长的解读段落不走词典，由服务器的 commentary_en 直接提供英文版。 */
(function(){
'use strict';
const D={
/* ---- 页头与导航 ---- */
'SPMO 动量监控台':'SPMO Momentum Monitor',
'SPMO 动量监控台 · 在线演示':'SPMO Momentum Monitor · Live demo',
'先看今天怎么样，再看钱往哪流、持仓里谁在动，最后给组合体检。点任何代码可看个股。':'How SPMO is doing today, where money is flowing, which holdings are moving, and how healthy the momentum factor is. Click any ticker for details.',
'今日行情':'Today','风格轮动':'Factor rotation','组合体检':'Portfolio health','新闻与看点':'News & watchpoints','数据说明':'About the data',
'连接本地服务…':'Connecting…','实时 · Yahoo Finance':'Live · Yahoo Finance','行情来自 Yahoo Finance，由 server.py 提供':'Quotes from Yahoo Finance via server.py',
'涨跌配色':'Colours','绿涨红跌（美股）':'Green up / red down (US)','红涨绿跌（A 股）':'Red up / green down (China)','蓝涨橙跌（色觉友好）':'Blue up / orange down (colour-blind safe)',
'暂停刷新':'Pause','继续刷新':'Resume','已暂停刷新':'Paused','回到顶部':'Back to top','页面区块':'Sections','全局筛选':'Filters','时间区间':'Range',
'持仓快照':'Holdings strip','价格主视图':'Price','关键指标':'Key metrics','今日市场与异动':'Market and movers','风格轮动与分化':'Rotation and dispersion',
'对象':'Set','持仓与贡献':'Holdings and contribution','热力图颜色指标':'Heatmap metric','新闻筛选':'News filter',
'上一只（←）':'Previous (←)','下一只（→）':'Next (→)','关闭（Esc）':'Close (Esc)','上一只':'Previous','下一只':'Next','关闭':'Close',
'休市':'Closed','盘前':'Pre-market','盘中':'Open','盘后':'After hours','更新':'Updated',
'数据加载中…':'Loading data…','数据加载中，请稍候':'Loading data, please wait','数据暂不可用，显示上一帧':'Data unavailable, showing the last frame',
'最近一次刷新失败：':'Last refresh failed: ','（显示的是上一帧）':' (showing the last frame)','Yahoo Finance · 每 60 s 刷新 · 报价':'Yahoo Finance · refresh every 60 s · quote',
'无法连接本地服务（server.py 是否在运行？）：':'Cannot reach the local server (is server.py running?): ','未连接':'Disconnected',
'在线演示：这是':'Live demo: a static snapshot from','ET 的静态快照，不会刷新。在本机运行 server.py 才能看到实时行情。':'ET. It does not refresh; run server.py locally for live quotes.',
'演示快照 · 交易日':'Demo snapshot · session','演示快照 · Yahoo Finance':'Snapshot · Yahoo Finance','在线演示：静态快照':'Live demo: static snapshot',
/* ---- 今日行情 ---- */
'价格、大盘与板块，以及今天的异动':'Price, market, sectors and today\u2019s movers','低':'Low','高':'High','日内区间':'Day range','开盘':'Open','昨收':'Prev close','成交量':'Volume',
'相对 SPY（今日）':'vs SPY (today)','30 日均量':'30-day avg volume','资产规模':'AUM','日内走势':'Intraday',
'相对昨收的涨跌幅 · 每分钟一点 · SPY 为参考 · 交易日':'Change vs previous close · 1 point per minute · SPY for reference · session',
'相对昨收的涨跌幅 · 每分钟一点 · SPY 为参考':'Change vs previous close · 1 point per minute · SPY for reference',
'等待行情…':'Waiting for quotes…','SPMO 日内走势':'SPMO intraday',
'涨跌家数（名单':'Advancers / decliners (','只）':' stocks)','平盘':'unchanged','为 30 日均量的':'vs 30-day avg:','交易日已过':'session elapsed',
'相对 SPY 超额（':'Excess vs SPY (','暂无区间数据':'No range data','费率':'Expense ratio','前十大持仓权重':'Top-ten weight','只合计':' stocks, total',
'距下次再平衡':'Next rebalance in','收盘后生效':'effective after the close',
'今日市场':'Market today','主要指数与板块 ETF · 每 60 秒刷新':'Major indices and sector ETFs · refresh every 60 s','暂无指数数据':'No index data','暂无板块数据':'No sector data',
'板块 ETF 今日涨跌':'Sector ETFs today','上涨板块':'Sectors up','下跌板块':'Sectors down','按 11 只 SPDR 板块 ETF 计算':'From the 11 SPDR sector ETFs','市场解读':'Market commentary',
'涨跌幅榜':'Top movers','持仓今日前 5 / 后 5 · 右侧为最近 24 分钟走势 · 点代码看个股':'Top and bottom 5 holdings today · last 24 minutes on the right · click a ticker',
'标普 500':'S&P 500','纳指 100':'Nasdaq 100','道指':'Dow','罗素 2000':'Russell 2000','VIX 波动率':'VIX','10 年期美债':'10-yr Treasury',
/* ---- 风格轮动 ---- */
'动量还在被追捧吗，钱往哪里去，分化有多严重':'Is momentum still in favour, where is money going, and how dispersed are returns?',
'风格强弱':'Style strength','风格与主题 ETF 的区间涨跌 · 现价每 60 秒，历史每 30 分钟':'Style and theme ETF returns · price every 60 s, history every 30 min',
'风格':'Styles','板块':'Sectors','上涨':'Up','下跌':'Down','相对区间起点收盘的涨跌幅；悬停看四个区间和距一年高点':'Return since the start of the window; hover for all four windows and distance from the 1-year high',
'轮动解读':'Rotation commentary','ETF ÷ SPY，区间起点 = 100 · 跟随页面顶部的区间选择':'ETF ÷ SPY, start = 100 · follows the range at the top',
'分化度':'Dispersion','持仓单日收益的横截面标准差（%）· 虚线 = 一年均值':'Cross-sectional std. dev. of daily holding returns (%) · dashed = 1-year average',
'动量反转检验与 AI 数据中心链':'Momentum-reversal test and the AI data-center chain',
'持仓过去 12−1 月的动量 vs 近期收益（秩相关）；AI 链 = 芯片、存储、设备、光网络、服务器、电力冷却、基建、云 · 点代码看个股':'Holdings\u2019 12−1 month momentum vs recent returns (rank correlation); AI chain = chips, memory, equipment, optics, servers, power & cooling, construction, cloud · click a ticker',
'SPMO 动量':'SPMO momentum','MTUM 动量':'MTUM momentum','标普等权':'S&P equal-weight','价值':'Value','成长':'Growth','低波动':'Low volatility','高贝塔':'High beta','半导体':'Semiconductors','软件':'Software',
'轮动状态':'Rotation regime','分化度（今日）':'Dispersion (today)','AI 链 vs 其余持仓（今日）':'AI chain vs rest (today)',
'动量反转':'Momentum reversal','动量落后':'Momentum lagging','动量延续':'Momentum continuing','无明显轮动':'No clear rotation',
'极高':'extreme','偏高':'elevated','正常':'normal','偏低':'low',
'风格数据暂不可用：':'Style data unavailable: ','暂无风格数据':'No style data','风格 ETF 区间涨跌':'Style ETF returns','距一年高点':'From 1-year high',
'11 只 SPDR 板块 ETF':'11 SPDR sector ETFs','风格与主题 ETF':'Style and theme ETFs','涨跌 · 现价每 60 秒，历史每 30 分钟':' return · price every 60 s, history every 30 min',
'暂无相对强弱数据':'No relative-strength data','相对 SPY 强弱':'Relative strength vs SPY','ETF ÷ SPY，起点 = 100 ·':'ETF ÷ SPY, start = 100 ·','（跟随顶部区间）':' (follows the range at the top)',
'等权 ÷ SPY':'Equal-wt ÷ SPY','低波 ÷ SPY':'Low-vol ÷ SPY','半导体 ÷ SPY':'Semis ÷ SPY',
'暂无分化度数据':'No dispersion data','持仓收益离散度':'Holdings return dispersion','持仓离散度':'Dispersion','板块极差':'Sector range','一年均值':'1-year average','均值':'avg',
'持仓单日收益的横截面标准差 · 今日':'Cross-sectional std. dev. of daily holding returns · today','· 一年第':'· 1-year percentile','百分位':'','· 板块极差':'· sector range','pp（均值':'pp (avg','· 橙色 = 超过均值 2 倍':'· orange = more than 2× the average',
'秩相关 · 今日':'Rank corr. · today','秩相关 · 5 日':'Rank corr. · 5 d','秩相关 · 21 日':'Rank corr. · 21 d','秩相关 · 63 日':'Rank corr. · 63 d',
'动量 vs 5 日收益':'momentum vs 5-day return','动量 vs 63 日收益':'momentum vs 63-day return','≤ −0.3 即动量反转':'≤ −0.3 means reversal',
'高 / 低动量三分之一 · 21 日':'Top / bottom momentum third · 21 d','按 12−1 月动量分三组':'terciles of 12−1 month momentum',
'AI 链权重':'AI-chain weight','AI 链 / 其余 · 今日':'AI chain / rest · today','AI 链 / 其余 · 21 日':'AI chain / rest · 21 d','权重加权':'weight-weighted','暂无 AI 链数据':'No AI-chain data',
'环节':'Segment','非持仓':'not held','芯片':'Chips','存储':'Memory','设备':'Equipment','网络':'Networking','光网络':'Optical networking','光模块':'Optics','光纤':'Fiber',
'服务器':'Servers','制造':'Manufacturing','电力冷却':'Power & cooling','电力设备':'Power equipment','核电':'Nuclear','电力':'Power','基建':'Construction','机电':'MEP','冷却':'Cooling',
'备用电源':'Backup power','基建设备':'Heavy equipment','云':'Cloud','应用':'Apps','AI 软件':'AI software',
/* ---- 持仓 ---- */
'谁在推动今天的 SPMO · 点任意格子或代码看个股':'Who is moving SPMO today · click any tile or ticker','持仓热力图':'Holdings heatmap',
'面积 = 权重，颜色 = 今日涨跌 · 按板块分组':'Area = weight, colour = today\u2019s change · grouped by sector','面积 = 权重，颜色 =':'Area = weight, colour =','· 按板块分组 ·':'· grouped by sector ·',
'只持仓，名单权重合计':' holdings, list weights total','今日涨跌':'today\u2019s change','区间涨跌':'range return','相对 SPY':'vs SPY','动量得分':'Momentum score','距 52 周高':'From 52-wk high',
'−20% 以下':'below −20%','接近 52 周高':'near 52-wk high','中性 ±':'Neutral within ±','% 以内为灰':'% is grey','一色渐深 = 得分越高':'darker = higher score','颜色深浅 = 幅度，方向见符号':'shade = size, sign = direction',
'等待持仓行情…':'Waiting for holdings quotes…','SPMO 持仓热力图':'SPMO holdings heatmap',
'今日贡献度':'Contribution today','权重 × 涨跌幅，单位 bp · 前 6 正 / 前 6 负':'Weight × change, in bp · top 6 positive / negative','贡献 (bp)':'Contrib. (bp)','贡献':'Contribution',
'板块偏离':'Sector tilt','持仓名单相对 S&P 500（SPY）的主动权重（pp）':'Active weight of the holdings vs the S&P 500 (SPY), in pp','超配':'Overweight','低配':'Underweight',
'板块主动权重':'Active sector weights','主动权重':'Active weight','持仓名单权重':'Holdings weight','S&P 500 权重':'S&P 500 weight','持仓名单':'Holdings',
'代码':'Ticker','名称':'Name','权重':'Weight','价格':'Price','今日':'Today','区间':'Range','动量 z':'Momentum z','动量 z 值':'Momentum z','时间':'Date','超额 (pp)':'Excess (pp)','涨跌':'Change','走势':'Trend',
'今日贡献':'Contribution today','量比（30 日）':'Volume ratio (30 d)','· 权重':'· weight','，权重':', weight',
'信息技术':'Tech','金融':'Financials','工业':'Industrials','可选消费':'Cons. Discretionary','通信服务':'Communication','医疗保健':'Health Care','必需消费':'Cons. Staples',
'公用事业':'Utilities','能源':'Energy','材料':'Materials','房地产':'Real Estate','其他':'Other',
/* ---- 组合体检 ---- */
'与 SPY 同轴比较，动量因子是否还健康，以及这个组合的性格':'SPMO vs SPY on one axis, momentum-factor health, and the fund\u2019s character',
'相对表现':'Relative performance','区间起点 = 100 · 同一坐标轴':'Start of range = 100 · same axis','起点 = 100 · 同一坐标轴 ·':'start = 100 · same axis ·','至':' to ',
'回撤（SPMO，区间内自最高点）':'Drawdown (SPMO, from the high within the range)','SPMO 与 SPY 相对表现':'SPMO vs SPY','超额':'Excess','SPMO 区间回撤':'SPMO drawdown','最大回撤':'Max drawdown',
'动量因子体检':'Momentum-factor health','宽度、得分分布与集中度 · 日线每 30 分钟更新':'Breadth, score distribution and concentration · daily data every 30 min',
'集中驱动':'Concentrated','强势扩散':'Broad strength','动量转弱':'Weakening','温和上行':'Moderate uptrend','动量状态':'Momentum state','前 10 大贡献占比':'Top-10 share of contribution',
'· 超买':'· overbought','· 超卖':'· oversold','成分股站上 50 日均线':'Holdings above 50-day average','成分股站上 200 日均线':'Holdings above 200-day average',
'距 52 周高不足 5% 的成分股':'Holdings within 5% of a 52-week high','▲ 低于':'▲ Below','% 警戒线，宽度偏弱':'% warning line: breadth is weak',
'需要一年以上的日线才能计算':'Needs more than a year of daily data','成分股动量 z 值分布（12−1 月风险调整收益，成分股间标准化）':'Holdings\u2019 momentum z-scores (risk-adjusted 12−1 month return, standardised across holdings)',
'动量 z 值分布':'Momentum z distribution','z 值':'z','成分股数':'Holdings','占比':'Share',
'组合指标':'Portfolio statistics','过去一年日线，相对 SPY':'Past year of daily data, vs SPY','组合解读':'Portfolio commentary','历史数据不足，暂无组合指标':'Not enough history for portfolio statistics',
'贝塔（相对 SPY）':'Beta (vs SPY)','日收益回归':'daily-return regression','相关性':'Correlation','与 SPY':'with SPY','跟踪误差':'Tracking error','年化':'annualised',
'同向日占比':'Same-direction days','与 SPY 同涨同跌':'moves with SPY','前十大权重':'Top-ten weight','只持仓':' holdings','一年收益':'1-year return','年化波动':'Annualised vol.',
'上行 / 下行捕获':'Up / down capture','有效持股数':'Effective holdings','过去':'Past ','个交易日（':' trading days (','），相对 SPY':'), vs SPY',
'再平衡观察':'Rebalance watch','半年度再平衡：3 月与 9 月第三个周五收盘后生效':'Semi-annual rebalance: effective after the close on the third Friday of March and September',
'天后生效':' days to go','下次':'Next','· 上次':'· last',
'指数方法：从 S&P 500 中选取动量得分最高的约 100 只股票，按市值 × 动量得分加权；动量得分 = 近 12 个月（剔除最近 1 个月）风险调整后收益。':'Index method: the ~100 S&P 500 stocks with the highest momentum scores, weighted by market cap × score; the score is the risk-adjusted 12-month return excluding the latest month.',
'动量衰减观察（名单内 z 值最低，可能在下次再平衡被剔除）':'Fading momentum (lowest z-scores; candidates to drop at the next rebalance)','距高点':'from high',
/* ---- 超额收益归因 ---- */
'超额收益归因':'Excess-return attribution','Brinson 归因：SPMO 相对 S&P 500 的超额收益 = 板块配置 + 选股 + 交互 · 按当前权重近似':'Brinson attribution: SPMO\u2019s excess return over the S&P 500 = allocation + selection + interaction · current weights',
'板块配置':'Allocation','选股':'Selection','交互':'Interaction','超额合计':'Total excess','组合（模型）':'Fund (model)','基准（模型）':'Benchmark (model)','实际 SPMO / SPY':'Actual SPMO / SPY',
'板块配置效应':'Allocation effect','选股效应':'Selection effect','交互效应':'Interaction effect','板块收益':'Sector return','持仓板块收益':'Holdings return','基准权重':'Benchmark weight','组合权重':'Fund weight',
'暂无归因数据':'No attribution data','按板块拆分（pp）':'By sector (pp)','配置 = 押对 / 押错板块；选股 = 板块内选的股票比板块 ETF 好 / 差':'Allocation = right / wrong sector bets; selection = picks beating / trailing the sector ETF',
/* ---- 新闻、看点、事件 ---- */
'正在发生的事，以及接下来值得盯的':'What is happening, and what to watch next','热点新闻':'Headlines','持仓股与大盘 · 每 10 分钟更新':'Holdings and market · every 10 min',
'全部':'All','大盘':'Market','暂无新闻':'No news','看点':'Watchpoints','未来两周财报、再平衡与风险提示':'Earnings in the next two weeks, rebalance and risk flags','暂无看点':'Nothing to flag',
'事件流':'Event feed','规则触发的提示 · 最新在上':'Rule-triggered alerts · newest first','还没有触发任何规则':'No rules triggered yet','信息':'Info','▲ 关注':'▲ Watch','● 警示':'● Alert',
'刚刚':'just now','分钟前':' min ago','小时前':' h ago','天前':' d ago',
'创 52 周新高':'hits a 52-week high','跌破 50 日均线，列入动量衰减观察':'falls below its 50-day average (fading momentum)','重新站上 50 日均线':'is back above its 50-day average',
'成交量已达 30 日均量':'volume at','倍':'× the 30-day average','SPMO 今日涨幅超过':'SPMO up more than','SPMO 今日跌幅超过':'SPMO down more than','已连接':'Connected to','只持仓':' holdings',
/* ---- 数据说明 ---- */
'这一页怎么拿到数据':'How this page gets its data','数据链路':'Data pipeline',
'通过 yfinance 取 SPMO、SPY 与成分股的 1 分钟 K 线和一年日线，约 1 分钟延迟':'1-minute bars and a year of daily bars for SPMO, SPY and the holdings via yfinance, about 1 minute delayed',
'算涨跌、贡献度、均线宽度、52 周高、动量 z 值、RSI、组合贝塔与回撤、风格轮动；抓取新闻与财报日历；按数字套句生成解读与看点（不调用 AI）；个股详情按需组装':'Returns, contribution, moving-average breadth, 52-week highs, momentum z, RSI, beta and drawdown, factor rotation and attribution; news and earnings; template commentary from the numbers (no AI); stock detail on demand',
'持仓名单与权重，每半小时重读；再平衡后替换成 Invesco 官网的完整文件':'Holdings and weights, re-read every 30 min; replace with Invesco\u2019s full file after each rebalance',
'后台线程定时刷新，把最新快照放在 /api/snapshot，个股详情放在 /api/stock/代码':'A background thread refreshes the data and serves the latest snapshot at /api/snapshot and stock detail at /api/stock/<ticker>',
'本页':'This page','每 60 秒读取一次快照并重绘':'Reads the snapshot every 60 s and redraws',
'刷新频率':'Refresh schedule','内容':'Content','频率':'Frequency','来源':'Source','现价、持仓快照、热力图（今日）、贡献度、涨跌榜':'Price, holdings strip, heatmap (today), contribution, movers',
'60 秒':'60 s','1 分钟 K 线':'1-minute bars','区间收益、动量 z、均线、52 周高、RSI':'Range returns, momentum z, moving averages, 52-week highs, RSI','30 分钟':'30 min','一年日线':'1 year of daily bars',
'板块偏离、资产规模':'Sector tilt, AUM','SPY 板块权重、基金资料':'SPY sector weights, fund data','30 分钟重读':'re-read every 30 min','每次刷新':'every refresh','与上一帧比较的规则':'rules comparing with the previous frame',
'今日市场（指数、板块 ETF）':'Market today (indices, sector ETFs)','Yahoo 日线':'Yahoo daily bars','10 分钟':'10 min','Yahoo RSS（持仓股）、Google News（大盘）':'Yahoo RSS (holdings), Google News (market)',
'财报日历、组合指标':'Earnings calendar, portfolio statistics','每日 / 30 分钟':'daily / 30 min','Yahoo 日历、一年日线':'Yahoo calendar, 1 year of daily bars',
'风格轮动（风格 ETF、相对强弱、分化度、反转检验、AI 链）':'Factor rotation (style ETFs, relative strength, dispersion, reversal test, AI chain)','现价 60 秒，历史 30 分钟':'price 60 s, history 30 min',
'风格 / 板块 ETF 与风向标的一年日线':'1 year of style / sector ETF and bellwether bars','个股详情（点开时加载，打开期间每 60 秒刷新）':'Stock detail (loaded on click, refreshed every 60 s while open)',
'新闻 10 分钟，基本面 1 天':'news 10 min, fundamentals 1 day','快照与日线复用，另取 Yahoo RSS 与基本面':'reuses the snapshot and daily bars, plus Yahoo RSS and fundamentals',
'口径与限制':'Definitions and limits','涨跌幅':'Change','：相对上一交易日收盘，分钟线按整分钟聚合。':': vs the previous close; intraday bars are aggregated per minute.',
'：近 12 个月（剔除最近 1 个月）收益 ÷ 年化波动，在成分股之间标准化，是指数方法的近似。':': 12-month return excluding the latest month ÷ annualised volatility, standardised across holdings; an approximation of the index method.',
'：取 Yahoo 的行业分类，与 GICS 略有差异；S&P 500 权重用 SPY 代表。':': Yahoo\u2019s sector classification, which differs slightly from GICS; S&P 500 weights use SPY.',
'：风格用 ETF 代表（MTUM、RSP、VTV、VUG、SPLV、SPHB 等）；分化度 = 当前持仓名单单日收益的横截面标准差，历史部分按现名单回算；反转检验用持仓的 12−1 月收益与近期收益做秩相关；"AI 数据中心链"是本页自定的标签，不是官方分类。':': styles are proxied by ETFs (MTUM, RSP, VTV, VUG, SPLV, SPHB, …); dispersion is the cross-sectional std. dev. of the current holdings\u2019 daily returns, back-filled with today\u2019s list; the reversal test rank-correlates 12−1 month returns with recent returns; the "AI data-center chain" is this page\u2019s own tag, not an official classification.',
'个股详情':'Stock detail','：数字来自同一套快照与日线；"21 日贡献"用当前权重 × 21 日涨跌近似；新闻与基本面来自 Yahoo，点开时才取。':': numbers come from the same snapshot and daily bars; "21-day contribution" approximates current weight × 21-day return; news and fundamentals come from Yahoo on click.',
'交易时段':'Trading hours','：按美东时间判断，不含交易所节假日。':': judged in US Eastern time, exchange holidays not included.',
'行情来自 Yahoo Finance，约 1 分钟延迟，仅供学习与监控使用，不构成投资建议。':'Quotes from Yahoo Finance, about 1 minute delayed. For learning and monitoring only; not investment advice.',
'只，权重合计':' stocks, weights total','%；来源':'%; source','，截至':', as of','。再平衡后请替换为 Invesco 官网的完整文件。':'. Replace with Invesco\u2019s full file after each rebalance.',
'行情来自':'Quotes from','，约 1 分钟延迟；交易日':', about 1 minute delayed; session','，报价时间':', quote time','ET。仅供学习与监控使用，不构成投资建议。':'ET. For learning and monitoring only; not investment advice.',
'Yahoo Finance（yfinance）':'Yahoo Finance (yfinance)','持仓':'Holdings','Invesco 官网':'Invesco website','官网':'website','下载':'download',
/* ---- 个股抽屉 ---- */
'加载中…':'Loading…','返回格式错误':'Bad response','演示快照里没有':'The demo snapshot has no detail for','的详情':'','服务返回 HTTP':'Server returned HTTP','加载失败：':'Failed to load: ','没有':'No data for','的数据':'',
'AI 链 ·':'AI chain ·','权重第':'Weight rank','非持仓 · 风向标':'Not held · bellwether','相对 SPMO 今日':'vs SPMO today','相对 SPY 今日':'vs SPY today','· 报价':'· quote',
'相对昨收 · 灰线为 SPMO':'vs previous close · grey line = SPMO','价格与均线':'Price & averages','相对 SPMO / SPY':'vs SPMO / SPY',
'区间收益':'Returns','小字为相对 SPMO 的差距（pp）':'Small print: difference vs SPMO (pp)','今年以来':'Year to date','一年':'1 year',
'在 SPMO 里的角色':'Role in SPMO','贡献 = 权重 × 涨跌幅，单位 bp':'Contribution = weight × change, in bp','大，共':' of ','SPMO 今日':'SPMO today','21 日贡献':'21-day contribution','按当前权重近似':'at current weight',
'持仓内第':'Rank ','需一年以上日线':'needs 1+ year of data','动量分组':'Momentum tercile','按 12−1 月风险调整收益':'by risk-adjusted 12−1 month return','高动量三分之一':'Top third','中间三分之一':'Middle third','低动量三分之一':'Bottom third',
'下次财报':'Next earnings','天后':' days','已过':'passed ','动量体检':'Momentum check','过去一年日线':'Past year of daily data','创高':' high','距 52 周低':'From 52-wk low','见低':' low',
'50 日均线':'50-day avg','200 日均线':'200-day avg','在均线之上':'above the average','在均线之下':'below the average','不足 200 天':'under 200 days of data',
'超买区':'overbought','超卖区':'oversold','中性区':'neutral','量比':'Volume ratio','/ 30 日均':'/ 30-day avg','盘前或休市':'pre-market or closed',
'贝塔（对 SPY）':'Beta (vs SPY)','一年日收益回归':'1-year daily regression','与 SPMO 相关':'corr. with SPMO','一年最大回撤':'1-year max drawdown','自区间最高点':'from the high',
'基本面':'Fundamentals','Yahoo Finance · 每日更新':'Yahoo Finance · daily','市值':'Market cap','市盈率':'P/E','前瞻':'forward','股息率':'Dividend yield',
'相关新闻':'News','Yahoo Finance RSS · 每 10 分钟':'Yahoo Finance RSS · every 10 min','· 现价每 60 秒，日线每 30 分钟 · 数字按规则计算，不构成投资建议。':'· price every 60 s, daily data every 30 min · rule-based numbers, not investment advice.',
'盘前或休市，暂无分钟线':'Pre-market or closed: no intraday bars','收盘':'Close','50 日':'50-day','200 日':'200-day','相对 SPMO':'vs SPMO',
'图形':'Chart','表格':'Table','暂无数据':'No data','交易日':'session','5 日':'5 d','21 日':'21 d','63 日':'63 d',
/* ---- 星期与零散的词 ---- */
'周一':'Mon','周二':'Tue','周三':'Wed','周四':'Thu','周五':'Fri','周六':'Sat','周日':'Sun','现在':'Now','明日':'Tomorrow','结构':'Structure',
'名单':'list','天':' d','只':'','第':'No.','自':'since ','的':' ','，':', '
};
const PUNCT={'，':', ','；':'; ','：':': ','。':'. ','（':' (','）':') ','、':', ','“':'"','”':'"','！':'! ','？':'? '};
const CJK=/[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/;
const keys=Object.keys(D).sort((a,b)=>b.length-a.length);
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const RE=new RegExp(keys.map(esc).join('|'),'g');
function tr(s){
  if(!s||!CJK.test(s))return s;
  const lead=/^\s/.test(s)?' ':'',trail=/\s$/.test(s)?' ':'';
  let o=s.replace(RE,m=>' '+D[m]+' ');
  o=o.replace(/[，；：。（）、“”！？]/g,m=>PUNCT[m]);
  o=o.replace(/\s{2,}/g,' ').replace(/\s+([,.;:!?)%])/g,'$1').replace(/\(\s+/g,'(').replace(/\s+\)/g,')').trim();
  return lead+o+trail;
}
/* ---- 语言状态 ---- */
function initialLang(){
  const q=new URLSearchParams(location.search).get('lang');if(q==='en'||q==='zh')return q;
  try{const v=localStorage.getItem('spmo-lang');if(v==='en'||v==='zh')return v;}catch(e){}
  return window.SPMO_LANG||'zh';
}
const I18N={lang:initialLang(),tr};
window.I18N=I18N;
const orig=new WeakMap(),done=new WeakMap();
let busy=false;
function walk(root,fn){
  if(root.nodeType===3){if(!(root.parentElement&&root.parentElement.closest('[data-noi18n]')))fn(root);return;}
  if(root.nodeType!==1||root.tagName==='SCRIPT'||root.tagName==='STYLE')return;
  if(root.closest&&root.closest('[data-noi18n]'))return;
  const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:x=>x.parentElement&&x.parentElement.closest('[data-noi18n]')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});let n;while((n=w.nextNode()))fn(n);
}
function toEn(n){
  const v=n.nodeValue;if(done.get(n)===v)return;
  if(!CJK.test(v))return;
  orig.set(n,v);const t=tr(v);done.set(n,t);n.nodeValue=t;
}
function toZh(n){const o=orig.get(n);if(o!==undefined&&done.get(n)===n.nodeValue){n.nodeValue=o;done.delete(n);}}
/* 悬停提示（title）与读屏文字（aria-label）也一起翻译，原文存在 data-zh-* 里 */
const ATTRS=['title','aria-label'];
function attrsEn(root){
  if(root.nodeType!==1)return;
  const els=[root,...root.querySelectorAll('[title],[aria-label]')];
  els.forEach(e=>ATTRS.forEach(a=>{const v=e.getAttribute&&e.getAttribute(a);if(v&&CJK.test(v)){e.setAttribute('data-zh-'+a,v);e.setAttribute(a,tr(v));}}));
}
function attrsZh(){ATTRS.forEach(a=>document.querySelectorAll('[data-zh-'+a+']').forEach(e=>{e.setAttribute(a,e.getAttribute('data-zh-'+a));e.removeAttribute('data-zh-'+a);}));}
function translateAll(){busy=true;walk(document.body,toEn);attrsEn(document.body);const t=document.title;if(CJK.test(t)){I18N._title=t;document.title=tr(t);}busy=false;}
function restoreAll(){busy=true;walk(document.body,toZh);attrsZh();if(I18N._title)document.title=I18N._title;busy=false;}
const mo=new MutationObserver(ms=>{
  if(busy||I18N.lang!=='en')return;busy=true;
  for(const m of ms){if(m.type==='characterData')toEn(m.target);else m.addedNodes.forEach(n=>{walk(n,toEn);attrsEn(n);});}
  busy=false;
});
function setLang(l,silent){
  I18N.lang=l;document.documentElement.lang=l==='en'?'en':'zh-CN';
  try{localStorage.setItem('spmo-lang',l);}catch(e){}
  document.querySelectorAll('#lang button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.l===l)));
  if(l==='en')translateAll();else restoreAll();
  if(!silent)document.dispatchEvent(new CustomEvent('langchange',{detail:l}));
}
I18N.setLang=setLang;
document.addEventListener('DOMContentLoaded',()=>{
  mo.observe(document.body,{childList:true,subtree:true,characterData:true});
  const seg=document.getElementById('lang');
  if(seg)seg.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&b.dataset.l!==I18N.lang)setLang(b.dataset.l);});
  setLang(I18N.lang,true);
});
})();
