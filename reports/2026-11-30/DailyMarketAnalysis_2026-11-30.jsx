import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Monday, November 30, 2026 — trading-day edition, built ~2:00 am ET, before the 4:00 am pre-market session opens.
 * Stock and option quotes = Fri Nov 27 close (half day, 1:00 pm ET): closes from Yahoo chart data cross-checked with StockAnalysis;
 * option bid/ask, OI, volume, IV and delta from OptionCharts (Nov 27 session). No pre-market stock quotes existed at build time;
 * the overnight read is index futures at 1:42 am ET (S&P +0.84%, Nasdaq-100 +1.45%). Re-price every idea at the open.
 * Window: last 3 days (Nov 27) → coming 2 weeks (Dec 14).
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

// 18-day axis: Nov 27 .. Dec 14 (last 3 days → coming 2 weeks). Today = index 3 (Nov 30).
const DAYS = [
  { idx: 0, date: "Nov 27", dow: "Fri" },
  { idx: 1, date: "Nov 28", dow: "Sat" },
  { idx: 2, date: "Nov 29", dow: "Sun" },
  { idx: 3, date: "Nov 30", dow: "Mon" }, // TODAY
  { idx: 4, date: "Dec 1", dow: "Tue" },
  { idx: 5, date: "Dec 2", dow: "Wed" },
  { idx: 6, date: "Dec 3", dow: "Thu" },
  { idx: 7, date: "Dec 4", dow: "Fri" },
  { idx: 8, date: "Dec 5", dow: "Sat" },
  { idx: 9, date: "Dec 6", dow: "Sun" },
  { idx: 10, date: "Dec 7", dow: "Mon" },
  { idx: 11, date: "Dec 8", dow: "Tue" },
  { idx: 12, date: "Dec 9", dow: "Wed" },
  { idx: 13, date: "Dec 10", dow: "Thu" },
  { idx: 14, date: "Dec 11", dow: "Fri" },
  { idx: 15, date: "Dec 12", dow: "Sat" },
  { idx: 16, date: "Dec 13", dow: "Sun" },
  { idx: 17, date: "Dec 14", dow: "Mon" },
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
  // ---- TECHNOLOGY / SOFTWARE / SEMIS ----
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Nov 27 (half day): chips lead the relief rally. Nasdaq-100 +2.61% to 26,726.39 (+6.8% vs Nov 20, −9.9% in a month); QQQ $650.99, SMH $440.06, MU $646.95. Sector SPDRs over the holiday week: XLK +7.5%, yet XLK is still −15.5% in a month, the worst sector [Yahoo chart; StockAnalysis]", tickers: "QQQ · SMH · MU",
    rec: "HOLD, do not chase: QQQ is 7.8% below its 50-day (~$705.76) and 4.8% under its 200-day (~$683.67) with RSI 44; a close above the 200-day would confirm the turn." },
  { id: "t2", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Nov 27: the mega-cap laggards. NVDA +0.80% to $150.49, MSFT +0.6% to $492.85 and GOOGL +0.68% to $274.96 on a day the Nasdaq-100 rose 2.6%. Nvidia's AA rating has been on S&P CreditWatch Negative since Nov 25 and Moody's cut its outlook to stable on Nov 18; no Fitch action found [Yahoo chart; StockAnalysis; TechCrunch; CNBC]", tickers: "NVDA · MSFT · GOOGL",
    rec: "SELL rallies in NVDA only while it holds below $166; GOOGL's bearish play is closed (no dated catalyst and a squeeze tape), see Top Option Plays." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Sun Nov 29: Washington turns up the heat before the testimony. NEC Director Hassett told CNN export controls would be \"tightened up\" if chips reached China; Sen. Ricketts said Huang \"has no credibility\"; a Bloomberg headline reads \"US Floats Tighter Chip Curbs Ahead of Testimony\" (body not retrieved). CNBC reports sellers are refusing Nvidia chips to neoclouds that rent capacity to Chinese firms under the Nov 19 remote-access rule. No US trading since [The National; Bloomberg headline; CNBC]", tickers: "NVDA · SMCI · DELL",
    rec: "WATCH: supports the bearish NVDA play, but the first market reaction (Asia chips, Nasdaq futures) was up; do not add before the open confirms." },
  { id: "t4", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "BULLISH",
    headline: "TODAY Mon Nov 30, Asia session: Kospi back above 5,000 (+3.3% to +4.8% by snapshot), SK Hynix +6.6% to +8.8%, Samsung +3% to +5%, TSMC +5.05%, after Korean authorities agreed to expand the 10.76 trillion won stabilization fund (new size not announced). Nasdaq-100 futures +1.45% at 1:42 am ET [CNBC; Korea Times; Korea JoongAng Daily; Yahoo NQ=F]", tickers: "SMH · MU · NVDA",
    rec: "WATCH: policy support, not earnings, is driving memory; MU is still 27% below its 50-day ($889.00). A gap up is the entry test for the NVDA put spreads, not a reason to chase SMH." },
  { id: "t5", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Mon Nov 30: AWS re:Invent opens in Las Vegas (through Dec 4; developer keynote 10:30 pm ET tonight) and Nvidia GTC Washington DC begins (through Dec 3); both dated by press, company pages not opened this run. Rubrik reports FQ3 after the close, call 5:00 pm ET (CONFIRMED by its Nov 11 IR notice; cons. EPS $0.08, revenue ~$430M) [TradingKey; CNBC; Yahoo calendar]", tickers: "AMZN · NVDA · RBRK",
    rec: "WATCH: AMZN ($254.12) sits just under its 50-day ($255.17); the keynote that matters is Garman's on Tuesday." },
  { id: "t6", ind: "tech", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Dec 1: Jensen Huang's closed-door transcribed interview with the House Foreign Affairs, China Select and Intelligence committees (press-sourced; general counsel Teter on Dec 2). AWS CEO Matt Garman's re:Invent keynote 11:30 am ET. GTC DC: the 2:00 pm ET slot is now an Ian Buck session and Nvidia would not say whether Huang appears. UBS Global Technology and AI Conference (CONFIRMED by IBM and Gen IR pages) [CNBC; Seoul Economic Daily; TradingKey]", tickers: "NVDA · AMZN",
    rec: "WATCH (both ways): leaks from a closed session cut either way; no sourced lean. The NVDA and AMZN ideas are defined-risk and sized for it." },
  { id: "t7", ind: "tech", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Dec 1 AMC: Marvell FQ3, call 1:30 pm PT (CONFIRMED per company release; cons. EPS $1.10, revenue $3.15–3.16B). Last 8 reactions were 4 up / 4 down and estimates are unchanged over 60 days; implied-move estimates conflict (8.3% vs 16.0%). Okta (CONFIRMED; $0.93) and Asana (CONFIRMED) also report; NetApp ($2.61), MongoDB ($1.61), Credo ($1.29), GitLab and Box are calendar-sourced (EST.). CrowdStrike is NOT reporting: it reported Nov 23 with its Zscaler deal [Zacks; earnings-watcher; TipRanks; Business Wire]", tickers: "MRVL · OKTA · MDB",
    rec: "WATCH: no directional signal on Marvell after a −42% month; expect a large move either way. A bear put spread fits only on a break of last week's low." },
  { id: "t8", ind: "tech", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 2 AMC: Salesforce FQ3, call 5:00 pm ET (CONFIRMED on investor.salesforce.com; cons. EPS $3.43–3.45, revenue $11.46B; implied move ~10–12%) and Snowflake FQ3, call 5:00 pm ET (CONFIRMED by company release; EPS $0.60, revenue $1.65B; implied ±14.6%). CRM reactions 3 up / 2 down in the last 5; SNOW 4 up / 1 down. NVDA goes ex-dividend [Salesforce IR; Zacks; earnings-watcher; StockAnalysis]", tickers: "CRM · SNOW",
    rec: "WATCH: fewer than six sourced reactions each, and peers Workday and Autodesk fell on their prints, so no lean. CRM closed $198.21." },
  { id: "t9", ind: "tech", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 3, 10:00 am ET: Senate Banking hearing \"Protecting America's AI Advantage: Oversight of U.S. Export Controls\", Dirksen 106 (CONFIRMED on banking.senate.gov; CNBC says Huang is the sole witness). After the close: DocuSign (cons. EPS $1.18), Samsara ($0.19), SentinelOne, Guidewire, UiPath (EST., calendar-sourced) [banking.senate.gov; CNBC; TipRanks]", tickers: "NVDA · DOCU · IOT",
    rec: "WATCH: the public half of the testimony. A commitment to tighter controls hits China-adjacent revenue; a quiet hearing invites a squeeze toward $166." },
  { id: "t10", ind: "tech", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: Synopsys FQ4 AMC, call 5:00 pm ET (CONFIRMED by company release); Microsoft annual shareholders meeting 8:30 am PT, virtual (CONFIRMED in the proxy); SpaceX main 180-day lockup expiry (EST.; sources say Dec 8 or Dec 9, up to ~798M shares) [Synopsys release; SEC DEF 14A; search summaries]", tickers: "SNPS · MSFT · SPCX",
    rec: "WATCH: lockup supply now collides with the WSJ's Tesla–SpaceX merger report; no sourced lean on Synopsys." },
  { id: "t11", ind: "tech", dayIdx: 12, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9 AMC: Broadcom FQ4, call 5:00 pm ET (CONFIRMED by its Nov 10 release; cons. EPS $3.82–3.83, revenue ~$34.8–34.9B; guide: AI semis $21.7B, gross margin ~73%). Last 5 reactions 2 up / 3 down; Zacks estimates unchanged in 30 days; implied move ±12.4%. Barclays Global Technology Conference the same day (CONFIRMED by AMD IR); the FOMC decision lands at 2:00 pm ET [Broadcom release; Zacks; earnings-watcher]", tickers: "AVGO",
    rec: "WATCH: no lean. AVGO ($312.34) is 8% below its 50-day ($339.85); the gross-margin guide is the swing factor for NVDA and SMH." },
  { id: "t12", ind: "tech", dayIdx: 12, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "ADBE fell after 6 of its last 8 earnings reports (+1.4%, −6.8%, −7.6%, +2.1%, −0.3%, −5.3%, −13.8%, −13.7%) [earnings-watcher / TipRanks, Nov 30]",
    headline: "Wed Dec 9 AMC: Adobe FQ4 (EST.; a third-party page says Adobe IR lists it; cons. EPS ~$6.32, revenue ~$6.85B; company guide $6.30–6.35). Citi rates it Sell with a $207 target (Nov 4) [TipRanks; Zacks; earnings-watcher]", tickers: "ADBE",
    rec: "WATCH: leans bearish on reaction history alone; EPS has not missed, so a clean AI-monetisation update is the squeeze branch." },
  { id: "t13", ind: "tech", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 10 – Fri Dec 11: Ciena FQ4 Thu BMO, call 8:30 am ET (CONFIRMED on Business Wire). Fri after the close: Nasdaq-100 annual reconstitution announcement (EST. from the 2025 pattern; effective Mon Dec 21; no Nasdaq notice found). December quad witching is Fri Dec 18 [Business Wire; search summaries]", tickers: "CIEN · QQQ",
    rec: "WATCH: Ciena is the optical read on AI capex; index adds and deletes move single names, not QQQ." },
  { id: "t14", ind: "tech", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 14 AMC: Oracle FQ2 (EST.; no company release, calendars show Dec 9, 10 or 14). ORCL closed $107.13, −17.9% in a month and 17% below its 50-day ($129.25), with its CDS at a record last week; last 5 reactions 2 up / 3 down; implied move ±17.6% [StockAnalysis; earnings-watcher; search summaries]", tickers: "ORCL",
    rec: "WATCH: confirm the date before trading it; an unconfirmed binary inside the December expiry is why ORCL was screened out as a bearish play." },
  // ---- ENERGY / COMMODITIES ----
  { id: "e1", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Nov 27: crude fades into OPEC+ while energy stocks rise. Brent January settled $95.44 (+0.88% vs Wed), WTI $83.08 (−0.72%); USO −1.52% to $137.77, XLE +1.26% to $61.67, XOM +1.33% to $160.18, CVX +0.71% to $212.45. Brent and WTI are each down about 20% in November, the first monthly loss since June [Yahoo chart; StockAnalysis; Reuters via mlq.ai]", tickers: "USO · XLE · XOM",
    rec: "HOLD: XLE is below its 50-day ($64.37) and above its 200-day ($59.38); no edge inside that band." },
  { id: "e2", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Nov 27: metals rebound. Gold settled $3,639.60 (+2.94% vs Wed), silver $43.167 (+7.78%), copper $5.517/lb (+3.46%); GLD +2.12% to $334.40, SLV +6.20% to $39.40, GDX +7.16% to $79.18. Overnight Monday: gold $3,682.50, silver $44.465 [Yahoo chart; StockAnalysis]", tickers: "GLD · SLV · GDX",
    rec: "HOLD: GLD is still 9.6% below its 50-day ($369.76) with RSI 37 and a Fed hike priced for Dec 9; a bounce, not a trend change. Bearish GLD was screened out after two losing editions." },
  { id: "e3", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Sat Nov 28 – early Mon Nov 30: Hormuz mine claims, all Iranian-sourced with no UKMTO or owner confirmation: Iran's navy says a tanker hit a mine (Sat); the IRGC says two more did, including a supertanker with over 2M bbl (Sun), and a third was abandoned off Ghanam Island (early Mon). CENTCOM says it struck a mine-laying drone boat and that \"primary transit routes remain clear\"; 109 crossings in 72 hours vs ~138 a day in 2025 [CNBC; Reuters via mlq.ai; Middle East Monitor]", tickers: "USO · XLE",
    rec: "WATCH: unverified supply-risk headlines keep a bid under crude; they are the reason there is no bearish energy play today." },
  { id: "e4", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Sun Nov 29: OPEC+ 42nd ministerial sets no 2027 quotas. The capacity assessment is endorsed as the reference for 2027 baselines, with further talks for some members until end-March; production levels will be set at the next ministerial on June 6, 2027 \"or earlier\"; delegates say Q1 2027 targets are held (the statement lists none). First reaction: WTI $84.50 (+1.71%) and January Brent $96.55 (+1.16%) at 06:42 GMT Monday [opec.org release; CNBC; Yahoo chart]", tickers: "USO · XLE · XOM",
    rec: "HOLD: a rollover with the baseline fight deferred; speculative length had been cut before the meeting, so the squeeze risk is up, against EIA's $86 Brent forecast for 2027." },
  { id: "e5", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "BULLISH",
    headline: "TODAY Mon Nov 30: January Brent expires; the February contract is $92.33 (+1.64% from $90.84) at 06:42 GMT, so generic Brent feeds will show a roll gap, not a 3% drop. Overnight indications: USO +1.47%, XLE +0.34%. Natural gas $3.430 [Yahoo chart; Stocktwits/Yahoo]", tickers: "USO · XLE · BNO",
    rec: "WATCH: quote Brent by contract month this week; USO resistance is $144.68, support $132.28." },
  { id: "e6", ind: "energy", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 2 and Wed Dec 9, 10:30 am ET: EIA weekly petroleum reports (CONFIRMED on eia.gov, no holiday shift). Last report (week to Nov 20): crude +1.1 mb to 418.9 mb, gasoline +1.7 mb, distillate +0.7 mb. API data Tue evenings (EST.). SLB goes ex-dividend Dec 2, OXY Dec 10 [eia.gov; Reuters via BOE Report; StockAnalysis]", tickers: "USO · XLE · SLB",
    rec: "WATCH: no consensus published yet, so no lean; a third straight build would lean on WTI." },
  { id: "e7", ind: "energy", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: EIA Short-Term Energy Outlook (CONFIRMED on eia.gov). The Nov 10 edition has Brent averaging $86 in 2027 and $77 in Q4 2027 [eia.gov/outlooks/steo]", tickers: "USO · XLE · XOM",
    rec: "WATCH: a higher 2027 path after the OPEC+ rollover would help XLE reclaim its 50-day ($64.37)." },
  { id: "e8", ind: "energy", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: IEA Oil Market Report, 10:00 Paris (CONFIRMED per the iea.org event page in search results; direct fetch failed). Baker Hughes rig count (EST., Friday cadence; last count 607 US rigs, unchanged) [iea.org via search; Petroleum News summary]", tickers: "USO · XLE",
    rec: "WATCH: the IEA's 2027 surplus estimate is the read-through for a group that deferred its quota decision to June." },
  // ---- HEALTHCARE / PHARMA / BIOTECH ----
  { id: "h1", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Nov 27: biotech's best week of the year. XBI +1.21% to $158.50 (+13.1% vs Nov 20), XLV +0.28% to $184.20, NVO +8.6% on the week to $41.07, after Sanofi's ~$41B bid for Insmed ($175 a share) and two early FDA approvals [StockAnalysis; BiotechIQ; Stocktwits]", tickers: "XBI · XLV · NVO",
    rec: "HOLD leaders: XLV is 3.7% above its 50-day ($177.69). A bullish XLV play was screened and DROPPED: Friday's Dec 18 quotes were $1–4 wide, far outside the liquidity gate." },
  { id: "h2", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Nov 27: Vertex −5.24% to $534.57 (intraday low $502.90) after the FDA target date for povetacicept in IgA nephropathy moved from Nov 30 to no later than Feb 28, 2027; Citi keeps Buy and calls it not thesis-changing [StockAnalysis; finviz headlines; BiotechIQ]", tickers: "VRTX",
    rec: "HOLD: a three-month delay, not a rejection; the stock held its 50-day ($525.48)." },
  { id: "h3", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Nov 27: UnitedHealth +1.51% to $351.41 (+3.4% on the week from a $319.13 low on Nov 23). Two CMS proposals overhang managed care: the Nov 16 Medicare Advantage audit rule (~$90B over 10 years) and a Star Ratings / auto-enrollment proposal; comments on both are due Jan 19, 2027. Lilly $1,392.38, flat; the FDA is requiring an eye-risk (NAION) warning on GLP-1 drugs [StockAnalysis; BiotechIQ; search summaries]", tickers: "UNH · LLY · HUM",
    rec: "WATCH: UNH is 9% below its 50-day ($386.01) but rose four days after TD Cowen's upgrade; no play in either direction until it picks a side of $370." },
  { id: "h4", ind: "health", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3 AMC: Veeva FQ3, call 5:00 pm ET (CONFIRMED by company release) and Cooper FQ4, call 5:00 pm ET (company announcement via BiopharmaWatch). HealthEquity reports Tue Dec 1 AMC, call 4:30 pm ET (CONFIRMED). Phase 3 retinal data from EyePoint and Ocular Therapeutix expected Dec 3 [finviz; BiopharmaWatch; Stocktwits]", tickers: "VEEV · COO · HQY",
    rec: "WATCH: no revision or reaction-history data retrieved, so no lean on any of the three." },
  { id: "h5", ind: "health", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7: Lilly Innovation Day, 9:00 am – 1:00 pm ET (listed on investor.lilly.com per search; no agenda published); ASH late-breaking abstracts go online at 9:00 am ET; UNH goes ex-dividend. LLY is 8.2% above its 50-day ($1,286.76), RSI 56 [investor.lilly.com via search; hematology.org; StockAnalysis]", tickers: "LLY · UNH",
    rec: "WATCH: pipeline and capital-return detail is the upside branch; no sourced lean, and LLY spreads do not fit the $1,500 cap at liquid strikes." },
  { id: "h6", ind: "health", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12: FDA target date for Vanda's imsidolimab in generalised pustular psoriasis (CONFIRMED by Vanda's Feb 25 release; a Saturday date, so action could come Fri Dec 11). ASH annual meeting Dec 12–15, New Orleans (CONFIRMED on hematology.org); previews flag revumenib, ziftomenib, epcoritamab and anito-cel [Vanda release; hematology.org; OncologyTube]", tickers: "VNDA · ABBV · SNDX",
    rec: "WATCH: a single-outcome binary, so no lean; small-cap chains are too thin for a defined-risk play." },
  // ---- FINANCIALS / RATES / CRYPTO ----
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Nov 27 close (1:00 pm ET): S&P 500 +1.60% to 7,297.49 (+5.6% vs Nov 20, −5.5% in a month); Russell 2000 +1.71% to 2,750.30. VIX 23.81 vs VIX3M 23.82 (VIX was 35.89 on Nov 20), so the curve is flat, no longer inverted. XLF +1.15% to $57.16, JPM +1.96% to $322.96. Breadth for Nov 27 not verified (59.6% of the S&P above the 50-day as of Nov 25) [Yahoo chart; StockAnalysis; StreetStats via search]", tickers: "SPY · IWM · XLF",
    rec: "HOLD: regime NEUTRAL, improving. SPY ($728.32) is 3.8% below its 50-day (~$757.17) and 0.7% under its 200-day (~$733.31); futures imply a test of the 200-day at the open." },
  { id: "f2", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Nov 27: bonds sell off into the equity rally. 10-yr 4.94% (+9 bp vs Nov 25), 2-yr 4.69%, 30-yr 5.33%, 2s10s +25 bp; TLT −1.18% to $81.27; dollar index 104.01. S&P cut France's outlook to negative (A+ affirmed). Bloomberg: a quarter-point hike on Dec 9 is priced and traders are positioned for three more [treasury.gov par curve; Yahoo chart; Bloomberg via swissinfo]", tickers: "TLT · IEF · SPY",
    rec: "SELL rallies in TLT below $82.50: it is under its 200-day (~$84.00) with supply and a hike ahead. See the new bearish TLT play; the flat CPI nowcast is the risk." },
  { id: "f3", ind: "finance", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Sat Nov 28 – Sun Nov 29: crypto still leaking. Spot-Bitcoin ETFs lost $389M on Nov 27 (IBIT −$327.2M), an eighth straight outflow day; Bitcoin ~$58.9K early Sunday, ~$60.0K at 1:52 am ET Monday. IBIT closed $33.86 (RSI 26.5), MSTR $81.62, COIN $107.04 [CryptoBriefing; Yahoo chart; Finviz]", tickers: "IBIT · MSTR · COIN",
    rec: "AVOID: outflows have not stopped, but RSI in the 20s makes a new short a squeeze risk; no crypto play." },
  { id: "f4", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "BULLISH",
    headline: "TODAY Mon Nov 30, 1:42 am ET: S&P 500 futures +0.84% (7,369.75), Nasdaq-100 futures +1.45%, dollar index 104.21, 10-yr ~4.95%. Weekend politics: Spain's right bloc wins a majority (PP 132 seats, PSOE 116, Vox 52 at 99.7% counted; euro −0.2%). Congress returns with no funding deal before the Dec 11 deadline. Chicago PMI 9:45 am ET (EST.; cons. 54.2 vs 55.3); the Fed is in blackout [Yahoo chart; Bloomberg via swissinfo; Catalan News; WTOP; FXEmpire]", tickers: "SPY · QQQ · EWP",
    rec: "WATCH: a second strong open after the best week since 2023 per Bloomberg; bearish index hedges have lost in the last three editions, so today's bear ideas are single-name and rates only." },
  { id: "f5", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 1, 10:00 am ET: October JOLTS (CONFIRMED on bls.gov; cons. 7.49M vs 7.52M), ISM manufacturing (date CONFIRMED on the ISM calendar; cons. 54.8–55.2 vs 55.5; prices paid 71.1 vs 75.2), construction spending (CONFIRMED; cons. +0.8%). Fed Vice Chair Bowman testifies to House Financial Services (CONFIRMED on federalreserve.gov) [bls.gov; census.gov; federalreserve.gov; FXEmpire]", tickers: "TLT · XLI · SPY",
    rec: "WATCH: a prices-paid reading back above 75 hurts TLT; a weak headline supports it. No published signal either way." },
  { id: "f6", ind: "finance", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 2: ADP November employment, 8:15 am ET (EST.; cons. 80K vs 86K). Scotiabank Q4 (CONFIRMED on its schedule page per search; cons. C$1.54) and Bank of Montreal (EST.) [FXEmpire; search summaries]", tickers: "TLT · BNS · BMO",
    rec: "WATCH: a weak ADP sets up a soft payrolls print on Friday, the main risk to the bearish TLT idea." },
  { id: "f7", ind: "finance", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3: jobless claims 8:30 am ET (cons. 188K per FXEmpire; another calendar had 198K), ISM services 10:00 (CONFIRMED on the ISM calendar; cons. 54.6 vs 54.5), factory orders (CONFIRMED; cons. +0.4%). Royal Bank (CONFIRMED by company release, call 8:30 am) and TD (CONFIRMED on TD IR) report. Treasury announces the 3-yr, 10-yr and 30-yr auction sizes (CONFIRMED) [census.gov; RBC release; Treasury tentative schedule; FXEmpire]", tickers: "SPY · XLF · RY",
    rec: "WATCH: XLF ($57.16) is the one cyclical sector above both averages, but its option quotes were 10–20% wide on Friday, so it failed the liquidity gate as a bullish play." },
  { id: "f8", ind: "finance", dayIdx: 7, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Dec 4, 8:30 am ET: November jobs report (CONFIRMED on bls.gov). Consensus payrolls +80K to +92K by source vs +165K prior; unemployment 4.1%; hourly earnings +0.3% vs +0.4%. UMich preliminary sentiment 10:00 (CONFIRMED; cons. 53.1 vs 51.5). S&P quarterly rebalance announcement after the close (EST. by convention; effective Dec 21) [bls.gov; FXEmpire; umich.edu]", tickers: "TLT · SPY · IWM",
    rec: "WATCH (both ways): the only sourced reaction is October's (SPY +0.31%, TLT −0.01% on a big beat), far short of the six needed for a lean. A miss lifts TLT toward $82.50, the bear play's stop." },
  { id: "f9", ind: "finance", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7 – Tue Dec 8: 3-yr note auction Dec 7 and 10-yr reopening Dec 8 (CONFIRMED on Treasury's schedule); consumer credit Dec 7, 3:00 pm (CONFIRMED); trade balance and revised Q3 productivity Dec 8, 8:30 am (CONFIRMED on bea.gov and bls.gov); FOMC day one [Treasury tentative schedule; federalreserve.gov; bea.gov; bls.gov]", tickers: "TLT · IEF",
    rec: "WATCH: duration supply the day before a hike is a test for the long end; a 10-yr tail would pressure TLT." },
  { id: "f10", ind: "finance", dayIdx: 12, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9, 2:00 pm ET: FOMC decision and projections, press conference 2:30 (CONFIRMED on federalreserve.gov). A +25 bp hike to 4.00–4.25% is priced at ~98.6% (CME-implied, tracker), 93.5–94% on Kalshi and 95.5% on Polymarket; core PCE ran 3.3% y/y in October (secondary source) [federalreserve.gov; predictionmarketspicks tracker; Kalshi via search]", tickers: "TLT · SPY · KRE",
    rec: "WATCH: the hike is consensus, so the dots and the January signal are the surprise; a hawkish path hits TLT and QQQ, a hold would rally everything. No lean." },
  { id: "f11", ind: "finance", dayIdx: 13, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 10, 8:30 am ET: November CPI (CONFIRMED on bls.gov; no consensus published yet). Cleveland Fed nowcast (updated Nov 27): headline −0.00% m/m and 3.79% y/y, core +0.21% m/m and 2.87% y/y. Also jobless claims and the 30-yr reopening auction (CONFIRMED) [bls.gov; clevelandfed.org; Treasury tentative schedule]", tickers: "TLT · SPY · QQQ",
    rec: "WATCH: the nowcast points to a flat headline on lower energy, the strongest argument against the bearish TLT play; with no consensus to compare, no lean." },
  { id: "f12", ind: "finance", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: federal funding lapses at midnight unless extended (press-sourced; no .gov page retrieved). Both leaders want a short stopgap; prediction markets price a shutdown at ~25–27% (down from 43.8% on Nov 14). PPI is Tue Dec 15 and retail sales Wed Dec 16 (CONFIRMED on bls.gov and census.gov) [WTOP; Kalshi and Polymarket via search; bls.gov]", tickers: "SPY · IWM",
    rec: "WATCH: shutdown headlines add volatility into the Dec 18 expiry; close the December credit spreads by Dec 11." },
  // ---- CONSUMER / RETAIL ----
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Nov 27: record Black Friday, final tally. Adobe: $13.1B online, +11.1% y/y, vs a $12.9B (+9.2%) forecast; Thanksgiving $7.1B (+10.4%). Mastercard SpendingPulse: retail ex-autos +5.8%, in-store +3.8% (strongest since 2022). Salesforce: US online $19.1B. Sensormatic store traffic −4.2%. AMZN +4.0% to $254.12, WMT +0.9% to $133.13, XRT +1.1% to $90.69, TGT −0.1% [Reuters via US News; AP; StockAnalysis]", tickers: "AMZN · WMT · XRT",
    rec: "BUY dips in the winners: dollars beat forecast online and in store; it supports the WMT and AMZN ideas. Guidance raises, not beats, were what got rewarded this season (DLTR +11.2%, WMT −1.0%)." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Sun Nov 29: the WSJ reports SpaceX and Tesla could reach an all-stock merger agreement by year-end or shortly after (combined value ~$3.4T; exchange ratio unresolved; Musk has said approval needs 50% of outstanding Tesla shares). Polymarket odds of an announcement by Dec 31 rose from 35.5% to 48.5% (single source). TSLA closed Friday at $400.00, +5.22% on the day and +15.7% on the week; no trading since the report [WSJ via Cointelegraph and Benzinga; StockAnalysis]", tickers: "TSLA · SPCX",
    rec: "WATCH (both ways): acquirer-or-target is unresolved and the stock is already +15.7% on the week; analysts say holders need a 20–33% premium. No play: the binary is undated and IV will gap." },
  { id: "c3", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Mon Nov 30: Cyber Monday. Adobe forecasts $15.1B online (+6.2%) and $47.5B for Cyber Week (+7.4%); Saturday and Sunday actuals are not published yet (forecasts $6.1B and $6.4B). NRF's pre-weekend survey had 182.7M planned shoppers vs 186.9M last year [Adobe via Reuters; NRF]", tickers: "AMZN · WMT · SHOP",
    rec: "WATCH: Friday's beat puts the five-day total ahead of pace, but AMZN's own quarter estimates are falling (11 up / 25 down in 30 days), so the signals disagree." },
  { id: "c4", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 1: November auto sales. Cox forecasts a 15.8M annual rate (October 15.5M) on ~1.20M units, about −7% y/y; J.D. Power/GlobalData has 15.7M. Adobe's Cyber Monday tally is expected in the morning (EST. from pattern). NKE and MCD go ex-dividend [Cox Automotive; J.D. Power; StockAnalysis]", tickers: "GM · F · AMZN",
    rec: "WATCH: GM ($85.20) is above both averages; Ford is 6.4% below its 200-day. A Cyber Monday tally above $15.1B is the upside branch for the AMZN call spreads." },
  { id: "c5", ind: "consumer", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 2 BMO: Macy's Q3 (date per StockTitan and MarketChameleon; IR page not opened; cons. EPS −$0.17, revenue $4.68B; company guide −$0.19 to −$0.23) and Signet (EST., secondary calendars). Costco's November sales release is the same day (CONFIRMED on Costco IR). Macy's reactions 3 up / 5 down; short interest 13.3% of float [StockTitan; TipRanks; Costco IR]", tickers: "M · SIG · COST",
    rec: "WATCH: no clear signal on Macy's this run (revision data unavailable), so yesterday's bullish lean is withdrawn; heavy short interest cuts both ways." },
  { id: "c6", ind: "consumer", dayIdx: 5, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "Quarter EPS revised 20 up / 1 down in 30 days ($1.14 → $1.22) [Yahoo]; up after 6 of last 8 reports [TipRanks]; peer DLTR +11.2% on Nov 24. Held at conf 1 because 10-session drift is −13%",
    headline: "Wed Dec 2 AMC: Five Below Q3, call 4:15 pm ET (CONFIRMED per StockTitan; cons. EPS $1.17–1.22 by source, revenue $1.25B) and American Eagle, call 4:30 pm ET (CONFIRMED on AEO IR) [StockTitan; Yahoo; AEO IR]", tickers: "FIVE · AEO",
    rec: "WATCH: leans bullish at LOW confidence: revisions and history agree, but the stock is −13% in ten sessions with RSI 38, so the tape disagrees. Section 301 tariff proposals are the downside branch." },
  { id: "c7", ind: "consumer", dayIdx: 6, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "DG EPS revised 1 up / 0 down (quarter) and 2 / 0 (year) in 30 days [Yahoo]; Piper Sandler upgrade to Buy, target $170 (Nov 23); dollar-store peer DLTR raised guidance and rose 11.2% (Nov 24)",
    headline: "Thu Dec 3 BMO: Dollar General Q3, call 9:00 am ET (CONFIRMED per StockTitan; cons. EPS $1.41, revenue $11.14B) and Kroger Q3, call 8:00 am ET (CONFIRMED; $1.16, $34.58B; its revisions are 3 up / 3 down). PVH (CONFIRMED by company release; ~$2.62), Hormel and Brown-Forman (CONFIRMED) also report. DG closed $138.84, +9.4% in a month [StockTitan; Yahoo; StockAnalysis]", tickers: "DG · KR · PVH",
    rec: "WATCH: leans bullish on revisions and the peer read; reaction history is only 5 up / 3 down and the one-month run raises the bar." },
  { id: "c8", ind: "consumer", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3 AMC: Ulta Beauty Q3, call 4:30 pm ET (CONFIRMED per StockTitan; cons. EPS $5.64–5.65, revenue ~$3.0B). Estimates are rising (quarter 1 up / 0 down; two target raises last week) but the last three reports were all followed by declines (−4.2%, −4.8%, −14.2%). ULTA closed $642.50 [StockTitan; Yahoo; TipRanks]", tickers: "ULTA",
    rec: "WATCH: rising estimates against three straight sell-the-news reactions; the signals conflict, so yesterday's bullish lean is withdrawn." },
  { id: "c9", ind: "consumer", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 3, 3:00 pm CT: Tesla annual shareholder meeting, Giga Texas and virtual (CONFIRMED by the proxy): three directors (Musk, Denholm, Straubel) and three board proposals; no merger vote is on the agenda [SEC DEF 14A]", tickers: "TSLA",
    rec: "WATCH: the first public stage after the WSJ merger report; any comment on terms is a binary for a stock at $400 with estimates split (year 12 up / 16 down). No lean." },
  { id: "c10", ind: "consumer", dayIdx: 11, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "Quarter EPS revised 2 up / 10 down in 30 days [Yahoo]; AZO fell after 6 of its last 8 reports, including −9.0% and −6.3% [TipRanks]",
    headline: "Tue Dec 8 BMO: AutoZone FQ1, call 10:00 am ET (CONFIRMED on AutoZone IR; cons. EPS $35.42 on Yahoo vs $36.06 on Barchart, revenue $4.95B). The stock is 9.9% above its 50-day with RSI 67. Toll Brothers reports Mon Dec 7 AMC (CONFIRMED; cons. EPS $4.87–4.89) [AutoZone IR; Yahoo; TipRanks; GlobeNewswire]", tickers: "AZO · TOL",
    rec: "WATCH: leans bearish with two agreeing signals into an extended stock; the share price (above $3,000) makes defined-risk spreads too costly for the $1,500 cap." },
  { id: "c11", ind: "consumer", dayIdx: 11, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "Quarter EPS revisions 0 up / 14 down in 30 days and a company guide ($0.93–0.98) below the $1.01–1.04 consensus [Yahoo]; reaction history 3 up / 5 down, short of the 70% test [TipRanks]",
    headline: "Tue Dec 8 AMC: Lululemon Q3, call 4:30 pm ET (per two secondary reports of a Nov 24 company announcement; MarketBeat shows Dec 10, so EST.). Cons. EPS $1.01–1.04, revenue $2.31B, against a company guide of $0.93–0.98. Short interest 12.9% of float; BMO rates it Sell at $70. LULU closed $108.01 [ScanX; Yahoo; StockAnalysis]", tickers: "LULU",
    rec: "WATCH: leans bearish on estimates; with 12.9% of the float short and a low bar, a beat squeezes hard (two December reports rose 10–16%)." },
  { id: "c12", ind: "consumer", dayIdx: 13, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "COST EPS revised 5 up / 1 down (quarter) and 7 up / 1 down (year) in 30 days [Yahoo]",
    headline: "Thu Dec 10 AMC: Costco FQ1, call 2:00 pm PT (CONFIRMED on Costco IR; cons. EPS $4.92, revenue $74.5B). COST closed $1,097.81, 9.6% above its 50-day ($1,002.07), with the average target ($1,084) below the price. Walmart goes ex-dividend Fri Dec 11 [Costco IR; Yahoo; StockAnalysis]", tickers: "COST · WMT",
    rec: "WATCH: leans bullish on rising estimates; reaction history is even (4 up / 3 down) and the stock is extended, so a beat may move it little." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "NVDA", name: "NVIDIA", rank: 1, spot: "$150.49 (Fri Nov 27 close, +0.80%; pre-mkt n/a at ~2 am ET, Nasdaq-100 futures +1.45%) [Yahoo chart / StockAnalysis]", sentiment: "Bearish",
    catalyst: "Huang's closed-door House interview Tue Dec 1 (press reports), general counsel Dec 2, Senate Banking export-controls hearing Thu Dec 3, 10:00 am ET (CONFIRMED on banking.senate.gov) · GTC DC Dec 1: the keynote slot is now an Ian Buck session · Hassett (Nov 29): controls would be \"tightened up\" · S&P CreditWatch Negative since Nov 25 · MRVL Dec 1 AMC and AVGO Dec 9 AMC read-throughs (CONFIRMED) · FOMC Dec 9 · ex-dividend Dec 2 (the short calls are 20% OTM) · next earnings date n/a (last Nov 17)",
    iv: "IV ~70% (Dec 18 ATM; 180C 68%, 130P 77%) · IVR 72, IV percentile 98 · no earnings before expiry; the testimony is the binary, 7-day expected move ±$17.65 (±11.7%) · 1σ to Dec 18 ±$23.4 (±15.5%)", liq: "A — 20d avg ~5.55M contracts/day (Fri half day 1.92M, P/C 0.55), 20d avg ~356M shares/day; OI 59,510 / 79,501 on the Dec 180C/190C, 43,073 / 33,016 on the Dec 150P/130P, 24,816 on the Dec 145P; legs 0.5–3.3% wide, ≤$0.06 on the options under $2.50 [OptionCharts, Nov 27 close; StockAnalysis]",
    thesis: "CARRIED, same strikes: no US session has traded since Sunday's edition, so the marks are unchanged. Re-validated on weekend news: Hassett said controls would be tightened, sellers are refusing chips to neoclouds serving Chinese firms, S&P's CreditWatch runs, and Huang faces the House on Dec 1 and the Senate on Dec 3 without a GTC keynote. The stock is 26% below its 50-day ($202.28) and 200-day ($202.68), −31% in a month, RSI 38, and lagged Friday's chip rally (+0.8% vs Nasdaq-100 +2.6%). Risk: Asian chips rose 3–9% overnight and Nasdaq futures are +1.45%, so it will likely open higher (premiums below are Friday's; re-price, and skip the entry on an open above $160); forward P/E is ~10, the average target is $242 and a quiet hearing could squeeze it. Invalid on a close above $166. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $180C / buy $190C (mids 1.820 − 0.975) · Dec 18 '26 · credit $0.85 · capital ~$915 · max profit ~$85 · BE $180.84 · R:R 1:0.09 · POP ~85% · exit +50% (buy back ~$0.42) / stop on a close above $166; close by Dec 11 (7 days to expiry) — income tier: short strike at ~1.26σ (Δ +0.15), above the Nov 23 close ($165.05); harvests ~68% IV with IV rank 72. The strikes are 20–26% from spot because 1σ is ~15.5%" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $150P / sell $130P (mids 9.775 − 3.100) · Dec 18 '26 · debit $6.68 · capital ~$668 · max profit ~$1,332 · BE $143.32 · R:R 1:2.00 · POP ~41% · exit +75–100% (~$11.68–13.35) / stop −50% (~$3.34) or a close above $166 — at-the-money long (Δ −0.46), short leg at ~0.88σ, above the Nov 20 close ($125.53); spans the House interview, the Senate hearing and the FOMC" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $145P / sell $130P (mids 7.525 − 3.100) · Dec 18 '26 · debit $4.43 · capital ~$443 · max profit ~$1,058 · BE $140.57 · R:R 1:2.39 · POP ~36% · exit +75–100% (~$7.74–8.85) / stop −50% (~$2.21) or a close above $166 — pays on a break of last week's low near $141 (level from Sunday's edition, not re-verified) (long Δ −0.38); a spread, not a long put, because IV rank is 72" },
    ] },
  { ticker: "WMT", name: "Walmart", rank: 2, spot: "$133.13 (Fri Nov 27 close, +0.90%; pre-mkt n/a at ~2 am ET, S&P futures +0.84%) [Yahoo chart / StockAnalysis]", sentiment: "Bullish",
    catalyst: "Cyber Monday today (Adobe forecast $15.1B, +6.2%) after a record Black Friday ($13.1B online, +11.1% vs a +9.2% forecast; Mastercard in-store +3.8%) · Dollar General Dec 3 BMO and Costco Dec 10 AMC read-throughs (CONFIRMED) · jobs Dec 4, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · ex-dividend Dec 11 (StockAnalysis): matters only for an in-the-money short call · next earnings date n/a (last Nov 19)",
    iv: "IV ~23% (Jan 15 ATM; 130C 25%, 140C 23%, 120P 27%) · IVR 22, IV percentile 23 · no earnings before expiry · 7-day expected move ±$4.27 (±3.2%) · 1σ to Jan 15 ±$10.9 (±8.2%)", liq: "A — 20d avg ~140k contracts/day (Fri half day 49k, P/C 0.99), 20d avg ~24.7M shares/day; OI 20,176 / 12,911 on the Jan 130C/140C, 11,711 / 17,547 on the Jan 120P/115P; calls 4.5–7.1% wide, puts $0.06 wide (options under $2.50) [OptionCharts, Nov 27 close; StockAnalysis]",
    thesis: "CARRIED and re-structured (no session has traded since Sunday). Walmart is the defensive leader: +11.6% in a month against SPY's −5.4%, 12% above its 50-day ($118.56) and 200-day ($119.05), and at a closing high for the window. The holiday data re-validates it: Adobe's Black Friday tally beat forecast and Mastercard shows the strongest in-store dollars since 2022; quarter estimates are 2 up / 0 down, five brokers reiterated Buy with $140–160 targets since Nov 20, and staples lead the one-month sector table (XLP +6.4%). With IV rank at 22 the tiers now use a put credit spread below $126 support for income and a long call for the breakout. Risk: RSI 72 is extended, the average target ($136.80) is 2.8% away, the stock fell 1.0% on its own earnings, and a rotation back into tech pulls money from defensives. Invalid below $126 (the Nov 19 close, $126.04). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $120P / buy $115P (mids 0.860 − 0.480) · Jan 15 '27 · credit $0.38 · capital ~$462 · max profit ~$38 · BE $119.62 · R:R 1:0.08 · POP ~87% · exit +50% (buy back ~$0.19) / stop on a close below $126; close by Jan 8 (7 days to expiry) — income tier: short strike at ~1.21σ (Δ −0.13), just above the 50- and 200-day ($118.56 / $119.05); profits if WMT simply holds $120" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $130C / sell $140C (mids 6.650 − 1.980) · Jan 15 '27 · debit $4.67 · capital ~$467 · max profit ~$533 · BE $134.67 · R:R 1:1.14 · POP ~43% · exit +75–100% (~$8.17–9.34) / stop −50% (~$2.33) or a close below $126 — near-the-money long (Δ +0.63), short leg at ~0.63σ, above the $136.80 average target; close or roll before the Dec 11 ex-dividend date if the short $140 call is in the money" },
      { profile: "Aggressive", strategy: "Long Call (OTM)", text: "Buy $140C (mid 1.980) · Jan 15 '27 · debit $1.98 · capital ~$198 · max profit open-ended · BE $141.98 · R:R n/a (uncapped) · POP ~20% · exit +75–100% (~$3.46–3.96) / stop −50% (~$0.99) or a close below $126; close by Jan 5 (10 days to expiry) — a long call is allowed because IV rank is 22 (Δ +0.30, 46 days); a continuation bet through the highs" },
    ] },
  { ticker: "AAPL", name: "Apple", rank: 3, spot: "$358.54 (Fri Nov 27 close, +0.83%; pre-mkt n/a at ~2 am ET, Nasdaq-100 futures +1.45%) [Yahoo chart / StockAnalysis]", sentiment: "Bullish",
    catalyst: "No scheduled company event in the window · Cyber Monday today; Mastercard has Black Friday electronics sales up nearly 8% · jobs Dec 4, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · Nasdaq-100 reconstitution announcement ~Dec 11 (EST.) · last ex-dividend Nov 12, none found before Jan 15 · next earnings date n/a (last Nov 2)",
    iv: "IV ~23.5% (Dec 18 ATM; 335P 29%), ~22.5% (Jan 15 ATM; 375C 21%) · IVR 30, IV percentile 12 · no earnings before expiry · 1σ to Dec 18 ±$18.7 (±5.2%), to Jan 15 ±$28.6 (±8.0%)", liq: "A — 20d avg ~1.25M contracts/day (Fri half day 579k, P/C 0.82), 20d avg ~50.5M shares/day; OI 13,985 / 19,131 on the Dec 335P/325P, 67,876 / 96,335 on the Jan 360C/380C, 20,450 on the Jan 375C; legs 6.0–8.2% wide, ≤$0.11 on the options under $2.50 [OptionCharts, Nov 27 close; StockAnalysis]",
    thesis: "CARRIED (no session has traded since Sunday), with the aggressive tier changed to a long call. Apple is the relative-strength name inside a broken tech tape: +3.3% in a month while QQQ fell 9.7%, above its 50-day ($343.48) and 200-day ($304.82), RSI 60, within 1% of last week's high ($359.50). It carries none of the AI-debt or export-control overhangs driving NVDA, and its options are cheap (IV rank 30, IV percentile 12), which is why XLV and XLF, the other bullish candidates, lost out: both failed the liquidity gate on Friday's quotes. Risk: there is no dated catalyst; the average target ($345.63) is below the price; forward P/E is ~38; Section 301 names China; and it lagged Friday (+0.8% vs QQQ +2.7%), so it can be a funding source if beaten-down tech keeps bouncing. Invalid below $342 (the Nov 20 low area and the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $335P / buy $325P (mids 1.845 − 1.115) · Dec 18 '26 · credit $0.73 · capital ~$927 · max profit ~$73 · BE $334.27 · R:R 1:0.08 · POP ~86% · exit +50% (buy back ~$0.36) / stop on a close below $342; close by Dec 11 (7 days to expiry) — income tier: short strike at ~1.26σ (Δ −0.14), below the 50-day ($343.48); profits if AAPL simply holds $335 for three weeks" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $360C / sell $380C (mids 11.975 − 3.650) · Jan 15 '27 · debit $8.32 · capital ~$832 · max profit ~$1,168 · BE $368.32 · R:R 1:1.40 · POP ~35% · exit +75–100% (~$14.57–16.65) / stop −50% (~$4.16) or a close below $342 — at-the-money long (Δ +0.52), short leg at ~0.75σ; January gives time past the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Long Call (OTM)", text: "Buy $375C (mid 5.175) · Jan 15 '27 · debit $5.17 · capital ~$518 · max profit open-ended · BE $380.18 · R:R n/a (uncapped) · POP ~22% · exit +75–100% (~$9.06–10.35) / stop −50% (~$2.59) or a close below $342; close by Jan 5 (10 days to expiry) — a long call is allowed because IV rank is 30 (Δ +0.31, 46 days); a breakout bet through $360" },
    ] },
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 4, spot: "$81.27 (Fri Nov 27 close, −1.18%; pre-mkt n/a at ~2 am ET, 10-yr ~4.95% in Asia) [Yahoo chart / StockAnalysis]", sentiment: "Bearish",
    catalyst: "JOLTS and ISM manufacturing Tue Dec 1 (CONFIRMED) · ISM services Dec 3 · November jobs Fri Dec 4, 8:30 am ET (CONFIRMED; cons. +80K to +92K) · 3-yr, 10-yr and 30-yr auctions Dec 7, 8 and 10 (CONFIRMED) · FOMC Wed Dec 9, 2:00 pm ET (CONFIRMED; +25 bp priced ~94–99%) · CPI Thu Dec 10 (CONFIRMED) · PPI Dec 15 · monthly distribution: last ex-date Nov 2, the December ex-dates are EST. (not listed); no short leg is in the money",
    iv: "IV ~11.4% (Jan 15 ATM; 85C 12.6%, 78P 11.3%) · IVR 35, IV percentile 63 · no earnings (ETF); FOMC and CPI are the binaries, 7-day expected move ±$1.34 (±1.7%) · 1σ to Jan 15 ±$3.29 (±4.0%)", liq: "A — 20d avg ~695k contracts/day (Fri half day 409k, P/C 0.53), Fri volume 37.4M shares; OI 128,168 / 277,249 on the Jan 85C/88C, 23,656 / 30,934 on the Jan 81P/78P, 119,727 on the Jan 80P; every leg $0.01–0.04 wide (all under $2.50) [OptionCharts, Nov 27 close; StockAnalysis]",
    thesis: "NEW, and a reversal of last week's bullish TLT view (which was closed after its lean hit on Nov 25). Bonds sold off into Friday's equity rally: the 10-year rose 9 bp to 4.94%, TLT fell 1.18% to $81.27 and sits under its 200-day (~$84.00). A hike on Dec 9 is priced with three more behind it, core PCE ran 3.3%, ISM prices paid are above 70, and the Treasury sells 3-, 10- and 30-year paper around the meeting. IV rank is 35, so the directional tiers buy puts outright or in a spread. Risk: the Cleveland Fed nowcast has headline CPI flat for November, payrolls consensus is only +80–92K, TLT is still above its 50-day (~$80.12, RSI 53.5), and a risk-off turn would bid bonds. Invalid on a close above $82.50 (above the Nov 25 close, $82.24). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $85C / buy $88C (mids 0.305 − 0.120) · Jan 15 '27 · credit $0.185 · capital ~$282 · max profit ~$18 · BE $85.19 · R:R 1:0.07 · POP ~84% · exit +50% (buy back ~$0.09) / stop on a close above $82.50; close by Jan 8 (7 days to expiry) — income tier: short strike at ~1.13σ (Δ +0.16), above the 200-day (~$84.00); small credit because IV is only ~12%" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $81P / sell $78P (mids 1.300 − 0.310) · Jan 15 '27 · debit $0.99 · capital ~$99 · max profit ~$201 · BE $80.01 · R:R 1:2.03 · POP ~36% · exit +75–100% (~$1.73–1.98) / stop −50% (~$0.49) or a close above $82.50 — at-the-money long (Δ −0.48), short leg at ~1σ; spans payrolls, the auctions, the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Long Put (OTM)", text: "Buy $80P (mid 0.845) · Jan 15 '27 · debit $0.84 · capital ~$84 · max profit ~$7,916 (to zero) · BE $79.16 · R:R n/a (uncapped) · POP ~26% · exit +75–100% (~$1.48–1.69) / stop −50% (~$0.42) or a close above $82.50; close by Jan 5 (10 days to expiry) — a long put is allowed because IV rank is 35 (Δ −0.36, 46 days); pays on a break of the 50-day (~$80.12)" },
    ] },
  { ticker: "AMZN", name: "Amazon", rank: 5, spot: "$254.12 (Fri Nov 27 close, +3.96%; pre-mkt n/a at ~2 am ET, Nasdaq-100 futures +1.45%) [Yahoo chart / StockAnalysis]", sentiment: "Bullish",
    catalyst: "AWS re:Invent Nov 30 – Dec 4 (press-dated): CEO Matt Garman keynote Tue Dec 1, 11:30 am ET; Data & AI keynote Wed Dec 2, 11:30 am ET · Cyber Monday today (Adobe forecast $15.1B, +6.2%) after a record Black Friday ($13.1B, +11.1%) · jobs Dec 4, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · no dividend · next earnings date n/a (last Oct 29)",
    iv: "IV ~40% (Dec 18 ATM; 230P 46%, 275C 36%) · IVR 54, IV percentile 63 · no earnings before expiry; 7-day expected move ±$14.73 (±5.8%) · 1σ to Dec 18 ±$22.6 (±8.9%)", liq: "A — 20d avg ~896k contracts/day (Fri half day 424k, P/C 0.48), 20d avg ~52.4M shares/day; OI 15,934 / 12,662 on the Dec 230P/220P, 9,682 / 27,600 on the Dec 255C/275C, 11,098 / 31,259 on the Dec 265C/280C; legs 3.1–7.8% wide, ≤$0.17 on the options under $2.50 [OptionCharts, Nov 27 close; StockAnalysis]",
    thesis: "CARRIED, same strikes (no session has traded since Sunday). Amazon has two dated catalysts in the next two sessions: Cyber Monday after a Black Friday that beat Adobe's forecast, and the re:Invent CEO keynote on Tuesday. The stock rose 4.0% on Friday to $254.12, back above its 200-day ($246.03) and just under its 50-day ($255.17), RSI 49; UBS initiated at Buy $340 on Nov 21 and the average target is $326. With IV rank at 54 the income tier sells a put spread below last Wednesday's low and the directional tiers use call spreads. Risk: this run's revision data is worse than Sunday's: quarter EPS estimates are 11 up / 25 down in 30 days with 26 cuts in the last week; the stock failed at $255–262 on Nov 23–24; keynotes are often sell-the-news; and the Bank of England flagged hyperscaler AI financing. Invalid below $244 (the Nov 25 close, $244.43, and back under the 200-day). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $230P / buy $220P (mids 2.475 − 1.415) · Dec 18 '26 · credit $1.06 · capital ~$894 · max profit ~$106 · BE $228.94 · R:R 1:0.12 · POP ~84% · exit +50% (buy back ~$0.53) / stop on a close below $244; close by Dec 11 (7 days to expiry) — income tier: short strike at ~1.07σ (Δ −0.16), below the 200-day ($246.03) and last week's $235.96 low; harvests ~46% put IV around re:Invent" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $255C / sell $275C (mids 9.550 − 2.400) · Dec 18 '26 · debit $7.15 · capital ~$715 · max profit ~$1,285 · BE $262.15 · R:R 1:1.80 · POP ~35% · exit +75–100% (~$12.51–14.30) / stop −50% (~$3.58) or a close below $244 — at-the-money long (Δ +0.51), short leg at ~0.93σ; expires after re:Invent, payrolls, the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $265C / sell $280C (mids 5.150 − 1.560) · Dec 18 '26 · debit $3.59 · capital ~$359 · max profit ~$1,141 · BE $268.59 · R:R 1:3.18 · POP ~25% · exit +75–100% (~$6.28–7.18) / stop −50% (~$1.80) or a close below $244 — pays only on a break above the Nov 23 high ($262.48) (long Δ +0.35, short leg at ~1.15σ); a spread, not a long call, because IV rank is 54" },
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
// today line sits on the boundary between Nov 30 and Dec 1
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Monday, Nov 30 2026 — built ~2:00 am ET, before pre-market opens (futures 1:42 am ET: S&P +0.8%, Nasdaq-100 +1.5%); stock and option quotes = Fri Nov 27 half-day close</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Nov 30)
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
