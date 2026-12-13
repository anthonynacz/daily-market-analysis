import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Sunday, December 13, 2026 — WEEK-AHEAD EDITION (markets closed; built ~2–4 am ET; no pre-market).
 * Stock closes, 50/200-day averages, RSI and 20-day volume computed from Nasdaq historical daily bars (Fri Dec 11 close), cross-checked
 * against StockAnalysis closes. Option bid/ask, open interest and volume from the Nasdaq option chain (Dec 11 session); per-strike IV and
 * delta computed from those mids (Black-Scholes on the put-call-parity forward); IV rank, IV percentile and 30-day option volume from
 * OptionCharts. 1σ and POP use 32 days (Mon Dec 14 → Jan 15). Nothing is re-estimated: there is no Sunday pre-market.
 * Regime: RISK-OFF (S&P 500 −3.16% on the week to 7,066.17, 9.6% below its record, under its 50- and 200-day; VIX 23.25; Fed hiking).
 * Re-price every idea at Monday's 9:30 am open.
 * Window: last 3 days (Dec 10) → coming 2 weeks (Dec 27).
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

// 18-day axis: Dec 10 .. Dec 27 (last 3 days → coming 2 weeks). Today = index 3 (Dec 13).
const DAYS = [
  { idx: 0, date: "Dec 10", dow: "Thu" },
  { idx: 1, date: "Dec 11", dow: "Fri" },
  { idx: 2, date: "Dec 12", dow: "Sat" },
  { idx: 3, date: "Dec 13", dow: "Sun" }, // TODAY
  { idx: 4, date: "Dec 14", dow: "Mon" },
  { idx: 5, date: "Dec 15", dow: "Tue" },
  { idx: 6, date: "Dec 16", dow: "Wed" },
  { idx: 7, date: "Dec 17", dow: "Thu" },
  { idx: 8, date: "Dec 18", dow: "Fri" },
  { idx: 9, date: "Dec 19", dow: "Sat" },
  { idx: 10, date: "Dec 20", dow: "Sun" },
  { idx: 11, date: "Dec 21", dow: "Mon" },
  { idx: 12, date: "Dec 22", dow: "Tue" },
  { idx: 13, date: "Dec 23", dow: "Wed" },
  { idx: 14, date: "Dec 24", dow: "Thu" },
  { idx: 15, date: "Dec 25", dow: "Fri" },
  { idx: 16, date: "Dec 26", dow: "Sat" },
  { idx: 17, date: "Dec 27", dow: "Sun" },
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
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 10: the AI trade led a rout. QQQ −3.23%, SMH −5.11%, XLK −4.15%; Nvidia −5.46% to $125.57. Trigger: Nscale paused its 8 GW West Virginia campus (Anthropic lease up to $44.6B) until project financing closes, expected Q1 2027; only $6.4B of $105.8B signed contracts is classed as active, its IPO slips to 2027 and the $1.65B Anyscale deal is cancelled [Nasdaq historical; CNBC/FT via digest]", tickers: "QQQ · NVDA · SMH · CRWV",
    rec: "REDUCE debt-financed AI exposure: QQQ is 7.0% under its 50-day and 6.6% under its 200-day even after Friday's bounce." },
  { id: "t2", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Dec 11: chips bounced. SMH +3.27% to $427.03, QQQ +1.26% to $640.57. Broadcom +8.72% to $350.80 on 59.7M shares (20-day avg 32.3M), a third straight gain after its Dec 9 report: revenue $35.44B (+97%), AI semiconductor revenue $22.3B, FY27 AI target raised to $125B from $115B, Q1 guide $38.7B, dividend +11% to $0.72, $20B buyback. Micron +6.62% to $756.75, Meta +5.85% to $687.34, AMD +3.15%; no company-specific news for the others [Nasdaq historical; Motley Fool/Reuters summaries]", tickers: "AVGO · MU · META · SMH",
    rec: "BUY AVGO on a defined-risk basis: the one AI name with a beat, a raise and a volume breakout above its 50-day ($334.60). See the AVGO play." },
  { id: "t3", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 11: software and AI integrators missed the bounce. ServiceNow −5.50% to $75.55 (lowest since Jan 2023 per Benzinga), Salesforce −2.87%, IGV −0.65%, Microsoft −0.38% to $439.91, a new 20-day closing low under its 200-day ($448.63). Dell −8.85% to $300.80 and Super Micro −3.53% after Jensen Huang told the House Intelligence Committee Nvidia will keep ownership of AI systems supplied to regional clouds (WSJ: cuts server makers out of some sales). CoreWeave −7.24% to $40.75 [Nasdaq historical; Yahoo Finance/WSJ; Benzinga]", tickers: "MSFT · NOW · DELL · CRWV",
    rec: "SELL rallies in MSFT: no bid on a +1.3% Nasdaq day. A bear put debit spread fits; see the MSFT play." },
  { id: "t4", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11, after the close: Nasdaq-100 annual reconstitution (CONFIRMED, Nasdaq release), effective before the open Mon Dec 21. Adds: Anthropic (fast entry), General Motors, Hilton, Kimberly-Clark, Medline. Deletes: Alnylam, CoreWeave, DexCom, Microchip, Old Dominion. ANT +4.68% to $121.64 before the list; CRWV ~$41.28 after hours. Also Friday: OpenAI launched GPT-6.3 Astra, priced below Anthropic's model [Nasdaq release via Yahoo Finance; 24/7 Wall St; digest]", tickers: "ANT · CRWV · MCHP · QQQ",
    rec: "AVOID chasing the adds: ANT is up 32% in 10 sessions with a lock-up release on Dec 15. Deletions face forced selling into the Dec 18 close." },
  { id: "t5", ind: "tech", dayIdx: 4, future: true, impact: 3, dir: "BEARISH", conf: 1, basis: "Dec 18 25-delta put IV 138% vs call IV 127% (+11 vol pts, widened from +7 on Dec 10) [Nasdaq option chain]. Not counted: revisions flat (0 up / 0 down), history 3 up / 5 down in 8, read-through split (Broadcom demand vs Nscale financing)",
    headline: "Mon Dec 14 AMC: Oracle FQ2, call 5:00 pm ET (CONFIRMED, Oracle IR). Consensus non-GAAP EPS $1.88–1.89, revenue ~$21.3B (+33%); guide EPS $1.85–1.93. Dec 18 straddle implies ±15.0%; 30-day IV 85%, IV rank 86. Watch capex (~$17B), RPO vs $664B and free cash flow (−$5.4B last quarter); 5-year CDS above 400 bp; five target cuts in a week. Next-session moves after the last 8 reports: 3 up / 5 down. ORCL $97.18, 20% under its 50-day. MKS investor day 9:00 am ET (CONFIRMED) [investor.oracle.com; Zacks; TIKR; Nasdaq option chain; OptionCharts]", tickers: "ORCL · CRWV · MSFT · MKSI",
    rec: "AVOID longs into the print: a miss on cash flow hits the whole AI-credit complex; sentiment is washed out, so a squeeze is the risk. Any position should be a defined-risk spread sized for ±15%." },
  { id: "t6", ind: "tech", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15: Anthropic's first lock-up release, up to ~303M shares (ESTIMATED: prospectus as cited by secondary sources; one source says 299M; further tranches Jan 5, Jan 19, Feb 2). ANT $121.64, +32% in 10 sessions, IPO price $83. Cisco virtual annual meeting 11:00 am ET (CONFIRMED, Cisco IR) [Investing.com via Yahoo; Motley Fool; Nasdaq historical]", tickers: "ANT · QQQ · CSCO",
    rec: "AVOID ANT until the supply clears: new stock after a 32% run pulls against Dec 18–21 index buying. No lean: drift alone is not a signal." },
  { id: "t7", ind: "tech", dayIdx: 6, future: true, impact: 1, dir: "MIXED",
    headline: "Wed Dec 16 BMO: Jabil FQ1, call 8:30 am ET (CONFIRMED, company announcement). Consensus core EPS ~$4.00–4.05, revenue ~$11.0B; guide EPS $3.80–4.20. Dec 18 straddle ±10.2%. Report-day moves, last 8: 4 up / 4 down; the last three fell. JBL $233.01, 12% under its 50-day [Earnings Whispers via Finviz; Nasdaq option chain; Nasdaq historical]", tickers: "JBL · DELL · SMCI",
    rec: "WATCH: the first AI-hardware integrator to report since Nvidia said it will own regional-cloud systems. No lean: flat revisions, split history." },
  { id: "t8", ind: "tech", dayIdx: 7, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Micron FQ1, call 4:30 pm ET (CONFIRMED, Micron IR Nov 19). Consensus EPS ~$38.26, revenue ~$61.8B vs a guide of $61.5B ± $1.5B and gross margin ~86.25%. Dec 18 straddle ±11.5%; put IV 108% vs call IV 101%. Next-session moves, last 8: 3 up / 5 down (3 of the last 4 up). MU $756.75, +17% in 10 sessions; RBC cut its target to $1,000 but expects a slight beat and raise [investors.micron.com; Benzinga; Nasdaq option chain; Nasdaq historical]", tickers: "MU · SNDK · SMH",
    rec: "WATCH: memory pricing decides it. No lean: one upward revision and four straight beats, against a 17% run-up and mild put skew." },
  { id: "t9", ind: "tech", dayIdx: 7, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "EPS revisions 0 up / 3 down for the quarter, next quarter and fiscal year [Nasdaq/Zacks earnings forecast]. Skew slightly call-side (−4 vol pts), not counted",
    headline: "Thu Dec 17 BMO: Accenture FQ1, call 8:00 am ET (CONFIRMED, Accenture newsroom Dec 1). Consensus EPS $3.90, revenue ~$19.4B; guide revenue $18.95–19.60B. Dec 18 straddle ±9.0%. Report-day moves, last 8: 3 up / 5 down. ACN $238.93, 0.8% above its 50-day [Accenture; Earnings Whispers; Nasdaq option chain; Nasdaq/Zacks]", tickers: "ACN · IBM",
    rec: "WATCH: estimates are slipping into the print. A bear put debit spread fits only after a close below $237 (the 50-day)." },
  { id: "t10", ind: "tech", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: Commerce Secretary Lutnick is reported to testify to Senate Banking on export controls (ESTIMATED: Reuters and Investing.com week-ahead; not on a Senate page; time n/a), a week after Nvidia's 10-Q disclosed export probes. NVDA $127.53, 31% under its 50-day, 52-week low $123.88. BlackBerry FQ3 at 5:30 pm ET (CONFIRMED) [Reuters via Devdiscourse; Nasdaq historical; Finviz]", tickers: "NVDA · AMD · SMH · BB",
    rec: "AVOID NVDA into the hearing: headline risk in both directions with the legal overhang unscoped. Bearish below $123.88." },
  { id: "t11", ind: "tech", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 21, before the open: index changes take effect (CONFIRMED). Nasdaq-100 adds ANT, GM, HLT, KMB, MDLN and drops ALNY, CRWV, DXCM, MCHP, ODFL. S&P 500 adds Cheniere and Roivant, replacing Alexandria Real Estate and Mosaic. Friday closes: LNG $309.21 (−3.62%), ROIV $43.69 [Nasdaq release; S&P DJI release]", tickers: "ANT · CRWV · LNG · ROIV",
    rec: "WATCH: index-add buying is front-run into the Dec 18 close; do not chase adds on the effective date." },
  { id: "e1", ind: "energy", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 11: crude collapsed. WTI −5.75% to $77.20 and Brent −6.0% to $84.77, the lowest settles since August (WTI ~−7% on the week), after the House passed a non-binding resolution 213–208 to halt military action against Iran and Israel's Knesset installed a minority government under Gadi Eisenkot, seen as less hawkish on Iran. USO −5.47% to $128.87 on 4.7M shares, under its 200-day ($133.31); XLE −4.81% to $58.82 on double volume; Exxon −5.26%, Chevron −5.53% [CNBC; DTN; Oilprice.com; Nasdaq historical]", tickers: "USO · XLE · XOM · CVX",
    rec: "SELL rallies: bearish while USO is below $135. A bear put debit spread fits; see the USO play." },
  { id: "e2", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: the IEA's December Oil Market Report cut the 2027 surplus to 2.5 mb/d from 3.8 mb/d (2027 demand +2.2 mb/d to 104.4 mb/d; supply cut 1.3 mb/d to 106.9 mb/d; Russian output −9% m/m). Baker Hughes rigs flat at 607 for a third week (oil 470). Natural gas: storage −23 Bcf vs −27 to −30 expected, yet January futures jumped ~9% Thursday on short covering; UNG +9.17% Thursday, −0.44% Friday to $11.26 [Zawya/Reuters; DTN; Oil & Gas Journal; FXEmpire; Nasdaq historical]", tickers: "USO · UNG · XLE",
    rec: "HOLD the bearish crude view: a smaller surplus is still a surplus, and price ignored the report. Natural gas is a separate, squeeze-prone trade." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12 – Sun Dec 13: the Senate cleared the stopgap funding bill with no Iran restrictions; no Senate vote on the House Iran resolution (Sen. Kaine plans to force a war-powers vote, no date). Unconfirmed weekend reports: the IRGC claims two more tankers hit mines, and Iran ordered a second nationwide shutdown to save fuel. No confirmed market-moving energy event; crude reopens Sunday 6 pm ET [NewsLantern; WUNC/NPR; Middle East Monitor; single-source aggregators]", tickers: "USO · XLE",
    rec: "WATCH the Sunday reopen: one Hormuz headline can add $5 to crude, which is the main risk to the USO play." },
  { id: "e4", ind: "energy", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 14: OPEC Monthly Oil Market Report (ESTIMATED: date from search summaries of OPEC's publications page and Investing.com; opec.org unreachable; ~7:00 am ET). The November edition had 2027 demand growth at +2.55 mb/d, far above the IEA's view. No OPEC+ meeting falls in the window; the next ministerial is Jun 6, 2027 [Investing.com; Argus; TASS]", tickers: "USO · XLE",
    rec: "WATCH: an unchanged OPEC demand view will not offset politics; a cut to it would add to the bearish case." },
  { id: "e5", ind: "energy", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16, 10:30 am ET: EIA weekly petroleum status report (CONFIRMED: eia.gov lists no December exceptions); API on Tue Dec 15 (ESTIMATED). Crude stocks have built for five straight weeks to 424.6M bbl, four of them more than expected; consensus not yet posted. USO moved with the inventory surprise on only 3 of the last 7 release days [eia.gov; Reuters polls via BOE Report/TradingView; Nasdaq historical]", tickers: "USO · XLE",
    rec: "WATCH: a sixth build confirms the surplus; a draw is the squeeze risk for the USO play. No lean: the print has not driven same-day price." },
  { id: "e6", ind: "energy", dayIdx: 7, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 17, 10:30 am ET: EIA natural gas storage (CONFIRMED, EIA schedule; early estimate ~−43 Bcf); Baker Hughes rig count Fri Dec 18, 1:00 pm (ESTIMATED; prior 607). Stocks are 3,811 Bcf, 4.6% above the 5-year average; managed money held a record net short on Dec 1 [ir.eia.gov; Price Futures Group; FXEmpire]", tickers: "UNG",
    rec: "WATCH: last week a bearish storage miss still produced a 9% rally, so the print is no guide to direction." },
  { id: "e7", ind: "energy", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23, 10:30 am ET: EIA weekly petroleum status report (CONFIRMED, no holiday shift listed) and the Baker Hughes holiday-week rig count (ESTIMATED: precedent only). Natural gas storage follows Thu Dec 24, 10:30 am (CONFIRMED). Cheniere joins the S&P 500 two days earlier [eia.gov; ir.eia.gov; S&P DJI]", tickers: "USO · XLE · LNG",
    rec: "WATCH: thin pre-holiday trade can exaggerate the reaction; avoid adjusting spreads around the release." },
  { id: "h1", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 10: Bausch Health's unsolicited $7.00-a-share cash proposal for Vanda became public (64% premium); Vanda's board rejected it and adopted a poison pill. VNDA +31.50% to $5.615; Bausch −7.74%. Bristol Myers agreed to buy private Halia Therapeutics for $1.8B upfront (BMY −2.17%); Humana held +0.29% on its 2027 guide in a −3% tape [Bloomberg; Seeking Alpha; Nasdaq historical]", tickers: "VNDA · BHC · BMY · HUM",
    rec: "AVOID chasing VNDA: a rejected bid plus an FDA decision due a day later was a two-way binary." },
  { id: "h2", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: two FDA outcomes. Vanda received a complete response letter for imsidolimab citing manufacturing at a third-party site (no efficacy or safety issues per Vanda): VNDA +3.65% to $5.82, then −8% after hours. Corcept said the FDA extended its relacorilant review 90 days, to Mar 17, 2027 from Dec 17: CORT +7.97% to $74.55. Viking −5.55% to $38.15 as the AbbVie chatter stayed unconfirmed [Seeking Alpha; GuruFocus; HCPLive; StockTitan; Nasdaq historical]", tickers: "VNDA · CORT · VKTX",
    rec: "HOLD CORT only as a small stock position: the December binary is gone. VNDA sits ~17% under a rejected bid with a fixable rejection in hand." },
  { id: "h3", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 11: healthcare did not join the bounce. XLV −0.10% to $179.46 (−3.19% on the week, 0.5% under its 50-day), XBI −0.10%; Humana −2.46% to $414.77, Gilead −1.87%, Bristol −1.80%, Pfizer −0.82% to $27.82 (fourth straight decline). Lilly +0.36% to $1,374.86 after EMBER-3 final survival data (median OS 34.4 vs 23.2 months, HR 0.65) missed its significance boundary [Nasdaq historical; OncLive; sabcs.org]", tickers: "XLV · HUM · PFE · LLY",
    rec: "HOLD: defensive, not leading. XLV needs a close back above $180.42 (the 50-day) before adding." },
  { id: "h4", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12: ASH day 1 myeloma data (CONFIRMED meeting, Dec 12–15). Pfizer MagnetisMM-5: PFS hazard ratio 0.56, but serious adverse events 72.8% vs 54.8%. Gilead/Kite anito-cel iMMagine-1: 96% response, 76% complete response, 18-month PFS 69%, no delayed neurotoxicity. J&J MonumenTAL-6: PFS HR ~0.11 (secondary summaries). No market reaction yet; Monday is the first read, along with Vanda's after-hours drop [gilead.com; OncLive; BioSpace; trendandticker]", tickers: "GILD · PFE · JNJ · LEGN",
    rec: "WATCH Monday's open: clean anito-cel safety is supportive for Gilead ahead of its Dec 23 FDA date; Pfizer's safety signal tempers a strong efficacy result." },
  { id: "h5", ind: "health", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: Pfizer full-year 2027 guidance call (CONFIRMED, pfizer.com Dec 8). Consensus 2027 EPS $2.97 (range $2.75–3.18; 1 up / 1 down); 2026 revenue guide $62.0–64.0B. Prior guidance days: +4.7% (Dec 2024), −3.4% (Dec 2025). Dec 18 straddle ±4.1%. PFE $27.82, 3.8% under its 50-day. ASH late-breaking abstracts the same morning (CONFIRMED date; Roche, Novo Nordisk, Disc Medicine, Pfizer) [pfizer.com; Nasdaq/Zacks; FiercePharma; Zacks; Nasdaq option chain]", tickers: "PFE · XLV · IRON",
    rec: "WATCH: J&J's light 2027 guide set a cautious tone. No lean: balanced revisions and a one-up, one-down history." },
  { id: "h7", ind: "health", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: FDA goal date for Mineralys' lorundrostat in hypertension (CONFIRMED, Mineralys releases and 8-Ks). MLYS $13.25, down from $14.94 on Dec 3 [ir.mineralystx.com; Nasdaq historical]", tickers: "MLYS",
    rec: "BINARY: stock only, small size. An approval removes the overhang; a rejection would be severe. No lean on a single-outcome event." },
  { id: "h8", ind: "health", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: FDA goal date for Gilead/Kite's anito-cel in fourth-line multiple myeloma (CONFIRMED, Gilead release Dec 12). ASH durability data were strong; approval is the expected outcome, so upside for a large cap is limited and a rejection is the tail. GILD $166.23. Praxis and Viatris goal dates fall on Sun Dec 27 (ESTIMATED, aggregator only). J.P. Morgan Healthcare Conference: Jan 11–14 (outside the window) [gilead.com; pdufa.bio; Nasdaq historical]", tickers: "GILD · PRAX · VTRS",
    rec: "HOLD GILD: the lower-risk way to own the decision. No lean: single-outcome binary with approval already expected." },
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 10: worst day since Nov 20. S&P 500 −2.91% to 7,046.57; VIX 26.23, above 3-month VIX (25.83). November CPI −0.1% m/m, 3.7% y/y; core +0.2%, 2.9% y/y (in line; energy −4.6%). Jobless claims 193k vs 192k. The $22B 30-year reopening drew 5.300% with a 2.57 bid-to-cover; TLT +0.59%. Dollar index +0.98% to 105.335, highest since March 2025 [Cboe; bls.gov; TreasuryDirect; Investing.com; Nasdaq historical]", tickers: "SPY · QQQ · TLT · UUP",
    rec: "RISK-OFF: keep defined-risk hedges. Bonds, not stocks, got the bid on an in-line CPI." },
  { id: "f2", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "MIXED",
    headline: "Fri Dec 11: a narrow bounce. S&P 500 +0.28% to 7,066.17, Nasdaq-100 +1.28% to 26,312.85, Dow −0.31% to 48,993.88, Russell 2000 −0.26% to 2,646.16. Week: S&P −3.16%, Dow −3.48%, Russell −4.57%, the S&P's second straight weekly loss and 9.6% below its record. VIX 23.25, back under 3-month VIX (24.22). Sectors on the week: energy −6.5%, utilities −6%, materials −5.1%, financials −3.9% [stl.news; Cboe; Nasdaq historical; KBL]", tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD hedges: SPY is 5.8% under its 50-day and 4.1% under its 200-day ($735.34); small caps lagged again. See the IWM play." },
  { id: "f3", ind: "finance", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: hawkish Fed speakers, falling yields. Goolsbee: inflation progress has 'stalled out', the Fed may already be late. Waller: considered 50 bp; the dots were 'a very hawkish signal'. Cook: 'at least two or three more' hikes. Yet the 10-year fell 5 bp to 4.88% and the 2-year to 4.74% on oil and growth worries; 2s10s +14 bp. January hike odds 71–80% depending on source; Kalshi 73%. TLT +0.28% to $81.78 [federalreserve.gov; investinglive; Treasury par curve; Kalshi; Nasdaq historical]", tickers: "TLT · SPY",
    rec: "BUY duration on dips: bonds rallied through three hawkish speeches. See the TLT play." },
  { id: "f4", ind: "finance", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 11: banks fell again. KRE −1.90% to $62.54, a tenth straight decline (RSI 20); XLF −0.66% to $54.31, a new 20-day closing low at its 200-day; Citi −1.20%, Wells Fargo −1.56%, JPMorgan −0.09%, Bank of America +0.02% to $45.33. Huntington −6.65% (cyber incident), Principal −8.63% (suspicious activity on its retirement platform), Brighthouse −15.90% ($4.1B take-private terminated). Strategy −6.48%, IBIT −1.78% [Nasdaq historical; investrade]", tickers: "KRE · XLF · BAC · HBAN",
    rec: "AVOID banks, but do not chase shorts: ten straight declines and an RSI of 20 invite a bounce. The BAC play is retired for that reason." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12: the President signed the stopgap after the Senate passed it 82–14 on Friday night (House 344–74). Funding runs through Mar 19, 2027; no shutdown, so BLS, Census and BEA releases stay on schedule. It excludes ~$67B of emergency Iran-war funding. Signed after the close, so no market reaction yet [WUNC/NPR; Fox News]", tickers: "SPY · TLT",
    rec: "HOLD: a tail risk removed, not a new catalyst. The next funding cliff is Mar 19." },
  { id: "f6", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Sun Dec 13: markets closed; futures reopen at 6:00 pm ET. Bitcoin ~$48,418 at ~2 am ET (+1.7% in 24h) after a week ranging from under $41,000 to above $51,000; a weekly close below $46,492 would be a record tenth straight down week. Unconfirmed weekend items: Houthi warning over Riyadh's financial district; USTR found Mexico's manufacturing policies actionable under Section 301 [CoinGecko; coinotag; single-source aggregator]", tickers: "IBIT · SPY · MSTR",
    rec: "WATCH the futures reopen and bitcoin's weekly close; do not pre-position on unconfirmed weekend headlines." },
  { id: "f7", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 14: White House evidentiary hearing on removing Fed Governor Lisa Cook (CONFIRMED date per Bloomberg Government/Reuters; time n/a; Cook will not attend). Also 13- and 26-week bill auctions; no Fed Board speakers [bgov.com; Schaeffer's; Treasury]", tickers: "TLT · SPY · UUP",
    rec: "WATCH: a removal move would be a Fed-independence shock (steeper curve, weaker dollar). No odds exist, so no lean." },
  { id: "f8", ind: "finance", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: November PPI (CONFIRMED, bls.gov). Consensus −0.2% m/m (prior +0.3%); core +0.2% (prior +0.3%). Empire State survey (ESTIMATED date; consensus 10.3, prior 7.8). Fed Vice Chair Bowman testifies to Senate Banking at 10:00 am (CONFIRMED). Core PPI came in under forecast in 5 of the last 8 releases [bls.gov; Investing.com; federalreserve.gov]", tickers: "TLT · SPY · XLF",
    rec: "WATCH: a soft print supports the TLT play. No lean: 5 of 8 is short of a reliable pattern and the energy drop is already in consensus." },
  { id: "f9", ind: "finance", dayIdx: 6, future: true, impact: 3, dir: "BULLISH", conf: 1, basis: "Private reads above the flat consensus: CNBC/NRF Retail Monitor +0.19% m/m (core +0.29%) and Bank of America card spending +0.5% m/m [NRF; BofA Institute]. Not counted: retail sales beat forecast in 5 of the last 8 (under 70%)",
    headline: "Wed Dec 16, 8:30 am ET: November retail sales (CONFIRMED, census.gov). Consensus 0.0% m/m (prior +0.2%); ex-autos −0.1% (prior +0.6%). Industrial production 9:15 (CONFIRMED; consensus +0.1%), flash PMIs 9:45 (CONFIRMED, S&P Global), business inventories 10:00, Atlanta Fed GDPNow update (Q4 at 1.5%, down from 3.1% on Dec 1) [census.gov; federalreserve.gov; pmi.spglobal.com; Investing.com; FXEmpire; Atlanta Fed]", tickers: "XRT · SPY · TLT",
    rec: "WATCH: the bar is low. A beat helps retailers and hurts TLT; a miss confirms the GDPNow slide. Falling gasoline prices drag the nominal figure." },
  { id: "f10", ind: "finance", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: Bank of England decision (CONFIRMED date; +25 bp to 4.25% expected, ~89% priced) and ECB decision with press conference (CONFIRMED date; +25 bp expected; times ESTIMATED 7:00 and 8:15 am ET). US housing starts (consensus 1.260M, prior 1.309M) and import prices 8:30 am (CONFIRMED); jobless claims (consensus 195k) and Philly Fed (11.8) (ESTIMATED) [bankofengland.co.uk; ecb.europa.eu; census.gov; bls.gov; Investing.com; investrade]", tickers: "TLT · FXE · ITB",
    rec: "WATCH: hikes abroad keep global yields firm and are a risk to the TLT play; housing starts missed forecast in 4 of the last 6." },
  { id: "f11", ind: "finance", dayIdx: 8, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Dec 18: triple witching (ESTIMATED: third Friday; Schaeffer's) and index rebalances trade in the closing auction. Bank of Japan decision overnight (CONFIRMED meeting Dec 17–18, boj.or.jp; +25 bp to 1.50% expected; USD/JPY 161.35). University of Michigan final December sentiment 10:00 am (CONFIRMED; preliminary 55.7) [boj.or.jp; sca.isr.umich.edu; Schaeffer's; Investing.com]", tickers: "SPY · QQQ · EWJ",
    rec: "EXPECT pinning and heavy volume; a BoJ hike with the yen at 161 can jolt carry trades. Do not open short-dated spreads into the close." },
  { id: "f12", ind: "finance", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: Conference Board consumer confidence 10:00 am ET (CONFIRMED; prior 103.3; consensus not posted) and a 20-year Treasury reopening (CONFIRMED date, Treasury schedule; size due Dec 17) [conference-board.org; Treasury]", tickers: "TLT · SPY",
    rec: "WATCH the 20-year: weak long-end demand in thin trade is the cleanest risk to long-duration positions." },
  { id: "f13", ind: "finance", dayIdx: 13, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 23, 8:30 am ET: Q3 GDP third estimate (prior 4.3%), November personal income and outlays with PCE (prior core +0.3% m/m), durable goods (all CONFIRMED, bea.gov / census.gov); new home sales 10:00 am (prior 701k). Consensus not posted. The Cleveland Fed nowcast for November core PCE reads ~0.25% m/m (ESTIMATE: column labels lost in extraction); core PCE has not beaten forecast in 8 releases [bea.gov; census.gov; clevelandfed.org; Investing.com]", tickers: "TLT · SPY",
    rec: "WATCH: the Fed's preferred inflation gauge lands in thin pre-holiday trade. No lean until a consensus exists." },
  { id: "f14", ind: "finance", dayIdx: 14, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 24: NYSE closes at 1:00 pm ET; closed Fri Dec 25 (CONFIRMED, nyse.com). Jobless claims 8:30 am (ESTIMATED). After the window: 2- and 5-year note auctions Dec 28, 7-year Dec 29, FOMC minutes Dec 30, next FOMC Jan 26–27 (CONFIRMED) [nyse.com; Treasury; federalreserve.gov]", tickers: "SPY · TLT",
    rec: "EXPECT thin liquidity: avoid opening or adjusting spreads in the half session." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 10: guidance cuts across discretionary. Birkenstock −23.05% to $25.01 (FY27 guide miss), Lovesac −50.26% (comps −17.4%, outlook swung to a loss), Coty −16.82% (Goldman cut to Sell). After the close RH reported revenue $909M vs ~$932M and adjusted EPS −$0.16 vs +$0.67, and Costco reported FQ1 [Nasdaq historical; Nasdaq calendar; Finviz]", tickers: "BIRK · LOVE · COTY · RH",
    rec: "AVOID discretionary names with falling guidance; the pattern repeated all week (Lululemon, Birkenstock, RH)." },
  { id: "c2", ind: "consumer", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 11: RH −22.61% to $64.46 (−34% on the week) after cutting FY revenue growth to 2.7–3.2% from 5.5–7.0% and free cash flow to ~$200M from $300–400M; the CEO cited a 'sharp and sudden downturn' in housing. Homebuilders held: ITB +0.75% to $91.57, Lennar +0.09% to $75.91 [TIKR; 24/7 Wall St; Nasdaq historical]", tickers: "RH · LEN · ITB · KBH",
    rec: "AVOID housing-linked discretionary: a direct bearish read for Lennar (Dec 16) and KB Home (Dec 22)." },
  { id: "c3", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 11: Costco −1.64% to $1,048.88 (−5.08% on the week) despite FQ1 revenue $75.77B vs ~$75.0B, comps +11.0% (+7.7% ex gas and currency) and adjusted EPS $4.93 vs $4.92; coverage cites a softer outlook for the current quarter. The Dec 9 report's bullish lean (low confidence) is scored a miss. Staples lagged: XLP −0.70% [Costco release via Finviz; Schaeffer's; Nasdaq historical]", tickers: "COST · WMT · XLP",
    rec: "HOLD: an in-line quarter sold from a record high. Support is the 50-day near $1,037." },
  { id: "c4", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Dec 11: cheaper oil and firm spending data lifted travel and retail. United +10.81% to $113.19, American +9.31%, Delta +6.76%, JETS +7.23%; XLY +0.80%, XRT +1.20%. Bank of America card spending per household rose 5.2% y/y in November (+0.5% m/m); the CNBC/NRF Retail Monitor showed +0.19% m/m. GameStop −17.56% after filing an at-the-market offering of up to ~600M shares [Nasdaq historical; BofA Institute; NRF; StockStory; Yahoo Finance]", tickers: "UAL · JETS · XRT · GME",
    rec: "HOLD airlines as the cleanest beneficiary of falling crude; do not chase a one-day 10% move." },
  { id: "c5", ind: "consumer", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15: EU committee meeting on Tesla's supervised self-driving software (ESTIMATED: electrive says it moved from Dec 1 and a vote 'could' take place; it has been postponed before). Approval needs 15 of 27 states; a rejection would void roughly a dozen national approvals. TSLA $349.17, −15.0% on the week and 8.6% under its 50-day; Wells Fargo started at Equal Weight ($345 target) [electrive; 24/7 Wall St; Nasdaq historical]", tickers: "TSLA",
    rec: "WATCH: a binary with no directional evidence. TSLA fell ~6% on Nov 25 when the vote was delayed; bearish below $345.82 (the 20-day closing low)." },
  { id: "c6", ind: "consumer", dayIdx: 6, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "Shares fell the session after 6 of the last 8 reports [Nasdaq calendar and historical]; read-through from RH's Dec 10 guide cut on a 'sharp and sudden' housing downturn [TIKR]. Not counted: revisions flat (0 up / 0 down), skew call-side",
    headline: "Wed Dec 16 AMC: Lennar FQ4, call Thu 11:00 am ET (CONFIRMED, company release Dec 2). Consensus EPS $1.44, revenue ~$8.6–8.8B; guide EPS $1.30–1.65, gross margin 15.5–16.0%. Dec 18 straddle ±7.9%. LEN $75.91, 7.0% under its 50-day, 52-week low $71.78; EPS missed in 3 of the last 4 [Finviz/PR Newswire; Nasdaq calendar; Nasdaq option chain; Nasdaq historical]", tickers: "LEN · ITB · KBH · DHI",
    rec: "AVOID into the print: a miss or soft orders tests $71.78; a relief bounce needs stable margins. A bear put debit spread fits only below $71.78." },
  { id: "c7", ind: "consumer", dayIdx: 7, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Nike FQ2, release ~4:15 pm, call 5:00 pm ET (CONFIRMED, Business Wire Nov 20). Consensus EPS $0.36 (vs $0.53 a year ago), revenue ~$11.1B; Nike flagged a ~400 bp revenue headwind from timing. Dec 18 straddle ±7.6%. Next-session moves, last 8: 3 up / 5 down; both prior December reports fell. NKE $34.16, 6.4% under its 50-day [Business Wire via Finviz; Nasdaq calendar; Nasdaq option chain; Nasdaq historical]", tickers: "NKE · LULU · BIRK",
    rec: "WATCH: no lean. Three upward EPS revisions and call-side skew point up; Lululemon, Birkenstock and its own December record point down. Bearish only below $31.97 (the 52-week low)." },
  { id: "c8", ind: "consumer", dayIdx: 7, future: true, impact: 1, dir: "BEARISH", conf: 2, basis: "EPS revisions 0 up / 2 down for the quarter and 0 up / 4 down for the year [Nasdaq/Zacks earnings forecast]; drift −12.0% in 10 sessions, RSI 34 [Nasdaq historical]",
    headline: "Thu Dec 17 BMO: General Mills FQ2, ~7:00 am ET (CONFIRMED, Business Wire). Consensus EPS $0.95–0.96 (vs $1.10 a year ago), revenue ~$4.71B; FY guide $3.00–3.20. Dec 18 straddle ±5.4%. GIS $31.54, a new 20-day closing low, 6.5% under its 50-day and 1.2% above its 52-week low [Business Wire via Finviz; Earnings Whispers; Nasdaq option chain; Nasdaq historical]", tickers: "GIS · XLP · CAG",
    rec: "AVOID into the print: estimates and price are both falling. A miss breaks $31.18; a bounce needs a held full-year guide (it rose after 3 of the last 4)." },
  { id: "c9", ind: "consumer", dayIdx: 7, future: true, impact: 1, dir: "BEARISH", conf: 1, basis: "EPS revisions 0 up / 2 down [Nasdaq/Zacks earnings forecast]. Not counted: history 3 up / 5 down, skew +5 vol pts",
    headline: "Thu Dec 17 BMO: CarMax FQ3, call 8:00 am ET (CONFIRMED, Business Wire Nov 24). Consensus EPS $0.40 (vs $0.51 a year ago), revenue ~$6.48B. Dec 18 straddle ±12.7%; report-day moves, last 8: 3 up / 5 down, three of them worse than −15%. KMX $51.83. Cintas FQ2 the same morning (CONFIRMED; cons. $1.36; straddle ±4.1%) [Business Wire/Morningstar; Nasdaq calendar; Nasdaq option chain]", tickers: "KMX · CTAS",
    rec: "WATCH: falling estimates into a ±13% implied move. No option idea: the binary is priced rich; wait for the print." },
  { id: "c10", ind: "consumer", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18 BMO: Carnival FQ4, call 10:00 am ET (CONFIRMED, company release Dec 9). Consensus EPS $0.23, revenue ~$6.4B; first 2027 guidance. Dec 18 straddle ±6.4%; put IV 74% vs call IV 61%. CCL $29.46, 4.6% above its 50-day; Carnival does not hedge fuel. Darden FQ2 (CONFIRMED; cons. $2.26) and Winnebago FQ1 (CONFIRMED; cons. $0.30) also report [Seatrade/Finviz; Earnings Whispers; Nasdaq option chain; Nasdaq historical]", tickers: "CCL · DRI · WGO",
    rec: "HOLD: no lean. One upward revision and a 6% fall in crude point up; heavy put skew points down." },
  { id: "c12", ind: "consumer", dayIdx: 12, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "Shares fell the session after 6 of the last 7 reports [Nasdaq calendar and historical]. Not counted: revisions flat; RH read-through will be superseded by Lennar",
    headline: "Tue Dec 22 AMC: KB Home Q4, call 5:00 pm ET (CONFIRMED, company release). Consensus EPS $1.19 (vs $1.92 a year ago), revenue ~$1.53B; guide housing revenue $1.45–1.65B. KBH $43.89, −12.7% in 10 sessions [Finviz/PR Newswire; Nasdaq calendar; Nasdaq historical]", tickers: "KBH · LEN · ITB",
    rec: "WATCH: it will key off Lennar on Dec 16–17. Avoid new longs in builders until both have reported." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "USO", name: "United States Oil Fund", rank: 1, spot: "$128.87 (Fri Dec 11 close, −5.47%; no pre-market on Sunday, crude futures reopen 6 pm ET) [Nasdaq historical / StockAnalysis ($128.87)]", sentiment: "Bearish",
    catalyst: "WTI −5.75% to $77.20 and Brent −6.0% to $84.77 on Dec 11, lowest settles since August (House Iran resolution 213–208; new Israeli government under Eisenkot) · OPEC monthly report Mon Dec 14 (EST.) · EIA weekly Dec 16 and Dec 23, 10:30 am ET (CONFIRMED, eia.gov); crude stocks built five straight weeks · no OPEC+ meeting in the window · no earnings, no dividend",
    iv: "IV ~35.7% ATM (Jan 15; 135P 35.6%, 130P 35.7%, 125P 36.6%, 120P 37.9%) · 30-day IV 35.6%, IVR 10, IV percentile 10 [OptionCharts] · no earnings, implied move n/a · 1σ to Jan 15 ±$13.6 (±10.6%, 32 days from Mon Dec 14)", liq: "A — 30d avg ~112k contracts/day (Fri 302k), 20d avg ~2.9M shares/day (Fri 4.7M); OI 1,680 / 9,225 on the Jan 135P/120P, 3,619 on the 130P, 5,263 on the 125P; legs 3.3–5.2% wide ($0.12–0.30) at the Dec 11 close. XLE was the alternative but only one of its January puts passed the 10% width gate [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED and re-struck (then $136.33, now $128.87: −5.5%, working). Friday's close confirmed the break: USO is under its 200-day ($133.31) and 12.9% under its 50-day ($147.90) at a new 20-day closing low, on triple Thursday's volume, as the war premium drained (House vote, less hawkish Israeli government) on top of five straight US crude builds; options are still cheap (IV rank 10). Target $115–120 (1σ is $115.25). Risk: RSI 34.5 after −7.0% in five sessions, the IEA just cut its 2027 surplus to 2.5 mb/d, the House resolution is non-binding, and one Hormuz headline can add $5 to crude. Invalid on a close above $135. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $135P / sell $120P (mids 9.10 − 2.32) · Jan 15 '27 · debit $6.78 · capital ~$678 · max profit ~$822 · BE $128.22 · R:R 1:1.21 · POP ~50% · exit +75–100% (~$11.87–13.56) / stop −50% (~$3.39) or a close above $135; close by Jan 5 (10 days to expiry) — in-the-money long (Δ −0.63) puts the breakeven at spot, so it profits if USO merely fails to rebound; short leg ~0.65σ lower at $120; R:R above 1:1" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $130P / sell $120P (mids 6.075 − 2.32) · Jan 15 '27 · debit $3.76 · capital ~$376 · max profit ~$624 · BE $126.24 · R:R 1:1.66 · POP ~44% · exit +75–100% (~$6.58–7.52) / stop −50% (~$1.88) or a close above $135; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.50), short leg ~0.65σ lower at the $120 target; R:R 1:1.66" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $125P (mid 3.85) · Jan 15 '27 · debit $3.85 · capital ~$385 · max profit open-ended to zero (~$590 at $115.25) · BE $121.15 · R:R 1:1.53 at $115.25 · POP ~30% · exit +75–100% (~$6.74–7.70) / stop −50% (~$1.93) or a close above $135; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 10; Δ −0.36, 32 days to expiry; target is the 1σ level" },
    ] },
  { ticker: "MSFT", name: "Microsoft", rank: 2, spot: "$439.91 (Fri Dec 11 close, −0.38%; no pre-market on Sunday) [Nasdaq historical / StockAnalysis ($439.91)]", sentiment: "Bearish",
    catalyst: "New 20-day closing low on a day the Nasdaq-100 rose 1.28%; software still sold (ServiceNow −5.50%, Salesforce −2.87%, IGV −0.65%) · Oracle FQ2 Mon Dec 14 AMC (CONFIRMED) is the next read on debt-funded AI cloud demand · PPI Dec 15, retail sales Dec 16, PCE Dec 23 (CONFIRMED) · FQ2 earnings Jan 27 (EST., Nasdaq algorithm; cons. EPS $4.86), after expiry · next ex-dividend Feb 18 ($0.98, Nasdaq), after expiry",
    iv: "IV ~35.9% ATM (Jan 15; 440P 35.9%, 415P 38.0%, 420P 37.8%, 390P 40.1%, 490C 33.3%, 495C 33.5%) · 30-day IV 35.8%, IVR 62, IV percentile 81 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$46.8 (±10.6%, 32 days from Mon Dec 14)", liq: "A — 30d avg ~472k contracts/day (Fri 358k), 20d avg ~27.5M shares/day (Fri 27.0M); OI 7,384 / 4,474 on the Jan 440P/415P, 9,377 / 7,513 on the 420P/390P, 6,084 / 53,151 on the 490C/495C; legs 5.8–8.6% wide ($0.25–1.10) at the Dec 11 close. The 410P (13.0% wide) and 430P (10.5%) failed the gate and are not used [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED and re-struck (then $441.60, now $439.91: −0.4%, flat to working). Microsoft made a new 20-day closing low while chips bounced, 13.9% under its 50-day ($511.04) and 1.9% under its 200-day ($448.63), down 15.6% in a month; software had no bid (ServiceNow at a three-year low) and Oracle on Monday is a direct read on debt-funded AI demand. A failed retest of $448 targets ~$415, then the 1σ level near $393. Risk: RSI 32 invites a bounce, a benign Oracle print would squeeze shorts, and IV rank 62 makes puts expensive (hence spreads only). Invalid on a close above $458 (the Dec 9 close). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $490C / buy $495C (mids 3.95 − 3.325) · Jan 15 '27 · credit $0.62 · capital ~$438 · max profit ~$62 · BE $490.62 · R:R 1:0.14 · POP ~83% · exit +50% (buy back ~$0.31) / stop on a close through $490 or a close above $458; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.07σ above spot (Δ 0.17), under the $511 50-day; harvests IV rank 62 and profits if MSFT simply stays below $490" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $440P / sell $415P (mids 18.70 − 9.50) · Jan 15 '27 · debit $9.20 · capital ~$920 · max profit ~$1,580 · BE $430.80 · R:R 1:1.72 · POP ~44% · exit +75–100% (~$16.10–18.40) / stop −50% (~$4.60) or a close above $458; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.46), short leg ~0.53σ lower at the $415 target; the short leg offsets expensive IV" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $420P / sell $390P (mids 11.075 − 4.275) · Jan 15 '27 · debit $6.80 · capital ~$680 · max profit ~$2,320 · BE $413.20 · R:R 1:3.41 · POP ~30% · exit +75–100% (~$11.90–13.60) / stop −50% (~$3.40) or a close above $458; close by Jan 5 (10 days to expiry) — pays ~3.4× on a continuation leg toward $390 (~1.07σ); IV rank 62 rules out a naked long put" },
    ] },
  { ticker: "AVGO", name: "Broadcom", rank: 3, spot: "$350.80 (Fri Dec 11 close, +8.72%; no pre-market on Sunday) [Nasdaq historical / StockAnalysis ($350.80)]", sentiment: "Bullish",
    catalyst: "FQ4 reported Dec 9 AMC: revenue $35.44B (+97%), AI semiconductor revenue $22.3B, FY27 AI target raised to $125B from $115B, Q1 guide $38.7B, dividend +11% to $0.72, $20B buyback (Motley Fool/Reuters summaries) · Oracle Mon Dec 14 AMC and Micron Thu Dec 17 AMC (both CONFIRMED) are AI read-throughs · Lutnick export-control testimony Dec 17 (EST.) · next earnings date n/a (Nasdaq: not provided; not before expiry on its quarterly pattern) · ex-dividend date n/a (prior ex-dates Sep 21, Jun 22, Mar 23 point to late December, ESTIMATE)",
    iv: "IV ~51.1% ATM (Jan 15; 350C 51.1%, 370C 50.8%, 380C 49.8%, 400C 48.6%, 300P 57.4%, 290P 58.0%) · 30-day IV 52.2%, IVR 39, IV percentile 69 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$53.1 (±15.1%, 32 days from Mon Dec 14)", liq: "A — 30d avg ~381k contracts/day (Fri 897k), 20d avg ~32.3M shares/day (Fri 59.7M); OI 14,308 / 7,587 on the Jan 300P/290P, 10,593 / 7,835 on the 350C/380C, 11,918 / 15,426 on the 370C/400C; legs 0.9–8.5% wide ($0.20–0.95) at the Dec 11 close. The 290P protective leg sits 17% below spot (round strike, OI 7,587, 8.4% wide; no $295 strike is listed). The 310P (11.3%) and 410C (12.0%) failed the gate and are not used [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "NEW (replaces Meta, whose Moderate spread is now fully in the money after a 5.9% jump: take the gain). Broadcom is the one AI name with a beat, a raised target and a volume breakout: +8.72% on 59.7M shares (20-day average 32.3M), three straight gains since the Dec 9 report, back above its 50-day ($334.60) while NVDA and AMD sit 18–31% below theirs; its customers are the hyperscalers funding AI from cash flow, not the neoclouds in financing trouble. Target the $367 200-day, then $380–404 (1σ). Risk: it is a long in a risk-off tape after a one-day 8.7% move, Oracle on Monday and Micron on Thursday can swing the AI complex, and it is still 4.4% under its 200-day. Invalid on a close below $334 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $300P / buy $290P (mids 5.90 − 4.175) · Jan 15 '27 · credit $1.73 · capital ~$827 · max profit ~$173 · BE $298.27 · R:R 1:0.21 · POP ~84% · exit +50% (buy back ~$0.86) / stop on a close through $300 or a close below $334; close by Jan 8 (7 days to expiry) — income tier: short strike ~0.96σ below spot (Δ −0.16), at the $300.86 20-day closing low and 10% under the 50-day; harvests 57% put IV" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $350C / sell $380C (mids 22.80 − 10.975) · Jan 15 '27 · debit $11.82 · capital ~$1,182 · max profit ~$1,818 · BE $361.82 · R:R 1:1.54 · POP ~39% · exit +75–100% (~$20.69–23.64) / stop −50% (~$5.91) or a close below $334; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.54), short leg ~0.55σ higher at $380, above the $367 200-day; the short leg offsets 51% IV" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $370C / sell $400C (mids 14.475 − 6.075) · Jan 15 '27 · debit $8.40 · capital ~$840 · max profit ~$2,160 · BE $378.40 · R:R 1:2.57 · POP ~28% · exit +75–100% (~$14.70–16.80) / stop −50% (~$4.20) or a close below $334; close by Jan 5 (10 days to expiry) — pays ~2.6× on a run to $400 (~0.93σ); IV near 51% rules out a naked long call" },
    ] },
  { ticker: "IWM", name: "iShares Russell 2000 ETF", rank: 4, spot: "$263.25 (Fri Dec 11 close, −0.33%; no pre-market on Sunday, futures reopen 6 pm ET) [Nasdaq historical / StockAnalysis ($263.25)]", sentiment: "Bearish",
    catalyst: "INDEX HEDGE: Russell 2000 −4.57% on the week to 2,646.16 and down again Friday while the Nasdaq bounced · regional banks fell a tenth straight day (KRE −1.90%, RSI 20) · Fed hiked Dec 9; Goolsbee, Waller and Cook all hawkish Dec 11; January hike 71–80% priced · PPI Dec 15, retail sales Dec 16, PCE Dec 23 (CONFIRMED) · BoJ and triple witching Dec 18 · ex-dividend date n/a (Nasdaq shows none; a quarterly distribution is likely in December, ESTIMATE) · no earnings",
    iv: "IV ~21.6% ATM (Jan 15; 265P 21.1%, 260P 22.3%, 250P 25.1%, 280C 18.2%, 285C 17.7%) · 30-day IV 21.1%, IVR 28, IV percentile 53 [OptionCharts] · no earnings, implied move n/a · 1σ to Jan 15 ±$16.8 (±6.4%, 32 days from Mon Dec 14)", liq: "A — 30d avg ~1.94M contracts/day (Fri 1.91M), 20d avg ~26.1M shares/day (Fri 29.2M); OI 51,891 / 143,271 on the Jan 265P/250P, 78,978 on the 260P, 47,086 / 40,016 on the 280C/285C; legs 1.1–5.7% wide ($0.03–0.09) at the Dec 11 close [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "NEW (replaces Bank of America, flat since Dec 10 with an RSI of 26: the bank short is crowded, the small-cap one is not). IWM is the weakest major index: 4.3% under its 50-day ($274.97) and 6.0% under its 200-day ($280.07), −7.0% in a month, and it fell on Friday's bounce; small caps carry the most floating-rate debt and regional-bank exposure into a Fed that is still hiking, and puts are cheap (IV rank 28). Framed as a portfolio hedge: a close below $256.61 (the 20-day closing low) confirms and targets ~$246–250. Risk: RSI 38 and a 4.6% weekly loss invite a relief rally, yields are falling, and a soft PPI or PCE would help rate-sensitive small caps most. Invalid on a close above $275 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $280C / buy $285C (mids 1.12 − 0.525) · Jan 15 '27 · credit $0.60 · capital ~$440 · max profit ~$60 · BE $280.60 · R:R 1:0.14 · POP ~85% · exit +50% (buy back ~$0.30) / stop on a close through $280 or a close above $275; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.0σ above spot (Δ 0.15), at the $280.07 200-day; profits if IWM simply stays below $280" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $265P / sell $250P (mids 7.625 − 2.94) · Jan 15 '27 · debit $4.69 · capital ~$469 · max profit ~$1,031 · BE $260.31 · R:R 1:2.20 · POP ~44% · exit +75–100% (~$8.21–9.38) / stop −50% (~$2.35) or a close above $275; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.52), short leg ~0.79σ lower at $250; R:R above 1:2" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $260P (mid 5.56) · Jan 15 '27 · debit $5.56 · capital ~$556 · max profit open-ended to zero (~$803 at $246.41) · BE $254.44 · R:R 1:1.44 at $246.41 · POP ~31% · exit +75–100% (~$9.73–11.12) / stop −50% (~$2.78) or a close above $275; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 28; Δ −0.41, 32 days to expiry; target is the 1σ level" },
    ] },
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 5, spot: "$81.78 (Fri Dec 11 close, +0.28%; no pre-market on Sunday) [Nasdaq historical / StockAnalysis ($81.78)]", sentiment: "Bullish",
    catalyst: "10-year 4.88% vs 5.01% on Dec 4; bonds rallied through the Dec 9 hike, the Dec 10 CPI and three hawkish Fed speeches on Dec 11 · Cook removal hearing Mon Dec 14 · PPI Dec 15 (cons. −0.2% m/m), retail sales Dec 16 (cons. 0.0%), 20-year reopening Dec 22, PCE Dec 23 (all CONFIRMED dates) · BoE/ECB Dec 17, BoJ Dec 18 · next FOMC Jan 26–27, after expiry · last ex-dividend Dec 1 ($0.325, Nasdaq); next date n/a, likely before expiry (early-assignment risk on in-the-money short calls)",
    iv: "IV ~10.9% ATM (Jan 15; 80C 11.1%, 82C 10.9%, 83C 11.1%, 84C 11.3%) · 30-day IV 10.6%, IVR 24, IV percentile 38 [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$2.64 (±3.2%, 32 days from Mon Dec 14)", liq: "A — 30d avg ~677k contracts/day (Fri 647k), 20d avg ~38.5M shares/day (Fri 42.2M); OI 91,760 / 86,944 on the Jan 80C/82C, 46,937 on the 84C, 152,292 on the 83C; legs 2.8–5.0% wide ($0.01–0.08) at the Dec 11 close. The 78P (15.4% wide) failed the gate, so no put credit spread is offered [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED and re-struck (then $81.55, now $81.78: +0.3%, working). Long bonds keep rising on bad news for bonds: the 10-year fell to 4.88% on a day three Fed officials called for more hikes, crude lost 6% (lower inflation ahead), GDPNow is down to 1.5% and 2s10s is only +14 bp, so the market is pricing tighter policy slowing growth. TLT is 1.8% above its 50-day ($80.33) with cheap options (IV rank 24). Target the $83.55 200-day, then $84.4 (1σ). Risk: a January hike is 71–80% priced, the BoE, ECB and BoJ are all expected to hike this week, firm retail sales or a weak 20-year auction would send TLT back to $80, and the Cook hearing is a Fed-independence wildcard. Invalid on a close below $80 (under the 50-day). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $80C / sell $82C (mids 2.16 − 0.965) · Jan 15 '27 · debit $1.20 · capital ~$120 · max profit ~$80 · BE $81.20 · R:R 1:0.67 · POP ~58% · exit +50% (~$1.80; max value $2.00) / stop −50% (~$0.60) or a close below $80; close by Jan 5 (10 days to expiry) — in-the-money long (Δ 0.74) puts the breakeven 0.7% below spot, so it profits if TLT just holds $81.20; used instead of a put credit spread because the 78P failed the width gate" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $82C / sell $84C (mids 0.965 − 0.355) · Jan 15 '27 · debit $0.61 · capital ~$61 · max profit ~$139 · BE $82.61 · R:R 1:2.28 · POP ~37% · exit +75–100% (~$1.07–1.22) / stop −50% (~$0.30) or a close below $80; close by Jan 5 (10 days to expiry) — near-the-money long (Δ 0.46), short leg ~0.84σ higher at $84, just above the $83.55 200-day; R:R above 1:2" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $83C (mid 0.595) · Jan 15 '27 · debit $0.59 · capital ~$59 · max profit uncapped (~$83 at $84.42) · BE $83.59 · R:R 1:1.41 at $84.42 · POP ~24% · exit +75–100% (~$1.03–1.18) / stop −50% (~$0.29) or a close below $80; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 24 and ATM IV only 10.9%; Δ 0.33, 32 days to expiry; needs a move through the 200-day" },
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Sunday, Dec 13 2026 — Week-ahead edition (markets closed; built ~2–4 am ET; no pre-market, futures reopen 6 pm ET); stock and option quotes = Fri Dec 11 close (S&P 500 +0.28% to 7,066.17, −3.16% on the week; WTI −5.75% to $77.20; VIX 23.25)</b> · window: last 3 days → next 2 weeks ·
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
