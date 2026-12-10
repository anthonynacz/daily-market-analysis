import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Thursday, December 10, 2026 — trading day, built ~2–3 am ET (pre-market).
 * Stock closes, 50/200-day averages, RSI and 20-day volume from Yahoo daily bars (Wed Dec 9 close), cross-checked with the Nasdaq
 * quote API official close; overnight prices from the Nasdaq quote API (overnight session, ~1:47–1:53 am ET). Option bid/ask,
 * open interest and volume from the Nasdaq option chain (Dec 9 session); per-strike IV and delta computed from those mids
 * (Black-Scholes on the put-call-parity forward); IV rank, IV percentile and 30-day option volume from OptionCharts. Only AAPL
 * (−1.25%) moved more than 1% overnight among the plays, so its premiums are re-estimated at the overnight price (labelled ESTIMATE).
 * Regime: RISK-OFF (S&P 500 under its 50- and 200-day, hawkish Fed hike Dec 9, Nasdaq futures −1.3% overnight, CPI today).
 * Re-price every idea at the 9:30 am open.
 * Window: last 3 days (Dec 7) → coming 2 weeks (Dec 24).
 *
 * Self-contained: only depends on React. Inline styles + raw SVG, no libs.
 * Drop <MarketMatrix /> anywhere and it renders.
 *
 * ⚠ Educational analysis, NOT financial advice. Option premiums are ESTIMATES
 *   derived from spot + implied vol; confirm live on your broker before trading.
 */

// ------------------------------------------------------------------ palette
const INDUSTRIES = {
  tech: { label: "Technology / Software / Semis", color: "#3b82f6" },
  energy: { label: "Energy / Commodities", color: "#f59e0b" },
  health: { label: "Healthcare / Pharma / Biotech", color: "#10b981" },
  finance: { label: "Financials / Rates / Crypto", color: "#a855f7" },
  consumer: { label: "Consumer / Retail", color: "#ef4444" },
};

const DIR = {
  BULLISH: { glyph: "↑", label: "Bullish" },
  BEARISH: { glyph: "↓", label: "Bearish" },
  MIXED:   { glyph: "↔", label: "Mixed / uncertain" },
};

// 18-day axis: Dec 7 .. Dec 24 (last 3 days → coming 2 weeks). Today = index 3 (Dec 10).
const DAYS = [
  { idx: 0, date: "Dec 7", dow: "Mon" },
  { idx: 1, date: "Dec 8", dow: "Tue" },
  { idx: 2, date: "Dec 9", dow: "Wed" },
  { idx: 3, date: "Dec 10", dow: "Thu" }, // TODAY
  { idx: 4, date: "Dec 11", dow: "Fri" },
  { idx: 5, date: "Dec 12", dow: "Sat" },
  { idx: 6, date: "Dec 13", dow: "Sun" },
  { idx: 7, date: "Dec 14", dow: "Mon" },
  { idx: 8, date: "Dec 15", dow: "Tue" },
  { idx: 9, date: "Dec 16", dow: "Wed" },
  { idx: 10, date: "Dec 17", dow: "Thu" },
  { idx: 11, date: "Dec 18", dow: "Fri" },
  { idx: 12, date: "Dec 19", dow: "Sat" },
  { idx: 13, date: "Dec 20", dow: "Sun" },
  { idx: 14, date: "Dec 21", dow: "Mon" },
  { idx: 15, date: "Dec 22", dow: "Tue" },
  { idx: 16, date: "Dec 23", dow: "Wed" },
  { idx: 17, date: "Dec 24", dow: "Thu" },
];
const TODAY_IDX = 3;

// impact: 3 = HIGH (top), 2 = MEDIUM, 1 = LOW (bottom)
const IMPACT_LABEL = { 3: "HIGH", 2: "MEDIUM", 1: "LOW" };

// Upcoming events cannot have a known outcome, so their `dir` is a LEAN, not a result:
//   dir BULLISH / BEARISH = the evidence leans that way; `conf` (1-3) says how strongly
//   and `basis` names the evidence. dir MIXED = pending, no measurable lean.
// `conf` and `basis` are optional and only used on upcoming events (see template/LEAN_RULES.md).
const CONF_LABEL = { 3: "HIGH", 2: "MEDIUM", 1: "LOW" };
const PENDING_GLYPH = "?";
const isPending = (e) => e.future && e.dir === "MIXED";
const dirGlyph = (e) => (isPending(e) ? PENDING_GLYPH : DIR[e.dir].glyph);
const dirLabel = (e) => {
  if (!e.future) return DIR[e.dir].label;
  if (e.dir === "MIXED") return "Pending · no lean";
  return `Leans ${DIR[e.dir].label.toLowerCase()} · ${CONF_LABEL[e.conf] || "LOW"} confidence`;
};

// Running score of past leans vs what actually happened (updated by the daily run).
const LEAN_RECORD = { hits: 8, misses: 4, since: "2026-11-16" };

