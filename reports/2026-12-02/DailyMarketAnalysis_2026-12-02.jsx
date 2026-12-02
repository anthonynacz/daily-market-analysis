import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Wednesday, December 2, 2026 — trading-day edition, built ~2–4 am ET, before the 4:00 am pre-market session opens.
 * Stock and option quotes = Tue Dec 1 close: closes from Yahoo daily bars cross-checked with the Nasdaq quote API;
 * option bid/ask, open interest and volume from the Nasdaq option chain (Dec 1 session); per-strike IV and delta are computed
 * from those mids (Black-Scholes); expiry IV, IV rank and 20-day option volume from OptionCharts. No pre-market stock quotes
 * existed at build time; the overnight read is index futures (S&P flat, Nasdaq-100 −0.2%) and 8:00 pm ET after-hours prints.
 * Re-price every idea at the open.
 * Window: last 3 days (Nov 29) → coming 2 weeks (Dec 16).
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

// 18-day axis: Nov 29 .. Dec 16 (last 3 days → coming 2 weeks). Today = index 3 (Dec 2).
const DAYS = [
  { idx: 0, date: "Nov 29", dow: "Sun" },
  { idx: 1, date: "Nov 30", dow: "Mon" },
  { idx: 2, date: "Dec 1", dow: "Tue" },
  { idx: 3, date: "Dec 2", dow: "Wed" }, // TODAY
  { idx: 4, date: "Dec 3", dow: "Thu" },
  { idx: 5, date: "Dec 4", dow: "Fri" },
  { idx: 6, date: "Dec 5", dow: "Sat" },
  { idx: 7, date: "Dec 6", dow: "Sun" },
  { idx: 8, date: "Dec 7", dow: "Mon" },
  { idx: 9, date: "Dec 8", dow: "Tue" },
  { idx: 10, date: "Dec 9", dow: "Wed" },
  { idx: 11, date: "Dec 10", dow: "Thu" },
  { idx: 12, date: "Dec 11", dow: "Fri" },
  { idx: 13, date: "Dec 12", dow: "Sat" },
  { idx: 14, date: "Dec 13", dow: "Sun" },
  { idx: 15, date: "Dec 14", dow: "Mon" },
  { idx: 16, date: "Dec 15", dow: "Tue" },
  { idx: 17, date: "Dec 16", dow: "Wed" },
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
  { id: "t1", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Mon Nov 30 close: Nasdaq-100 +1.27% to 27,065.43 and S&P 500 +0.65% to 7,344.73, led by Alphabet, +7.35% to $295.16 (from $274.96). November still ended −3.1% for the S&P, its worst November since 2008 [Yahoo daily bars; CNBC]", tickers: "GOOGL · QQQ · SPY",
    rec: "HOLD: the first leg of the rebound; GOOGL has since added another 1.6%. The pre-gap close ($274.96) is the level that keeps the move intact." },
  { id: "t2", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 1 close: semis lead a second day. SOX +4.71% to 9,883.19, Nasdaq-100 +1.69% to 27,523.77, Nasdaq Composite +1.31% to 24,800.05. AMD +8.4% to $463.70 (Waymo picked its chips), Micron +6.0% to $731.58, Intel +5.6%, Broadcom +5.4% to $341.86, Palantir +7.2%, Dell +7.5% ($60B of AI orders for a second quarter). SOX fell 11.7% in November [Nasdaq index page; TheStreet Pro; BigGo; Yahoo daily bars]", tickers: "SMH · AMD · MU",
    rec: "HOLD, do not chase: SMH ($467.13) is up 18.6% from its 20-day low yet still 12.5% under its 50-day ($533.65). This is a sharp bounce inside a downtrend; buyers get a better entry on a pullback that holds $440." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Tue Dec 1 AMC: Marvell FQ3 beat and raised, then fell. Revenue a record $3.155B (+52%), EPS $1.11 vs $1.10 consensus; FQ4 guide $3.9B ±5% vs $3.73–3.75B consensus and EPS $1.47 vs ~$1.36; FY28 revenue outlook raised above $22B. Shares closed +6.03% at $153.67 before the print and fell 2% to 5.5% after hours by source (about $145.24 on the low read), blamed on the run-up and dilution from the all-stock Lumentum deal [BigGo; Investing.com; CNBC]", tickers: "MRVL · AVGO · CRDO",
    rec: "WATCH: a beat-and-raise sold after a 17% three-day run sets a high bar for Broadcom on Dec 9. MRVL holds its trend above $144.93 (Monday's close); below it, $131 is next." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Tue Dec 1 AMC software and infrastructure prints: GitLab +22–25% after hours (EPS $0.24 vs $0.20, FY guide raised); Box about +4%; Okta about −8% (beat, but Q4 EPS guide $0.97–0.99 vs $1.03); MongoDB −4% to −9.6% by source (gross margin 74.6% vs 74.9%); Credo −6% despite a beat and a guide of $645–655M vs $643M; NetApp −1% to +3% by source. Rubrik fell 14–19% in Tuesday's session after Monday's report [CNBC; Investing.com; Finviz; Benzinga; TheStreet]", tickers: "OKTA · MDB · GTLB",
    rec: "WATCH: beats are being sold on any guide or margin blemish, which is the set-up for Salesforce and Snowflake tonight. Avoid buying software into prints; wait for the reaction." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Tue Dec 1: Jensen Huang's closed-door House interview ran about 11–12 hours. Chair Mast accused him of \"willful blindness\"; Ranking Member Meeks said Huang admitted under oath that some Nvidia chips were diverted to China (the Democrats' account; no Nvidia response found). A transcript is expected within days. Separately Semafor reported the administration floated taking a government stake, and NVDA closed +2.70% at $156.67 after being up about 4.5% early [NBC; House Foreign Affairs releases; CNBC; Kotak Neo]", tickers: "NVDA · SMH · AMD",
    rec: "WATCH: two opposing headlines in one day. Yesterday's bearish NVDA play is dropped (+2.7% against it); the name is tradeable again only below $149.30 (bearish) or above $166 (bullish)." },
  { id: "t6", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 1: AWS re:Invent CEO keynote, with Sam Altman on stage: Ergo open-weight model, Greenlight guardrails for agents, IAM for Agents, Trainium 4 UltraServers. Amazon closed +1.45% at $262.48 after being down over 1% early. It also priced $13B of 0.75% convertible notes due 2030 (conversion price about $341.23, a 30% premium; closes Dec 4) [ITPro; tbreak; RTTNews; Yahoo daily bars]", tickers: "AMZN · MSFT",
    rec: "BUY/HOLD AMZN above $246.65 (200-day): it reversed an early loss on keynote day and closed above its 50-day ($255.36) again; see the AMZN play." },
  { id: "t7", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 1: Microsoft −2.41% to $475.46, its lowest close since August, on a day the Nasdaq-100 rose 1.69%. Reported causes conflict: a Halo Studios closure and a dispute with Anthropic (TheStreet Pro) or Amazon's new AI productivity suite (other outlets). Accenture −4.5% and Workday −3.6% also fell; Oracle −1.10% to $109.23 [TheStreet Pro; Yahoo daily bars; Nasdaq API]", tickers: "MSFT · ORCL · ACN",
    rec: "SELL rallies: MSFT is the mega-cap not taking part in the rebound (RSI 34, 8.4% under its 50-day, $518.80). Bearish below $493; a bear put spread toward the 200-day ($446.13) fits, see the MSFT play." },
  { id: "t8", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Wed Dec 2 AMC: Salesforce FQ3 (cons. EPS $3.43–3.45, revenue $11.46B; implied move 9.0% to 11.6% by source; up after 3 of its last 4 reports) and Snowflake FQ3 (cons. EPS $0.60, revenue $1.65B; implied move 12.9–15.3%; last four reactions 3 up / 1 down). Also C3.ai and Netskope. Nvidia's general counsel is interviewed by the House today. CRM closed $194.49, SNOW $299.72 [Finviz; Zacks; Benzinga; TipRanks; Yahoo daily bars]", tickers: "CRM · SNOW · AI",
    rec: "WATCH, no position into the prints: this week's software beats were sold on guide and margin detail. CRM is under its 200-day ($197.88); a miss puts $180 in play. SNOW must clear $310 (20-day high)." },
  { id: "t9", ind: "tech", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 3, 10:00 am ET: Senate Banking hearing on US chip export controls, Dirksen 106; Huang is reported as the sole witness (secondary sources; the committee page was not retrieved this run). After the close (calendar-listed, not IR-confirmed): DocuSign (cons. EPS $1.18), Samsara ($0.19), UiPath ($0.19), SentinelOne ($0.09), Guidewire ($0.74) [FourWeekMBA; ZeroHedge calendar; Finviz]", tickers: "NVDA · SMH · DOCU",
    rec: "WATCH: the public hearing follows a hostile closed-door session, but the stock rose through that. No lean; NVDA is bearish below $149.30 and squeezes above $166." },
  { id: "t10", ind: "tech", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: Synopsys FQ4 AMC, call 5:00 pm ET (cons. EPS $4.12, revenue $2.56B; implied move 7.5% to 10.5% by source; last six reactions 2 up / 4 down). Microsoft annual shareholders meeting, 8:30 am PT, virtual (CONFIRMED in Microsoft's proxy materials): directors, say-on-pay, auditor and four shareholder proposals. SpaceX 180-day lockup expires after the close (EST.; one tracker says Dec 9) [Finviz; MarketBeat; Earnings-Watcher; microsoft.com; stockanalysis]", tickers: "SNPS · MSFT · SPCX",
    rec: "WATCH: SNPS history leans down but 4 of 6 is short of a lean. The MSFT meeting is rarely a price event; management comments on AI spending are the thing to listen for." },
  { id: "t11", ind: "tech", dayIdx: 10, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9 AMC: Broadcom FQ4, call 5:00 pm ET (cons. EPS $3.82–3.84, revenue $34.66–34.9B; guide $34.8B with AI semis $21.7B). Last eight next-day reactions 4 up / 4 down, 3 of the last 4 down. Peers Marvell and Credo both beat, guided above and fell after hours on Dec 1. AVGO closed $341.86, +9.0% in five sessions and back above its 50-day ($338.77). The FOMC decision lands the same afternoon [Finviz; MEXC; Investing.com; Yahoo daily bars]", tickers: "AVGO · NVDA · MRVL",
    rec: "HOLD/WATCH: history is an even split and the peer read-through (sold on beats) is offset by a strong run-up, so no lean. A guide above the $21.7B AI line targets the 200-day ($367.21); a miss retests $312." },
  { id: "t12", ind: "tech", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 9 AMC: Adobe FQ4, call 5:00 pm ET (cons. EPS $6.33, revenue $6.83B; guide $6.30–6.35 and $6.80–6.85B). Implied move ±9.5% to ±11.0% by source; last five reactions 2 up / 3 down. First report under new CEO Anil Chakravarthy, with first FY27 targets expected. ADBE closed $223.14, under its 50-day ($240.70) and 200-day ($245.31), RSI 39 [Earnings-Watcher; Unusual Whales; Senntric; Yahoo daily bars]", tickers: "ADBE",
    rec: "WATCH: downtrend plus a new CEO resetting targets is a real risk, but history is not one-sided. Bearish below $217 (20-day low); a bear put spread fits after the print, not into an IV rank of 78." },
  { id: "t14", ind: "tech", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11 after the close: Nasdaq-100 annual reconstitution announcement (per Reuters citing JPMorgan; no Nasdaq notice found). JPMorgan expects Anthropic (ANT) to be added, with about $12.7B of index buying, and CoreWeave deleted; at least five adds and deletes and about $83B of trading. Effective after the Dec 18 close [Reuters/JPMorgan; Dombey Capital]", tickers: "QQQ · ANT · CRWV",
    rec: "WATCH: expected adds are usually bought before the announcement, not after; avoid named deletion candidates until the list is out." },
  { id: "t15", ind: "tech", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 14 AMC: Oracle FQ2 (still EST.: no Oracle date release found; Nasdaq/Zacks, Finviz and Earnings-Watcher show Dec 14, other calendars Dec 9 or 10). Consensus conflicts: EPS $1.56 (Nasdaq/Zacks) vs $1.89 (Finviz); revenue $21.33B (Finviz). Implied move ±13.4% to ±16.1% by source; last five reactions 2 up / 3 down, 7 up / 9 down over 16. Interest cost rose 55% y/y to $1.4B [Nasdaq API; Finviz; Earnings-Watcher; Unusual Whales; Motley Fool]", tickers: "ORCL",
    rec: "SELL rallies: bearish while under $130, but there is no formal lean (history is near even and revisions are flat). A bear put spread expiring after the report fits an IV rank of 69; see the ORCL play." },
  { id: "t16", ind: "tech", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15: Anthropic's first IPO lockup tranche, up to 303M shares, becomes eligible for sale (second tranche Jan 5, 2027) [Motley Fool; stockanalysis]", tickers: "ANT · QQQ",
    rec: "WATCH: new supply arrives four days after the expected Nasdaq-100 add announcement, so index demand and insider supply collide; no position on the date alone." },
  { id: "e1", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Sun Nov 29: OPEC+ met on its 2027 production framework. Outcome as reported in the Dec 1 edition (no 2027 quotas, current targets kept through Q1 2027, framework deferred); a fresh search this run returned only pre-meeting coverage, so treat the detail as NOT re-verified [Dec 1 edition sources: AP, Reuters]", tickers: "USO · XLE · XOM",
    rec: "HOLD: with no supply decision, crude is trading Gulf security headlines, as Tuesday's 4.9% jump showed." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 1: WTI January settled $86.41 (+$4.01, +4.87%) and Brent February $94.79 (+4.81%) after Iran's Revolutionary Guards said three tankers hit mines leaving Hormuz (not independently confirmed) and the Saudi-led coalition intercepted two cruise missiles aimed at the Riyadh region. USO +4.42% to $143.55; XLE +1.40% to $63.09; Exxon only +0.38% to $162.11 [Reuters/Bloomberg figures via usnewsamerica; CNBC; Yahoo daily bars]", tickers: "USO · XLE · XOM",
    rec: "HOLD energy as a hedge, do not chase: equities lagged crude badly (XOM +0.4% vs WTI +4.9%) and XLE is still under its 50-day ($64.35). Buy only on a close above $64.50; XLE options were quoted 11–20% wide at the close and failed the liquidity gate." },
  { id: "e4", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Tue Dec 1 evening: API reported crude −1.191M bbl vs −0.41M expected, gasoline +2.908M, distillate +1.6M, SPR −3M to 270.5M; US output a record 14.065M bpd. Natural gas +5% to $3.55 on colder forecasts. Early Dec 2: WTI about $86.2–87.3 [Trading Economics; FinScans]", tickers: "USO · UNG · XLE",
    rec: "WATCH: a larger crude draw is offset by product builds and record output; the geopolitical premium, not inventories, is carrying the price." },
  { id: "e5", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 2, 10:30 am ET: EIA weekly petroleum report (CONFIRMED on eia.gov's schedule; no Street consensus sourced, API showed −1.19M crude). Reports also Dec 9 and Dec 16 [eia.gov; Trading Economics]", tickers: "USO · XLE",
    rec: "WATCH: confirmation of the API draw supports WTI above $85; a build would test how much of Tuesday's spike was headline-driven." },
  { id: "e7", ind: "energy", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: EIA Short-Term Energy Outlook (CONFIRMED on eia.gov). The current deck has Brent averaging $86 in 2027 and US output at 14.3M bpd [eia.gov]", tickers: "USO · XLE · XOM",
    rec: "WATCH whether the price deck is raised after the Hormuz incidents; a higher 2027 Brent path would help XLE reclaim its 50-day." },
  { id: "e8", ind: "energy", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: IEA Oil Market Report (CONFIRMED on iea.org) [iea.org]", tickers: "USO · XLE",
    rec: "WATCH the 2027 balance: the IEA's surplus estimate is the counterweight to the Gulf risk premium." },
  { id: "e9", ind: "energy", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 14: OPEC Monthly Oil Market Report (EST.; third-party calendars, opec.org returned an error) [MTS Insights; Trading Economics]", tickers: "USO · XLE",
    rec: "WATCH: the first OPEC demand view since the Nov 29 meeting; no trade on the report alone." },
  { id: "h1", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Mon Nov 30: Summit Therapeutics rose about 92% on its Phase 3 lung-cancer win over Keytruda, and Vertex fell 3.15% to $517.73 after the FDA extended its povetacicept review by about three months [Nasdaq historical API; prior-day coverage]", tickers: "SMMT · VRTX · XBI",
    rec: "HOLD: do not chase SMMT after a double; VRTX's delay is not a rejection and the stock steadied Tuesday (+0.39% to $519.73)." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 1: managed care sold off after a CMS memo warned Medicare Advantage insurers that winning lawsuits over 2027 star ratings could lower bonus payments on their other plans. Elevance −3.51% to $376.65, Centene −4.09% to $63.83, Molina −2.14%, CVS −1.88%, UnitedHealth −1.28% to $350.60; Oscar −7.46% on coverage-documentation risk for about 330,000 members. XLV −1.37% to $180.79, the worst sector [Finexus; Benzinga; GuruFocus; Nasdaq historical API]", tickers: "ELV · CNC · UNH",
    rec: "SELL rallies / WATCH: UNH is under its 50-day ($385.04) and 200-day ($370.54) with RSI 38; bearish below $341.88 (last week's low close). UNH options trade about 73k contracts a day, so a bear put spread is workable if that level breaks." },
  { id: "h3", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Tue Dec 1: large-cap pharma and medtech weak with no single cause sourced: AbbVie −2.15%, J&J −1.90%, Lilly −1.25% to $1,376.94, Intuitive −2.88%. BofA cut Novo Nordisk and GSK to Underperform; Wolfe cut Stryker and Zimmer to Underperform. Biotech held: XBI +0.06% to $160.36, Summit +15.04% to $23.48 [Daily Trade Alert; Nasdaq historical API; Yahoo daily bars]", tickers: "XLV · LLY · XBI",
    rec: "HOLD: money rotated from defensives into chips for a second day. XLV is still above its 50-day ($178.24); a close below $176.71 (20-day low) would turn the sector bearish." },
  { id: "h4", ind: "health", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3 AMC: Veeva FQ3 (consensus EPS conflicts, $1.68 on Nasdaq vs $2.34 on Finviz; implied ±10.8%) and Cooper FQ4 (EPS $1.07; ±9.4%), both calendar-listed. CORRECTION to earlier editions: there is no Exelixis FDA decision on Dec 3; the zanzalintinib target date was extended to Mar 3, 2027 [Nasdaq API; Finviz; Earnings-Watcher; OncLive]", tickers: "VEEV · COO · EXEL",
    rec: "WATCH: no lean on either print. COO fell 3.49% on Tuesday ahead of it, which lowers the bar slightly." },
  { id: "h5", ind: "health", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8 – Fri Dec 11: San Antonio Breast Cancer Symposium (CONFIRMED on sabcs.org). An FDA date for Alvotech's AVT16 biosimilar is listed for Dec 8 by one aggregator page and only as \"December\" by another, so it is unverified [sabcs.org; OncoDaily; CatalystAlert]", tickers: "XBI · ALVO",
    rec: "WATCH: the market-moving SABCS data are in Friday's general session; no position on the unverified Alvotech date." },
  { id: "h6", ind: "health", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: SABCS General Session 3 presents EMBER-3 final overall survival for imlunestrant, SERENA-4 for camizestrant plus palbociclib and a trastuzumab deruxtecan study (ADAPT-HER2-IV); sponsors are not named on the programme page [sabcs.org; OncoDaily]", tickers: "LLY · AZN · XBI",
    rec: "WATCH: oral SERD survival data are the read for the breast-cancer franchises; a single session rarely moves a large cap by itself." },
  { id: "h7", ind: "health", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12: FDA target date for Vanda's imsidolimab (CONFIRMED in the company's acceptance release; a Saturday, so action could come Friday). ASH annual meeting opens in New Orleans (Dec 12–15): myeloma briefing 7:30 am CT with MonumenTAL-6, MagnetisMM-5, EXCALIBER and MajesTEC-5; late-breakers are briefed Mon Dec 14 with the embargo lifting Tue Dec 15. Corcept's relacorilant date is Dec 17, outside the window [Nasdaq; Finviz; hematology.org; InvestorPlace]", tickers: "VNDA · XBI · JNJ",
    rec: "WATCH: a single-outcome FDA binary with no sourced signal; size any position for a total loss on a rejection." },
  { id: "f1", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 1 close: S&P 500 +0.81% to 7,404.20, back above its 200-day (7,359.67); Dow +0.22% to 50,935.33; Russell 2000 +0.54% to 2,766.06; VIX −12% to 19.26, below VIX3M (20.78). Best sectors XLK +2.3%, XLI +1.8%, XLC +1.5%, XLE +1.4%; worst XLV −1.4%, XLP −0.8%. About 62.8% of S&P members are above their 50-day (single source, exact day unstated) [CNBC; Trading Economics; Yahoo daily bars; MacroMicro]", tickers: "SPY · QQQ · IWM",
    rec: "HOLD: the index has recovered 7.6% from its 20-day low and regained the 200-day, but is still 2.4% under its 50-day (7,582) with yields at 5%. Add on a close above SPY $756 (50-day); hedge below $733 (200-day)." },
  { id: "f2", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 1, 10:00 am ET data came in hot: October JOLTS 7.739M vs about 7.44–7.46M expected, the highest since May 2024; ISM manufacturing 55.4 vs 55.0 (prices paid 70.2, down from 75.2); construction spending +1.7%. The 10-year closed at 5.056%, its first close above 5% since Nov 19, and the 2-year at 4.843% (2s10s about +21 bp). TLT closed $79.88, −2.0% on price (−1.6% after its $0.325 Dec 1 distribution), below its 50-day ($80.09) [Trading Economics; CNBC; Yahoo daily bars; Nasdaq API]", tickers: "TLT · IEF · SPY",
    rec: "SELL rallies in long bonds: strong labor demand into a Fed that hikes on Dec 9 keeps the long end heavy. Bearish on TLT below $81.50; see the TLT play. Friday's payrolls is the risk to that view." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Tue Dec 1: Fed Vice Chair Bowman told House Financial Services that the Basel III endgame and the GSIB surcharge will be finalised \"shortly\", with overall capital to \"modestly decrease\" (testimony CONFIRMED on federalreserve.gov). Banks did not respond: XLF −0.05% to $56.84, KRE −0.76% to $68.89 (RSI 39, under its 50- and 200-day) [federalreserve.gov; Yahoo daily bars]", tickers: "XLF · KRE · JPM",
    rec: "WATCH: capital relief that cannot lift regional banks on an up day is a warning. KRE is bearish below $68.14 (20-day low), but its options were quoted 20–130% wide at the close and failed the liquidity gate, so no options play." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Tue Dec 1: dollar index about 104.7, its highest since March 2025, with USD/JPY above 160. Gold about $3,612 (GLD −0.46% to $330.62, 17.7% under its 200-day). Bitcoin about $60,400; IBIT +3.86% to $34.19 but still 21% under its 50-day [Trading Economics; Yahoo daily bars]", tickers: "UUP · GLD · IBIT",
    rec: "AVOID gold and crypto longs while the dollar makes new highs and real yields rise; neither has reclaimed even its 20-day average." },
  { id: "f5", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 2: ADP November employment, 8:15 am ET (EST.; cons. +80k vs +86k; Goldman and Deutsche +75k). Bank of Montreal (cons. C$3.74) and Scotiabank (C$2.16) report before the open. Early futures: S&P flat, Nasdaq-100 −0.2% after Marvell's drop [ZeroHedge calendar; BNN Bloomberg/LSEG; Trading Economics]", tickers: "TLT · BMO · BNS",
    rec: "WATCH: after the JOLTS surprise, a strong ADP would push the 10-year further above 5%; only a large miss changes the picture before Friday." },
  { id: "f6", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3: jobless claims 8:30 am ET (EST.; cons. 190k vs 189k), ISM services 10:00 (EST.; 54.6 vs 54.5), factory orders (CONFIRMED on census.gov; +0.4% vs +1.9%). Treasury announces 3-, 10- and 30-year auction sizes. Royal Bank (cons. C$4.14), TD (C$2.49) and CIBC (C$2.52) report [ZeroHedge calendar; Census; Treasury; BNN Bloomberg/LSEG]", tickers: "TLT · SPY · RY",
    rec: "WATCH ISM services prices and the auction sizes; both feed the supply-and-inflation case against long bonds." },
  { id: "f7", ind: "finance", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Dec 4, 8:30 am ET: November jobs report (CONFIRMED on bls.gov). Consensus payrolls +90k vs +165k prior, unemployment 4.1%, hourly earnings +0.3% vs +0.4%; Goldman (+80k) and Deutsche (+75k) sit below consensus. UMich preliminary sentiment 10:00 (EST.; 53.0 vs 51.5). S&P quarterly rebalance announcement expected after the close (EST.; effective Dec 21) [BLS; ZeroHedge calendar; tickericons]", tickers: "TLT · SPY · IWM",
    rec: "WATCH: the hike is priced, so the print moves January's odds. A number near +90k after 7.7M job openings would be read as noise; a strong print sends TLT toward $78. No lean: only three comparable 2026 prints were sourced." },
  { id: "f8", ind: "finance", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7: 3-year note auction (CONFIRMED on Treasury's schedule) and consumer credit at 3:00 pm ET (CONFIRMED on federalreserve.gov). Alphabet goes ex-dividend ($0.22) [Treasury; Federal Reserve; Nasdaq API]", tickers: "TLT · IEF",
    rec: "WATCH the auction tail two days before the Fed; weak front-end demand would lift the whole curve." },
  { id: "f9", ind: "finance", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: 10-year note reopening (CONFIRMED on Treasury's schedule); trade balance and revised Q3 productivity, 8:30 am ET (CONFIRMED). Goldman Sachs US Financial Services Conference Dec 8–9: JPMorgan's CFO speaks Dec 9 at 10:00 am ET, Fifth Third the same morning (per company releases in search results; other bank slots n/a) [Treasury; Census; BLS; search results]", tickers: "TLT · XLF · JPM",
    rec: "WATCH mid-quarter comments on trading and credit; JPM ($324.11) is under its 50-day ($333.70) and 200-day ($325.40)." },
  { id: "f10", ind: "finance", dayIdx: 10, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9, 2:00 pm ET: FOMC decision and projections, press conference 2:30 (CONFIRMED on federalreserve.gov). CME FedWatch as quoted Dec 2: 88.4% for a 25 bp hike to 4.00–4.25% and 11.6% for 50 bp (the 50 bp odds range 5.7–11.6% by source; the live CME page was not retrieved). A January hike was priced 60–63% on Nov 25–27. Median S&P move on decision day 0.65%, with no directional edge [Federal Reserve; FinScans; Trading Economics; jorgai]", tickers: "TLT · SPY · KRE",
    rec: "WATCH the dots and the 50 bp dissent count: a path of two or more further 2027 hikes hurts TLT and small caps; a one-and-done tone squeezes both. No lean: the hike is priced and nothing sourced splits the outcome." },
  { id: "f11", ind: "finance", dayIdx: 11, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 10, 8:30 am ET: November CPI (CONFIRMED on bls.gov; no Street consensus found). Cleveland Fed nowcast, updated Dec 1: headline 0.00% m/m and 3.79% y/y, core +0.21% m/m and 2.87% y/y; its December headline is +0.41%. Also the 30-year bond reopening (CONFIRMED) and the end of the Fed blackout [BLS; Cleveland Fed; Treasury]", tickers: "TLT · SPY · QQQ",
    rec: "WATCH: a flat headline is the main risk to the bearish TLT view, though the nowcast predates Tuesday's 5% oil jump. No lean until there is a consensus to compare with." },
  { id: "f12", ind: "finance", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11, 11:59 pm ET: federal funding lapses (CONFIRMED via a CRS report on congress.gov); no new stopgap text as of Dec 1, and flood insurance authority expires the same day. One source has the Russell reconstitution taking effect after Friday's close [CRS; governmentshutdowntracker]", tickers: "SPY · IWM",
    rec: "HOLD: the first deadline was extended in all six midterm lame-duck sessions since 2002 (commentator's count); a lapse matters more for delayed data than for prices." },
  { id: "f13", ind: "finance", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: November PPI (CONFIRMED on bls.gov) [BLS]", tickers: "TLT · SPY",
    rec: "WATCH PPI as the follow-through to CPI, especially energy pass-through after the December oil spike." },
  { id: "f14", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16: November retail sales 8:30 am ET (CONFIRMED on census.gov), industrial production 9:15 (CONFIRMED on federalreserve.gov), business inventories 10:00, EIA weekly 10:30. Just outside the window: Micron FQ1 Thu Dec 17 AMC (company-announced per secondary reports) and quad witching with the S&P rebalance on Fri Dec 18 [Census; Federal Reserve; eia.gov; ScanX]", tickers: "XRT · SPY · MU",
    rec: "WATCH retail sales against the strong Cyber Week tallies; a miss would say the holiday strength was pulled forward by promotions." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Sun Nov 29: the WSJ reported Tesla and SpaceX are in talks on an all-stock merger; follow-up coverage puts the combination at about $3.4T, with special committees at both companies and no agreed exchange ratio. TSLA rose 3.43% to $413.73 on Monday [WSJ via follow-up coverage; TokenPost; Yahoo daily bars]", tickers: "TSLA · SPCX",
    rec: "HOLD/WATCH: the stock is trading the headline, not terms; see Tuesday's follow-through and Thursday's meeting." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 1: Adobe's final Cyber Monday tally was $15.6B, +9.5% y/y, above its $15.1B forecast and the first day over $15B; Cyber Week $48.6B (+9.9%), mobile 59% of sales, AI-referred traffic +91%. Amazon +1.45% to $262.48, Shopify +2.94% to $140.88 [Adobe newsroom; Chain Store Age; Nasdaq historical API]", tickers: "AMZN · SHOP",
    rec: "BUY/HOLD AMZN: the online tallies beat forecasts on both big days while store traffic fell; see the AMZN play for defined-risk structures." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 1: Tesla +2.59% to $424.46, a third straight gain and a five-month closing high. The WSJ says some involved want a SpaceX deal by Thursday's meeting; CLSA sees a 35% premium at four SpaceX shares per Tesla share, while Gary Black warns of \"massive dilution\" [Nasdaq historical API; HeyGoTrade; Benzinga]", tickers: "TSLA · SPCX",
    rec: "HOLD, do not add: TSLA is +10.1% in five sessions and 11.8% above its 50-day ($379.82) into a meeting with no merger vote on the agenda. Buy pullbacks toward $400, not the headline." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 1: defensives and discounters sold again. Walmart −2.06% to $127.35, Dollar General −2.57% to $134.43 two days before earnings, Signet −4.70%, Nike −2.51% to $35.36, McDonald's −2.37%, XLP −0.76%, XRT −0.77%. BMO rates Nike, Deckers and Lululemon Underperform and called Lululemon's Black Friday \"the most promotional we have ever seen\"; footwear visits −6.8%, apparel −2.5%. November auto sales were mixed (Honda +3.1%, Hyundai −11.8%, Kia +1.0%; SAAR n/a) [Nasdaq historical API; Nexus Retail note; Korea Times]", tickers: "WMT · DG · NKE",
    rec: "SELL strength / WATCH: strong online totals are not reaching store-based retailers. WMT is fine above $123 (20-day low) as a holding, but it is no longer leadership." },
  { id: "c5", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 2 BMO: Macy's Q3, call 8:00 am ET (CONFIRMED by company release; cons. EPS −$0.16, revenue about $4.71B; implied ±8.5–8.7%; last six reactions 3 up / 3 down; revisions 2 up / 0 down). Signet also reports (secondary; EPS $0.84; ±14.4%). M closed $24.78 [Finviz; Benzinga; Earnings-Watcher; Nasdaq API]", tickers: "M · SIG",
    rec: "WATCH: history is an even split; Tuesday's 4.7% drop in Signet shows nerves about store-based holiday demand." },
  { id: "c6", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 2 AMC: Five Below Q3, call 4:15 pm ET (cons. EPS $1.18, revenue $1,243M, +19.7%; implied ±12.0%; last six reactions 4 up / 2 down; revisions 3 up / 0 down) and American Eagle (secondary; EPS $0.49; ±12.7%; last three reactions all down). FIVE closed $213.24 (−1.30%) [Zacks; Earnings-Watcher; Nasdaq API]", tickers: "FIVE · AEO",
    rec: "WATCH/BUY on confirmation only: estimates are rising for FIVE, but it reports tonight and the stock is under its 50-day; a beat should reclaim $228, a miss tests $209.50." },
  { id: "c7", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "BULLISH", conf: 1, basis: "EPS revisions 1 up / 0 down over four weeks [Nasdaq API]; rose after 4 of its last 6 reports [Earnings-Watcher]",
    headline: "Thu Dec 3 BMO: Dollar General Q3 (CONFIRMED by its Nov 5 release; cons. EPS $1.40, revenue $11,134M, +4.6%; implied ±8.5%). Kroger the same morning (EST.; EPS $1.17; ±5.5%; last six reactions 4 up / 2 down), plus PVH ($2.60; ±12.1%), Hormel and Brown-Forman (secondary). DG closed $134.43 after a 2.57% drop [Finviz; Zacks; Earnings-Watcher; Nasdaq API]", tickers: "DG · KR · PVH",
    rec: "WATCH: the lean is up and the pre-print dip lowers the bar, but DG options failed the liquidity gate in the last edition, so shares only; buy above $139.30, wrong below $130." },
  { id: "c8", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3 AMC: Ulta Beauty Q3, call 4:30 pm ET (CONFIRMED by company release; cons. EPS $5.60–5.65; implied ±8.1%). The last three reports were all followed by declines (−4.2%, −4.8%, −14.2%) while revisions are 4 up / 0 down. ULTA closed $644.64 [Finviz; Earnings-Watcher; Nasdaq API]", tickers: "ULTA",
    rec: "WATCH: rising estimates against a sell-the-news history is a real conflict, so no lean." },
  { id: "c9", ind: "consumer", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 3, 3:00 pm CT: Tesla annual shareholder meeting, Austin and virtual (CONFIRMED per the proxy): directors Musk, Denholm and Straubel, say-on-pay and the auditor; no merger vote. The WSJ reports some involved want a SpaceX agreement announced by the meeting [DEF 14A via search; Not a Tesla App; WSJ via secondary]", tickers: "TSLA · SPCX",
    rec: "WATCH: a deal announcement and a no-news meeting point in opposite directions and the stock is up 10% in a week, so no lean. Support $400; TSLA IV rank is only 25, so any trade here is a defined-risk spread sized small." },
  { id: "c10", ind: "consumer", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8 BMO: AutoZone FQ1 (cons. EPS $36.04; implied ±6.9%; last six reactions 1 up / 4 down / 1 flat; revisions 1 up / 0 down). Also Ollie's ($0.77), Academy ($1.21) and Casey's AMC ($5.92), all secondary; GameStop Dec 8 or 9, unconfirmed. Toll Brothers reports Mon Dec 7 AMC (EPS $4.88) [Nasdaq API; Earnings-Watcher; TipRanks]", tickers: "AZO · TOL · OLLI",
    rec: "WATCH: AZO's history leans down but falls short of the 70% rule and estimates are edging up, so no formal lean; its share price is too high for $1,500 defined-risk structures." },
  { id: "c11", ind: "consumer", dayIdx: 9, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "BMO channel check: its most promotional Black Friday on record, rated Underperform [Nexus Retail note, Dec 1]; fell after 4 of its last 6 reports [Earnings-Watcher]",
    headline: "Tue Dec 8 AMC: Lululemon Q3 (date per the company's Nov 24 release as carried by calendars; cons. EPS now $0.98, inside the $0.93–0.98 guide; implied ±11.3%; last six reactions 2 up / 4 down: −17.4%, −8.6%, +3.8%, +9.6%, −18.6%, −19.8%). LULU closed $103.89 (+2.80%), 17.5% under its 200-day ($125.90) [Nasdaq API; Earnings-Watcher; Yahoo daily bars]", tickers: "LULU",
    rec: "SELL rallies: bearish below $100 (20-day low). IV rank is 78 and the chain was too wide for the liquidity gate last edition, so if traded at all use a bear put spread after the print." },
  { id: "c12", ind: "consumer", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 10 AMC: Costco FQ1 (EST.; the IR events page loaded empty; cons. EPS $4.89; implied ±4.5%; last six reactions 3 up / 2 down / 1 flat). October sales were +12.6%. Campbell's reports Wed Dec 9 BMO (per company headline; EPS $0.44) and Chewy likely the same morning. COST closed $1,077.06 [Nasdaq API; Earnings-Watcher; Costco release; Yahoo]", tickers: "COST · CPB · CHWY",
    rec: "HOLD: no lean; COST is 6.7% above its 50-day ($1,009.32), so a merely in-line quarter may not be enough." },
  { id: "c13", ind: "consumer", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15: Lennar FQ4 (EST., time n/a; cons. EPS $1.44). General Mills (Dec 17) and Darden (Dec 18) fall just outside the window [Nasdaq API; Earnings-Watcher]", tickers: "LEN · ITB",
    rec: "WATCH: with the 10-year back above 5%, order and incentive commentary matters more than the quarter; no position without a confirmed date." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 1, spot: "$79.88 (Tue Dec 1 close, −2.00% on price, −1.6% after the $0.325 Dec 1 distribution; after-hours $79.88 at 8:00 pm ET; pre-mkt n/a at ~2 am ET, 10-yr ~5.07% early Dec 2) [Yahoo / Nasdaq API]", sentiment: "Bearish",
    catalyst: "ADP TODAY 8:15 am ET (EST.) · claims and ISM services Thu Dec 3 · November jobs Fri Dec 4, 8:30 am ET (CONFIRMED; cons. +90k) · 3-yr, 10-yr and 30-yr auctions Dec 7, 8 and 10 (CONFIRMED) · FOMC Wed Dec 9, 2:00 pm ET (CONFIRMED; +25 bp priced ~88%, +50 bp ~12%) · CPI Thu Dec 10 (CONFIRMED) · PPI Dec 15, retail sales Dec 16 (CONFIRMED) · distributions: ex-date Dec 1 ($0.325) has passed; a further December ex-date is EST. (not listed); no short leg is in the money",
    iv: "IV ~12.1% (Jan 15 expiry; 84C 13.6%, 77P 11.9%) · IVR 41, IV percentile 71 · no earnings (ETF); payrolls, FOMC and CPI are the binaries, implied move n/a · 1σ to Jan 15 ±$3.35 (±4.2%)", liq: "A — 20d avg ~674k contracts/day (Tue 658k, P/C 0.53), 20d avg ~39.5M shares/day; OI 68,970 / 39,038 on the Jan 84C/87C, 120,141 / 45,620 on the Jan 80P/77P, 142,366 on the Jan 79P; every leg $0.01–0.04 wide (1–10% of mid) [Nasdaq option chain, Dec 1 close; OptionCharts]",
    thesis: "CARRIED and re-struck (then $81.51, now $79.88, −2.0%: working). Tuesday's data broke the range: JOLTS 7.739M vs ~7.45M expected and ISM 55.4 sent the 10-year to 5.056%, its first close above 5% since Nov 19, and TLT closed under its 50-day ($80.09) and 4.8% under its 200-day ($83.91), RSI 43, with a Fed hike on Dec 9 (12% odds of 50 bp) and three coupon auctions around it. Risk: the easy part of the move is done; payrolls consensus is only +90k with Goldman and Deutsche lower, the Cleveland Fed nowcast has November headline CPI at 0.00%, and the 20-day low at $79.11 is close support. Invalid on a close above $81.50 (Monday's close, $81.51). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $84C / buy $87C (mids 0.28 − 0.105) · Jan 15 '27 · credit $0.18 · capital ~$282 · max profit ~$18 · BE $84.18 · R:R 1:0.06 · POP ~85% · exit +50% (buy back ~$0.09) / stop on a close above $81.50; close by Jan 8 (7 days to expiry) — income tier: short strike at ~1.23σ (Δ +0.15), above the 200-day ($83.91); the credit is small because IV is only ~12%" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $80P / sell $77P (mids 1.345 − 0.34) · Jan 15 '27 · debit $1.00 · capital ~$100 · max profit ~$200 · BE $79.00 · R:R 1:2.00 · POP ~41% · exit +75–100% (~$1.75–2.00) / stop −50% (~$0.50) or a close above $81.50 — at-the-money long (Δ −0.51), short leg at ~0.86σ; spans payrolls, the auctions, the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Long Put (OTM)", text: "Buy $79P (mid 0.89) · Jan 15 '27 · debit $0.89 · capital ~$89 · max profit ~$7,811 (to zero) · BE $78.11 · R:R n/a (uncapped) · POP ~31% · exit +75–100% (~$1.56–1.78) / stop −50% (~$0.45) or a close above $81.50; close by Jan 5 (10 days to expiry) — a long put is acceptable with IV rank 41 and IV near 12% (Δ −0.39, 44 days); pays on a break of the 20-day low ($79.11)" },
    ] },
  { ticker: "MSFT", name: "Microsoft", rank: 2, spot: "$475.46 (Tue Dec 1 close, −2.41%; after-hours $476.16 at 8:00 pm ET; pre-mkt n/a at ~2 am ET, Nasdaq-100 futures −0.2%) [Yahoo / Nasdaq API]", sentiment: "Bearish",
    catalyst: "No company earnings in the window: next report date n/a (Zacks has none), so none before Jan 15 is assumed, not confirmed · annual shareholders meeting Tue Dec 8, 8:30 am PT (CONFIRMED) · software read-throughs: Salesforce and Snowflake TONIGHT, Adobe Dec 9 AMC, Oracle Dec 14 (EST.) · jobs Dec 4, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · last ex-dividend Nov 19 ($0.98); no ex-date before expiry is listed",
    iv: "IV ~31.5% (Jan 15 expiry; 530C 29.4%, 450P 33.1%), ~33.9% (Dec 18) · IVR 48, IV percentile 67 · no earnings before expiry (date n/a); implied move n/a · 1σ to Jan 15 ±$52.0 (±10.9%)", liq: "A — 20d avg ~484k contracts/day (Tue 576k, P/C 0.66), 20d avg ~29.5M shares/day; OI 10,968 / 23,855 on the Jan 530C/540C, 6,614 / 19,529 on the Jan 480P/450P, 6,414 / 8,811 on the Jan 460P/430P; legs 3–9% wide [Nasdaq option chain, Dec 1 close; OptionCharts]",
    thesis: "NEW. Microsoft is the mega-cap not taking part in the rebound: it fell 2.41% to $475.46, its lowest close since August, on a day the Nasdaq-100 rose 1.69%, and is −3.5% in five sessions while the index is +2.9%. It sits 8.4% under its 50-day ($518.80) with RSI 34, enterprise software is being sold on beats this week (Okta, MongoDB, Rubrik) and Amazon used re:Invent to push into its productivity turf. Risk: the cited reasons for Tuesday's drop conflict and are thin; 34 of 38 analysts rate it Buy ($632 average target), quarter estimates are 1 up / 0 down, RSI 34 is near oversold and the 200-day ($446.13) is support, which is why the put spreads sell strikes at $450 and $430. Bearish equity calls have been the weak side of the last three editions, so size small. Invalid on a close above $493 (Nov 27 close, $492.85). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $530C / buy $540C (mids 4.15 − 2.925) · Jan 15 '27 · credit $1.23 · capital ~$877 · max profit ~$123 · BE $531.23 · R:R 1:0.14 · POP ~83% · exit +50% (buy back ~$0.61) / stop on a close above $493; close by Jan 8 (7 days to expiry) — income tier: short strike at ~1.05σ (Δ +0.17), above the 50-day ($518.80); profits if MSFT simply fails to recover its November breakdown" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $480P / sell $450P (mids 21.725 − 10.125) · Jan 15 '27 · debit $11.60 · capital ~$1,160 · max profit ~$1,840 · BE $468.40 · R:R 1:1.59 · POP ~45% · exit +75–100% (~$20.30–23.20) / stop −50% (~$5.80) or a close above $493 — near-the-money long (Δ −0.49), short leg just above the 200-day ($446.13), the realistic target (~0.49σ)" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $460P / sell $430P (mids 13.275 − 5.65) · Jan 15 '27 · debit $7.62 · capital ~$762 · max profit ~$2,238 · BE $452.38 · R:R 1:2.94 · POP ~33% · exit +75–100% (~$13.34–15.24) / stop −50% (~$3.81) or a close above $493 — OTM long (Δ −0.35) that needs a break of the 200-day; a spread, not a long put, because IV rank is 48 and put skew is rich (430P 34.6%)" },
    ] },
  { ticker: "AMZN", name: "Amazon", rank: 3, spot: "$262.48 (Tue Dec 1 close, +1.45%; after-hours $263.29 at 8:00 pm ET; pre-mkt n/a at ~2 am ET, Nasdaq-100 futures −0.2%) [Yahoo / Nasdaq API]", sentiment: "Bullish",
    catalyst: "AWS re:Invent continues through Dec 4 (press-dated): CEO keynote delivered Dec 1 · Adobe's final Cyber Monday tally $15.6B (+9.5%) and Cyber Week $48.6B (+9.9%), both above forecast · $13B convertible notes price Dec 1, close Dec 4 · jobs Dec 4, FOMC Dec 9, CPI Dec 10, retail sales Dec 16 (CONFIRMED) · no dividend · next earnings date n/a (Zacks has none), so none before Jan 15 is assumed, not confirmed",
    iv: "IV ~36.9% (Dec 18 expiry), ~33.5% (Jan 15 expiry; 230P 38.0%, 295C 32.1%) · IVR 39, IV percentile 53 · no earnings before expiry (date n/a); implied move n/a · 1σ to Dec 18 ±$20.3 (±7.7%), to Jan 15 ±$30.5 (±11.6%)", liq: "A — 20d avg ~800k contracts/day (Tue 838k, P/C 0.38), 20d avg ~49.5M shares/day; OI 14,934 / 24,440 on the Jan 230P/220P, 11,439 / 32,591 on the Dec 265C/280C, 71,580 / 15,476 on the Jan 275C/295C; legs 0–8% wide, ≤$0.18 on the options under $2.60 [Nasdaq option chain, Dec 1 close; OptionCharts]",
    thesis: "CARRIED and re-struck (then $258.74, now $262.48, +1.4%: working). Amazon reversed an early 1% loss on keynote day to close at $262.48, above its 50-day ($255.36) and 200-day ($246.65), RSI 54, +9.2% on the month while the Nasdaq-100 is −3.0%. Adobe's final Cyber Monday and Cyber Week tallies beat its own forecasts, options flow stayed call-heavy (P/C 0.38) and 41 of 42 analysts rate it Buy ($326 average target). Risk: the $13B convertible is new supply for hedgers to short against, quarter estimates are barely moving (1 up / 0 down), the stock stalled at $262–275 in November (20-day high $275.34), and a hot payrolls or hawkish Fed would hit long-duration growth first. Put quotes beyond 1σ are now inside 10% wide, so the income tier is a put credit spread again. Invalid on a close below $246 (the 200-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $230P / buy $220P (mids 2.50 − 1.47) · Jan 15 '27 · credit $1.03 · capital ~$897 · max profit ~$103 · BE $228.97 · R:R 1:0.11 · POP ~87% · exit +50% (buy back ~$0.52) / stop on a close below $246; close by Jan 8 (7 days to expiry) — income tier: short strike at ~1.06σ (Δ −0.13), below the 20-day low ($235.96) and the 200-day; close early if an earnings date before Jan 15 is announced" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $265C / sell $280C (mids 7.375 − 2.39) · Dec 18 '26 · debit $4.98 · capital ~$498 · max profit ~$1,002 · BE $269.98 · R:R 1:2.01 · POP ~35% · exit +75–100% (~$8.71–9.96) / stop −50% (~$2.49) or a close below $246 — near-the-money long (Δ +0.48), short leg at ~0.86σ, just above the 20-day high ($275.34); expires after payrolls, the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $275C / sell $295C (mids 7.55 − 2.56) · Jan 15 '27 · debit $4.99 · capital ~$499 · max profit ~$1,501 · BE $279.99 · R:R 1:3.01 · POP ~28% · exit +75–100% (~$8.73–9.98) / stop −50% (~$2.50) or a close below $246 — OTM long (Δ +0.38) at the 20-day high; a spread, not a long call, because IV rank is 39 and the January 275 strike carries the most open interest (71,580)" },
    ] },
  { ticker: "ORCL", name: "Oracle", rank: 4, spot: "$109.23 (Tue Dec 1 close, −1.10%; after-hours $108.80 at 8:00 pm ET; pre-mkt n/a at ~2 am ET) [Yahoo / Nasdaq API, which shows a $109.18 close: a $0.05 discrepancy]", sentiment: "Bearish",
    catalyst: "FQ2 earnings Mon Dec 14 AMC (EST.: Nasdaq/Zacks, Finviz and Earnings-Watcher date; other calendars Dec 9 or 10; no company release found) · cons. EPS $1.56 (Nasdaq/Zacks) vs $1.89 (Finviz) / rev $21.33B (Finviz) · Broadcom Dec 9 AMC read-through on AI capex · FOMC Dec 9, CPI Dec 10 (CONFIRMED) · ex-dividend date n/a (not returned by Nasdaq; check before holding a short call that goes in the money)",
    iv: "IV ~70.8% (Jan 15 expiry; 140C 69.1%, 90P 76.4%), ~90.8% (Dec 18) · IVR 69, IV percentile 92 · earnings before expiry: implied move ±13.4% to ±16.1% by source vs a ±9.7% average over 16 reports (last five: 2 up / 3 down) · 1σ to Jan 15 ±$26.9 (±24.6%)", liq: "A — 20d avg ~320k contracts/day (Tue 207k, P/C 0.74), 20d avg ~39.1M shares/day; OI 19,205 / 26,753 on the Jan 140C/150C, 14,404 / 14,546 on the Jan 110P/90P, 16,669 / 4,973 on the Jan 100P/85P; legs 2–6% wide, ≤$0.14 on the options under $2.50 [Nasdaq option chain, Dec 1 close; OptionCharts]",
    thesis: "CARRIED and re-struck (then $110.44, now $109.23, −1.1%: working, marginally). Oracle fell on a day the SOX rose 4.7% and AI infrastructure names rallied, and stays 14.5% under its 50-day ($127.71) and 28% under its 200-day ($151.70), −16.4% on the month, RSI 43. The balance sheet is the issue into an earnings report where capex funding is the question: interest cost is up 55% y/y to $1.4B. The Nov 30 record in its credit-default swaps was not re-sourced this run. Risk: options already price a ±13–16% earnings move against a ±9.7% average; 28 of 33 analysts rate it Buy ($242 average target); estimates are flat, not falling; a financing deal or strong bookings would squeeze a crowded short; and the earnings date is unconfirmed. With IV rank at 69 every tier is a spread. Invalid on a close above $130 (the 20-day high, $130.77, and above the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $140C / buy $150C (mids 2.39 − 1.415) · Jan 15 '27 · credit $0.98 · capital ~$902 · max profit ~$98 · BE $140.98 · R:R 1:0.11 · POP ~81% · exit +50% (buy back ~$0.49) / stop on a close above $130; close by Jan 8 (7 days to expiry) — income tier: short strike at ~1.15σ (Δ +0.19), 28% above spot and well outside the ±13–16% implied earnings move; it holds through the estimated Dec 14 report, where a gap up is the risk" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $110P / sell $90P (mids 11.075 − 3.425) · Jan 15 '27 · debit $7.65 · capital ~$765 · max profit ~$1,235 · BE $102.35 · R:R 1:1.61 · POP ~44% · exit +75–100% (~$13.39–15.30) / stop −50% (~$3.83) or a close above $130 — at-the-money long (Δ −0.45), short leg at ~0.72σ, below the 20-day low ($99.34); expires a month after the estimated report" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $100P / sell $85P (mids 6.50 − 2.37) · Jan 15 '27 · debit $4.13 · capital ~$413 · max profit ~$1,087 · BE $95.87 · R:R 1:2.63 · POP ~33% · exit +75–100% (~$7.23–8.26) / stop −50% (~$2.07) or a close above $130 — OTM long (Δ −0.31) that pays on a break of the $99.34 low; a spread, not a long put, because IV rank is 69 and earnings IV will be crushed" },
    ] },
  { ticker: "GOOGL", name: "Alphabet", rank: 5, spot: "$299.98 (Tue Dec 1 close, +1.63%; after-hours $297.76 at 8:00 pm ET; pre-mkt n/a at ~2 am ET, Nasdaq-100 futures −0.2%) [Yahoo / Nasdaq API]", sentiment: "Bullish",
    catalyst: "No dated company event in the window · sector read-throughs: Thursday's Senate export-controls hearing, Broadcom Dec 9 AMC (its custom-chip partner) · jobs Dec 4, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · ex-dividend Mon Dec 7, $0.22 (Nasdaq): the only short calls are out of the money · next earnings date n/a (Zacks has none), so none before Jan 15 is assumed, not confirmed",
    iv: "IV ~37.3% (Dec 18 expiry; 275P 41.1%), ~34.1% (Jan 15 expiry; 325C 33.3%) · IVR 44, IV percentile 60 · no earnings before expiry (date n/a); implied move n/a · 1σ to Dec 18 ±$23.4 (±7.8%), to Jan 15 ±$35.5 (±11.8%)", liq: "A — 20d avg ~579k contracts/day (Tue 517k, P/C 0.40), 20d avg ~39.9M shares/day; OI 7,171 / 6,736 on the Dec 275P/265P, 94,828 / 41,679 on the Jan 300C/325C, 25,096 / 7,860 on the Dec 310C/325C; legs 3–10% wide, ≤$0.17 on the options under $2.50 [Nasdaq option chain, Dec 1 close; OptionCharts]",
    thesis: "CARRIED and re-struck (then $295.16, now $299.98, +1.6%: working). Alphabet held Monday's 7.35% gap and added to it, +6.3% in five sessions and +7.2% on the month against a Nasdaq-100 that is −3.0%; communication services is the one-month sector leader (XLC +11.0% vs XLK −7.8%). It has neither Nvidia's export-control overhang nor Oracle's debt problem, and 29 of 33 analysts rate it Buy ($400 average target). Risk: it is still 4.6% under its 50-day ($314.61) and 10.7% under its 200-day ($336.04), quarter estimates are 0 up / 1 down, the $300–305 area (20-day high $304.97) capped it in November, and after-hours trade was already −0.7%. Invalid on a close below $275 (the pre-gap close, $274.96). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $275P / buy $265P (mids 1.94 − 0.945) · Dec 18 '26 · credit $0.99 · capital ~$901 · max profit ~$99 · BE $274.01 · R:R 1:0.11 · POP ~86% · exit +50% (buy back ~$0.49) / stop on a close below $275; close by Dec 11 (7 days to expiry) — income tier: short strike at ~1.07σ (Δ −0.14), at the pre-gap close ($274.96); profits if Monday's gap holds" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $300C / sell $325C (mids 15.05 − 5.60) · Jan 15 '27 · debit $9.45 · capital ~$945 · max profit ~$1,555 · BE $309.45 · R:R 1:1.65 · POP ~39% · exit +75–100% (~$16.54–18.90) / stop −50% (~$4.73) or a close below $275 — at-the-money long (Δ +0.54), short leg at ~0.71σ, above the 50-day ($314.61); January gives time past the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $310C / sell $325C (mids 5.40 − 1.995) · Dec 18 '26 · debit $3.41 · capital ~$341 · max profit ~$1,159 · BE $313.41 · R:R 1:3.40 · POP ~28% · exit +75–100% (~$5.97–6.82) / stop −50% (~$1.71) or a close below $275 — OTM long (Δ +0.36) for a fast break of the 20-day high ($304.97); a spread, not a long call, because IV rank is 44" },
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Wednesday, Dec 2 2026 — built ~2–4 am ET, before pre-market opens (futures: S&P flat, Nasdaq-100 −0.2%); stock and option quotes = Tue Dec 1 close</b> · window: last 3 days → next 2 weeks ·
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
