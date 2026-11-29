import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Sunday, November 29, 2026 — Week-ahead edition (markets closed; the last session was Friday Nov 27, a half day that closed at 1:00 pm ET).
 * Data as of the Fri Nov 27 close: stock quotes = Nasdaq last trade, cross-checked with StockAnalysis historical prices; option quotes, OI & volume = Nasdaq option chain (Nov 27 session); IV and delta computed from quote mids (Black-76 on the parity-implied forward).
 * No pre-market session on Sunday, so no premiums are re-estimated; re-check quotes at Monday's open.
 * Window: last 3 days (Nov 26) → coming 2 weeks (Dec 13).
 *
 * Self-contained: only depends on React. Inline styles + raw SVG, no libs.
 * Drop <MarketMatrix /> anywhere and it renders.
 *
 * ⚠ Educational analysis, NOT financial advice. Option premiums are ESTIMATES
 *   derived from spot + implied vol; confirm live on your broker before trading.
 */

// ------------------------------------------------------------------ palette
const INDUSTRIES = {
  tech:     { label: "Technology / Software / Semis", color: "#3b82f6" },
  energy:   { label: "Energy / Commodities", color: "#f59e0b" },
  health:   { label: "Healthcare / Pharma / Biotech", color: "#10b981" },
  finance:  { label: "Financials / Rates / Crypto",   color: "#a855f7" },
  consumer: { label: "Consumer / Retail",             color: "#ef4444" },
};

const DIR = {
  BULLISH: { glyph: "↑", label: "Bullish" },
  BEARISH: { glyph: "↓", label: "Bearish" },
  MIXED:   { glyph: "↔", label: "Mixed / uncertain" },
};

