import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Tuesday, December 8, 2026 — trading day, built ~2 am ET (pre-market).
 * Stock closes, 50/200-day averages, RSI and 20-day volume from Yahoo daily bars (Mon Dec 7 close), cross-checked with the Nasdaq
 * quote API official close; overnight prices from the Nasdaq quote API (23/5 overnight session, ~1:40–1:55 am ET). Option bid/ask,
 * open interest and volume from the Nasdaq option chain (Dec 7 session); per-strike IV and delta computed from those mids
 * (Black-Scholes on the put-call-parity forward); IV rank, IV percentile and 30-day option volume from OptionCharts. NVDA (+2.3%)
 * and META (+1.0%) moved more than 1% overnight, so their premiums are re-estimated at $133.93 / $657.38 (labelled ESTIMATE).
 * Re-price every idea at the 9:30 am open.
 * Window: last 3 days (Dec 5) → coming 2 weeks (Dec 22).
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

// 18-day axis: Dec 5 .. Dec 22 (last 3 days → coming 2 weeks). Today = index 3 (Dec 8).
const DAYS = [
  { idx: 0, date: "Dec 5", dow: "Sat" },
  { idx: 1, date: "Dec 6", dow: "Sun" },
  { idx: 2, date: "Dec 7", dow: "Mon" },
  { idx: 3, date: "Dec 8", dow: "Tue" }, // TODAY
  { idx: 4, date: "Dec 9", dow: "Wed" },
  { idx: 5, date: "Dec 10", dow: "Thu" },
  { idx: 6, date: "Dec 11", dow: "Fri" },
  { idx: 7, date: "Dec 12", dow: "Sat" },
  { idx: 8, date: "Dec 13", dow: "Sun" },
  { idx: 9, date: "Dec 14", dow: "Mon" },
  { idx: 10, date: "Dec 15", dow: "Tue" },
  { idx: 11, date: "Dec 16", dow: "Wed" },
  { idx: 12, date: "Dec 17", dow: "Thu" },
  { idx: 13, date: "Dec 18", dow: "Fri" },
  { idx: 14, date: "Dec 19", dow: "Sat" },
  { idx: 15, date: "Dec 20", dow: "Sun" },
  { idx: 16, date: "Dec 21", dow: "Mon" },
  { idx: 17, date: "Dec 22", dow: "Tue" },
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
const LEAN_RECORD = { hits: 6, misses: 3, since: "2026-11-16" };

// ------------------------------------------------------------------ events
// dayIdx maps the event date onto the 9-day axis above.
const EVENTS = [
  { id: "t1", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 7: Nvidia −5.72% to $130.87, its fourth straight loss, on 330.8M shares (11.7% above its 30-day average). The Dec 4 Form 12b-25 cited material weaknesses in internal controls; the board's probe of Jensen Huang's ties to a former Megaspeed executive continues, and Nvidia says PwC's control opinion for FY2026 \"should no longer be relied upon\" while prior statements were not misstated. Closed 32% under its 50-day, RSI 32 [Gotrade; Motley Fool; Yahoo daily bars]", tickers: "NVDA · SMH · QQQ",
    rec: "SELL rallies / AVOID new longs until the 10-Q is filed: bearish below $152 (the pre-notice close). See the NVDA play (bear put spreads plus a ~1σ bear call spread)." },
  { id: "t2", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 7: the chip unwind continued. SMH −3.96% to $423.32 (18.8% under its 50-day, 19.7% under its 200-day); Micron −6.73% to $678.12, AMD −4.98%, Intel −4.91%, Sandisk −11.35%; CoreWeave −5.65% after pricing a $3.0B offering at $60 with 5-year warrants at $95 [StockTitan; Yahoo daily bars]", tickers: "SMH · MU · CRWV",
    rec: "WATCH, don't catch: SMH is below both moving averages into Broadcom (Dec 9) and Micron (Dec 17). Wait for a close back above ~$445 (the Dec 4 close) before adding chip exposure." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 7: Anthropic (ANT) −8.19% to $115.68 after CEO Dario Amodei called for slowing advanced AI development; the company has delayed training its next model and added a waiting period before deploying models that could help build their successors [Motley Fool]", tickers: "ANT · QQQ",
    rec: "AVOID: the new listing joins the Nasdaq-100 on Dec 21 (index buying) but is trading on AI-safety headlines; wait for the reconstitution flows to pass." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 7: Meta +3.98% to $650.60 while the Nasdaq fell 1.5%, after its Muse AI agent launched in the EU; Morgan Stanley reiterated Overweight with a $720 target. Microsoft +1.90% to $458.57 and Apple +1.04% to $349.46 also rose [Motley Fool; Invezz; Yahoo daily bars]", tickers: "META · MSFT · AAPL",
    rec: "BUY the relative strength selectively: Meta is the consumer-AI name the market is separating from AI hardware. See the META play; invalid below $625 (the 200-day)." },
  { id: "t5", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 8: Synopsys FQ4 after the close (cons. EPS $3.09, no revisions in 4 weeks; Dec 18 straddle implies ±11.1%) and Microsoft's virtual annual meeting at 8:30 am PT (11 director nominees after Walmsley withdrew; four shareholder proposals the board opposes) [Nasdaq calendar; Microsoft IR; Nasdaq option chain]", tickers: "SNPS · MSFT",
    rec: "WATCH: SNPS is 11.7% under its 50-day into the print; a miss on design-tool demand keeps software heavy. MSFT's meeting is a governance event, not a price catalyst." },
  { id: "t6", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "BULLISH",
    headline: "TODAY Tue Dec 8, overnight session (~1:50 am ET): Nvidia $133.93 (+2.34%), QQQ $649.20 (+0.78%), Oracle $96.69 (+1.99%), Meta $657.38 (+1.04%), Tesla $369.22 (+0.30%) vs Monday's close [Nasdaq quote API]", tickers: "NVDA · QQQ · ORCL",
    rec: "WAIT for the 9:30 open: overnight bounces after 4-day slides often fade; re-price every idea at the open." },
  { id: "t7", ind: "tech", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9: Nvidia's extended deadline for the late 10-Q (EST.: Motley Fool puts it at Dec 9). The filing must address the material weaknesses, the board investigation and the re-evaluation of controlled shipments in Taiwan [Gotrade; Motley Fool]", tickers: "NVDA · SMH",
    rec: "BINARY: a clean filing could squeeze it toward $150; a delay or restatement opens the $124.50 52-week low. Keep NVDA exposure defined-risk." },
  { id: "t8", ind: "tech", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9 AMC: Broadcom FQ4 (CONFIRMED on the Nasdaq calendar; cons. EPS $3.45 Zacks basis / ~$3.82 Street on revenue ~$34.86B; AI-semis guide $21.7B). No estimate revisions in 4 weeks; the Dec 18 straddle implies ±12.9% [Nasdaq; Earnings Whispers; Nasdaq option chain]", tickers: "AVGO · SMH · MRVL",
    rec: "WATCH: a beat on AI revenue is expected; the stock (−7.8% vs its 50-day) needs a fiscal-2027 AI guide near $115B to hold. Pending: skew and revisions give no lean." },
  { id: "t9", ind: "tech", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 9 AMC: Adobe FQ4 (CONFIRMED on the Nasdaq calendar; cons. EPS $5.11; 0 up / 0 down revisions in 4 weeks). Dec 18 implied move ±11.5%; put/call IV at ±8% strikes 87.1% / 83.6% (normal skew). Stock −12.8% in a month, RSI 34 [Nasdaq; Nasdaq option chain; Yahoo daily bars]", tickers: "ADBE · CRM",
    rec: "HOLD / no new position: no measurable lean. A beat with steady AI-monetisation commentary could squeeze an oversold name; a soft FY27 guide opens the $193 52-week low." },
  { id: "t10", ind: "tech", dayIdx: 5, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "Dec 18 put IV 144% vs call IV 115% at ±8% strikes (+29 vol pts) [Nasdaq option chain]; +15.4% in 10 sessions raises the bar [Yahoo daily bars]",
    headline: "Thu Dec 10 BMO: Ciena FQ4 (cons. EPS $1.77, CONFIRMED on the Nasdaq calendar). The stock rallied 15.4% in 10 sessions into the print; the Dec 18 straddle implies ±18.1% [Nasdaq; Yahoo daily bars; Nasdaq option chain]", tickers: "CIEN · NVDA",
    rec: "WATCH: bearish into the print. A bear put debit spread fits if $250 support breaks after the report; avoid buying the run-up." },
  { id: "t11", ind: "tech", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11 after the close: Nasdaq-100 annual reconstitution results. Nasdaq's Dec 3 release already confirmed Anthropic joins via Fast Entry, effective before the open Dec 21; a Fast Entry addition need not force a deletion [Nasdaq release via securities.io / FourWeekMBA]", tickers: "QQQ · ANT · CRWV",
    rec: "WATCH the deletion list: removed names typically see forced selling into Dec 18 rebalancing." },
  { id: "t12", ind: "tech", dayIdx: 9, future: true, impact: 3, dir: "MIXED",
    headline: "Mon Dec 14 AMC: Oracle FQ2 (EXPECTED: Nasdaq/Zacks; cons. EPS $1.56; no revisions in 4 weeks). 30-day IV 90.9%, IV rank 97; Dec 18 straddle implies ±17.0%. Stock at a one-year low, 23.8% under its 50-day [Nasdaq; OptionCharts; Nasdaq option chain; Yahoo daily bars]", tickers: "ORCL",
    rec: "AVOID directional bets: put IV only ~8 pts over calls and drift alone is not a lean. If you must play it, use a defined-risk spread sized for a ±17% move." },
  { id: "t13", ind: "tech", dayIdx: 12, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17: Micron FQ1 after the close (cons. EPS $37.95, no revisions; Dec 18 implied ±14.9%) and Accenture FQ1 before the open (cons. $3.90, 1 downward revision; put/call OI 0.45) [Nasdaq calendar; Nasdaq option chain]", tickers: "MU · ACN · SMH",
    rec: "WATCH: MU is 20% under its 50-day after −6.7% Monday; memory pricing commentary sets the tone for semis into year-end." },
  { id: "t14", ind: "tech", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 21, before the open: index changes take effect. Anthropic enters the Nasdaq-100; Cheniere Energy and Roivant Sciences join the S&P 500, replacing Alexandria Real Estate and Mosaic (both moving to the SmallCap 600) (CONFIRMED: Nasdaq Dec 3, S&P Dow Jones Indices Dec 4) [Nasdaq; press.spglobal.com]", tickers: "QQQ · LNG · ROIV",
    rec: "WATCH: index-add buying is usually front-run into the Dec 18 close; avoid chasing the adds on the effective date." },
  { id: "e1", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 7: crude gave back the weekend war premium. WTI settled $81.59 (−1.88%), Brent $89.89 (−1.90%); USO −2.24% to $135.47, XLE −0.67%, Exxon −0.09% to $162.15 [STL News; Yahoo daily bars]", tickers: "USO · XLE · XOM",
    rec: "HOLD energy, don't add: crude failed to hold a Hormuz-escalation gap. Bullish only on a close back above ~$85 WTI." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 7: SM Energy +7.23% after selling its remaining South Texas assets to BKV for $2B; BKV −35.77% on the deal plus a $475M stock offering [StockTitan]", tickers: "SM · BKV",
    rec: "HOLD SM: the cash sale de-risks the balance sheet. AVOID BKV until the offering settles." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 1, dir: "BEARISH",
    headline: "Mon Dec 7: Centrus Energy −10.67% even after raising its 2026 revenue outlook 10% to $500–550M and targeting 96 centrifuge cascades by 2033 [StockTitan]", tickers: "LEU",
    rec: "WATCH: selling on good news flags crowded positioning in nuclear-fuel names." },
  { id: "e4", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 8: EIA Short-Term Energy Outlook (noon ET) and API weekly crude stocks (4:30 pm ET; prior −1.19M bbl) [Nasdaq economic calendar]", tickers: "USO · XLE",
    rec: "WATCH: a 2027 surplus call from the EIA would pressure crude further after Monday's reversal." },
  { id: "e5", ind: "energy", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 9, 10:30 am ET: EIA weekly petroleum status report (prior crude +3.29M bbl, gasoline +1.14M, Cushing −0.59M) [Nasdaq economic calendar]", tickers: "USO · XLE",
    rec: "WATCH: a second straight crude build would confirm demand worries after the −6k payrolls print." },
  { id: "e6", ind: "energy", dayIdx: 9, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Dec 14: OPEC Monthly Oil Market Report (Nasdaq calendar). OPEC+ held December output at September levels on Nov 1 with most members still below target because of the Iran war [Nasdaq economic calendar; OPEC; Star-Advertiser]", tickers: "USO · XLE",
    rec: "WATCH: demand-growth revisions matter more than quotas while Gulf supply is disrupted." },
  { id: "h1", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7: Eli Lilly Innovation Day. TRIUMPH-5 showed retatrutide at 22.8% weight loss vs 17.3% for Zepbound, with more nausea and vomiting; Lilly still plans to file in Q1 2027 and launch up to four more obesity drugs by 2030. LLY +0.31% to $1,428.54, 1% under its 52-week closing high [Startup Fortune; investor.lilly.com; Yahoo daily bars]", tickers: "LLY · XLV",
    rec: "HOLD: the data met a high bar but the stock (~40× earnings) did not break out. Options are too wide to trade (Jan strikes 7–15% wide); own shares, not calls." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 7: Merit Medical +10.04% after agreeing a $750M cash purchase of Boston Scientific's embolization coils portfolio, closing early 2027 [StockTitan]", tickers: "MMSI · BSX",
    rec: "HOLD MMSI after the gap; accretion is the story, so add only on a pullback." },
  { id: "h3", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 7 after hours: Cogent Biosciences −31.17% after the FDA said it will require a REMS with ETASU for bezuclastinib in non-advanced systemic mastocytosis; the Dec 30 action date is expected to be extended. Eupraxia −59.17% on an interim RESOLVE result [StockTitan; Drugs@FDA]", tickers: "COGT · EPRX",
    rec: "AVOID: a restricted label narrows the commercial case. Don't bottom-fish before the new action date." },
  { id: "h4", ind: "health", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 8: Johnson & Johnson Enterprise Business Review, 8:30 am to ~3:45 pm ET, New Brunswick (CONFIRMED, jnj.com): long-term strategy for Innovative Medicine and MedTech. JNJ closed $267.91, at its 50-day [jnj.com; Yahoo daily bars]", tickers: "JNJ · XLV",
    rec: "WATCH: a raised long-term growth target would lift the stock off its 50-day; JNJ options are too wide (13–22%) to trade the event." },
  { id: "h5", ind: "health", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12 – Tue Dec 15: ASH annual meeting, New Orleans (CONFIRMED by J&J and BMS releases). J&J brings 40+ abstracts including Phase 3 TECVAYLI + TALVEY data; BMS 90+ disclosures with 24 orals, including EXCALIBER-RRMM (iberdomide) [jnj.com; news.bms.com; OncoDaily]", tickers: "JNJ · BMY · XLV",
    rec: "WATCH: myeloma data is incremental for large caps; the bigger moves are in small-cap hematology names." },
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Sat Dec 5: bitcoin fell below $41,000, its lowest since January 2024 (~−13.8% at the low), as post-quantum-cryptography fears and forced liquidations hit crypto [political.org; IBTimes UK; CryptoSlate]", tickers: "IBIT · MSTR · COIN",
    rec: "AVOID crypto proxies: the quantum narrative has no near-term fix and leverage is still unwinding." },
  { id: "f2", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 7 close: S&P 500 −1.02% to 7,222.54 (4.3% under its 50-day, 2.0% under its 200-day), Nasdaq −1.49% to 23,826.04, Dow −0.67% to 50,420.61, Russell 2000 −1.72% to 2,725.26; decliners outnumbered advancers. VIX +7.3% to 23.26 vs VIX3M 23.80 [STL News; Yahoo daily bars]", tickers: "SPY · QQQ · IWM",
    rec: "RISK-OFF: keep a defined-risk hedge; SPY reclaiming its 200-day (~$735) would end the signal." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 7: Bank of America −0.56% to $46.54, another 52-week closing low (8.4% under its 50-day); KRE −1.57% to $65.72, RSI 28; JPMorgan −0.97% to $314.78 [Yahoo daily bars]", tickers: "BAC · KRE · JPM",
    rec: "SELL strength in banks: bearish below $49 on BAC. See the BAC play (bear put debit spreads)." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7: IBIT −2.14% to $26.96 (−37% in a month) while Coinbase rebounded 7.92% to $98.55; bitcoin ~$47,600 in the afternoon [Yahoo daily bars; Motley Fool]", tickers: "IBIT · COIN · MSTR",
    rec: "WAIT: a single-day bounce in COIN against a falling IBIT is not a bottom signal." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7: 10-year yield edged down to 5.01%. 3-year note auction 4.819% (prior 4.627%); NY Fed 1-year inflation expectations 3.5% vs 3.7% expected; October consumer credit +$6.15B vs $14.2B expected [Nasdaq economic calendar; Motley Fool; STL News]", tickers: "TLT · IEF",
    rec: "HOLD duration: softer inflation expectations help, but a Fed hiking with a 5% 10-year caps the rally." },
  { id: "f6", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 8: FOMC day one. NFIB (cons. 98.0), trade balance (cons. −$119.3B), Q3 productivity (cons. 3.6%) at 8:30 am; 10-year note reopening 1:00 pm (prior 5.020%). Goldman Sachs U.S. Financial Services Conference opens (Schwab CFO 9:20 am, BlackRock CFO 2:20 pm) [Nasdaq economic calendar; Finviz]", tickers: "TLT · SPY · SCHW",
    rec: "WATCH the 10-year auction tail: weak demand at a 5% yield would add pressure into the Fed." },
  { id: "f7", ind: "finance", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9: FOMC statement and projections 2:00 pm ET, press conference 2:30 (CONFIRMED). A 25 bp hike to 4.00–4.25% is ~92.6% priced with 7.4% on 50 bp (CME FedWatch, Dec 4) [StockTitan; EconoTimes/TokenPost; Nasdaq calendar]", tickers: "SPY · TLT · KRE",
    rec: "WATCH: the hike is priced; the 2027 dots decide direction. A hawkish path hits banks and small caps hardest." },
  { id: "f8", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 9, 9:00 am ET: Bank of America CEO Brian Moynihan speaks at the Goldman Sachs Financial Services Conference (webcast). In September a Moynihan fee warning preceded a 7.9% weekly drop [FF News; TIKR]", tickers: "BAC · XLF",
    rec: "WATCH: bearish if he guides Q4 trading or IB fees lower; a bear put spread fits below $46. See the BAC play." },
  { id: "f9", ind: "finance", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 10, 8:30 am ET: November CPI (CONFIRMED). Consensus headline −0.1% m/m, 3.7% y/y; core +0.2% m/m, 2.9% y/y. The Cleveland Fed nowcast (Dec 7) is in line: −0.06% / 3.73%, core 0.21% / 2.87%. Jobless claims (cons. 193k) and a 30-year bond auction (prior 5.441%) [Nasdaq economic calendar; Cleveland Fed; StockTitan]", tickers: "TLT · SPY · QQQ",
    rec: "HOLD: no lean, since the nowcast matches consensus. A hot core print (0.3%+) means TLT down and banks down; a soft one rallies duration." },
  { id: "f10", ind: "finance", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: November PPI (prior +0.3% m/m) and the Empire State survey (prior 7.8) [Nasdaq economic calendar]", tickers: "TLT · SPY",
    rec: "WATCH: pipeline inflation after CPI; matters more if CPI surprises." },
  { id: "f11", ind: "finance", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17, 8:30 am ET: housing starts and permits (prior 1.309M / 1.297M), Philly Fed (prior 6.3), import prices, jobless claims; pending home sales later [Nasdaq economic calendar]", tickers: "ITB · SPY",
    rec: "WATCH: weak starts would echo Toll Brothers' guide cut (see c2)." },
  { id: "f12", ind: "finance", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18: quarterly options expiration (quad witching; Dec 18 is the standard December expiry on the chain) ahead of the Dec 21 index changes [Nasdaq option chain; Nasdaq release]", tickers: "SPY · QQQ",
    rec: "EXPECT pinning and heavy volume; avoid opening short-dated spreads into the close." },
  { id: "c1", ind: "consumer", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 7: Tesla −10.36% to $368.12 after an 8-K showed SpaceX merger talks ended over valuation (a 10–30% premium was in discussion). Baird cut it to Neutral (target $375 from $475); JPMorgan cut its target to $380 from $430. It closed under both its 50-day and 200-day [CNBC; StockTitan; Yahoo daily bars]", tickers: "TSLA · SPCX",
    rec: "SELL rallies toward $395–400: the merger premium is gone and focus shifts to capex. See the TSLA play (bear put spreads)." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 7 AMC: Toll Brothers FQ4. Net signed contract value $2.11B vs $2.53B a year ago; FY2027 delivery guide 8,500–9,500 homes vs 10,484 in FY2026. TOL −9.79% after hours [StockTitan]", tickers: "TOL · ITB · LEN",
    rec: "AVOID homebuilders into Lennar (Dec 16): the luxury builder's guide cut is a bad read-through with mortgage rates ~7.3%." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 7: Shopify +3.78% to $147.02 on holiday-shopping momentum; USANA +24.69% after hours on ~$180M expected from Hershey's purchase of Built Brands [Motley Fool; StockTitan; Yahoo daily bars]", tickers: "SHOP · USNA",
    rec: "HOLD SHOP: holiday GMV is the support; it needs a close above $152 (the 20-day high) to break out." },
  { id: "c4", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 8: AutoZone FQ1 before the open (cons. EPS $36.06); after the close Lululemon Q3 (cons. $0.99; 3 up / 1 down revisions; −5.5% Monday to $96.89; Dec 18 implied ±12.6%), Casey's FQ2 (cons. $5.78; 3 downward revisions) and GameStop [Nasdaq calendar; Nasdaq/Zacks; Nasdaq option chain]", tickers: "LULU · AZO · CASY",
    rec: "WATCH: LULU has upward revisions but a falling chart, so there's no edge. Let the print set direction, then use spreads." },
  { id: "c5", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 9: Lowe's Analyst & Investor Conference, 8:00 am ET, New York (CONFIRMED); Rivian Autonomy & AI Day, livestream (CONFIRMED); Chewy and Campbell's before the open [Finviz/Lowe's release; Business Wire via Morningstar; Nasdaq calendar]", tickers: "LOW · RIVN · CHWY",
    rec: "WATCH LOW: it is 10.9% above its 50-day into the event, so a cautious 2027 housing outlook is the risk." },
  { id: "c6", ind: "consumer", dayIdx: 5, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "EPS revisions 4 up / 1 down over the last 4 weeks [Nasdaq/Zacks earnings forecast]",
    headline: "Thu Dec 10 AMC: Costco FQ1 (CONFIRMED on the Nasdaq calendar; cons. EPS $4.90). Dec 18 implied move ±4.4%; stock 7.0% above its 50-day. RH also reports [Nasdaq; Nasdaq option chain; Yahoo daily bars]", tickers: "COST · WMT",
    rec: "HOLD/ADD on a dip: estimates are rising into the print. A miss on membership fees is the risk; the implied ±4.4% caps the reward for options." },
  { id: "c7", ind: "consumer", dayIdx: 11, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "Peer read-through: Toll Brothers FQ4 signed contracts $2.11B vs $2.53B and FY27 deliveries guided down; TOL −9.8% after hours [StockTitan]",
    headline: "Wed Dec 16 AMC: Lennar FQ4 (cons. EPS $1.44; Dec 18 implied ±9.5%) and Jabil FQ1 before the open (cons. $3.64). LEN is −14.2% in a month and 10% under its 200-day [Nasdaq calendar; Nasdaq option chain; Yahoo daily bars]", tickers: "LEN · ITB · JBL",
    rec: "WATCH: bearish on Toll's read-through; a bear put spread fits below $78." },
  { id: "c8", ind: "consumer", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16: November retail sales 8:30 am (prior +0.2%; control +0.6%), industrial production 9:15, flash PMIs 9:45 (prior composite 53.7), NAHB index 10:00 (prior 25) [Nasdaq economic calendar]", tickers: "XRT · SPY",
    rec: "WATCH: the first read on the holiday consumer after a −6k payrolls month." },
  { id: "c9", ind: "consumer", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: Nike FQ2 after the close (cons. EPS $0.34; 1 upward revision; Dec 18 implied ±9.8%); General Mills, Cintas, FactSet and CarMax before the open [Nasdaq calendar; Nasdaq option chain]", tickers: "NKE · GIS · KMX",
    rec: "WATCH NKE: down 13.6% in a month near its 52-week low; the turnaround needs margin stabilisation, not just revenue." },
  { id: "c10", ind: "consumer", dayIdx: 13, future: true, impact: 1, dir: "MIXED",
    headline: "Fri Dec 18: Darden FQ2 before the open (cons. EPS $2.28; 1 downward revision; Dec 18 call IV 54% vs put IV 51% at ±8%); Carnival and Paychex also report [Nasdaq calendar; Nasdaq option chain]", tickers: "DRI · CCL · PAYX",
    rec: "HOLD: call skew and a downward revision disagree, so no lean." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "NVDA", name: "Nvidia", rank: 1, spot: "$130.87 (Mon Dec 7 close, −5.72%; overnight ~$133.93, +2.34%, at 1:49 am ET) [Yahoo daily bars / Nasdaq quote API ($130.82 official close); Motley Fool and Gotrade also show $130.87]", sentiment: "Bearish",
    catalyst: "Late 10-Q: extended deadline Wed Dec 9 (EST.; Motley Fool's date) after the Dec 4 Form 12b-25 citing material weaknesses · board probe of Huang's Megaspeed ties (opened Nov 8) · FOMC Dec 9, CPI Dec 10 (CONFIRMED) · Nasdaq-100 results Dec 11 · next earnings date n/a (Zacks has none) · ex-dividend Dec 2 already passed",
    iv: "IV ~66.6% ATM (Jan 15; 135P 66.5%, 125P 68.1%, 115P 71.6%, 110P 73.4%, 165C 63.5%, 175C 65.6%) · 30-day IV 67.7%, IVR 77, IV percentile 98.8 [OptionCharts] · no earnings before expiry; the 10-Q filing is the binary, implied move n/a · 1σ to Jan 15 ±$28.8 (±21.5%) from $133.93", liq: "A — 30d avg ~5.99M contracts/day (Mon 3.84M, P/C 0.67), 20d avg ~389M shares/day; OI 62,295 / 22,879 on the Jan 135P/115P, 41,053 / 31,187 on the 125P/110P, 61,726 / 79,174 on the 165C/175C; every leg ≤4.1% wide ($0.03–0.30) at the Dec 7 close. The call legs and the 110P sit 18–31% from spot because 1σ is ±21% [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "CARRIED and re-struck to the overnight price (then $138.81, now $130.87 close: −5.7%, working). Four straight losses have taken it within 5% of the $124.50 52-week intraday low, 32% under its 50-day ($192.7) with RSI 32, on 331M shares Monday: the late 10-Q, the board probe of Jensen Huang and PwC's withdrawn control opinion keep institutions out until the filing lands. Risk: Nvidia says past statements were not misstated, so a clean 10-Q on Dec 9 at ~14× earnings could spark a violent short squeeze (the +2.3% overnight bounce is a warning), and IV (rank 77) will fall once it files. Invalid on a close above $152 (the pre-notice close). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $165C / buy $175C (mids 2.54 − 1.65; Mon-close mids 2.02 − 1.30) · Jan 15 '27 · credit $0.89 ESTIMATE · capital ~$911 · max profit ~$89 · BE $165.89 · R:R 1:0.10 · POP ~81% · exit +50% (buy back ~$0.45) / stop on a close through $165 or a close above $152; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.1σ above the overnight price (Δ ~0.19); profits if NVDA simply stays below $166" },
      { profile: "Moderate",     strategy: "Bear Put Debit Spread", text: "Buy $135P / sell $115P (mids 11.71 − 4.22; Mon-close mids 13.15 − 4.90) · Jan 15 '27 · debit $7.49 ESTIMATE · capital ~$749 · max profit ~$1,251 · BE $127.51 · R:R 1:1.67 · POP ~44% · exit +75–100% (~$13.11–14.98) / stop −50% (~$3.75) or a close above $152; close by Jan 5 (10 days to expiry) — near-the-money long (Δ ~−0.46 at $133.93), short leg ~0.66σ lower toward the 52-week-low zone; the short leg cuts vega into a high-IV binary" },
      { profile: "Aggressive",   strategy: "Bear Put Debit Spread (OTM)", text: "Buy $125P / sell $110P (mids 7.19 − 3.14; Mon-close mids 8.22 − 3.67) · Jan 15 '27 · debit $4.05 ESTIMATE · capital ~$405 · max profit ~$1,095 · BE $120.95 · R:R 1:2.70 · POP ~35% · exit +75–100% (~$7.09–8.10) / stop −50% (~$2.02) or a close above $152; close by Jan 5 (10 days to expiry) — cheap bet on a break of the $124.50 52-week low after the filing; IV rank 77 rules out a naked long put" },
    ] },
  { ticker: "BAC", name: "Bank of America", rank: 2, spot: "$46.54 (Mon Dec 7 close, −0.56%, a 52-week closing low; overnight ~$46.61, +0.15%, at 1:55 am ET) [Yahoo daily bars / Nasdaq quote API ($46.555)]", sentiment: "Bearish",
    catalyst: "CEO Moynihan at the Goldman Sachs Financial Services Conference Wed Dec 9, 9:00 am ET (scheduled per FF News, Nov 25) · FOMC Dec 9 (25 bp hike ~92.6% priced) · CPI Dec 10 (CONFIRMED) · Q4 earnings Fri Jan 15 before the open (EXPECTED: Nasdaq/Zacks), so every idea closes Jan 14 · ex-dividend Dec 4 passed, none before expiry",
    iv: "IV ~31.4% ATM (Jan 15; 49P 29.1%, 47P 31.4%, 46P 32.0%, 45P 33.1%, 44P 34.1%, 43P 35.3%) · 30-day IV 28.0%, IVR 46, IV percentile 80 [OptionCharts] · earnings fall on expiry morning (EXPECTED), implied move n/a · 1σ to Jan 15 ±$4.72 (±10.1%)", liq: "A — 30d avg ~116k contracts/day (Mon 83k, P/C 0.59), 20d avg ~33.7M shares/day; OI 8,910 / 50,285 on the Jan 49P/45P, 36,806 / 4,258 on the 47P/44P, 6,296 / 3,947 on the 46P/43P; legs 3.9–7.7% wide ($0.05–0.15) at the Dec 7 close [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "CARRIED and re-struck (then $46.80, now $46.54: −0.6%, working slowly). BAC printed another 52-week closing low, 8.4% under its 50-day ($50.8) and 14.5% under its 200-day ($54.4), −6.5% in a month, with KRE at RSI 28: banks are trading a Fed that hikes (25 bp ~92.6% priced) into a −6k payrolls print. Moynihan's Dec 9 conference appearance is the near catalyst; his September fee warning preceded a 7.9% weekly drop. Risk: RSI 31 is oversold, and a dovish dot plot or an upbeat mid-quarter update could squeeze it back to $49. Invalid on a close above $49. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $49P / sell $45P (mids 3.12 − 1.20) · Jan 15 '27 · debit $1.92 · capital ~$192 · max profit ~$208 · BE $47.08 · R:R 1:1.08 · POP ~55% · exit +75–100% (~$3.36–3.84) / stop −50% (~$0.96) or a close above $49; close by Jan 5 (10 days to expiry); close by Jan 14, before the Jan 15 report (EXPECTED) — in-the-money long (Δ −0.68) puts the breakeven above spot; used instead of a call credit spread because the 1σ call strike ($51+) is illiquid" },
      { profile: "Moderate",     strategy: "Bear Put Debit Spread", text: "Buy $47P / sell $44P (mids 2.02 − 0.91) · Jan 15 '27 · debit $1.11 · capital ~$111 · max profit ~$189 · BE $45.89 · R:R 1:1.70 · POP ~45% · exit +75–100% (~$1.94–2.22) / stop −50% (~$0.56) or a close above $49; close by Jan 5 (10 days to expiry); close by Jan 14, before the Jan 15 report (EXPECTED) — at-the-money long (Δ −0.50), short leg ~0.54σ lower, below the 52-week low" },
      { profile: "Aggressive",   strategy: "Bear Put Debit Spread (OTM)", text: "Buy $46P / sell $43P (mids 1.55 − 0.69) · Jan 15 '27 · debit $0.86 · capital ~$86 · max profit ~$214 · BE $45.14 · R:R 1:2.49 · POP ~38% · exit +75–100% (~$1.50–1.72) / stop −50% (~$0.43) or a close above $49; close by Jan 5 (10 days to expiry); close by Jan 14, before the Jan 15 report (EXPECTED) — cheapest way to play a Moynihan/Fed-driven break below $46; IV rank 46 is above the 40 cut-off for a naked long put" },
    ] },
  { ticker: "TSLA", name: "Tesla", rank: 3, spot: "$368.12 (Mon Dec 7 close, −10.36%; overnight ~$369.22, +0.30%, at 1:55 am ET) [Yahoo daily bars / Nasdaq quote API ($368.08); Motley Fool shows $368.12]", sentiment: "Bearish",
    catalyst: "SpaceX merger talks ended Dec 7 (8-K, CONFIRMED) · Baird downgrade to Neutral ($375 from $475), JPMorgan target $380 from $430 · FOMC Dec 9, CPI Dec 10 · Q4 deliveries early January (date n/a) · Q4 earnings Jan 27 (EST., Nasdaq/Zacks), after expiry · no dividend",
    iv: "IV ~49% ATM (Jan 15; 370P 49.0%, 350P 50.8%, 330P 53.4%, 320P 55.5%, 430C 46.0%, 440C 46.0%) · 30-day IV 50.1%, IVR 50, IV percentile 96 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$58.2 (±15.8%)", liq: "A — 30d avg ~1.69M contracts/day (Mon 1.06M, P/C 0.64), 20d avg ~33.9M shares/day; OI 7,962 / 17,272 on the Jan 370P/330P, 18,595 / 10,390 on the 350P/320P, 13,636 / 29,053 on the 430C/440C; legs 1.7–9.8% wide ($0.35–0.85) at the Dec 7 close; the 440C sits at the 9.8% edge of the gate [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "NEW (replaces the SPY hedge, which overlapped three single-name shorts). Tesla fell 10.4% to $368.12 when SpaceX merger talks ended over valuation, removing the 10–30% premium the market had been pricing. It closed under its 50-day ($382.3) and 200-day ($381.1), and Baird ($375) and JPMorgan ($380) cut targets toward spot as focus swings back to heavy capex and negative free cash flow. Targets are the $345.82 20-day closing low, then ~$330. Risk: Baird's Kallo doubts the deal is dead, so any revival headline would gap it back above $400, and IV percentile 96 makes premium expensive. Invalid on a close above $400. Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $430C / buy $440C (mids 4.80 − 3.58) · Jan 15 '27 · credit $1.22 · capital ~$878 · max profit ~$122 · BE $431.22 · R:R 1:0.14 · POP ~83% · exit +50% (buy back ~$0.61) / stop on a close through $430 or a close above $400; close by Jan 8 (7 days to expiry) — short strike ~1.06σ above spot (Δ 0.17) and above the $424.76 20-day closing high; pays if the merger premium stays gone" },
      { profile: "Moderate",     strategy: "Bear Put Debit Spread", text: "Buy $370P / sell $330P (mids 23.15 − 9.05) · Jan 15 '27 · debit $14.10 · capital ~$1,410 · max profit ~$2,590 · BE $355.90 · R:R 1:1.84 · POP ~44% · exit +75–100% (~$24.68–28.20) / stop −50% (~$7.05) or a close above $400; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.47), short leg ~0.65σ lower near the $330 support; the short leg offsets the expensive IV" },
      { profile: "Aggressive",   strategy: "Bear Put Debit Spread (OTM)", text: "Buy $350P / sell $320P (mids 14.75 − 7.20) · Jan 15 '27 · debit $7.55 · capital ~$755 · max profit ~$2,245 · BE $342.45 · R:R 1:2.97 · POP ~34% · exit +75–100% (~$13.21–15.10) / stop −50% (~$3.77) or a close above $400; close by Jan 5 (10 days to expiry) — pays ~3× on a break of the $345.82 20-day low; IV rank 50 rules out a naked long put" },
    ] },
  { ticker: "META", name: "Meta Platforms", rank: 4, spot: "$650.60 (Mon Dec 7 close, +3.98%; overnight ~$657.38, +1.04%, at 1:55 am ET) [Yahoo daily bars / Nasdaq quote API ($650.80); Motley Fool shows $650.60, Tickeron $654.86]", sentiment: "Bullish",
    catalyst: "Muse AI agent EU launch (Dec 7) and Morgan Stanley's Overweight/$720 reiteration · ex-dividend Mon Dec 14 ($0.525, CONFIRMED on Nasdaq) · FOMC Dec 9, CPI Dec 10 · Q4 earnings Jan 27 (EST., Nasdaq/Zacks), after expiry",
    iv: "IV ~43.3% ATM (Jan 15; 660C 42.9%, 690C 42.0%, 700C 41.8%, 750C 41.2%, 570P 46.8%, 560P 47.5%) · 30-day IV 43.4%, IVR 59, IV percentile 76 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$91.8 (±14.0%) from $657.38", liq: "A — 30d avg ~459k contracts/day (Mon 296k, P/C 0.46), 20d avg ~14.8M shares/day; OI 5,637 / 4,334 on the Jan 570P/560P, 3,998 / 2,610 on the 660C/690C, 47,730 / 74,839 on the 700C/750C; legs 2.1–7.3% wide ($0.45–0.70) at the Dec 7 close [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "NEW (replaces XOM: crude gave back the weekend war premium Monday, WTI −1.9%, so that thesis did not re-validate). Meta rose 4.0% to $650.60 on a day the Nasdaq fell 1.5%, after its Muse AI agent launched in the EU; Morgan Stanley reiterated Overweight ($720). It sits just under its 50-day ($659.8), 3.7% above its 200-day ($627.4) and +7.5% in a month: the consumer-AI winner the market is separating from the AI-hardware unwind. Spreads target $690–750. Risk: Meta is also one of the largest AI-capex spenders, so a deeper AI selloff or a hawkish Fed could drag it with a Nasdaq-100 that sits 7.6% under its 50-day. Invalid on a close below $625. Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $570P / buy $560P (mids 8.07 − 6.68; Mon-close mids 9.15 − 7.58) · Jan 15 '27 · credit $1.39 ESTIMATE · capital ~$861 · max profit ~$139 · BE $568.61 · R:R 1:0.16 · POP ~85% · exit +50% (buy back ~$0.69) / stop on a close through $570 or a close below $625; close by Jan 8 (7 days to expiry) — income tier: short strike ~0.95σ below the overnight price (Δ ~−0.15), under the $627 200-day; harvests IVR 59" },
      { profile: "Moderate",     strategy: "Bull Call Debit Spread", text: "Buy $660C / sell $690C (mids 36.40 − 23.41; Mon-close mids 32.85 − 20.77) · Jan 15 '27 · debit $12.99 ESTIMATE · capital ~$1,299 · max profit ~$1,701 · BE $672.99 · R:R 1:1.31 · POP ~42% · exit +75–100% (~$22.73–25.98) / stop −50% (~$6.50) or a close below $625; close by Jan 5 (10 days to expiry) — near-the-money long (Δ ~0.53), short leg at $690 (~0.36σ; the $1,500 cap rules out a wider spread toward the $720 Morgan Stanley target); R:R above 1:1; short call stays OTM through the Dec 14 ex-dividend" },
      { profile: "Aggressive",   strategy: "Bull Call Debit Spread (OTM)", text: "Buy $700C / sell $750C (mids 19.98 − 8.38; Mon-close mids 17.60 − 7.15) · Jan 15 '27 · debit $11.60 ESTIMATE · capital ~$1,160 · max profit ~$3,840 · BE $711.60 · R:R 1:3.31 · POP ~27% · exit +75–100% (~$20.30–23.20) / stop −50% (~$5.80) or a close below $625; close by Jan 5 (10 days to expiry) — breakout bet toward the 1σ level (~$749); IV rank 59 rules out a naked long call" },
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
// today line sits on the boundary between Dec 8 and Dec 9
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Tuesday, Dec 8 2026 — trading day, pre-market (~2 am ET overnight session; QQQ +0.78%, SPY +0.39% at ~1:55 am ET); stock and option quotes = Mon Dec 7 close, overnight prices ~1:50 am ET; NVDA and META premiums re-estimated (ESTIMATE)</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 8)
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
