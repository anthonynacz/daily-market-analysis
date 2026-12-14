import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Monday, December 14, 2026 — TRADING DAY, built pre-market ~2:20 am ET (overnight-session quotes; the 4 am pre-market had not opened).
 * Stock closes, 50/200-day averages, RSI and 20-day volume computed from Nasdaq historical daily bars (Fri Dec 11 close), cross-checked
 * against StockAnalysis closes. Option bid/ask, open interest and volume from the Nasdaq option chain (Dec 11 session); per-strike IV and
 * delta computed from those mids (Black-76 on the put-call-parity forward, 35 days from Dec 11); IV rank, IV percentile and 30-day option
 * volume from OptionCharts. 1σ and POP use 32 days (Mon Dec 14 → Jan 15). USO traded +1.31% overnight, so its premiums are re-priced
 * at $130.56 with Friday's per-strike IV and labelled ESTIMATE; the other four moved less than 1% and keep Friday's mids.
 * Regime: RISK-OFF (S&P 500 −3.16% last week to 7,066.17, under its 50- and 200-day; VIX 23.25; Fed hiked Dec 9; 3 of 11 sectors above their 50-day).
 * Window: last 3 days (Dec 11) → coming 2 weeks (Dec 28).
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
  finance: { label: "Financials / Rates / Macro", color: "#a855f7" },
  consumer: { label: "Consumer / Retail", color: "#ef4444" },
};

const DIR = {
  BULLISH: { glyph: "↑", label: "Bullish" },
  BEARISH: { glyph: "↓", label: "Bearish" },
  MIXED:   { glyph: "↔", label: "Mixed / uncertain" },
};