// ------------------------------------------------------------------ events
// dayIdx maps the event date onto the 9-day axis above.
const EVENTS = [
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 7: the chip unwind. Nvidia −5.72% to $130.87 after its Dec 4 Form 12b-25 cited material weaknesses in internal controls; SMH −3.96%, Nasdaq-100 −1.64%, Anthropic −8.19% [Yahoo daily bars; SEC EDGAR NT 10-Q]", tickers: "NVDA · SMH · QQQ",
    rec: "AVOID new chip longs on one bounce: SMH is still 15% under its 50-day after Wednesday's +3%." },
  { id: "t2", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 8: software led a rebound. Microsoft +3.99% to $476.88, IGV +3.94%, Fortinet +9.60%; Synopsys beat FQ4 after the close (revenue $2.61B vs ~$2.56B; EPS $4.42 vs ~$4.12) [Yahoo daily bars; CNBC movers; Investing.com]", tickers: "MSFT · IGV · SNPS",
    rec: "HOLD, don't chase: the whole move was given back on Wednesday (see the Dec 9 software event)." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 9: software reversed. Microsoft −3.98% to $457.89, erasing Tuesday's gain (~$135B of market value); Salesforce −4.70% to $174.77, Fortinet −4.74%, IGV −1.38%. Cited: a Cleveland Research note questioning Copilot / M365 monetization; a report that US officials are examining Azure and AWS access by Chinese entities is single-source (UNCONFIRMED) [Yahoo daily bars; Investing.com; GuruFocus; Forbes ME]", tickers: "MSFT · CRM · IGV",
    rec: "SELL rallies in MSFT: bearish below the $448 200-day; a bear put debit spread fits. See the MSFT play." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 9: Nvidia filed its delayed 10-Q at ~4:42 pm ET, on the deadline, so no Nasdaq deficiency notice; no restatement. It confirms material weaknesses and discloses a review of Taiwan deliveries to one customer plus SEC, DOJ and Commerce probes. NVDA +2.28% to $132.82, ending five straight losses; $133.18 overnight [investingLive; Morningstar; Investing.com; Yahoo daily bars; Nasdaq quote API]", tickers: "NVDA · SMH",
    rec: "HOLD / stand aside: the filing binary is gone, which ends the bearish filing thesis, but the new probes cap rallies. Bullish only back above $152." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 9 after the close: Broadcom FQ4 beat and raised. Revenue $35.44B (+97%) vs $34.88B; adjusted EPS $3.91 vs $3.81; AI chip revenue $22.3B vs $21.3B; FQ1 revenue guide ~$38.7B vs $37.2B; FY27 AI outlook lifted to $125B from $115B; new $20B buyback. Gross margin guided down to ~71% from 73%. AVGO +1.39% to $316.37 in the session, ~$321.81 overnight (+1.7%) [CNBC; GuruFocus; Yahoo daily bars; Nasdaq quote API]", tickers: "AVGO · MRVL · SMH",
    rec: "HOLD: strong numbers, but a +1.7% reaction with the stock 5.6% under its 50-day says the bar was high. Wait for a close above $335 (the 50-day)." },
  { id: "t6", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 9 after the close: Adobe FQ4 beat (revenue $6.87B vs $6.83B; adjusted EPS $6.38 vs $6.33) but guided FY27 revenue to $27.9–28.1B vs $29.05B consensus, including ~$520M from an extra week. ADBE −5.66% to $208.10 in the session, then $197.63 overnight (−5.0%), near its $190.12 52-week low [StockAnalysis; Seeking Alpha; Yahoo daily bars; Nasdaq quote API]", tickers: "ADBE · CRM · IGV",
    rec: "AVOID: a ~$1B revenue-guide miss under a new CEO is a broken story; bearish below $208. A bear put spread fits once post-earnings IV settles." },
  { id: "t7", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 9: Micron +11.11% to $739.08 as the CHIPS Act limit on buybacks expired, freeing a $35.16B authorization (Melius: it could buy back 15% of itself). Synopsys +8.94% to $457.33 on its Tuesday beat; Marvell +4.83%; SMH +3.04% [CNBC movers; Yahoo Finance; Yahoo daily bars]", tickers: "MU · SNPS · SMH",
    rec: "HOLD MU into Dec 17 earnings: +17% in 10 sessions raises the bar, and it gave back 2.3% overnight." },
  { id: "t8", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Late Wed Dec 9: Nvidia-backed neocloud Nscale paused its West Virginia campus, part of a ~$45B Anthropic contract, citing unsecured financing, and pushed its IPO to 2027. Futures fell: at ~1:50 am ET S&P futures ≈ −0.7% and Nasdaq-100 futures ≈ −1.3%; QQQ $646.84 overnight (−1.05%) [CoinDesk; The Information; Investing.com; Yahoo; Nasdaq quote API]", tickers: "QQQ · ANT · NVDA · ORCL",
    rec: "REDUCE debt-financed AI-buildout exposure: financing, not demand, is now the question. Read-through is worst for Oracle into Dec 14." },
  { id: "t9", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Thu Dec 10 BMO: Ciena FQ4 (CONFIRMED on the Nasdaq calendar; company guide revenue $1.75B ± $50M; consensus EPS $2.05–2.09 on the Zacks/Benzinga adjusted basis vs $1.76 on Nasdaq's). Dec 18 straddle implies ±16.5%. Barclays Global Technology Conference: Broadcom 2:40 pm, Salesforce 11:10 am ET (ESTIMATED from IR snippets). Nvidia's Huang is reported to appear before Congress (UNCONFIRMED) [Nasdaq calendar; Zacks; Benzinga; Nasdaq option chain]", tickers: "CIEN · AVGO · NVDA",
    rec: "WATCH: no lean on Ciena. Bearish only below $234 (the 20-day closing low); Broadcom's conference remarks on margins matter for semis." },
  { id: "t10", ind: "tech", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11 after the close: Nasdaq-100 annual reconstitution results (ESTIMATED today: Nasdaq's Dec 3 release was not re-fetched; effective before the open Dec 21). FTSE Russell's December reconstitution becomes final at the close and indexes open reconstituted Mon Dec 14 (CONFIRMED: NYSE 2026 calendar; LSEG: ~21 Russell 1000 and ~125 Russell 2000 additions) [NYSE; LSEG; Nasdaq]", tickers: "QQQ · IWM · ANT",
    rec: "WATCH the deletion list: removed names usually see forced selling into Dec 18; expect a heavy closing auction Friday." },
  { id: "t11", ind: "tech", dayIdx: 7, future: true, impact: 3, dir: "BEARISH", conf: 1, basis: "Read-through: Nscale paused a ~$45B Anthropic campus on unsecured financing, Dec 9 [CoinDesk; The Information]; skew is only mildly put-side (134% vs 127%) and revisions are flat, so not counted",
    headline: "Mon Dec 14 AMC: Oracle FQ2 (Nasdaq calendar; cons. EPS $1.56, 0 up / 0 down). 30-day IV 88.2%, IV rank 92; Dec 18 straddle implies ±16.2%; put IV 134% vs call IV 127%. ORCL $99.35, 19% under its 50-day. MKS holds an investor day at 9:00 am ET (CONFIRMED, company release) [Nasdaq calendar; OptionCharts; Nasdaq option chain; GlobeNewswire]", tickers: "ORCL · MKSI",
    rec: "AVOID longs into the print: the Nscale financing pause is a direct read on debt-funded AI capacity. Any position should be a defined-risk spread sized for ±16%." },
  { id: "t12", ind: "tech", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15: Anthropic's first major lock-up release, up to ~303M shares from 6:00 am ET (ESTIMATED: aggregators citing the prospectus); ANT $118.47 before the Nscale news. Cisco's virtual annual meeting is at 11:00 am ET (CONFIRMED via Cisco IR listing) [Crypto Briefing; StockAnalysis; Cisco IR]", tickers: "ANT · QQQ · CSCO",
    rec: "AVOID ANT until the supply clears: lock-up selling, the Nscale pause and Dec 21 index buying pull in different directions." },
  { id: "t13", ind: "tech", dayIdx: 10, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Micron FQ1 (Nasdaq calendar; cons. EPS $37.95, 0 up / 0 down; Dec 18 straddle ±14.1%; put IV 114% vs call IV 109%). MU $739.08, +17.4% in 10 sessions but still 11% under its 50-day [Nasdaq calendar; Nasdaq option chain; Yahoo daily bars]", tickers: "MU · SMH",
    rec: "WATCH: buyback news is now in the price; memory-pricing commentary decides it. No lean: flat revisions and near-flat skew." },
  { id: "t14", ind: "tech", dayIdx: 10, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "EPS revisions 0 up / 3 down in 4 weeks [Nasdaq/Zacks earnings forecast]; put skew has narrowed to +4 vol pts, so it is no longer counted",
    headline: "Thu Dec 17 BMO: Accenture FQ1 (Nasdaq calendar; cons. EPS $3.90). Dec 18 implied move ±9.6%; put IV 79% vs call IV 75%. ACN −3.27% Wednesday to $243.70 with software [Nasdaq calendar; Nasdaq option chain; Yahoo daily bars]", tickers: "ACN · IBM",
    rec: "WATCH: bearish into the print. A bear put debit spread fits if it loses $235 (the 50-day) after the report." },
  { id: "t15", ind: "tech", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 21, before the open: index changes take effect. S&P 500 adds Cheniere and Roivant, replacing Alexandria Real Estate and Mosaic (CONFIRMED, S&P Dow Jones Indices Dec 4); the Nasdaq-100 reconstitution, including Anthropic, takes effect (ESTIMATED today) [press.spglobal.com; Nasdaq]", tickers: "LNG · ROIV · QQQ",
    rec: "WATCH: index-add buying is usually front-run into the Dec 18 close; don't chase the adds on the effective date." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 9: EIA weekly showed builds across the board, all larger than expected: crude +2.4M bbl vs +1.3M, gasoline +4.4M vs +1.7M, distillate +5.9M vs +1.9M; implied distillate demand fell to 3.15M b/d from 4.15M. Brent settled −1.16% at $89.70, its lowest close in over two weeks; WTI −0.34% to $82.01. Morgan Stanley cut its Q1 2027 Brent forecast to $95 from $100 [Reuters via BOE Report; investingLive; CNBC]", tickers: "USO · XLE · XOM",
    rec: "SELL rallies in crude: bearish below $133.36 on USO (the 20-day closing low). A bear put debit spread fits; see the USO play." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 9: supply risk stays live. A Houthi attack damaged Riyadh's Kingdom Tower (13 injured), the third strike in that district in under a week; Iranian attacks in Hormuz continue, though Goldman says November Gulf exports held at 88% of the 2025 average; Ukraine hit two Russian oil depots. USO +0.04% to $137.22, XLE +0.26% [CNBC/Reuters; Yahoo daily bars]", tickers: "USO · XLE",
    rec: "HEDGE, don't chase: this is the main risk to a bearish crude view, which is why the USO play uses defined-risk spreads." },
  { id: "e5", ind: "energy", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11, 4:00 am ET: IEA Oil Market Report (CONFIRMED, iea.org); Baker Hughes rig count 1:00 pm (prior oil 470, total 607) [iea.org; Nasdaq economic calendar]", tickers: "USO · XLE",
    rec: "WATCH: a larger 2027 surplus estimate would echo the EIA outlook; a demand upgrade would squeeze crude shorts." },
  { id: "e7", ind: "energy", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16, 10:30 am ET: EIA weekly petroleum status report (CONFIRMED, eia.gov schedule) [eia.gov]", tickers: "USO · XLE",
    rec: "WATCH: a third straight product build would confirm the demand worry; a draw is the squeeze risk for the USO play." },
  { id: "e8", ind: "energy", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23, 10:30 am ET: EIA weekly petroleum status report, no holiday shift (CONFIRMED, eia.gov lists no December changes). Cheniere joins the S&P 500 two days earlier [eia.gov; press.spglobal.com]", tickers: "USO · XLE · LNG",
    rec: "WATCH: thin pre-holiday trade can exaggerate the reaction." },
  { id: "h1", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: Johnson & Johnson guided 2027 adjusted EPS to $10.90–11.10 vs $11.52 consensus (deal dilution) but set a 7–9% sales CAGR for 2026–2032; JNJ −0.03% to $267.84. XBI −2.49% to $157.57 as Cogent fell ~35% on an FDA REMS requirement [Yahoo daily bars; prior report's Investing.com/Swingfolio sources, not re-fetched]", tickers: "JNJ · XBI · COGT",
    rec: "HOLD JNJ: light near-term guide, strong long-term targets; the stock sits on its 50-day." },
  { id: "h3", ind: "health", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11, 10:15 am–12:45 pm ET: Lilly's EMBER-3 final overall-survival late-breaker for imlunestrant at the San Antonio Breast Cancer Symposium (CONFIRMED, Lilly IR; yesterday's report had it on Dec 9). SABCS ends the same day [investor.lilly.com]", tickers: "LLY · AZN",
    rec: "HOLD LLY: survival data is incremental next to obesity; own shares rather than options." },
  { id: "h4", ind: "health", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12 – Tue Dec 15: ASH annual meeting, New Orleans (CONFIRMED via hematology.org listing). Phase 3 readouts include BMS iberdomide (EXCALIBER-RRMM), J&J MonumenTAL-6 and Genmab EPCORE DLBCL-4 (ESTIMATED session times). Vanda's imsidolimab FDA action date is Sat Dec 12 (ESTIMATED, aggregator), so a decision may land Dec 11 or Dec 14 [hematology.org; Finviz; Merlin Trader]", tickers: "BMY · JNJ · GMAB · VNDA",
    rec: "WATCH: myeloma data is incremental for large caps; bigger moves come in small-cap hematology names." },
  { id: "h5", ind: "health", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: Pfizer full-year 2027 guidance call (CONFIRMED: Pfizer Dec 8 release via BioSpace). PFE $28.37; Dec 18 straddle ±4.6%; EPS revisions 0 up / 1 down [BioSpace / Business Wire; Nasdaq option chain; Nasdaq/Zacks]", tickers: "PFE · XLV",
    rec: "WATCH: J&J's light 2027 EPS guide set a cautious tone; one down revision alone is not a lean." },
  { id: "h6", ind: "health", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: FDA action date for Corcept's relacorilant in Cushing's syndrome, a resubmission (ESTIMATED: aggregators; no company document with the exact date was found). The FDA calendar shows no advisory committees for December [pdufa.bio; fda.gov]", tickers: "CORT",
    rec: "BINARY: approval removes the overhang; a second rejection would be severe. Stock only, small size; no lean on a single-outcome event." },
  { id: "h7", ind: "health", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22 – Wed Dec 23: FDA action dates for Mineralys' lorundrostat in hypertension (Dec 22) and Gilead's anito-cel in multiple myeloma (Dec 23) (both ESTIMATED: aggregators citing company disclosures). Roivant joins the S&P 500 on Dec 21 [pdufa.bio; Merlin Trader; press.spglobal.com]", tickers: "MLYS · GILD · ROIV",
    rec: "BINARY: two approvals would support biotech into year-end. Gilead is the lower-risk way to own the anito-cel decision." },
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 7: S&P 500 −1.02% to 7,222.54, a second close under its 200-day; VIX +7.3% to 23.26; bitcoin proxy IBIT −2.14% to $26.96 [Yahoo daily bars]", tickers: "SPY · QQQ · IBIT",
    rec: "RISK-OFF: keep a defined-risk hedge; SPY back above its 200-day (~$735) would end the signal." },
  { id: "f2", ind: "finance", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 8: Citigroup −1.63% to $113.36 after its CFO guided Q4 investment-banking revenue ~10% lower at the Goldman Sachs conference; S&P 500 +0.48% to 7,257.08 on a narrow software bounce; a $39B 10-year auction stopped through at 4.977% [Yahoo daily bars; prior report's Investing.com/TheStreet sources, not re-fetched]", tickers: "C · BAC · JPM",
    rec: "AVOID banks: Citi set a low bar and nothing at the conference lifted it (see Dec 9)." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9: the FOMC hiked 25 bp to 4.00–4.25% (12–0), its second hike of 2026, and lifted the 2027 median dot to 4.6% from 4.1% (two more hikes); core inflation seen at 2.7% in 2027. Chair Warsh: removing a 'second dose of accommodation', but inflation is not 'deteriorating'. Stocks fell ~1% then recovered: S&P 500 +0.01% to 7,258.07, Nasdaq-100 +0.60%, Russell 2000 +0.68%, VIX 20.73 [CNBC; Fox Business; Yahoo daily bars]", tickers: "SPY · QQQ · IWM",
    rec: "HOLD hedges: a hawkish hike absorbed, not a regime change. The S&P is still 3.7% under its 50-day and 1.6% under its 200-day (7,373)." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 9: bonds rallied through a hawkish hike. The 10-year fell ~7 bp to 4.94% and the 2-year ~3 bp to 4.79% (Reuters, single source), leaving 2s10s near +15 bp, the flattest in two years; 30-year 5.32%. TLT +0.86% to $81.07, back above its 50-day. Atlanta Fed GDPNow for Q4 is 1.5%; fed funds futures price ~65–73% for another hike on Jan 27 [Yahoo ^TNX; Reuters via Investing.com; GazeWire; Nasdaq economic calendar; Kalshi / UOB]", tickers: "TLT · IEF",
    rec: "BUY duration on dips: the market is pricing a growth slowdown from tighter policy. See the TLT play (bull call spreads); CPI today is the test." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 9: banks did not bounce. At the Goldman Sachs conference JPMorgan, Bank of America and Wells Fargo gave no hard Q4 trading or banking numbers; BAC −0.21% to $46.44, a new 52-week closing low; Citi −0.71%; KRE −0.73% to $65.15 (RSI 26); Northern Trust −6.49% to $158.29, the worst S&P 500 stock (reason not found) [Investing.com transcripts; Yahoo daily bars]", tickers: "BAC · KRE · NTRS · JPM",
    rec: "AVOID banks, but not via options today: BAC, KRE and XLF puts were too wide at the close to pass the liquidity gate. Bearish below $46 on BAC." },
  { id: "f6", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 9: crypto proxies bounced. Bitcoin hit ~$51,081 before the Fed, then slipped to ~$48,700 overnight after the Nscale news; IBIT +5.66% to $28.37 (RSI 27), Coinbase +8.84%, Strategy +8.85%; overnight IBIT −2.8% [ForexCrunch; CoinDesk; Yahoo daily bars; Nasdaq quote API]", tickers: "IBIT · COIN · MSTR",
    rec: "AVOID chasing: one bounce inside a −33% month, already fading overnight; wait for IBIT to hold above $30." },
  { id: "f7", ind: "finance", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Thu Dec 10, 8:30 am ET: November CPI (CONFIRMED, bls.gov). Consensus headline −0.1% m/m, 3.7% y/y; core +0.2% m/m (one survey says +0.3%), 2.9% y/y. Cleveland Fed nowcast (Dec 9): −0.06% / 3.73%, core 0.21% / 2.87%, in line. Jobless claims (cons. 192k) at 8:30; $22B 30-year reopening at 1:00 pm (CONFIRMED, Treasury) [bls.gov; clevelandfed.org; Admiral Markets; GazeWire; Treasury]", tickers: "TLT · SPY · QQQ",
    rec: "WATCH: no lean, since the nowcast matches consensus. Core 0.3%+ hits TLT and growth stocks; 0.1% or lower extends the bond rally. The 30-year auction is the second test for TLT." },
  { id: "f8", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: the Fed blackout ends. Governor Waller speaks at 2:00 pm ET and Governor Cook at 2:15 pm (CONFIRMED, federalreserve.gov); Goolsbee is listed by one calendar only (ESTIMATED) [federalreserve.gov; Nasdaq economic calendar]", tickers: "TLT · SPY",
    rec: "WATCH for how firmly governors back the two-hike 2027 dot; Waller's topic is payments, so policy remarks may be brief." },
  { id: "f9", ind: "finance", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: November PPI (CONFIRMED, bls.gov; prior +0.3% m/m, core +0.3%) and the Empire State survey (prior 7.8); consensus not yet posted [bls.gov; Nasdaq economic calendar]", tickers: "TLT · SPY",
    rec: "WATCH: pipeline inflation after CPI; it matters more if CPI surprises." },
  { id: "f10", ind: "finance", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: Bank of England decision 7:00 am ET (prior 4.00%) and ECB decision 8:15 am (prior deposit rate 2.50%) (both CONFIRMED on the central banks' calendars); US housing starts and permits (prior 1.309M / 1.297M), Philly Fed (prior 6.3) and jobless claims at 8:30 am [bankofengland.co.uk; ecb.europa.eu; census.gov; Nasdaq economic calendar]", tickers: "FXE · TLT · ITB",
    rec: "WATCH: more hikes abroad keep global yields high and are a risk to the TLT play; weak starts would support it." },
  { id: "f11", ind: "finance", dayIdx: 11, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Dec 18: triple witching and the S&P quarterly rebalance at the close (CONFIRMED, NYSE 2026 calendar). Bank of Japan decision (CONFIRMED date, boj.or.jp; prior 1.25%); University of Michigan final December sentiment at 10:00 am (preliminary 55.7; 1-year inflation expectations 3.5%) [NYSE; boj.or.jp; sca.isr.umich.edu]", tickers: "SPY · QQQ · EWJ",
    rec: "EXPECT pinning and heavy volume; don't open short-dated spreads into the close." },
  { id: "f12", ind: "finance", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: Conference Board consumer confidence 10:00 am ET (prior 103.3; ESTIMATED time) and a 20-year Treasury reopening at 1:00 pm (CONFIRMED, Treasury tentative schedule; size announced Dec 17) [Nasdaq economic calendar; Treasury]", tickers: "TLT · SPY",
    rec: "WATCH the 20-year tail: weak long-end demand in thin trade is the cleanest risk to long-duration positions." },
  { id: "f13", ind: "finance", dayIdx: 16, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 23, 8:30 am ET: Q3 GDP third estimate (prior 4.3%), November personal income and outlays with PCE (prior core +0.3% m/m, 3.3% y/y) and durable goods (all CONFIRMED, bea.gov / census.gov); new home sales at 10:00 am (prior 701k). Cleveland Fed nowcast for November core PCE: 0.27% m/m, 3.38% y/y; consensus not yet posted [bea.gov; census.gov; clevelandfed.org]", tickers: "SPY · TLT",
    rec: "WATCH: the Fed's preferred inflation gauge lands in thin pre-holiday trade; no lean until a consensus exists to compare with the nowcast." },
  { id: "f14", ind: "finance", dayIdx: 17, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 24: NYSE and Nasdaq close at 1:00 pm ET (CONFIRMED, nyse.com); markets are closed Fri Dec 25. Jobless claims expected at 8:30 am (ESTIMATED: normal Thursday slot) [nyse.com; cboe.com]", tickers: "SPY · QQQ",
    rec: "EXPECT thin liquidity: avoid opening or adjusting spreads in the half session." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 7: Tesla −10.36% to $368.12 after merger talks with SpaceX ended, closing under both its 50-day and 200-day [Yahoo daily bars; prior report's Motley Fool source]", tickers: "TSLA · SPCX",
    rec: "SELL rallies: the merger premium is gone. See the TSLA play (bear put spreads)." },
  { id: "c2", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 8: the consumer cracked. AutoZone −6.74% to $3,018.95 despite an EPS beat as domestic comps slowed; Toll Brothers −5.48% to $136.71 on an EPS miss and a light delivery guide; Lululemon cut its full-year guide after the close with Americas comps −19% [Yahoo daily bars; prior report's AutoZone IR / CNBC sources, not re-fetched]", tickers: "AZO · TOL · LULU",
    rec: "AVOID discretionary names that flag a November slowdown; all three bounced 2–4% Wednesday, which is not a trend change." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 9: Tesla −4.30% to $349.02, a third straight loss and −17.8% in five sessions. Morgan Stanley's Adam Jonas wrote that a '$1T market cap gap' between SpaceX and Tesla may be needed before merger talks restart; BNP Paribas Exane had cut it to Underperform (target $268 from $420). SpaceX +2.11% [TIKR; Univest; Yahoo daily bars]", tickers: "TSLA · SPCX",
    rec: "SELL rallies: bearish below the $381 50/200-day cluster; $345.82 (the 20-day closing low) is the next test. See the TSLA play." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 9: Chewy +28.25% to $26.38, a record one-day gain: FQ3 net sales $3.38B (+8.3%) vs ~$3.34B, adjusted EPS $0.39, full-year sales guide raised to $13.56–13.59B and the buyback increased by $1.25B [SEC 8-K; Motley Fool; Yahoo daily bars]", tickers: "CHWY",
    rec: "HOLD, don't chase a 28% gap: subscription-like revenue (~85% Autoship) is what the market is paying for in a slowing consumer." },
  { id: "c6", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Thu Dec 10 AMC: Costco FQ1 (CONFIRMED on the Nasdaq calendar; cons. EPS $4.90, 3 up / 1 down revisions). Dec 18 straddle implies ±4.0%; COST $1,081.25, 4.9% above its 50-day. RH also reports after the close (cons. $0.67); Birkenstock before the open (cons. $0.51) [Nasdaq calendar; Nasdaq/Zacks; Nasdaq option chain; Yahoo daily bars]", tickers: "COST · RH · BIRK",
    rec: "HOLD/ADD on a dip: estimates rose into the print (yesterday's bullish lean, low confidence, stands and will be scored). The ±4% implied move caps the reward for options." },
  { id: "c7", ind: "consumer", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16 AMC: Lennar FQ4 (Nasdaq calendar; cons. EPS $1.44, 0 up / 0 down; Dec 18 straddle ±8.1%; put IV 65% vs call IV 67%); Jabil FQ1 before the open (cons. $3.54; straddle ±10.8%). LEN +3.80% Wednesday to $79.22 after Citi upgraded PulteGroup [Nasdaq calendar; Nasdaq option chain; CNBC movers; Yahoo daily bars]", tickers: "LEN · ITB · JBL",
    rec: "WATCH: no lean. Toll's guide cut is a bearish read-through but skew and revisions are flat; bearish only below $71.78 (the 52-week low)." },
  { id: "c8", ind: "consumer", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16: November retail sales 8:30 am ET (CONFIRMED, census.gov; prior +0.2%, control +0.6%), industrial production 9:15 (CONFIRMED, Fed G.17; prior −0.4%), flash PMIs 9:45 (prior composite 53.7), NAHB index 10:00 (prior 25); consensus not yet posted [census.gov; federalreserve.gov; Nasdaq economic calendar]", tickers: "XRT · SPY",
    rec: "WATCH: the first hard read on the holiday consumer after AutoZone and Lululemon flagged a November slowdown." },
  { id: "c9", ind: "consumer", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Nike FQ2 (Nasdaq calendar; cons. EPS $0.36, 1 up / 0 down; Dec 18 straddle ±9.3%; put and call IV both 76%). Cintas (cons. $1.36), FactSet and CarMax report before the open [Nasdaq calendar; Nasdaq option chain; Nasdaq/Zacks]", tickers: "NKE · LULU · CTAS",
    rec: "WATCH NKE at $35.25: one up revision vs Lululemon's −19% Americas comps is a split signal, so wait for the print." },
  { id: "c10", ind: "consumer", dayIdx: 10, future: true, impact: 1, dir: "BEARISH", conf: 2, basis: "EPS revisions 0 up / 2 down in 4 weeks [Nasdaq/Zacks earnings forecast]; drift −9.9% in 10 sessions, RSI 37 [Yahoo]",
    headline: "Thu Dec 17 BMO: General Mills FQ2 (Nasdaq calendar; cons. EPS $0.96; Dec 18 straddle ±5.7%). GIS $32.05, −9.9% in 10 sessions and 5% under its 50-day [Nasdaq calendar; Nasdaq option chain; Yahoo daily bars]", tickers: "GIS · XLP",
    rec: "AVOID into the print: estimates and price are both falling. A miss extends the downtrend; a relief bounce needs a held full-year guide." },
  { id: "c11", ind: "consumer", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18: Darden FQ2 before the open (Nasdaq calendar; cons. EPS $2.28, 1 up / 1 down; straddle ±6.5%) and Carnival FQ4 (cons. $0.23, 1 up / 0 down; straddle ±7.9%; put IV 79% vs call IV 59%) [Nasdaq calendar; Nasdaq option chain; Nasdaq/Zacks]", tickers: "DRI · CCL",
    rec: "HOLD: no lean. Carnival's heavy put skew and its one upward revision point in opposite directions." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "TSLA", name: "Tesla", rank: 1, spot: "$349.02 (Wed Dec 9 close, −4.30%; overnight ~$351.06, +0.58%, at 1:49 am ET) [Yahoo daily bars / Nasdaq quote API ($349.02 official close)]", sentiment: "Bearish",
    catalyst: "SpaceX merger talks ended Dec 7 (CONFIRMED) · Morgan Stanley '$1T gap' note Dec 9; BNP Paribas Exane cut to Underperform, target $268 · CPI today Dec 10, 8:30 am ET (CONFIRMED, bls.gov) · Q4 deliveries early January (date n/a) · Q4 earnings Jan 27 (EST., Nasdaq algorithm), after expiry · no dividend",
    iv: "IV ~49.2% ATM (Jan 15; 350P 49.2%, 330P 50.9%, 310P 52.9%, 300P 54.3%, 410C 46.4%, 420C 46.6%) · 30-day IV 49.6%, IVR 48, IV percentile 94 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$53.9 (±15.4%)", liq: "A — 30d avg ~1.66M contracts/day, 20d avg ~34.8M shares/day (Wed 38.6M); OI 20,006 / 9,357 on the Jan 350P/310P, 17,869 / 22,756 on the 330P/300P, 8,154 / 14,110 on the 410C/420C; legs 2.6–4.9% wide ($0.10–0.55) at the Dec 9 close. The call legs sit 17–20% from spot because 1σ is ±15.4% [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "CARRIED and re-struck (then $364.70, now $349.02: −4.3%, working). Three straight losses and −17.8% in five sessions leave it 8.7% under its 50-day ($382.3) and 8.3% under its 200-day ($380.5); two sell-side notes this week (BNP to Underperform, Morgan Stanley on the merger gap) add to the lost SpaceX premium, and Rivian's sell-off shows autonomy promises are being discounted. Next supports: the $345.82 20-day closing low, then ~$310–320. Risk: RSI 38 after a 17.8% slide invites a sharp bounce, IV percentile 94 makes puts expensive, and any merger-revival headline would gap it up. Invalid on a close above $382. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $410C / buy $420C (mids 4.20 − 3.10) · Jan 15 '27 · credit $1.10 · capital ~$890 · max profit ~$110 · BE $411.10 · R:R 1:0.12 · POP ~84% · exit +50% (buy back ~$0.55) / stop on a close through $410 or a close above $382; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.13σ above spot (Δ 0.16), above the $381 moving-average cluster; pays if the merger premium simply stays gone" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $350P / sell $310P (mids 21.33 − 7.42) · Jan 15 '27 · debit $13.91 · capital ~$1,391 · max profit ~$2,609 · BE $336.09 · R:R 1:1.88 · POP ~42% · exit +75–100% (~$24.34–27.82) / stop −50% (~$6.96) or a close above $382; close by Jan 5 (10 days to expiry) — at-the-money long (Δ -0.46), short leg ~0.72σ lower at the ~$310 support; the short leg offsets expensive IV" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $330P / sell $300P (mids 13.02 − 5.53) · Jan 15 '27 · debit $7.49 · capital ~$749 · max profit ~$2,251 · BE $322.51 · R:R 1:3.01 · POP ~32% · exit +75–100% (~$13.11–14.98) / stop −50% (~$3.75) or a close above $382; close by Jan 5 (10 days to expiry) — pays ~3× on a decisive break of the $345.82 20-day closing low toward $300; IV rank 48 rules out a naked long put" },
    ] },
  { ticker: "MSFT", name: "Microsoft", rank: 2, spot: "$457.89 (Wed Dec 9 close, −3.98%; overnight ~$454.00, −0.85%, at 1:51 am ET) [Yahoo daily bars / Nasdaq quote API ($457.85 official close)]", sentiment: "Bearish",
    catalyst: "Software sell-off Dec 9 on a Cleveland Research note questioning Copilot / M365 monetization (cloud-access probe report UNCONFIRMED) · Adobe's FY27 revenue-guide miss Dec 9 AMC · CPI today Dec 10 (CONFIRMED) · Oracle FQ2 Dec 14 AMC · FQ2 earnings Jan 27 (EST., Nasdaq algorithm), after expiry · next ex-dividend Feb 18 ($0.98, Nasdaq), after expiry",
    iv: "IV ~35.4% ATM (Jan 15; 460P 35.4%, 450P 36.2%, 430P 37.5%, 420P 38.5%, 510C 32.7%, 520C 32.2%) · 30-day IV 36.1%, IVR 63, IV percentile 83 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$50.9 (±11.1%)", liq: "A — 30d avg ~479k contracts/day, 20d avg ~27.3M shares/day (Wed 26.8M); OI 6,265 / 9,449 on the Jan 460P/430P, 19,639 / 8,753 on the 450P/420P, 14,185 / 8,371 on the 510C/520C; legs 4.1–8.5% wide ($0.24–0.85) at the Dec 9 close; the 520C (8.5%) is the widest [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "NEW (replaces Nvidia, whose filing binary resolved). Tuesday's +3.99% rebound was erased in one session: MSFT closed at $457.89, −16.0% in a month, 10.9% under its 50-day ($513.9) with RSI 36, and sits just above its 200-day ($448.2) and the $450.00 20-day closing low. Adobe's ~$1B FY27 guide miss and the Nscale financing pause add to the AI-monetization doubt. A close under $448 targets ~$420–430. Risk: the 200-day is real support and the stock is oversold, so a soft CPI could bounce it toward $477, and IV rank 63 makes puts expensive (hence spreads only). Invalid on a close above $477 (Tuesday's rebound close). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $510C / buy $520C (mids 4.25 − 2.82) · Jan 15 '27 · credit $1.43 · capital ~$857 · max profit ~$143 · BE $511.43 · R:R 1:0.17 · POP ~83% · exit +50% (buy back ~$0.71) / stop on a close through $510 or a close above $477; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.02σ above spot (Δ 0.17), just under the $513.9 50-day; harvests IVR 63 and profits if MSFT merely stays below $511" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $460P / sell $430P (mids 20.57 − 9.43) · Jan 15 '27 · debit $11.14 · capital ~$1,114 · max profit ~$1,886 · BE $448.86 · R:R 1:1.69 · POP ~43% · exit +75–100% (~$19.50–22.28) / stop −50% (~$5.57) or a close above $477; close by Jan 5 (10 days to expiry) — at-the-money long (Δ -0.48), short leg ~0.55σ lower at the $430 target under the 200-day; R:R above 1:1" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $450P / sell $420P (mids 16.18 − 7.10) · Jan 15 '27 · debit $9.08 · capital ~$908 · max profit ~$2,092 · BE $440.92 · R:R 1:2.30 · POP ~37% · exit +75–100% (~$15.89–18.16) / stop −50% (~$4.54) or a close above $477; close by Jan 5 (10 days to expiry) — bet on a break of the $448 200-day and $450 20-day low; IV rank 63 rules out a naked long put" },
    ] },
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 3, spot: "$81.07 (Wed Dec 9 close, +0.86%; overnight ~$81.21, +0.17%, at 1:51 am ET) [Yahoo daily bars / Nasdaq quote API ($81.065 official close)]", sentiment: "Bullish",
    catalyst: "November CPI TODAY Dec 10, 8:30 am ET (CONFIRMED, bls.gov; cons. core +0.2% m/m, Cleveland nowcast 0.21%) · $22B 30-year reopening today 1:00 pm (CONFIRMED, Treasury) · PPI Dec 15, retail sales Dec 16, 20-year reopening Dec 22, PCE Dec 23 (all CONFIRMED dates) · next FOMC Jan 26–27, after expiry · last ex-dividend Dec 1 ($0.325); next monthly ex-date n/a (not sourced), likely before expiry",
    iv: "IV ~11.4% ATM (Jan 15; 79C 11.8%, 81C 11.4%, 82C 11.5%, 84C 12.1%) · 30-day IV 10.9%, IVR 29, IV percentile 49 [OptionCharts] · no earnings; CPI is the binary, implied move n/a · 1σ to Jan 15 ±$2.9 (±3.6%)", liq: "A — 30d avg ~659k contracts/day, 20d avg ~37.6M shares/day (Wed 36.8M); OI 13,094 / 73,310 on the Jan 79C/82C, 29,834 / 59,027 on the 81C/84C; every leg 1.7–3.3% wide ($0.01–0.08) at the Dec 9 close [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "NEW (replaces Meta as a bullish idea outside equities). Bonds rallied through a hawkish hike: the 10-year fell ~7 bp to 4.94% and 2s10s flattened to ~+15 bp, the flattest in two years, as the market priced tighter policy slowing growth (GDPNow 1.5%). TLT closed back above its 50-day ($80.2) at $81.07 and options are cheap (IV rank 29), so debit structures cost little. Target: the $83.6 200-day to $84 (1σ). Risk: CPI lands today and a core print of 0.3% or a weak 30-year auction would send TLT back toward $79.4; the Fed just pencilled in two more hikes and the 10-year is still near 5%. Invalid on a close below $79.38 (the 20-day closing low). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $79C / sell $82C (mids 2.49 − 0.78) · Jan 15 '27 · debit $1.71 · capital ~$171 · max profit ~$129 · BE $80.71 · R:R 1:0.75 · POP ~54% · exit +75–100% (~$2.99–3.42) / stop −50% (~$0.85) or a close below $79.38; close by Jan 5 (10 days to expiry) — in-the-money long (Δ 0.76) puts the breakeven below spot, so it profits if TLT just holds $80.71; used instead of a put credit spread because the 1σ put strikes pay under $0.10 per $1 of width" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $81C / sell $84C (mids 1.20 − 0.30) · Jan 15 '27 · debit $0.90 · capital ~$90 · max profit ~$210 · BE $81.90 · R:R 1:2.33 · POP ~38% · exit +75–100% (~$1.57–1.80) / stop −50% (~$0.45) or a close below $79.38; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.52), short leg at the 1σ level ($84), just above the $83.6 200-day; R:R above 2:1" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $82C (mid 0.78) · Jan 15 '27 · debit $0.78 · capital ~$78 · max profit uncapped (~$122 at $84) · BE $82.78 · R:R 1:1.56 at $84 · POP ~27% · exit +75–100% (~$1.36–1.56) / stop −50% (~$0.39) or a close below $79.38; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 29 and ATM IV only 11.4%; Δ 0.38, 36 days to expiry; a soft CPI is the trigger" },
    ] },
  { ticker: "USO", name: "United States Oil Fund", rank: 4, spot: "$137.22 (Wed Dec 9 close, +0.04%; overnight ~$137.37, +0.11%, at 1:52 am ET) [Yahoo daily bars / Nasdaq quote API ($137.23 official close)]", sentiment: "Bearish",
    catalyst: "EIA weekly Dec 9: crude +2.4M bbl, gasoline +4.4M, distillate +5.9M, all above consensus · IEA Oil Market Report Fri Dec 11 (CONFIRMED, iea.org) · OPEC monthly report Dec 14 (EST.) · EIA weekly Dec 16 and Dec 23, 10:30 am ET (CONFIRMED, eia.gov) · no earnings, no dividend",
    iv: "IV ~33.7% ATM (Jan 15; 145P 34.1%, 140P 33.5%, 135P 33.9%, 130P 34.2%) · 30-day IV 33.4%, IVR 7, IV percentile 9 [OptionCharts] · no earnings, implied move n/a · 1σ to Jan 15 ±$14.5 (±10.6%)", liq: "A — 30d avg ~110k contracts/day, 20d avg ~3.1M shares/day (Wed 1.9M); OI 1,647 / 3,594 on the Jan 145P/130P, 3,085 on the 140P, 1,679 on the 135P; legs 3.8–8.6% wide ($0.24–0.45) at the Dec 9 close; the 130P (8.6%) is the widest [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "NEW (replaces Bank of America, whose puts failed the bid-ask gate; adds an energy view). Wednesday's EIA report showed builds in crude and both products, each larger than expected, with distillate demand down 1M b/d; Brent settled at its lowest in over two weeks and Morgan Stanley cut its Q1 forecast, after the EIA's outlook projected inventory builds through H1 2027. USO is 7.6% under its 50-day ($148.5) and −5.7% in five sessions; a close under $133.36 (the 20-day closing low) targets the $132.8 200-day and then ~$123 (1σ). Options are cheap (IV rank 7). Risk: Houthi strikes on Riyadh and Iranian attacks in Hormuz can spike crude on any headline, and USO held its 200-day so far. Invalid on a close above $144. Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $145P / sell $130P (mids 10.50 − 2.79) · Jan 15 '27 · debit $7.71 · capital ~$771 · max profit ~$729 · BE $137.29 · R:R 1:0.95 · POP ~51% · exit +75–100% (~$13.49–15.42) / stop −50% (~$3.85) or a close above $144; close by Jan 5 (10 days to expiry) — in-the-money long (Δ -0.67) puts the breakeven at spot, so it profits if USO merely fails to rally; used instead of a call credit spread because the 155C, the first strike beyond 1σ, is 11% wide" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $140P / sell $130P (mids 7.18 − 2.79) · Jan 15 '27 · debit $4.39 · capital ~$439 · max profit ~$561 · BE $135.61 · R:R 1:1.28 · POP ~47% · exit +75–100% (~$7.68–8.78) / stop −50% (~$2.19) or a close above $144; close by Jan 5 (10 days to expiry) — near-the-money long (Δ -0.54), short leg ~0.5σ lower at $130, under the 20-day low and the 200-day; R:R above 1:1" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $135P (mid 4.65) · Jan 15 '27 · debit $4.65 · capital ~$465 · max profit open-ended to zero (~$765 at $122.7) · BE $130.35 · R:R 1:1.65 at $122.7 · POP ~32% · exit +75–100% (~$8.14–9.30) / stop −50% (~$2.33) or a close above $144; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 7 and IV percentile 9; Δ -0.41, 36 days to expiry; target is the 1σ level (~$122.70)" },
    ] },
  { ticker: "AAPL", name: "Apple", rank: 5, spot: "$352.27 (Wed Dec 9 close, −0.50%; overnight ~$347.88, −1.25%, at 1:49 am ET) [Yahoo daily bars / Nasdaq quote API ($352.50 official close)]", sentiment: "Bullish",
    catalyst: "No scheduled company event before expiry: FQ1 earnings date n/a (Nasdaq shows none; late January is typical, ESTIMATE) · CPI today Dec 10 (CONFIRMED) · triple witching Dec 18 (CONFIRMED, NYSE) · last ex-dividend Nov 12 ($0.27), none expected before expiry",
    iv: "IV ~23.2% ATM (Jan 15; 350C 23.5%, 360C 22.0%, 365C 21.1%, 320P 29.2%, 310P 31.3%) · 30-day IV 23.6%, IVR 39, IV percentile 27 [OptionCharts] · no confirmed earnings before expiry, implied move n/a · 1σ to Jan 15 ±$25.3 (±7.3%) from $347.88", liq: "A — 30d avg ~1.04M contracts/day, 20d avg ~41.3M shares/day (Wed 31.6M); OI 30,014 / 34,015 on the Jan 320P/310P, 59,900 / 39,467 on the 350C/365C, 68,512 on the 360C; legs 2.9–7.8% wide ($0.04–0.55) at the Dec 9 close [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "CARRIED and re-struck to the overnight price (then $354.05, now $352.27 close: −0.5%, flat; $347.88 overnight). Apple is still the megacap that has not broken: +0.4% over five sessions while the Nasdaq-100 fell 1.9%, above its 50-day ($345.6) and 14% above its 200-day, with no AI-financing exposure of the kind hitting Oracle and Microsoft, and cheap options (IV percentile 27). Target: a breakout through the $360.83 52-week high toward ~$373 (1σ). Risk: the overnight dip puts it within 0.7% of the 50-day and 1.7% of the invalidation level, there is no company catalyst, and safe havens are often sold last in a deeper risk-off leg. Invalid on a close below $342 (the 20-day closing low is $342.56). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $320P / buy $310P (mids 2.71 − 1.72; Wed-close mids 2.19 − 1.39) · Jan 15 '27 · credit $0.99 ESTIMATE · capital ~$901 · max profit ~$99 · BE $319.01 · R:R 1:0.11 · POP ~84% · exit +50% (buy back ~$0.49) / stop on a close through $320 or a close below $342; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.1σ below the overnight price (Δ ~-0.16), under the 50-day and the 20-day low; low IV makes the credit thin, so size small" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $350C / sell $365C (mids 10.05 − 3.66; Wed-close mids 12.57 − 5.10) · Jan 15 '27 · debit $6.39 ESTIMATE · capital ~$639 · max profit ~$861 · BE $356.39 · R:R 1:1.35 · POP ~38% · exit +75–100% (~$11.18–12.78) / stop −50% (~$3.19) or a close below $342; close by Jan 5 (10 days to expiry) — near-the-money long (Δ ~0.51 at $347.88), short leg at $365 (~0.68σ), above the $360.83 52-week high; R:R above 1:1" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $360C (mid 5.41; Wed-close mid 7.22) · Jan 15 '27 · debit $5.41 ESTIMATE · capital ~$541 · max profit uncapped (~$959 at $375) · BE $365.41 · R:R 1:1.77 at $375 · POP ~26% · exit +75–100% (~$9.47–10.82) / stop −50% (~$2.71) or a close below $342; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 39 and IV percentile 27; Δ ~0.35, 36 days to expiry; needs a breakout through $360.83" },
    ] },
];

