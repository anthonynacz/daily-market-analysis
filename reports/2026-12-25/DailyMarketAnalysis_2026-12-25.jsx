import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Friday, December 25, 2026 — Week-ahead edition (NYSE closed for Christmas), built ~2–3 am ET.
 * Stock and ETF closes, 20-day volume, moving averages and RSI computed from one year of Yahoo daily closes (Thu Dec 24, 1:00 pm ET half-session close)
 * and cross-checked against OptionCharts day ranges. Option bid/ask, open interest, volume, per-strike IV and delta from the OptionCharts chain
 * (Jan 15 '27 and Feb 19 '27, Dec 24 close); IV rank and 30-day option volume from OptionCharts. 1σ and POP use 21 days (Fri Dec 25 → Jan 15) and 56 days (→ Feb 19).
 * There is no pre-market today, so every premium is Thursday's closing mid; none is re-estimated. Re-check quotes at Monday's open.
 * Regime: NEUTRAL (S&P 500 7,430.93, +3.3% in five sessions, 0.3% above its 50-day and 0.5% above its 200-day on record breadth; VIX 14.82 vs VIX3M 18.71;
 * 10-year 5.03%, dollar index 106.06; core PCE 3.4% y/y; a January Fed hike ~85% priced; Russell 2000 4.2% under its 200-day; semiconductors −4.4% on the week).
 * Window: last 3 days (Dec 22) → coming 2 weeks (Jan 8).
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