// 18-day axis: Dec 11 .. Dec 28 (last 3 days → coming 2 weeks). Today = index 3 (Dec 14).
const DAYS = [
  { idx: 0, date: "Dec 11", dow: "Fri" },
  { idx: 1, date: "Dec 12", dow: "Sat" },
  { idx: 2, date: "Dec 13", dow: "Sun" },
  { idx: 3, date: "Dec 14", dow: "Mon" }, // TODAY
  { idx: 4, date: "Dec 15", dow: "Tue" },
  { idx: 5, date: "Dec 16", dow: "Wed" },
  { idx: 6, date: "Dec 17", dow: "Thu" },
  { idx: 7, date: "Dec 18", dow: "Fri" },
  { idx: 8, date: "Dec 19", dow: "Sat" },
  { idx: 9, date: "Dec 20", dow: "Sun" },
  { idx: 10, date: "Dec 21", dow: "Mon" },
  { idx: 11, date: "Dec 22", dow: "Tue" },
  { idx: 12, date: "Dec 23", dow: "Wed" },
  { idx: 13, date: "Dec 24", dow: "Thu" },
  { idx: 14, date: "Dec 25", dow: "Fri" },
  { idx: 15, date: "Dec 26", dow: "Sat" },
  { idx: 16, date: "Dec 27", dow: "Sun" },
  { idx: 17, date: "Dec 28", dow: "Mon" },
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
const LEAN_RECORD = { hits: 8, misses: 5, since: "2026-11-16" };

// ------------------------------------------------------------------ events
// dayIdx maps the event date onto the 9-day axis above.
const EVENTS = [
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Dec 11: chips bounced after Thursday's rout. SMH +3.27% to $427.03, QQQ +1.26% to $640.57, XLK +1.21% to $156.07. Broadcom +8.72% to $350.80 on 59.7M shares (20-day avg 32.3M), back above its 50-day ($334.60); Micron +6.62% to $756.75; AMD +3.15% to $420.28; Nvidia +1.56% to $127.53, still 31% under its 50-day ($184.84). SMH remains 15.7% below its 50-day ($506.41) [Nasdaq historical]", tickers: "AVGO · MU · SMH · NVDA",
    rec: "BUY AVGO only on defined risk: the one large AI name with a volume breakout above its 50-day; the rest of semis is a bounce inside a downtrend. See the AVGO play." },
  { id: "t2", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 11: software and AI-hardware integrators missed the bounce. Microsoft −0.38% to $439.91, a new 20-day closing low, 13.9% under its 50-day ($511.04) and 1.9% under its 200-day ($448.63); ServiceNow −5.50% to $75.55 on 39.5M shares (2.2x its 20-day average); Salesforce −2.87%; IGV −0.65% to $97.09. Dell −8.85% to $300.80 and CoreWeave −7.24% to $40.75 after Jensen Huang told a closed House Intelligence session on Dec 10 that Nvidia would keep ownership of systems supplied to regional clouds [Nasdaq historical; Fox Business / Chip Dispatch summaries]", tickers: "MSFT · NOW · DELL · CRWV",
    rec: "SELL rallies in MSFT: no bid on a +1.3% Nasdaq day. A bear put debit spread fits while it is under $448; see the MSFT play." },
  { id: "t3", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11, after the close: Nasdaq-100 annual reconstitution (CONFIRMED, Nasdaq release), effective before the open Mon Dec 21. Adds: Anthropic (fast entry), General Motors, Hilton, Kimberly-Clark, Medline. Deletes: Alnylam, CoreWeave, DexCom, Microchip, Old Dominion. ANT +4.68% to $121.64 on the day (+32.4% in 10 sessions; IPO price $83); MCHP +4.02% to $59.50 before the list. Anthropic was also added to the Russell US indexes (FTSE Russell notice). OpenAI launched GPT-6.3 Astra on Friday [Nasdaq release via Yahoo / StockTitan; FTSE Russell; Bloomberg headline; Nasdaq historical]", tickers: "ANT · CRWV · MCHP · QQQ",
    rec: "AVOID chasing the adds: ANT's index bid (Dec 18 close) collides with the Dec 15 lock-up release; deletions CRWV and MCHP face forced selling into Friday's close." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Sat Dec 12 – Sun Dec 13: weekend tech news was negative for Microsoft and Nvidia. Microsoft flagged a global Azure outage from ~17:30 UTC Sunday (an Azure Storage host agent failed across multiple regions, hitting VMs, SQL Database, Cosmos DB and Backup; no sign of a cyberattack, full restoration not confirmed; IndiGo cancelled 250+ flights). WSJ: OpenAI missed its November enterprise sales target by 42%. Nvidia: fresh Megaspeed export-diversion reporting; the defense bill carrying chip-tracking provisions is stalled after a House rule vote failed 197–224 on Dec 10 (smaller outlets; House Clerk not checked). MSFT traded $440.43 (+0.12%) overnight, so the outage is not priced [The Register; CNBC live blog; investinglive; Reuters via Investing.com; Nasdaq quote]", tickers: "MSFT · NVDA · SMH",
    rec: "WATCH MSFT at Friday's $439.91 low: an outage and a weak OpenAI sales read on top of a 20-day downtrend. See the MSFT play." },
  { id: "t5", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Mon Dec 14 AMC: Oracle FQ2 FY27, call 5:00 pm ET (CONFIRMED, Oracle IR release Dec 7). Consensus non-GAAP EPS $1.88–1.89 (year ago $1.95), revenue ~$21.3B (+33%); guide revenue +30–34%. Dec 18 $97 straddle $14.57 = ±15.0% vs an ~11% average over the last 8 reports. Watch capex ($28–28.5B last quarter), RPO vs $664B, free cash flow (about −$5B last quarter) and funding: 5-year CDS at a record ~385–388 bp; target cuts from Mizuho ($250), Cantor ($207), TD Cowen ($180). Next-session moves, last 8: 3 up / 5 down. ORCL $97.18, 20% under its 50-day; $99.77 overnight (+2.7%). Outcome pending. MKS investor day 9:00 am ET (CONFIRMED) [investor.oracle.com; Finviz/Zacks; Nasdaq option chain; Nasdaq historical]", tickers: "ORCL · CRWV · MSFT · ANT",
    rec: "AVOID a directional bet into the print: skew has flattened (put IV 1–8 vol pts over calls) and the history is split. A close under $94.80 after results is the bearish trigger for the AI-credit complex." },
  { id: "t6", ind: "tech", dayIdx: 4, future: true, impact: 3, dir: "BEARISH", conf: 1, basis: "Dec 18 put skew: 10% OTM put IV 94% vs call 85% (+9 vol pts), 15% OTM 98% vs 86% (+12); put OI 312k vs call OI 264k [Nasdaq option chain, own IV calc]. Not counted: −3.5% overnight drift; opposing flows are initiations and Dec 18 index buying",
    headline: "Tue Dec 15, from 6:00 am ET: Anthropic's first large lock-up release, up to 303M shares (174M Class A + 129M Class N; ESTIMATED: prospectus as quoted by Investing.com and secondary sources), about a quarter of the free float. Further tranches Jan 5, Jan 19, Feb 2. ANT $121.64 Friday, $117.39 overnight Monday (−3.5%); Dec 18 straddle ±9.5%. Underwriter initiations are reported for Monday (ESTIMATED; none published by ~2 am ET). Same day: Cisco virtual annual meeting 11:00 am ET (CONFIRMED, Cisco release Nov 24); CSCO $117.58 [Investing.com via Yahoo; Cisco newsroom; Nasdaq option chain / quote]", tickers: "ANT · QQQ · CSCO",
    rec: "AVOID new longs in ANT until the supply clears. A hold above $116 through Tuesday would say the index bid is winning; bearish traders should use a put debit spread, not outright puts at ~90% IV." },
  { id: "t7", ind: "tech", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16 BMO: Jabil FQ1 FY27, call 8:30 am ET (CONFIRMED, company announcement). Guide: core EPS $3.80–4.20, revenue $10.6–11.4B; revenue consensus ~$11.0B (non-GAAP EPS consensus n/a this run; Nasdaq/Zacks shows $3.54 on a different basis). Dec 18 straddle $23.70 = ±10.2%. Report-day moves, last 8: 4 up / 4 down; the last three fell. JBL $233.01, 12% under its 50-day ($264.63) [Jabil release via Earnings Whispers; Nasdaq calendar / option chain / historical]", tickers: "JBL · DELL · SMCI",
    rec: "WATCH: the first AI-hardware integrator to report since Nvidia said it will own regional-cloud systems. No lean: flat revisions, split history." },
  { id: "t8", ind: "tech", dayIdx: 6, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "EPS revisions 0 up / 3 down in 30 days for the quarter, next quarter, FY27 and FY28 [Nasdaq/Zacks earnings forecast]. Not counted: skew flat (put IV 87% vs call 86%), history 3 up / 5 down",
    headline: "Thu Dec 17 BMO: Accenture FQ1 FY27, call 8:00 am ET (CONFIRMED, Accenture newsroom Dec 1). Consensus EPS $3.90–3.95 (year ago $3.94), revenue ~$19.4B; guide revenue $18.95–19.60B. Dec 18 $240 straddle $21.60 = ±9.0%. Report-day moves, last 8: 3 up / 5 down, the last two extreme (+15.8%, −18.0%). ACN $238.93, 0.8% above its 50-day ($236.98) [Accenture newsroom; Nasdaq/Zacks; Nasdaq option chain / historical]", tickers: "ACN · IBM · NOW",
    rec: "WATCH: estimates are slipping into the print. A bear put debit spread fits only after a close below $237 (the 50-day)." },
  { id: "t9", ind: "tech", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17, 9:00 am ET: Commerce Secretary Lutnick testifies at Senate Banking, 'Oversight of U.S. Export Controls' (CONFIRMED, banking.senate.gov). Focus: enforcement on Nvidia chips diverted via Megaspeed. NVDA $127.53, 20-day closing low $125.53; Dec 18 straddle ±7.4%; 10% OTM put IV 76% vs call 68%, while EPS revisions are still net up (9 up / 3 down) [banking.senate.gov; Washington Post / CNBC; Nasdaq option chain / forecast]", tickers: "NVDA · AMD · SMH",
    rec: "AVOID NVDA into the hearing: headline risk both ways with the legal overhang unscoped. Bearish only on a close under $125.50." },
  { id: "t10", ind: "tech", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Micron FQ1 FY27, call 4:30 pm ET (CONFIRMED, Micron IR Nov 19); the reaction lands on triple-witching Friday. Guide: revenue $61.5B ± $1.5B, gross margin ~86.25%, EPS $38.15 ± $1.00; consensus EPS $38.01–38.27, revenue $61.75–62.0B. Dec 18 $755 straddle $86.75 = ±11.5%. Next-session moves, last 8: 3 up / 5 down (3 of the last 4 up). MU $756.75, +17.0% in 10 sessions, 7.6% under its 50-day ($818.99). BlackBerry FQ3 at 5:30 pm ET (CONFIRMED; straddle ±14.7%) [investors.micron.com; Nasdaq calendar / option chain / historical]", tickers: "MU · SNDK · SMH · BB",
    rec: "WATCH: gross margin and the FQ2 guide decide it. No lean: thin upward revisions against a 17% run-up, mild put skew (110% vs 105%) and a split history. Above $819 confirms; below $710 the bounce has failed." },
  { id: "t11", ind: "tech", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18: closing-auction trade for Monday's index changes (CONFIRMED effective date Dec 21): funds buy ANT, GM, HLT, KMB, MDLN (Nasdaq-100) and LNG, ROIV (S&P 500), and sell ALNY, CRWV, DXCM, MCHP, ODFL, ARE and MOS. It coincides with the quarterly options expiration and the first session after Micron. CRWV $40.75; LNG $309.21 [Nasdaq release; S&P DJI release Dec 4; Nasdaq historical]", tickers: "QQQ · ANT · CRWV · LNG",
    rec: "WATCH the 3:50–4:00 pm ET imbalance: fade closing-auction spikes in the adds rather than chase; CRWV is the deletion most exposed to forced selling." },
  { id: "t12", ind: "tech", dayIdx: 10, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Dec 21, before the open: index changes take effect (CONFIRMED). Nasdaq-100 adds ANT, GM, HLT, KMB, MDLN and drops ALNY, CRWV, DXCM, MCHP, ODFL; S&P 500 adds Cheniere and Roivant for Alexandria Real Estate and Mosaic. No large-cap tech earnings on the Nasdaq calendar Dec 21–23; next ANT lock-up tranche Jan 5 [Nasdaq release; S&P DJI; Nasdaq earnings calendar]", tickers: "ANT · CRWV · LNG · QQQ",
    rec: "HOLD: the mechanical bid for the adds ends at Friday's close; do not chase on the effective date." },
  { id: "e1", ind: "energy", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 11: crude collapsed. WTI −5.75% to $77.20 and Brent −6.0% to $84.77, the lowest Brent settle since Aug 7 (week: Brent −7.49%, WTI −7.16%), after the House passed a non-binding Iran war-powers resolution 213–208 and Gadi Eisenkot replaced Netanyahu as Israeli PM, on top of a 2.4M bbl US crude build. USO −5.47% to $128.87 on 4.7M shares, under its 200-day ($133.31) and 12.9% under its 50-day; XLE −4.81% to $58.82 on double volume; Exxon −5.26% to $152.54, Chevron −5.53% to $198.47 [FinanceFeeds; Oilprice.com; Reuters mirrors; Nasdaq historical]", tickers: "USO · XLE · XOM · CVX",
    rec: "SELL rallies: bearish while USO is below $135. A bear put debit spread fits; see the USO play." },
  { id: "e2", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: the IEA's December Oil Market Report cut the projected 2027 surplus to 2.5 mb/d from 3.8 mb/d; price ignored it. Baker Hughes: 608 US rigs, oil 472, gas 126 (−1); US crude output a record 14.215 mb/d (week to Dec 4). Natural gas: storage −23 Bcf to 3,811 Bcf; UNG −0.44% to $11.26 after +9.17% Thursday [Oilprice.com; Nasdaq historical]", tickers: "USO · UNG · XLE",
    rec: "HOLD the bearish crude view: a smaller surplus is still a surplus and US output is at a record. Natural gas is a separate, squeeze-prone trade." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12 – Sun Dec 13: weekend escalation headlines. The President said he would likely veto a defense bill restricting Iran operations ('we may go offensive and just finish it all up'). Iran's Guards claimed five tankers hit mines in the Strait of Hormuz (US Central Command: false); Houthis claimed hits on Jeddah port and Saudi Arabia's East-West pipeline (unverified by Riyadh); Iran ordered a nationwide shutdown over fuel shortages. No Senate war-powers vote is scheduled. Markets were closed; see today's reopen [CNBC; investinglive; Oilprice.com; FinanceFeeds]", tickers: "USO · XLE",
    rec: "WATCH: these are the headlines that can add $5 to crude, the main risk to the USO play; none was confirmed by a second government." },
  { id: "e4", ind: "energy", dayIdx: 3, future: false, impact: 3, dir: "BULLISH",
    headline: "TODAY Mon Dec 14, overnight: crude reopened higher but held only a ~1% bounce after Friday's 6% drop. WTI $78.07 (+1.13%) and Brent $85.82 (+1.24%) at ~2:00 am ET. UKMTO reported a projectile hit a tanker 11 nm off Limah, Oman at 00:05 GMT, starting a fire. ING: 2027 supply expectations cap the upside. USO $130.56 overnight (+1.31%), still under its 200-day ($133.31) [Oilprice.com; TradingView; investinglive; Nasdaq quote]", tickers: "USO · XLE · XOM",
    rec: "WATCH: a +1% bounce after −6% is weak given the tanker claims. The USO play stays valid below $135; stand aside on new puts if Brent reclaims $88–90." },
  { id: "e5", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Mon Dec 14: OPEC Monthly Oil Market Report (ESTIMATED: only a third-party calendar lists Dec 14; opec.org unreachable; usual release ~7–8 am ET; not out at build time). The November edition had 2027 demand growth at +2.55 mb/d to 108.28 mb/d, well above the IEA's ~2.0–2.2 mb/d. No OPEC+ or JMMC meeting was found in the window [MTS Insights; Argus; Newsquawk]", tickers: "USO · XLE",
    rec: "WATCH: an unchanged OPEC demand view will not offset politics; a cut to 2027 demand would add to the bearish case." },
  { id: "e6", ind: "energy", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16, 10:30 am ET: EIA weekly petroleum status report (CONFIRMED: eia.gov lists no December exception); API Tue Dec 15 ~4:30 pm (ESTIMATED). Last week: crude +2.361M bbl vs +1.313M expected, distillates +5.894M vs +1.915M. Consensus not yet posted. USO on the last ten EIA Wednesdays: 5 up / 5 down. USO Dec 18 $129 straddle ≈ $5.3 (±4.1%) [eia.gov; investinglive; Nasdaq historical / option chain]", tickers: "USO · XLE",
    rec: "WATCH: another build confirms the surplus; a draw is the squeeze risk for the USO play. No lean: the reaction history is a coin flip." },
  { id: "e7", ind: "energy", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23, 10:30 am ET: EIA weekly petroleum status report (CONFIRMED, no holiday shift listed); natural gas storage Thu Dec 24, 10:30 am (CONFIRMED, no Christmas exception listed); the Baker Hughes holiday-week rig count timing is ESTIMATED. No large-cap energy earnings Dec 14–28 on the Nasdaq calendar; the January gas contract expires Dec 29 [eia.gov; ir.eia.gov; Nasdaq earnings calendar]", tickers: "USO · XLE · UNG",
    rec: "WATCH: thin pre-holiday trade can exaggerate the reaction; avoid adjusting spreads around the release." },
  { id: "h1", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: three FDA outcomes. Lilly's Foundayo (orforglipron) won its type 2 diabetes indication: LLY +0.36% to $1,374.86. Vanda received a complete response letter for imsidolimab: VNDA +3.65% to $5.82 at the close, then $5.25 (−9.8%) overnight, against Bausch's rejected $7.00 proposal. Corcept's relacorilant review was extended 90 days: CORT +7.97% to $74.55 [investor.lilly.com; AJMC; pdufa.bio; Nasdaq historical / quote]", tickers: "LLY · VNDA · CORT",
    rec: "HOLD LLY: the diabetes label was expected. AVOID VNDA until Bausch responds to the rejection letter." },
  { id: "h2", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 11: healthcare skipped the bounce. XLV −0.10% to $179.46 (−3.19% on the week, under its 50-day $180.42); XBI −0.10% to $156.33 (−4.96% on the week, still above its 50-day $153.37). Pfizer −0.82% to $27.82, Gilead −1.87% to $166.23, Bristol −1.80% to $59.90; J&J +0.50% to $258.48 [Nasdaq historical]", tickers: "XLV · XBI · PFE · GILD",
    rec: "HOLD: defensive but not leading; add to XLV only on a close back above $180.42." },
  { id: "h3", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12 – Sun Dec 13: ASH (Dec 12–15) myeloma and lymphoma data; Monday is the first trading read. J&J MonumenTAL-6: PFS HR 0.11, OS HR 0.38. Bristol EXCALIBER-RRMM (iberdomide): median PFS 42.1 vs 19.7 months, HR 0.49, grade 3/4 neutropenia 81.6%. Pfizer MagnetisMM-5: PFS HR 0.56. Sunday plenary: BeOne MANGROVE PFS HR 0.57. Overnight indications: JNJ $261.17 (+1.0%), BMY $60.25 (+0.6%), PFE $27.92 (+0.4%) [Targeted Oncology; OncoDaily; Nasdaq quote]", tickers: "JNJ · BMY · PFE · ONC",
    rec: "WATCH the open: J&J has the cleanest result and the firmest indication, but none of these moves a mega-cap more than 1–2%." },
  { id: "h4", ind: "health", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: Pfizer full-year 2027 guidance call (CONFIRMED, pfizer.com). Street 2027: revenue ~$59.8–59.9B (vs the $62.0–64.0B 2026 guide), EPS $2.90–2.97 by source (Nasdaq $2.97; 1 up / 1 down in 30 days). Dec 18 $28 straddle ≈ $1.15 (±4.1%). PFE $27.82 after five straight declines. ASH late-breakers the same day (CONFIRMED) incl. Pfizer MagnetisMM-32 (PFS HR 0.41) and Disc Medicine's bitopertin [pfizer.com; Investing.com; TIKR; Nasdaq forecast / option chain; Targeted Oncology]", tickers: "PFE · XLV · IRON",
    rec: "HOLD, no lean: revisions are flat and options two-sided. An EPS guide midpoint at or above ~$2.95 is the line; below $2.85 opens $27." },
  { id: "h5", ind: "health", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: FDA goal date for Mineralys' lorundrostat in hypertension (CONFIRMED, company releases). MLYS $13.25 (−1.12% Friday). Options are thin: January $15 calls quoted $1.45 / $2.35 [ir.mineralystx.com via Barchart; pdufa.bio; Nasdaq historical / option chain]", tickers: "MLYS",
    rec: "BINARY: stock only, small size. Option markets are too wide for a defined-risk spread; no lean on a single-outcome event." },
  { id: "h6", ind: "health", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: FDA goal date for Gilead/Kite's anito-cel in multiple myeloma after 3+ prior lines (CONFIRMED, Gilead release Nov 4). An earlier iMMagine-1 cut showed a 96% response rate in 117 patients; approval is the expected outcome. GILD $166.23, −4.97% in five sessions. Cogent's bezuclastinib (Dec 30) is expected to slip. J.P. Morgan Healthcare Conference: Jan 11–14 (outside the window) [gilead.com; pdufa.bio; Nasdaq historical]", tickers: "GILD · COGT",
    rec: "HOLD GILD: approval is worth little to a large cap and a rejection is the tail. No lean: single-outcome binary." },
  { id: "h7", ind: "health", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Sun Dec 27: FDA goal dates for Praxis' relutrigine (CONFIRMED, company; extended from Sep 27; PRAX $385.18) and Viatris' fast-acting meloxicam (CONFIRMED, Viatris release May 18; VTRS $19.20). A weekend date, so the action could come Thu Dec 24 or Mon Dec 28 [Praxis and Viatris IR; pdufa.bio; Nasdaq historical]", tickers: "PRAX · VTRS",
    rec: "WATCH: PRAX is the real binary of the two; defined-risk only. No lean on single-outcome events." },
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "MIXED",
    headline: "Fri Dec 11: a narrow bounce. S&P 500 +0.28% to 7,066.17, Nasdaq-100 +1.28% to 26,312.85, Dow −0.31% to 48,993.88, Russell 2000 −0.26% to 2,646.16. Week: S&P −3.16%, Nasdaq-100 −2.17%, Dow −3.48%, Russell −4.57%. VIX 23.25 (Thu 26.23), back under 3-month VIX (24.22). SPY $705.29 is 5.8% under its 50-day ($748.92) and 4.1% under its 200-day ($735.34); only 3 of 11 sector SPDRs (XLP, XLRE, XLC) closed above their 50-day [Cboe; Nasdaq historical; AP; stl.news]", tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD hedges: the index is well under both averages and small caps lagged again. See the IWM play." },
  { id: "f2", ind: "finance", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Dec 11: hawkish Fed speakers, lower yields. Goolsbee: 'at best inflation progress has stalled out'. Waller: '25 in December, 25 in January, it's the same as 50 in December'. Cook: 'two or three more hikes are in order'. Treasury par curve: 2-year 4.74% (−4 bp), 10-year 4.88% (−5 bp; −13 bp on the week), 30-year 5.26%; 2s10s +14 bp. TLT +0.28% to $81.78 (+1.58% on the week). Dollar index 105.51 (+0.58% on the week). Kalshi: January hike 75–76% [Treasury par curve; CNBC via search; Investing.com; Kalshi; Nasdaq historical]", tickers: "TLT · SPY · UUP",
    rec: "BUY duration on dips only: bonds rallied through three hawkish speeches, but a January hike is ~75% priced. See the TLT play." },
  { id: "f3", ind: "finance", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 11: banks fell again. KRE −1.90% to $62.54 on 36.0M shares, down every session since Dec 2 ($68.45), 10.8% under its 50-day (RSI 20). XLF −0.66% to $54.31, sitting on its 200-day ($54.29). ICE BofA high-yield spread 3.76% on Dec 10 (3.55% on Dec 4); HYG +0.22% to $76.12. Overnight: KRE $63.22 (+1.1%) [Nasdaq historical / quote; FRED]", tickers: "KRE · XLF · HYG",
    rec: "AVOID catching KRE until it holds a close above $63.75; XLF losing $54.29 would open a put spread (its January chain is currently too wide to use)." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Weekend, Dec 12–13: the President signed the stopgap funding bill on Saturday (shutdown averted; it left out limits on Iran-war funding). Bitcoin ended the week near $47,577, above the prior Sunday's ~$46,403, apparently ending its run of weekly losses; $47,454 at ~2 am ET Monday, about −30% in a month. IBIT $26.28 Friday, $26.87 overnight (+2.25%) [CNBC; CoinGecko; Nasdaq historical / quote]", tickers: "IBIT · SPY · MSTR",
    rec: "HOLD: a tail risk removed, not a new catalyst. No trend change in bitcoin until it holds above $50,400." },
  { id: "f5", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "BULLISH",
    headline: "TODAY Mon Dec 14, overnight: futures reopened higher and at ~2:00 am ET stood at S&P 7,117 (+0.68%), Nasdaq-100 26,462 (+0.53%), Russell 2000 2,660.9 (+0.55%), Dow 49,342 (+0.63%). SPY $710.23 (+0.70%), QQQ $643.80, IWM $264.73 (+0.56%), TLT $81.82. Asia: Nikkei +1.94% after a multi-decade-high Tankan, Kospi +1.32%. 10-year 4.895%, dollar index 105.50, USD/JPY 161.59 [TradingView; Nasdaq quote; investinglive]", tickers: "SPY · QQQ · IWM",
    rec: "WATCH the open: a +0.7% gap after a −3.2% week is a relief bounce; it changes nothing until SPY reclaims its 200-day ($735)." },
  { id: "f6", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Mon Dec 14, 8:00 am ET: White House committee hearing on removing Fed Governor Lisa Cook (CONFIRMED per CNBC, Dec 10: 'will be held on December 14, as scheduled'; closed to the public; Cook is not expected to attend). The panel then reports to the President on 'cause'; no timeline. Also 13- and 26-week bill auctions ($95B / $82B). Outcome pending [CNBC; TreasuryDirect; TheStreet Pro]", tickers: "TLT · UUP · SPY",
    rec: "WATCH: a removal recommendation would be a Fed-independence shock (steeper curve, weaker dollar). No odds exist, so no view." },
  { id: "f7", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: November PPI (CONFIRMED, bls.gov). Consensus −0.2% m/m (prior +0.3%); core +0.2% (prior +0.3%). Empire State survey 8:30 am (ESTIMATED date; consensus 10.3, prior 7.8). Fed Vice Chair Bowman testifies to Senate Banking at 10:00 am (CONFIRMED, federalreserve.gov). Core PPI came in under forecast in 5 of the last 9 [bls.gov; Investing.com; federalreserve.gov]", tickers: "TLT · SPY · XLF",
    rec: "WATCH: the energy drop is already in the −0.2% consensus; only a core miss helps bonds. No lean: 5 of 9 is no pattern." },
  { id: "f8", ind: "finance", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 16, 8:30 am ET: November retail sales (CONFIRMED, census.gov). Consensus 0.0% m/m (prior +0.2%); control group +0.4%. Bowman speaks at 9:00 am (CONFIRMED); industrial production 9:15 (CONFIRMED; consensus 0.0% to +0.1%); flash PMIs 9:45 (ESTIMATED time); business inventories 10:00 (CONFIRMED). Atlanta Fed GDPNow updates (Q4 at 1.5% on Dec 9). Retail sales beat forecast in 6 of the last 9 [census.gov; federalreserve.gov; Investing.com; Atlanta Fed; NRF via search]", tickers: "XRT · SPY · TLT",
    rec: "WATCH: no lean (Sunday's bullish lean is withdrawn). The CNBC/NRF core read (+0.29%) is below the +0.4% control-group consensus, and 6 of 9 beats is short of the bar." },
  { id: "f9", ind: "finance", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17: Bank of England 7:00 am ET (CONFIRMED date; +25 bp to 4.25% expected) and ECB 8:15 am ET with press conference (CONFIRMED date; +25 bp expected). US 8:30 am: housing starts (CONFIRMED; consensus 1.260M, prior 1.309M), import prices (CONFIRMED), jobless claims (consensus 194–195k) and Philly Fed (consensus 11.8, prior 6.3) (both ESTIMATED). Treasury announces the 20-year reopening size [bankofengland.co.uk; ecb.europa.eu; census.gov; bls.gov; Investing.com; Treasury]", tickers: "TLT · FXE · XLF",
    rec: "WATCH: two expected hikes abroad keep global yields firm, a risk to the TLT play; housing starts missed forecast in 4 of the last 8." },
  { id: "f10", ind: "finance", dayIdx: 7, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Dec 18: Bank of Japan decision overnight (CONFIRMED meeting Dec 17–18, boj.or.jp; +25 bp to 1.50% expected; USD/JPY 161.6). Triple witching with the S&P 500 quarterly rebalance at the close (ESTIMATED: third Friday); the SPY Dec 18 $705 straddle is ~$17.6 (2.5%). University of Michigan final December sentiment 10:00 am (consensus and preliminary 55.7) [boj.or.jp; Investing.com; TheStreet Pro; Nasdaq option chain]", tickers: "SPY · QQQ · EWJ",
    rec: "EXPECT pinning and heavy closing volume; a BoJ hike with the yen at 161 can jolt carry trades. Do not open short-dated spreads into the close." },
  { id: "f11", ind: "finance", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: Conference Board consumer confidence 10:00 am ET (ESTIMATED date, Investing.com; prior 103.3; consensus not posted) and the 20-year Treasury bond reopening (CONFIRMED date, Treasury schedule; size due Dec 17). Paychex reports before the open (CONFIRMED; consensus EPS $1.29) [Investing.com; Treasury; Nasdaq calendar]", tickers: "TLT · SPY · PAYX",
    rec: "WATCH the 20-year: long-end supply in thin holiday trade after a 13 bp weekly drop in the 10-year is the cleanest risk to the TLT play." },
  { id: "f12", ind: "finance", dayIdx: 12, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 23, 8:30 am ET: Q3 GDP third estimate (prior 4.3%), November personal income and outlays with PCE (prior core +0.3% m/m) (CONFIRMED, bea.gov) and durable goods (CONFIRMED, census.gov); new home sales 10:00 am (CONFIRMED). Consensus not posted. Core PCE matched or undershot forecast in all of the last 9 releases (3 under, 6 in line) [bea.gov; census.gov; Investing.com]", tickers: "TLT · SPY",
    rec: "WATCH: the Fed's preferred inflation gauge lands in thin pre-holiday trade. No lean until a consensus exists." },
  { id: "f13", ind: "finance", dayIdx: 13, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 24: NYSE closes at 1:00 pm ET (options 1:15 pm); closed Fri Dec 25 (CONFIRMED, nyse.com). Jobless claims 8:30 am (ESTIMATED) [nyse.com]", tickers: "SPY · TLT",
    rec: "EXPECT thin liquidity: avoid opening or adjusting spreads in the half session." },
  { id: "f14", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 28: 2-year and 5-year note auctions (CONFIRMED, Treasury schedule; sizes announced Dec 24) and advance trade, retail and wholesale inventories 8:30 am (CONFIRMED, census.gov). After the window: 7-year auction Dec 29, FOMC minutes Dec 30 at 2:00 pm, next FOMC Jan 26–27 (CONFIRMED, federalreserve.gov) [Treasury; census.gov; federalreserve.gov]", tickers: "TLT · SPY",
    rec: "WATCH: coupon supply in a holiday-thinned market; size positions down around the auctions." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 11: RH −22.61% to $64.46 (−34.1% on the week) after FQ3 revenue of $909M and a cut to FY revenue growth to 2.7–3.2% from 5.5–7.0%; the CEO cited a 'sharp and sudden downturn' in housing; JPMorgan and Morgan Stanley downgraded. Builders held on the day but not the week: ITB +0.75% to $91.57 (−3.9%), Lennar +0.09% to $75.91 (−4.7%, at its 20-day closing low), KB Home +0.60% to $43.89 (Barclays cut to Equal Weight Dec 10) [TIKR; 24/7 Wall St; Yahoo; Nasdaq historical]", tickers: "RH · LEN · KBH · ITB",
    rec: "AVOID housing-linked discretionary: a direct negative read for Lennar (Dec 16) and KB Home (Dec 22)." },
  { id: "c2", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 11: staples and big-box lagged a +0.8% discretionary day. Costco −1.64% to $1,048.88 (−5.08% on the week, a new 20-day closing low) the session after FQ1; XLP −0.70% to $89.28 (new 20-day closing low), Walmart −0.36% to $124.17, General Mills −1.16% to $31.54. XLY +0.80% to $115.27, XRT +1.20% to $86.15 [Nasdaq historical]", tickers: "COST · XLP · WMT · GIS",
    rec: "HOLD Costco: support is the 50-day near $1,037. Staples are not acting defensive into General Mills (Dec 17)." },
  { id: "c3", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Dec 11: the crude drop lifted travel. United +10.81% to $113.19 (a new 20-day closing high), American +9.31% to $12.92, Delta +6.76% to $85.58, JETS +7.23% to $29.23; cruise lagged (Carnival +1.20% to $29.46); GM +2.94% to $84.13 on its Nasdaq-100 add [Finviz/PR Newswire; Nasdaq historical]", tickers: "UAL · DAL · JETS · CCL",
    rec: "HOLD airlines as the cleanest falling-crude beneficiary; do not chase a one-day 10% move that a crude rebound reverses." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Weekend: Tesla analyst cuts after a −14.97% week (merger talks with SpaceX ended Dec 7): BNP Paribas to Underperform with a $268 target (from $420), Baird to Neutral ($375 from $475), JPMorgan target $380 from $430. TSLA closed Friday at $349.17 (8.6% under its 50-day); $354.01 overnight (+1.39%). GameStop −17.56% Friday to $20.80 after filing an at-the-market program of up to 600M shares [Yahoo / Investing.com; Finviz; Shacknews; Nasdaq historical / quote]", tickers: "TSLA · GME",
    rec: "WATCH TSLA into Tuesday's EU meeting: bearish below $345.82 (the 20-day closing low); a bear put debit spread fits only on that break. AVOID GME while the share offering is live." },
  { id: "c5", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 4:40–5:10 am ET: the EU Technical Committee on Motor Vehicles takes up Tesla's supervised self-driving software 'with possible vote' (meeting date CONFIRMED on the agenda per Electrek / Not a Tesla App; a vote itself is not confirmed, and the file was discussed twice before without one). Approval needs 15 of 27 states; a rejection would void the ~12 national approvals. TSLA $349.17, $354.01 overnight [Electrek; electrive; Not a Tesla App; Nasdaq quote]", tickers: "TSLA",
    rec: "WATCH: a binary with three possible outcomes (yes, no, deferral) and no directional evidence. Bearish only below $345.82." },
  { id: "c6", ind: "consumer", dayIdx: 5, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "Shares fell the session after 6 of the last 8 reports [Nasdaq calendar and historical]; read-through from RH's Dec 10 guide cut on a 'sharp and sudden' housing downturn and Barclays' KB Home downgrade [TIKR; Yahoo]. Not counted: revisions flat (0 up / 0 down); call-heavy option volume is the opposing risk",
    headline: "Wed Dec 16 AMC: Lennar FQ4, call Thu 11:00 am ET (CONFIRMED, company release Dec 2). Consensus EPS $1.44 (vs $2.03 a year ago), revenue $8.61B; guide gross margin 15.5–16.0%, orders 19,500–20,500. Dec 18 $76 straddle ≈ $5.97 = ±7.9% vs a 4.0% average move. LEN $75.91, 7.0% under its 50-day, 52-week low $71.78; EPS missed in 3 of the last 4 [PR Newswire/Finviz; Earnings Whispers; Nasdaq calendar / option chain / historical]", tickers: "LEN · ITB · KBH · DHI",
    rec: "AVOID into the print: a miss or soft orders tests $71.78. A bear put debit spread fits only on a close below $75.84; heavy $80-call buying argues against outright shorts." },
  { id: "c7", ind: "consumer", dayIdx: 6, future: true, impact: 1, dir: "BEARISH", conf: 2, basis: "EPS revisions 0 up / 2 down for the quarter and 0 up / 4 down for FY27 in 4 weeks [Nasdaq/Zacks earnings forecast]; drift −12.0% in 10 sessions, RSI 34 [Nasdaq historical]. Not counted: history 3 up / 5 down",
    headline: "Thu Dec 17 BMO: General Mills FQ2 (CONFIRMED, Business Wire Nov 19). Consensus EPS $0.96 (vs $1.10), revenue $4.72B; FY guide EPS $3.00–3.20. Dec 18 $32.5 straddle ≈ $1.70 = ±5.4% vs a 3.4% average. GIS $31.54, a new 20-day closing low, 6.5% under its 50-day [Business Wire; Finviz/Earnings Whispers; Nasdaq option chain / historical]", tickers: "GIS · XLP · CAG",
    rec: "AVOID into the print: estimates and price are both falling. A miss breaks $31.18; a bounce needs a held full-year guide." },
  { id: "c8", ind: "consumer", dayIdx: 6, future: true, impact: 1, dir: "BEARISH", conf: 1, basis: "EPS revisions 0 up / 2 down for the quarter, next quarter and both fiscal years [Nasdaq/Zacks earnings forecast]. Not counted: history 3 up / 5 down; a whisper above consensus is soft opposing evidence",
    headline: "Thu Dec 17 BMO: CarMax FQ3 (CONFIRMED, Business Wire Nov 24). Consensus EPS $0.40 (vs $0.51), revenue ~$6.49B. Dec 18 $52.5 straddle ≈ $6.60 = ±12.7% vs a 10.0% average (three of the last 8 were −15% or worse). KMX $51.83. Cintas FQ2 the same morning (CONFIRMED, Business Wire Dec 3; consensus EPS $1.36; straddle ±4.1%) [Business Wire; Finviz/Earnings Whispers; Nasdaq calendar / option chain]", tickers: "KMX · CTAS",
    rec: "AVOID KMX into the print: a ±12.7% binary with a fat left tail and no sizing edge. No option idea; wait for the report." },
  { id: "c9", ind: "consumer", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Nike FQ2 FY27, release ~4:15 pm, call 5:00 pm ET (CONFIRMED, company release Nov 20). Consensus EPS $0.36 (vs $0.53), revenue ~$11.1B (−10.5%); FY27 guide adjusted EPS $1.15–1.35. Dec 18 $34 straddle ≈ $2.61 = ±7.6% vs a 7.7% average. Next-session moves, last 8: 3 up / 5 down. NKE $34.16, 6.4% under its 50-day, 52-week low $31.97 [Finviz/Earnings Whispers; Nasdaq calendar / option chain / historical]", tickers: "NKE · LULU · BIRK",
    rec: "WATCH: no lean. Three upward quarter revisions and call-heavy open interest point up; FY28 revisions (0 up / 8 down), Lululemon and Birkenstock point down. Bearish only below $31.97." },
  { id: "c10", ind: "consumer", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18 BMO: Carnival FQ4, call 10:00 am ET (CONFIRMED, company release Dec 9). Consensus EPS $0.23 (vs $0.34), revenue ~$6.45B; first 2027 guidance. Dec 18 $29.5 straddle ≈ $1.90 = ±6.4%, equal to its average move; history 4 up / 4 down. CCL $29.46, 4.6% above its 50-day; fuel is unhedged. Darden FQ2 (CONFIRMED; consensus EPS $2.26; straddle ±6.1%) and Winnebago FQ1 (CONFIRMED; consensus $0.30) also report [Seatrade; Finviz/Earnings Whispers; Nasdaq calendar / option chain / historical]", tickers: "CCL · DRI · WGO",
    rec: "HOLD: no lean. One upward revision and cheaper fuel point up; a bar set above guidance and put-heavy open interest (1.30) point down. Bullish only above $29.88 after the print." },
  { id: "c11", ind: "consumer", dayIdx: 11, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "Shares fell the session after 6 of the last 8 reports [Nasdaq calendar and historical]. Not counted: revisions flat; the Barclays downgrade and RH read-through will be superseded by Lennar",
    headline: "Tue Dec 22 AMC: KB Home Q4, call 5:00 pm ET (CONFIRMED, company release Dec 8). Consensus EPS $1.19 (vs $1.92 a year ago); revenue consensus n/a. KBH $43.89, −12.7% in 10 sessions, short float 14.1% [PR Newswire/Finviz; Nasdaq calendar / historical]", tickers: "KBH · LEN · ITB",
    rec: "WATCH: it will key off Lennar on Dec 16–17. Avoid new builder longs until both report; bearish continuation below $43.63." },
  { id: "c12", ind: "consumer", dayIdx: 15, future: true, impact: 1, dir: "MIXED",
    headline: "~Sat Dec 26: Mastercard SpendingPulse holiday-season results (ESTIMATED: no date published; last year's came Dec 23). Bar: Mastercard's forecast of +5.5% ex-autos and gas (online +11%, in-store +3.6%); NRF season forecast $1.013T (+4.2%). Season so far: Black Friday +5.8% (Mastercard), record 219.7M Thanksgiving-weekend shoppers (NRF). Super Saturday is Dec 19 [Mastercard; NRF]", tickers: "XRT · AMZN · WMT · TGT",
    rec: "WATCH: a print at or above +5.5% supports XRT in thin year-end trade; about half of the growth is price." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "MSFT", name: "Microsoft", rank: 1, spot: "$439.91 (Fri Dec 11 close, −0.38%; overnight ~$440.43, +0.12% at 1:37 am ET) [Nasdaq historical / StockAnalysis ($439.91)]", sentiment: "Bearish",
    catalyst: "Global Azure outage from Sunday ~17:30 UTC, full restoration not confirmed (The Register; CNBC) · WSJ: OpenAI missed its November enterprise sales target by 42% · Oracle FQ2 today Dec 14 AMC (CONFIRMED) is the next read on debt-funded AI cloud demand · PPI Dec 15, retail sales Dec 16, PCE Dec 23 (CONFIRMED) · FQ2 earnings Jan 27 (EST., Nasdaq algorithm; cons. EPS $4.86, 0 up / 0 down), after expiry · next ex-dividend Feb 18 ($0.98, Nasdaq), after expiry",
    iv: "IV ~36.0% ATM (Jan 15; 440P 36.0%, 415P 38.1%, 420P 37.9%, 390P 40.2%, 490C 33.4%, 495C 33.5%) · 30-day IV 35.8%, IVR 62, IV percentile 81 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$46.9 (±10.7%, 32 days)", liq: "A — 30d avg ~472k contracts/day (Fri 358k), 20d avg ~27.5M shares/day (Fri 27.0M); OI 7,384 / 4,474 on the Jan 440P/415P, 9,377 / 7,513 on the 420P/390P, 6,084 / 53,151 on the 490C/495C; legs 5.8–8.6% wide ($0.25–1.10) at the Dec 11 close. The 410P (13.0% wide) and 430P (10.5%) failed the gate and are not used [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED (Sunday $439.91, overnight $440.43: flat, no session since) and re-validated: Microsoft made a new 20-day closing low on a day the Nasdaq-100 rose 1.28%, sits 13.9% under its 50-day ($511.04) and 1.9% under its 200-day ($448.63), −15.6% in a month, and the weekend added a global Azure outage and a 42% OpenAI enterprise-sales miss that the overnight price has not absorbed. A failed retest of $448 targets ~$415, then the 1σ level near $393. Risk: RSI 32 invites a bounce, futures are up 0.7%, a benign Oracle print tonight would squeeze shorts, and IV rank 62 makes puts expensive (hence spreads only). Invalid on a close above $458 (the Dec 9 close). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $490C / buy $495C (mids 3.95 − 3.325) · Jan 15 '27 · credit $0.62 · capital ~$438 · max profit ~$62 · BE $490.62 · R:R 1:0.14 · POP ~83% · exit +50% (buy back ~$0.31) / stop on a close through $490 or a close above $458; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.07σ above spot (Δ 0.17), under the $511 50-day; harvests IV rank 62 and profits if MSFT simply stays below $490" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $440P / sell $415P (mids 18.70 − 9.50) · Jan 15 '27 · debit $9.20 · capital ~$920 · max profit ~$1,580 · BE $430.80 · R:R 1:1.72 · POP ~43% · exit +75–100% (~$16.10–18.40) / stop −50% (~$4.60) or a close above $458; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.46), short leg ~0.53σ lower at the $415 target; the short leg offsets expensive IV" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $420P / sell $390P (mids 11.075 − 4.275) · Jan 15 '27 · debit $6.80 · capital ~$680 · max profit ~$2,320 · BE $413.20 · R:R 1:3.41 · POP ~30% · exit +75–100% (~$11.90–13.60) / stop −50% (~$3.40) or a close above $458; close by Jan 5 (10 days to expiry) — pays ~3.4× on a continuation leg toward $390 (~1.06σ); IV rank 62 rules out a naked long put" },
    ] },
  { ticker: "USO", name: "United States Oil Fund", rank: 2, spot: "$128.87 (Fri Dec 11 close, −5.47%; overnight ~$130.56, +1.31% at 1:31 am ET) [Nasdaq historical / StockAnalysis ($128.87)]", sentiment: "Bearish",
    catalyst: "WTI −5.75% to $77.20 and Brent −6.0% to $84.77 on Dec 11 (House Iran resolution 213–208; new Israeli PM Eisenkot); overnight WTI $78.07 (+1.1%) on tanker-attack claims and a presidential veto threat · OPEC monthly report today Dec 14 (EST.) · EIA weekly Dec 16 and Dec 23, 10:30 am ET (CONFIRMED, eia.gov); last week crude +2.361M bbl, US output a record 14.215 mb/d · no OPEC+ meeting found in the window · no earnings, no dividend",
    iv: "IV ~35.9% ATM (Jan 15; 135P 35.9%, 130P 35.9%, 125P 36.7%, 120P 38.0%) · 30-day IV 35.6%, IVR 10, IV percentile 10 [OptionCharts] · no earnings, implied move n/a · 1σ to Jan 15 ±$13.9 (±10.6%, 32 days, from $130.56)", liq: "A — 30d avg ~112k contracts/day (Fri 302k), 20d avg ~2.9M shares/day (Fri 4.7M); OI 1,680 / 9,225 on the Jan 135P/120P, 3,619 on the 130P, 5,263 on the 125P; legs 3.3–5.2% wide ($0.12–0.30) at the Dec 11 close. XLE was the alternative but its January 55P/60P are 12–57% wide [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED and re-priced (Sunday $128.87, overnight $130.56: +1.3%, slightly against; no session since). The break stands: USO is under its 200-day ($133.31) and 11.7% under its 50-day ($147.90) after a new 20-day closing low on 1.6x average volume; five claimed tanker hits, a strike claim on Saudi infrastructure and a veto threat produced only a ~1% crude bounce after a 6% drop, US output is at a record and options are cheap (IV rank 10). Target $117–120 (1σ is $116.68). Risk: RSI 35, the IEA cut its 2027 surplus to 2.5 mb/d, and one confirmed Hormuz incident can add $5 to crude. Invalid on a close above $135. Conviction 4/5. Premiums are ESTIMATES re-priced at $130.56 with Friday's per-strike IV.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $135P / sell $120P (ESTIMATE 7.77 − 1.73; Fri mids 9.10 − 2.32) · Jan 15 '27 · debit $6.04 · capital ~$604 · max profit ~$896 · BE $128.96 · R:R 1:1.48 · POP ~46% · exit +75–100% (~$10.58–12.09) / stop −50% (~$3.02) or a close above $135; close by Jan 5 (10 days to expiry) — in-the-money long (Δ −0.59) puts the breakeven 1.2% under the overnight price; short leg ~0.76σ lower at $120" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $130P / sell $120P (ESTIMATE 4.98 − 1.73; Fri mids 6.075 − 2.32) · Jan 15 '27 · debit $3.25 · capital ~$325 · max profit ~$675 · BE $126.75 · R:R 1:2.07 · POP ~40% · exit +75–100% (~$5.70–6.51) / stop −50% (~$1.63) or a close above $135; close by Jan 5 (10 days to expiry) — near-the-money long (Δ −0.45), short leg ~0.76σ lower at the $120 target; the overnight bounce improves the entry to R:R 1:2" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $125P (ESTIMATE 3.01; Fri mid 3.85) · Jan 15 '27 · debit $3.01 · capital ~$301 · max profit open-ended to zero (~$530 at $116.68) · BE $121.99 · R:R 1:1.76 at $116.68 · POP ~27% · exit +75–100% (~$5.27–6.03) / stop −50% (~$1.51) or a close above $135; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 10; Δ −0.31, 32 days to expiry; target is the 1σ level" },
    ] },
  { ticker: "IWM", name: "iShares Russell 2000 ETF", rank: 3, spot: "$263.25 (Fri Dec 11 close, −0.33%; overnight ~$264.73, +0.56% at 1:34 am ET) [Nasdaq historical / StockAnalysis ($263.25)]", sentiment: "Bearish",
    catalyst: "INDEX HEDGE: Russell 2000 −4.57% last week to 2,646.16 and down again Friday while the Nasdaq bounced · regional banks down every session since Dec 2 (KRE −1.90%, RSI 20); high-yield spread 3.76% vs 3.55% a week earlier (FRED) · Fed hiked Dec 9; January hike ~75% priced (Kalshi) · PPI Dec 15, retail sales Dec 16, PCE Dec 23 (CONFIRMED) · BoJ and triple witching Dec 18 · ex-dividend date n/a (Nasdaq shows none; a quarterly distribution is likely in December, ESTIMATE) · no earnings",
    iv: "IV ~21.3% ATM (Jan 15; 265P 21.3%, 260P 22.4%, 250P 25.2%, 280C 18.3%, 285C 17.7%) · 30-day IV 21.1%, IVR 28, IV percentile 53 [OptionCharts] · no earnings, implied move n/a · 1σ to Jan 15 ±$16.6 (±6.3%, 32 days)", liq: "A — 30d avg ~1.94M contracts/day (Fri 1.91M), 20d avg ~26.1M shares/day (Fri 29.2M); OI 51,891 / 143,271 on the Jan 265P/250P, 78,978 on the 260P, 47,086 / 40,016 on the 280C/285C; legs 1.1–5.7% wide ($0.03–0.09) at the Dec 11 close [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED (Sunday $263.25, overnight $264.73: +0.6%, flat; no session since) as the portfolio hedge. IWM is the weakest major index: 4.3% under its 50-day ($274.97) and 6.0% under its 200-day ($280.07), −7.0% in a month, and it fell on Friday's bounce; small caps carry the most floating-rate debt and regional-bank exposure into a Fed that is still hiking, credit spreads widened 21 bp in a week, and puts are cheap (IV rank 28). A close below $256.61 (the 20-day closing low) confirms and targets ~$247–250. Risk: futures are up 0.6–0.7%, RSI 38 after a 4.6% weekly loss invites a relief rally, and a soft PPI or PCE helps rate-sensitive small caps most. Invalid on a close above $275 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $280C / buy $285C (mids 1.12 − 0.525) · Jan 15 '27 · credit $0.60 · capital ~$440 · max profit ~$60 · BE $280.60 · R:R 1:0.14 · POP ~85% · exit +50% (buy back ~$0.30) / stop on a close through $280 or a close above $275; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.0σ above spot (Δ 0.15), at the $280.07 200-day; profits if IWM simply stays below $280" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $265P / sell $250P (mids 7.625 − 2.94) · Jan 15 '27 · debit $4.69 · capital ~$469 · max profit ~$1,032 · BE $260.31 · R:R 1:2.20 · POP ~43% · exit +75–100% (~$8.20–9.37) / stop −50% (~$2.34) or a close above $275; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.52), short leg ~0.80σ lower at $250; R:R above 1:2" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $260P (mid 5.56) · Jan 15 '27 · debit $5.56 · capital ~$556 · max profit open-ended to zero (~$779 at $246.65) · BE $254.44 · R:R 1:1.40 at $246.65 · POP ~31% · exit +75–100% (~$9.73–11.12) / stop −50% (~$2.78) or a close above $275; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 28; Δ −0.41, 32 days to expiry; target is the 1σ level" },
    ] },
  { ticker: "AVGO", name: "Broadcom", rank: 4, spot: "$350.80 (Fri Dec 11 close, +8.72%; overnight ~$352.07, +0.36% at 1:47 am ET) [Nasdaq historical / StockAnalysis ($350.80)]", sentiment: "Bullish",
    catalyst: "Volume breakout Dec 11 (+8.72% on 59.7M shares vs a 32.3M 20-day average) two sessions after its Dec 9 report (results not re-fetched this run) · Oracle today Dec 14 AMC and Micron Thu Dec 17 AMC (both CONFIRMED) are AI read-throughs · Lutnick export-control hearing Dec 17, 9:00 am ET (CONFIRMED, banking.senate.gov) · next earnings date n/a (Nasdaq: not provided; cons. EPS $3.65 for the January quarter, 0 up / 0 down) · ex-dividend Dec 21 ($0.72, Nasdaq), before expiry: no in-the-money short call is used",
    iv: "IV ~51.4% ATM (Jan 15; 350C 51.4%, 370C 50.9%, 380C 49.9%, 400C 48.7%, 300P 57.5%, 290P 58.1%) · 30-day IV 52.2%, IVR 39, IV percentile 69 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$53.4 (±15.2%, 32 days)", liq: "A — 30d avg ~381k contracts/day (Fri 897k), 20d avg ~32.3M shares/day (Fri 59.7M); OI 14,308 / 7,587 on the Jan 300P/290P, 10,593 / 7,835 on the 350C/380C, 11,918 / 15,426 on the 370C/400C; legs 0.9–8.5% wide ($0.20–0.95) at the Dec 11 close. The 290P protective leg sits 17% below spot (round strike, OI 7,587, 8.4% wide; no $295 strike is listed). The 310P (11.3%) failed the gate and is not used [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED (Sunday $350.80, overnight $352.07: +0.4%, flat; no session since). Broadcom is the one large AI name with a volume breakout: +8.72% on nearly twice its average volume, +10.6% on a week the Nasdaq-100 lost 2.2%, back above its 50-day ($334.60) while NVDA and AMD sit 18–31% below theirs; Asian chip stocks rose 1.5–4% overnight. Target the $367 200-day, then $380–404 (1σ). Risk: it is a long in a risk-off tape after a one-day 8.7% move, Oracle tonight and Micron on Thursday can swing the AI complex, and it is still 4.4% under its 200-day. Invalid on a close below $334 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $300P / buy $290P (mids 5.90 − 4.175) · Jan 15 '27 · credit $1.73 · capital ~$827 · max profit ~$173 · BE $298.27 · R:R 1:0.21 · POP ~84% · exit +50% (buy back ~$0.86) / stop on a close through $300 or a close below $334; close by Jan 8 (7 days to expiry) — income tier: short strike ~0.95σ below spot (Δ −0.16), at the $300.86 20-day closing low and 10% under the 50-day; harvests 57% put IV" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $350C / sell $380C (mids 22.80 − 10.975) · Jan 15 '27 · debit $11.82 · capital ~$1,182 · max profit ~$1,818 · BE $361.82 · R:R 1:1.54 · POP ~39% · exit +75–100% (~$20.69–23.65) / stop −50% (~$5.91) or a close below $334; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.54), short leg ~0.55σ higher at $380, above the $367 200-day; the short leg offsets 51% IV" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $370C / sell $400C (mids 14.475 − 6.075) · Jan 15 '27 · debit $8.40 · capital ~$840 · max profit ~$2,160 · BE $378.40 · R:R 1:2.57 · POP ~29% · exit +75–100% (~$14.70–16.80) / stop −50% (~$4.20) or a close below $334; close by Jan 5 (10 days to expiry) — pays ~2.6× on a run to $400 (~0.92σ); IV near 51% rules out a naked long call" },
    ] },
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 5, spot: "$81.78 (Fri Dec 11 close, +0.28%; overnight ~$81.82, +0.05% at 1:35 am ET) [Nasdaq historical / StockAnalysis ($81.78)]", sentiment: "Bullish",
    catalyst: "10-year 4.88% vs 5.01% on Dec 4 (4.895% overnight); bonds rallied through the Dec 9 hike and three hawkish Fed speeches on Dec 11 · Cook removal hearing today Dec 14, 8:00 am ET · PPI Dec 15 (cons. −0.2% m/m), retail sales Dec 16 (cons. 0.0%), 20-year reopening Dec 22, PCE Dec 23 (all CONFIRMED dates) · BoE/ECB Dec 17, BoJ Dec 18 · next FOMC Jan 26–27, after expiry · last ex-dividend Dec 1 ($0.325, Nasdaq); next date n/a, likely before expiry (early-assignment risk on in-the-money short calls)",
    iv: "IV ~11.0% ATM (Jan 15; 80C 11.2%, 82C 11.0%, 83C 11.1%, 84C 11.3%) · 30-day IV 10.6%, IVR 24, IV percentile 38 [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$2.66 (±3.3%, 32 days)", liq: "A — 30d avg ~677k contracts/day (Fri 647k), 20d avg ~38.5M shares/day (Fri 42.2M); OI 91,760 / 86,944 on the Jan 80C/82C, 46,937 on the 84C, 152,292 on the 83C; legs 2.8–5.0% wide ($0.01–0.08) at the Dec 11 close. The 78P (15.4% wide) failed the gate, so no put credit spread is offered [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED (Sunday $81.78, overnight $81.82: flat; no session since). Long bonds keep rising on bad news for bonds: the 10-year fell 13 bp last week through a 12–0 hike and three hawkish speeches, GDPNow is down to 1.5% and 2s10s is only +14 bp, so the market is pricing tighter policy slowing growth. TLT is 1.8% above its 50-day ($80.33) with cheap options (IV rank 24). Target the $83.55 200-day, then $84.4 (1σ). Risk: crude bounced overnight, a January hike is ~75% priced, the BoE, ECB and BoJ are all expected to hike this week, and firm retail sales or a weak 20-year auction would send TLT back to $80. Invalid on a close below $80 (under the 50-day). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $80C / sell $82C (mids 2.16 − 0.965) · Jan 15 '27 · debit $1.20 · capital ~$120 · max profit ~$80 · BE $81.19 · R:R 1:0.67 · POP ~57% · exit +50% (~$1.79; max value $2.00) / stop −50% (~$0.60) or a close below $80; close by Jan 5 (10 days to expiry) — in-the-money long (Δ 0.73) puts the breakeven 0.7% below spot, so it profits if TLT just holds $81.19; used instead of a put credit spread because the 78P failed the width gate; close early if the short $82 call is in the money into an ex-dividend date" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $82C / sell $84C (mids 0.965 − 0.355) · Jan 15 '27 · debit $0.61 · capital ~$61 · max profit ~$139 · BE $82.61 · R:R 1:2.28 · POP ~36% · exit +75–100% (~$1.07–1.22) / stop −50% (~$0.30) or a close below $80; close by Jan 5 (10 days to expiry) — near-the-money long (Δ 0.46), short leg ~0.83σ higher at $84, just above the $83.55 200-day; R:R above 1:2" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $83C (mid 0.595) · Jan 15 '27 · debit $0.59 · capital ~$59 · max profit uncapped (~$85 at $84.44) · BE $83.59 · R:R 1:1.43 at $84.44 · POP ~24% · exit +75–100% (~$1.04–1.19) / stop −50% (~$0.30) or a close below $80; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 24 and ATM IV only 11%; Δ 0.33, 32 days to expiry; needs a move through the 200-day" },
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Monday, Dec 14 2026 — Trading day, built pre-market ~2:20 am ET (overnight-session quotes ~1:30–2:00 am ET; the 4 am pre-market had not opened); stock and option quotes = Fri Dec 11 close (S&P 500 +0.28% to 7,066.17, −3.16% on the week; VIX 23.25); overnight: S&P futures +0.68%, WTI $78.07 (+1.1%)</b> · window: last 3 days → next 2 weeks ·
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