const RISK_COLORS = {
  Conservative: "#22c55e",
  Moderate:     "#eab308",
  Aggressive:   "#ef4444",
};

// ------------------------------------------------------------------ geometry
const M = { left: 78, top: 28, right: 26, bottom: 58 };
const PLOT_W = 980;
const PLOT_H = 384;
const COL_W = PLOT_W / DAYS.length;
const SVG_W = M.left + PLOT_W + M.right;
const SVG_H = M.top + PLOT_H + M.bottom;
// today line sits on the boundary between Jun 5 and Jun 6
const TODAY_X = M.left + (TODAY_IDX + 1) * COL_W;

const xCenter = (dayIdx) => M.left + (dayIdx + 0.5) * COL_W;
const yCenter = (impact) => M.top + PLOT_H * ((3 - impact) / 3 + 1 / 6);

// deterministic mini-grid offset so co-located dots don't overlap
function cellOffset(i, n) {
  const perRow = Math.min(n, 3);
  const rows = Math.ceil(n / 3);
  const col = i % 3;
  const row = Math.floor(i / 3);
  const dx = (col - (perRow - 1) / 2) * 21;
  const dy = (row - (rows - 1) / 2) * 22;
  return { dx, dy };
}

// ------------------------------------------------------------------ component
export default function MarketMatrix() {
  const [tab, setTab] = useState("matrix");
  const [activeInds, setActiveInds] = useState(() => new Set(Object.keys(INDUSTRIES)));
  const [selected, setSelected] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [risk, setRisk] = useState("All");

  const toggleInd = (key) =>
    setActiveInds((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });

  // group visible events by (dayIdx, impact) so we can spread them
  const positioned = useMemo(() => {
    const visible = EVENTS.filter((e) => activeInds.has(e.ind));
    const groups = {};
    visible.forEach((e) => {
      const k = `${e.dayIdx}-${e.impact}`;
      (groups[k] = groups[k] || []).push(e);
    });
    const out = [];
    Object.values(groups).forEach((arr) => {
      arr.forEach((e, i) => {
        const { dx, dy } = cellOffset(i, arr.length);
        out.push({ ...e, cx: xCenter(e.dayIdx) + dx, cy: yCenter(e.impact) + dy });
      });
    });
    return out;
  }, [activeInds]);

  const detail = selected || hovered;

  return (
    <div style={S.root}>
      <div style={S.header}>
        <div>
          <h1 style={S.h1}>US Market Pulse — Recency × Impact Matrix</h1>
          <div style={S.sub}>
            Snapshot <b style={{ color: "#e2e8f0" }}>Thursday, Dec 10 2026 — trading day, pre-market (~2 am ET overnight session; SPY −0.61%, QQQ −1.05% at ~1:49 am ET); stock and option quotes = Wed Dec 9 close, overnight prices ~1:50 am ET; AAPL premiums re-estimated (ESTIMATE)</b> · window: last 3 days → next 2 weeks ·
            color = industry · dot = event · {DIR.BULLISH.glyph}/{DIR.BEARISH.glyph}/{DIR.MIXED.glyph} = bullish / bearish / mixed ·
            upcoming: {DIR.BULLISH.glyph}/{DIR.BEARISH.glyph} = lean, {PENDING_GLYPH} = pending, no lean
            {LEAN_RECORD.hits + LEAN_RECORD.misses > 0 && (
              <> · lean record {LEAN_RECORD.hits}/{LEAN_RECORD.hits + LEAN_RECORD.misses} correct
                ({Math.round((100 * LEAN_RECORD.hits) / (LEAN_RECORD.hits + LEAN_RECORD.misses))}%)
                {LEAN_RECORD.since ? ` since ${LEAN_RECORD.since}` : ""}</>
            )}
          </div>
        </div>
        <div style={S.tabs}>
          <button style={tabBtn(tab === "matrix")} onClick={() => setTab("matrix")}>News Matrix</button>
          <button style={tabBtn(tab === "options")} onClick={() => setTab("options")}>Top Option Plays</button>
        </div>
      </div>

      {tab === "matrix" ? (
        <>
          {/* legend */}
          <div style={S.legend}>
            {Object.entries(INDUSTRIES).map(([k, v]) => {
              const on = activeInds.has(k);
              return (
                <button key={k} onClick={() => toggleInd(k)}
                        style={{ ...S.chip, opacity: on ? 1 : 0.32, borderColor: v.color }}>
                  <span style={{ ...S.dot, background: v.color }} />
                  {v.label}
                </button>
              );
            })}
            <span style={S.legendNote}>click a chip to filter · click a dot to pin its recommendation</span>
          </div>

          <div style={S.matrixWrap}>
            <svg width={SVG_W} height={SVG_H} style={{ display: "block" }}
                 onClick={() => setSelected(null)}>
              {/* future background */}
              <rect x={TODAY_X} y={M.top} width={M.left + PLOT_W - TODAY_X} height={PLOT_H}
                    fill="#1e293b" opacity={0.55} />
              <text x={(TODAY_X + M.left + PLOT_W) / 2} y={M.top + 15} fill="#64748b"
                    fontSize={11} textAnchor="middle" letterSpacing={2}>
                FORECAST / UPCOMING
              </text>

              {/* impact bands + labels */}
              {[1, 2, 3].map((lvl) => {
                const yTop = M.top + PLOT_H * ((3 - lvl) / 3);
                return (
                  <g key={lvl}>
                    {lvl < 3 && (
                      <line x1={M.left} y1={yTop} x2={M.left + PLOT_W} y2={yTop}
                            stroke="#334155" strokeDasharray="3 4" />
                    )}
                    <text x={M.left - 12} y={yCenter(lvl)} fill="#94a3b8" fontSize={11}
                          textAnchor="end" dominantBaseline="middle" fontWeight={600}>
                      {IMPACT_LABEL[lvl]}
                    </text>
                  </g>
                );
              })}

              {/* plot border */}
              <rect x={M.left} y={M.top} width={PLOT_W} height={PLOT_H} fill="none" stroke="#334155" />

              {/* day columns + x labels */}
              {DAYS.map((d) => {
                const x = M.left + d.idx * COL_W;
                const weekend = d.dow === "Sat" || d.dow === "Sun";
                return (
                  <g key={d.idx}>
                    {d.idx > 0 && (
                      <line x1={x} y1={M.top} x2={x} y2={M.top + PLOT_H} stroke="#1f2a3a" />
                    )}
                    <text x={x + COL_W / 2} y={M.top + PLOT_H + 20} fill={d.idx === TODAY_IDX ? "#f8fafc" : "#94a3b8"}
                          fontSize={11} textAnchor="middle" fontWeight={d.idx === TODAY_IDX ? 700 : 500}>
                      {d.date}
                    </text>
                    <text x={x + COL_W / 2} y={M.top + PLOT_H + 34} fill={weekend ? "#475569" : "#64748b"}
                          fontSize={9} textAnchor="middle">
                      {d.dow}
                    </text>
                  </g>
                );
              })}

              {/* TODAY divider */}
              <line x1={TODAY_X} y1={M.top - 6} x2={TODAY_X} y2={M.top + PLOT_H + 6}
                    stroke="#f8fafc" strokeWidth={2} />
              <text x={TODAY_X} y={M.top - 12} fill="#f8fafc" fontSize={11} textAnchor="middle"
                    fontWeight={700} letterSpacing={1}>
                ▸ TODAY (Jun 5)
              </text>

              {/* axis titles */}
              <text x={M.left + PLOT_W / 2} y={SVG_H - 6} fill="#cbd5e1" fontSize={12}
                    textAnchor="middle" fontWeight={600} letterSpacing={1}>
                RECENCY  →  (past · today · upcoming)
              </text>
              <text x={16} y={M.top + PLOT_H / 2} fill="#cbd5e1" fontSize={12} fontWeight={600}
                    textAnchor="middle" letterSpacing={1}
                    transform={`rotate(-90 16 ${M.top + PLOT_H / 2})`}>
                IMPACT  ↑
              </text>

              {/* event dots */}
              {positioned.map((e) => {
                const c = INDUSTRIES[e.ind].color;
                const isOn = detail && detail.id === e.id;
                return (
                  <g key={e.id} style={{ cursor: "pointer" }}
                     onMouseEnter={() => setHovered(e)}
                     onMouseLeave={() => setHovered(null)}
                     onClick={(ev) => { ev.stopPropagation(); setSelected(e); }}>
                    <circle cx={e.cx} cy={e.cy} r={isOn ? 13 : 10}
                            fill={c} stroke={isOn ? "#f8fafc" : "rgba(255,255,255,0.55)"}
                            strokeWidth={isOn ? 2.5 : 1} />
                    <text x={e.cx} y={e.cy} fill="#fff" fontSize={10} fontWeight={700}
                          textAnchor="middle" dominantBaseline="central" style={{ pointerEvents: "none" }}>
                      {dirGlyph(e)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* detail panel */}
          <div style={S.detail}>
            {detail ? (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <span style={{ ...S.dot, background: INDUSTRIES[detail.ind].color, width: 14, height: 14 }} />
                  <b style={{ color: "#f1f5f9" }}>{detail.headline}</b>
                  <span style={badge(detail.future ? "#38bdf8" : "#64748b")}>
                    {detail.future ? "UPCOMING" : "PAST"}
                  </span>
                  <span style={badge("#475569")}>{IMPACT_LABEL[detail.impact]} IMPACT</span>
                  <span style={badge(dirColor(detail.dir))}>{dirGlyph(detail)} {dirLabel(detail)}</span>
                </div>
                <div style={S.tickers}>{detail.tickers}</div>
                {detail.future && detail.basis && (
                  <div style={{ color: "#94a3b8", fontSize: 13, marginTop: 6 }}>
                    <b style={{ color: "#cbd5e1" }}>Lean basis:</b> {detail.basis}
                  </div>
                )}
                <div style={S.recBox}>
                  <span style={S.recLabel}>What to do</span> {detail.rec}
                </div>
              </>
            ) : (
              <span style={{ color: "#64748b" }}>Hover or click a dot to see the headline, affected tickers, and the recommended action.</span>
            )}
          </div>

          {/* full recommendation ledger */}
          <details style={S.ledger}>
            <summary style={S.ledgerSummary}>All {EVENTS.length} events &amp; recommendations (full ledger)</summary>
            <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
              {EVENTS.filter((e) => activeInds.has(e.ind))
                .slice()
                .sort((a, b) => a.dayIdx - b.dayIdx || b.impact - a.impact)
                .map((e) => (
                  <div key={e.id} style={S.ledgerRow} onClick={() => setSelected(e)}>
                    <span style={{ ...S.dot, background: INDUSTRIES[e.ind].color }} />
                    <span style={{ color: "#64748b", width: 52, fontSize: 12 }}>
                      {DAYS[e.dayIdx].date}
                    </span>
                    <span style={{ color: dirColor(e.dir), width: 16, textAlign: "center" }}>{dirGlyph(e)}</span>
                    <span style={{ flex: 1, color: "#cbd5e1", fontSize: 13 }}>
                      <b style={{ color: "#e2e8f0" }}>{e.tickers}</b> — {e.headline}
                      <span style={{ color: "#94a3b8" }}> → {e.rec}</span>
                    </span>
                  </div>
                ))}
            </div>
          </details>
        </>
      ) : (
        // ---------------------------------------------------------- options tab
        <div style={{ marginTop: 6 }}>
          <div style={S.optHead}>
            <div style={S.sub}>
              Strongest options plays for the coming month — strategy chosen per name by <b style={{ color: "#e2e8f0" }}>IV, sentiment &amp; upcoming binary events</b> (long calls/puts, debit &amp; credit spreads, cash-secured puts). Every idea is <b style={{ color: "#e2e8f0" }}>defined-risk</b> with total capital at risk <b style={{ color: "#e2e8f0" }}>under $1,500/trade</b> (debit × 100, or max loss / collateral) on a liquid chain. No naked shorts.
            </div>
            <div style={S.riskRow}>
              {["All", "Conservative", "Moderate", "Aggressive"].map((r) => (
                <button key={r} onClick={() => setRisk(r)}
                        style={{ ...S.riskBtn, ...(risk === r ? { background: r === "All" ? "#334155" : RISK_COLORS[r], color: "#0b1220", borderColor: "transparent" } : {}) }}>
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div style={S.optGrid}>
            {OPTION_PLAYS.map((p) => (
              <div key={p.ticker} style={S.optCard}>
                <div style={S.optTop}>
                  <span style={S.optRank}>#{p.rank}</span>
                  <b style={{ color: "#f8fafc", fontSize: 18 }}>{p.ticker}</b>
                  <span style={{ color: "#94a3b8" }}>{p.name}</span>
                  <span style={{ ...badge(sentColor(p.sentiment)), marginLeft: "auto" }}>{p.sentiment}</span>
                  <span style={{ color: "#cbd5e1", fontSize: 13 }}>{p.spot}</span>
                </div>
                <div style={S.optMeta}><span style={S.k}>Catalyst</span> {p.catalyst}</div>
                <div style={S.optMeta}><span style={S.k}>IV</span> {p.iv}</div>
                <div style={S.optMeta}><span style={S.k}>Liquidity</span> {p.liq}</div>
                <div style={S.optThesis}>{p.thesis}</div>
                <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
                  {p.ideas.filter((i) => risk === "All" || i.profile === risk).map((i, ix) => (
                    <div key={ix} style={S.ideaRow}>
                      <span style={{ ...S.ideaTag, background: RISK_COLORS[i.profile] }}>{i.profile}</span>
                      <span style={S.stratTag}>{i.strategy}</span>
                      <span style={{ color: "#e2e8f0", fontSize: 13 }}>{i.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={S.disclaimer}>
        ⚠ Educational analysis, <b>not financial advice</b>. Strikes, premiums &amp; IV are
        <b> estimates</b> from spot + implied vol — confirm live bid/ask, expirations, and assignment/margin terms on your broker before trading. Long options can
        expire worthless; credit &amp; cash-secured strategies carry assignment and collateral obligations. Size aggressive OTM ideas as lottery tickets.
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ helpers
function dirColor(d) {
  return d === "BULLISH" ? "#22c55e" : d === "BEARISH" ? "#f43f5e" : "#94a3b8";
}
function sentColor(s) {
  if (!s) return "#94a3b8";
  if (s.indexOf("Bull") > -1) return "#22c55e";
  if (s.indexOf("Bear") > -1) return "#f43f5e";
  return "#fbbf24";
}
function tabBtn(active) {
  return {
    ...S.tabBtn,
    background: active ? "#334155" : "transparent",
    color: active ? "#f8fafc" : "#94a3b8",
  };
}
function badge(color) {
  return {
    fontSize: 10, fontWeight: 700, letterSpacing: 0.5, padding: "2px 8px",
    borderRadius: 999, color: "#0b1220", background: color, whiteSpace: "nowrap",
  };
}

// ------------------------------------------------------------------ styles
const S = {
  root: {
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
    background: "#0b1220", color: "#cbd5e1", padding: 20, borderRadius: 14,
    maxWidth: 920, margin: "0 auto",
  },
  header: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" },
  h1: { margin: 0, fontSize: 20, color: "#f8fafc", fontWeight: 700 },
  sub: { fontSize: 12.5, color: "#94a3b8", marginTop: 4, lineHeight: 1.5 },
  tabs: { display: "flex", gap: 4, background: "#0f1729", padding: 4, borderRadius: 10, border: "1px solid #1f2a3a" },
  tabBtn: { border: "none", padding: "7px 14px", borderRadius: 7, fontSize: 13, fontWeight: 600, cursor: "pointer" },
  legend: { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", margin: "16px 0 10px" },
  chip: {
    display: "inline-flex", alignItems: "center", gap: 7, padding: "5px 11px",
    background: "#0f1729", border: "1.5px solid", borderRadius: 999, color: "#e2e8f0",
    fontSize: 12.5, fontWeight: 600, cursor: "pointer",
  },
  dot: { width: 11, height: 11, borderRadius: "50%", display: "inline-block", flexShrink: 0 },
  legendNote: { color: "#475569", fontSize: 11.5, marginLeft: 4 },
  matrixWrap: { background: "#0f1729", border: "1px solid #1f2a3a", borderRadius: 12, padding: 8, overflowX: "auto" },
  detail: {
    marginTop: 12, background: "#0f1729", border: "1px solid #1f2a3a", borderRadius: 10,
    padding: 14, minHeight: 58,
  },
  tickers: { color: "#7dd3fc", fontSize: 13, fontWeight: 600, marginTop: 8, fontFamily: "ui-monospace, monospace" },
  recBox: { marginTop: 8, fontSize: 13.5, color: "#e2e8f0", lineHeight: 1.5 },
  recLabel: {
    fontSize: 10, fontWeight: 800, letterSpacing: 1, color: "#0b1220", background: "#fbbf24",
    padding: "2px 7px", borderRadius: 5, marginRight: 8,
  },
  ledger: { marginTop: 12, background: "#0f1729", border: "1px solid #1f2a3a", borderRadius: 10, padding: "10px 14px" },
  ledgerSummary: { cursor: "pointer", color: "#cbd5e1", fontSize: 13, fontWeight: 600 },
  ledgerRow: { display: "flex", alignItems: "center", gap: 10, padding: "6px 8px", borderRadius: 7, cursor: "pointer", background: "#0b1220" },
  optHead: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 },
  riskRow: { display: "flex", gap: 6 },
  riskBtn: {
    border: "1.5px solid #334155", background: "transparent", color: "#cbd5e1",
    padding: "6px 12px", borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: "pointer",
  },
  optGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(270px, 1fr))", gap: 12 },
  optCard: { background: "#0f1729", border: "1px solid #1f2a3a", borderRadius: 12, padding: 14 },
  optTop: { display: "flex", alignItems: "center", gap: 8, marginBottom: 10 },
  optRank: { fontSize: 11, fontWeight: 800, color: "#0b1220", background: "#38bdf8", padding: "2px 7px", borderRadius: 6 },
  optMeta: { fontSize: 12.5, color: "#cbd5e1", marginTop: 4, lineHeight: 1.45 },
  k: { display: "inline-block", width: 72, color: "#64748b", fontWeight: 600, fontSize: 11 },
  optThesis: { fontSize: 12.5, color: "#94a3b8", marginTop: 10, lineHeight: 1.5, fontStyle: "italic" },
  ideaRow: { display: "flex", alignItems: "center", gap: 8, background: "#0b1220", padding: "6px 8px", borderRadius: 7, flexWrap: "wrap" },
  ideaTag: { fontSize: 10, fontWeight: 800, color: "#0b1220", padding: "2px 7px", borderRadius: 5, width: 88, textAlign: "center", flexShrink: 0 },
  stratTag: { fontSize: 10, fontWeight: 700, color: "#cbd5e1", border: "1px solid #334155", background: "#0f1729", padding: "2px 7px", borderRadius: 5, whiteSpace: "nowrap", flexShrink: 0 },
  disclaimer: {
    marginTop: 16, fontSize: 11.5, color: "#64748b", lineHeight: 1.5,
    borderTop: "1px solid #1f2a3a", paddingTop: 12,
  },
};
