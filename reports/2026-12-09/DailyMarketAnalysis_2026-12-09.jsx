import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Wednesday, December 9, 2026 — trading day, built ~2–3 am ET (pre-market).
 * Stock closes, 50/200-day averages, RSI and 20-day volume from Yahoo daily bars (Tue Dec 8 close), cross-checked with the Nasdaq
 * quote API official close; overnight prices from the Nasdaq quote API (overnight session, ~1:47–1:57 am ET). Option bid/ask,
 * open interest and volume from the Nasdaq option chain (Dec 8 session); per-strike IV and delta computed from those mids
 * (Black-Scholes on the put-call-parity forward); IV rank, IV percentile and 30-day option volume from OptionCharts. TSLA (−1.75%),
 * META (−1.27%) and NVDA (−1.21%) moved more than 1% overnight, so their premiums are re-estimated at the overnight price
 * (labelled ESTIMATE). Regime: RISK-OFF (S&P 500 under its 50- and 200-day, VIX 21.8, 10-year 5.0%, FOMC hike today).
 * Re-price every idea at the 9:30 am open.
 * Window: last 3 days (Dec 6) → coming 2 weeks (Dec 23).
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

// 18-day axis: Dec 6 .. Dec 23 (last 3 days → coming 2 weeks). Today = index 3 (Dec 9).
const DAYS = [
  { idx: 0, date: "Dec 6", dow: "Sun" },
  { idx: 1, date: "Dec 7", dow: "Mon" },
  { idx: 2, date: "Dec 8", dow: "Tue" },
  { idx: 3, date: "Dec 9", dow: "Wed" }, // TODAY
  { idx: 4, date: "Dec 10", dow: "Thu" },
  { idx: 5, date: "Dec 11", dow: "Fri" },
  { idx: 6, date: "Dec 12", dow: "Sat" },
  { idx: 7, date: "Dec 13", dow: "Sun" },
  { idx: 8, date: "Dec 14", dow: "Mon" },
  { idx: 9, date: "Dec 15", dow: "Tue" },
  { idx: 10, date: "Dec 16", dow: "Wed" },
  { idx: 11, date: "Dec 17", dow: "Thu" },
  { idx: 12, date: "Dec 18", dow: "Fri" },
  { idx: 13, date: "Dec 19", dow: "Sat" },
  { idx: 14, date: "Dec 20", dow: "Sun" },
  { idx: 15, date: "Dec 21", dow: "Mon" },
  { idx: 16, date: "Dec 22", dow: "Tue" },
  { idx: 17, date: "Dec 23", dow: "Wed" },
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
const LEAN_RECORD = { hits: 7, misses: 3, since: "2026-11-16" };

// ------------------------------------------------------------------ events
// dayIdx maps the event date onto the 9-day axis above.
const EVENTS = [
  { id: "t1", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 7: the chip unwind. Nvidia −5.72% to $130.87 (its fourth straight loss) after the Dec 4 Form 12b-25 cited material weaknesses in internal controls; SMH −3.96%; the Nasdaq-100 closed 7% under its 50-day [Yahoo daily bars; SEC EDGAR NT 10-Q]", tickers: "NVDA · SMH · QQQ",
    rec: "AVOID new chip longs until Nvidia files: SMH is 18% under its 50-day. See the NVDA play (bear put spreads plus a ~1.2σ bear call spread)." },
  { id: "t2", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 8: software led a rebound. Microsoft +3.99% to $476.88 (Brad Smith's AI-safety framework for Congress; Tigress target $710 from $690); IGV +3.94%, Fortinet +9.60%, IBM +6.76%, Cisco +5.76%, CrowdStrike +4.77%. Nasdaq Composite +0.84% to 24,026.11, Nasdaq-100 +0.90% [Motley Fool; Swingfolio; Company Chronicle; Yahoo daily bars]", tickers: "MSFT · IGV · QQQ",
    rec: "HOLD, don't chase: MSFT is still 7.4% under its 50-day ($514.9) and gave back 1.6% overnight. One up day inside a downtrend is not a trend change." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 8: Nvidia −0.77% to $129.86 (range $126.70–134.58), a fifth straight loss. The DOJ unsealed a superseding indictment over ~$2.5B of Nvidia-equipped Super Micro servers allegedly diverted to China via Megaspeed; JPMorgan stays Underweight on Nvidia bonds and S&P is reviewing the AA rating. No 10-Q on EDGAR as of ~9 pm ET. SMCI −3.27%, AMD −2.27%, Micron −1.91% (Stifel target $1,000 from $1,500); SOX −0.65% [US News; investingLive; Yahoo live blog; Yahoo daily bars]", tickers: "NVDA · SMCI · MU",
    rec: "SELL rallies: bearish below $152 (the pre-notice close). A bear put debit spread fits; see the NVDA play." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 8 after the close: Synopsys FQ4 beat. Revenue $2.612B vs ~$2.56B; non-GAAP EPS $4.42 vs ~$4.12 (Benzinga basis); FY27 guide revenue $11.1–11.2B, EPS $19.04–19.12. Stock +4.98% in the session, then $445.50 overnight (+6.1%) [PR Newswire; Company Chronicle; Nasdaq quote API]", tickers: "SNPS · CDNS",
    rec: "HOLD: the beat confirms chip-design demand is intact even as chip stocks fall. Don't chase a 6% gap; the 50-day is $452.9." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 8: Samsung agreed to buy Modexus Solutions (formerly Modine; data-center cooling) for ~$14.5B cash at $267.35 a share; MOD traded $252.54 after hours vs a $205.51 close [Yahoo Finance]", tickers: "MOD · VRT",
    rec: "HOLD MOD for the spread only; the 6% gap to the deal price is regulatory risk. Read-through is positive for cooling peers." },
  { id: "t6", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Wed Dec 9: Nvidia's 10-Q extension expires (CONFIRMED by rule: the Dec 4 Form 12b-25 commits to file within five calendar days of the due date). Nothing was on EDGAR at last check; a miss triggers a Nasdaq deficiency notice (60 days to submit a plan). NVDA $128.29 overnight (−1.2%) [SEC EDGAR; Nasdaq.com / Motley Fool; Nasdaq quote API]", tickers: "NVDA · SMH",
    rec: "BINARY: a clean filing could squeeze it toward $150; a miss or restatement opens the $124.50 52-week low. Keep NVDA exposure defined-risk." },
  { id: "t7", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Wed Dec 9 AMC: Broadcom FQ4 (CONFIRMED on the Nasdaq calendar; cons. EPS $3.45 Zacks basis, 0 up / 0 down revisions). Dec 18 straddle implies ±12.3%; put IV 101% vs call IV 96% at ±8% strikes. AVGO $306.18 overnight (−1.9%), 7.1% under its 50-day [Nasdaq calendar; Nasdaq option chain; Nasdaq quote API]", tickers: "AVGO · SMH · MRVL",
    rec: "WATCH: no measurable lean. A beat on AI revenue is expected; the fiscal-2027 AI guide decides whether semis can bounce." },
  { id: "t8", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 9 AMC: Adobe FQ4 (CONFIRMED on the Nasdaq calendar; cons. EPS $5.11, 0 up / 0 down revisions). Dec 18 implied move ±10.9%; put/call open interest 0.50. ADBE +2.64% Tuesday to $220.58, still 7.7% under its 50-day [Nasdaq calendar; Nasdaq option chain; Yahoo daily bars]", tickers: "ADBE · CRM",
    rec: "HOLD / no new position: Tuesday's software rally raised the bar. A soft FY27 guide re-opens the $190 52-week low." },
  { id: "t9", ind: "tech", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 10 BMO: Ciena FQ4 (CONFIRMED on the Nasdaq calendar; cons. EPS $1.76, 0 up / 1 down). Dec 18 straddle implies ±16.9%; Monday's put skew has gone (put IV 137% vs call IV 140%). CIEN −10.9% in five sessions to $263.74 [Nasdaq calendar; Nasdaq option chain; Yahoo daily bars]", tickers: "CIEN · ANET",
    rec: "WATCH: the lean is withdrawn because skew flipped and the run-up has reversed. Bearish only below $234 (the 20-day closing low)." },
  { id: "t10", ind: "tech", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11 after the close: Nasdaq-100 annual reconstitution results (CONFIRMED, Nasdaq Dec 3 release; effective before the open Dec 21) and FTSE Russell's first December semi-annual reconstitution takes effect (CONFIRMED, LSEG: ~21 Russell 1000 and ~125 Russell 2000 additions expected) [Nasdaq; CNBC; FTSE Russell]", tickers: "QQQ · IWM · ANT",
    rec: "WATCH the deletion list: removed names usually see forced selling into the Dec 18 rebalance; expect a heavy closing auction Friday." },
  { id: "t11", ind: "tech", dayIdx: 8, future: true, impact: 3, dir: "MIXED",
    headline: "Mon Dec 14 AMC: Oracle FQ2 (EXPECTED on the Nasdaq calendar; cons. EPS $1.56, 0 up / 0 down). 30-day IV 90.2%, IV rank 96; Dec 18 straddle implies ±16.9%; put IV 135% vs call IV 132%. ORCL $97.18, 21.5% under its 50-day. MKS holds an investor day the same morning [Nasdaq calendar; OptionCharts; Nasdaq option chain; StockTitan]", tickers: "ORCL · MKSI",
    rec: "AVOID directional bets: skew is flat and drift alone is not a lean. Any position should be a defined-risk spread sized for a ±17% move." },
  { id: "t12", ind: "tech", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15: Anthropic's first major lock-up release, up to ~303M shares (174M Class A + 129M Class N) (ESTIMATED: Motley Fool and StockAnalysis citing the prospectus), six days before it enters the Nasdaq-100 [Motley Fool; StockAnalysis; FX Leaders]", tickers: "ANT · QQQ",
    rec: "AVOID until the supply clears: lock-up selling and Dec 21 index buying pull in opposite directions, so there is no clean lean." },
  { id: "t13", ind: "tech", dayIdx: 11, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Micron FQ1 (cons. EPS $37.95, 0 up / 0 down; Dec 18 straddle ±14.4%; put IV 119% vs call IV 112%). MU $665.15, 20.8% under its 50-day; Stifel cut its target to $1,000 from $1,500 (Buy) on Dec 8 [Nasdaq calendar; Nasdaq option chain; Yahoo live blog; Yahoo daily bars]", tickers: "MU · SMH",
    rec: "WATCH: memory-pricing commentary sets the tone for semis into year-end. No lean: mild put skew alone is not one-sided." },
  { id: "t14", ind: "tech", dayIdx: 11, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "Dec 18 put IV 82% vs call IV 75% at ±8% strikes (+8 vol pts) [Nasdaq option chain]; EPS revisions 0 up / 2 down in 4 weeks [Nasdaq/Zacks]; +13.3% in 10 sessions raises the bar [Yahoo]",
    headline: "Thu Dec 17 BMO: Accenture FQ1 (cons. EPS $3.90). Dec 18 implied move ±9.2%; ACN rallied 13.3% in 10 sessions to $251.95 [Nasdaq calendar; Nasdaq option chain; Yahoo daily bars]", tickers: "ACN · IBM",
    rec: "WATCH: bearish into the print. A bear put debit spread fits if it loses $240 after the report; don't buy the run-up." },
  { id: "t15", ind: "tech", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 21, before the open: index changes take effect. Anthropic enters the Nasdaq-100; Cheniere and Roivant join the S&P 500, replacing Alexandria Real Estate and Mosaic; TG Therapeutics and Life Time move to the MidCap 400 (CONFIRMED: Nasdaq Dec 3; S&P Dow Jones Indices Dec 4) [Nasdaq; press.spglobal.com]", tickers: "QQQ · LNG · ROIV",
    rec: "WATCH: index-add buying is usually front-run into the Dec 18 close; don't chase the adds on the effective date." },
  { id: "e1", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 8: crude bounced. Reuters has Brent +1% and WTI +0.9% after Houthi strikes hit a Saudi gas facility and Washington added sanctions on Iranian oil shipping; USO +1.25% to $137.17, XLE +0.27%, Exxon +0.36% to $162.74 [Reuters via KFGO; Yahoo daily bars]", tickers: "USO · XLE · XOM",
    rec: "HOLD energy, don't add: USO is still 7.7% under its 50-day. Bullish only on a WTI close back above ~$85." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 8: the EIA's Short-Term Energy Outlook cut its Brent forecast by $1 to $96 for 2026 and $85 for 2027, with global stocks building 3.4M b/d in H1 2027. API then reported crude +2.23M bbl (vs +1.3M expected), gasoline +5.15M, distillate +5.06M; Brent $90.84 and WTI $82.35 early Wednesday [Longbridge; Reuters via KFGO]", tickers: "USO · XLE",
    rec: "WATCH: a supply-surplus forecast plus product builds caps rallies; a bear put spread on USO fits only below $133 (the 20-day closing low)." },
  { id: "e3", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 9, 10:30 am ET: EIA weekly petroleum status report (cons. crude +1.5M bbl; prior +3.29M, gasoline +1.14M). API's Tuesday numbers pointed to builds in crude and both products [Nasdaq economic calendar; Reuters via KFGO]", tickers: "USO · XLE",
    rec: "WATCH: a second straight build in crude and gasoline would confirm the demand worry; a draw would squeeze shorts after a 5.7% weekly drop." },
  { id: "e4", ind: "energy", dayIdx: 8, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Dec 14: OPEC Monthly Oil Market Report (Nasdaq calendar; not verified on opec.org). The Nov 29 OPEC+ ministerial ended without 2027 quotas and the next one is Jun 6, 2027 [Nasdaq economic calendar; OPEC+ press coverage]", tickers: "USO · XLE",
    rec: "WATCH: demand-growth revisions matter more than quotas while Gulf supply is disrupted." },
  { id: "e5", ind: "energy", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16, 10:30 am ET: EIA weekly petroleum status report; no holiday shift, so the Dec 23 report is also at the normal time (CONFIRMED, eia.gov schedule) [eia.gov]", tickers: "USO · XLE",
    rec: "WATCH: product inventories into the holiday driving season are the swing factor." },
  { id: "h1", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: Johnson & Johnson's Enterprise Business Review guided 2027 adjusted EPS to $10.90–11.10 vs $11.52 consensus (includes ~$1.43 of deal dilution) but set a 7–9% sales CAGR for 2026–2032 and $30B of free cash flow in 2029. JNJ closed −0.03% at $267.84, on its 50-day [Investing.com; Swingfolio; Yahoo daily bars]", tickers: "JNJ · XLV",
    rec: "HOLD: the near-term guide is light and the long-term targets are strong, so the stock did nothing. JNJ options are too wide to trade it." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 8: XBI −2.49% to $157.57. Cogent Biosciences closed ~35% lower at $24.91 on the FDA's REMS requirement; Summit −10.35%, Biohaven −6.59%, Cytokinetics −11.3% intraday despite a Medison deal ($100M upfront) [Tickeron; Swingfolio; HDFC Sky; Yahoo daily bars]", tickers: "XBI · COGT · SMMT",
    rec: "AVOID bottom-fishing single-name biotech; XBI is still 2.8% above its 50-day ($153.3), which is the level to watch." },
  { id: "h3", ind: "health", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 9: San Antonio Breast Cancer Symposium, Dec 8–11 (CONFIRMED, aacr.org). Lilly's EMBER-3 final overall-survival data for imlunestrant is the main readout. LLY $1,424.10, 3.5% under its 52-week high [aacr.org; Yahoo daily bars]", tickers: "LLY · AZN · XLV",
    rec: "HOLD LLY: survival data is incremental next to obesity. LLY options are too wide to trade; own shares, not calls." },
  { id: "h4", ind: "health", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12 – Tue Dec 15: ASH annual meeting, New Orleans (CONFIRMED, hematology.org). Beam's risto-cel BEACON data Dec 12; J&J MonumenTAL-6 and Genmab EPCORE DLBCL-4; all six late-breakers on Dec 15. Vanda's imsidolimab PDUFA is Dec 12 (ESTIMATED, aggregator) [hematology.org; pdufa.bio]", tickers: "BEAM · JNJ · VNDA",
    rec: "WATCH: myeloma data is incremental for large caps; the bigger moves come in small-cap hematology names." },
  { id: "h5", ind: "health", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: Pfizer 2027 guidance call (ESTIMATED: GuruFocus says it was announced Dec 8; the pfizer.com release was not retrieved) [GuruFocus]", tickers: "PFE · XLV",
    rec: "WATCH: J&J's light 2027 EPS guide sets a cautious tone for big-pharma outlooks; a revenue guide above consensus would be the surprise." },
  { id: "h6", ind: "health", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: FDA action date for Corcept's relacorilant in Cushing's syndrome, a resubmission (ESTIMATED: aggregator citing company disclosure). The FDA calendar lists no advisory committees for December [pdufa.bio; fda.gov]", tickers: "CORT",
    rec: "BINARY: approval removes the overhang; a second rejection would be severe. Stock only, small size; no lean on a single-outcome event." },
  { id: "h7", ind: "health", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22 – Wed Dec 23: FDA action dates for Mineralys' lorundrostat in hypertension (Dec 22) and Gilead / Arcellx's anito-cel in multiple myeloma (Dec 23) (both ESTIMATED: aggregator citing company disclosures) [pdufa.bio]", tickers: "MLYS · ACLX · GILD",
    rec: "BINARY: two approvals would support XBI into year-end. Gilead is the lower-risk way to own the anito-cel decision." },
  { id: "f1", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 7: S&P 500 −1.02% to 7,222.54, closing under its 200-day for a second session; VIX 23.26 [Yahoo daily bars]", tickers: "SPY · QQQ · IWM",
    rec: "RISK-OFF: keep a defined-risk hedge; SPY back above its 200-day (~$735) would end the signal." },
  { id: "f2", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 8 close: S&P 500 +0.48% to 7,257.08, Dow +0.63% to 50,738.80, Russell 2000 −0.32% to 2,716.49. Narrow: equal-weight RSP was flat and only 4 of 11 sectors rose. VIX 21.83 vs VIX3M 22.82. The S&P is still 3.8% under its 50-day and 1.5% under its 200-day (7,371) [Company Chronicle; Swingfolio; Yahoo daily bars]", tickers: "SPY · RSP · IWM",
    rec: "HOLD hedges: a megacap-software bounce on weak breadth is not a regime change. S&P futures were −0.3% Tuesday evening." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 8: Citigroup −1.6% after its CFO told the Goldman Sachs conference Q4 investment-banking revenue will be ~10% lower y/y, and the FT reported regulators are keeping its 2020 consent orders. JPMorgan −1.03% to $311.53; Bank of America flat at $46.54, its 52-week closing low; KRE $65.63 on 36.3M shares (2× its 20-day average), RSI 27 [Investing.com; Yahoo daily bars]", tickers: "C · BAC · JPM · KRE",
    rec: "SELL strength in banks: bearish below $49 on BAC. See the BAC play (bear put debit spreads)." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: a strong 10-year auction ($39B at 4.977%, a 0.9 bp stop-through; bid-to-cover 2.64) met weak data: NFIB 95.2 vs 98.0, trade deficit $120.3B, and Atlanta Fed GDPNow cut to 1.6% from 3.1%. Q3 productivity was revised up to 4.9%. 10-year 5.01%, 2-year 4.83% (2s10s +18 bp); TLT −0.31% to $80.38 [TheStreet Pro; NFIB; Yahoo Finance; Nasdaq economic calendar]", tickers: "TLT · IEF",
    rec: "HOLD duration: growth is slowing but a hiking Fed and a 5% 10-year cap the rally until CPI." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 8: bitcoin ~$47.5k. IBIT −0.41% to $26.85, a new closing low (−37% in a month, RSI 19); Strategy −1.03% to $64.40 and more than $20B underwater on its holdings; Coinbase +0.12% [Yahoo live blog; Yahoo daily bars]", tickers: "IBIT · MSTR · COIN",
    rec: "AVOID crypto proxies: deeply oversold but with no base yet; wait for IBIT to hold above $30." },
  { id: "f6", ind: "finance", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Wed Dec 9: FOMC statement and projections 2:00 pm ET, press conference 2:30 (CONFIRMED, federalreserve.gov). A 25 bp hike to 4.00–4.25% is 94.9% priced, 5.1% on 50 bp (CME FedWatch, Dec 8, via Kiplinger). September's 2027 median dot was 4.1%; previews expect one more 2027 hike and up to two dissents for 50 bp [federalreserve.gov; Kiplinger; Nasdaq economic calendar]", tickers: "SPY · TLT · KRE",
    rec: "WATCH the dots, not the hike: two or more 2027 hikes reads hawkish and hits banks and small caps hardest; one or none lets the bounce extend." },
  { id: "f7", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 9: Goldman Sachs U.S. Financial Services Conference, day two. Wells Fargo's CEO at 8:35 am ET and JPMorgan's CFO at 10:00 am (CONFIRMED, JPM IR); Bank of America's Moynihan was listed for 9:00 am (prior report's source, not re-verified today) [JPMorgan IR; Investing.com]", tickers: "JPM · BAC · WFC",
    rec: "WATCH for Q4 trading and investment-banking guides: Citi's −10% IB comment set a low bar, so in-line remarks could squeeze oversold banks." },
  { id: "f8", ind: "finance", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 10, 8:30 am ET: November CPI (CONFIRMED, bls.gov). Consensus headline −0.1% m/m, 3.7% y/y; core +0.2% m/m, 2.9% y/y. The Cleveland Fed nowcast (Dec 8, via StockTitan) is in line: −0.06% / 3.73%, core 0.21% / 2.87%. Also jobless claims (cons. 193k) and a $22B 30-year reopening at 1:00 pm [bls.gov; StockTitan; Nasdaq economic calendar; Treasury]", tickers: "TLT · SPY · QQQ",
    rec: "HOLD: no lean, since the nowcast matches consensus. A hot core (0.3%+) means TLT down and banks down; a soft one rallies duration." },
  { id: "f9", ind: "finance", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: November PPI (CONFIRMED, bls.gov; prior +0.3% m/m) and the Empire State survey (prior 7.8) [bls.gov; Nasdaq economic calendar]", tickers: "TLT · SPY",
    rec: "WATCH: pipeline inflation after CPI; it matters more if CPI surprises." },
  { id: "f10", ind: "finance", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: ECB and Bank of England decisions (ESTIMATED dates; trackers show ~88% and ~75% odds of hikes), plus US housing starts and permits (prior 1.309M / 1.297M), Philly Fed (prior 6.3) and jobless claims at 8:30 am ET [third-party central-bank calendars; Nasdaq economic calendar]", tickers: "FXE · TLT · ITB",
    rec: "WATCH: synchronized hikes abroad keep global yields high; weak starts would echo Toll Brothers' guide cut." },
  { id: "f11", ind: "finance", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18: quarterly options expiration (the standard December expiry on the chain; not verified with an exchange source) ahead of the Dec 21 index changes. The Bank of Japan also decides (ESTIMATED; trackers split between a hike and a hold) [Nasdaq option chain; third-party calendars]", tickers: "SPY · QQQ",
    rec: "EXPECT pinning and heavy volume; don't open short-dated spreads into the close." },
  { id: "f12", ind: "finance", dayIdx: 17, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 23, 8:30 am ET: Q3 GDP (third estimate) and November personal income and outlays with the PCE price index (CONFIRMED, bea.gov). A 5-year TIPS reopening and 2-year FRN auction the same day; consumer confidence is Dec 22 (prior 103.3) [bea.gov; Treasury tentative schedule; Nasdaq economic calendar]", tickers: "SPY · TLT",
    rec: "WATCH: the Fed's preferred inflation gauge lands in thin pre-holiday trade (1:00 pm close Dec 24), so moves can be exaggerated." },
  { id: "c1", ind: "consumer", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 7: Tesla −10.36% to $368.12 after merger talks with SpaceX ended, closing under both its 50-day and 200-day [Motley Fool; Yahoo daily bars]", tickers: "TSLA · SPCX",
    rec: "SELL rallies toward $380: the merger premium is gone. See the TSLA play (bear put spreads)." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 8: Tesla −0.93% to $364.70 after trading down to $351.93, then $358.33 overnight (−1.75%). SpaceX +5.40% on a Deutsche Bank note even as a lock-up released up to 797.6M shares [Motley Fool; Swingfolio; Nasdaq quote API]", tickers: "TSLA · SPCX",
    rec: "SELL rallies: bearish below $385 (the 50- and 200-day cluster). A bear put debit spread fits; see the TSLA play." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 8 after the close: Lululemon Q3. EPS $1.74 included $0.56 of tariff refunds; revenue $2.34B (−9%), Americas comps −19%. FY revenue guide cut to $10.26–10.36B (Street $10.46B) and Q4 EPS guided to $3.03–3.29 vs $4.05. LULU $88.99 overnight (−7.4%), below its $90.38 52-week low [CNBC; Motley Fool; Nasdaq quote API]", tickers: "LULU · NKE",
    rec: "AVOID: a guide cut into the holidays with Americas comps −19% is a broken story; bearish below $96 (Tuesday's close)." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 8: AutoZone −6.74% to $3,018.95 despite FQ1 EPS of $37.51 vs $35.24 consensus: domestic comps slowed to +0.2% in the first two weeks of November and opex rose 8.8% [AutoZone IR; Swingfolio; Yahoo daily bars]", tickers: "AZO · ORLY",
    rec: "AVOID: selling on a headline beat shows the market is trading the slowdown; AZO is under both moving averages." },
  { id: "c5", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 8: Toll Brothers −5.48% after FQ4 EPS of $4.11 vs $4.86 and a Q1 delivery guide of 1,600–1,700 vs 1,875 expected. PulteGroup −3.97%, Lennar −2.86% to $76.32 (a 20-day closing low), ITB −1.92% [Swingfolio; Yahoo daily bars]", tickers: "TOL · LEN · ITB",
    rec: "AVOID homebuilders into Lennar (Dec 16): mortgage rates near 7.3% and a luxury-builder guide cut are a poor read-through." },
  { id: "c6", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 9: Chewy FQ3 before the open (Nasdaq calendar; cons. EPS $0.19). Lowe's analyst conference and Rivian's Autonomy & AI Day were listed for today in the prior report (not re-verified today). LOW $230.36, 9% above its 50-day [Nasdaq calendar; Yahoo daily bars]", tickers: "CHWY · LOW · RIVN",
    rec: "WATCH LOW: after Toll's guide cut a cautious 2027 housing outlook is the risk for a stock 9% above its 50-day." },
  { id: "c7", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "EPS revisions 3 up / 1 down over the last 4 weeks [Nasdaq/Zacks earnings forecast]",
    headline: "Thu Dec 10 AMC: Costco FQ1 (CONFIRMED on the Nasdaq calendar; cons. EPS $4.90). Dec 18 implied move ±4.2%; COST $1,085.86, 5.6% above its 50-day; put/call open interest 2.03 (norm unknown, not counted) [Nasdaq calendar; Nasdaq option chain; Yahoo daily bars]", tickers: "COST · WMT",
    rec: "HOLD/ADD on a dip: estimates are rising into the print. A membership-fee miss is the risk; the ±4.2% implied move caps the reward for options." },
  { id: "c8", ind: "consumer", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16 AMC: Lennar FQ4 (cons. EPS $1.44, 0 up / 0 down; Dec 18 implied ±8.2%); Jabil FQ1 before the open (cons. $3.54). Toll's miss is a bearish read-through, but LEN's call IV (77%) is above its put IV (66%), so the signals disagree [Nasdaq calendar; Nasdaq option chain; Swingfolio]", tickers: "LEN · ITB · JBL",
    rec: "WATCH: no lean. LEN is already −14% in a month; bearish only on a close below $71.78 (the 52-week low)." },
  { id: "c9", ind: "consumer", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16: November retail sales 8:30 am (prior +0.2%; control +0.6%), industrial production 9:15 (CONFIRMED, Fed G.17), flash PMIs 9:45 (prior composite 53.7), NAHB index 10:00 (prior 25) [Nasdaq economic calendar; federalreserve.gov]", tickers: "XRT · SPY",
    rec: "WATCH: the first hard read on the holiday consumer after AutoZone and Lululemon both flagged a November slowdown." },
  { id: "c10", ind: "consumer", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Nike FQ2 (cons. EPS $0.36, 1 up / 0 down; Dec 18 implied ±9.6%; call IV 86% vs put IV 73%). Call skew and the revision lean up, but Lululemon's −19% Americas comps is a bearish peer read. General Mills, Cintas and FactSet report before the open [Nasdaq calendar; Nasdaq option chain; CNBC]", tickers: "NKE · LULU · GIS",
    rec: "WATCH NKE at $34.38, −10.9% in a month: signals disagree, so wait for the print; margins matter more than revenue." },
  { id: "c11", ind: "consumer", dayIdx: 12, future: true, impact: 1, dir: "MIXED",
    headline: "Fri Dec 18: Darden FQ2 before the open (cons. EPS $2.28, 1 up / 1 down; Dec 18 implied ±6.1%); Carnival (cons. $0.22) and Paychex also report [Nasdaq calendar; Nasdaq option chain]", tickers: "DRI · CCL · PAYX",
    rec: "HOLD: flat skew and offsetting revisions give no lean." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "TSLA", name: "Tesla", rank: 1, spot: "$364.70 (Tue Dec 8 close, −0.93%; overnight ~$358.33, −1.75%, at 1:54 am ET) [Yahoo daily bars / Nasdaq quote API ($364.57 official close)]", sentiment: "Bearish",
    catalyst: "SpaceX merger talks ended Dec 7 (CONFIRMED; Motley Fool) · FOMC today Dec 9, 2:00 pm ET; CPI Dec 10 (CONFIRMED) · Q4 deliveries early January (date n/a) · Q4 earnings Jan 27 (EST., Nasdaq), after expiry · no dividend",
    iv: "IV ~48.9% ATM (Jan 15; 360P 49.4%, 340P 51.6%, 320P 53.7%, 310P 55.6%, 420C 45.9%, 430C 46.3%) · 30-day IV 48.9%, IVR 46, IV percentile 90 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$55.8 (±15.6%) from $358.33", liq: "A — 30d avg ~1.67M contracts/day (Tue 1.25M, P/C 0.63), 20d avg ~34.1M shares/day; OI 14,320 / 16,459 on the Jan 360P/320P, 7,020 / 9,300 on the 340P/310P, 14,072 / 13,636 on the 420C/430C; legs 2.6–9.8% wide ($0.15–0.50) at the Dec 8 close; the 430C sits at the 9.8% edge of the gate, and the call legs are 17–20% from spot because 1σ is ±15.6% [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "CARRIED and re-struck to the overnight price (then $368.12, now $364.70 close and $358.33 overnight: working). Tuesday's bounce attempt failed: it traded down to $351.93, closed 4.6% under its 50-day ($382.3) and 4.2% under its 200-day ($380.8), and sold off again overnight. With the SpaceX premium gone, the next supports are the $345.82 20-day closing low and ~$320. Risk: a dovish Fed today or any merger-revival headline could gap it back over the moving averages, and IV percentile 90 makes premium expensive. Invalid on a close above $385. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $420C / buy $430C (mids 4.24 − 3.20; Tue-close mids 5.38 − 4.10) · Jan 15 '27 · credit $1.04 ESTIMATE · capital ~$896 · max profit ~$104 · BE $421.04 · R:R 1:0.12 · POP ~84% · exit +50% (buy back ~$0.52) / stop on a close through $420 or a close above $385; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.1σ above the overnight price (Δ ~0.16), near the $424.76 20-day closing high; pays if the merger premium stays gone" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $360P / sell $320P (mids 22.44 − 8.40; Tue-close mids 19.60 − 7.10) · Jan 15 '27 · debit $14.04 ESTIMATE · capital ~$1,404 · max profit ~$2,596 · BE $345.96 · R:R 1:1.85 · POP ~43% · exit +75–100% (~$24.57–28.08) / stop −50% (~$7.02) or a close above $385; close by Jan 5 (10 days to expiry) — near-the-money long (Δ ~-0.47 at $358.33), short leg ~0.69σ lower at the ~$320 support; the short leg offsets expensive IV" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $340P / sell $310P (mids 14.20 − 6.51; Tue-close mids 12.20 − 5.47) · Jan 15 '27 · debit $7.69 ESTIMATE · capital ~$769 · max profit ~$2,231 · BE $332.31 · R:R 1:2.90 · POP ~33% · exit +75–100% (~$13.46–15.38) / stop −50% (~$3.85) or a close above $385; close by Jan 5 (10 days to expiry) — pays ~2.9× on a break of the $345.82 20-day closing low; IV rank 46 rules out a naked long put" },
    ] },
  { ticker: "BAC", name: "Bank of America", rank: 2, spot: "$46.54 (Tue Dec 8 close, unchanged, the 52-week closing low; overnight ~$46.44, −0.21%, at 1:47 am ET) [Yahoo daily bars / Nasdaq quote API ($46.515 official close)]", sentiment: "Bearish",
    catalyst: "Goldman Sachs Financial Services Conference today Dec 9: JPMorgan CFO 10:00 am ET (CONFIRMED, JPM IR); BAC's Moynihan was listed for 9:00 am (not re-verified) · FOMC today 2:00 pm (25 bp hike 94.9% priced) · CPI Dec 10 (CONFIRMED) · Q4 earnings Fri Jan 15 before the open (EXPECTED, Nasdaq), so every idea closes Jan 14 · ex-dividend date n/a (Nasdaq returned none this run)",
    iv: "IV ~30.8% ATM (Jan 15; 49P 29.3%, 47P 30.8%, 46P 31.4%, 45P 32.5%, 44P 33.7%, 43P 34.9%) · 30-day IV 28.5%, IVR 49, IV percentile 82 [OptionCharts] · earnings fall on expiry morning (EXPECTED), implied move n/a · 1σ to Jan 15 ±$4.6 (±9.8%)", liq: "A — 30d avg ~115k contracts/day (Tue 102k, P/C 0.93), 20d avg ~34.9M shares/day (Tue 54.7M); OI 8,904 / 50,174 on the Jan 49P/45P, 36,883 / 4,277 on the 47P/44P, 6,528 / 4,063 on the 46P/43P; legs 2.6–6.9% wide ($0.03–0.15) at the Dec 8 close [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "CARRIED and re-struck (then $46.54, now $46.54: flat). The evidence got worse, not better: Citi's CFO guided Q4 investment-banking revenue ~10% lower at the same conference BAC attends today, JPMorgan fell 1.0%, and BAC sat on its 52-week closing low on 54.7M shares (57% above its 20-day average), 8.1% under its 50-day ($50.6) and 14.5% under its 200-day ($54.4). KRE and XLF were screened as substitutes but their closing option quotes were too wide for the gate. Risk: RSI 31 is oversold and Citi set a low bar, so in-line remarks or dovish dots could squeeze it to $49. Invalid on a close above $49. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $49P / sell $45P (mids 3.12 − 1.15) · Jan 15 '27 · debit $1.97 · capital ~$197 · max profit ~$203 · BE $47.03 · R:R 1:1.03 · POP ~55% · exit +75–100% (~$3.45–3.94) / stop −50% (~$0.98) or a close above $49; close by Jan 5 (10 days to expiry); close by Jan 14, before the Jan 15 report (EXPECTED) — in-the-money long (Δ -0.68) puts the breakeven above spot; used instead of a call credit spread because the 1σ call strike ($51) is not listed with usable open interest" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $47P / sell $44P (mids 1.96 − 0.87) · Jan 15 '27 · debit $1.09 · capital ~$109 · max profit ~$191 · BE $45.91 · R:R 1:1.75 · POP ~45% · exit +75–100% (~$1.91–2.18) / stop −50% (~$0.55) or a close above $49; close by Jan 5 (10 days to expiry); close by Jan 14, before the Jan 15 report (EXPECTED) — at-the-money long (Δ -0.50), short leg ~0.56σ lower, below the $45.96 52-week low" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $46P / sell $43P (mids 1.50 − 0.65) · Jan 15 '27 · debit $0.85 · capital ~$85 · max profit ~$215 · BE $45.15 · R:R 1:2.53 · POP ~38% · exit +75–100% (~$1.49–1.70) / stop −50% (~$0.42) or a close above $49; close by Jan 5 (10 days to expiry); close by Jan 14, before the Jan 15 report (EXPECTED) — cheapest way to play a conference- or Fed-driven break below $46; IV rank 49 is above the 40 cut-off for a naked long put" },
    ] },
  { ticker: "NVDA", name: "Nvidia", rank: 3, spot: "$129.86 (Tue Dec 8 close, −0.77%; overnight ~$128.29, −1.21%, at 1:54 am ET) [Yahoo daily bars / Nasdaq quote API ($129.72 official close)]", sentiment: "Bearish",
    catalyst: "10-Q extension expires TODAY Dec 9 (CONFIRMED by rule: Form 12b-25 filed Dec 4; nothing on EDGAR at last check) · DOJ superseding indictment tied to Megaspeed unsealed Dec 8 · FOMC today, CPI Dec 10 (CONFIRMED) · Nasdaq-100 results Dec 11 · next earnings date n/a (Nasdaq shows none) · ex-dividend Dec 2 already passed",
    iv: "IV ~67.2% ATM (Jan 15; 130P 67.2%, 120P 70.7%, 110P 74.7%, 105P 77.4%, 160C 63.8%, 170C 64.7%) · 30-day IV 68.5%, IVR 79, IV percentile 99 [OptionCharts] · no earnings before expiry; the 10-Q is the binary, implied move n/a · 1σ to Jan 15 ±$27.5 (±21.4%) from $128.29", liq: "A — 30d avg ~5.85M contracts/day (Tue 3.03M, P/C 0.68), 20d avg ~377M shares/day; OI 114,610 / 31,716 on the Jan 130P/110P, 64,105 / 23,250 on the 120P/105P, 97,689 / 258,314 on the 160C/170C; every leg ≤3.0% wide ($0.00–0.20) at the Dec 8 close. The call legs and the 105P sit 18–33% from spot because 1σ is ±21% [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "CARRIED and re-struck to the overnight price (then $130.87, now $129.86 close and $128.29 overnight: working slowly). Five straight losses leave it 32% under its 50-day ($190.9) with RSI 31, within 3% of the $124.50 52-week low, and Tuesday added a DOJ indictment tied to Megaspeed while S&P reviews the AA rating. The 10-Q is due today and had not been filed at last check. Risk: this is a same-day binary, so a clean filing at a depressed multiple could trigger a violent squeeze and IV (rank 79) would collapse; that is why conviction drops a notch and every idea is a spread. Invalid on a close above $152 (the pre-notice close). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $160C / buy $170C (mids 2.16 − 1.28; Tue-close mids 2.44 − 1.46) · Jan 15 '27 · credit $0.88 ESTIMATE · capital ~$912 · max profit ~$88 · BE $160.88 · R:R 1:0.10 · POP ~83% · exit +50% (buy back ~$0.44) / stop on a close through $160 or a close above $152; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.2σ above the overnight price (Δ ~0.17); profits if NVDA simply stays below $161 and gains from an IV drop after the filing" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $130P / sell $110P (mids 11.45 − 4.20; Tue-close mids 10.73 − 3.88) · Jan 15 '27 · debit $7.25 ESTIMATE · capital ~$725 · max profit ~$1,275 · BE $122.75 · R:R 1:1.76 · POP ~45% · exit +75–100% (~$12.69–14.50) / stop −50% (~$3.62) or a close above $152; close by Jan 5 (10 days to expiry) — near-the-money long (Δ ~-0.47 at $128.29), short leg ~0.67σ lower, through the $124.50 52-week low; the short leg cuts vega into a high-IV binary" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $120P / sell $105P (mids 7.16 − 3.19; Tue-close mids 6.65 − 2.94) · Jan 15 '27 · debit $3.97 ESTIMATE · capital ~$397 · max profit ~$1,103 · BE $116.03 · R:R 1:2.78 · POP ~35% · exit +75–100% (~$6.95–7.94) / stop −50% (~$1.99) or a close above $152; close by Jan 5 (10 days to expiry) — cheap bet on a missed filing breaking the $124.50 low; IV rank 79 rules out a naked long put" },
    ] },
  { ticker: "META", name: "Meta Platforms", rank: 4, spot: "$660.62 (Tue Dec 8 close, +1.54%, a 20-day closing high; overnight ~$652.20, −1.27%, at 1:54 am ET) [Yahoo daily bars / Nasdaq quote API ($660.37 official close)]", sentiment: "Bullish",
    catalyst: "Communication-services leadership (XLC +1.69% Tuesday, +6.7% in a month) · ex-dividend Mon Dec 14 ($0.525, CONFIRMED on Nasdaq) · FOMC today, CPI Dec 10 · Q4 earnings Jan 27 (EST., Nasdaq), after expiry",
    iv: "IV ~41.7% ATM (Jan 15; 660C 41.7%, 690C 40.8%, 700C 40.5%, 750C 39.5%, 560P 46.5%, 550P 47.4%) · 30-day IV 41.6%, IVR 54, IV percentile 69 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$86.6 (±13.3%) from $652.20", liq: "A — 30d avg ~453k contracts/day (Tue 328k, P/C 0.56), 20d avg ~14.7M shares/day; OI 4,285 / 8,670 on the Jan 560P/550P, 4,128 / 2,563 on the 660C/690C, 47,063 / 74,719 on the 700C/750C; legs 2.0–5.3% wide ($0.25–0.75) at the Dec 8 close [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "CARRIED and re-struck to the overnight price (then $650.60, now $660.62 close: +1.5%, working; $652.20 overnight). Meta made a 20-day closing high and reclaimed its 50-day ($658.5) while semis kept falling, +8.3% in a month and 5.3% above its 200-day ($627.2); communication services is the best one-month sector (XLC +6.7%). Spreads target $690–750. Risk: it gave back 1.3% overnight with Nasdaq futures, it is one of the largest AI-capex spenders, and a hawkish Fed today would hit a Nasdaq-100 that is still 6.5% under its 50-day. Invalid on a close below $625. Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $560P / buy $550P (mids 6.69 − 5.53; Tue-close mids 5.67 − 4.67) · Jan 15 '27 · credit $1.16 ESTIMATE · capital ~$884 · max profit ~$116 · BE $558.84 · R:R 1:0.13 · POP ~87% · exit +50% (buy back ~$0.58) / stop on a close through $560 or a close below $625; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.07σ below the overnight price (Δ ~-0.13), far under the $627 200-day; harvests IVR 54" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $660C / sell $690C (mids 32.04 − 19.88; Tue-close mids 36.42 − 23.12) · Jan 15 '27 · debit $12.16 ESTIMATE · capital ~$1,216 · max profit ~$1,784 · BE $672.16 · R:R 1:1.47 · POP ~40% · exit +75–100% (~$21.28–24.32) / stop −50% (~$6.08) or a close below $625; close by Jan 5 (10 days to expiry) — near-the-money long (Δ ~0.50), short leg at $690 (~0.44σ; the $1,500 cap rules out a wider spread); R:R above 1:1; the short call stays OTM through the Dec 14 ex-dividend" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $700C / sell $750C (mids 16.66 − 6.22; Tue-close mids 19.55 − 7.62) · Jan 15 '27 · debit $10.44 ESTIMATE · capital ~$1,044 · max profit ~$3,956 · BE $710.44 · R:R 1:3.79 · POP ~25% · exit +75–100% (~$18.27–20.88) / stop −50% (~$5.22) or a close below $625; close by Jan 5 (10 days to expiry) — breakout bet toward the 1σ level (~$739); IV rank 54 rules out a naked long call" },
    ] },
  { ticker: "AAPL", name: "Apple", rank: 5, spot: "$354.05 (Tue Dec 8 close, +1.31%; overnight ~$352.18, −0.53%, at 1:57 am ET) [Yahoo daily bars / Nasdaq quote API ($354.03 official close)]", sentiment: "Bullish",
    catalyst: "No scheduled company event before expiry: FQ1 earnings date n/a (Nasdaq shows none; late January is typical, ESTIMATE) · FOMC today, CPI Dec 10 (CONFIRMED) · quarterly expiration Dec 18 · last ex-dividend Nov 12 ($0.27), none expected before expiry",
    iv: "IV ~23.2% ATM (Jan 15; 355C 23.2%, 365C 22.0%, 370C 21.2%, 325P 28.7%, 315P 30.7%) · 30-day IV 22.9%, IVR 35, IV percentile 16 [OptionCharts] · no confirmed earnings before expiry, implied move n/a · 1σ to Jan 15 ±$26.2 (±7.4%)", liq: "A — 30d avg ~1.06M contracts/day (Tue 675k, P/C 0.98), 20d avg ~41.2M shares/day; OI 14,785 / 17,440 on the Jan 325P/315P, 37,166 / 22,412 on the 355C/370C, 39,405 on the 365C; legs 0–9.3% wide ($0.00–0.40) at the Dec 8 close, with the 325P at 9.3% near the edge of the gate [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "NEW (fills the second bullish slot; XLV, the sector leader, failed the bid-ask gate). Apple is the megacap that did not break: +0.8% over five sessions while the Nasdaq-100 fell 3.0%, 2.6% above its 50-day ($345.2), 15% above its 200-day and 1.9% under its $360.83 52-week high, with RSI 55. Options are cheap for this tape (IV percentile 16), which is why this is the one card with a long call. Target: a breakout through $360.83 toward ~$380 (1σ). Risk: there is no company catalyst, so this is a relative-strength trade, and safe havens are often sold last in a deeper risk-off leg; a hawkish Fed today is the near test. Invalid on a close below $342 (the 20-day closing low). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $325P / buy $315P (mids 2.69 − 1.71) · Jan 15 '27 · credit $0.98 · capital ~$902 · max profit ~$98 · BE $324.02 · R:R 1:0.11 · POP ~85% · exit +50% (buy back ~$0.49) / stop on a close through $325 or a close below $342; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.1σ below spot (Δ -0.15), under the 50-day and the 20-day low; low IV makes the credit thin, so size small" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $355C / sell $370C (mids 10.60 − 4.12) · Jan 15 '27 · debit $6.48 · capital ~$648 · max profit ~$852 · BE $361.48 · R:R 1:1.31 · POP ~39% · exit +75–100% (~$11.34–12.96) / stop −50% (~$3.24) or a close below $342; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.52), short leg at $370 (~0.61σ), above the $360.83 52-week high; R:R above 1:1" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $365C (mid 5.95) · Jan 15 '27 · debit $5.95 · capital ~$595 · max profit uncapped (~$905 at $380) · BE $370.95 · R:R 1:1.52 at $380 · POP ~27% · exit +75–100% (~$10.41–11.90) / stop −50% (~$2.98) or a close below $342; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 35 and IV percentile 16; Δ 0.36, 37 days to expiry; needs a breakout through $360.83" },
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
// today line sits on the boundary between Dec 9 and Dec 10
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Wednesday, Dec 9 2026 — trading day, pre-market (~2 am ET overnight session; SPY −0.63%, QQQ −1.13% at ~1:57 am ET); stock and option quotes = Tue Dec 8 close, overnight prices ~1:50 am ET; TSLA, META and NVDA premiums re-estimated (ESTIMATE)</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 9)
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
