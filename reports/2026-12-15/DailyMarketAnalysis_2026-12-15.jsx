import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Tuesday, December 15, 2026 — TRADING DAY, built pre-market ~2:05 am ET (overnight-session quotes; the 4 am pre-market had not opened).
 * Stock closes, 50/200-day averages, RSI and 20-day volume computed from Nasdaq historical daily bars (Mon Dec 14 close), cross-checked
 * against StockAnalysis closes. Option bid/ask, open interest and volume from the Nasdaq option chain (Dec 14 session); per-strike IV and
 * delta computed from those mids (Black-76 on the put-call-parity forward, 32 days from Dec 14); IV rank, IV percentile and 30-day option
 * volume from OptionCharts. 1σ and POP use 31 days (Tue Dec 15 → Jan 15). All five plays traded within 1% of Monday's close overnight,
 * so premiums are Monday's closing mids (no re-pricing).
 * Regime: RISK-OFF (S&P 500 −1.15% Monday to 6,984.58, in correction and under its 50- and 200-day; VIX 24.61; Fed hiked Dec 9; 2 of 11 sectors above their 50-day).
 * Window: last 3 days (Dec 12) → coming 2 weeks (Dec 29).
 *
 * Self-contained: only depends on React. Inline styles + raw SVG, no libs.
 * Drop <MarketMatrix /> anywhere and it renders.
 *
 * ⚠ Educational analysis, NOT financial advice. Option premiums are ESTIMATES
 *   derived from spot + implied vol; confirm live on your broker before trading.
 */

// ------------------------------------------------------------------ palette
const INDUSTRIES = {
  tech:     { label: "Technology / Semis", color: "#3b82f6" },
  energy:   { label: "Energy",             color: "#f59e0b" },
  health:   { label: "Healthcare / Pharma", color: "#10b981" },
  finance:  { label: "Financials",         color: "#a855f7" },
  consumer: { label: "Consumer / Retail",  color: "#ef4444" },
};

const DIR = {
  BULLISH: { glyph: "↑", label: "Bullish" },
  BEARISH: { glyph: "↓", label: "Bearish" },
  MIXED:   { glyph: "↔", label: "Mixed / uncertain" },
};

