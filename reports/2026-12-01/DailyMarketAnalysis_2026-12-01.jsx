import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Tuesday, December 1, 2026 — trading-day edition, built ~2:15 am ET, before the 4:00 am pre-market session opens.
 * Stock and option quotes = Mon Nov 30 close: closes from the Nasdaq quote API cross-checked with OptionCharts;
 * option bid/ask, OI, volume, IV and delta from OptionCharts (Nov 30 session). No pre-market stock quotes existed at build time;
 * the overnight read is index futures (S&P +0.15%, Nasdaq-100 +0.18%) and 8:00 pm ET after-hours prints. Re-price every idea at the open.
 * Window: last 3 days (Nov 28) → coming 2 weeks (Dec 15).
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

// 18-day axis: Nov 28 .. Dec 15 (last 3 days → coming 2 weeks). Today = index 3 (Dec 1).
const DAYS = [
  { idx: 0, date: "Nov 28", dow: "Sat" },
  { idx: 1, date: "Nov 29", dow: "Sun" },
  { idx: 2, date: "Nov 30", dow: "Mon" },
  { idx: 3, date: "Dec 1", dow: "Tue" }, // TODAY
  { idx: 4, date: "Dec 2", dow: "Wed" },
  { idx: 5, date: "Dec 3", dow: "Thu" },
  { idx: 6, date: "Dec 4", dow: "Fri" },
  { idx: 7, date: "Dec 5", dow: "Sat" },
  { idx: 8, date: "Dec 6", dow: "Sun" },
  { idx: 9, date: "Dec 7", dow: "Mon" },
  { idx: 10, date: "Dec 8", dow: "Tue" },
  { idx: 11, date: "Dec 9", dow: "Wed" },
  { idx: 12, date: "Dec 10", dow: "Thu" },
  { idx: 13, date: "Dec 11", dow: "Fri" },
  { idx: 14, date: "Dec 12", dow: "Sat" },
  { idx: 15, date: "Dec 13", dow: "Sun" },
  { idx: 16, date: "Dec 14", dow: "Mon" },
  { idx: 17, date: "Dec 15", dow: "Tue" },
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
const LEAN_RECORD = { hits: 3, misses: 3, since: "2026-11-16" };

// ------------------------------------------------------------------ events
// dayIdx maps the event date onto the 9-day axis above.
const EVENTS = [
  { id: "t1", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Mon Nov 30 close: Nasdaq Composite +1.45% to 24,479.21, Nasdaq-100 +1.27% to 27,065.43, SOX +2.74%. Alphabet +7.35% to $295.16 on about twice normal volume (off a Nov 25 52-week low; Gemini release-pace comments and a Jefferies $372 target cited), Micron +6.7%, Broadcom +3.8%, Nvidia +1.37% to $152.55. Apple −1.3% and Microsoft −1.2% lagged. Kospi +6.21% to 5,221 as Korea's stabilization fund was called in [HDFC Sky; Motley Fool; Nasdaq API; SBS]", tickers: "GOOGL · MU · AVGO",
    rec: "HOLD/BUY selectively: the rebound is narrow and mega-cap led (QQQ $658.15 is still 6.6% under its 50-day, $704.47). GOOGL holds the gap above $275; chasing semis here means buying a market that fell 20% in a month and is 4 days into a bounce." },
  { id: "t2", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Nov 30: cybersecurity surges, Palo Alto +10.1%, CrowdStrike +8.3%, Fortinet +3.5%, Cloudflare about +12%, on an unverified social-media rumor that an AI lab broke encryption plus Anthropic's CEO urging slower AI development. Zscaler was cut to Neutral by B. Riley, Daiwa and Macquarie the same day [CNBC; HDFC Sky; Daily Trade Alert]", tickers: "PANW · CRWD · ZS",
    rec: "WATCH: a one-day pop built on an unverified rumor is fragile; do not chase. CrowdStrike already reported (Nov 23), so there is no earnings catalyst behind it this week." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Nov 30 AMC: Rubrik FQ3 revenue $461.5M (+32%), subscription ARR $1.78B, non-GAAP EPS $0.27, FY revenue guide raised to $1,732–1,734M, but Q4 revenue guide $456–458M is below Q3; shares fell 8% to 15% after hours (sources conflict). Software lagged all day: Adobe −3.56% to $226.43, Salesforce −2.35% to $193.56 after an Erste downgrade to Hold [SEC 8-K; Seeking Alpha; Stocktwits; Nasdaq API]", tickers: "RBRK · CRM · ADBE",
    rec: "WATCH: a beat-and-raise sold hard sets a high bar for Salesforce and Snowflake on Wednesday. Bearish on CRM below $185 (last week's $179.92 low is next); a bear put spread fits only after the print, not into it." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Mon Nov 30: AI credit stress at records while the stocks bounce. Oracle 5-year CDS hit a reported record 371 bp (prior record 356 bp) and CoreWeave CDS reached 1,314 bp; ORCL still rose 3.09% to $110.44 and CoreWeave gained 6–9% on a $4.3B six-year chip-backed loan. Nasdaq-100 annual ranking used the Nov 30 close; CoreWeave and Nebius are flagged as possible deletions [FinanceFeeds; BigGo; Wisevoter; Nasdaq API]", tickers: "ORCL · CRWV · NBIS",
    rec: "SELL rallies / WATCH: equity bouncing while default insurance makes new highs is a divergence that usually resolves toward credit. Bearish on ORCL while it is under its 50-day ($128.50); see the ORCL play." },
  { id: "t5", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Tue Dec 1: Jensen Huang's closed-door transcribed interview with House committees (time n/a; one outlet says House Intelligence dropped out), general counsel Teter follows Dec 2. GTC Washington's 2:00 pm ET slot once billed as a Huang keynote is now an Ian Buck session. AWS re:Invent: CEO Matt Garman keynote 11:30 am – 1:45 pm ET with Sam Altman. UBS Global Technology and AI Conference opens (TI and AMD present). NVDA $152.01 after hours (−0.35%) [TechTimes; AMD IR; OptionCharts]", tickers: "NVDA · AMZN · AMD",
    rec: "WATCH: leaks from a closed-door session are the risk for NVDA; bearish below $149.30 (last week's closing low), wrong above $166. AMZN keynotes are often sell-the-news, so use spreads, not stock, for the re:Invent trade." },
  { id: "t6", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Tue Dec 1 AMC: Marvell FQ3 (date per calendars and press; cons. EPS $1.09–1.10, revenue $3.15–3.16B; guide narrowed Nov 2 to $3.09–3.21B). Implied move 11.5% to 16% by source; the last 8 reactions were 4 up / 4 down with an 11.9% average absolute move, and 6 of the last 8 exceeded the implied move. TD Cowen cut it to Hold ($175 target). Also after the close: Okta (webcast 5:00 pm ET), MongoDB, NetApp, GitLab, Credo, Box. MRVL closed $144.93 (+3.1%) [TECHi; SpotGamma; TipRanks; Benzinga; Nasdaq API]", tickers: "MRVL · OKTA · MDB",
    rec: "WATCH, no position into the print: reactions are a coin flip and larger than priced. After the report, a hold above $150 (largest call open interest) favours bulls; a break of $131 reopens $118." },
  { id: "t7", ind: "tech", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 2 AMC: Salesforce FQ3, call 5:00 pm ET (CONFIRMED on investor.salesforce.com; cons. EPS ~$3.45, revenue ~$11.46B; guide $11.42–11.50B; implied move ~10.7%; last 8 reactions 4 up / 4 down) and Snowflake FQ3 (calendars; cons. EPS $0.60, revenue $1.65B; implied move 14–15% vs a 16.7% average of the last four). Also C3.ai. AWS re:Invent data and AI keynote 11:30 am ET [Salesforce IR; AlphaStreet; Senntric; TipRanks; Investing.com]", tickers: "CRM · SNOW · AI",
    rec: "WATCH: no lean, the histories are split. CRM under its 200-day ($197.85) needs a clean cRPO beat (~+14% guide) to reclaim it; a miss puts $180 in play. SNOW has to clear $310 (20-day high) to resume its uptrend." },
  { id: "t8", ind: "tech", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 3, 10:00 am ET: Senate Banking hearing \"Protecting America's AI Advantage: Oversight of U.S. Export Controls\", Dirksen 106 (date and title from the committee; Huang is the reported sole witness, the committee page lists none). NDAA chip riders (AI Overwatch, Chip Security, MATCH Acts) sit in the Senate manager's amendment only. After the close: DocuSign, Samsara, UiPath, SentinelOne [TechTimes; The Hill; Breakaway calendar]", tickers: "NVDA · SMH · AMD",
    rec: "WATCH: the public hearing is the binary for the NVDA bear put spreads. A hawkish line on China sales favours a retest of the $149.30 closing low; a quiet hearing can squeeze it toward $165. Bearish below $149.30." },
  { id: "t9", ind: "tech", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: Synopsys FQ4 AMC, webcast 5:00 pm ET (CONFIRMED on investor.synopsys.com); Microsoft annual shareholders meeting 8:30 am PT, virtual (CONFIRMED on microsoft.com); SpaceX 180-day lockup expires after the close (EST., per trackers citing the prospectus: ~797.6M shares, about 6% of the total; Musk's stay locked to June 2027), so Wed Dec 9 is the first unrestricted session [Synopsys IR; Microsoft IR; StockAlarm]", tickers: "SNPS · MSFT · SPCX",
    rec: "WATCH: MSFT is the weak mega-cap (−8.1% in a month, RSI 38, $487.20 vs a 50-day of $519.32); bearish below $477 (20-day low). SPCX supply lands on FOMC day, a poor day to own it." },
  { id: "t10", ind: "tech", dayIdx: 11, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9 AMC: Broadcom FQ4, call 5:00 pm ET (CONFIRMED on investors.broadcom.com; two calendars wrongly show Dec 7). Cons. EPS $3.76–3.83, revenue ~$34.9B; guide $34.8B with AI semis $21.7B. Recent reactions skew negative despite beats (about −11% Dec 2025, −13% Jun 2026, −6% intraday Sep 2026; mixed measurement windows), but Morgan Stanley made it its top semis pick over Nvidia on Nov 30 ($505 target). AVGO closed $324.30 [Broadcom IR; FXEmpire; Investing.com; Nasdaq API]", tickers: "AVGO · NVDA · MRVL",
    rec: "HOLD/WATCH: signals disagree, so no lean. AVGO is under its 50-day ($339.19) and 200-day ($367.12); a guide above the $21.7B AI line reclaims $340, a third straight post-earnings drop targets $300." },
  { id: "t11", ind: "tech", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 9 AMC: Adobe FQ4, call 5:00 pm ET (CONFIRMED by its Nov 30 Business Wire release). Implied move ±10.4%; the last five reactions were 2 up / 3 down (+1.4%, −6.8%, −7.6%, +2.1%, −0.3%). ADBE closed $226.43, −3.56% Monday, under its 50-day ($241.23) and 200-day ($245.52), RSI 41 [Business Wire via Morningstar; Earnings-Watcher; Nasdaq API]", tickers: "ADBE",
    rec: "WATCH: the trend is down but history is not one-sided enough for a lean. Bearish below $217 (20-day low); a bear put spread fits after the print if it breaks, since IV rank is 87 now." },
  { id: "t12", ind: "tech", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 10 BMO: Ciena FQ4, call 8:30 am ET (CONFIRMED on Business Wire, Nov 12). Consensus n/a this run [Business Wire]", tickers: "CIEN",
    rec: "WATCH: an AI-optics read-through for Marvell and Broadcom the morning after AVGO; no position without sourced estimates." },
  { id: "t13", ind: "tech", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11 after the close: Nasdaq-100 annual reconstitution announcement (EST. from the index methodology, no Nasdaq notice found; effective Mon Dec 21). CoreWeave and Nebius are flagged as possible deletions on the Nov 30 ranking [Dombey Capital; Wisevoter]", tickers: "QQQ · CRWV · NBIS",
    rec: "WATCH: deletions face forced index selling into Dec 18–21; avoid buying named deletion candidates before the list is out." },
  { id: "t14", ind: "tech", dayIdx: 16, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "5-yr CDS at a record 371 bp on Nov 30 [FinanceFeeds]; quarter EPS revisions 0 up / 1 down in 30 days [Nasdaq]",
    headline: "Mon Dec 14 AMC: Oracle FQ2 (EST.; Nasdaq/Zacks show Dec 14, other calendars Dec 8, 9 or 10; no company release). Cons. EPS $1.56 on Nasdaq/Zacks (Chartmill shows $1.93, a GAAP vs adjusted gap) and revenue $21.76B. ORCL closed $110.44, −20.9% in a month and 14% under its 50-day ($128.50) [Nasdaq API; Chartmill; TipRanks]", tickers: "ORCL",
    rec: "SELL rallies: bearish while under $130; a bear put spread expiring after the report (Jan 15) fits because IV rank is 73. A capex or financing reassurance is the squeeze risk, so keep risk defined." },
  { id: "e1", ind: "energy", dayIdx: 1, future: false, impact: 3, dir: "MIXED",
    headline: "Sun Nov 29: OPEC+ ended its meeting with no 2027 quotas; current targets stay through Q1 2027 and the 2027 framework is deferred to the next full meeting in June 2027 after Iraq blocked the capacity assessment; the Saudi minister denied break-up reports. Monday reaction was split: WTI January settled about $82.40–82.76 (−0.4% to −0.8%, sources differ) while XLE rose 0.89% to $62.22 [AP via Washington Times; Reuters via BusinessDay; Eurasia Business News; Finimize; Nasdaq API]", tickers: "USO · XLE · XOM",
    rec: "HOLD: no supply change means crude trades on Gulf headlines. XLE is under its 50-day ($64.33) but above its 200-day ($59.91); buy only above $64.50, sell below $59.50." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Mon Nov 30: January Brent expired at $95.66 (+$0.22); the new front month, February, is about $90.44, so continuous charts show a roughly $5 roll gap, not a crash. WTI fell 14.5% to 21% in November by source (largest monthly drop since March 2020 on one count). Henry Hub gas −2.9% to $3.39. Targa agreed to buy Kinetik for $13.3B (TRGP +3.2%). USO −0.22% to $137.47 [Eurasia Business News; Finimize; Trading Economics; Nasdaq API]", tickers: "USO · TRGP · XLE",
    rec: "WATCH: do not read the Brent roll as a breakdown. USO is 8% under its 50-day ($149.67) but above its 200-day ($130.67); bearish only on a close below $132 (20-day low), where a bear put spread fits." },
  { id: "e3", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "BULLISH",
    headline: "TODAY Tue Dec 1, early: WTI about $83.9–84.0 (+1.9%) and Brent $92.14 (+1.9%) after Houthi cruise missiles were fired toward Riyadh; seven vessel incidents near Hormuz in seven days. API inventories due about 4:30 pm ET (EST., standard schedule) [Trading Economics; CNBC; PIQ]", tickers: "USO · XLE · XOM",
    rec: "HOLD energy as a geopolitical hedge; XOM ($161.50) is 4% under its 50-day ($168.75), so add only above $169." },
  { id: "e4", ind: "energy", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 2 and Wed Dec 9, 10:30 am ET: EIA weekly petroleum reports (EST., standard schedule, not verified on eia.gov this run). Last report (week to Nov 20): crude +1.1M bbl to 418.9M vs +1.5M expected, Cushing −534k, gasoline +1.7M, distillate +0.7M, refinery runs 97.5%, SPR −2.9M to 273.5M [Reuters via BOE Report]", tickers: "USO · XLE",
    rec: "WATCH: a third straight build with runs at 97.5% would lean on crude; a draw supports the $82 WTI floor." },
  { id: "e5", ind: "energy", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: EIA Short-Term Energy Outlook (CONFIRMED on eia.gov) [eia.gov]", tickers: "USO · XLE · XOM",
    rec: "WATCH the 2027 Brent path and US output forecast (output is at a fifth straight record); a lower price deck is a headwind for XLE." },
  { id: "e6", ind: "energy", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: IEA Oil Market Report (CONFIRMED on iea.org). Baker Hughes rig count Fridays Dec 4 and Dec 11 (EST., standard cadence; last count Nov 25: 607 rigs, oil 470, gas 127) [iea.org; PIQ]", tickers: "USO · XLE",
    rec: "WATCH the IEA's 2027 surplus estimate after OPEC+ deferred its own framework to June." },
  { id: "e7", ind: "energy", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 14: OPEC Monthly Oil Market Report (date per the opec.org schedule) [opec.org]", tickers: "USO · XLE",
    rec: "WATCH: the first OPEC demand view since the Nov 29 non-decision; no trade on the report alone." },
  { id: "h1", ind: "health", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Mon Nov 30: Summit Therapeutics +87% to +92% (about $20.41) after ivonescimab plus chemo beat Keytruda plus chemo in Phase 3 squamous lung cancer (30% lower risk of progression or death; survival data only an early trend; more serious adverse events). Merck still closed up, at $141.89. XBI +1.11% to $160.26, +14.3% in five sessions [Motley Fool; MarketBeat; Nasdaq API]", tickers: "SMMT · XBI · MRK",
    rec: "HOLD, do not chase SMMT after a double; XBI is the cleaner way to own the theme but its options failed today's liquidity gate (quotes 11–113% wide), so shares only." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Nov 30: the FDA extended its review of Vertex's povetacicept (IgA nephropathy) by about three months, to late February 2027, after a major amendment; no decision was issued on the Nov 30 target date. VRTX traded lower (close n/a) [Fierce Biotech; MarketBeat]", tickers: "VRTX",
    rec: "HOLD: a delay, not a rejection; analysts quoted stay positive. No options trade without a sourced close and chain." },
  { id: "h3", ind: "health", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3: FDA target date for Exelixis's zanzalintinib (EST., aggregator-dated, not company-verified). After the close: Veeva FQ3 and Cooper FQ4 (secondary calendars; consensus n/a) [CatalystAlert; PR Newswire; TipRanks]", tickers: "EXEL · VEEV · COO",
    rec: "WATCH: a single-outcome FDA binary with no sourced signal; no lean and no position sized on the date alone." },
  { id: "h4", ind: "health", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: FDA target date for Alvotech's AVT16 vedolizumab biosimilar (EST., aggregator-dated). San Antonio Breast Cancer Symposium runs Dec 8–11 (CONFIRMED on sabcs.org) [CatalystAlert; sabcs.org]", tickers: "ALVO · XBI",
    rec: "WATCH SABCS readouts for large-cap oncology; no dated abstracts were sourced this run." },
  { id: "h5", ind: "health", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12: FDA target date for Vanda's imsidolimab in generalised pustular psoriasis (EST., aggregator-dated this run; a Saturday, so action could come Fri Dec 11). ASH annual meeting Dec 12–15, New Orleans (per Healio's calendar). Corcept's relacorilant date conflicts, Dec 12 vs Dec 17 [CatalystAlert; Healio]", tickers: "VNDA · CORT · XBI",
    rec: "WATCH: binary outcomes; size any biotech exposure for a total loss on a rejection." },
  { id: "f1", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Mon Nov 30 close: S&P 500 +0.65% to 7,344.73, Dow +0.10% to 50,823.73, Russell 2000 +0.03% to 2,751.26; VIX 21.96 (from 23.81). Alphabet alone added about 24.5 S&P points. November still ended −3.1% for the S&P and −3.8% for the Nasdaq. SPY $732.92 sits just under its 200-day ($733.61) and 3.1% under its 50-day ($756.63); 62.1% of S&P members are above their 50-day (single source) [STL.News; Stocktwits; CNBC; Trading Economics; thetrading.tools; Nasdaq API]", tickers: "SPY · QQQ · IWM",
    rec: "HOLD: a 6% rebound in six sessions into the 200-day, with jobs, a Fed hike and CPI in the next eight sessions. Add only on a close above $757 (50-day); hedge below $716 (last week's closing low)." },
  { id: "f2", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Mon Nov 30: Chicago PMI 57.4 vs 55.7 expected, prices paid the highest since December 2021. The 2-year rose about 5 bp to 4.76–4.77% and the 10-year ended 4.95–4.98% (CNBC's text and table differ); 2s10s about +20 bp. TLT still closed +0.30% at $81.51; dollar index 104.39, near its highest since early 2025 [CNBC; Trading Economics; Nasdaq API]", tickers: "TLT · SPY · UUP",
    rec: "WATCH: hot price components into a hiking Fed keep the long end heavy; bearish on TLT below $80.13 (50-day), where the bear put spread in the plays pays." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Nov 30: bitcoin about $60,400 (+1.5% on the day) after falling roughly 20% in November to a 26-month low of $57,668; spot ETFs saw $1.8B of weekly outflows and the Oct 29 Binance hack still weighs. Gold $3,645, −7.65% on the month (GLD $332.15, 17.5% under its 200-day). Robinhood reportedly plans weekend stock trading from January [Trading Economics; Stocktwits; Nasdaq API]", tickers: "IBIT · GLD · HOOD",
    rec: "SELL/AVOID: both crypto and gold are in downtrends with a strong dollar; no bottom-fishing until bitcoin reclaims the mid-$60,000s." },
  { id: "f4", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 1, 10:00 am ET: October JOLTS (CONFIRMED on bls.gov; cons. 7,435k vs 7,523k), ISM manufacturing (EST. date; cons. 55.0 vs 55.5), construction spending (CONFIRMED on census.gov); Fed Vice Chair Bowman testifies to House Financial Services (CONFIRMED on federalreserve.gov) and says Basel III endgame will be finalised \"shortly\". Futures: S&P +0.15%, Nasdaq-100 +0.18%; 10-year 4.98%. The Fed is in blackout [BLS; Census; Federal Reserve; ZeroHedge/Goldman; CNBC; Investing.com]", tickers: "TLT · SPY · XLF",
    rec: "WATCH ISM prices paid after Chicago's surge: a hot print pressures TLT and growth stocks; a soft one extends the bounce." },
  { id: "f5", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 2: ADP November employment, 8:15 am ET (EST.; cons. +80k vs +86k). Scotiabank Q4 before the open (CONFIRMED on its results page) and Bank of Montreal (secondary calendars) [ZeroHedge/Goldman; Scotiabank]", tickers: "TLT · BNS · BMO",
    rec: "WATCH: ADP only matters if it is far from +80k; a big miss would not stop the Dec 9 hike but would cut January's odds." },
  { id: "f6", ind: "finance", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3: jobless claims 8:30 am ET (EST.; cons. 190k vs 189k), ISM services 10:00 (EST.; 54.6 vs 54.5), factory orders (CONFIRMED on census.gov; +0.4% vs +1.9%). Royal Bank and CIBC report (company releases), TD (secondary). 3-, 10- and 30-year auction sizes announced [ZeroHedge/Goldman; Census; Treasury]", tickers: "SPY · XLF · RY",
    rec: "WATCH claims: at 190k the labor market is tight, which supports the hike path; XLF ($56.87) holds its 50-day ($55.89)." },
  { id: "f7", ind: "finance", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Dec 4, 8:30 am ET: November jobs report (CONFIRMED on bls.gov). Consensus payrolls +90k (range 75k–92k) vs +165k prior, unemployment 4.1%, hourly earnings +0.3% vs +0.4%. UMich preliminary sentiment 10:00 (EST.; 53.0 vs 51.5). S&P quarterly rebalance announcement expected after the close (EST., secondary; effective Dec 21) [BLS; ZeroHedge/Goldman; Thrive; tickericons]", tickers: "TLT · SPY · IWM",
    rec: "WATCH: the hike is 91–97% priced, so only a large miss moves December; a strong print lifts the two-in-three odds of a January hike and hurts TLT. No lean: no sourced day-of history." },
  { id: "f8", ind: "finance", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7: 3-year note auction (CONFIRMED on Treasury's tentative schedule) and consumer credit at 3:00 pm ET (CONFIRMED on federalreserve.gov; one calendar wrongly lists it Nov 30) [Treasury; Federal Reserve]", tickers: "TLT · IEF",
    rec: "WATCH the auction tail two days before a hike; weak demand at the front end would push the whole curve up." },
  { id: "f9", ind: "finance", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: 10-year note reopening (CONFIRMED on Treasury's schedule); trade balance and revised Q3 productivity, 8:30 am ET (CONFIRMED on bea.gov and bls.gov). Goldman Sachs US Financial Services Conference Dec 8–9: Schwab, Goldman's CFO and BlackRock on Dec 8 (CONFIRMED by Goldman's release; slots for JPM, BAC, WFC, C and MS n/a) [Treasury; BEA; BLS; Goldman Sachs]", tickers: "TLT · XLF · GS",
    rec: "WATCH mid-quarter comments on trading, deal fees and credit; JPM ($322.31) is under its 50-day ($334.26) and needs upbeat guidance to turn." },
  { id: "f10", ind: "finance", dayIdx: 11, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9, 2:00 pm ET: FOMC decision and projections, press conference 2:30 (CONFIRMED on federalreserve.gov). A 25 bp hike to 4.00–4.25% is priced at about 91–97% by source, with roughly 8% on 50 bp; three more hikes are priced by mid-2027. October's hold was 10–2 with two dissents for a hike. CME FedWatch and Kalshi pages did not load this run, so odds are from secondary reads [Federal Reserve; Trading Economics; Thrive; Benzinga]", tickers: "TLT · SPY · KRE",
    rec: "WATCH the dots, not the hike: a 2027 path of two or more further hikes hurts TLT and small caps; a one-and-done tone squeezes both higher. No lean: the move is priced and no sourced signal splits the outcome." },
  { id: "f11", ind: "finance", dayIdx: 12, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 10, 8:30 am ET: November CPI (CONFIRMED on bls.gov; no Street consensus published yet). Cleveland Fed nowcast (updated Nov 30): headline 0.00% m/m and 3.79% y/y, core +0.21% m/m and 2.87% y/y, against October's +0.4% and +0.3%. Also the 30-year bond reopening (CONFIRMED on Treasury's schedule) [BLS; Cleveland Fed; Treasury]", tickers: "TLT · SPY · QQQ",
    rec: "WATCH: the nowcast points to a soft headline (oil fell hard in November), which is the main risk to the bearish TLT view; no lean until a consensus exists to compare against." },
  { id: "f12", ind: "finance", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: federal funding lapses at midnight unless extended (EST., press-sourced; no .gov page retrieved). Congress returned Nov 30; a stopgap is seen as likely but none is enacted, Senate Democrats are split and the Speaker needs near-unanimous GOP votes [The Hill]", tickers: "SPY · IWM",
    rec: "HOLD: a short shutdown has rarely moved indexes much; it matters more for the data calendar (delayed releases) than for prices." },
  { id: "f13", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: November PPI (CONFIRMED on bls.gov) and the Empire State survey (EST.). Retail sales and industrial production are Wed Dec 16, just outside this window (industrial production CONFIRMED on federalreserve.gov) [BLS; Census; Federal Reserve]", tickers: "TLT · SPY",
    rec: "WATCH PPI as the follow-through to CPI; quad witching and the index rebalances follow on Fri Dec 18." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Sat Nov 28 tallies: Adobe put Black Friday online sales at $13.1B (+11.1% vs a $12.9B forecast) and Thanksgiving at $7.1B (+10.4%); Mastercard SpendingPulse had Black Friday retail ex-auto +5.8%; Salesforce counted $19.1B US and $82.7B global (+5%); store traffic fell 2.2% (PassBy). Retail stocks did not follow on Monday (see the staples rotation) [CNBC; Nexus Retail note]", tickers: "AMZN · WMT · TGT",
    rec: "HOLD: strong spending is known and priced; the read-through favours online (AMZN) over stores, where traffic fell." },
  { id: "c2", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Sun Nov 29: the WSJ reported Tesla and SpaceX could agree an all-stock merger by year-end or early 2027 (exchange ratio unresolved). Monday: TSLA +3.43% to $413.73 and SpaceX +3.2%; CLSA upgraded Tesla to Outperform with a $520 target (from $400) [WSJ via Yahoo and CNBC; Nasdaq API]", tickers: "TSLA · SPCX",
    rec: "HOLD/WATCH: TSLA is above its 50-day ($378.83) and 200-day ($380.99) with RSI 60, but the deal has no terms and Thursday's meeting has no merger vote; buy pullbacks toward $400, not the headline." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Nov 30, Cyber Monday: $8.7B online through 5:00 pm ET (+8.7% y/y); Adobe raised its full-day forecast from $15.1B to $15.2–15.6B (AP; Reuters has $15.7B at the top) and Cyber Week to $48.2–48.6B. The final tally was not published at build time. Amazon +1.82% to $258.74; Shopify fell about 3.9% intraday despite record volumes [AP via Dallas News; Yahoo; Nasdaq API]", tickers: "AMZN · SHOP",
    rec: "BUY/HOLD AMZN above $246 (200-day): the retail data and re:Invent overlap this week; see the AMZN play for defined-risk structures." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Nov 30: money left defensives for tech. Walmart −2.33% to $130.03, Costco −1.65% to $1,079.73, Kroger −3.32% to $67.06, XLP −1.59% to $91.21 (the worst sector of the day); grocery, family-clothing and apparel groups fell 3.0–3.5%. Lululemon −6.43% to $101.06 (reason n/a), back under its 50-day ($102.24). Jefferies cut Abercrombie to Hold [Benzinga; StockMarketWatch; Daily Trade Alert; Nasdaq API]", tickers: "WMT · XLP · LULU",
    rec: "SELL strength / WATCH: yesterday's WMT and AAPL bullish plays are dropped. WMT is fine above $126 as a holding, but its leadership depended on tech falling; bearish on LULU below $101 into Dec 8." },
  { id: "c5", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 1: November US auto sales. Cox forecasts a 15.8M annual rate on about 1.20M units (−7.3% y/y, two fewer selling days); J.D. Power/GlobalData has 15.7M (October 15.5M). Adobe's final Cyber Monday tally is expected this morning (EST. from pattern) [Cox Automotive; J.D. Power; ZeroHedge/Goldman]", tickers: "GM · F · AMZN",
    rec: "WATCH: a rate under 15.5M would confirm slowing big-ticket demand as rates rise; no position on the release." },
  { id: "c6", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 2 BMO: Macy's Q3 (secondary calendars; cons. EPS −$0.16 to −$0.18, revenue ~$4.68B; company guide −$0.23 to −$0.19). Implied move ±8–9.3%; the last six reactions were 3 up / 3 down. Signet also reports (secondary). Dollar Tree is NOT this week: it reported Nov 24 [MarketBeat; Earnings-Watcher; Finimize; Dollar Tree IR]", tickers: "M · SIG",
    rec: "WATCH: UBS calls it \"fine, not a turning point\"; M ($24.71) is above its 50-day ($23.60), so a small guide lift is partly priced." },
  { id: "c7", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "close peer Dollar Tree beat and raised on Nov 24 (comps +4.6%) [Dollar Tree IR]; Zacks flags a likely beat [Yahoo]",
    headline: "Wed Dec 2 AMC: Five Below Q3, call 4:15 pm ET (CONFIRMED by company release; cons. EPS ~$1.20, revenue ~$1.24B, comps +9.6%). Implied move ±12.2%; last six reactions 4 up / 2 down. American Eagle also reports, call 4:30 pm ET (secondary; EPS $0.49) [Five Below release via Quantisnow; Zacks via Yahoo; Earnings-Watcher]", tickers: "FIVE · AEO",
    rec: "WATCH/BUY on confirmation: the lean is up, but FIVE ($216.06) is under its 50-day ($228.29) with RSI 39, so wait for the print; a beat should reclaim $228, a miss tests $209.50." },
  { id: "c8", ind: "consumer", dayIdx: 5, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "close peer Dollar Tree beat and raised on Nov 24 [Dollar Tree IR]; four straight EPS beats [Earnings-Watcher]",
    headline: "Thu Dec 3 BMO: Dollar General Q3 (secondary calendars; cons. EPS $1.40–1.41, revenue ~$11.13B). Implied move ±8.8% (9.6% on Benzinga); last six reactions 4 up / 2 down, four straight EPS beats; Piper upgraded it to Buy. Overhang: a threatened US government suit on pricing. Kroger may report the same morning (unconfirmed; EPS $1.16) [MarketBeat; Earnings-Watcher; TipRanks; HeyGoTrade]", tickers: "DG · KR",
    rec: "WATCH: bullish lean, but DG options failed the liquidity gate (about 2,900 contracts a day), so shares only; buy above $139.30, wrong below $130 (50-day)." },
  { id: "c9", ind: "consumer", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3 AMC: Ulta Beauty Q3 (company-announced per QuiverQuant; cons. EPS $5.60–5.64, revenue ~$3.0B). Implied move ±8.6%; the last three reports were all followed by declines (−4.2%, −4.8%, −14.2%) despite four straight beats, while estimates are rising and Piper lifted its target to $710. ULTA closed $649.79 [QuiverQuant; Zacks via Yahoo; Earnings-Watcher; Nasdaq API]", tickers: "ULTA",
    rec: "WATCH: rising estimates against a sell-the-news history is a real conflict, so no lean; the stock is 7% above its 50-day ($606.43), which raises the bar." },
  { id: "c10", ind: "consumer", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 3, 3:00 pm CT: Tesla annual shareholder meeting, Giga Texas and virtual (per the proxy as reported by Electrek and Teslanorth; proxy not opened this run): directors Musk, Denholm and Straubel, say-on-pay and the auditor; no merger vote on the agenda [Electrek; Teslanorth]", tickers: "TSLA · SPCX",
    rec: "WATCH for merger or robotaxi comments from the stage; TSLA has run 19.6% in five sessions, so a meeting with no news can be sold. Support $400." },
  { id: "c11", ind: "consumer", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8 BMO: AutoZone FQ1, call 10:00 am ET (CONFIRMED by company release; cons. EPS ~$35.4–36.1, revenue ~$4.94–4.99B). Implied move ±7.2%; last six reactions 1 up / 4 down / 1 flat. Toll Brothers reports Mon Dec 7 AMC (CONFIRMED; call Dec 8, 8:30 am ET). Ollie's, Academy and Casey's also Dec 8 (secondary) [GlobeNewswire via Finviz; Earnings-Watcher; StockTitan]", tickers: "AZO · TOL · OLLI",
    rec: "WATCH: history leans down (4 of 6) but falls short of the 70% rule and no fresh revision data was sourced, so no formal lean; AZO's share price is too high for $1,500 defined-risk structures." },
  { id: "c12", ind: "consumer", dayIdx: 10, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "consensus EPS $1.01 sits above the company guide of $0.93–0.98 [Lululemon release; MarketBeat]",
    headline: "Tue Dec 8 AMC: Lululemon Q3, call 4:30 pm ET (CONFIRMED by its Nov 24 release; a Dec 10 calendar date is stale). Cons. EPS ~$1.01, revenue ~$2.31B, against a company guide of $0.93–0.98. Implied move ±12.2%; last six reactions 2 up / 4 down (−17.4%, −8.6%, +3.8%, +9.6%, −18.6%, −19.8%). LULU fell 6.43% Monday to $101.06, 20% under its 200-day ($126.26) [Lululemon release via Yahoo; Earnings-Watcher; Nasdaq API]", tickers: "LULU",
    rec: "SELL rallies: bearish below $102 (50-day). It was screened as a put play and dropped: several Dec 18 legs were quoted 11–83% wide. If you trade it, use a bear put spread on the $105/$95 strikes, which did quote under 10% wide." },
  { id: "c13", ind: "consumer", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 10 AMC: Costco FQ1 (EST.; Wall Street Horizon marks the date inferred, no IR confirmation found; cons. EPS $4.91–5.02, revenue $74.4–76.0B). Implied move ±4.7% vs a usual ~3%; last six reactions 3 up / 2 down / 1 flat. COST closed $1,079.73, 7.4% above its 50-day ($1,005.75), after a $30 special dividend announcement [Wall Street Horizon; Earnings-Watcher; Motley Fool; Nasdaq API]", tickers: "COST · WMT",
    rec: "HOLD: no lean, and the options price an unusually large move; the November sales release date was not found." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "NVDA", name: "NVIDIA", rank: 1, spot: "$152.55 (Mon Nov 30 close, +1.37%; after-hours $152.01 at 8:00 pm ET; pre-mkt n/a at ~2 am ET, Nasdaq-100 futures +0.18%) [Nasdaq API / OptionCharts]", sentiment: "Bearish",
    catalyst: "Huang's closed-door House interview TODAY Dec 1 (press reports; time n/a), general counsel Dec 2, Senate Banking export-controls hearing Thu Dec 3, 10:00 am ET (date and title from the committee; Huang reported as sole witness) · NDAA chip riders pending in the Senate text · MRVL tonight and AVGO Dec 9 AMC read-throughs (AVGO CONFIRMED) · FOMC Dec 9, CPI Dec 10 (CONFIRMED) · ex-dividend Wed Dec 2, $0.25 (Nasdaq): the short $180 call is 18% out of the money · next earnings date n/a (Zacks has none; last report Nov 17)",
    iv: "IV ~66% (Dec 18 ATM; 180C 64%, 125P 75%) · IVR 59, IV percentile 96 · no earnings before expiry; the hearings are the binary, implied move n/a · 1σ to Dec 18 ±$21.7 (±14.2%)", liq: "A — 20d avg ~5.66M contracts/day (Mon 2.34M, P/C 0.61), 20d avg ~362M shares/day; OI 58,517 / 80,092 on the Dec 180C/190C, 21,475 / 25,247 / 40,190 on the Dec 155P/145P/125P; legs 5–9% wide, ≤$0.13 on the options under $2.50 [OptionCharts, Nov 30 close; Nasdaq API]",
    thesis: "CARRIED and re-struck (then $150.49, now $152.55, +1.4%: flat). The catalysts the thesis rests on start today: the House interview, then Thursday's public Senate hearing, with chip-export riders in the Senate NDAA text and Semafor reporting board changes under discussion. NVDA is 24% below its 50-day ($200.88) and 200-day ($202.50), −28.6% in a month, RSI 39, and it lagged Monday's chip rally again (+1.4% vs SOX +2.7%); Morgan Stanley replaced it with Broadcom as top pick. Risk: memory and Korean chips are up four sessions, quarter estimates are 9 up / 3 down, 33 of 43 analysts rate it Buy with a $234 average target, and a quiet hearing could squeeze it. Invalid on a close above $166 (above the Nov 23 rebound close, $165.05). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $180C / buy $190C (mids 1.37 − 0.69) · Dec 18 '26 · credit $0.68 · capital ~$932 · max profit ~$68 · BE $180.68 · R:R 1:0.07 · POP ~87% · exit +50% (buy back ~$0.34) / stop on a close above $166; close by Dec 11 (7 days to expiry) — income tier: short strike at ~1.26σ (Δ +0.13), above the Nov 23 rebound close ($165.05); harvests ~64% IV with IV rank 59. The strikes sit 18–25% from spot because 1σ to expiry is ~14%" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $155P / sell $125P (mids 10.43 − 1.35) · Dec 18 '26 · debit $9.08 · capital ~$908 · max profit ~$2,092 · BE $145.92 · R:R 1:2.30 · POP ~40% · exit +75–100% (~$15.89–18.16) / stop −50% (~$4.54) or a close above $166 — near-the-money long (Δ −0.52), short leg at ~1.27σ, on the Nov 20 close ($125.53); spans the House interview, Thursday's Senate hearing, AVGO earnings and the FOMC" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $145P / sell $125P (mids 5.80 − 1.35) · Dec 18 '26 · debit $4.45 · capital ~$445 · max profit ~$1,555 · BE $140.55 · R:R 1:3.49 · POP ~31% · exit +75–100% (~$7.79–8.90) / stop −50% (~$2.23) or a close above $166 — OTM long (Δ −0.35) that pays on a break of last week's $149.30 closing low; a spread, not a long put, because IV rank is 59 and put IV is 68–75%" },
    ] },
  { ticker: "AMZN", name: "Amazon", rank: 2, spot: "$258.74 (Mon Nov 30 close, +1.82%; after-hours $259.79 at 8:00 pm ET; pre-mkt n/a at ~2 am ET, Nasdaq-100 futures +0.18%) [Nasdaq API / OptionCharts]", sentiment: "Bullish",
    catalyst: "AWS re:Invent Nov 30 – Dec 4 (press-dated): CEO Matt Garman keynote TODAY 11:30 am ET with Sam Altman; data and AI keynote Wed Dec 2, 11:30 am ET · Cyber Monday tracking +8.7% at 5 pm ET, Adobe raised its forecast to $15.2–15.6B; final tally due today (EST.) · jobs Dec 4, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · no dividend · next earnings date n/a (Zacks has none; last report Oct 29), so none before Jan 15 is assumed, not confirmed",
    iv: "IV ~38% (Dec 18 ATM), ~35.5% (Jan 15 ATM; 245C 38%, 290C 32%) · IVR 42, IV percentile 57 · no earnings before expiry (date n/a); implied move n/a · 1σ to Dec 18 ±$21.2 (±8.2%), to Jan 15 ±$32.3 (±12.5%)", liq: "A — 20d avg ~866k contracts/day (Mon 410k, P/C 0.42), 20d avg ~49.5M shares/day; OI 25,809 / 27,862 on the Dec 260C/275C, 5,239 / 19,623 on the Jan 245C/260C, 26,155 / 23,913 on the Jan 270C/290C; legs 0–6% wide [OptionCharts, Nov 30 close; Nasdaq API]",
    thesis: "CARRIED and re-struck (then $254.12, now $258.74, +1.8%: working). Amazon closed back above its 50-day ($255.28) as well as its 200-day ($246.33), RSI 51.5, with two live catalysts: the re:Invent CEO keynote today and Cyber Monday running ahead of Adobe's raised forecast after a record Black Friday. 41 of 42 analysts rate it Buy with a $326 average target, and options flow was call-heavy (P/C 0.42). Risk: quarter EPS estimates are 1 up / 8 down, the consensus has slipped to $2.47 from $2.55 in a month, it stalled near $262 on Nov 23–24 (per the Nov 30 edition) and the 20-day high is $275.34, and keynotes are often sell-the-news. Put strikes beyond 1σ were quoted more than 10% wide, so the conservative tier is an in-the-money call spread, not a put credit spread. Invalid on a close below $246 (the 200-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $245C / sell $260C (mids 22.08 − 12.80) · Jan 15 '27 · debit $9.28 · capital ~$928 · max profit ~$572 · BE $254.28 · R:R 1:0.62 · POP ~53% · exit at ~80% of max profit (spread worth ~$13.86) / stop −50% (~$4.64) or a close below $246 — conservative tier: in-the-money long (Δ +0.69) with breakeven below spot, so it profits if AMZN simply holds the mid-$250s; replaces a put credit spread because every put strike beyond 1σ was quoted more than 10% wide" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $260C / sell $275C (mids 8.18 − 2.83) · Dec 18 '26 · debit $5.35 · capital ~$535 · max profit ~$965 · BE $265.35 · R:R 1:1.80 · POP ~36% · exit +75–100% (~$9.36–10.70) / stop −50% (~$2.67) or a close below $246 — at-the-money long (Δ +0.50), short leg at ~0.76σ and at the top of the 20-day range ($275.34); expires after re:Invent, payrolls, the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $270C / sell $290C (mids 8.30 − 2.80) · Jan 15 '27 · debit $5.50 · capital ~$550 · max profit ~$1,450 · BE $275.50 · R:R 1:2.64 · POP ~28% · exit +75–100% (~$9.62–11.00) / stop −50% (~$2.75) or a close below $246 — OTM long (Δ +0.40) that needs a break of the 20-day high ($275.34) toward the $284.02 closing high; a spread, not a long call, because IV rank is 42" },
    ] },
  { ticker: "ORCL", name: "Oracle", rank: 3, spot: "$110.44 (Mon Nov 30 close, +3.09%; after-hours $111.10 at 8:00 pm ET; pre-mkt n/a at ~2 am ET) [Nasdaq API / OptionCharts, which shows a $110.77 close: a $0.33 discrepancy]", sentiment: "Bearish",
    catalyst: "FQ2 earnings Mon Dec 14 AMC (EST.: Nasdaq/Zacks date; other calendars show Dec 8, 9 or 10; no company release) · cons. EPS $1.56 (Nasdaq/Zacks; Chartmill $1.93) / rev $21.76B · AVGO Dec 9 AMC read-through on AI capex · FOMC Dec 9, CPI Dec 10 (CONFIRMED) · ex-dividend date n/a (not returned by Nasdaq; check before holding a short call that goes in the money)",
    iv: "IV ~73% (Jan 15 ATM; 140C 69%, 90P 78%) · IVR 73, IV percentile 96 · earnings before expiry: implied earnings move n/a vs a history of 2 up / 3 down over the last five reports (from the Nov 30 edition, not re-verified) · 1σ to Jan 15 ±$28.2 (±25.5%)", liq: "A — 20d avg ~334k contracts/day (Mon 193k, P/C 0.67), 20d avg ~39.1M shares/day; OI 17,999 / 26,525 on the Jan 140C/150C, 14,367 / 14,451 on the Jan 110P/90P, 6,308 / 4,528 on the Jan 105P/85P; legs 2–9% wide, ≤$0.14 on the options under $2.50 [OptionCharts, Nov 30 close; Nasdaq API]",
    thesis: "NEW. Oracle's credit is deteriorating while the stock bounces: its 5-year CDS hit a reported record 371 bp on Monday, the same day the shares rose 3.1% to $110.44. The stock is −20.9% in a month, 14% under its 50-day ($128.50) and 27% under its 200-day ($151.96), RSI 43, with quarter estimates 0 up / 1 down and an earnings report (estimated Dec 14) where capex funding is the question. With IV rank at 73, every tier is a spread. Risk: it is reported down about 47% this year, so much is priced; 28 of 33 analysts still rate it Buy ($242 average target); it is up 9.1% in five sessions; and a financing deal or strong cloud bookings could squeeze shorts (CoreWeave rose 6–9% on a loan Monday). The earnings date is unconfirmed. Invalid on a close above $130 (the 50-day and the 20-day high, $130.77). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $140C / buy $150C (mids 2.75 − 1.60) · Jan 15 '27 · credit $1.15 · capital ~$885 · max profit ~$115 · BE $141.15 · R:R 1:0.13 · POP ~80% · exit +50% (buy back ~$0.57) / stop on a close above $130; close by Jan 8 (7 days to expiry) — income tier: short strike at ~1.05σ (Δ +0.20), 27% above spot and above the 50-day ($128.50); note it holds through the estimated Dec 14 earnings, where a gap up is the risk" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $110P / sell $90P (mids 10.90 − 3.58) · Jan 15 '27 · debit $7.32 · capital ~$732 · max profit ~$1,268 · BE $102.68 · R:R 1:1.73 · POP ~44% · exit +75–100% (~$12.81–14.64) / stop −50% (~$3.66) or a close above $130 — at-the-money long (Δ −0.44), short leg at ~0.72σ, below the 20-day low ($99.34); expires a month after the estimated Dec 14 report" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $105P / sell $85P (mids 8.55 − 2.51) · Jan 15 '27 · debit $6.04 · capital ~$604 · max profit ~$1,396 · BE $98.96 · R:R 1:2.31 · POP ~38% · exit +75–100% (~$10.57–12.08) / stop −50% (~$3.02) or a close above $130 — OTM long (Δ −0.37) that pays on a break of the $99.34 low; a spread, not a long put, because IV rank is 73 and earnings IV will be crushed" },
    ] },
  { ticker: "GOOGL", name: "Alphabet", rank: 4, spot: "$295.16 (Mon Nov 30 close, +7.35%; after-hours $294.74 at 8:00 pm ET; pre-mkt n/a at ~2 am ET, Nasdaq-100 futures +0.18%) [Nasdaq API / OptionCharts]", sentiment: "Bullish",
    catalyst: "No dated company event in the window; Monday's drivers were Gemini release-pace comments and a Jefferies $372 target (single source) · AWS re:Invent and Thursday's export-controls hearing are sector read-throughs · jobs Dec 4, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · ex-dividend Mon Dec 7, $0.22 (Nasdaq): the short calls are out of the money · next earnings date n/a (Zacks has none), so none before Jan 15 is assumed, not confirmed",
    iv: "IV ~39.5% (Dec 18 ATM; 270P 43%), ~35.5% (Jan 15 ATM; 320C 34%) · IVR 54, IV percentile 71 · no earnings before expiry (date n/a); implied move n/a · 1σ to Dec 18 ±$25.2 (±8.5%), to Jan 15 ±$36.8 (±12.5%)", liq: "A — 20d avg ~574k contracts/day (Mon 587k, P/C 0.30), 20d avg ~39.9M shares/day; OI 11,322 / 6,768 on the Dec 270P/265P, 46,630 / 19,397 on the Jan 300C/320C, 6,247 / 7,681 on the Dec 305C/325C; legs 2–9% wide, ≤$0.19 on the options under $2.50 [OptionCharts, Nov 30 close; Nasdaq API]",
    thesis: "NEW. Alphabet gapped 7.35% higher to $295.16 on about twice normal volume, three sessions after a Nov 25 52-week low, and communication services is the one-month sector leader (XLC +8.0% vs XLK −14.3%). It carries neither Nvidia's export-control overhang nor Oracle's debt problem, 29 of 33 analysts rate it Buy and the average target is $400. Risk: this is one day of strength inside a downtrend: the stock is still 6.5% under its 50-day ($315.71) and 12% under its 200-day ($336.07), quarter estimates are 2 up / 5 down, and the cited drivers are thin, so the gap can fill quickly if the tech bounce fades. With IV rank at 54 the income tier sells puts below the gap and the directional tiers are call spreads. Invalid on a close below $275 (Friday's pre-gap close, $274.96). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $270P / buy $265P (mids 2.55 − 1.82) · Dec 18 '26 · credit $0.73 · capital ~$427 · max profit ~$73 · BE $269.27 · R:R 1:0.17 · POP ~84% · exit +50% (buy back ~$0.36) / stop on a close below $275; close by Dec 11 (7 days to expiry) — income tier: short strike at ~1.00σ (Δ −0.16), below Friday's pre-gap close ($274.96); profits if Monday's gap holds" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $300C / sell $320C (mids 13.05 − 5.98) · Jan 15 '27 · debit $7.07 · capital ~$707 · max profit ~$1,293 · BE $307.07 · R:R 1:1.83 · POP ~35% · exit +75–100% (~$12.37–14.14) / stop −50% (~$3.54) or a close below $275 — at-the-money long (Δ +0.49), short leg at ~0.68σ, just above the 50-day ($315.71); January gives time past the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $305C / sell $325C (mids 6.18 − 1.67) · Dec 18 '26 · debit $4.51 · capital ~$451 · max profit ~$1,549 · BE $309.51 · R:R 1:3.43 · POP ~27% · exit +75–100% (~$7.89–9.02) / stop −50% (~$2.25) or a close below $275 — OTM long (Δ +0.37) for a fast follow-through above the 20-day high ($304.97); a spread, not a long call, because IV rank is 54" },
    ] },
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 5, spot: "$81.51 (Mon Nov 30 close, +0.30%; after-hours $81.15 at 8:00 pm ET; pre-mkt n/a at ~2 am ET, 10-yr ~4.98% early Dec 1) [Nasdaq API / OptionCharts, which shows $81.52]", sentiment: "Bearish",
    catalyst: "JOLTS and ISM manufacturing TODAY 10:00 am ET (JOLTS CONFIRMED) · ISM services Dec 3 · November jobs Fri Dec 4, 8:30 am ET (CONFIRMED; cons. +90k) · 3-yr, 10-yr and 30-yr auctions Dec 7, 8 and 10 (CONFIRMED) · FOMC Wed Dec 9, 2:00 pm ET (CONFIRMED; +25 bp priced ~91–97%) · CPI Thu Dec 10 (CONFIRMED) · PPI Dec 15 (CONFIRMED) · monthly distribution: last ex-date Nov 2 (Nasdaq); the December ex-dates are EST. (not listed); no short leg is in the money",
    iv: "IV ~11.6% (Jan 15 ATM; 85C 13.0%, 78P 11.6%) · IVR 36, IV percentile 66 · no earnings (ETF); FOMC and CPI are the binaries, implied move n/a · 1σ to Jan 15 ±$3.32 (±4.1%)", liq: "A — 20d avg ~700k contracts/day (Mon 535k, P/C 0.25), 20d avg ~39.5M shares/day; OI 128,209 / 277,311 on the Jan 85C/88C, 23,977 / 31,027 on the Jan 81P/78P, 119,883 on the Jan 80P; every leg $0.02–0.04 wide (the $0.12 88C is $0.02 wide, 17% of mid, at the minimum tick) [OptionCharts, Nov 30 close; Nasdaq API]",
    thesis: "CARRIED, same strikes re-priced (then $81.27, now $81.51, +0.3%: flat). The case is re-validated by Monday's Chicago PMI (57.4 vs 55.7, prices paid the highest since December 2021), a 10-year at 4.95–4.98%, a dollar index near a two-year high and a Fed that hikes on Dec 9 with three more priced, while the Treasury sells 3-, 10- and 30-year paper around the meeting. TLT is under its 200-day ($83.96). Risk: it is still above its 50-day ($80.13, RSI 55) and flat on the month; the Cleveland Fed nowcast has headline CPI at 0.00% for November; payrolls consensus is only +90k; and any risk-off turn in equities would bid bonds. Invalid on a close above $82.50 (above the Nov 25 close, $82.24). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $85C / buy $88C (mids 0.30 − 0.12) · Jan 15 '27 · credit $0.18 · capital ~$282 · max profit ~$18 · BE $85.18 · R:R 1:0.06 · POP ~84% · exit +50% (buy back ~$0.09) / stop on a close above $82.50; close by Jan 8 (7 days to expiry) — income tier: short strike at ~1.05σ (Δ +0.16), above the 200-day ($83.96); small credit because IV is only ~12%" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $81P / sell $78P (mids 1.30 − 0.31) · Jan 15 '27 · debit $0.99 · capital ~$99 · max profit ~$201 · BE $80.01 · R:R 1:2.03 · POP ~33% · exit +75–100% (~$1.73–1.98) / stop −50% (~$0.49) or a close above $82.50 — at-the-money long (Δ −0.48), short leg at ~1.06σ; spans payrolls, the auctions, the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Long Put (OTM)", text: "Buy $80P (mid 0.84) · Jan 15 '27 · debit $0.84 · capital ~$84 · max profit ~$7,916 (to zero) · BE $79.16 · R:R n/a (uncapped) · POP ~24% · exit +75–100% (~$1.47–1.68) / stop −50% (~$0.42) or a close above $82.50; close by Jan 5 (10 days to expiry) — a long put is allowed because IV rank is 36 (Δ −0.36, 45 days); pays on a break of the 50-day ($80.13)" },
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
// today line sits on the boundary between Dec 1 and Dec 2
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Tuesday, Dec 1 2026 — built ~2:15 am ET, before pre-market opens (futures: S&P +0.15%, Nasdaq-100 +0.18%); stock and option quotes = Mon Nov 30 close</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 1)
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
