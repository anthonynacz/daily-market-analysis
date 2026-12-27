import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Sunday, December 27, 2026 — Week-ahead edition (markets closed), built ~2–4 am ET.
 * Closes, volume, moving averages and RSI computed from one year of Yahoo daily closes (Thu Dec 24, 1:00 pm ET half-session close), cross-checked
 * against OptionCharts. Option bid/ask, open interest, IV and delta from the OptionCharts chain (Jan 15 '27 and Feb 19 '27, Dec 24 close).
 * 1σ and POP use 19 days (Dec 27 → Jan 15) and 54 days (→ Feb 19). No pre-market today: premiums are Thursday's closing mids. Re-check at Monday's open.
 * Regime: NEUTRAL (S&P 500 7,430.93, 0.3% above its 50-day and 0.5% above its 200-day on record breadth; VIX 14.82 vs VIX3M 18.71;
 * 10-year 5.03%, 2s10s about +17 bp, dollar index 106.06; January Fed hike ~85% priced; Russell 2000 4.2% under its 200-day; semiconductors −4.3% in five sessions).
 * Window: last 3 days (Dec 24) → coming 2 weeks (Jan 10).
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

// 18-day axis: Dec 24 .. Jan 10 (last 3 days → coming 2 weeks). Today = index 3 (Dec 27).
const DAYS = [
  { idx: 0, date: "Dec 24", dow: "Thu" },
  { idx: 1, date: "Dec 25", dow: "Fri" },
  { idx: 2, date: "Dec 26", dow: "Sat" },
  { idx: 3, date: "Dec 27", dow: "Sun" }, // TODAY
  { idx: 4, date: "Dec 28", dow: "Mon" },
  { idx: 5, date: "Dec 29", dow: "Tue" },
  { idx: 6, date: "Dec 30", dow: "Wed" },
  { idx: 7, date: "Dec 31", dow: "Thu" },
  { idx: 8, date: "Jan 1", dow: "Fri" },
  { idx: 9, date: "Jan 2", dow: "Sat" },
  { idx: 10, date: "Jan 3", dow: "Sun" },
  { idx: 11, date: "Jan 4", dow: "Mon" },
  { idx: 12, date: "Jan 5", dow: "Tue" },
  { idx: 13, date: "Jan 6", dow: "Wed" },
  { idx: 14, date: "Jan 7", dow: "Thu" },
  { idx: 15, date: "Jan 8", dow: "Fri" },
  { idx: 16, date: "Jan 9", dow: "Sat" },
  { idx: 17, date: "Jan 10", dow: "Sun" },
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
    headline: "Thu Dec 24: President Trump told NBC News he will sign the Export Controls Modernization Act ('I'm not going to do a veto'). The PHLX Semiconductor index went from −0.2% to a close of −0.90% at 9,743.25 while 438 S&P 500 stocks rose. Teradyne −2.7%, Marvell −2.4%, Intel −1.60% to $57.07, Micron −1.41%, AMD −1.34% to $481.10, SMH −0.67% to $448.65; Nvidia bucked it at +0.72% to $141.83. SMH is −4.2% in five sessions, 5.9% under its 50-day [Kalshi News; TheStreet Pro; Swingfolio; Yahoo chart data]", tickers: "SMH · INTC · AMD · MU · NVDA",
    rec: "SELL rallies in lagging chip names: the group fell on the broadest up day of the year. The bearish Intel play is carried and re-structured (see Top Option Plays)." },
  { id: "t2", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 24: megacap platforms led the half session. Microsoft +1.40% to $466.63, Alphabet +1.21% to $292.91, Apple +0.95% to $345.67, Meta +0.91% to $736.89, Amazon +0.35% to $274.21, Oracle +1.88%, Netflix +1.30% to $65.59 (a 20-day closing high). The five largest tech stocks gave about 27 of the index's 71 basis points. Anthropic closed at a record $157.05 (+2.71%) [Swingfolio; TradingView; Yahoo chart data]", tickers: "MSFT · GOOGL · AAPL · META · AMZN · NFLX · ANT",
    rec: "HOLD winners; BUY Amazon with defined risk (play carried): it has the cheapest options of the group (IV rank 10). Meta is +25% in a month with RSI 69, so do not chase it." },
  { id: "t3", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Thu Dec 24: Salesforce rose 1.87% to $156.67, the biggest Dow gainer, with no company news, one day after a $153.80 close that was its lowest in 20 sessions. The damage came earlier: KeyBanc cut it to Underweight on Dec 16 with a Street-low $145 target, and Wells Fargo cut its target to $170 from $200 on Dec 18. Consensus EPS for the January quarter has dropped to $3.43 from $3.56 in 30 days, with 36 cuts against one increase. The stock is −18.9% in a month [Archyde; 24/7 Wall St; Benzinga via search; Yahoo Finance estimates; Yahoo chart data]", tickers: "CRM · NOW · WDAY · ADBE",
    rec: "SELL the bounce: a bear put spread fits while CRM stays below $165 (new play, see Top Option Plays)." },
  { id: "t4", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 25 (US markets closed): China's Commerce Ministry said it 'firmly opposes' the US chip export act and will take countermeasures. Its Dec 22 statement made a response conditional on Washington going ahead; this one drops the condition. It named no measure, company or date. No market reaction yet; Monday is the first session to price it [Trend and Ticker; ANI; Gizmodo]", tickers: "SMH · NVDA · MP · FXI",
    rec: "WATCH Monday's open: a named rare-earth or company-specific measure would hit chip equipment first. MP Materials is already +25% in five sessions." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 1, dir: "MIXED",
    headline: "Sat Dec 26: Intel is on course for its worst quarter since at least 1980, −52.5% from $120.23 at the end of September, according to 24/7 Wall St. Drivers: Q4 guidance of $0.25 EPS against $0.43 expected, a PC slowdown the CFO expects to last through at least the first half of 2027, and foundry losses. Separately, ByteDance, Alibaba and Tencent reportedly committed to $16–22B of Intel AI chips, but no firm orders exist and the export act caps China shipments at half of US sales. Markets were closed [24/7 Wall St; The Inference]", tickers: "INTC",
    rec: "SELL rallies below $65: China is more than 20% of Intel's revenue and the new AI orders depend on licences." },
  { id: "t6", ind: "tech", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30 – Thu Dec 31: most likely signing window after this weekend. Polymarket's timing market showed 41% for Dec 25–28, 38% for Dec 29–31 and 15% for not signed by Jan 8; Kalshi had 97% for a signature and 1% for a veto on Dec 24. No signing had been reported as of Dec 26 (ESTIMATED timing; prices moved fast and snapshots differ) [Polymarket and Kalshi via search; Kalshi News; Trend and Ticker]", tickers: "SMH · NVDA · AMAT · INTC",
    rec: "WATCH: the signature itself is priced; Beijing's reply is not. The lean is carried on the Jan 1 deadline entry so it is scored once." },
  { id: "t7", ind: "tech", dayIdx: 8, future: true, impact: 3, dir: "BEARISH", conf: 1,
    basis: "Market-implied odds: Kalshi 97% signs / 1% veto on Dec 24 [Kalshi News], and China's Dec 25 statement drops the 'if' on countermeasures [Trend and Ticker]; signing → countermeasures → SMH down. Single-outcome binary, capped at low confidence; SMH is already −4.2% in five sessions",
    headline: "Fri Jan 1 (markets closed; ESTIMATED deadline; one newsletter says 'end of January'): last day for the President to act on the Export Controls Modernization Act (S. 6088), passed by the Senate unanimously and the House 331–0. He has said he will sign. If it goes to the deadline, the first priced session is Mon Jan 4 [Trend and Ticker; Kalshi News; Strategitz]", tickers: "SMH · AMAT · LRCX · KLAC · INTC · NVDA",
    rec: "WATCH: signature plus a named Chinese measure → SMH retests its Dec 22 close ($443.85); a surprise veto → sharp relief rally. A signing may already be largely priced, hence low confidence." },
  { id: "t8", ind: "tech", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5, 3:00 pm PT / 6:00 pm ET: Intel's Global Flagship Event at CES 2027 (CONFIRMED, Intel media alert reported by VideoCardz and Guru3D). Intel has said it will share more on its Nova Lake processors; reports conflict on whether the chips launch there. AMD is listed for 10:00 am PT the same day (ESTIMATED, secondary schedules); Waymo keynotes at 6:30 pm PT (CONFIRMED, ces.tech) [ces.tech; VideoCardz; Guru3D; Tom's Hardware]", tickers: "INTC · AMD · GOOGL",
    rec: "WATCH: a launch headline is the main squeeze risk to the bearish Intel play, so all three of its ideas close before the event." },
  { id: "t9", ind: "tech", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: up to 303M more Anthropic shares become eligible for sale under the IPO lock-up schedule; about 353M follow on Jan 19 and again on Feb 2 (dates from secondary reports citing the prospectus). The stock rose the day of the first release on Dec 15, a single observation, so no lean is set. ANT closed Thursday at a record $157.05, RSI 71 [Yahoo Finance; FinanceFeeds; Yahoo chart data]", tickers: "ANT",
    rec: "WATCH: new supply meets a record price and a +92% month; stand aside into the date." },
  { id: "t10", ind: "tech", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: CES 2027 opens (Jan 6–9, CONFIRMED). CTA State of the Industry at 8:30 am PT, the CES Foundry keynote with Qualcomm's CEO at 10:40 am PT, Lenovo at the Sphere at 5:00 pm PT; Take-Two follows Thu Jan 7 at 10:00 am PT. Nvidia has sessions but no Jensen Huang keynote on the official list [ces.tech; secondary CES schedules]", tickers: "QCOM · NVDA · AMD · TTWO",
    rec: "WATCH only: without an Nvidia keynote this is a lighter catalyst than in past years." },
  { id: "t11", ind: "tech", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7: TD Synnex FQ4 before the open, call 9:00 am ET (CONFIRMED, company release); consensus EPS $6.01 on revenue of $22.25B against $3.83 a year ago, two increases and no cuts in 30 days but the average moved only $0.02, too little for a lean. Applied Digital reports after the close (listed by two calendars) [Business Wire; NextEarningsDate; Yahoo Finance estimates]", tickers: "SNX · APLD",
    rec: "WATCH: TD Synnex is a read on IT spending two weeks before the large-cap reports." },
  { id: "t12", ind: "tech", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7 – Fri Jan 8 (ESTIMATED from last year's Jan 8 release; no 2027 date found): Samsung Electronics' preliminary Q4 results, the first hard read on memory pricing since Micron. Micron is −11.6% in five sessions to $760.19, 2.1% under its 50-day [Newsquawk; Samsung newsroom; Yahoo chart data]", tickers: "MU · SMH",
    rec: "WATCH: a miss would extend the memory sell-off; a beat would be the first good news for the group in two weeks." },
  { id: "e1", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 24 settlements: WTI $80.93 (−0.44%), Brent $90.80 (+0.17%), about flat for the week despite repeated tanker attacks. President Trump said there was no 'immediate plan' for new action on Iran, and Hormuz flows averaged 11.9M barrels a day, about 70% of pre-war levels (Kpler). USO −1.05% to $136.02, 6.5% under its 50-day. This corrects the last edition, which had not found the settlements [The National; Strategitz; Yahoo chart data]", tickers: "USO · XLE · XOM",
    rec: "HOLD: crude ignored bad news all week, which was the case for the bearish USO play; the weekend changed the risk (see Dec 26)." },
  { id: "e2", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 24: oil equities kept rising while crude did not. XLE +0.88% to $62.08, +5.8% in five sessions against 0.0% for USO; Exxon +0.62% to $160.16, Chevron +0.59% to $209.73, ConocoPhillips +0.64%. All three majors are still 1.6–3.5% under their 50-day averages [Yahoo chart data]", tickers: "XLE · XOM · CVX · COP",
    rec: "WATCH Exxon above $166 (its 50-day) for a trend change; not a play yet because it needs crude to follow." },
  { id: "e3", ind: "energy", dayIdx: 0, future: false, impact: 1, dir: "BEARISH",
    headline: "Thu Dec 24: US natural gas for January −2.79% as mild weather and storage 227 Bcf above the five-year average outweighed a 101 Bcf draw; European TTF fell 4% on the day and 11% on the week [Strategitz; Morgan Downey commodity news]", tickers: "UNG · EQT · LNG",
    rec: "AVOID: weather-driven, and no option chain was checked for a play." },
  { id: "e4", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Fri Dec 25 – Sat Dec 26: Iran's navy and Revolutionary Guards said five oil tankers caught fire after hitting mines in and around the Strait of Hormuz, following similar claims on Dec 24. None is independently confirmed, and the US has rejected earlier mine claims (Treasury Secretary Bessent called them 'false'). No new US strike on Iran was found. Oil has not traded since; the first reaction comes when futures reopen Sunday evening [Xinhua; Gulf News; Iran International; search of Dec 26–27 coverage]", tickers: "USO · XLE · XOM · CVX",
    rec: "SELL or hedge short-crude positions at Monday's open: the bearish USO play is closed in this edition because the gap risk now outweighs the edge." },
  { id: "e5", ind: "energy", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 10:30 am ET: EIA weekly petroleum status report (standard Wednesday schedule; eia.gov lists no holiday shift). The prior week showed a surprise 828,000-barrel build to 423.3M against an expected draw of about 0.8M. API's figures are expected Tue Dec 29 (ESTIMATED). USO rose on 6 of the last 10 Wednesdays, so there is no lean [eia.gov; Engine; RTTNews; Yahoo chart data]", tickers: "USO · XLE · UNG",
    rec: "WATCH: another build with tankers burning would show how well supplied the market is; a large draw would add to a weekend spike." },
  { id: "e6", ind: "energy", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): OPEC+ output targets roll into Q1 2027 unchanged. The seven core producers set no January level at their Nov 29 meeting, 2027 baselines are deferred to Jun 6 'or earlier', and no January meeting has been announced [Quantum Commodity Intelligence; Mugglehead; Oil & Gas Middle East]", tickers: "USO · XLE · XOM",
    rec: "HOLD: no scheduled supply decision in the window, so crude trades on Gulf headlines and weekly inventories." },
  { id: "e7", ind: "energy", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6, 10:30 am ET: EIA weekly petroleum status report, the last of 2026's inventory weeks (standard Wednesday schedule) [eia.gov]", tickers: "USO · XLE · UNG",
    rec: "WATCH: confirms or reverses the year-end inventory trend; no position needed ahead of it." },
  { id: "h1", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 24: health care rose with the market. XLV +0.96% to $181.48, 0.3% under its 50-day; Eli Lilly +1.55% to $1,349.81, UnitedHealth +1.17% to $350.35, Gilead +0.84% to $163.33 (+5.7% in five sessions after its Dec 22 CAR-T approval); Moderna −0.50%. The sector is −1.8% in a month against +3.0% for SPY [Kalkine; Yahoo Finance; Yahoo chart data]", tickers: "XLV · LLY · UNH · GILD · MRNA",
    rec: "HOLD: XLV options average about 27k contracts a day but no near-the-money strike passed the spread test, so there is no play." },
  { id: "h2", ind: "health", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30: FDA goal date for Cogent Biosciences' bezuclastinib in non-advanced systemic mastocytosis. Cogent expects a delay: the FDA is requiring a REMS safety programme over liver risk, and no new date has been set. COGT closed Thursday at $26.74, 12% under its 50-day [Cogent 8-K; HCPLive; OncLive; Yahoo chart data]", tickers: "COGT",
    rec: "WATCH: an extension notice is the likely outcome; no position on a single-outcome binary." },
  { id: "h3", ind: "health", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): Medicare's negotiated prices for 15 more drugs take effect (CONFIRMED, CMS), including Ozempic and Wegovy at $274 a month, against a $245 price in the administration's separate deal with Novo Nordisk and Lilly that is expected to supersede it [KFF; NBC News; NCPA]", tickers: "NVO · LLY · GSK · PFE",
    rec: "HOLD: the prices have been public for more than a year; Jan 1 is not new information." },
  { id: "h4", ind: "health", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 8 and the weekend: pre-announcement season ahead of the J.P. Morgan Healthcare Conference, Jan 11–14 in San Francisco (CONFIRMED by several presenters; Gilead speaks Mon Jan 11). Deals, immunology and China licensing are the expected themes [Business Wire; Axios Pro; LOTTE Biologics release]", tickers: "XBI · XLV · GILD",
    rec: "WATCH: revenue pre-announcements and deals cluster around the Monday; XBI is 1.7% above its 50-day." },
  { id: "h5", ind: "health", dayIdx: 17, future: true, impact: 1, dir: "MIXED",
    headline: "Sun Jan 10: FDA goal date for Roche's Enspryng in MOG antibody disease (CONFIRMED on a third-party calendar only). Next after the window: Dyne's Duchenne therapy Jan 21, Insmed's Arikayce Jan 28, Praxis's ulixacaltamide Jan 29 [pdufa.bio]", tickers: "RHHBY · DYN · INSM · PRAX",
    rec: "WATCH only: immaterial for Roche; Dyne, Insmed and Praxis are the binaries that matter later in January." },
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 24 (1:00 pm close): S&P 500 +0.71% to 7,430.93, its highest close since Nov 13; Dow +0.86% to 50,539.15; Nasdaq Composite +0.63% to 25,187.15; Russell 2000 +0.47% to 2,701.40; VIX 14.82, its lowest close since Sep 22. 438–444 index members rose, the most this year, and more than 300 stocks have gained seven days running, a record back to 1996. All 11 sectors rose after the US and China extended their trade truce to July 10, 2027 [TheStreet Pro; Strategitz; Swingfolio; Reuters via search; Yahoo chart data]", tickers: "SPY · DIA · QQQ · IWM",
    rec: "HOLD: regime NEUTRAL. The index is only 0.3% above its 50-day (7,406) and 0.5% above its 200-day (7,391), in holiday volume." },
  { id: "f2", ind: "finance", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 24: long bonds closed at a 20-session low. TLT −0.28% to $79.67; 2-year 4.86%, 10-year 5.03%, 30-year 5.43%, so the 2s10s spread is about +17 bp. CME FedWatch put a January hike at 85–86% on Dec 23–25 after core inflation reached a three-year high [Strategitz; Cointribune; Matrix News; Yahoo Finance; Yahoo chart data]", tickers: "TLT · IEF · SHY",
    rec: "SELL rallies in TLT: the bearish play is carried; a bear put spread fits below $81." },
  { id: "f3", ind: "finance", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 24: bitcoin's squeeze lifted crypto stocks: Strategy +7.31% to $65.90, IBIT +5.36% to $28.10, Coinbase +3.55% to $101.72, Galaxy +8.9%. Reports credit about $119M of short liquidations rather than ETF inflows. About $9.5B of Deribit options then expired on Dec 25; bitcoin trades near $49,300 on Sunday morning, far below the ~$60,000 'max pain' level [Swingfolio; investingLive; Spaziocrypto; Yahoo chart data]", tickers: "IBIT · MSTR · COIN",
    rec: "WATCH, do not chase: IBIT is still 23% under its 50-day." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Sat Dec 26: regional banks have hit their weakest level against the S&P 500 since KRE launched in 2006 (set Dec 21, per 24/7 Wall St). KRE closed Thursday at $61.54 (+0.87%), −11.8% in a month, 10.3% under its 50-day, RSI 30; it needs a Dec 31 close above about $61.86 to avoid its worst month since March 2023. A flat curve and further hikes squeeze margins, although bank earnings and loans grew in Q3. Markets were closed [24/7 Wall St; Gator Capital; Yahoo chart data]", tickers: "KRE · KBE · XLF",
    rec: "WATCH: bearish below $60; no play because none of its Jan 15 strikes passed the bid-ask test at Thursday's close." },
  { id: "f5", ind: "finance", dayIdx: 4, future: true, impact: 1, dir: "BULLISH", conf: 1,
    basis: "Historical reaction: SPY rose on the first session after Christmas in 6 of the last 8 years (+5.05%, +0.53%, +0.86%, +1.42%, −0.39%, +0.42%, +0.01%, −0.01%) [Yahoo chart data]. One signal only; the last two were flat and the recent run-up raises the bar",
    headline: "Mon Dec 28: first session after Christmas, inside the 'Santa Claus rally' window (Dec 24–Jan 5; up in 58 of 76 seasons since 1950, but down in each of the last three). Wholesale inventories for November (preliminary) at 8:30 am ET and the Dallas Fed index at 10:30 am ET. Monday also prices three days of Gulf and China headlines [CNBC; Yahoo Finance; Inc.; Yahoo chart data]", tickers: "SPY · QQQ · IWM",
    rec: "HOLD: a weak seasonal lean, not a reason to add risk after +2.9% in five sessions; a weekend oil spike would override it." },
  { id: "f6", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 28: Treasury auctions $69B of 2-year notes at 11:30 am ET and $70B of 5-year notes at 1:00 pm ET, plus $177B of 13- and 26-week bills (sizes CONFIRMED by two sources; one wire puts the 2-year at 1:00 pm). TLT rose on the first session after Christmas in 4 of the last 8 years, so there is no bond lean [Newsquawk; Crowdfunded Wealth; Yahoo chart data]", tickers: "TLT · SHY · IEF",
    rec: "WATCH the tails: $139B of notes in one thin session is the first test for the bearish TLT play, and strong demand is its main near-term risk." },
  { id: "f7", ind: "finance", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 29: Treasury auctions $44B of 7-year notes (CONFIRMED). FHFA and S&P Case-Shiller home prices for October at 9:00 am ET. All three note issues settle Dec 31 [Newsquawk; Crowdfunded Wealth; CNBC]", tickers: "TLT · IEF · ITB",
    rec: "WATCH: the last note supply of the year; homebuilders (ITB −11.5% in a month) need lower yields, not better price data." },
  { id: "f8", ind: "finance", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 30, 2:00 pm ET: minutes of the Dec 8–9 FOMC meeting, which raised rates to 4.00–4.25% (CONFIRMED, federalreserve.gov). Chicago PMI at 9:45 am ET. No lean: TLT and SPY each rose on only 4 of the last 8 minutes days (TLT −0.24% to +1.67%) [federalreserve.gov; CNBC; Yahoo chart data]", tickers: "TLT · SPY · IWM · KRE",
    rec: "WATCH: minutes that treat a January hike as the base case press TLT lower; any talk of pausing would squeeze the bond short." },
  { id: "f9", ind: "finance", dayIdx: 7, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 31: last session of 2026. Weekly jobless claims at 8:30 am ET (prior 181,000). Markets are closed Fri Jan 1 (CONFIRMED, NYSE). SPY fell on the year's last session in each of the last 5 years but in only 5 of the last 8, short of the 70% needed for a lean [CNBC; nyse.com; Yahoo chart data]", tickers: "SPY · TLT",
    rec: "HOLD: year-end flows are noise; do not open credit spreads in the final hour." },
  { id: "f10", ind: "finance", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Sun Jan 3: the 120th Congress takes office with Democrats in control of both chambers, facing President Trump; because Jan 3 is a Sunday the first meeting could be moved by law. CNBC notes the change could make the outlook for AI companies harder [Al Jazeera; CNBC]", tickers: "SPY · QQQ · XLV",
    rec: "HOLD: divided government limits big tax or spending bills; watch committee agendas for AI and drug pricing." },
  { id: "f11", ind: "finance", dayIdx: 11, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Jan 4: first trading day of 2027 and the first session to price Tesla's deliveries. Construction spending for November at 10:00 am ET (prior +1.7%, forecast +0.5%); bill auctions. SPY rose on the first session in 4 of the last 8 years, so there is no lean [Admiral Markets; Yahoo chart data]", tickers: "SPY · XLI · TLT",
    rec: "HOLD: wait for ISM and job openings on Tuesday." },
  { id: "f12", ind: "finance", dayIdx: 12, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Jan 5, 10:00 am ET: ISM manufacturing for December (prior 55.4, forecast 55.0) and November job openings (prior 7.739M, forecast 7.75M; CONFIRMED, bls.gov). The Santa-rally window ends at this close. Forecasts are early readings [bls.gov; Admiral Markets]", tickers: "SPY · TLT · XLI · IWM",
    rec: "WATCH prices paid: with the Fed hiking, a hot ISM hits bonds first; a reading under 53 would challenge the bearish TLT play." },
  { id: "f13", ind: "finance", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: ADP private payrolls at 8:15 am ET (prior +76,000, early forecast +40,000). After the close: Jefferies FQ4 (listed by two calendars); consensus EPS $0.87 against $0.96 a year ago, one increase and two cuts in 30 days [Admiral Markets; NextEarningsDate; Yahoo Finance estimates]", tickers: "JEF · XLF · SPY",
    rec: "WATCH Jefferies for the first read on deal fees before JPMorgan, Citigroup and Wells Fargo report the following week." },
  { id: "f14", ind: "finance", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7: trade balance (prior −$120.3B, forecast −$118.4B) and jobless claims at 8:30 am ET; ISM services (prior 55.8, forecast 55.3) and factory orders at 10:00 am ET. Forecasts are early readings [Admiral Markets]", tickers: "SPY · TLT · XLI",
    rec: "WATCH services prices, the stickiest part of the inflation the Fed is fighting." },
  { id: "f15", ind: "finance", dayIdx: 15, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Jan 8, 8:30 am ET: December jobs report (CONFIRMED, bls.gov). November: payrolls −6,000, unemployment 4.0%, hourly earnings +3.0% y/y; early forecasts +70,000, 4.1% and +3.1%, though a formal consensus is not yet published. University of Michigan sentiment at 10:00 am ET (prior 55.7). After the window: CPI Jan 13, PPI Jan 14, Fed decision Jan 27 [bls.gov; federalreserve.gov; Admiral Markets]", tickers: "SPY · TLT · IWM · QQQ",
    rec: "WATCH: a second negative payroll print would undercut the January hike and squeeze the bond short; every January spread on this page closes by today." },
  { id: "f16", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Sun Jan 10: the date the earlier US–China trade truce was due to lapse, including China's pause on its October 2025 rare-earth export controls. The truce has been extended to Jul 10, 2027, but Beijing is weighing new rare-earth curbs, possibly a ban, over the chip act (Reuters) [Reuters via Morgan Downey; Canadian Mining Report; TMGM]", tickers: "MP · FXI · SPY",
    rec: "WATCH: the cliff is gone on paper; a separate rare-earth order would bring it back." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 24: consumer names with China exposure rose on the truce: Tapestry +5.8% to second place in the S&P 500, Las Vegas Sands +4.0% to $36.61. Generac led the index (+6.4%). GM +1.17% to $91.67 (+10.0% in five sessions) and Ford +1.27% to $12.75 (+9.8%); Disney +0.99% to $136.27, RSI 70 [TheStreet Pro; Yahoo chart data]", tickers: "TPR · LVS · GM · F · DIS",
    rec: "HOLD GM and Disney, do not chase: both are 9–12% above their 50-day averages." },
  { id: "c2", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 24: Target −1.52% to $157.95, a 20-session low on a day when about 440 S&P 500 stocks rose; it is −10.3% in a month against −5.4% for XRT. No company news was found [Yahoo chart data]", tickers: "TGT · XRT",
    rec: "WATCH: bearish below $157; no play because its options are too thinly traded for this report's gate." },
  { id: "c3", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 24: Visa's monitor put holiday spending up about 5% on the year, in line with Mastercard's preliminary +5.7% for Nov 1–Dec 20. Returns are the catch: retailers expect 18.6% of holiday sales to come back, up from 16.8%. Walmart +1.10% to $124.71, Costco +0.50%. Final tallies come in January [WFLX; Here Rock Hill; QUE.com; Yahoo chart data]", tickers: "AMZN · WMT · COST · XRT",
    rec: "HOLD large retailers; higher returns hurt stores and online sellers alike, so watch January commentary on margins." },
  { id: "c4", ind: "consumer", dayIdx: 3, future: false, impact: 1, dir: "MIXED",
    headline: "TODAY Sun Dec 27 (markets closed): investor Gary Black of Future Fund says Tesla–SpaceX merger talks could resume around New Year and that a 20% premium for Tesla holders would be reasonable. This is one investor's opinion: both companies ended talks on Dec 7 over valuation and dissolved their committees, and no report of a restart was found. Tesla fell 10.4% that day [ChainCatcher; Washington Post; Leverage Shares; Yahoo chart data]", tickers: "TSLA",
    rec: "HOLD: a two-way headline risk on top of the deliveries report; one more reason to use spreads rather than shares." },
  { id: "c5", ind: "consumer", dayIdx: 9, future: true, impact: 3, dir: "BULLISH", conf: 1,
    basis: "Revisions: sell-side estimates sit above the ~477K consensus: Goldman ~510K, Deutsche Bank 495K, UBS 485K, Morgan Stanley 484.7K (raised from 411K); Piper Sandler 482.5K was cut from 489K [Drive Tesla Canada; Tesla Newswire]. One signal; China retail sales −36% through November is the counterweight",
    headline: "Sat Jan 2 (ESTIMATED; UBS and others expect Jan 2, Tesla has not confirmed; priced Mon Jan 4): Tesla Q4 production and deliveries. Visible Alpha consensus is about 477,000 against 418,227 a year ago and 486,532 in Q3; more than 483,900 would make 2026 a record year. Tesla's own compiled consensus was not yet published on Dec 23. TSLA closed Thursday at $393.52, 2.8% above its 50-day [Drive Tesla Canada; Tesla Newswire; Admiral Markets; Yahoo chart data]", tickers: "TSLA · RIVN",
    rec: "BUY with defined risk into the report (play carried): about 490K clears the bar, below about 470K would be sold. IV rank is 0." },
  { id: "c6", ind: "consumer", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 4 – Tue Jan 5 (ESTIMATED; no GM or Ford date found): December and Q4 US auto sales. Cox Automotive and J.D. Power both forecast a 16.2M annual rate, against 15.7M in November [Cox Automotive; J.D. Power]", tickers: "GM · F",
    rec: "WATCH: GM and Ford are up about 10% in five sessions, so an in-line number is priced." },
  { id: "c7", ind: "consumer", dayIdx: 12, future: true, impact: 1, dir: "BEARISH", conf: 1,
    basis: "Revisions: 11 estimate cuts against 2 increases in 30 days, consensus EPS down to $1.25 from $1.27 [Yahoo Finance estimates]. One signal; no reaction history or skew sourced",
    headline: "Tue Jan 5 BMO: RPM International FQ2 (listed by two calendars). Consensus EPS $1.25 on revenue of $1.99B, against $1.20 a year ago [NextEarningsDate; Yahoo Finance estimates]", tickers: "RPM · SHW",
    rec: "WATCH: a paint-and-coatings read on housing and construction; no play, the chain was not checked." },
  { id: "c8", ind: "consumer", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 BMO: Conagra FQ2, Q&A at 9:30 am ET (CONFIRMED, company announcement); consensus EPS $0.34 on revenue of $2.92B against $0.45 a year ago, estimates flat for 30 days; short interest 12.5% of float. Cal-Maine (consensus loss of $1.00 a share, from a $0.38 loss 30 days ago) and Albertsons are listed the same morning. CAG closed Thursday at $13.53 [Kalkine; NextEarningsDate; Yahoo Finance estimates; Yahoo chart data]", tickers: "CAG · CALM · ACI · XLP",
    rec: "WATCH: flat estimates give no lean; a guidance cut matters more than the quarter." },
  { id: "c9", ind: "consumer", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 AMC: Constellation Brands FQ3, call Thu Jan 7 at 8:00 am ET (CONFIRMED, company release). Consensus EPS $2.72–2.75 on sales of about $2.18B, against $3.06 and $2.22B a year ago; full-year guidance $11.20–11.90. Estimates have been flat for 30 days (one up, one down). STZ closed Thursday at $133.89, 4.0% under its 50-day [MarketScreener; IG; Yahoo Finance estimates; Yahoo chart data]", tickers: "STZ · TAP",
    rec: "WATCH: a low bar, but no signal points either way; a guidance cut would test the 20-day low at $132.92." },
  { id: "c10", ind: "consumer", dayIdx: 14, future: true, impact: 1, dir: "BULLISH", conf: 1,
    basis: "Revisions: 9 estimate increases and no cuts in 30 days; consensus EPS $0.87 against $0.77 90 days ago [Yahoo Finance estimates]. One signal; drift is not counted, the stock is −1.2% in five sessions",
    headline: "Thu Jan 7, about 8:00 am ET, call 9:00 am: Lamb Weston FQ2 (CONFIRMED, company announcement). Consensus EPS $0.87 on revenue of $1.64B, against $0.69 a year ago. Acuity, Helen of Troy and Simply Good Foods are listed the same morning. LW closed Thursday at $50.11, 5.5% under its 50-day [Kalkine; NextEarningsDate; Yahoo Finance estimates; Yahoo chart data]", tickers: "LW · AYI · HELE · SMPL",
    rec: "WATCH only: thinly traded options; a beat with raised guidance would aim for the 50-day at $53." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 1, spot: "$79.67 (Dec 24 close, −0.28%) [Yahoo / OptionCharts]", sentiment: "Bearish",
    catalyst: "Supply and a hiking Fed: $69B 2-year and $70B 5-year auctions Mon Dec 28, $44B 7-year Tue Dec 29 (CONFIRMED) · FOMC minutes Wed Dec 30, 2:00 pm ET (CONFIRMED, federalreserve.gov) · ISM and job openings Tue Jan 5, jobs report Fri Jan 8, CPI Wed Jan 13 (CONFIRMED, bls.gov) · Fed decision Jan 27, hike ~85% priced (CME FedWatch via press), before the February expiry · no earnings; next ex-dividend about Feb 1 (EST. from the payment pattern: the January payment went ex on Dec 18, which corrects the last edition)",
    iv: "IV ~9.6% ATM (Jan 15), ~10.8% (Feb 19) · 30-day IV 9.8%, IVR 15 (one-year range 8.6–16.8%) [OptionCharts] · implied move for the auctions and data n/a; one-week expected move ±$0.80 (±1.0%) · 1σ to Jan 15 ±$1.75 (19 days), to Feb 19 ±$3.31 (54 days)",
    liq: "A — 30d avg ~618k contracts/day, 20d avg ~34.2M shares/day; OI 136,406 / 2,223 on the Jan 80/78.5 puts, 33,418 / 33,102 / 37,585 on the Feb 80/79/77 puts; legs 2.9–8.0% wide ($0.02–0.04) at the Dec 24 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED (no session since the last edition; working since it was opened at $79.88 on Dec 23). TLT closed at a 20-session low, 1.5% under its 50-day ($80.86) and 4.2% under its 200-day ($83.18), RSI 40, on a day when stocks rallied. The 10-year is at 5.03%, $183B of notes sell on Monday and Tuesday, and a higher oil price after the weekend's tanker reports would add to inflation worries. Targets $78.50, then $77.11 (the one-year closing low). Risk: a Gulf escalation could also trigger a flight into Treasuries; November payrolls were negative, so a weak Jan 8 report would lift bonds hard; Thursday's put/call volume was only 0.26, so option buyers lean the other way. Invalid on a close above $81. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (longer-dated)", text: "Buy $80P / sell $77P (mids 1.40 − 0.38) · Feb 19 '27 · debit $1.02 · capital ~$102 · max profit ~$198 · BE $78.98 · R:R 1:1.94 · POP ~43% · exit +75–100% (~$1.79–2.04) or at $77 / stop −50% (~$0.51) or a close above $81; close by Feb 12 (7 days to expiry) — the wider, slower version: 54 days carries it through the Jan 27 Fed decision, which it is meant to hold through; the short leg sits at the one-year closing low ($77.11)" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $80P / sell $78.50P (mids 0.805 − 0.25) · Jan 15 '27 · debit $0.56 · capital ~$56 · max profit ~$94 · BE $79.44 · R:R 1:1.68 · POP ~45% · exit +75–100% (~$0.98–1.12) or at $78.50 / stop −50% (~$0.28) or a close above $81; close by Jan 8 (7 days to expiry) — slightly in-the-money long (Δ −0.52), short leg 0.67σ below spot; covers the note auctions, the Fed minutes, ISM and the jobs report; a small debit, so size it in multiples within the $1,500 cap" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $79P (mid 0.935) · Feb 19 '27 · debit $0.94 · capital ~$94 · max profit open-ended (~$170 at the 1σ level $76.36) · BE $78.06 · R:R 1:1.81 at 1σ · POP ~32% · exit +75–100% (~$1.65–1.88) / stop −50% (~$0.47) or a close above $81; close by Feb 9 (10 days to expiry) — long put allowed because IV rank is 15; moved from January to February (Δ −0.38, 54 days) because the January expiry is now under three weeks away" },
    ] },
  { ticker: "AMZN", name: "Amazon.com", rank: 2, spot: "$274.21 (Dec 24 close, +0.35%) [Yahoo / OptionCharts]", sentiment: "Bullish",
    catalyst: "Relative strength into year-end: a 20-day closing high after six straight gains · holiday spending +5% (Visa) to +5.7% (Mastercard, preliminary) · AWS seen reaching $1 trillion in annual revenue over the long run (company comments, Dec 17, GuruFocus) · macro before expiry: Fed minutes Dec 30, ISM Jan 5, jobs Jan 8, CPI Jan 13 (CONFIRMED) · Q4 earnings ~Feb 4 AMC (EST., MarketBeat and Yahoo), after expiry; cons. EPS $2.39 / rev $245B · no dividend",
    iv: "IV ~25.9% ATM (Jan 15) · 30-day IV 26.5%, IVR 10 (one-year range 23.8–50.1%) [OptionCharts] · no earnings before expiry (EST.), implied earnings move n/a · 1σ to Jan 15 ±$16.2 (±5.9%, 19 days)",
    liq: "A — 30d avg ~581k contracts/day, 20d avg ~40.1M shares/day; OI 8,444 / 18,121 on the 255/250 puts, 75,203 / 27,687 on the 275/285 calls, 30,869 / 34,256 on the 280/290 calls; legs 2.9–6.3% wide ($0.03–0.20) at the Dec 24 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED (no session since the last edition; +3.7% since Dec 18). Amazon is 6.4% above its 50-day ($257.70) and 9.3% above its 200-day ($250.89), RSI 64, short interest 1.1% of float, average target $327.20. Options are near their cheapest of the year, so buying spreads is inexpensive. Target $284–290 (the 52-week closing high is $284.02). Risk: it is +5.7% in five sessions on holiday volume; estimates are not helping (one increase, four cuts in 30 days, EPS $2.39 from $2.40); a Gulf or China headline on Monday would hit the Nasdaq first; the 10-year at 5.03% weighs on long-duration growth. Invalid on a close below $257 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $255P / buy $250P (mids 1.435 − 0.965) · Jan 15 '27 · credit $0.47 · capital ~$453 · max profit ~$47 · BE $254.53 · R:R 1:0.10 · POP ~86% · exit +50% (buy back ~$0.23) / stop on a close through $255 or a close below $257; close by Jan 8 (7 days to expiry) — income tier: the short strike is 1.19σ below spot (Δ −0.14) and under the 50-day average ($257.70); profits if AMZN simply holds above $255" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $275C / sell $285C (mids 7.00 − 2.965) · Jan 15 '27 · debit $4.04 · capital ~$404 · max profit ~$596 · BE $279.04 · R:R 1:1.48 · POP ~37% · exit +75–100% (~$7.07–8.08) or at $285 / stop −50% (~$2.02) or a close below $257; close by Jan 8 (7 days to expiry) — at-the-money long (Δ 0.51), short leg at $285 (0.67σ), just above the 52-week closing high of $284.02" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $280C / sell $290C (mids 4.70 − 1.775) · Jan 15 '27 · debit $2.93 · capital ~$293 · max profit ~$707 · BE $282.93 · R:R 1:2.41 · POP ~29% · exit +75–100% (~$5.13–5.86) or at $290 / stop −50% (~$1.47) or a close below $257; close by Jan 8 (7 days to expiry) — replaces the long $280 call from the last edition: with under three weeks left, selling the $290 call cuts the cost and the time decay; needs a breakout through $284" },
    ] },
  { ticker: "TSLA", name: "Tesla", rank: 3, spot: "$393.52 (Dec 24 close, −0.13%) [Yahoo / OptionCharts]", sentiment: "Bullish",
    catalyst: "Q4 deliveries ~Sat Jan 2 (EST.; not confirmed by Tesla; priced Mon Jan 4) · consensus ~477K (Visible Alpha) against estimates of 482.5K–510K (Goldman, Deutsche Bank, UBS, Morgan Stanley, Piper Sandler); Q3 was 486,532, a year ago 418,227 · SpaceX merger talks ended Dec 7; one investor expects them to resume (opinion, ChainCatcher Dec 27) · Q4 earnings ~Jan 27 AMC (EST., Yahoo), after expiry; cons. EPS $0.50 / rev $29.1B · no dividend",
    iv: "IV ~34.9% ATM (Jan 15) · 30-day IV 36.3%, IVR 0 (the lowest of the past year; range 36.3–63.3%) [OptionCharts] · deliveries are the binary before expiry; implied and historical moves for that report n/a; one-week expected move ±$15.96 (±4.1%) · 1σ to Jan 15 ±$31.3 (±8.0%, 19 days)",
    liq: "A — 30d avg ~1.64M contracts/day, 20d avg ~33.8M shares/day; OI 17,167 / 19,431 on the 360/350 puts, 3,712 / 15,903 on the 395/420 calls, 10,271 / 10,122 on the 410/425 calls; legs 1.9–5.0% wide ($0.09–0.35) at the Dec 24 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED (no session since the last edition; flat since it was opened at $394.02 on Dec 24). Deliveries are a week away, five brokers sit above consensus, and options have not been cheaper in a year. TSLA is 2.8% above its 50-day ($382.97) and 3.9% above its 200-day ($378.92), RSI 55, short interest 1.8% of float. Target $420–425 (20-day closing high $424.76). Risk: China retail sales were −36% through November; the lean rests on one signal; the average target is only 3.5% above the price; and SpaceX merger headlines cut both ways (the stock lost 10.4% on Dec 7 when talks ended). Invalid on a close below $378 (under both averages). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $360P / buy $350P (mids 3.10 − 1.905) · Jan 15 '27 · credit $1.20 · capital ~$880 · max profit ~$120 · BE $358.80 · R:R 1:0.14 · POP ~85% · exit +50% (buy back ~$0.60) / stop on a close through $360 or a close below $378; close by Jan 8 (7 days to expiry) — income tier: short strike 1.07σ below spot (Δ −0.15) and $19 under the 200-day average; held through the deliveries report by design, so a miss that drops TSLA more than 8.5% loses" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $395C / sell $420C (mids 13.125 − 4.275) · Jan 15 '27 · debit $8.85 · capital ~$885 · max profit ~$1,615 · BE $403.85 · R:R 1:1.82 · POP ~36% · exit +75–100% (~$15.49–17.70) or at $420 / stop −50% (~$4.42) or a close below $378; close by Jan 8 (7 days to expiry) — at-the-money long (Δ 0.51), short leg at $420 (0.85σ), just under the 20-day closing high ($424.76); leaves four sessions after the report is first priced on Jan 4" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $410C / sell $425C (mids 6.975 − 3.35) · Jan 15 '27 · debit $3.63 · capital ~$363 · max profit ~$1,137 · BE $413.63 · R:R 1:3.13 · POP ~25% · exit +75–100% (~$6.35–7.26) or at $425 / stop −50% (~$1.81) or a close below $378; close by Jan 8 (7 days to expiry) — replaces the long $410 call from the last edition: a cheaper, capped bet on a clear beat (about 490K or more) that keeps less time decay on the books" },
    ] },
  { ticker: "CRM", name: "Salesforce", rank: 4, spot: "$156.67 (Dec 24 close, +1.87%) [Yahoo / OptionCharts]", sentiment: "Bearish",
    catalyst: "Estimate-cut and downgrade cycle, no dated company event before expiry: KeyBanc to Underweight Dec 16 with a Street-low $145 target; Morgan Stanley target $185 from $235, Wells Fargo $170 from $200 on Dec 18 · FQ4 revenue guidance $12.14–12.29B against $12.34B expected; order-backlog growth guided to ~10% from 15% · macro before expiry: jobs Jan 8, CPI Jan 13 (CONFIRMED) · FQ4 earnings ~Feb 24 AMC (EST., Yahoo), after both expiries; cons. EPS $3.43 / rev $12.23B · last ex-dividend Dec 17",
    iv: "IV ~35.8% ATM (Jan 15), ~39.4% (Feb 19) · 30-day IV 36.2%, IVR 27 (one-year range 24.3–67.9%) [OptionCharts] · no earnings before either expiry (EST.), implied earnings move n/a · 1σ to Jan 15 ±$12.8 (±8.2%, 19 days), to Feb 19 ±$23.7 (54 days)",
    liq: "A — 30d avg ~61.7k contracts/day, 20d avg ~10.2M shares/day; OI 4,418 / 3,662 on the Jan 155/145 puts, 2,453 / 960 on the Feb 160/140 puts, 769 on the Feb 150 put; legs 5.0–9.8% wide ($0.13–0.55) at the Dec 24 close, close to the 10% limit, so use limit orders at mid [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing USO (bearish, $136.02, unchanged since the last edition and in profit since Dec 24; closed because Iran's weekend claims of burning tankers create gap risk against a short). Salesforce is the clearest downtrend on the list: −18.9% in a month while XLK gained 6.7%, 22% under its 50-day ($201.41) and 20% under its 200-day ($195.79). Consensus EPS fell to $3.43 from $3.56 in 30 days, with 36 cuts and one increase. Targets $150.12 (one-year closing low), then $145. Risk: it is oversold (RSI 27) and jumped 1.87% on Thursday; it trades at about 10 times forward earnings with a large buyback; the average target is $240.59, so one good headline could squeeze it. Invalid on a close above $165. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (longer-dated)", text: "Buy $160P / sell $140P (mids 11.075 − 3.20) · Feb 19 '27 · debit $7.88 · capital ~$788 · max profit ~$1,212 · BE $152.12 · R:R 1:1.54 · POP ~45% · exit +75–100% (~$13.79–15.76) or at $140 / stop −50% (~$3.94) or a close above $165; close by Feb 12 (7 days to expiry) — in-the-money long (Δ −0.51) and 54 days of time, so an oversold bounce does not end the trade at once; expires before the late-February report (EST. Feb 24)" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $155P / sell $145P (mids 4.575 − 1.405) · Jan 15 '27 · debit $3.17 · capital ~$317 · max profit ~$683 · BE $151.83 · R:R 1:2.15 · POP ~37% · exit +75–100% (~$5.55–6.34) or at $145 / stop −50% (~$1.58) or a close above $165; close by Jan 8 (7 days to expiry) — near-the-money long (Δ −0.43; the $160 put was 10.5% wide and failed the gate), short leg at KeyBanc's $145 target (0.91σ)" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $150P (mid 6.325) · Feb 19 '27 · debit $6.33 · capital ~$633 · max profit open-ended (~$1074 at the 1σ level $132.93) · BE $143.67 · R:R 1:1.70 at 1σ · POP ~31% · exit +75–100% (~$11.08–12.66) / stop −50% (~$3.17) or a close above $165; close by Feb 9 (10 days to expiry) — long put allowed because IV rank is 27; Δ −0.35 with 54 days left; pays if the $150.12 one-year closing low breaks" },
    ] },
  { ticker: "INTC", name: "Intel", rank: 5, spot: "$57.07 (Dec 24 close, −1.60%) [Yahoo / OptionCharts]", sentiment: "Bearish",
    catalyst: "Chip export act: signature priced at 97% (Kalshi, Dec 24), deadline ~Fri Jan 1 (EST.), and China now promises countermeasures without conditions · Intel's CES event Tue Jan 5, 6:00 pm ET (CONFIRMED), after which no idea here is held · Q4 earnings ~Jan 28 (EST., Yahoo), after expiry; cons. EPS $0.25 / rev $15.6B, down from $0.44 60 days ago · targets: Wells Fargo $50, Bank of America $60, average $86.81 · macro before expiry: jobs Jan 8, CPI Jan 13 · no dividend",
    iv: "IV ~58.8% ATM (Jan 15) · 30-day IV 61.5%, IVR 26 (one-year range 47.3–102.2%) [OptionCharts] · no earnings before expiry (EST.); the act and CES are the binaries, implied move n/a; one-week expected move ±$3.97 (±7.0%) · 1σ to Jan 15 ±$7.66 (±13.4%, 19 days)",
    liq: "A — 30d avg ~493k contracts/day, 20d avg ~92.4M shares/day; OI 50,091 / 17,610 on the 65/67.5 calls, 8,446 / 32,944 / 29,559 on the 57.5/55/50 puts; legs 5.3–8.5% wide ($0.04–0.20) at the Dec 24 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED (no session since the last edition), with all three structures reset to close before the Jan 5 CES event. Intel is 12.0% under its 50-day ($64.89) and 35.7% under its 200-day ($88.81), RSI 46, and fell on the broadest up day of the year. Fundamentals agree: Q4 guidance of $0.25 EPS against $0.43 expected, a PC slowdown the CFO sees lasting into mid-2027, and more than 20% of revenue from China. Targets $51.32 (20-day closing low), then $50. Risk: the signing is largely priced, and Nvidia rose on the news; firm orders from Chinese buyers ($16–22B reported, none signed) or an early CES leak could squeeze it; IV near 59% makes puts expensive. Invalid on a close above $65. Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $65C / buy $67.50C (mids 0.885 − 0.56) · Jan 15 '27 · credit $0.33 · capital ~$217 · max profit ~$33 · BE $65.33 · R:R 1:0.15 · POP ~79% · exit +50% (buy back ~$0.17) / stop on a close through $65 or on any CES launch leak that gaps it higher; close by Jan 5 (before the 6:00 pm ET CES event) — income tier: short strike 1.04σ above spot (Δ 0.21), right at the 50-day average ($64.89); harvests 59% implied volatility and profits if INTC simply stays under $65; the exit date avoids the CES launch risk" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $57.50P / sell $50P (mids 3.45 − 0.825) · Jan 15 '27 · debit $2.63 · capital ~$263 · max profit ~$487 · BE $54.87 · R:R 1:1.85 · POP ~41% · exit +75–100% (~$4.60–5.26) or at $50 / stop −50% (~$1.31) or a close above $65; close by Jan 5 (before the 6:00 pm ET CES event) — at-the-money long (Δ −0.49), short leg at $50 (0.92σ), Wells Fargo's price target; the spread offsets part of the 59% IV" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $55P / sell $50P (mids 2.26 − 0.825) · Jan 15 '27 · debit $1.44 · capital ~$144 · max profit ~$356 · BE $53.56 · R:R 1:2.47 · POP ~34% · exit +75–100% (~$2.52–2.88) or at $50 / stop −50% (~$0.72) or a close above $65; close by Jan 5 (before the 6:00 pm ET CES event) — replaces the long $55 put from the last edition: at 59% IV with under three weeks left, a tight spread is a better price for the same view" },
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
// today line sits on the boundary between Dec 27 and Dec 28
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Sunday, Dec 27 2026 — Week-ahead edition (markets closed), built ~2–4 am ET; stock and option quotes = Thu Dec 24 1:00 pm ET half-session close (S&amp;P 500 +0.71% to 7,430.93); no pre-market today, so no premium is re-estimated; regime NEUTRAL</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 27)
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