// 18-day axis: Nov 26 .. Dec 13 (last 3 days → coming 2 weeks). Today = index 3 (Nov 29).
const DAYS = [
  { idx: 0, date: "Nov 26", dow: "Thu" },
  { idx: 1, date: "Nov 27", dow: "Fri" },
  { idx: 2, date: "Nov 28", dow: "Sat" },
  { idx: 3, date: "Nov 29", dow: "Sun" }, // TODAY
  { idx: 4, date: "Nov 30", dow: "Mon" },
  { idx: 5, date: "Dec 1", dow: "Tue" },
  { idx: 6, date: "Dec 2", dow: "Wed" },
  { idx: 7, date: "Dec 3", dow: "Thu" },
  { idx: 8, date: "Dec 4", dow: "Fri" },
  { idx: 9, date: "Dec 5", dow: "Sat" },
  { idx: 10, date: "Dec 6", dow: "Sun" },
  { idx: 11, date: "Dec 7", dow: "Mon" },
  { idx: 12, date: "Dec 8", dow: "Tue" },
  { idx: 13, date: "Dec 9", dow: "Wed" },
  { idx: 14, date: "Dec 10", dow: "Thu" },
  { idx: 15, date: "Dec 11", dow: "Fri" },
  { idx: 16, date: "Dec 12", dow: "Sat" },
  { idx: 17, date: "Dec 13", dow: "Sun" },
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
  { id: "t1", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Nov 27 (half day): chips lead a relief rally. Nasdaq Composite +2.31% to 24,129.50, Nasdaq-100 +2.61% to 26,726.39, PHLX Semiconductor +4.69% to 9,186.71; QQQ +2.69% to $650.99, SMH +4.17% to $440.06; MU +7.6%, MRVL +7.3%, AMD +4.6%, AVGO +3.8%, SNDK +16.0%. Cited drivers: bargain hunting, a China State Council capital-market pledge and a tariff plan that spared chips [JournalArta; BigGo; Nasdaq quote API]", tickers: "QQQ · SMH · MU",
    rec: "HOLD, do not chase: QQQ is still 7.8% below its 50-day ($705.73) and 4.8% under its 200-day ($683.69), and closed just under Monday's $651.03. Friday's QQQ hedge is closed at roughly flat versus its pre-market re-strike; a close above $660 would confirm the turn." },
  { id: "t2", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "MIXED",
    headline: "Fri Nov 27: Nvidia is the laggard. NVDA +0.80% to $150.49 after opening at $151.90 and trading down to $145.39, on a day the chip index rose 4.7%. S&P's CreditWatch Negative (Nov 25) is still running; no Moody's or Fitch action found [Nasdaq quote API; StockAnalysis; Stocktwits]", tickers: "NVDA",
    rec: "SELL rallies: relative weakness on the best chip day of the month, with Huang's House interview Dec 1 and Senate hearing Dec 3 ahead. See the NVDA bear put spreads; a close above $166 ends the bear case." },
  { id: "t3", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Thu Nov 26: WSJ (via TechCrunch) reports Nvidia told partners including Dell and Super Micro to pause server shipments to Malaysia, Singapore, Thailand and Indonesia after a Commerce licence rule effective Nov 19; one estimate puts such remote data centers at ~24% of China's AI compute. No company comment. First US reaction on Friday: NVDA +0.8%, DELL +6.7% [TechCrunch; The Decoder; Nasdaq quote API]", tickers: "NVDA · DELL · SMCI",
    rec: "WATCH: a direct revenue headwind the tape shrugged off for Dell but not for Nvidia; it supports the bearish NVDA play." },
  { id: "t4", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Nov 27: Korea adds fuel. Kospi +4.3% to 4,915.68 and Kosdaq +8.1% on hopes the 10.76 trillion won stabilization fund is expanded; Samsung and SK Hynix are preparing more than 210 trillion won of shareholder returns. No official weekend package found [KED Global]", tickers: "SMH · MU",
    rec: "WATCH: policy-support hopes, not earnings, drove the memory bounce; SMH is still 18% below its 50-day ($538.70)." },
  { id: "t5", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Nov 27: Alphabet does not join the rally. GOOGL +0.68% to $274.96 after opening at $279.14 (range $270.03–279.58), two sessions after a 52-week low of $262.73; full-year EPS consensus has been cut by 13 analysts and raised by none in four weeks. Musk says Google wants to rent more computing capacity from SpaceX [StockAnalysis; Nasdaq quote API & earnings-forecast]", tickers: "GOOGL",
    rec: "SELL rallies: lower highs at $295, $285 and $280 with falling estimates. See the GOOGL bear put spreads; a close above $286 ends the bear case." },
  { id: "t6", ind: "tech", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Nov 30 – Fri Dec 4: AWS re:Invent, Las Vegas (CONFIRMED by AWS; CEO Matt Garman keynote Tue Dec 1, 8:30 am PT; Data & AI keynote Wed Dec 2). Nvidia GTC Washington DC Nov 30 – Dec 3 (CONFIRMED on nvidia.com; keynote Tue Dec 1, 2 pm ET, speaker disputed between Huang and Ian Buck). Rubrik FQ3 Mon AMC (EST.; cons. EPS −$0.38) [AWS partner blog; ecorpit; nvidia.com; Nasdaq calendar]", tickers: "AMZN · NVDA · RBRK",
    rec: "WATCH: AMZN reclaimed its 200-day ($246.03) on Friday; AI revenue disclosures are the upside branch (see the AMZN play), a sell-the-news keynote the downside one." },
  { id: "t7", ind: "tech", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Dec 1: Jensen Huang's closed-door transcribed interview with the House Foreign Affairs, China Select and Intelligence committees (still scheduled per Euronews, CBS and Stocktwits; no committee page checked). General counsel Tim Teter appears Wed Dec 2; NVDA goes ex-dividend Dec 2 ($0.25) [Euronews; Stocktwits; Nasdaq dividend history]", tickers: "NVDA",
    rec: "WATCH: leaks from a closed session cut both ways while S&P's CreditWatch runs. No sourced lean; the put spreads in Top Option Plays are sized for it." },
  { id: "t8", ind: "tech", dayIdx: 5, future: true, impact: 3, dir: "BEARISH", conf: 1, basis: "Consensus revised down over the last 4 weeks: quarter 0 up / 1 down, fiscal year 0 up / 3 down [Nasdaq earnings-forecast, Nov 29]",
    headline: "Tue Dec 1 AMC: Marvell FQ3 (CONFIRMED by Marvell IR, call 1:30 pm PT; cons. EPS $0.79; company revenue guide $3.15B ±5%), plus Credo ($1.03; EST.). MRVL closed $140.54 on Friday, +7.3% on the day and −44% in a month [Marvell IR; StockTitan; Nasdaq calendar & quote API]", tickers: "MRVL · CRDO",
    rec: "WATCH: leans bearish on falling estimates; after a −44% month a merely stable guide could squeeze it. A bear put spread fits only on a break of last week's lows." },
  { id: "t9", ind: "tech", dayIdx: 5, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "CRWD EPS consensus revised 1 up / 0 down for the quarter and 4 up / 0 down for the fiscal year over 4 weeks [Nasdaq earnings-forecast, Nov 29]",
    headline: "Tue Dec 1 AMC: CrowdStrike FQ3 (CONFIRMED per its IR release, call 2:00 pm PT; consensus EPS n/a on Nasdaq's calendar), Okta ($0.43), NetApp ($2.14), MongoDB ($0.08) and GitLab (−$0.09), all EST. and calendar-sourced. UBS Global Technology and AI Conference the same day (CONFIRMED by AMD and Visa IR) [CrowdStrike IR; Nasdaq calendar; AMD IR]", tickers: "CRWD · OKTA · MDB",
    rec: "WATCH: leans bullish on CrowdStrike's rising estimates; Okta and MongoDB revisions are flat (0/0), so no read on them." },
  { id: "t10", ind: "tech", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 2 AMC: Salesforce FQ3 (cons. EPS $2.41) and Snowflake (−$0.32), both with 5 pm ET calls (dates on the Nasdaq calendar and StockTitan; company IR pages not re-opened this run). Revisions are 0 up / 0 down for both. Zscaler is shown for Dec 2 by two secondary calendars only (EST., unconfirmed) [Nasdaq calendar & earnings-forecast; StockTitan]", tickers: "CRM · SNOW · ZS",
    rec: "WATCH: no signal either way. CRM closed at $198.43, on its 200-day ($197.81): a stable FY guide squeezes it, a cut extends the de-rating." },
  { id: "t11", ind: "tech", dayIdx: 7, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 3, 10:00 am ET: Senate Banking hearing 'Protecting America's AI Advantage: Oversight of U.S. Export Controls', Dirksen 106 (CONFIRMED on banking.senate.gov; Jensen Huang is the sole listed witness). After the close: Samsara, DocuSign, Guidewire and SentinelOne report (EST.) [banking.senate.gov; Nasdaq calendar]", tickers: "NVDA · DOCU · IOT",
    rec: "WATCH: the public half of the testimony. A commitment to tighter controls hits the China-adjacent revenue; a quiet hearing invites a squeeze toward $166." },
  { id: "t12", ind: "tech", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: Synopsys FQ4 AMC (cons. EPS $3.09; revisions 0/0; date from the Nasdaq calendar), Microsoft annual shareholders meeting 8:30 am PT (CONFIRMED on microsoft.com; includes a proposal to split the Chair and CEO roles), SpaceX 180-day lockup expiry (EST.; share counts conflict between ~342M and ~798M) [Nasdaq calendar; microsoft.com; TIKR]", tickers: "SNPS · MSFT · SPCX",
    rec: "WATCH: lockup supply is a known overhang for SPCX ($133.59); Synopsys revisions are flat, so no lean." },
  { id: "t13", ind: "tech", dayIdx: 13, future: true, impact: 3, dir: "BEARISH", conf: 1, basis: "Fiscal-year EPS consensus revised 0 up / 1 down over 4 weeks, quarter 0/0 [Nasdaq earnings-forecast, Nov 29]",
    headline: "Wed Dec 9 AMC: Broadcom FQ4 (CONFIRMED by Broadcom IR, call 2:00 pm PT; cons. EPS $3.45; revenue guide ~$34.8B) and Adobe FQ4 (cons. $5.11; revisions 0/0). Barclays Global Technology Conference the same day (CONFIRMED by AMD IR); the FOMC decision lands at 2:00 pm ET [Broadcom IR; Nasdaq calendar & earnings-forecast; AMD IR]", tickers: "AVGO · ADBE",
    rec: "WATCH: leans bearish on a trimmed full-year estimate only; AVGO ($312.34) is 8% below its 50-day, so an AI guide above consensus is the squeeze branch." },
  { id: "t14", ind: "tech", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 10 BMO: Ciena FQ4 (EST., calendar-sourced; cons. EPS $1.77; revisions 0/0). Oracle FQ2 still has no company release: Nasdaq shows Mon Dec 14 AMC (cons. $1.56), other calendars Dec 9 or 10; last year Oracle set its date on Dec 2 [Nasdaq calendar & earnings-forecast]", tickers: "CIEN · ORCL",
    rec: "WATCH: Ciena is the optical read on AI capex; confirm Oracle's date before trading it." },
  { id: "t15", ind: "tech", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11 after the close: Nasdaq-100 annual reconstitution announcement (EST. from Nasdaq's second-Friday rule and the 2025 pattern; effective Mon Dec 21; no 2026 notice found). December quad witching is Fri Dec 18 (third Friday) [Nasdaq methodology via research summary]", tickers: "QQQ",
    rec: "WATCH: index adds and deletes move single names, not QQQ itself; Dec 18 expiries will see pinning into the rebalance." },
  // ---- ENERGY / COMMODITIES ----
  { id: "e1", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Nov 26 (US closed): Brent settles $96.57 on Gulf supply-risk headlines ahead of OPEC+ [mlq.ai; Edge Consultancy]", tickers: "USO · XLE · XOM",
    rec: "WATCH: a risk-premium bid inside a month in which Brent is still down nearly 20%." },
  { id: "e2", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Nov 27: crude fades into OPEC+. Brent January settles $95.44 (−1.17% vs Thursday; +3.1% on the week, the first weekly gain of November), WTI $83.08 (−0.72% vs Wednesday); USO −1.53% to $137.75 while XLE +1.28% to $61.68 and XOM +1.48% to $160.42. Other sources show Brent near $94 [Edge Consultancy; mlq.ai; Nasdaq quote API]", tickers: "USO · XLE · XOM",
    rec: "HOLD: no energy play into a Sunday OPEC+ binary; XLE is 4% below its 50-day ($64.38) and −9.9% in a month." },
  { id: "e3", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Nov 27: metals rebound. December gold settles $3,639.60 (+2.9% vs Wednesday), silver $43.167 (+7.8%), copper $5.517/lb (+3.4%); GLD +2.08% to $334.26, SLV +6.20% to $39.40, GDX +6.93% to $79.01. Gold pared gains on a firmer dollar and higher yields; one source has silver lower on the day [Edge Consultancy; Kitco; Nasdaq quote API]", tickers: "GLD · SLV · GDX",
    rec: "HOLD: GLD is still 9.6% below its 50-day ($369.76) with RSI 37; a bounce, not a trend change, with a Fed hike priced for Dec 9." },
  { id: "e4", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Nov 27 – Sat Nov 28: Hormuz headlines (unverified, largely Iranian-sourced): two tankers carrying Saudi oil reported attacked, a Chinese-owned tanker hit as the US paused a ship-protection plan, and Iran's army says a tanker struck a mine. Markets were closed for most of it [EnergyNow; Anadolu headlines via news feed]", tickers: "USO · XLE",
    rec: "WATCH: supply-risk headlines the futures have not traded; they collide with the OPEC+ outcome at Sunday night's open." },
  { id: "e5", ind: "energy", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Sun Nov 29: OPEC+ ministerial meetings, the first virtual at 13:00 GMT (8:00 am ET); not yet held at publication. Three Reuters sources expect an agreement in principle to keep Q1 2027 targets unchanged; Bloomberg's delegates say January only. The capacity review behind 2027 baselines is delayed by disputes (Iraq assessed at 4.9 mb/d, wants a 6 mb/d baseline) [Reuters via Al-Monitor; Free Malaysia Today; Dawn]", tickers: "USO · XLE · XOM",
    rec: "WATCH (both ways): a rollover keeps the Gulf risk premium in charge; a baseline fight or higher quotas hits crude on Monday. No energy position until the outcome is known." },
  { id: "e6", ind: "energy", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Nov 30: first session after OPEC+. Exxon said on its Q3 call it will reaffirm 2027 planning metrics by press release 'later this quarter' (date n/a; $20B of 2027 buybacks maintained); there is no December corporate plan event this year [Yahoo Finance]", tickers: "XOM · XLE · USO",
    rec: "WATCH: XOM ($160.42) is 5% below its 50-day ($168.79) and holding its 200-day ($156.97); that average is the line for any bearish energy idea." },
  { id: "e7", ind: "energy", dayIdx: 12, future: true, impact: 1, dir: "MIXED",
    headline: "Tue Dec 8: EIA Short-Term Energy Outlook (EST., not re-verified this run). EIA weekly petroleum reports Wed Dec 2 and Wed Dec 9, 10:30 am ET (EST., standard schedule); the last one showed crude +1.1 mb to 418.9 mb and refinery utilisation at 97.5% [eia.gov schedule; Rigzone; BOE Report]", tickers: "USO · XLE",
    rec: "WATCH: another crude build with refineries at 97.5% would lean on WTI." },
  { id: "e8", ind: "energy", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: IEA Oil Market Report, 10:00 Paris (CONFIRMED on iea.org); Baker Hughes rig count (EST., usual Friday cadence) [iea.org]", tickers: "USO · XLE",
    rec: "WATCH: the IEA's 2027 surplus estimate is the read-through for whatever OPEC+ decides today." },
  // ---- HEALTHCARE / PHARMA / BIOTECH ----
  { id: "h1", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Nov 27: Vertex −5.24% to $534.57 after it said (Nov 25, after the close) that the FDA moved the povetacicept IgA-nephropathy target date from Nov 30, 2026 to no later than Feb 28, 2027; a late-cycle response was deemed a major amendment [Vertex release via StockTitan; Nasdaq quote API]", tickers: "VRTX",
    rec: "HOLD: a three-month delay, not a rejection. The Nov 30 catalyst in earlier editions is void." },
  { id: "h2", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Nov 27: healthcare keeps its lead. XBI +1.17% to $158.43 (+13.1% for Nov 20–27), XLV +0.29% to $184.22, LLY +0.18% to $1,394.74. UNH +1.75% to $352.25, a fourth straight gain, after TD Cowen's Nov 20 upgrade to Buy (target $455); no new company news [Nasdaq quote API; Biotech Breakdowns; STAT]", tickers: "XBI · XLV · UNH",
    rec: "HOLD leaders: XLV is 3.7% above its 50-day. Friday's bearish UNH play is closed, not carried: it is within 1% of its $356 invalidation after four up days." },
  { id: "h3", ind: "health", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Nov 30 – Thu Dec 3: three healthcare investor conferences: Evercore (Nov 30 – Dec 2), Piper Sandler (Dec 1–3) and Citi Global Healthcare (Dec 1–3), CONFIRMED via Teva, CRISPR and LENZ releases. HealthEquity reports Tue Dec 1 AMC (EST.; cons. EPS $0.96) [Teva IR; Nasdaq calendar]", tickers: "XBI · TEVA · HQY",
    rec: "WATCH: guidance commentary is stock-specific; XBI holds the theme but its options are thin." },
  { id: "h4", ind: "health", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3 AMC: Veeva (EST.; cons. EPS $1.68; revisions 0/0) and Cooper ($1.07; EST.). The Exelixis zanzalintinib date some trackers still show for Dec 3 is stale: the FDA extended it to Mar 3, 2027 [Nasdaq calendar & earnings-forecast; OncLive]", tickers: "VEEV · COO · EXEL",
    rec: "WATCH: no lean on Veeva; ignore the Dec 3 Exelixis date on catalyst trackers." },
  { id: "h5", ind: "health", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7: Lilly Innovation Day, 9:00 am – 1:00 pm ET (CONFIRMED, listed on investor.lilly.com; no agenda published); ASH late-breaking abstracts post at 9:00 am ET (CONFIRMED by hematology.org). LLY closed $1,394.74, 8.4% above its 50-day [investor.lilly.com; hematology.org; Nasdaq quote API]", tickers: "LLY",
    rec: "WATCH: pipeline and capital-return detail is the upside branch; no sourced lean." },
  { id: "h6", ind: "health", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8 – Fri Dec 11: San Antonio Breast Cancer Symposium (CONFIRMED). Lilly presents final overall survival from EMBER-3 (imlunestrant) as a late-breaking oral; Novartis shows 6-year NATALEE (Kisqali) data; Tempus has 16 abstracts [PR Newswire; GlobeNewswire]", tickers: "LLY · NVS · TEM",
    rec: "WATCH: readouts are stock-specific; an overall-survival win would extend Lilly's oncology story beyond obesity." },
  { id: "h7", ind: "health", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12: FDA target date for Vanda's imsidolimab in generalised pustular psoriasis (CONFIRMED by Vanda's releases; a Saturday date, so action could come by Fri Dec 11). ASH annual meeting Dec 12–15, New Orleans (CONFIRMED); press-program studies include BeOne's zanubrutinib in mantle cell lymphoma and AbbVie/Genmab's epcoritamab [Dermatology Times; hematology.org; CURE]", tickers: "VNDA · ONC · ABBV",
    rec: "WATCH: a single-outcome binary, so no lean. Small-cap options are too thin for a defined-risk play here." },
  // ---- FINANCIALS / RATES / CRYPTO ----
  { id: "f1", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Nov 27 close (1 pm ET): S&P 500 +1.60% to 7,297.49, Dow +1.18% to 50,774.94, Russell 2000 +1.71% to 2,750.30; S&P +5.6% on the week, its best since April 2025. VIX 23.81 against VIX3M 23.82 (28.29 / 26.29 on Wednesday), so the curve is no longer inverted. Breadth: 405 advancers / 94 decliners, 64% of the S&P 500 above the 50-day [Cboe index history; BigGo; chartrow]", tickers: "SPY · IWM · DIA",
    rec: "HOLD: regime moves from risk-off to NEUTRAL. SPY ($728.68) is still 3.8% below its 50-day ($757.21) and just under its 200-day ($733.35), so the mix stays two-sided." },
  { id: "f2", ind: "finance", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Nov 27: bonds sell off into the rally. 10-yr 4.94% (+9 bp), 2-yr 4.69%, 30-yr 5.33%, 2s10s +25 bp; TLT −1.18% to $81.27; dollar index ~104.0. The October advance goods deficit widened to $149.5B (forecast −$135.9B; September −$135.1B) as imports rose $21.1B [Treasury par yield curve; Census advance report; Nasdaq quote API; Capp Notes]", tickers: "TLT · SPY",
    rec: "WATCH: a wider deficit trims Q4 net exports (GDPNow 2.9% before the release). TLT holds its 50-day ($80.12); a bearish TLT play was screened and dropped because the CPI nowcast argues the other way." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Sat Nov 28 – Sun Nov 29: Bitcoin ~$59.4K (CoinGecko, Sunday morning), −26.3% in November. Spot-BTC ETFs lost $389.0M on Nov 27 (IBIT −$327.2M), an eighth straight outflow and a record −$5.78B for the month. Crypto equities still rose on Friday: MSTR +2.08%, COIN +3.20% [CoinGecko; KuCoin/SoSoValue; CryptoBriefing; Nasdaq quote API]", tickers: "IBIT · MSTR · COIN",
    rec: "AVOID: outflows have not stopped and equities are diverging from the coin; no crypto play." },
  { id: "f4", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Sun Nov 29: week-ahead set-up. The FOMC is in blackout with the target range at 3.75–4.00%; Congress has no funding deal (the continuing resolution runs to Fri Dec 11; The Hill: 'drifts toward shutdown deadline'); Spain votes in a national election; Reuters notes the S&P is ~7% and the Nasdaq ~13% below their highs [federalreserve.gov; The Hill; Reuters via MarketScreener]", tickers: "SPY · IWM",
    rec: "WATCH: payrolls (Dec 4), the FOMC (Dec 9) and CPI (Dec 10) all fall before the Dec 18 expiry; size defined-risk only." },
  { id: "f5", ind: "finance", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 1, 10:00 ET: October JOLTS (CONFIRMED by BLS), ISM manufacturing (EST.; cons. 55.0 vs 55.5; prices paid 72 vs 75.2) and construction spending; Fed Vice Chair Bowman testifies to House Financial Services on prudential regulation (CONFIRMED). November auto sales: Cox forecasts a 15.8M annual rate, volume −7.3% y/y [bls.gov; federalreserve.gov; Cox Automotive]", tickers: "TLT · XLI · SPY",
    rec: "WATCH: a high prices-paid reading hurts TLT; a weak headline supports it. No published signal either way." },
  { id: "f6", ind: "finance", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 2: ADP November, 8:15 ET (EST.; cons. 75K; prior 86K or 90K, sources conflict); Scotiabank reports (CONFIRMED by company; cons. $1.54), Bank of Montreal (EST.; $2.69) [Capp Notes; Nasdaq calendar]", tickers: "TLT · BNS · BMO",
    rec: "WATCH: a weak ADP sets up a soft payrolls print on Friday." },
  { id: "f7", ind: "finance", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3: jobless claims 8:30 (cons. 198K), ISM services 10:00 (EST.; cons. 54.5), factory orders; Royal Bank (CONFIRMED; cons. $2.94), TD ($1.76) and CIBC ($1.72) report (EST.); Treasury announces 3-, 10- and 30-yr auction sizes (CONFIRMED) [Treasury tentative schedule; Nasdaq calendar]", tickers: "SPY · XLF · RY",
    rec: "WATCH: services prices keep the hike path open into 2027; XLF ($57.19) is above both averages, but its option quotes were too wide for a play." },
  { id: "f8", ind: "finance", dayIdx: 8, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Dec 4, 8:30 ET: November jobs report (CONFIRMED by BLS). Consensus +90K (Reuters) or +80K (other calendars) vs +165K prior; unemployment 4.1–4.2%; hourly earnings +0.3%. UMich preliminary sentiment 10:00 (CONFIRMED; November final 51.5). S&P quarterly rebalance announcement after the close (EST. by pattern) [bls.gov; Reuters via MarketScreener; umich.edu]", tickers: "TLT · SPY · IWM",
    rec: "WATCH (both ways): a miss supports bonds and eases January-hike odds; a beat above +165K does the opposite. Consensus already expects a sharp slowdown, so no lean." },
  { id: "f9", ind: "finance", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7 – Tue Dec 8: 3-yr note auction Dec 7 and 10-yr reopening Dec 8 (CONFIRMED; November's 10-yr stopped at 5.020%, bid-to-cover 2.46); consumer credit Dec 7; trade balance and Q3 productivity Dec 8, 8:30 (CONFIRMED); FOMC day one; Nu Holdings Investor Day in New York (CONFIRMED by the company) [Treasury; TreasuryDirect; bea.gov; bls.gov; nu.com]", tickers: "TLT · NU",
    rec: "WATCH: supply the day before a hike is a test for the long end; a 10-yr tail would pressure TLT." },
  { id: "f10", ind: "finance", dayIdx: 13, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9, 2:00 pm ET: FOMC decision and projections, press conference 2:30 (CONFIRMED). A +25 bp hike to 4.00–4.25% is priced at ~97% on CME FedWatch (Nov 27, secondary report), 94% on Kalshi and 94.5% on Polymarket (this run) [federalreserve.gov; Capp Notes; Kalshi; Polymarket]", tickers: "TLT · SPY · KRE",
    rec: "WATCH: the hike is consensus, so the dots and the January signal are the surprise; a hawkish SEP hits TLT and QQQ, a hold would rally everything. No lean." },
  { id: "f11", ind: "finance", dayIdx: 14, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 10, 8:30 ET: November CPI (CONFIRMED by BLS; no consensus published yet). Cleveland Fed nowcast (Nov 27): headline −0.00% m/m and 3.79% y/y, core +0.21% m/m and 2.87% y/y. Also jobless claims and the 30-yr reopening (CONFIRMED) [bls.gov; clevelandfed.org; Treasury]", tickers: "TLT · SPY · QQQ",
    rec: "WATCH: the nowcast points to a flat headline on lower energy, but with no consensus to compare it with there is no lean. A cool print the day after a hike helps TLT and QQQ." },
  { id: "f12", ind: "finance", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: federal funding lapses at midnight unless extended (no .gov page retrieved; one senator expects a CR into February or March). PPI is not this week: BLS lists it for Tue Dec 15. First post-blackout Fed speakers possible [The Hill; Holland & Knight; bls.gov]", tickers: "SPY · IWM",
    rec: "WATCH: shutdown headlines add volatility into the Dec 18 expiry; close short-dated credit spreads by Dec 11." },
  // ---- CONSUMER / RETAIL ----
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Thu Nov 26: Altria confirms it is considering a possible all-cash offer for Imperial Brands and is in talks with a third party about part of the business; Imperial +13.3% in London (~£25.9B) and says it has received no approach. Japan Tobacco +4.5% on Friday on talk it may take part. MO closed +0.84% at $76.92 on Friday; UK deadline 5 pm London, Dec 24 [CNBC; Investing.com; 24/7 Wall St; Nasdaq quote API]", tickers: "MO",
    rec: "WATCH: the acquirer held up, which removes the short case; MO options are too thin for a play." },
  { id: "c2", ind: "consumer", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Nov 27: record Black Friday. Adobe: $13.1B online, +11% y/y, against a $12.9B (+9.2%) forecast. Mastercard SpendingPulse: retail ex-autos +5.8%, e-commerce +13.4%, in-store +3.8% (electronics +7.9%). Store traffic fell 2.2–4.2% across three trackers. AMZN +3.96% to $254.12, SHOP +6.28%, XRT +1.12%, WMT +0.90% to $133.13, TGT +0.08% [Reuters via NTD; Mastercard; Sensormatic; Nasdaq quote API]", tickers: "AMZN · WMT · XRT",
    rec: "BUY dips in the winners: spending beat forecast online and in dollars in store; it supports the WMT and AMZN call spreads. About half of the growth is inflation, per Mastercard." },
  { id: "c3", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Nov 27: Tesla +5.22% to $400.00, about +15.7% on the week (best since May 2025 per Stocktwits). A German antitrust filing shows it plans to buy machine-tool maker EMAG (gear-making equipment used for humanoid-robot actuators); no terms disclosed [Yahoo Finance/Stocktwits; Nasdaq quote API]", tickers: "TSLA",
    rec: "HOLD: back above its 50-day ($377.84) and 200-day ($381.00) into Thursday's annual meeting; too extended on the week to chase." },
  { id: "c4", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Nov 30: Cyber Monday. Adobe forecasts $15.1B online (+6.2%) and $47.5B for Cyber Week (+7.4%); weekend forecasts were $6.1B Saturday and $6.4B Sunday, with no actuals published yet. Adobe's tally usually follows on Tuesday morning (EST.) [Adobe forecasts via Reuters/NTD and Digital Commerce 360]", tickers: "AMZN · WMT · SHOP",
    rec: "WATCH: Friday's beat puts the five-day total ahead of pace, but AMZN's own EPS estimates are falling (quarter 1 up / 8 down), so the signals disagree and there is no lean." },
  { id: "c5", ind: "consumer", dayIdx: 6, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "Quarter and full-year EPS consensus each revised 2 up / 0 down over 4 weeks [Nasdaq earnings-forecast, Nov 29]",
    headline: "Wed Dec 2 BMO: Macy's Q3 (CONFIRMED by company, call 8:00 am ET; cons. EPS −$0.16) and Signet (CONFIRMED, call 8:30 am ET; $0.84; its revisions are 0 up / 1 down). Costco's November sales release is listed for the same day [Macy's IR; Signet release; Nasdaq earnings-forecast; Costco IR]", tickers: "M · SIG · COST",
    rec: "WATCH: leans bullish on Macy's rising estimates after a record Black Friday; M ($24.42) is 3.7% above its 50-day. A miss in this tape costs ~10%." },
  { id: "c6", ind: "consumer", dayIdx: 6, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "FIVE EPS consensus revised 2 up / 0 down for the quarter and 4 up / 0 down for the full year over 4 weeks [Nasdaq earnings-forecast, Nov 29]",
    headline: "Wed Dec 2 AMC: Five Below Q3 (CONFIRMED by company, call 4:15 pm ET; cons. EPS $1.17) and American Eagle (EST.; $0.49; its own revisions are 1 up / 2 down) [GlobeNewswire; Nasdaq calendar & earnings-forecast]", tickers: "FIVE · AEO",
    rec: "WATCH: leans bullish on Five Below's rising estimates; Section 301 tariff proposals are the downside branch for an importer." },
  { id: "c7", ind: "consumer", dayIdx: 7, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "Quarter and full-year EPS consensus each revised 1 up / 0 down over 4 weeks [Nasdaq earnings-forecast, Nov 29]",
    headline: "Thu Dec 3 BMO: Dollar General Q3 (CONFIRMED by company, call 9:00 am ET; cons. EPS $1.40) and Kroger Q3 (CONFIRMED by Kroger IR, call 8:00 am ET; $1.17; revisions 0/0); Hormel, Brown-Forman and PVH also report (EST.). DG closed $138.98, +10.2% in a month [Business Wire; Kroger IR; Nasdaq calendar & earnings-forecast]", tickers: "DG · KR",
    rec: "WATCH: leans bullish on a rising estimate; the one-month run raises the bar, and DG options are too thin for a play." },
  { id: "c8", ind: "consumer", dayIdx: 7, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "Quarter and full-year EPS consensus each revised 3 up / 0 down over 4 weeks [Nasdaq earnings-forecast, Nov 29]",
    headline: "Thu Dec 3 AMC: Ulta Beauty Q3 (CONFIRMED by Ulta IR, call 4:30 pm ET; cons. EPS $5.64). ULTA closed $642.50 on Friday [Ulta IR; Nasdaq calendar & earnings-forecast]", tickers: "ULTA",
    rec: "WATCH: leans bullish on rising estimates; a raise is expected, so an in-line guide could disappoint." },
  { id: "c9", ind: "consumer", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3, 3:00 pm CT: Tesla annual shareholder meeting, Giga Texas (CONFIRMED by the proxy): three directors including Musk, say-on-pay and auditor ratification; no shareholder proposals and no SpaceX merger vote. H&R Block Investor Day, 8:30 am ET (CONFIRMED) [SEC DEF 14A; Electrek; H&R Block IR]", tickers: "TSLA · HRB",
    rec: "WATCH: any SpaceX comment is the wild card after a +15.7% week; estimates are flat (0 up / 0 down for the year), so no lean." },
  { id: "c10", ind: "consumer", dayIdx: 12, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "AZO full-year EPS consensus revised 0 up / 1 down over 4 weeks, quarter 0/0 [Nasdaq earnings-forecast, Nov 29]",
    headline: "Tue Dec 8: AutoZone FQ1 BMO (CONFIRMED by AutoZone IR, call 10:00 am ET; cons. EPS $35.98), Lululemon Q3 AMC ($0.98; revisions 1 up / 1 down) and Casey's AMC (CONFIRMED; $5.92). Toll Brothers reports Mon Dec 7 AMC (CONFIRMED; $4.89) [AutoZone IR; Casey's IR; Toll Brothers release; Nasdaq calendar & earnings-forecast]", tickers: "AZO · LULU · CASY",
    rec: "WATCH: leans bearish on AutoZone's trimmed full-year estimate, a low-conviction call on a defensive name; Lululemon's revisions are split." },
  { id: "c11", ind: "consumer", dayIdx: 14, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "Quarter EPS consensus revised 1 up / 0 down and full year 4 up / 0 down over 4 weeks [Nasdaq earnings-forecast, Nov 29]",
    headline: "Thu Dec 10 AMC: Costco FQ1 (EST., calendar-sourced; cons. EPS $4.89); Chewy and Campbell's report Wed Dec 9 BMO (EST.). COST closed $1,097.81, 9.6% above its 50-day; Walmart goes ex-dividend Fri Dec 11 ($0.2475) [Nasdaq calendar, earnings-forecast & dividend history]", tickers: "COST · WMT",
    rec: "WATCH: leans bullish on rising estimates; with the stock extended, the reaction to a beat may be small." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "NVDA", name: "NVIDIA", rank: 1, spot: "$150.49 (Fri Nov 27 close, +0.80%; no pre-mkt, Sunday) [Nasdaq / StockAnalysis]", sentiment: "Bearish",
    catalyst: "Huang's closed-door House interview Tue Dec 1 (press reports), general counsel Dec 2, Senate Banking export-controls hearing Thu Dec 3 10:00 am ET (CONFIRMED on banking.senate.gov; Huang the sole witness) · GTC DC keynote Dec 1, 2 pm ET (CONFIRMED on nvidia.com; speaker disputed) · WSJ: server shipments to four Southeast Asian countries paused · S&P CreditWatch Negative since Nov 25 · MRVL Dec 1 and AVGO Dec 9 AMC read-throughs (CONFIRMED) · FOMC Dec 9 · ex-dividend Dec 2 ($0.25; the short calls are 20% OTM) · next earnings date n/a (none on Nasdaq before expiry)",
    iv: "IV ~74% (Dec 18 ATM; 180C 72%, 130P 81%) · IVR n/a · no earnings before expiry; the testimony is the binary and its implied move is n/a · 1σ to Dec 18 ±$25.3 (±16.8%)", liq: "A — Fri half-day session ~1.94M contracts (P/C 0.55), 20d avg ~351M shares/day; OI 59,510 / 79,501 on the Dec 180C/190C, 43,073 / 33,016 on the Dec 150P/130P, 24,816 on the Dec 145P; legs 0–3.3% wide, ≤$0.06 on the options under $2.50; the call strikes sit 20% above spot because 1σ is ~17% [Nasdaq option chain, Nov 27 close; Nasdaq historical data]",
    thesis: "CARRIED and re-struck at Friday's close. Friday's edition priced this at ~$156.30 pre-market; the stock faded to $150.49, so those put spreads are modestly in profit. Nvidia was the laggard of the rally: +0.8% on a day the chip index rose 4.7% and Micron 7.6%, after opening at $151.90 and trading to $145.39. It sits 26% below its 50-day ($202.28) and 200-day ($202.68), −30.1% in a month with RSI 38, while S&P's CreditWatch runs, the WSJ reports paused server shipments to Malaysia, Singapore, Thailand and Indonesia, and Huang faces a closed House interview on Dec 1 and a public Senate hearing on Dec 3. Risk: estimates are still rising (quarter 9 up / 3 down, fiscal year 16 up / 1 down), the consensus target is $234 with 33 buys, positioning is call-heavy (P/C 0.55), and the stock is already +19.9% from its Nov 20 close ($125.53), so a quiet hearing could squeeze it toward Monday's $171.50 high. Invalid on a close above $166 (Monday's $165.05 close). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $180C / buy $190C (mids 1.820 − 0.985) · Dec 18 '26 · credit $0.84 · capital ~$916 · max profit ~$84 · BE $180.84 · R:R 1:0.09 · POP ~85% · exit +50% (buy back ~$0.42) / stop on a close above $166; close by Dec 11 (7 days to expiry) — income tier: short strike at ~1.17σ (Δ +0.15), above Monday's $171.50 squeeze high; harvests ~72% IV. The strike is 20% from spot because 1σ is ~17%" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $150P / sell $130P (mids 9.750 − 3.075) · Dec 18 '26 · debit $6.67 · capital ~$667 · max profit ~$1,333 · BE $143.33 · R:R 1:2.00 · POP ~42% · exit +75–100% (~$11.67–13.34) / stop −50% (~$3.33) or a close above $166 — at-the-money long (Δ −0.46), short leg at ~0.81σ, just above the Nov 20 low ($124.50); spans the House interview, the Senate hearing and the FOMC" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $145P / sell $130P (mids 7.500 − 3.075) · Dec 18 '26 · debit $4.42 · capital ~$442 · max profit ~$1,058 · BE $140.58 · R:R 1:2.39 · POP ~37% · exit +75–100% (~$7.73–8.84) / stop −50% (~$2.21) or a close above $166 — pays on a break of Wednesday's $141.17 low (long Δ −0.38, short leg at ~0.81σ); a spread, not a long put, because IV is ~74%" },
    ] },
  { ticker: "GOOGL", name: "Alphabet", rank: 2, spot: "$274.96 (Fri Nov 27 close, +0.68%; no pre-mkt, Sunday) [Nasdaq / StockAnalysis]", sentiment: "Bearish",
    catalyst: "No dated company event in the window · Q3 report Oct 29: revenue $127.9B missed, free cash flow fell further below zero, 2026 capex guide $195–205B with a significant 2027 increase flagged (stock −12.6% that day) · securities class action lead-plaintiff deadline Dec 1 · jobs Dec 4, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · AVGO Dec 9 AMC (custom-chip read-through) · ex-dividend Dec 7 ($0.22 per Nasdaq; the short calls are 9% OTM) · next earnings date n/a",
    iv: "IV ~42% (Dec 18 ATM; 300C 39%, 250P 48%) · IVR n/a · no earnings before expiry · 1σ to Dec 18 ±$26.2 (±9.5%)", liq: "A — Fri half-day session ~387k contracts (P/C 0.26), 20d avg ~45.5M shares/day; OI 32,424 / 6,207 on the Dec 300C/305C, 7,090 / 13,350 on the Dec 275P/250P, 7,680 on the Dec 265P; legs 3.2–8.9% wide, ≤$0.15 on the options under $2.50 [Nasdaq option chain, Nov 27 close; Nasdaq historical data]",
    thesis: "NEW. Alphabet is the mega-cap that did not bounce: +0.7% on Friday against +2.6% for the Nasdaq-100, opening at $279.14 and closing at $274.96, two sessions after a 52-week low ($262.73). It is 13% below its 50-day ($316.79) and 18% below its 200-day ($336.14), −15.4% in a month with RSI 38 and lower highs at $295, $285 and $280. The fundamentals point the same way: the Oct 29 report missed on revenue with free cash flow negative and capex rising, and 13 analysts have cut full-year EPS in four weeks with none raising (quarter 3 up / 6 down), as the Bank of England flags hyperscaler AI financing as a stability risk. Risk: the sell side is still uniformly positive (29 buys, 4 holds, target $399.58), option flow is call-heavy (P/C 0.26), Musk says Google wants more SpaceX compute, there is no dated catalyst, and an oversold stock can bounce hard after the market's best week since April. Invalid on a close above $286 (the Nov 23 high, $285.14). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $300C / buy $305C (mids 2.215 − 1.580) · Dec 18 '26 · credit $0.63 · capital ~$437 · max profit ~$63 · BE $300.63 · R:R 1:0.14 · POP ~82% · exit +50% (buy back ~$0.32) / stop on a close above $286; close by Dec 11 (7 days to expiry) — income tier: short strike at ~0.95σ (Δ +0.18), above the Nov 19 high ($295.43) and every close since Nov 18; a $5 width because the $310 call quotes wider than 10%" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $275P / sell $250P (mids 10.225 − 2.875) · Dec 18 '26 · debit $7.35 · capital ~$735 · max profit ~$1,765 · BE $267.65 · R:R 1:2.40 · POP ~40% · exit +75–100% (~$12.86–14.70) / stop −50% (~$3.67) or a close above $286 — at-the-money long (Δ −0.47), short leg at ~0.95σ, below the Nov 25 52-week low ($262.73); spans payrolls, the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $265P / sell $250P (mids 6.350 − 2.875) · Dec 18 '26 · debit $3.47 · capital ~$347 · max profit ~$1,153 · BE $261.53 · R:R 1:3.32 · POP ~31% · exit +75–100% (~$6.07–6.94) / stop −50% (~$1.74) or a close above $286 — pays on a retest of the $262.73 low (long Δ −0.33, short leg at ~0.95σ); a spread, not a long put, because IV is ~42%" },
    ] },
  { ticker: "WMT", name: "Walmart", rank: 3, spot: "$133.13 (Fri Nov 27 close, +0.90%; no pre-mkt, Sunday) [Nasdaq / StockAnalysis]", sentiment: "Bullish",
    catalyst: "Cyber Monday Nov 30 (Adobe forecast $15.1B, +6.2%) after a record Black Friday ($13.1B online, +11% vs a +9.2% forecast; Mastercard in-store +3.8%) · Dollar General Dec 3 BMO (CONFIRMED) and Costco Dec 10 AMC (EST.) read-throughs · jobs Dec 4, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · ex-dividend Dec 11 ($0.2475; Nasdaq): early-assignment risk on a short call only if it is in the money · next earnings date n/a (none on Nasdaq before expiry)",
    iv: "IV ~24% (Jan 15 ATM; 125C 26%, 140C 23%) · IVR n/a · no earnings before expiry · 1σ to Jan 15 ±$11.2 (±8.4%)", liq: "A — Fri half-day session ~49k contracts (P/C 0.99), 20d avg ~25.0M shares/day; OI 14,251 / 23,038 on the Jan 125C/135C, 20,176 / 12,911 on the Jan 130C/140C; legs 3.8–7.1% wide, $0.14 on the one option under $2.50 [Nasdaq option chain, Nov 27 close; Nasdaq historical data]",
    thesis: "CARRIED with the same strikes: WMT is +0.9% since Friday's edition, so its call spreads are slightly in profit. Walmart remains the defensive leader: +12.1% in a month against SPY's −5.7%, 12% above its 50-day ($118.56) and 200-day ($119.05), and 1.5% below its 52-week high ($135.16). The holiday data re-validated the thesis: Adobe's Black Friday tally beat its forecast and Mastercard shows in-store dollars +3.8%, the strongest since 2022. Full-year estimates are rising (8 up / 3 down), 28 analysts rate it a buy, staples lead the one-month sector table (XLP +6.8%) and IV is only ~24%, so call debit spreads fit. Risk: RSI 72 is extended, the consensus target ($140.18) is 5% away, quarterly estimates are split (3 up / 4 down), store traffic fell, and a rotation back into tech pulls money from defensives (WMT +0.9% vs SPY +1.7% on Friday). Invalid below $126 (the Nov 19 close, $126.04). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (in-the-money)", text: "Buy $125C / sell $135C (mids 10.125 − 3.775) · Jan 15 '27 · debit $6.35 · capital ~$635 · max profit ~$365 · BE $131.35 · R:R 1:0.57 · POP ~56% · exit +75–100% (~$11.11–12.70) / stop −50% (~$3.17) or a close below $126 — ITM long (Δ +0.78) with the breakeven below Friday's close; pays in full if WMT holds $135 by mid-January. R:R under 1:1 is the price of the higher POP; close or roll before the Dec 11 ex-dividend date if the short $135 call is in the money" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $130C / sell $140C (mids 6.625 − 1.980) · Jan 15 '27 · debit $4.64 · capital ~$464 · max profit ~$536 · BE $134.64 · R:R 1:1.16 · POP ~44% · exit +75–100% (~$8.12–9.28) / stop −50% (~$2.32) or a close below $126 — near-the-money long (Δ +0.63), short leg at ~0.61σ; spans Cyber Week tallies and both peer prints" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $135C / sell $140C (mids 3.775 − 1.980) · Jan 15 '27 · debit $1.79 · capital ~$179 · max profit ~$321 · BE $136.79 · R:R 1:1.79 · POP ~37% · exit +75–100% (~$3.13–3.58) / stop −50% (~$0.90) or a close below $126 — continuation bet through the 52-week high of $135.16 (long Δ +0.46); a spread rather than a long call because IV rank could not be sourced" },
    ] },
  { ticker: "AAPL", name: "Apple", rank: 4, spot: "$358.54 (Fri Nov 27 close, +0.83%; no pre-mkt, Sunday) [Nasdaq / StockAnalysis]", sentiment: "Bullish",
    catalyst: "No scheduled company event in the window · Cyber Monday Nov 30; Mastercard has Black Friday electronics sales +7.9% · jobs Dec 4, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · Nasdaq-100 reconstitution announcement ~Dec 11 (EST.) · last ex-dividend Nov 12 ($0.27), none before expiry · next earnings date n/a (none on Nasdaq before expiry)",
    iv: "IV ~24% (Dec 18 ATM; 335P 30%), ~23% (Jan 15 ATM), against ~74% on NVDA · IVR n/a · no earnings before expiry · 1σ to Dec 18 ±$19.8 (±5.5%), to Jan 15 ±$29.7", liq: "A — Fri half-day session ~585k contracts (P/C 0.83), 20d avg ~51.5M shares/day; OI 13,985 / 19,131 on the Dec 335P/325P, 67,876 / 96,335 on the Jan 360C/380C, 21,470 on the Jan 370C; legs 6.0–8.2% wide, ≤$0.11 on the options under $2.50 [Nasdaq option chain, Nov 27 close; Nasdaq historical data]",
    thesis: "CARRIED with the same strikes: AAPL closed $358.54 against the ~$359.20 used on Friday, so the put credit spread is slightly in profit and the call spreads are near breakeven. Apple is the relative-strength name inside a broken tech tape: +4.3% in a month while QQQ fell 10.3%, above its 50-day ($343.48) and 200-day ($304.82), RSI 60, and 0.6% below its 52-week high ($360.83). It carries none of the AI-debt or export-control overhangs driving NVDA, and its options price ~24% IV, so a put credit spread below the 50-day and call debit spreads through the high are cheap to structure; near-term estimates are rising (quarter 4 up / 2 down). Risk: there is no dated catalyst; the consensus target ($343.69) is below the price with 6 sells; full-year estimates were revised 3 up / 8 down; Section 301 names China; and it lagged Friday's rally (+0.8% vs QQQ +2.7%), so it can be a funding source if beaten-down tech keeps bouncing. Invalid below $342 (the Nov 20 close, $342.56, and the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $335P / buy $325P (mids 1.845 − 1.115) · Dec 18 '26 · credit $0.73 · capital ~$927 · max profit ~$73 · BE $334.27 · R:R 1:0.08 · POP ~86% · exit +50% (buy back ~$0.36) / stop on a close below $342; close by Dec 11 (7 days to expiry) — income tier: short strike at ~1.19σ (Δ −0.14), below the 50-day ($343.48) and the Nov 20 low ($340.56); profits if AAPL simply holds $335 for three weeks" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $360C / sell $380C (mids 11.975 − 3.650) · Jan 15 '27 · debit $8.32 · capital ~$832 · max profit ~$1,168 · BE $368.32 · R:R 1:1.40 · POP ~38% · exit +75–100% (~$14.56–16.64) / stop −50% (~$4.16) or a close below $342 — at-the-money long (Δ +0.52) through the 52-week high ($360.83), short leg at ~0.72σ; January gives time past the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $370C / sell $380C (mids 6.900 − 3.650) · Jan 15 '27 · debit $3.25 · capital ~$325 · max profit ~$675 · BE $373.25 · R:R 1:2.08 · POP ~32% · exit +75–100% (~$5.69–6.50) / stop −50% (~$1.62) or a close below $342 — breakout bet (long Δ +0.38); a spread rather than a long call because IV rank could not be sourced and the $390+ calls quote wider than 10%" },
    ] },
  { ticker: "AMZN", name: "Amazon", rank: 5, spot: "$254.12 (Fri Nov 27 close, +3.96%; no pre-mkt, Sunday) [Nasdaq / StockAnalysis]", sentiment: "Bullish",
    catalyst: "AWS re:Invent Nov 30 – Dec 4 (CONFIRMED by AWS): CEO Matt Garman keynote Tue Dec 1, 8:30 am PT; Data & AI keynote Wed Dec 2 · Cyber Monday Nov 30 (Adobe forecast $15.1B, +6.2%) after a record Black Friday ($13.1B, +11%; Mastercard e-commerce +13.4%) · jobs Dec 4, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · no dividend · next earnings date n/a (none on Nasdaq before expiry)",
    iv: "IV ~42% (Dec 18 ATM; 230P 48%, 275C 39%) · IVR n/a · no earnings before expiry; implied move for re:Invent n/a · 1σ to Dec 18 ±$24.2 (±9.5%)", liq: "A — Fri half-day session ~425k contracts (P/C 0.48), 20d avg ~55.4M shares/day; OI 15,934 / 12,662 on the Dec 230P/220P, 9,682 / 27,600 on the Dec 255C/275C, 11,098 / 31,259 on the Dec 265C/280C; legs 2.6–7.8% wide, ≤$0.17 on the options under $2.50 [Nasdaq option chain, Nov 27 close; Nasdaq historical data]",
    thesis: "NEW. Amazon has two dated catalysts in the next two sessions: Cyber Monday after a Black Friday that beat Adobe's forecast (+11% vs +9.2%; Mastercard e-commerce +13.4%), and the re:Invent CEO keynote on Tuesday. The stock rose 4.0% on Friday to $254.12, reclaiming its 200-day ($246.03) and closing just under its 50-day ($255.17) and Monday's close ($255.39); RSI is a neutral 49. With IV at ~42%, the income tier sells a put spread below Wednesday's $235.96 low and the directional tiers use call spreads to cut vega. Risk: estimates are falling (quarter 1 up / 8 down, full year 2 up / 7 down in four weeks), the stock failed at $255–262 on Nov 23–24 and is still below its 50-day, the Bank of England's warning on hyperscaler AI financing applies to AWS capex, and keynotes are often sell-the-news; the sell side is already all-in (41 buys, target $326.15). Invalid below $244 (Wednesday's close, $244.43, and back under the 200-day). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $230P / buy $220P (mids 2.475 − 1.415) · Dec 18 '26 · credit $1.06 · capital ~$894 · max profit ~$106 · BE $228.94 · R:R 1:0.12 · POP ~84% · exit +50% (buy back ~$0.53) / stop on a close below $244; close by Dec 11 (7 days to expiry) — income tier: short strike at ~1.0σ (Δ −0.16), below Wednesday's $235.96 low and the 200-day ($246.03); harvests ~48% put IV around re:Invent" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $255C / sell $275C (mids 9.525 − 2.400) · Dec 18 '26 · debit $7.12 · capital ~$712 · max profit ~$1,288 · BE $262.12 · R:R 1:1.81 · POP ~36% · exit +75–100% (~$12.46–14.24) / stop −50% (~$3.56) or a close below $244 — at-the-money long (Δ +0.51), short leg at ~0.86σ, above the Nov 19 high ($274.00); expires after re:Invent, payrolls, the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $265C / sell $280C (mids 5.150 − 1.560) · Dec 18 '26 · debit $3.59 · capital ~$359 · max profit ~$1,141 · BE $268.59 · R:R 1:3.18 · POP ~27% · exit +75–100% (~$6.28–7.18) / stop −50% (~$1.79) or a close below $244 — pays only on a break above the Nov 23 high ($262.48) (long Δ +0.35, short leg at ~1.07σ); a spread, not a long call, because IV is ~42%" },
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
// today line sits on the boundary between Nov 29 and Nov 30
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Sunday, Nov 29 2026 — Week-ahead edition (markets closed; stock and option quotes = Fri Nov 27 half-day close, 1:00 pm ET)</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Nov 29)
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