// 18-day axis: Dec 22 .. Jan 8 (last 3 days → coming 2 weeks). Today = index 3 (Dec 25).
const DAYS = [
  { idx: 0, date: "Dec 22", dow: "Tue" },
  { idx: 1, date: "Dec 23", dow: "Wed" },
  { idx: 2, date: "Dec 24", dow: "Thu" },
  { idx: 3, date: "Dec 25", dow: "Fri" }, // TODAY
  { idx: 4, date: "Dec 26", dow: "Sat" },
  { idx: 5, date: "Dec 27", dow: "Sun" },
  { idx: 6, date: "Dec 28", dow: "Mon" },
  { idx: 7, date: "Dec 29", dow: "Tue" },
  { idx: 8, date: "Dec 30", dow: "Wed" },
  { idx: 9, date: "Dec 31", dow: "Thu" },
  { idx: 10, date: "Jan 1", dow: "Fri" },
  { idx: 11, date: "Jan 2", dow: "Sat" },
  { idx: 12, date: "Jan 3", dow: "Sun" },
  { idx: 13, date: "Jan 4", dow: "Mon" },
  { idx: 14, date: "Jan 5", dow: "Tue" },
  { idx: 15, date: "Jan 6", dow: "Wed" },
  { idx: 16, date: "Jan 7", dow: "Thu" },
  { idx: 17, date: "Jan 8", dow: "Fri" },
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
const LEAN_RECORD = { hits: 11, misses: 11, since: "2026-11-16" };

// ------------------------------------------------------------------ events
// dayIdx maps the event date onto the 9-day axis above.
const EVENTS = [
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 22: chips sold off hard. PHLX Semiconductor index −4.57% to 9,662.64; Nvidia −4.60% to $134.93 after S&P Global Ratings cut its long-term credit rating to AA− from AA with a negative outlook (governance, internal controls, export-control probes); Teradyne −8.35%, KLA −5.88%, AMD −5.80% to $475.64, Lam Research −5.78%, Applied Materials −5.60%, Intel −3.94% to $56.87; SMH −4.74% to $443.85. The trigger was the Export Controls Modernization Act (S. 6088), passed by the Senate unanimously and by the House 331–0; President Trump said 'We'll see' and told the Wall Street Journal it 'would likely cause a large-scale trade war' [stockanalysis; ABC News; TipRanks; Yahoo chart data]", tickers: "NVDA · SMH · AMD · AMAT · LRCX · KLAC · INTC",
    rec: "AVOID new longs in chips: by Thursday's close the semiconductor index had recovered less than a fifth of this drop (9,743.25) while the S&P 500 made a six-week closing high." },
  { id: "t2", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 23: chips and AI names rebounded. Nvidia +4.36% to $140.81, Broadcom +2.75% to $399.65 after Erste Group raised it to Buy, AMD +2.52% to $487.62, PHLX Semiconductor index +1.75% to 9,831.27, SMH +1.76%. Anthropic +10.92% to $152.91 and CoreWeave +6.64% to $55.74. Chip equipment lagged (Applied Materials +0.72%, Lam +0.67%) and Micron fell 0.37% [StockTitan; MarketBeat; Yahoo chart data]", tickers: "NVDA · AVGO · AMD · ANT · CRWV · SMH",
    rec: "HOLD, do not chase: the bounce did not survive Thursday (see Dec 24); equipment makers never joined it." },
  { id: "t3", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "MIXED",
    headline: "Wed Dec 23, late in the session: Treasury and the US Trade Representative said the US–China trade truce is extended six months, from Jan 10 to Jul 10, 2027 (two sources date the announcement Dec 23, one Dec 24). China's Commerce Ministry confirmed the extension, though its current notice still runs only to Jan 10. Rare-earth names whipsawed: MP Materials −1.84% to $40.08 on Wednesday, then +3.69% to $41.56 on Thursday as Beijing was reported to be weighing rare-earth curbs in answer to the chip bill; USA Rare Earth +4.73% Thursday [Reuters via Spokesman-Review; StockTitan; Bay Area Brief; Strategitz; Yahoo chart data]", tickers: "MP · USAR · SPY · FXI",
    rec: "HOLD: the truce removes a January tariff cliff for the index, but rare-earth stocks are now trading the chip-bill retaliation risk instead; too headline-driven to position in." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 24: President Trump told NBC News he will sign the chip export bill ('I'm not going to do a veto'), according to Al Jazeera and StockTitan; a follow-up search could not find the NBC interview itself, and the bill was not on the White House signed list as of 5:15 pm ET. It keeps the ban on Blackwell-class chips to China for at least 18 months. Chips fell on a day when about 440 S&P 500 stocks rose: PHLX Semiconductor index −0.90% to 9,743.25, Teradyne −2.67%, Intel −1.60% to $57.07, Applied Materials −1.52%, Micron −1.41%, KLA −1.40%, AMD −1.34% to $481.10, Lam −1.23%, SMH −0.67% to $448.65; Nvidia +0.72% to $141.83, then about −0.7% after hours [Al Jazeera; StockTitan; TheStreet Pro; Yahoo Finance; Yahoo chart data]", tickers: "SMH · INTC · AMAT · MU · AMD · NVDA",
    rec: "SELL rallies in lagging chip names: Intel is 12% under its 50-day and fell on the best breadth day of the year. New bearish Intel play (see Top Option Plays); a bear put spread fits while it stays below $65." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 24: megacap platforms led the half session. Microsoft +1.40% to $466.63, Alphabet +1.21% to $292.91, Apple +0.95% to $345.67, Meta +0.91% to $736.89 (a 20-day closing high; about +30% from its Nov 20 low on analyst support and its Muse AI agent launch), Amazon +0.35% to $274.21 (a 20-day closing high; a 20-year power deal for about 1,900 MW from Vistra's Beaver Valley plant). Anthropic +2.71% to a record $157.05 (Yahoo's live blog shows +3.24%), Oracle +1.88%, Salesforce +1.87% to $156.67 [Money Morning; FinanceFeeds; CEO Economy; Yahoo Finance; Yahoo chart data]", tickers: "MSFT · GOOGL · AAPL · META · AMZN · ANT",
    rec: "HOLD winners; BUY Amazon with defined risk (new play): it is the megacap making new 20-day highs with the lowest option prices (IV rank 10). Meta is not carried: +25% in a month with RSI 69 is extended." },
  { id: "t6", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Fri Dec 25 (US markets closed): China's embassy warned of 'resolute countermeasures' against the chip bill, the Commerce Ministry published a report accusing the US of 'weaponising trade', and the yuan weakened on Friday. No signing had been reported at the time of writing. The market reaction is pending until Monday [Al Jazeera; StockTitan]", tickers: "SMH · NVDA · FXI · MP",
    rec: "WATCH the weekend: a signing ceremony or a Chinese rare-earth response would both land before Monday's open, when option spreads are widest." },
  { id: "t7", ind: "tech", dayIdx: 10, future: true, impact: 3, dir: "BEARISH", conf: 1,
    basis: "Market-implied odds: Polymarket prices a veto at about 8% (search summary) and Trump told NBC on Dec 24 he will sign [Al Jazeera; StockTitan]; signing → China countermeasures → SMH down. Single-outcome binary, capped at low confidence; SMH already fell 4.2% in five sessions",
    headline: "Fri Jan 1 (markets closed; ESTIMATED deadline: stockanalysis counts 10 days excluding Sundays from presentment on Mon Dec 21; one newsletter says 'end of January'): last day for the President to sign the Export Controls Modernization Act. He has said he will sign; Newsweek says Congress has the votes to override any veto. Because the day is a holiday, the first priced session is Mon Jan 4 [stockanalysis; Al Jazeera; Strategitz]", tickers: "SMH · AMAT · LRCX · KLAC · INTC · NVDA",
    rec: "WATCH: signature plus Chinese countermeasures → chip equipment retests the Dec 22 lows (SMH $443.85); an unexpected veto → sharp relief rally. A single-outcome event, so the lean is capped at low confidence and a signing may already be largely priced." },
  { id: "t8", ind: "tech", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 4 – Tue Jan 5: CES 2027 media days in Las Vegas (CONFIRMED, ces.tech). Waymo co-CEO Tekedra Mawakana keynotes Tue Jan 5 at 6:30 pm PT (CONFIRMED). AMD (Tue 10:00 am PT), Intel (Tue 3:00 pm PT) and Samsung (Mon 7:00 pm PT) appear only on secondary lists (ESTIMATED; one source says Samsung's slot is not announced). Nvidia is not on the official keynote list. AMD closed Thursday at $481.10, 0.9% under its 50-day; Intel at $57.07 [ces.tech; secondary CES schedules via search; Yahoo chart data]", tickers: "AMD · INTC · GOOGL · NVDA",
    rec: "WATCH: product news lands one session after the chip-bill deadline is first priced; an Intel launch pop is the main event risk to the bearish Intel play, whose debit ideas exit by Jan 5." },
  { id: "t9", ind: "tech", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5 (ESTIMATED: lock-up aggregator and secondary reports citing the prospectus): up to 303M Anthropic shares (174M Class A and 129M Class N) become eligible for sale from 6:00 am ET; further tranches of about 353M follow on Jan 19 and Feb 2. The stock rose 4.88% on the Dec 15 release (this repo's lean log), one observation, so no lean is set. ANT closed Thursday at a record $157.05, RSI 71 [stockanalysis lock-up list; Yahoo chart data]", tickers: "ANT",
    rec: "WATCH: new supply meets a record high and a +91% month; stand aside into the date." },
  { id: "t10", ind: "tech", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: CES 2027 show floor opens (Jan 6–9; CONFIRMED, ces.tech). CTA State of the Industry at 8:30 am PT, Qualcomm CEO Cristiano Amon at 10:40 am PT, Lenovo at Sphere at 5:00 pm PT; Take-Two follows Thu Jan 7 at 10:00 am PT (all CONFIRMED on the ces.tech keynote page; times presumed Pacific) [ces.tech]", tickers: "QCOM · AMD · INTC · TTWO",
    rec: "WATCH only: CES keynotes rarely move megacaps on the day, and the chip-bill outcome still dominates the group." },
  { id: "t11", ind: "tech", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7: TD Synnex FQ4 before the open, call 9:00 am ET (CONFIRMED, company notice via Yahoo); Applied Digital is listed for Jan 7 on one calendar (ESTIMATED). Samsung's Q4 preliminary results (about Jan 7–8) and TSMC's December sales (about Jan 8–10) are ESTIMATED from prior-year timing; neither date was found. Consensus n/a [Yahoo Finance; Stocktwits calendar; TSMC November release]", tickers: "SNX · APLD · TSM · MU",
    rec: "WATCH Samsung's memory commentary: Micron fell 11.6% in five sessions after a narrow guidance beat on Dec 17, so the bar for memory is lower than a month ago." },
  { id: "e1", ind: "energy", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 22: WTI settled at $84.34 and Brent at $93.90 (derived from Wednesday's reported change), the high of the week, on attacks on shipping and energy sites in the Middle East. USO +3.37% to $142.59, ConocoPhillips +2.17%, Chevron +1.96% to $208.29, Exxon +1.78% to $158.67, XLE +1.49% to $61.45 [Xinhua via The Star; stockanalysis; Yahoo chart data]", tickers: "USO · XOM · CVX · COP · XLE",
    rec: "TAKE PROFITS in crude itself: the spike was erased within a day (next item)." },
  { id: "e2", ind: "energy", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 23: crude gave back the spike. WTI settled at $81.29 (−$3.05, −3.62%) and Brent at $90.65 (−$3.25, −3.46%) after President Trump ruled out immediate military action against Iran, the dollar firmed and US inventories showed an unexpected build, the sixth in seven weeks. USO −3.59% to $137.47; oil equities held (XLE +0.15%, Exxon +0.32%). Baker Hughes, released early: 614 US rigs (+2), oil 477 (+1), gas 127 (+1) [Xinhua via The Star; Rigzone / Bloomberg; SteelOrbis; Yahoo chart data]", tickers: "USO · XLE · XOM · CVX",
    rec: "SELL rallies in crude: a failed breakout with inventories building. The bearish USO play is carried and re-struck (see Top Option Plays)." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 24: WTI $80.93 (−0.4%) and Brent $90.80 (+0.2%) at 1:44 pm ET; the official settlements were not found. Two tankers were hit near Oman, but Vortexa data show Hormuz flows near pre-war levels; the Houthis claimed strikes on Saudi energy sites, which Saudi Arabia disputed. USO −1.05% to $136.02, its second straight lower close, 6.5% under its 50-day and 0.7% above its 200-day. Oil equities diverged again: XLE +0.88% to $62.08, +5.8% in five sessions against 0.0% for USO; Exxon +0.62% to $160.16 [Rigzone / Bloomberg; Strategitz; Bay Area Brief; Yahoo chart data]", tickers: "USO · XLE · XOM · CVX",
    rec: "WATCH the divergence: energy shares are ignoring the commodity, which is the main risk to a crude short; a USO close below $135 (the 200-day, $135.02) would confirm the breakdown." },
  { id: "e4", ind: "energy", dayIdx: 2, future: false, impact: 1, dir: "BULLISH",
    headline: "Thu Dec 24: gold $3,636.95 (+0.31%) per one metals report and $3,646.70 (+0.78%) on Yahoo's futures feed; silver $42.46 (+0.85%). GLD +0.34% to $332.44, still 5.5% under its 50-day; the dollar index fell 0.29% to 106.06. XPLR Infrastructure jumped 95.6% on an $11.00-per-unit cash offer from an Ares fund [metalcharts; TheStreet Pro; StockTitan; Yahoo chart data]", tickers: "GLD · SLV · GDX · XIFR",
    rec: "HOLD: gold is basing under its moving averages with a 5% 10-year yield; no play." },
  { id: "e5", ind: "energy", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 10:30 am ET: EIA weekly petroleum status report (CONFIRMED, eia.gov schedule; no holiday shift). Natural-gas storage follows Thu Dec 31 at 10:30 am ET (CONFIRMED, eia.gov); the prior week showed a 101 Bcf draw. API's report is expected Tue Dec 29 (ESTIMATED). No consensus or reaction history was sourced [eia.gov; Rigzone]", tickers: "USO · XLE · UNG",
    rec: "WATCH: a seventh build in eight weeks would push USO toward $130; a large draw is the main data risk to the bearish play." },
  { id: "e6", ind: "energy", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): OPEC+ output quotas roll into 2027 with no new decision. The Nov 29 ministerial deferred 2027 baselines to Jun 6, 2027 'or earlier' (single aggregator source); a Nov 1 report says the core members meet monthly, but no January meeting date was found (ESTIMATED). Russia's Novak expects December output to rise after November's drop [digg aggregator; Star-Advertiser; Rigzone]", tickers: "USO · XLE · XOM",
    rec: "HOLD: no scheduled supply cut in the window, which leaves crude trading on Gulf headlines and weekly inventories." },
  { id: "e7", ind: "energy", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6, 10:30 am ET: EIA weekly petroleum status report (CONFIRMED, eia.gov); natural-gas storage Thu Jan 7 at 10:30 am ET (CONFIRMED). Saudi Aramco's February official selling prices are expected in the first days of January (ESTIMATED; date not found) [eia.gov]", tickers: "USO · XLE · UNG",
    rec: "WATCH: the first inventory read of 2027; the USO debit ideas exit by Jan 5, before this report." },
  { id: "h1", ind: "health", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 22: the FDA granted accelerated approval to Gilead's CAR-T therapy anito-cel (brand name Zenddmya) for relapsed or refractory multiple myeloma after three or more prior lines; list price $618,000. Gilead +3.76% to $161.51 and $163.33 by Thursday; Legend Biotech, partner on the rival Carvykti, −12.14% to $17.16 and $16.88 by Thursday [STAT; Fierce Pharma; Yahoo chart data]", tickers: "GILD · LEGN · JNJ",
    rec: "HOLD Gilead: +5.7% in five sessions but still 1.4% under its 50-day; AVOID Legend, which has not bounced in two sessions." },
  { id: "h2", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 22: the FDA approved Viatris's fast-acting meloxicam (brand name Kladglo) five days ahead of its Dec 27 goal date; launch is planned for early Q1 2027 and Leerink sees peak sales above $500M. Viatris +0.46% to $19.68 ($19.58 Thursday). Praxis's relutrigine, which earlier editions listed for Dec 27, had already received a complete response letter dated Dec 15 [PR Newswire via Morningstar; Fierce Pharma; Fierce Biotech; Yahoo chart data]", tickers: "VTRS · PRAX",
    rec: "HOLD: a small positive for Viatris that the stock ignored; this corrects yesterday's calendar, which still showed both decisions as pending." },
  { id: "h3", ind: "health", dayIdx: 2, future: false, impact: 1, dir: "BULLISH",
    headline: "Thu Dec 24: health care rose with the market. XLV +0.96% to $181.48 (0.3% under its 50-day), Eli Lilly +1.55% to $1,349.81, UnitedHealth +1.17% to $350.35; Moderna −0.50% despite a positive topline for mRNA-3927. On Wednesday Regeneron said it will file cemdisiran-pozelimab in 2027 and FoundationOne CDx was approved as a companion test for Augtyro [Strategitz; The Pharma Letter via search; Yahoo chart data]", tickers: "XLV · LLY · UNH · MRNA · REGN",
    rec: "HOLD: the sector gained 2.1% in five sessions against 2.9% for SPY; XLV options average about 27k contracts a day and were too wide at Thursday's close for a play." },
  { id: "h4", ind: "health", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30: FDA goal date for Cogent Biosciences' bezuclastinib in non-advanced systemic mastocytosis. The date is expected to slip: the FDA is requiring a REMS safety programme and no new date has been disclosed. COGT closed Thursday at $26.74, 12.2% under its 50-day [HCPLive; OncLive; Yahoo chart data]", tickers: "COGT",
    rec: "WATCH: an extension notice is the expected outcome, not an approval; no position on a single-outcome binary." },
  { id: "h5", ind: "health", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): Medicare's negotiated prices for 15 more drugs, including Ozempic and Wegovy, take effect (CONFIRMED, cms.gov release) [cms.gov]", tickers: "NVO · LLY · MRK · PFE",
    rec: "HOLD: the prices have been public for more than a year, so Jan 1 is not new information for the stocks." },
  { id: "h6", ind: "health", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 8 and the days after: pre-announcement season ahead of the JPMorgan Healthcare Conference, Jan 11–14 in San Francisco (ESTIMATED: law-firm and event pages; JPMorgan's page was not retrieved). Aldeyra expects a ruling on its reproxalap appeal around Jan 7 (ESTIMATED). Later goal dates on a third-party calendar: Dyne's DMD therapy Jan 21, Insmed's Arikayce Jan 28. No FDA advisory committee was found in the window [DLA Piper; Cooley; BiopharmaWatch]", tickers: "XBI · XLV · ALDX · DYN · INSM",
    rec: "WATCH: large-cap pharma often pre-announces revenue and deals the Monday of the conference (Jan 11); XBI is 1.7% above its 50-day." },
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 22: the only down day of the week. S&P 500 −0.42% to 7,318.07; Nasdaq Composite −1.08% to 24,745.98; Nasdaq-100 −1.33%; Dow −0.04%; Russell 2000 −0.70% to 2,676.87; VIX 17.35. Treasury sold $13B of reopened 20-year bonds at 5.440% with a 2.80 bid-to-cover and 61.6% indirect bidders; TLT −0.13% to $79.88 [Yahoo chart data; Vault Report]", tickers: "SPY · QQQ · IWM · TLT",
    rec: "HOLD: the dip was confined to chips and was bought within a day." },
  { id: "f2", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "MIXED",
    headline: "Wed Dec 23: November core PCE inflation 3.4% y/y (Reuters, Kitco); CME FedWatch put a quarter-point hike at the Jan 26–27 meeting at about 85–86%. Initial jobless claims 181K for the week ended Dec 19, four-week average 184.5K, continuing claims 1,652K (dol.gov). Bonds barely moved (10-year 5.03%, TLT +0.01% to $79.89) and stocks rose: S&P 500 +0.82% to 7,378.44, Dow +0.65% to 50,106.46, Nasdaq +1.14%. Treasury also sold $24B of 5-year TIPS at 2.712% (bid-to-cover 2.62) [Reuters; Kitco; Matrix News; dol.gov; TreasuryDirect; Yahoo chart data]", tickers: "TLT · SPY · IWM · KRE",
    rec: "HOLD the bearish TLT play: inflation at a three-year high with a hike about 85% priced keeps pressure on long bonds." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 24 (1:00 pm close): S&P 500 +0.71% to 7,430.93, its highest close since Nov 13; Dow +0.86% (+432.69) to 50,539.15; Nasdaq Composite +0.63% to 25,187.15; Russell 2000 +0.47% to 2,701.40; VIX −5.48% to 14.82, its lowest close since Sep 22. Between 438 and 444 S&P 500 stocks rose, the most this year, and a seventh straight day with more than 300 gainers is a record back to 1996. All 11 sectors gained: communication services +1.21%, real estate +1.19%, financials +1.04%; technology +0.45% lagged. Volume 10.42B shares against an 18.6B average. Week: S&P +1.78%, Dow +1.95%, Nasdaq +1.20%, semiconductors −4.43% [Yahoo Finance; CEO Economy; TheStreet Pro; Swingfolio; Reuters via Spokesman-Review]", tickers: "SPY · DIA · QQQ · IWM",
    rec: "HOLD: regime NEUTRAL. The S&P 500 is back above its 50-day (7,406) and 200-day (7,391) by under 0.5% on record breadth, but in half-volume holiday trade, with the Fed hiking and the 10-year at 5.03%." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 24: long bonds made a new low while stocks rallied. TLT −0.28% to $79.67, its lowest close in 20 sessions and below the $79.80 trigger named in yesterday's edition; 10-year 5.03%, 30-year 5.43%, 2-year 4.85–4.86%, so the 2s10s spread is about +17–19 bp. Four- and eight-week bill auctions drew 2.89 and 3.07 bid-to-cover [CEO Economy; Strategitz; TreasuryDirect; Yahoo chart data]", tickers: "TLT · IEF · SHY",
    rec: "SELL rallies in TLT: the breakdown level gave way ahead of $183B of 2-, 5- and 7-year supply on Monday and Tuesday. The bearish TLT play is carried and re-struck; a bear put spread fits below $81." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 24: bitcoin rose 4.5–6% to about $49,700 and futures topped $50,000 for the first time since Dec 9. Sources differ on why: short covering ahead of the Dec 25 Deribit options expiry (sized at $9.3–12B) or an Anthropic paper on bitcoin's quantum safety. Strategy +7.31% to $65.90 (it bought 1,500 BTC for $68.3M and holds 855,000), IBIT +5.36% to $28.10, Coinbase +3.55% to $101.72. Banks: XLF +1.04% to $56.10, Bank of America +1.19%, JPMorgan +0.81% to $311.50, all still below their 50-day averages; the KBW Bank index entered a bear market in mid-December [Yahoo Finance; Benzinga; crypto.news; GuruFocus; MarketBeat; Yahoo chart data]", tickers: "IBIT · MSTR · COIN · XLF · JPM",
    rec: "WATCH, do not chase: IBIT is still 23% under its 50-day and the move was a pre-expiry squeeze; large banks have not reclaimed their averages." },
  { id: "f6", ind: "finance", dayIdx: 3, future: false, impact: 1, dir: "MIXED",
    headline: "TODAY Fri Dec 25: NYSE, Nasdaq and the bond market are closed for Christmas (CONFIRMED, nyse.com and sifma.org). The Deribit bitcoin options expiry falls today; its outcome was not found. This is a week-ahead edition: all quotes are Thursday's 1:00 pm close [nyse.com; sifma.org; crypto.news]", tickers: "SPY · TLT · IBIT",
    rec: "HOLD: nothing to trade; three days of time decay come out of short-dated options before Monday's open." },
  { id: "f7", ind: "finance", dayIdx: 6, future: true, impact: 1, dir: "BULLISH", conf: 1,
    basis: "Historical reaction: SPY rose on the first session after Christmas in 6 of the last 8 years (2018 +5.05%, 2019 +0.53%, 2020 +0.86%, 2021 +1.42%, 2022 −0.39%, 2023 +0.42%, 2024 +0.01%, 2025 −0.01%) [Yahoo chart data]. One signal only; the last two were flat and the +3.3% five-session run raises the bar",
    headline: "Mon Dec 28: first session after Christmas, the third day of the 'Santa Claus rally' window (Dec 24–Jan 5; positive in 58 of 76 years since 1950 with an average gain near 1.3%, though the last three windows were negative). Advance goods trade and inventories at 8:30 am ET (ESTIMATED; prior −$149.7B) and the Dallas Fed survey at 10:30 am ET. Pension funds are estimated to buy about $63B of US equities into year-end [Investing.com; StockTitan; Finviz calendar; Longbridge; Yahoo chart data]", tickers: "SPY · QQQ · IWM",
    rec: "HOLD: a weak seasonal lean, not a reason to add risk after +3.3% in five sessions; the two note auctions the same day matter more for the bond play." },
  { id: "f8", ind: "finance", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 28: Treasury auctions $69B of 2-year notes at 11:30 am ET and $70B of 5-year notes at 1:00 pm ET, plus $95B of 13-week and $82B of 26-week bills (CONFIRMED, TreasuryDirect). The 10-year is at 5.03% and the 2-year at 4.85%. TLT rose on the first session after Christmas in 4 of the last 8 years, so there is no bond-side lean [TreasuryDirect; CEO Economy; Yahoo chart data]", tickers: "TLT · SHY · IEF",
    rec: "WATCH the tails: $139B of coupons in one thin session is the first test for the bearish TLT play; two strong auctions are its main near-term risk." },
  { id: "f9", ind: "finance", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 29: Treasury auctions $44B of 7-year notes at 1:00 pm ET (CONFIRMED, TreasuryDirect); all three coupon issues settle Dec 31. S&P Case-Shiller home prices for October at 9:00 am ET (ESTIMATED; prior −0.5% m/m, +2.6% y/y). Calendars conflict on whether the Conference Board's confidence index was Dec 22 or is Dec 29; its figure was not re-verified this run [TreasuryDirect; Finviz calendar; MacroBullseye]", tickers: "TLT · IEF · ITB",
    rec: "WATCH: the last coupon supply of the year; a tail would add to the pressure on long bonds." },
  { id: "f10", ind: "finance", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 2:00 pm ET: minutes of the Dec 8–9 FOMC meeting, at which the Fed raised rates to 4.00–4.25% on a 12–0 vote (CONFIRMED, federalreserve.gov; two third-party calendars wrongly show Dec 28). Chicago PMI at 9:45 am ET (ESTIMATED; prior 57.4). The Fed's calendar lists no speakers for Dec 28–Jan 8. No reaction history or skew was sourced [federalreserve.gov; Finviz calendar]", tickers: "TLT · SPY · IWM · KRE",
    rec: "WATCH: minutes that treat a January hike as the base case pressure TLT; any debate about pausing would squeeze the bond short." },
  { id: "f11", ind: "finance", dayIdx: 9, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 31: last session of 2026. NYSE trades a full day and the bond market closes at 2:00 pm ET (CONFIRMED, nyse.com and sifma.org); weekly jobless claims at 8:30 am ET (ESTIMATED date; prior 181K). Markets are closed Fri Jan 1. SPY fell on the year's last session in 5 of the last 8 years and TLT in 5 of 8, both short of the 70% needed for a lean [nyse.com; sifma.org; dol.gov; Yahoo chart data]", tickers: "SPY · TLT",
    rec: "HOLD: year-end rebalancing flows are noise; do not open credit spreads in the final hour." },
  { id: "f12", ind: "finance", dayIdx: 13, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Jan 4: first trading day of 2027 and the first session to price the chip-bill deadline and Tesla's deliveries. Construction spending for November at 10:00 am ET (CONFIRMED, census.gov); 13- and 26-week bill auctions. SPY rose on the first session of the year in 4 of the last 8 years, so there is no seasonal lean [census.gov; TreasuryDirect; Yahoo chart data]", tickers: "SPY · XLI · TLT",
    rec: "HOLD: new-year inflows are not reliable; wait for ISM and JOLTS on Tuesday." },
  { id: "f13", ind: "finance", dayIdx: 14, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Jan 5, 10:00 am ET: ISM manufacturing PMI for December (CONFIRMED via ISM's own release schedule in a search summary; some third-party calendars show Jan 4) and JOLTS job openings for November (CONFIRMED, bls.gov). The Santa-rally window ends at this close. Consensus n/a for both [ismworld.org via search; bls.gov]", tickers: "SPY · XLI · IWM · TLT",
    rec: "WATCH prices paid: a hot ISM with the Fed hiking hits bonds; a weak one revives growth fears. The debit ideas on this page are scheduled to close by today." },
  { id: "f14", ind: "finance", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 – Thu Jan 7: ADP private payrolls Wed at 8:15 am ET (ESTIMATED; prior +76K) and Jefferies FQ4 after Wednesday's close (CONFIRMED, company release). Thursday: trade balance at 8:30 am ET, factory orders and ISM services at 10:00 am ET (CONFIRMED on the BEA, Census and ISM schedules; one calendar shows ISM services on Jan 6). Consensus n/a [Benzinga; Business Wire via Morningstar; bea.gov; census.gov]", tickers: "SPY · JEF · XLF · TLT",
    rec: "WATCH Jefferies for the first read on investment-banking fees before the big banks report in mid-January." },
  { id: "f15", ind: "finance", dayIdx: 17, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Jan 8, 8:30 am ET: December jobs report (CONFIRMED, bls.gov). November: payrolls −6,000, unemployment 4.0%, average hourly earnings +3.0% y/y (third-party summary); consensus not found. Consumer credit at 3:00 pm ET (CONFIRMED, federalreserve.gov). After the window: CPI Wed Jan 13 and PPI Thu Jan 14 (CONFIRMED, bls.gov); FOMC decision Jan 27 (CONFIRMED, federalreserve.gov). No reaction history or skew was sourced [bls.gov; federalreserve.gov; Admiral Markets]", tickers: "SPY · TLT · IWM · QQQ",
    rec: "WATCH: a second negative payroll print would challenge the January hike and squeeze the bond short; every credit spread on this page is scheduled to close by today." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 22: Mastercard SpendingPulse showed US holiday retail sales +5.7% year on year for Nov 1–Dec 20, above its +5.5% forecast and the best since 2022: online +13.7%, in-store +2.9%, electronics +18.4%, restaurants +6%, apparel +3%, jewellery +1%. Visa's tracker showed +5%. Costco +1.66%, Amazon +1.19% to $272.83, Walmart +1.05%. The figures are preliminary; no final update was found [Mastercard release / Business Wire; investingLive; Yahoo chart data]", tickers: "AMZN · COST · WMT · XRT",
    rec: "BUY Amazon on the mix: online grew almost five times as fast as stores (new bullish play, see Top Option Plays)." },
  { id: "c2", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 22 after the close: KB Home missed and the stock rose anyway. FQ4 EPS $1.07 against $1.21–1.23 expected, revenue $1.54B against $1.56B, net orders −24%, cancellations 25%. Shares fell about 4% after hours, then closed +2.30% on Wednesday and +0.78% on Thursday at $39.90. Lennar, which fell about 8% on its Dec 16 report, sits at $63.16 with RSI 25 [PR Newswire via Morningstar; Benzinga; Finviz; Yahoo chart data]", tickers: "KBH · LEN · ITB",
    rec: "AVOID shorting builders: bad news has stopped pushing the group lower, and ITB options are too thin (about 2.5k contracts a day) for a play." },
  { id: "c3", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 23: Disney +2.11% to $134.94, then +0.99% on Thursday to $136.27, a new high for the move, with Goldman Sachs' target raised to $155 from $143. It is +7.8% in five sessions, 11.9% above its 50-day, RSI 70 [TheStreet Pro; Stocktwits; Yahoo chart data]", tickers: "DIS · CMCSA",
    rec: "HOLD, BUY pullbacks toward $130: extended, and its Jan 15 options failed this report's 10% bid-ask gate at yesterday's check, so no play." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 24: consumer cyclicals with China exposure jumped on the truce. Tapestry +5.79% to $129.87, second-best in the S&P 500 (no confirmed company news); Las Vegas Sands +3.98% to $36.61 and Wynn +2.51%, a bounce from a 12-month low even with Macau gaming revenue down 7% through Dec 13; Generac +6.41% after Piper Sandler said a proposed Energy Department rule is milder than feared. GM +1.17% to $91.67, a 20-day closing high (Goldman names it a favoured auto stock; it joined the Nasdaq-100), Ford +1.27% to $12.75 [investingLive; Trefis; 24/7 Wall St; TIKR; StockTitan; Yahoo chart data]", tickers: "TPR · LVS · WYNN · GNRC · GM · F",
    rec: "HOLD GM, do not chase the casino bounce: GM options average about 13k contracts a day, below this report's liquidity gate." },
  { id: "c5", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 24: Target −1.52% to $157.95, its lowest close in 20 sessions on a day when about 440 S&P 500 stocks rose; no news was reported, as on its 4.6% drop on Dec 21. Goldman Sachs cut it to Sell on Dec 10 (target $138 from $168) and Roth downgraded it, noting tariff refunds are more than a quarter of year-to-date earnings. It is −10.3% in a month; XRT +0.07% [24/7 Wall St; Finviz; ChartMill; Yahoo chart data]", tickers: "TGT · XRT · WMT",
    rec: "WATCH: bearish below $157; a bear put spread would fit, but Target options average about 18k contracts a day, under this report's 20k gate, so there is no play." },
  { id: "c6", ind: "consumer", dayIdx: 11, future: true, impact: 2, dir: "BULLISH", conf: 1,
    basis: "Revisions and read-through: sell-side trackers sit above the ~477–480K consensus (Goldman 510K from September, JPMorgan ~496K raised from ~466K, Deutsche Bank 495K, UBS 485K, Piper Sandler 482.5K cut from 489K) and Q3 beat consensus by 5% [Motley Fool; Drive Tesla Canada; Tesla Newswire]. One signal; no skew or reaction history sourced",
    headline: "Sat Jan 2 (ESTIMATED: Tesla has not confirmed; previews say Jan 2 or Mon Jan 4, and Tesla's IR page could not be read; a weekend release is priced Mon Jan 4): Tesla Q4 production and deliveries. Visible Alpha consensus about 477,000 (Drive Tesla Canada) or 479,600 (Motley Fool, Dec 24); Q4 2025 was 418,227 and Q3 2026 was 486,532 against a 461,974 consensus. More than 483,900 would make 2026 a record year. Rivian has not set a date (Jan 2 last year). TSLA closed Thursday at $393.52 (−0.13%), 2.8% above its 50-day; it delivered its first Cybercab to an outside customer [Motley Fool; Drive Tesla Canada; Tesla Newswire; Leverage Shares; Money Morning; Yahoo chart data]", tickers: "TSLA · RIVN",
    rec: "BUY with defined risk into the report (play carried, re-struck): about 490K+ clears the bar; below about 470K would be sold. IV rank is 0, so call spreads are cheap." },
  { id: "c7", ind: "consumer", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 4 – Tue Jan 5 (ESTIMATED: release dates for GM and Ford were not found): December and Q4 US auto sales. Cox Automotive forecasts a 16.2M annual selling rate (15.7M in November, 16.0M a year ago) and 16.1M units for 2026; J.D. Power / GlobalData also see 16.2M, an average transaction price of $47,828 and incentives of $3,700 per vehicle [Cox Automotive Dec 16 release; J.D. Power]", tickers: "GM · F · KMX",
    rec: "WATCH: GM and Ford are +10% in five sessions, so an in-line 16.2M is priced; no lean without a sourced signal." },
  { id: "c8", ind: "consumer", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5 – Wed Jan 6, before the open: RPM International FQ2 on Tuesday about 6:45 am ET (CONFIRMED, company notice). Wednesday: Conagra Brands FQ2, call 9:30 am ET (CONFIRMED; consensus EPS $0.34 and revenue about $2.92B per Benzinga; average earnings-day move 3.3% over eight quarters), Cal-Maine about 6:00 am ET, UniFirst and MSC Industrial (all CONFIRMED by company notices). Albertsons is listed for Jan 6 on one calendar with no company announcement (ESTIMATED). Conagra closed Thursday at $13.53 (+2.34%) [company notices via Finviz; Benzinga; Stocktwits calendar; Yahoo chart data]", tickers: "CAG · RPM · CALM · ACI · XLP",
    rec: "WATCH: staples are 1.0% under their 50-day as a group; guidance on input costs and volumes matters more than the quarter. No lean without a sourced signal." },
  { id: "c9", ind: "consumer", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 after the close: Constellation Brands FQ3, call Thu Jan 7 at 8:00 am ET (CONFIRMED, company release; two aggregator sites show Jan 5). Consensus EPS $2.72–2.76 and sales $2.18–2.19B against $3.06 and $2.223B a year ago; fiscal-year EPS guidance $11.20–11.90. The stock rose the next day after 5 of its last 8 reports listed by Trefis (moves from −17.1% to +8.5%), short of the 70% needed for a lean. STZ closed Thursday at $133.89, 4.0% under its 50-day, RSI 39 [company release via Finviz; IG; Trefis; Yahoo chart data]", tickers: "STZ · TAP · XLP",
    rec: "WATCH: a low bar after a 12% drop in expected EPS, but options average about 2k contracts a day, far under the gate, so no play; a guidance cut would test the 20-day low at $132.92." },
  { id: "c10", ind: "consumer", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7: Lamb Weston FQ2 about 8:00 am ET with a 9:00 am call, Acuity at 6:00 am ET, Simply Good Foods (call 8:30 am) and Helen of Troy (call 9:00 am) before the open; Greenbrier after the close (all CONFIRMED by company notices). After the window: NRF's Big Show Jan 10–12, the ICR Conference Jan 11–13 and Delta Air Lines on Tue Jan 12 (CONFIRMED). Lamb Weston closed Thursday at $50.11, 5.5% under its 50-day [company notices via Finviz and Yahoo; nrf.com; icrinc.com; news.delta.com; Yahoo chart data]", tickers: "LW · AYI · SMPL · HELE · GBX",
    rec: "WATCH only: mid-cap reports with thin option chains; ICR the following week is where retailers update holiday-quarter guidance." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 1, spot: "$79.67 (last close Thu Dec 24, 1:00 pm ET half session, −0.28%; no pre-market today, markets closed for Christmas) [Yahoo chart data ($79.67) / OptionCharts day range $79.63–79.98; chain parity agrees]", sentiment: "Bearish",
    catalyst: "Breakdown ahead of supply and a hiking Fed: closed below the $79.80 trigger at a 20-session low · $69B 2-year and $70B 5-year auctions Mon Dec 28, $44B 7-year Tue Dec 29 (CONFIRMED, TreasuryDirect) · FOMC minutes Wed Dec 30 2:00 pm ET (CONFIRMED, federalreserve.gov) · ISM manufacturing and JOLTS Tue Jan 5, jobs report Fri Jan 8, CPI Wed Jan 13 (CONFIRMED, bls.gov / ISM); all before the Jan 15 expiry · FOMC decision Jan 27 (CONFIRMED), with a hike about 85% priced (CME FedWatch via Reuters), falls before the Feb 19 expiry · November core PCE 3.4% y/y · monthly distribution: next ex-dividend date expected in the first days of January (EST., not sourced this run) · no earnings",
    iv: "IV ~9.6% ATM (Jan 15; 80P 9.6%, 79P 9.6%, 78.5P 9.7%); ~10.8% (Feb 19; 80P 10.8%, 77P 11.1%) · 30-day IV 9.6%, IVR 13 (one-year range 8.6–16.8%) [OptionCharts] · no earnings; auctions and macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$1.83 (±2.3%, 21 days); to Feb 19 ±$3.37 (56 days)",
    liq: "A — 30d avg ~618k contracts/day (Thu half session 387k, put/call volume 0.26), 20d avg ~34.2M shares/day; OI 136,406 on the Jan 80P, 2,223 on the Jan 78.5P, 50,309 on the Jan 79P, 33,418 on the Feb 80P, 37,585 on the Feb 77P; legs 2.9–8.0% wide ($0.02–0.04) at the Dec 24 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck: $79.89 → $79.67 (−0.28%) since yesterday's edition, working: the put spread and long put are slightly in profit. TLT closed at its lowest in 20 sessions, under the $79.80 trigger, on a day stocks rallied; it is 1.5% under its 50-day ($80.86) and 4.2% under its 200-day ($83.2), RSI 40, with the 10-year at 5.03%, the 30-year at 5.43%, core PCE at 3.4% and $183B of coupons due Monday and Tuesday. Targets $78.50, then $77.11 (the one-year closing low). Risk: November payrolls were negative, so a weak jobs report on Jan 8 or soft ISM could bid bonds hard; Thursday's put/call volume was only 0.26, so calls are being bought; strong auction demand (the 20-year drew 2.80) would stall the move. Invalid on a close above $81 (above the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (longer-dated)", text: "Buy $80P / sell $77P (mids 1.40 − 0.38) · Feb 19 '27 · debit $1.02 · capital ~$102 · max profit ~$198 · BE $78.98 · R:R 1:1.94 · POP ~43% · exit +75–100% (~$1.79–2.04) or at $77 / stop −50% (~$0.51) or a close above $81; close by Feb 9 (10 days to expiry) — the longer, wider version: 56 days gives the trade time through the Jan 27 Fed decision, which it is meant to hold through; replaces yesterday's $82/$83 call credit spread because the $82 call was 11.8% wide at the close and fails the 10% gate" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $80P / sell $78.5P (mids 0.805 − 0.25) · Jan 15 '27 · debit $0.55 · capital ~$55 · max profit ~$95 · BE $79.45 · R:R 1:1.73 · POP ~46% · exit +75–100% (~$0.96–1.10) / stop −50% (~$0.28) or a close above $81; close by Jan 5 (10 days to expiry) — slightly in-the-money long (Δ −0.52, 136k open interest), short leg at $78.50 (0.64σ); breakeven is only $0.22 below spot; small debit, so it is sized in multiples" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $79P (mid 0.38) · Jan 15 '27 · debit $0.38 · capital ~$38 · max profit open-ended (~$78 at the 1σ level $77.84) · BE $78.62 · R:R 1:2.05 at 1σ · POP ~29% · exit +75–100% (~$0.67–0.76) / stop −50% (~$0.19) or a close above $81; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 13; Δ −0.31 with 21 days to expiry and 50k open interest; a small-premium bet that supply and data push TLT toward the $77–78 lows" },
    ] },
  { ticker: "AMZN", name: "Amazon.com", rank: 2, spot: "$274.21 (last close Thu Dec 24, 1:00 pm ET half session, +0.35%; no pre-market today, markets closed for Christmas) [Yahoo chart data ($274.21) / OptionCharts day range $273.04–275.42; news wires show +0.35% to +0.39%]", sentiment: "Bullish",
    catalyst: "Relative strength plus holiday data: a 20-day closing high, +5.7% in five sessions and six straight higher closes · Mastercard SpendingPulse Dec 22: holiday sales +5.7% with online +13.7% against in-store +2.9% · 20-year power agreement for ~1,900 MW from Vistra's Beaver Valley plant (Money Morning) · analysts: Strong Buy consensus from 63 analysts, average target $327.20 [stockanalysis] · macro before expiry: FOMC minutes Dec 30, ISM and JOLTS Jan 5, jobs report Jan 8, CPI Jan 13 (CONFIRMED) · Q4 earnings date n/a (no announcement retrieved; EST. late January or early February, after expiry); cons. EPS n/a · no dividend",
    iv: "IV ~26% ATM (Jan 15; 275C 26.0%, 280C 25.5%, 285C 24.9%, 255P 29.3%, 250P 30.7%) · 30-day IV 26.4%, IVR 10 (one-year range 23.8–50.1%) [OptionCharts] · no earnings before expiry (EST.), implied move n/a · 1σ to Jan 15 ±$17.1 (±6.2%, 21 days)",
    liq: "A — 30d avg ~581k contracts/day (Thu half session 367k, put/call volume 0.44), 20d avg ~40.1M shares/day; OI 8,444 on the 255P, 18,121 on the 250P, 75,203 on the 275C, 27,687 on the 285C, 30,869 on the 280C; legs 2.9–6.3% wide ($0.03–0.20) at the Dec 24 close [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing META (bullish, $730.22 → $736.89, +0.91%, working; closed in profit because +25% in a month with RSI 69 leaves little room, and Amazon offers the same megacap leadership with cheaper options). Amazon has closed higher six sessions running to a 20-day high, 6.4% above its 50-day ($257.70) and 9.3% above its 200-day ($250.89), RSI 64, short interest 1.0% of float, and the holiday data favour online over stores by almost five to one. Options are near their cheapest of the year (IV rank 10). Target $284–285 (the 52-week closing high is $284.02). Risk: it is already +5.7% in a week on half-volume holiday trade; a 5.03% 10-year and a Fed about 85% priced to hike hit long-duration growth first; chip-bill retaliation from China could pull the whole Nasdaq down. Invalid on a close below $257 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $255P / buy $250P (mids 1.435 − 0.965) · Jan 15 '27 · credit $0.47 · capital ~$453 · max profit ~$47 · BE $254.53 · R:R 1:0.10 · POP ~86% · exit +50% (buy back ~$0.23) / stop on a close through $255 or a close below $257; close by Jan 8 (7 days to expiry) — income tier: short strike 1.12σ below spot (Δ −0.14) and just under the 50-day ($257.70); profits if AMZN simply stays above $255" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $275C / sell $285C (mids 7.00 − 2.965) · Jan 15 '27 · debit $4.04 · capital ~$404 · max profit ~$596 · BE $279.04 · R:R 1:1.48 · POP ~38% · exit +75–100% (~$7.07–8.08) or at $285 / stop −50% (~$2.02) or a close below $257; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.51, 75k open interest), short leg at $285 (0.63σ), just above the 52-week closing high of $284.02; R:R near 1:1.5" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $280C (mid 4.70) · Jan 15 '27 · debit $4.70 · capital ~$470 · max profit open-ended (~$661 at the 1σ level $291.31) · BE $284.70 · R:R 1:1.41 at 1σ · POP ~26% · exit +75–100% (~$8.22–9.40) / stop −50% (~$2.35) or a close below $257; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 10; Δ 0.40 with 21 days to expiry and 31k open interest; needs a breakout through the $284 high" },
    ] },
  { ticker: "TSLA", name: "Tesla", rank: 3, spot: "$393.52 (last close Thu Dec 24, 1:00 pm ET half session, −0.13%; no pre-market today, markets closed for Christmas) [Yahoo chart data ($393.52) / OptionCharts day range $391.56–399.36; a news wire shows −0.11%]", sentiment: "Bullish",
    catalyst: "Q4 production and deliveries ~Sat Jan 2 (EST.: Tesla has not confirmed; Jan 2 or Mon Jan 4; a weekend release is priced Jan 4) · Visible Alpha consensus ~477K–479.6K against sell-side trackers of 482.5K–510K (Goldman 510K from September, JPMorgan ~496K raised from ~466K, Deutsche Bank 495K, UBS 485K, Piper Sandler 482.5K); Q3 2026 was 486,532 against a 461,974 consensus; Q4 2025 was 418,227 · first Cybercab delivered to an outside customer (Money Morning) · analysts: Buy consensus from 47 analysts, average target $407.37 [stockanalysis] · Q4 earnings Jan 27 AMC (EST., per earlier editions; not re-sourced), after expiry; cons. EPS n/a · macro before expiry: FOMC minutes Dec 30, jobs report Jan 8, CPI Jan 13 · no dividend",
    iv: "IV ~34.9% ATM (Jan 15; 395C 34.9%, 410C 34.0%, 420C 33.6%, 360P 38.3%, 350P 39.6%) · 30-day IV 36.3%, IVR 0 (the lowest reading of the past year; range 36.3–63.4%) [OptionCharts] · deliveries are the binary before expiry; implied move for the report n/a, historical reaction not sourced · 1σ to Jan 15 ±$32.9 (±8.4%, 21 days)",
    liq: "A — 30d avg ~1.64M contracts/day (Thu half session 1.14M, put/call volume 0.48), 20d avg ~33.8M shares/day; OI 17,167 on the 360P, 19,431 on the 350P, 3,712 on the 395C, 15,903 on the 420C, 10,271 on the 410C; legs 1.9–5.0% wide ($0.09–0.35) at the Dec 24 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck: $394.02 → $393.52 (−0.13%) since yesterday's edition, flat; all three ideas sit near entry value less one day of time decay. The catalyst is unchanged and a week closer: deliveries are due around Jan 2 with the sell-side trackers retrieved this run above the ~477–480K consensus (JPMorgan raised its figure to ~496K), Q3 beat by 5%, and options are at their cheapest of the past year (IV rank 0). The stock is +4.7% in five sessions, 2.8% above its 50-day ($382.97) and 3.9% above its 200-day ($378.92), RSI 55, short interest 2.0% of float. Target $420–425 (the 20-day closing high is $424.76). Risk: the lean rests on one signal; Piper cut its estimate and Goldman's 510K dates from September; Q4 2025 deliveries missed; forward P/E is 184 and the average analyst target is only 3.5% above spot; it failed to hold $399 on Thursday. Invalid on a close below $378 (under both moving averages). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $360P / buy $350P (mids 3.10 − 1.905) · Jan 15 '27 · credit $1.19 · capital ~$881 · max profit ~$119 · BE $358.81 · R:R 1:0.14 · POP ~85% · exit +50% (buy back ~$0.59) / stop on a close through $360 or a close below $378; close by Jan 8 (7 days to expiry) — income tier: short strike 1.02σ below spot (Δ −0.15) and $19 under the 200-day; it is held through the deliveries report by design, so it loses if a miss drives TSLA more than 8.5% lower" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $395C / sell $420C (mids 13.125 − 4.275) · Jan 15 '27 · debit $8.85 · capital ~$885 · max profit ~$1,615 · BE $403.85 · R:R 1:1.82 · POP ~36% · exit +75–100% (~$15.49–17.70) or at $420 / stop −50% (~$4.42) or a close below $378; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.51), short leg at $420 (0.80σ, 15.9k open interest), just under the 20-day closing high ($424.76); expires 13 days after the expected report; R:R above 1:1.8" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $410C (mid 6.975) · Jan 15 '27 · debit $6.97 · capital ~$697 · max profit open-ended (~$949 at the 1σ level $426.46) · BE $416.97 · R:R 1:1.36 at 1σ · POP ~23% · exit +75–100% (~$12.20–13.94) / stop −50% (~$3.48) or a close below $378; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 0; Δ 0.34 with 21 days to expiry and 10.3k open interest; needs a clear beat and a push through $417" },
    ] },
  { ticker: "INTC", name: "Intel", rank: 4, spot: "$57.07 (last close Thu Dec 24, 1:00 pm ET half session, −1.60%; no pre-market today, markets closed for Christmas) [Yahoo chart data ($57.07) / OptionCharts day range $56.57–58.14; a market wrap confirms −1.60%]", sentiment: "Bearish",
    catalyst: "Chip export bill: President Trump told NBC on Dec 24 he will sign it (Al Jazeera, StockTitan); deadline ~Fri Jan 1 (EST., stockanalysis), first priced Mon Jan 4; Polymarket veto odds ~8% · China's embassy threatened 'resolute countermeasures' and Beijing is reportedly weighing rare-earth curbs · semiconductors −4.4% on the week while the S&P 500 gained 1.8%; Intel fell 1.60% on the broadest up day of the year · CES: Intel event Tue Jan 5 3:00 pm PT (EST., secondary schedules), before expiry · Q4 earnings date n/a (not sourced; EST. late January, after expiry); cons. EPS n/a · analysts: Hold consensus from 48 analysts, average target $86.81 [stockanalysis] · macro before expiry: jobs report Jan 8, CPI Jan 13 · no dividend",
    iv: "IV ~58.5% ATM (Jan 15; 60P 57.7%, 55P 59.1%, 52P 60.3%, 65C 58.5%, 67.5C 59.0%) · 30-day IV 62.1%, IVR 27 (one-year range 47.3–102.2%) [OptionCharts] · no earnings before expiry (EST.); the bill and CES are the binaries, implied move n/a · 1σ to Jan 15 ±$8.01 (±14.0%, 21 days)",
    liq: "A — 30d avg ~493k contracts/day (Thu half session 297k, put/call volume 0.41), 20d avg ~92.4M shares/day; OI 50,091 on the 65C, 17,610 on the 67.5C, 31,590 on the 60P, 665 on the 52P, 32,944 on the 55P; legs 4.1–8.7% wide ($0.04–0.20) at the Dec 24 close [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing IWM (bearish index hedge, $266.77 → $268.07, +0.49%, against; closed at a small loss because the S&P 500 reclaimed its 50- and 200-day averages on record breadth, which weakens a broad hedge, while the weakness has narrowed to chips). Intel is the liquid way to express that: SMH itself was 12–30% wide on most Jan 15 strikes at Thursday's close and fails the gate. Intel is 12.0% under its 50-day ($64.89) and 35.7% under its 200-day ($88.81), RSI 46, stalled at $59.20 on Dec 21, under its $63.06 20-day closing high, and fell on a day about 440 S&P 500 stocks rose, with the President now saying he will sign the bill. Targets $52, then $51.32 (the 20-day closing low). Risk: the signing may be priced (Nvidia rose on the news); a CES launch on Jan 5 or a bargain-hunting bounce could squeeze a stock that analysts target 52% higher on average; Thursday's put/call volume was 0.41, so call buyers were active; IV near 59% makes puts expensive in absolute terms. Invalid on a close above $65 (the 50-day). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $65C / buy $67.5C (mids 0.885 − 0.56) · Jan 15 '27 · credit $0.32 · capital ~$218 · max profit ~$32 · BE $65.32 · R:R 1:0.15 · POP ~79% · exit +50% (buy back ~$0.16) / stop on a close through $65 (the short strike and the invalidation level); close by Jan 8 (7 days to expiry) — income tier: short strike 0.99σ above spot (Δ 0.21, 50k open interest), right at the 50-day ($64.89); harvests the 59% implied volatility and profits if INTC simply stays below $65" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $60P / sell $52P (mids 4.90 − 1.265) · Jan 15 '27 · debit $3.64 · capital ~$364 · max profit ~$436 · BE $56.36 · R:R 1:1.20 · POP ~49% · exit +75–100% (~$6.37–7.28) or at $52 / stop −50% (~$1.82) or a close above $65; close by Jan 5 (10 days to expiry) — in-the-money long (Δ −0.61, 31.6k open interest) cuts the vega of a 59% IV; short leg at $52 (0.63σ), just above the 20-day closing low ($51.32); breakeven is $0.71 below spot; exits before the CES event" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $55P (mid 2.26) · Jan 15 '27 · debit $2.26 · capital ~$226 · max profit open-ended (~$368 at the 1σ level $49.06) · BE $52.74 · R:R 1:1.63 at 1σ · POP ~31% · exit +75–100% (~$3.95–4.52) / stop −50% (~$1.13) or a close above $65; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 27, under 40; Δ −0.37 with 21 days to expiry and 33k open interest; pays if the signing and Chinese countermeasures send chips back to the Dec 22 lows" },
    ] },
  { ticker: "USO", name: "United States Oil Fund", rank: 5, spot: "$136.02 (last close Thu Dec 24, 1:00 pm ET half session, −1.05%; no pre-market today, markets closed for Christmas) [Yahoo chart data ($136.02) / OptionCharts day range $135.56–137.40; chain parity agrees]", sentiment: "Bearish",
    catalyst: "Failed breakout in crude, two lower closes since: WTI $84.34 on Dec 22 → $81.29 on Dec 23 (−3.62%) → ~$80.93 on Dec 24 (settlement not found) after President Trump ruled out immediate action on Iran · inventories: an unexpected crude build, the sixth in seven weeks (Rigzone) · Hormuz flows near pre-war levels per Vortexa despite two tankers hit near Oman · next EIA reports Wed Dec 30 and Wed Jan 6, 10:30 am ET (CONFIRMED, eia.gov) · OPEC+: no January meeting date found; 2027 baselines deferred to Jun 6, 2027 (single source) · no earnings, no dividend",
    iv: "IV ~31% ATM (Jan 15; 136P 31.0%, 134P 31.2%, 130P 32.3%, 147C 32.8%, 149C 33.5%) · 30-day IV 32.4%, IVR 5 (one-year range 27.1–128.2%) [OptionCharts] · no earnings; Gulf headlines and weekly inventories are the binaries, implied move n/a · 1σ to Jan 15 ±$10.1 (±7.4%, 21 days)",
    liq: "A — 30d avg ~98k contracts/day (Thu half session 59k, put/call volume 0.48), 20d avg ~2.4M shares/day (Thu half session 1.4M); OI 1,330 on the 147C, 521 on the 149C, 571 on the 136P, 3,151 on the 130P, 842 on the 134P; legs 5.0–9.8% wide ($0.08–0.20) at the Dec 24 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck: $137.47 → $136.02 (−1.05%) since yesterday's edition, working: the put spread and long put are in profit and the call credit spread has gained. Crude has not held a rally since Tuesday's spike failed: USO is 6.5% under its 50-day ($145.54) and now only 0.7% above its 200-day ($135.02), RSI 47, with inventories building and physical flows through Hormuz close to normal. Puts are cheap (IV rank 5). Targets $130, then $127.39 (the 20-day closing low). Risk: tankers are still being hit and one escalation headline added $3 to crude on Dec 22; energy shares are diverging upward (XLE +5.8% in five sessions against 0.0% for USO), which often leads the commodity; the 200-day is first support, and thin holiday trade exaggerates moves both ways. Open interest on these strikes is the thinnest on this page (521–3,151), so use limit orders at mid. Invalid on a close above $146 (above the 50-day and the 20-day closing high of $145.46). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $147C / buy $149C (mids 1.05 − 0.82) · Jan 15 '27 · credit $0.23 · capital ~$177 · max profit ~$23 · BE $147.23 · R:R 1:0.13 · POP ~82% · exit +50% (buy back ~$0.12) / stop on a close through $147 or a close above $146; close by Jan 8 (7 days to expiry) — income tier: short strike 1.09σ above spot (Δ 0.18), above the 50-day and the 20-day closing high; a $2-wide spread with a small credit, sized in multiples; the $150 call would make a wider spread but was 11% wide and fails the gate" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $136P / sell $130P (mids 4.00 − 1.79) · Jan 15 '27 · debit $2.21 · capital ~$221 · max profit ~$379 · BE $133.79 · R:R 1:1.71 · POP ~43% · exit +75–100% (~$3.87–4.42) or at $130 / stop −50% (~$1.10) or a close above $146; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.48), short leg at $130 (0.60σ, 3.2k open interest), above the 20-day closing low ($127.39) so the target is realistic; R:R near 1:1.7" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $134P (mid 3.10) · Jan 15 '27 · debit $3.10 · capital ~$310 · max profit open-ended (~$499 at the 1σ level $125.91) · BE $130.90 · R:R 1:1.61 at 1σ · POP ~32% · exit +75–100% (~$5.42–6.20) / stop −50% (~$1.55) or a close above $146; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 5; Δ −0.40 with 21 days to expiry; pays if crude follows through below the 200-day, loses only the premium on a new Gulf spike" },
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
// today line sits on the boundary between Dec 25 and Dec 26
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Friday, Dec 25 2026 — Week-ahead edition (NYSE closed for Christmas), built ~2–3 am ET; stock and option quotes = Thu Dec 24 1:00 pm ET half-session close (S&amp;P 500 +0.71% to 7,430.93); no pre-market today, so no premium is re-estimated; regime NEUTRAL</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 25)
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