// 18-day axis: Dec 12 .. Dec 29 (last 3 days → coming 2 weeks). Today = index 3 (Dec 15).
const DAYS = [
  { idx: 0, date: "Dec 12", dow: "Sat" },
  { idx: 1, date: "Dec 13", dow: "Sun" },
  { idx: 2, date: "Dec 14", dow: "Mon" },
  { idx: 3, date: "Dec 15", dow: "Tue" }, // TODAY
  { idx: 4, date: "Dec 16", dow: "Wed" },
  { idx: 5, date: "Dec 17", dow: "Thu" },
  { idx: 6, date: "Dec 18", dow: "Fri" },
  { idx: 7, date: "Dec 19", dow: "Sat" },
  { idx: 8, date: "Dec 20", dow: "Sun" },
  { idx: 9, date: "Dec 21", dow: "Mon" },
  { idx: 10, date: "Dec 22", dow: "Tue" },
  { idx: 11, date: "Dec 23", dow: "Wed" },
  { idx: 12, date: "Dec 24", dow: "Thu" },
  { idx: 13, date: "Dec 25", dow: "Fri" },
  { idx: 14, date: "Dec 26", dow: "Sat" },
  { idx: 15, date: "Dec 27", dow: "Sun" },
  { idx: 16, date: "Dec 28", dow: "Mon" },
  { idx: 17, date: "Dec 29", dow: "Tue" },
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
  { id: "t1", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 14: a chip-led reversal after a higher open. SMH −2.85% to $414.88, QQQ −1.37% to $631.80, XLK −1.85% to $153.19, IGV −1.12% to $96.00; Nasdaq-100 −1.37% to 25,951.63. Nvidia −3.07% to $123.62, a new 20-day closing low (under $125.53) and 32% under its 50-day, on export-probe scrutiny, a Reuters report that it paused approved China shipments, and Nvidia-backed Nscale pausing its West Virginia campus for lack of funding. Intel −5.11% to $51.86, Texas Instruments −5.08%, Qualcomm −4.69%, KLA −4.79%, AMD −2.80% to $408.50, Micron −2.26% to $739.65; Broadcom −0.76% to $348.12, still above its 50-day ($334.46). No company-specific news was found for Intel [Nasdaq historical; investinglive; Investopedia via Yahoo; Investing.com]", tickers: "SMH · NVDA · INTC · AMD",
    rec: "AVOID buying the dip in semis: NVDA closed under the $125.50 trigger flagged yesterday, on light volume (0.64x), with the Dec 17 export-control hearing ahead. Bearish traders should use a put debit spread at ~60% IV, not outright puts." },
  { id: "t2", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 14: megacap software and internet sold with chips. Microsoft −2.66% to $428.19, a new 20-day closing low, RSI 29, 15.9% under its 50-day ($509.25) and 4.6% under its 200-day ($448.81). The Azure Storage outage (~17:20 UTC Dec 13 to 04:30 UTC Dec 14) was restored, then a second incident (Azure DNS / Front Door, 10:55–16:00 UTC Monday, mainly West Europe) hit Entra ID, Teams and Outlook; a preliminary review is due within 72 hours. Meta −4.10% to $659.14 (just above its 50-day $653.12) and Netflix −4.01% to $59.41 with no company-specific cause found. Apple −1.77% to $332.67 (new 20-day closing low), Alphabet −0.84% to $266.59, Amazon +0.35%, CoreWeave −2.94% to $39.55 [Nasdaq historical; FX Leaders / Investing.com on the outages; investinglive]", tickers: "MSFT · META · NFLX · AAPL",
    rec: "SELL rallies in MSFT while it is under the 200-day ($448.81): two outages in 24 hours on top of a 20-day downtrend. It is oversold (RSI 29), so use a bear put spread. See the MSFT play." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Mon Dec 14 AMC: Oracle FQ2 FY27 beat and raised, but backlog fell. Non-GAAP EPS $2.04 vs $1.89 consensus; revenue $22.09B (+38%) vs $21.32B; cloud infrastructure $10.0B (+146%). RPO $638B, down ~$26B from $664B (contracts removed after new US export rules; $42B of new signings). Capex $30.8B, free cash flow −$24.4B; FY27 capex $90–95B kept. Raised $20B (about $10B equity + $10B notes) and says FY27–FY30 funding is complete. Q3 guide: revenue +36–40%, EPS $2.03–2.11; FY27 EPS raised to at least $8.10. ORCL closed $98.60 (+1.46%, 2.1x volume) before the print; the after-hours spike of ~5–6% faded to $101.10 (+2.5%) at ~2 am ET vs a ±15% implied move. Overnight read-through: CRWV +1.3%, MSFT +0.7%, NVDA +0.3% [Oracle release via TradingView / Yahoo; Investing.com transcript; TradingKey; Nasdaq quote]", tickers: "ORCL · CRWV · MSFT · NVDA",
    rec: "HOLD/WATCH ORCL: a clean beat the market is fading. A regular-session close above $101 confirms; a slip back under $98.60 says the RPO drop and −$24B free cash flow dominate. Not a reason to chase CRWV (index deletion Friday)." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 14: Anthropic's quiet period ended with eleven buy-equivalent initiations and no neutral or sell found: Citi Buy $185, Morgan Stanley Overweight $175 (top pick), JPMorgan Overweight $175, Deutsche Buy $170, Jefferies Buy $165, Goldman Buy $164, UBS Buy $160, BMO $150, Barclays Overweight $148, BofA Buy $148, Bernstein Outperform $140. ANT hit an intraday record (~$129) and closed +1.29% at $123.21 on 0.77x volume, well off the high, on a −1.4% Nasdaq-100 day [CNBC; Investopedia via Yahoo; TipRanks; Nasdaq historical]", tickers: "ANT · QQQ",
    rec: "HOLD ANT; do not chase the initiations into today's lock-up release." },
  { id: "t5", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Tue Dec 15: Anthropic's first large lock-up release, up to 303M shares (174M Class A + 129M Class N), about a quarter of the free float (ESTIMATED: Nov 18 prospectus as reported by FinanceFeeds / RuntimeWire). Offsetting demand: JPMorgan estimates ~$12.7B (~104M shares) of Nasdaq-100 index buying into the Dec 18 close. ANT $127.29 overnight (+3.3%). Dec 18 $123 straddle $11.00 = ±8.9%; put OI 338k vs call OI 284k, but OTM put and call prices are equal. Next tranches: Jan 5, Jan 19 (one source says Jan 21), Feb 2. Outcome pending. Also today: Cisco virtual annual meeting 11:00 am ET (CONFIRMED, investor.cisco.com; routine votes); CSCO $119.01 [FinanceFeeds; Nasdaq option chain / quote; Cisco IR]", tickers: "ANT · QQQ · CSCO",
    rec: "WATCH ANT: a close above $123.21 on the unlock day says index demand is absorbing supply; a break under ~$116 says it is not. At a ~9% implied move use spreads." },
  { id: "t6", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 15, evening: Trump–Xi meeting on the sidelines of the G20 in Miami (ESTIMATED timing; single source, Investing.com), under a month before the US–China trade truce expires. Chip export terms are the swing factor for tech after Nvidia reportedly paused approved China shipments. Overnight: Nasdaq-100 futures +0.69% to 26,443; SMH $417.44 (+0.6%), NVDA $124.02 (+0.3%). Outcome pending [Investing.com; Nasdaq quote]", tickers: "NVDA · SMH · AMD",
    rec: "WATCH: headline risk both ways for semis into Wednesday's open; no new position ahead of it." },
  { id: "t7", ind: "tech", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16 BMO: Jabil FQ1 FY27, call 8:30 am ET (CONFIRMED, company announcement Dec 2; Nasdaq calendar pre-market). Guide: core EPS $3.80–4.20, revenue $10.6–11.4B; consensus core EPS ~$3.97–4.03, revenue ~$11.02B (Zacks / Benzinga via search). Dec 18 $232.50 straddle $21.25 = ±9.1%; skew flat; revisions 0 up / 0 down. JBL $233.47, 11% under its 50-day ($263.22); the last three reports were sold [Finviz/Zacks; Nasdaq calendar / option chain]", tickers: "JBL · DELL · SMCI",
    rec: "WATCH: a raise to the $17.55 full-year target supports AI-hardware integrators; a hold-and-cautious tone repeats the last three sell-the-news reactions. No lean." },
  { id: "t8", ind: "tech", dayIdx: 5, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "EPS revisions 0 up / 3 down in 30 days for the quarter, next quarter, FY27 and FY28 [Nasdaq/Zacks earnings forecast]. Not counted: skew flat (5% OTM put $5.50 vs call $5.95), put/call OI 0.80",
    headline: "Thu Dec 17 BMO: Accenture FQ1 FY27, call 8:00 am ET (CONFIRMED date on the Nasdaq calendar; call time per the Accenture newsroom, carried from yesterday). Consensus EPS $3.90 (year ago $3.94). Dec 18 $235 straddle $21.05 = ±9.0%. ACN −2.09% to $233.94 on Monday, now 1.6% under its 50-day ($237.68) [Nasdaq calendar / forecast / option chain]", tickers: "ACN · IBM · NOW",
    rec: "AVOID ahead of the print: a bookings miss risks the 20-day low ($218.58); a beat with strong GenAI bookings squeezes it back over $240." },
  { id: "t9", ind: "tech", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17, 9:00 am ET: Commerce Secretary Lutnick testifies at Senate Banking, 'Oversight of U.S. Export Controls' (CONFIRMED, banking.senate.gov; sole listed witness). Senators reportedly plan to press for revoking Nvidia's China licences. NVDA $123.62; Dec 18 $124 straddle $7.80 = ±6.3%; put/call OI 0.71, skew flat; EPS revisions still net up (9 up / 3 down) [banking.senate.gov; Nasdaq option chain / forecast]", tickers: "NVDA · AMD · SMH",
    rec: "AVOID new NVDA longs into the hearing; bearish continuation below Monday's $123.62 close, defined risk only." },
  { id: "t10", ind: "tech", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Micron FQ1 FY27, call 4:30 pm ET (CONFIRMED on the Nasdaq calendar, after-hours; call time per Micron IR, carried from yesterday); the reaction lands on triple-witching Friday. Guide: revenue $61.5B ± $1.5B, gross margin ~86.25%, EPS $38.15 ± $1.00; consensus EPS $38.01–38.28, revenue $61.7–62.0B. Dec 18 $740 straddle $77.53 = ±10.5%; put/call OI 1.04, skew flat; revisions 1 up / 0 down. MU $739.65, 8.9% under its 50-day ($812.29). BlackBerry FQ3 the same evening (CONFIRMED, AMC; consensus EPS $0.04; straddle ±13.5%) [Nasdaq calendar / surprise / option chain; Earnings Whispers via search]", tickers: "MU · SNDK · SMH · BB",
    rec: "WATCH: gross margin against the ~86% guide is the number; below it, memory and SMH gap down into expiration. No lean supported." },
  { id: "t11", ind: "tech", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18, close: index-rebalance auction plus quarterly options expiration; changes take effect before the open Mon Dec 21 (CONFIRMED, Nasdaq release, carried from yesterday). Nasdaq-100 adds ANT, GM, HLT, KMB, MDLN and drops ALNY, CRWV, DXCM, MCHP, ODFL; S&P 500 adds Cheniere and Roivant. CRWV $39.55, at its 20-day closing low ($39.51) [Nasdaq release; S&P DJI; Nasdaq historical]", tickers: "QQQ · ANT · CRWV · MCHP",
    rec: "AVOID CRWV until after Friday's forced selling; the ANT index bid is known and may be front-run. Fade closing-auction spikes rather than chase." },
  { id: "t12", ind: "tech", dayIdx: 9, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Dec 21 – Tue Dec 29: a thin tech calendar. Index changes take effect Dec 21. The Nasdaq earnings calendar shows no large-cap tech reports Dec 21–29, and dedicated searches found no big-tech investor day, keynote or product event in the window. CES 2027 is Jan 6–9 (media days Jan 4–5), outside the window; no Nvidia keynote is confirmed yet. Next ANT lock-up tranche Jan 5 [Nasdaq calendar; ces.tech / nvidia.com via search; FinanceFeeds]", tickers: "QQQ · ANT",
    rec: "HOLD: no scheduled tech catalyst; year-end liquidity and index flows drive the tape." },
  { id: "e1", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Mon Dec 14: crude barely bounced after Friday's 6% drop. WTI settled $77.52 (+0.4%) and Brent $84.78 (+$0.01), near four-month lows: the 2027 surplus view outweighed the President's remark that the US might 'go offensive and just finish it all up' against Iran, two UKMTO-verified tanker strikes off Oman (Limah 00:05 GMT, Khasab 17:07 GMT) and Iranian mine-strike claims that US Central Command denies. USO +0.54% to $129.57, but energy stocks fell: XLE −0.92% to $58.28 (a new 20-day closing low, RSI 31), Exxon −0.86% to $151.23, Chevron −0.80% to $196.88, ConocoPhillips −2.41%, SLB −3.24% [Reuters via Nation Thailand; investinglive; Oilprice.com; Nasdaq historical]", tickers: "USO · XLE · XOM · CVX",
    rec: "HOLD the bearish crude view: verified tanker strikes and escalation talk added only 0.4% to WTI. The USO play stays valid below $135 (200-day $133.55)." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Mon Dec 14: OPEC's December Monthly Oil Market Report (published; opec.org not read directly) trimmed 2026 demand growth to ~0.12 mb/d and kept 2027 growth at ~2.55–2.6 mb/d. November OPEC+ crude output rose 115 kb/d to 41.45 mb/d; OPEC +447 kb/d to 27.66 mb/d. Saudi Arabia self-reported a 12% fall to 9.3 mb/d while secondary sources show 9.50 mb/d (+308 kb/d). Crude did not react [Arab News; Bloomberg headline; secondary MOMR summary]", tickers: "USO · XLE",
    rec: "WATCH: no change to the story; OPEC's 2027 demand rebound remains far above the IEA's and group output is rising." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 14: gold fell roughly 1.5–1.8% to about $3,663–3,690/oz; GLD −1.59% to $335.36 on light volume (0.61x), 6.6% under its 50-day and 15.4% under its 200-day ($396.22); SLV −3.99% to $37.75. Drivers cited: last week's Fed hike with two more priced for 2027, and news that the Reserve Bank of Australia sold 36 tonnes (almost half its gold). US natural gas slipped from last week's ~$4.00 10-month high to ~$3.9 on milder forecasts and record 115.4 Bcf/d output; UNG −2.31% to $11.00. GLD $338.50 overnight (+0.9%) [Yahoo Finance; USAGold; investinglive; Trading Economics; Nasdaq historical / quote]", tickers: "GLD · SLV · UNG",
    rec: "AVOID new gold longs while the Fed is hiking and GLD is under both averages; a break of $3,630/oz spot opens $3,500. The 20-day closing low ($322.87) has not broken." },
  { id: "e4", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 15, overnight: crude up modestly. WTI ~$77.90 (+0.5%) and Brent ~$85.06 (+0.3%) at ~1:45 am ET; USO $130.40 (+0.64%), XLE $58.58 (+0.5%), XOM $152.26 (+0.7%). Analysts say the market is 'less willing to pay up for geopolitical risk unless it actually takes barrels off the market'; ANZ warns shipping attacks leave room for spikes. API weekly inventories ~4:30 pm ET (ESTIMATED time; outcome pending) [Oilprice.com; Nasdaq quote]", tickers: "USO · XLE · XOM",
    rec: "WATCH: USO remains under $135 and its 200-day ($133.55); stand aside on new puts only if Brent reclaims $88–90." },
  { id: "e5", ind: "energy", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16, 10:30 am ET: EIA weekly petroleum status report (CONFIRMED: eia.gov lists no December exception). Last week: crude +2.361M bbl vs +1.313M expected. This week's consensus was not found at build time. USO Dec 18 $130 straddle ≈ $4.55 (±3.5%); 5%-OTM puts and calls are priced about equal and put/call OI is 0.89; USO on the last ten EIA Wednesdays: 5 up / 5 down (carried from yesterday) [eia.gov; investinglive; Nasdaq option chain]", tickers: "USO · XLE",
    rec: "WATCH: a second straight build confirms the surplus; a draw is the squeeze risk for the USO play. No lean: the reaction history is a coin flip." },
  { id: "e6", ind: "energy", dayIdx: 5, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 17, 10:30 am ET: EIA weekly natural gas storage (CONFIRMED, standard schedule). Last report: −23 Bcf vs −29 expected and a five-year average of −96 Bcf, to 3,811 Bcf; consensus not sourced. Baker Hughes rig count Fri Dec 18, 1 pm ET (ESTIMATED); CFTC positioning reports Dec 18 and Dec 23 (CONFIRMED, cftc.gov) [ir.eia.gov; Trading Economics; cftc.gov]", tickers: "UNG",
    rec: "WATCH: another small draw against a mild forecast is bearish for UNG; a large draw revives the $4.00 test." },
  { id: "e7", ind: "energy", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: two EIA releases on one day: the weekly petroleum status report at 10:30 am ET (CONFIRMED, no exception listed) and natural gas storage moved up to 12:00 pm ET for Christmas (CONFIRMED holiday exception on ir.eia.gov; yesterday's report wrongly had Thu Dec 24). The Baker Hughes holiday-week rig count is likely Dec 23 or 24 (ESTIMATED). Markets close early Dec 24 and are shut Dec 25 [eia.gov; ir.eia.gov; cftc.gov]", tickers: "USO · UNG · XLE",
    rec: "WATCH: thin holiday liquidity exaggerates inventory surprises; size down and avoid adjusting spreads around the release." },
  { id: "e8", ind: "energy", dayIdx: 17, future: true, impact: 1, dir: "MIXED",
    headline: "Tue Dec 29: the NYMEX January natural gas contract expires (ESTIMATED: third-party rollover calendar, not CME). No OPEC+ or JMMC meeting falls in the window: the Nov 29–30 ministerial held targets through Q1 2027. No large-cap energy earnings or investor days Dec 15–29 on the Nasdaq calendar. Just outside: EIA petroleum Wed Dec 30 (CONFIRMED) [third-party futures calendar; eia.gov; Business Today; Nasdaq earnings calendar]", tickers: "UNG · USO",
    rec: "WATCH: expiry-week swings in UNG; there is no scheduled OPEC+ catalyst for crude." },
  { id: "h1", ind: "health", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 14: Bristol Myers −8.40% to $54.87 on 3.4x average volume (under its 200-day $60.48, RSI 31, −15.2% in five sessions) after the Phase 3 LIBREXIA Stroke trial of milvexian (partnered with J&J) missed its primary endpoint: a numerical cut in recurrent strokes that was not significant vs placebo. The ACS trial was already stopped; the atrial-fibrillation trial reads out in Q1 2027. J&J +0.41% to $259.54. BMY $55.50 overnight (+1.2%) [Investing.com; Benzinga; Nasdaq historical / quote]", tickers: "BMY · JNJ",
    rec: "AVOID BMY until the AF readout: two of three milvexian trials are gone. Its January option chain is too wide (12–27% on near-the-money strikes) for a defined-risk spread." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 14: healthcare fell again. XLV −0.59% to $178.40 (−3.74% in five sessions, 1.3% under its 50-day $180.66; 20-day closing low $177.24); XBI −0.28% to $155.89, still above its 50-day ($153.40). Gilead −3.98% to $159.62, a sixth straight decline and a break of its 50-day ($164.13); it goes ex-dividend $0.82 today. Managed care kept sliding: UnitedHealth −0.55% to $339.82 (−16.1% in 21 sessions after CMS's Nov 16 proposal to extend Medicare Advantage audit clawbacks and a Star Ratings overhaul), Elevance −1.27% and Centene −1.33% to new 20-day closing lows. Lilly −0.84% to $1,363.35; Pfizer +0.50% to $27.96. The ASH reaction was muted [Nasdaq historical; Bloomberg Government; Investing.com / Yahoo]", tickers: "XLV · UNH · GILD · XBI",
    rec: "HOLD: do not add to XLV until it closes back above $180.66; a close below $177.24 is a new 20-day low. AVOID managed care: no catalyst before the Jan 19 comment deadline." },
  { id: "h3", ind: "health", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Tue Dec 15, 8:30 am ET: Pfizer full-year 2027 guidance call (CONFIRMED, pfizer.com). No release was found by ~3 am ET; outcome pending. Street 2027: EPS $2.95–2.97 (Nasdaq $2.97; 1 up / 1 down in 30 days), revenue ~$59.8–60.8B by source, vs the 2026 guide of $62.0–64.0B and $2.95–3.05. Dec 18 $28 straddle ≈ $1.13 (±4.0%); skew flat. PFE $27.96, 3.3% under its 50-day; $28.07 overnight [pfizer.com; TIKR; Nasdaq forecast / option chain / quote]", tickers: "PFE · XLV",
    rec: "WATCH the 6:45–8:30 am release: an EPS midpoint at or above $2.95 supports holding; a range well below it argues for staying out." },
  { id: "h4", ind: "health", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 15: ASH closes with the late-breaking session (CONFIRMED, ASH program): Pfizer's Elrexfio trial (59% cut in progression or death), Novo's etavopivat in sickle cell and Disc Medicine's bitopertin. Monday: AbbVie/Genmab's epcoritamab plus lenalidomide cut progression or death by 60% in DLBCL. Also today: the last day of ACA open enrollment for Jan 1 coverage; the House's three-year subsidy extension has had no Senate vote. IRON −0.87% to $81.96 [Stocktwits week-ahead; ASH program; Healthcare Dive; Nasdaq historical]", tickers: "IRON · PFE · NVO · ABBV",
    rec: "WATCH: abstracts were public in advance, so the data are largely priced. AVOID exchange insurers: no legislative catalyst in the window." },
  { id: "h5", ind: "health", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: FDA goal date for Mineralys' lorundrostat in hypertension (CONFIRMED, company releases via search). MLYS −1.06% to $13.11, a new 20-day closing low, −15.4% in 21 sessions, 25% under its 50-day ($17.47). Options are thin. Corcept's relacorilant date moved from Dec 17 to Mar 17, 2027 (single source) [ir.mineralystx.com via Barchart / Finviz; Stocktwits; Nasdaq historical]", tickers: "MLYS · CORT",
    rec: "BINARY: stock only, small size or skip; the chain is too wide for a spread. No lean on a single-outcome event." },
  { id: "h6", ind: "health", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: FDA goal date for Gilead/Kite's anito-cel in fourth-line multiple myeloma (CONFIRMED, Gilead release). Approval is the expected outcome. GILD $159.62, −7.9% in five sessions, 2.7% under its 50-day. Cogent's bezuclastinib (Dec 30, outside the window) is expected to slip after the FDA required a safety program; COGT $25.87. No FDA advisory committee meeting and no large healthcare earnings were found for Dec 15–23. J.P. Morgan Healthcare Conference: Jan 11–14 (outside the window; not re-verified) [gilead.com; MedCity News; Nasdaq historical / earnings calendar]", tickers: "GILD · COGT",
    rec: "HOLD GILD: an approval is priced, so a delay is the real risk. No lean: single-outcome binary." },
  { id: "h7", ind: "health", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Sun Dec 27: FDA goal dates for Praxis' relutrigine (CONFIRMED per company, extended from Sep 27; PRAX −5.73% to $363.10, still 17.8% above its 50-day) and Viatris' fast-acting meloxicam (CONFIRMED per company; VTRS +2.14% to $19.61). A weekend date, so action could come Thu Dec 24 or Mon Dec 28. Novo's CagriSema decision is guided only to Q4 2026 (ESTIMATED, no date) [company releases via search; novonordisk.com; Nasdaq historical]", tickers: "PRAX · VTRS · NVO",
    rec: "WATCH: PRAX is the real binary of the two; defined risk only. No lean on single-outcome events." },
  { id: "f1", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 14: an early rally failed and the S&P 500 closed in correction. S&P 500 −1.15% to 6,984.58 (up ~0.9% at the high; −10.7% from its Oct 6 record), Nasdaq-100 −1.37% to 25,951.63, Dow −1.01% to 48,499.55, Russell 2000 −0.97% to 2,620.58. 9 of 11 sector SPDRs fell and only 2 (XLC, XLRE) sit above their 50-day; VIX 24.61 (Fri 23.25) vs 3-month VIX 25.06. SPY $697.43 is 6.7% under its 50-day and 5.2% under its 200-day ($735.40); the 20-day closing low is $689.81. High-yield spread 3.80% on Dec 11 (3.60% on Dec 8) [AP via Yahoo; CNBC; Cboe; FRED; Nasdaq historical]", tickers: "SPY · QQQ · DIA · IWM",
    rec: "HOLD hedges: a failed +0.9% open is how downtrends behave. SPY $689.81 is the next level, and nothing changes until $735 is reclaimed." },
  { id: "f2", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 14: banks were the heaviest drag, on fear of cyberattacks on the financial system rather than a credit event. JPMorgan −2.91% to $294.09 on 1.8x volume (a new 20-day closing low, RSI 25, 10.7% under its 50-day), Bank of America −2.36% to $44.26, Wells Fargo −2.21%, Goldman −1.79% to $778.32. KRE −1.58% to $61.55, a ninth straight decline (RSI 18). XLF −1.20% to $53.66, its first close below the 200-day ($54.30). Backdrop: Principal and Huntington disclosed system breaches on Friday; the KBW Bank and Regional Bank indexes are more than 20% off their summer highs; JPMorgan's CFO on Dec 9 lifted 2027 expense guidance to $116–117B, partly for cyber defence [CNBC; StockTitan; Bloomberg via Yahoo; Investing.com/Zacks; Nasdaq historical]", tickers: "JPM · XLF · KRE · BAC",
    rec: "AVOID new bank longs: XLF's 200-day break was yesterday's bearish trigger. XLF's own January chain is too wide to use, so the JPM play carries the view with bear put spreads." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 14: Treasuries rallied through another hawkish Fed speaker. Musalem (CNBC): 'I see a few more rate increases', with core inflation 'near three and a half percent'. Treasury par curve: 2-year 4.72% (−2 bp), 10-year 4.86% (−2 bp), 30-year 5.24%; 2s10s +14 bp. TLT +0.68% to $82.34, above its 20-day closing high ($82.24) and 2.4% above its 50-day; the 200-day is $83.51. The dollar index hit 105.95, a 21-month high. Kalshi: a January hike is 78–79% priced [treasury.gov; CNBC; Trading Economics; Kalshi; Nasdaq historical]", tickers: "TLT · UUP · SPY",
    rec: "HOLD the TLT play: the breakout is intact as a growth-scare trade, but $83.51 is resistance and PPI, the 20-year sale and three foreign rate decisions lie ahead." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Mon Dec 14, 8:00 am ET: the White House panel (Hassett, Sonderling, Lucas) held its closed-door hearing on removing Fed Governor Lisa Cook without Cook or her lawyer, who called it 'an ambush'. The panel will send written findings and a recommendation to the President; no date was given and none was reported by ~2 am ET Tuesday. Any renewed firing goes back to the courts. No visible market reaction: 10-year −2 bp, dollar up [CNBC; ABC; CBS; PBS; Axios]", tickers: "TLT · UUP · SPY",
    rec: "WATCH: the recommendation can land any day. A removal attempt would be a Fed-independence shock (steeper curve, weaker dollar); no odds exist, so no view." },
  { id: "f5", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon evening – Tue Dec 15 overnight: bitcoin broke down. It fell to $45,000 by 5:48 pm ET Monday, erasing last week's +2.5% (its first weekly gain in ten), and was $43,681 at ~2 am ET Tuesday (−7.9% in 24 hours); the Dec 6 low is $42,884. IBIT closed $26.30 (RSI 24) and traded $24.89 overnight (−5.4%), below its 20-day closing low ($26.28). Spot ETFs lost $197M on Friday. MSTR −1.85% to $59.05 and COIN −2.91% to $94.69 on Monday. Drivers cited: the stronger dollar, rate-hike talk and encryption worries [Bitcoin Magazine; CoinGecko; CNBC; Nasdaq quote / historical]", tickers: "IBIT · MSTR · COIN",
    rec: "AVOID: a new closing low is likely today. No bottom call until bitcoin holds $40,811 and retakes $47,600." },
  { id: "f6", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "BULLISH",
    headline: "TODAY Tue Dec 15, overnight: US index ETFs bounced while Asia sold off. At ~2:05 am ET SPY $703.42 (+0.86%), QQQ $636.58 (+0.76%), IWM $261.31 (+0.56%), TLT $82.20 (−0.17%); XLF ~$54.00–54.19, back at its 200-day from below. Kospi −4.3% (SK Hynix −5%), Nikkei −1.1%, Hang Seng −1.2%, Taiex −2.5%; Euro Stoxx 50 futures −0.7%. China November retail sales +0.5% y/y (0.7% expected), industrial output +4.6% (5.0%). Dollar index ~106.0; USD/JPY 161.82 [Nasdaq quote; CNBC; AP; Newsquawk; Trading Economics]", tickers: "SPY · QQQ · IWM",
    rec: "WATCH the open: Monday's +0.9% gap was sold by the close. A bounce that cannot hold above SPY $705 is a selling opportunity for hedgers, not a turn." },
  { id: "f7", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 15, 8:30 am ET: November PPI (CONFIRMED, bls.gov). Consensus −0.1% to −0.2% m/m (prior +0.3%); core +0.2% m/m. Empire State survey 8:30 am (ESTIMATED date; consensus 9.5–10.4, prior 7.8). Fed Vice Chair Bowman testifies at Senate Banking, 'Oversight of Prudential Regulators', 10:00 am (CONFIRMED, federalreserve.gov); cyber risk and bank capital are the likely questions. Outcome pending [bls.gov; Investing.com; investinglive; federalreserve.gov]", tickers: "TLT · XLF · SPY",
    rec: "WATCH: the energy drop is already in the headline consensus; a core print above +0.2% hits TLT at its breakout. Bowman on cyber can move banks either way." },
  { id: "f8", ind: "finance", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 16, 8:30 am ET: November retail sales (CONFIRMED, census.gov). Consensus 0.0% m/m (prior +0.2%); ex-autos −0.1% (prior +0.6%); control-group consensus not posted. Bowman speaks at 9:00 am (CONFIRMED); industrial production 9:15 (CONFIRMED; consensus +0.1%, prior −0.4%); flash PMIs 9:45 (ESTIMATED); business inventories and the NAHB index 10:00. GDPNow for Q4 stands at 1.5–1.6% (cut from 3.1% on Dec 8–9) [census.gov; federalreserve.gov; investinglive; Atlanta Fed via investinglive]", tickers: "XRT · SPY · TLT",
    rec: "WATCH: no lean. A negative print with GDPNow near 1.6% feeds the growth scare (bonds up, banks down); a beat revives the January-hike trade." },
  { id: "f9", ind: "finance", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17: Bank of England 7:00 am ET (+25 bp to 4.25% expected) and ECB 8:15 am with Lagarde at 8:45 (+25 bp to 2.90% expected) (dates per investinglive; central-bank sites not re-checked this run). US 8:30 am: housing starts and permits (CONFIRMED, census.gov; consensus 1.25M / 1.31M), import prices (CONFIRMED, bls.gov), jobless claims (ESTIMATED; 194k) and Philly Fed (ESTIMATED; 12 vs 6.3). Treasury announces the 20-year reopening size (CONFIRMED). FactSet FQ1 BMO (CONFIRMED on the Nasdaq calendar; consensus EPS $5.03; FDS $299.97) [investinglive; census.gov; bls.gov; Treasury schedule; Nasdaq calendar]", tickers: "TLT · FXE · FDS",
    rec: "WATCH: two expected hikes abroad keep global yields firm, the main risk to the TLT breakout." },
  { id: "f10", ind: "finance", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Dec 18: Bank of Japan decision overnight (+25 bp to 1.50% expected; USD/JPY 161.8). Triple witching and the quarterly index rebalance at the close (ESTIMATED: third Friday; index changes effective Dec 21). University of Michigan final December sentiment 10:00 am (consensus 55.8, preliminary 55.7); Q3 current account 8:30 am (CONFIRMED, bea.gov) [investinglive; bea.gov]", tickers: "SPY · QQQ · EWJ",
    rec: "EXPECT pinning and heavy closing volume; a BoJ hike with the yen near 162 can jolt carry trades. Do not open short-dated spreads into the close." },
  { id: "f11", ind: "finance", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22 – Wed Dec 23: Treasury supply in holiday trade. 20-year bond reopening Tue Dec 22; 2-year FRN and 5-year TIPS reopenings Wed Dec 23 (all CONFIRMED, Treasury tentative schedule; sizes Dec 17). Paychex FQ2 Tue BMO (CONFIRMED on the Nasdaq calendar; consensus EPS $1.29 vs $1.26; PAYX $109.28). Conference Board consumer confidence is not Dec 22 as shown yesterday: calendars now list Tue Dec 29 (ESTIMATED) [Treasury schedule; Nasdaq calendar; third-party calendars]", tickers: "TLT · PAYX",
    rec: "WATCH the 20-year: long-end supply after a 15 bp drop in the 10-year in six sessions is the cleanest test of the TLT play." },
  { id: "f12", ind: "finance", dayIdx: 11, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 23, 8:30 am ET: Q3 GDP third estimate (prior 4.3%) and November personal income and outlays with PCE (CONFIRMED, bea.gov); durable goods 8:30 and new home sales 10:00 (CONFIRMED, census.gov). Consensus not posted. November CPI was released Dec 10 (3.7% headline per CNBC); the Cleveland Fed nowcast has December core PCE at +0.28% m/m [bea.gov; census.gov; Cleveland Fed; CNBC]", tickers: "TLT · SPY",
    rec: "WATCH: the Fed's preferred gauge lands the day before a half session. No lean until a consensus exists." },
  { id: "f13", ind: "finance", dayIdx: 12, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 24: NYSE closes at 1:00 pm ET (options 1:15 pm); closed Fri Dec 25 (CONFIRMED, nyse.com). Jobless claims 8:30 am (ESTIMATED) [nyse.com]", tickers: "SPY · TLT",
    rec: "EXPECT thin liquidity: avoid opening or adjusting spreads in the half session." },
  { id: "f14", ind: "finance", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 28 – Tue Dec 29: 2-year and 5-year note auctions Mon Dec 28 and the 7-year Tue Dec 29 (CONFIRMED, Treasury tentative schedule); advance trade and inventories Mon 8:30 am (CONFIRMED, census.gov); consumer confidence Tue 10:00 am (ESTIMATED). No jobs report or CPI falls in the window. After the window: FOMC minutes Wed Dec 30 at 2:00 pm and the next FOMC Jan 26–27 (CONFIRMED, federalreserve.gov) [Treasury schedule; census.gov; federalreserve.gov; bls.gov]", tickers: "TLT · SPY",
    rec: "WATCH: three coupon auctions in two thin sessions; size positions down around them." },
  { id: "c1", ind: "consumer", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 14: homebuilders broke to new lows two days before Lennar reports. Lennar −3.99% to $72.88 (a new 52-week closing low on 1.4x volume, 10.6% under its 50-day), KB Home −5.01% to $41.69, D.R. Horton −3.13%, Toll −3.56%, ITB −3.05% to $88.78 (a new 20-day closing low); RH fell another 9.91% to $58.07 (−35.8% in five sessions). No company news: coverage cites 30-year mortgage rates of 7.23–7.31% after the Fed's Dec 9 hike [GuruFocus; AP; Nasdaq historical]", tickers: "LEN · KBH · ITB · RH",
    rec: "AVOID new builder longs before Lennar (Wednesday after the close). LEN is already −7.2% in five sessions, so fresh puts pay a ±6.7% event premium, and its January chain is too wide for a spread." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 14: travel gave back part of Friday's oil-driven surge. Delta −4.51% to $81.72, United −3.84% to $108.84 (after +10.81% Friday), JETS −3.32%, Carnival −3.53% to $28.42; Winnebago −7.97% to $25.65 with no news found. Staples and big-box stayed heavy: Costco −1.17% to $1,036.56 (just under its 50-day), Walmart −1.26% to $122.60, Home Depot −1.85%, XLP −0.26% to $89.05 (a new 20-day closing low). Crude did not drive it (USO +0.54%) [AP; Nasdaq historical / quote]", tickers: "UAL · DAL · CCL · COST · XLP",
    rec: "HOLD/WATCH: UAL is still above its 50-day ($106.61) and 200-day ($107.81); a close below $106 would negate Friday's breakout. Costco and Walmart are sitting on their 50-day averages." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 14: Tesla +3.84% to $362.57 (1.2x volume), still 5.1% under its 50-day ($381.87). Drivers cited: Tesla's support page now lists China among 23 markets with monthly FSD Supervised subscriptions (no launch date or Tesla China confirmation), the FSD v15 holiday rollout and positioning ahead of today's EU meeting. Disney held +0.39% at $132.21, within 0.7% of its 52-week closing high ($133.17) and 12.1% above its 50-day, flat over five sessions in which SPY lost 3.3% [Investing.com; Invezz/TradingView; Nasdaq historical / quote]", tickers: "TSLA · DIS",
    rec: "WATCH TSLA: a relief bounce inside a downtrend; resistance is the 200-day ($379.61). BUY DIS only on defined risk: the one consumer large cap holding its highs through the correction. See the DIS play." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 14: Boeing −5.44% to $151.17 on 2.5x volume (a new 20-day closing low, RSI 30, 26.7% under its 200-day) after Boeing told The Air Current that tests failed to validate GE's fix for the GE9X engine seal problem, putting the 777-9's 2027 entry into service in doubt. Netflix −4.01% to $59.41 after Jefferies cut its target to $80 from $85 (Buy kept), Piper Sandler's Friday downgrade to Neutral and unconfirmed reports of a $3.5–4B deal for US World Cup rights [CNBC; Yahoo; Motley Fool; Invezz; Nasdaq historical]", tickers: "BA · GE · NFLX",
    rec: "AVOID BA until a new 777X timeline is given (earnings Jan 26, ESTIMATED). NFLX: bearish only on a close below $56.73, the 20-day closing low." },
  { id: "c5", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 15, 4:40–5:10 am ET: the EU Technical Committee on Motor Vehicles takes up Tesla's supervised self-driving software 'with possible vote'; outcome pending at build time (meeting date CONFIRMED; a vote is not, and two earlier meetings ended without one). Approval needs 15 of 27 states and 65% of the EU population; trackers show 12 national sign-offs covering 62.4%. TSLA $364.96 overnight (+0.66%). NAHB builder sentiment is listed for today or Wednesday at 10:00 am (ESTIMATED) [Electrek; fsdtracker.eu; Nasdaq quote]", tickers: "TSLA · ITB",
    rec: "WATCH: approval likely tests $380–382 (200-day and 50-day); another deferral after Monday's +3.8% risks a retest of $345.82. No pre-vote position: it is a binary." },
  { id: "c6", ind: "consumer", dayIdx: 4, future: true, impact: 3, dir: "BEARISH", conf: 1, basis: "Read-through: RH cut guidance on a 'sharp and sudden' housing downturn and 30-year mortgage rates are 7.23–7.31% after the Dec 9 hike; builders at 52-week lows [TIKR; GuruFocus; Nasdaq historical]. Not counted: the 6-of-8 down history was not recomputed this run (last 4: 2 up / 2 down); revisions flat; call OI 25.2k vs put OI 13.1k is mild opposing evidence",
    headline: "Wed Dec 16 AMC: Lennar FQ4, call Thu Dec 17 11:00 am ET (CONFIRMED, company release and Nasdaq calendar). Consensus EPS $1.44 (vs $2.03 a year ago; other providers $1.42–1.50), revenue $8.61–8.93B; guide: orders 19,500–20,500, gross margin 15.5–16.0%. Dec 18 $73 straddle ≈ $4.88 = ±6.7%. LEN $72.88, a 52-week closing low; EPS missed in 3 of the last 4. Next-session moves, last 4: −4.5%, +2.6%, −4.9%, +1.7% [Nasdaq calendar / forecast / surprise / option chain; company release]", tickers: "LEN · ITB · KBH · DHI",
    rec: "AVOID buying ahead: a miss on margin or orders extends below $72, while an in-line print can squeeze a stock at RSI 35. Bearish traders need a defined-risk put spread sized for a ±6.7% move." },
  { id: "c7", ind: "consumer", dayIdx: 5, future: true, impact: 1, dir: "BEARISH", conf: 2, basis: "EPS revisions 0 up / 2 down for the quarter and 0 up / 4 down for FY27 in 30 days [Nasdaq earnings forecast]; drift: a new 20-day closing low, −5.4% in five sessions, RSI 34 [Nasdaq historical]. Not counted: reaction history is split (3 of the last 4 report days rose)",
    headline: "Thu Dec 17 BMO: General Mills FQ2 (CONFIRMED, Nasdaq calendar / Business Wire). Consensus EPS $0.95–0.96 (vs $1.10), revenue $4.72B; FY guide EPS $3.00–3.20. Implied move about ±4.5% (ESTIMATED from the off-the-money $32.5 straddle). GIS $31.42, a new 20-day closing low. Same morning: CarMax FQ3 (CONFIRMED; consensus EPS $0.40 vs $0.51; revisions 0 up / 2 down; $50 straddle $6.53 = ±12.9%; KMX $50.60) and Cintas FQ2 (CONFIRMED; consensus $1.36; straddle ±4.8%) [Nasdaq calendar / forecast / option chain / historical]", tickers: "GIS · KMX · CTAS · XLP",
    rec: "AVOID GIS and KMX into the prints: GIS needs its promised price/mix turn to hold $31; KMX is a ±13% binary with a fat left tail." },
  { id: "c8", ind: "consumer", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Nike FQ2 FY27, call 5:00 pm ET (CONFIRMED, company release and Nasdaq calendar); the reaction lands on triple-witching Friday. Consensus EPS $0.36–0.38 (vs $0.53), revenue $11.1–11.2B (about −10%); FY27 guide adjusted EPS $1.15–1.35. Dec 18 $34.5 straddle ≈ $2.94 = ±8.5%. Signals conflict: quarter revisions 3 up / 0 down but FY28 0 up / 8 down; next-session moves, last 4: −10.5%, −15.5%, +4.9%, −3.6%; call OI 260k vs put OI 129k; BofA reiterated Sell ($24 target). NKE $34.52, 5.4% under its 50-day [Nasdaq calendar / forecast / option chain / historical; TipRanks]", tickers: "NKE · LULU · XRT",
    rec: "WATCH: no edge at ±8.5%. China stabilisation and a margin floor can run it toward the 50-day ($36.50); a guide cut reopens the 20-day low at $32.92." },
  { id: "c9", ind: "consumer", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18 BMO: Carnival FQ4, call 10:00 am ET (CONFIRMED, company release and Nasdaq calendar). Consensus EPS $0.22–0.23 (vs $0.34), revenue ~$6.4B; the first 2027 guide matters most; fuel is unhedged. Dec 18 $28.5 straddle ≈ $1.88 = ±6.6%; report-day moves, last 4: +9.8%, −4.3%, −4.9%, +13.4%; revisions 2 up / 0 down; put OI 165k vs call OI 129k. CCL $28.42. Also BMO: Darden FQ2 (CONFIRMED; consensus EPS $2.26 vs $2.08; FY revisions 3 up / 0 down; DRI $232.57) and Winnebago FQ1 (CONFIRMED; consensus $0.30). FedEx is not on the Nasdaq calendar in the window [Nasdaq calendar / forecast / option chain / historical]", tickers: "CCL · DRI · WGO",
    rec: "WATCH CCL: a 2027 guide above consensus is the upside case, a fuel-cautious guide the downside. Darden has the cleaner estimate trend but no signal strong enough for a lean." },
  { id: "c10", ind: "consumer", dayIdx: 7, future: true, impact: 1, dir: "MIXED",
    headline: "Sat Dec 19: Super Saturday, the last Saturday before Christmas. Mastercard's forecast calls for US holiday retail sales ex-autos and gas of +5.5% y/y for Nov 1 – Dec 24 (online +11%, in-store +3.6%); SpendingPulse results follow about Dec 26 (ESTIMATED; no date published). Mon Dec 21: GM and Hilton join the Nasdaq-100 before the open (CONFIRMED). No Amazon, Apple or Disney company event was found in the window [Mastercard; Nasdaq release]", tickers: "XRT · AMZN · WMT · GM",
    rec: "HOLD: XRT ($85.56) is sitting on its 200-day ($85.71) and 20-day low ($85.13); Wednesday's retail sales is the nearer test." },
  { id: "c11", ind: "consumer", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22 AMC: KB Home Q4, call 5:00 pm ET (CONFIRMED, company release and Nasdaq calendar). Consensus EPS $1.19 (vs $1.92); revenue consensus n/a. KBH $41.69, a new 20-day closing low, 19.1% under its 200-day. Wed Dec 23, 10:00 am: November new home sales (CONFIRMED, census.gov). No other consumer large-cap earnings Dec 21–29 on the Nasdaq calendar (Conagra Jan 6, Lamb Weston Jan 7) [Nasdaq calendar / forecast; census.gov]", tickers: "KBH · LEN · ITB",
    rec: "WATCH: it will trade off Lennar first. No lean today (yesterday's bearish lean rested on a reaction history not recomputed this run). Avoid new builder longs until both report." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "MSFT", name: "Microsoft", rank: 1, spot: "$428.19 (Mon Dec 14 close, −2.66%; overnight ~$431.55, +0.78% at 2:04 am ET) [Nasdaq historical / StockAnalysis ($428.19)]", sentiment: "Bearish",
    catalyst: "Second Azure incident in 24 hours on Mon Dec 14 (DNS / Front Door, 10:55–16:00 UTC) after Sunday's storage outage; preliminary review due within 72 hours · Oracle FQ2 (Dec 14 AMC): beat, but RPO fell ~$26B and free cash flow was −$24.4B · Micron Thu Dec 17 AMC and the Lutnick export-control hearing Dec 17, 9:00 am ET (both CONFIRMED) · PPI today, retail sales Dec 16, PCE Dec 23 (CONFIRMED) · FQ2 earnings Jan 27 (EST., Nasdaq algorithm; cons. EPS $4.86, 0 up / 0 down), after expiry · next ex-dividend Feb 18 ($0.98, Nasdaq), after expiry",
    iv: "IV ~36.6% ATM (Jan 15; 430P 36.6%, 410P 38.5%, 400P 39.5%, 380P 41.5%, 475C 33.9%, 480C 33.6%) · 30-day IV 36.6%, IVR 65, IV percentile 83 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$45.7 (±10.7%, 31 days)", liq: "A — 30d avg ~456k contracts/day (Mon 556k), 20d avg ~27.6M shares/day (Mon 27.1M); OI 9,739 / 13,856 on the Jan 430P/400P, 8,536 / 8,697 on the 410P/380P, 4,839 / 6,777 on the 475C/480C; legs 1.6–8.7% wide ($0.05–0.70) at the Dec 14 close. The 490C (10.8% wide) and 495C (25%) failed the gate and are not used [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED and working (Monday's report $439.91 → $428.19, −2.66%), strikes re-set. Microsoft made another 20-day closing low on a second Azure incident in 24 hours, is 15.9% under its 50-day ($509.25) and 4.6% under its 200-day ($448.81), −18.1% in a month, and Oracle's beat lifted it only 0.8% overnight. Lower highs since $476.88 (Dec 8) target the $400 round number, then the 1σ level near $382. Risk: RSI 29 is oversold, index ETFs are +0.8% overnight, Oracle said AI demand exceeds supply, and IV rank 65 makes puts expensive (hence spreads only). Invalid on a close above $449 (the 200-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $475C / buy $480C (mids 3.90 − 3.125) · Jan 15 '27 · credit $0.77 · capital ~$423 · max profit ~$77 · BE $475.77 · R:R 1:0.18 · POP ~82% · exit +50% (buy back ~$0.39) / stop on a close through $475 or a close above $449; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.02σ above spot (Δ 0.18), 6.7% under the $509 50-day; harvests IV rank 65 and profits if MSFT simply stays below $475" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $430P / sell $400P (mids 18.40 − 7.85) · Jan 15 '27 · debit $10.55 · capital ~$1,055 · max profit ~$1,945 · BE $419.45 · R:R 1:1.84 · POP ~44% · exit +75–100% (~$18.46–21.10) / stop −50% (~$5.28) or a close above $449; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.48), short leg ~0.62σ lower at the $400 target; the short leg offsets expensive IV" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $410P / sell $380P (mids 10.60 − 4.025) · Jan 15 '27 · debit $6.58 · capital ~$658 · max profit ~$2,342 · BE $403.42 · R:R 1:3.56 · POP ~32% · exit +75–100% (~$11.52–13.16) / stop −50% (~$3.29) or a close above $449; close by Jan 5 (10 days to expiry) — pays ~3.6× on a continuation leg toward $380 (~1.06σ); IV rank 65 rules out a naked long put" },
    ] },
  { ticker: "USO", name: "United States Oil Fund", rank: 2, spot: "$129.57 (Mon Dec 14 close, +0.54%; overnight ~$130.16, +0.46% at 2:03 am ET) [Nasdaq historical / StockAnalysis ($129.57)]", sentiment: "Bearish",
    catalyst: "WTI settled $77.52 (+0.4%) and Brent $84.78 (flat) on Dec 14 despite two UKMTO-verified tanker strikes off Oman and presidential escalation talk · OPEC's December report (Dec 14): 2026 demand growth trimmed to ~0.12 mb/d, OPEC+ output +115 kb/d · API today ~4:30 pm (EST.) · EIA weekly Dec 16 and Dec 23, 10:30 am ET (CONFIRMED, eia.gov); last week crude +2.361M bbl · no OPEC+ meeting in the window (targets held through Q1 2027) · no earnings, no dividend",
    iv: "IV ~36.1% ATM (Jan 15; 135P 35.9%, 130P 36.1%, 125P 37.0%, 120P 38.8%) · 30-day IV 36.2%, IVR 9, IV percentile 10 [OptionCharts] · no earnings, implied move n/a · 1σ to Jan 15 ±$13.6 (±10.5%, 31 days)", liq: "A — 30d avg ~108k contracts/day (Mon 92k), 20d avg ~3.0M shares/day (Mon 3.0M); OI 1,409 / 8,897 on the Jan 135P/120P, 3,362 on the 130P, 4,504 on the 125P; legs 3.6–6.3% wide ($0.13–0.35) at the Dec 14 close. XLE was the alternative but only its 64P/65P pass the gate [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED (Monday's report $128.87, re-priced $130.56 → $129.57: flat), strikes unchanged because spot is. The break stands: USO is under its 200-day ($133.55) and 12.2% under its 50-day ($147.54), −11.3% in a month, and two verified tanker strikes plus talk of going 'offensive' against Iran added only 0.4% to WTI; OPEC+ output is rising, OPEC trimmed 2026 demand and energy stocks made new 20-day lows on a day crude rose. Options are cheap (IV rank 9). Target $116–120 (1σ is $115.94). Risk: RSI 36, shipping attacks leave room for a spike toward WTI $80, and the IEA cut its 2027 surplus. Invalid on a close above $135. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $135P / sell $120P (mids 8.475 − 2.065) · Jan 15 '27 · debit $6.41 · capital ~$641 · max profit ~$859 · BE $128.59 · R:R 1:1.34 · POP ~49% · exit +75–100% (~$11.22–12.82) / stop −50% (~$3.21) or a close above $135; close by Jan 5 (10 days to expiry) — in-the-money long (Δ −0.62) puts the breakeven 0.8% under spot; short leg ~0.70σ lower at $120" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $130P / sell $120P (mids 5.55 − 2.065) · Jan 15 '27 · debit $3.49 · capital ~$349 · max profit ~$651 · BE $126.51 · R:R 1:1.87 · POP ~43% · exit +75–100% (~$6.11–6.98) / stop −50% (~$1.75) or a close above $135; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.48), short leg ~0.70σ lower at the $120 target" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $125P (mid 3.425) · Jan 15 '27 · debit $3.42 · capital ~$342 · max profit open-ended to zero (~$564 at $115.94) · BE $121.58 · R:R 1:1.65 at $115.94 · POP ~30% · exit +75–100% (~$5.98–6.84) / stop −50% (~$1.71) or a close above $135; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 9; Δ −0.34, 31 days to expiry; target is the 1σ level" },
    ] },
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 3, spot: "$82.34 (Mon Dec 14 close, +0.68%; overnight ~$82.20, −0.17% at 2:04 am ET) [Nasdaq historical / StockAnalysis ($82.34)]", sentiment: "Bullish",
    catalyst: "10-year 4.86% on Dec 14 (−2 bp; 5.01% on Dec 4) through Musalem's 'a few more rate increases' · PPI today 8:30 am (cons. −0.1% to −0.2% m/m; core +0.2%), retail sales Dec 16 (cons. 0.0%), 20-year reopening Dec 22, PCE Dec 23, 2-/5-/7-year auctions Dec 28–29 (all CONFIRMED dates) · BoE/ECB Dec 17, BoJ Dec 18 · Cook removal recommendation pending · next FOMC Jan 26–27, after expiry (Kalshi: hike 78–79%) · last ex-dividend Dec 1 ($0.325, Nasdaq); next date n/a, likely early January, before expiry (ESTIMATE; early-assignment risk on in-the-money short calls)",
    iv: "IV ~11.3% ATM (Jan 15; 81C 11.4%, 82C 11.3%, 83C 11.3%, 85C 12.2%) · 30-day IV 11.2%, IVR 32, IV percentile 57 [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$2.71 (±3.3%, 31 days)", liq: "A — 30d avg ~701k contracts/day (Mon 606k), 20d avg ~38.6M shares/day (Mon 35.2M); OI 37,060 / 157,284 on the Jan 81C/83C, 83,570 / 138,619 on the 82C/85C; legs 2.4–6.7% wide ($0.02–0.07) at the Dec 14 close. The 84C (41% wide) and the 78P/79P (12–22%) failed the gate, so the Moderate short leg is $85 and no put credit spread is offered [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED and working (Monday's report $81.78 → $82.34, +0.68%), strikes re-set. TLT closed above its 20-day closing high ($82.24) while the S&P 500 entered correction: long bonds keep rising through hawkish Fed speeches because the market is pricing tighter policy slowing growth (GDPNow ~1.6%, 2s10s only +14 bp, banks and bitcoin breaking down). It is 2.4% above its 50-day ($80.43) with options still cheap (IV rank 32). Target the $83.51 200-day, then $85 (1σ is $85.05). Risk: a January hike is ~78% priced, core PPI above +0.2% today, three foreign rate hikes this week and 20-year supply on Dec 22 can each send it back to $81. Invalid on a close below $80.40 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $81C / sell $83C (mids 1.845 − 0.78) · Jan 15 '27 · debit $1.06 · capital ~$106 · max profit ~$94 · BE $82.06 · R:R 1:0.89 · POP ~53% · exit +50% (~$1.59; max value $2.00) / stop −50% (~$0.53) or a close below $80.40; close by Jan 5 (10 days to expiry) — in-the-money long (Δ 0.68) puts the breakeven 0.3% below spot, so it profits if TLT just holds its breakout; used instead of a put credit spread because the 78P/79P failed the width gate; close early if the short $83 call is in the money into an ex-dividend date" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $82C / sell $85C (mids 1.235 − 0.30) · Jan 15 '27 · debit $0.93 · capital ~$93 · max profit ~$207 · BE $82.93 · R:R 1:2.23 · POP ~41% · exit +75–100% (~$1.63–1.86) / stop −50% (~$0.47) or a close below $80.40; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.55), short leg ~0.98σ higher at $85, beyond the $83.51 200-day; R:R above 1:2" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $83C (mid 0.78) · Jan 15 '27 · debit $0.78 · capital ~$78 · max profit uncapped (~$127 at $85.05) · BE $83.78 · R:R 1:1.63 at $85.05 · POP ~29% · exit +75–100% (~$1.36–1.56) / stop −50% (~$0.39) or a close below $80.40; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 32 and ATM IV only 11%; Δ 0.40, 31 days to expiry; needs a move through the 200-day" },
    ] },
  { ticker: "JPM", name: "JPMorgan Chase", rank: 4, spot: "$294.09 (Mon Dec 14 close, −2.91%; overnight ~$296.22, +0.72% at 2:03 am ET) [Nasdaq historical / StockAnalysis ($294.09)]", sentiment: "Bearish",
    catalyst: "Bank selloff on cyberattack fears (Principal and Huntington breach disclosures Dec 11); XLF's first close under its 200-day ($54.30) · CFO lifted 2027 expense guidance to $116–117B on Dec 9 · Bowman at Senate Banking today 10:00 am ET (CONFIRMED) · Q4 earnings Jan 14 BMO (EST., Nasdaq 'expected'; cons. EPS $5.91, 0 up / 1 down), one day before expiry: every idea is closed by Jan 5–8, before the report · PPI today, retail sales Dec 16 · ex-dividend date n/a (Nasdaq lists none; usually early January, ESTIMATE); no short call is used",
    iv: "IV ~32.0% ATM (Jan 15; 300P 31.8%, 295P 32.0%, 285P 34.4%, 280P 35.0%, 275P 35.9%, 270P 37.2%) · 30-day IV 31.3%, IVR 73, IV percentile 91 [OptionCharts] · Jan 15 $295 straddle $22.30 = ±7.6% (spans earnings; earnings-only implied move and historical average n/a) · 1σ to Jan 15 ±$27.4 (±9.3%, 31 days)", liq: "A — 30d avg ~59k contracts/day (Mon 91k), 20d avg ~7.8M shares/day (Mon 14.0M); OI 6,754 / 8,245 on the Jan 300P/280P, 632 / 4,120 on the 295P/275P, 588 / 5,962 on the 285P/270P; legs 4.3–9.3% wide ($0.30–1.35) at the Dec 14 close. The 325C (20% wide) failed the gate, so no bear call credit spread at 1σ is offered; XLF and KRE chains failed outright [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "NEW, replacing the IWM hedge as the financials short (IWM worked, $263.25 → $260.92, and stays valid; the two are the same bet and JPM has the fresher break). JPMorgan fell 2.91% on 1.8x volume to a new 20-day closing low, 10.7% under its 50-day ($329.21) and 9.7% under its 200-day ($325.72), −14.2% in a month, as XLF lost its 200-day and the KBW bank indexes sit more than 20% off their highs; the expense guide went up and the one estimate revision is down. Target the $282.84 52-week closing low, then $270. Risk: RSI 25 is deeply oversold, the trigger is fear rather than losses, IV rank 73 is rich (spreads only) and a calm Bowman hearing can squeeze it. Invalid on a close above $303 (the broken 20-day low). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $300P / sell $280P (mids 14.475 − 6.175) · Jan 15 '27 · debit $8.30 · capital ~$830 · max profit ~$1,170 · BE $291.70 · R:R 1:1.41 · POP ~48% · exit +75–100% (~$14.53–16.60) / stop −50% (~$4.15) or a close above $303; close by Jan 5 (10 days to expiry), before earnings Jan 14 — in-the-money long (Δ −0.57) puts the breakeven 0.8% under spot; short leg ~0.51σ lower at $280, just under the 52-week closing low; used because no call credit spread at 1σ passes the gate" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $295P / sell $275P (mids 11.70 − 4.90) · Jan 15 '27 · debit $6.80 · capital ~$680 · max profit ~$1,320 · BE $288.20 · R:R 1:1.94 · POP ~43% · exit +75–100% (~$11.90–13.60) / stop −50% (~$3.40) or a close above $303; close by Jan 5 (10 days to expiry), before earnings Jan 14 — at-the-money long (Δ −0.50), short leg ~0.70σ lower at $275; the short leg offsets IV rank 73" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $285P / sell $270P (mids 7.825 − 3.925) · Jan 15 '27 · debit $3.90 · capital ~$390 · max profit ~$1,110 · BE $281.10 · R:R 1:2.85 · POP ~34% · exit +75–100% (~$6.83–7.80) / stop −50% (~$1.95) or a close above $303; close by Jan 5 (10 days to expiry), before earnings Jan 14 — pays ~2.9× on a break of the $282.84 52-week closing low toward $270 (~0.88σ); IV rank 73 rules out a naked long put" },
    ] },
  { ticker: "DIS", name: "Walt Disney", rank: 5, spot: "$132.21 (Mon Dec 14 close, +0.39%; overnight ~$132.99, +0.59% at 2:03 am ET) [Nasdaq historical / StockAnalysis ($132.21)]", sentiment: "Bullish",
    catalyst: "Relative strength: +11.8% in 21 sessions and flat over five sessions in which SPY lost 3.3%; re-rated after mid-November FY26 results (Experiences $11.2B of $19.7B segment operating income) and a late-November breakout · FQ1 earnings Feb 1 (EST., Nasdaq algorithm; cons. EPS $2.05, 4 up / 1 down in 30 days), after expiry · retail sales Dec 16, Mastercard holiday results ~Dec 26 (EST.) · no Disney company event found in the window · ex-dividend date n/a (Nasdaq lists none); no in-the-money short call is used",
    iv: "IV ~24.7% ATM (Jan 15; 125C 26.8%, 130C 24.7%, 135C 23.8%) · 30-day IV 24.6%, IVR 25, IV percentile 27 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$9.5 (±7.2%, 31 days)", liq: "A (call side only) — 30d avg ~47.5k contracts/day (Mon 41k), 20d avg ~13.2M shares/day (Mon 12.4M); OI 7,610 / 9,478 / 9,178 on the Jan 125C/130C/135C; legs 5.2–7.6% wide ($0.18–0.45) at the Dec 14 close. The 140C (14% wide) and every January put (9–58% wide or OI under 500) failed the gate, so no put credit spread and no $140 short leg are offered [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "NEW, replacing AVGO as the second long (AVGO was flat, $350.80 → $348.12, and faces Micron and the export hearing on Thursday; a non-tech leader fits a risk-off tape better). Disney is the one consumer large cap holding its highs through the correction: $132.21 is within 0.7% of its 52-week closing high ($133.17), 12.1% above its 50-day ($117.97) and 25% above its 200-day, estimates are rising (4 up / 1 down) and options are cheap (IV rank 25). A close above $133.17 targets $140–142 (1σ is $141.73). Risk: RSI 70 is extended, there is no dated catalyst before February, and a leader that finally cracks in a correction falls fast. Invalid on a close below $125. Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM, wide)", text: "Buy $125C / sell $135C (mids 8.325 − 2.36) · Jan 15 '27 · debit $5.96 · capital ~$596 · max profit ~$404 · BE $130.96 · R:R 1:0.68 · POP ~53% · exit +50% (~$8.94; max value $10.00) / stop −50% (~$2.98) or a close below $125; close by Jan 5 (10 days to expiry) — in-the-money long (Δ 0.76) puts the breakeven 0.9% below spot, so it profits if DIS simply holds its range; used instead of a put credit spread because every put failed the gate" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $130C / sell $135C (mids 4.775 − 2.36) · Jan 15 '27 · debit $2.42 · capital ~$242 · max profit ~$258 · BE $132.42 · R:R 1:1.07 · POP ~48% · exit +75–100% (~$4.23–4.84) / stop −50% (~$1.21) or a close below $125; close by Jan 5 (10 days to expiry) — near-the-money long (Δ 0.59), short leg ~0.29σ higher at $135, just above the $133.17 high; the $140 strike failed the width gate" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $135C (mid 2.36) · Jan 15 '27 · debit $2.36 · capital ~$236 · max profit uncapped (~$437 at $141.73) · BE $137.36 · R:R 1:1.85 at $141.73 · POP ~28% · exit +75–100% (~$4.13–4.72) / stop −50% (~$1.18) or a close below $125; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 25; Δ 0.38, 31 days to expiry; needs a breakout through the 52-week high" },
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Tuesday, Dec 15 2026 — Trading day, built pre-market ~2:05 am ET (overnight-session quotes ~2:00 am ET; the 4 am pre-market had not opened); stock and option quotes = Mon Dec 14 close (S&P 500 −1.15% to 6,984.58, in correction; VIX 24.61); overnight: SPY +0.86%, WTI ~$77.90 (+0.5%), bitcoin −7.9%</b> · window: last 3 days → next 2 weeks ·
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
