import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Friday, January 1, 2027 — Week-ahead edition (NYSE closed for New Year's Day), built ~2 am ET.
 * Stock and option quotes are as of the Thu Dec 31 close. Closes, averages and RSI computed from one year of Yahoo Finance daily data.
 * Option bid/ask, open interest, IV and delta from the OptionCharts chain (Feb 19 '27). 1σ and POP use 49 days and a zero-drift lognormal model.
 * Regime: RISK-OFF (S&P 500 7,265.61, under its 50-day 7,378 and 200-day 7,405; VIX 17.69 under VIX3M 19.80; 10-year 5.20%,
 * 2s10s ~+22 bp; dollar index ~107.4; January Fed hike 87% priced; 439 of the S&P 500's stocks fell on Dec 31).
 * Window: last 3 days (Dec 29) → coming 2 weeks (Jan 15).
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
  energy:   { label: "Energy / Materials", color: "#f59e0b" },
  health:   { label: "Healthcare / Pharma", color: "#10b981" },
  finance:  { label: "Financials",         color: "#a855f7" },
  consumer: { label: "Consumer / Retail",  color: "#ef4444" },
};

const DIR = {
  BULLISH: { glyph: "↑", label: "Bullish" },
  BEARISH: { glyph: "↓", label: "Bearish" },
  MIXED:   { glyph: "↔", label: "Mixed / uncertain" },
};

// 18-day axis: Dec 29 .. Jan 15 (last 3 days → coming 2 weeks). Today = index 3 (Jan 1).
const DAYS = [
  { idx: 0, date: "Dec 29", dow: "Tue" },
  { idx: 1, date: "Dec 30", dow: "Wed" },
  { idx: 2, date: "Dec 31", dow: "Thu" },
  { idx: 3, date: "Jan 1", dow: "Fri" }, // TODAY
  { idx: 4, date: "Jan 2", dow: "Sat" },
  { idx: 5, date: "Jan 3", dow: "Sun" },
  { idx: 6, date: "Jan 4", dow: "Mon" },
  { idx: 7, date: "Jan 5", dow: "Tue" },
  { idx: 8, date: "Jan 6", dow: "Wed" },
  { idx: 9, date: "Jan 7", dow: "Thu" },
  { idx: 10, date: "Jan 8", dow: "Fri" },
  { idx: 11, date: "Jan 9", dow: "Sat" },
  { idx: 12, date: "Jan 10", dow: "Sun" },
  { idx: 13, date: "Jan 11", dow: "Mon" },
  { idx: 14, date: "Jan 12", dow: "Tue" },
  { idx: 15, date: "Jan 13", dow: "Wed" },
  { idx: 16, date: "Jan 14", dow: "Thu" },
  { idx: 17, date: "Jan 15", dow: "Fri" },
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
  // ---- TECHNOLOGY / SEMIS
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 29: Micron −4.5%, the worst stock in the S&P 500, and the Philadelphia Semiconductor Index −1.9% [TheStreet Pro; Yahoo Finance prices]", tickers: "MU · SMH · NVDA · AVGO",
    rec: "WATCH: chips have led the market down all week. No dip-buying before China answers the export act." },
  { id: "t2", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 29: Alphabet −1.6% after disclosing that a hacker copied code from two Gemini AI models [TheStreet Pro]", tickers: "GOOGL",
    rec: "HOLD: the stock is 16% under its 200-day average and has not found a floor." },
  { id: "t3", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 30: cybersecurity rallied in a falling market. Okta +4.8%, CrowdStrike +3.4%, Fortinet +3.3%, Palo Alto +3.0%; Palantir +2.1% to a closing high of $212.92 [TheStreet Pro; Gotrade]", tickers: "CRWD · OKTA · FTNT · PANW · PLTR",
    rec: "HOLD: do not chase. Palo Alto is 28% above its 50-day average; the group slipped on Thursday." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 31: Micron −2.6% to $680.03, a ninth straight loss and its longest run since November 2015. The chip index fell 1.6% and lost 26% in the quarter, its worst since 2008 [TheStreet Pro]", tickers: "MU · SMH · NVDA · AVGO",
    rec: "SELL rallies in SMH with defined risk (new play). A nine-day slide can snap back, so avoid short-dated puts." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 31: Anthropic −5.7% to $144.70. Its CEO said January security work may slow model development, and reports say SpaceX engineers used Claude to train a rival [Yahoo Finance; TheStreet Pro]", tickers: "ANT",
    rec: "WATCH: more shares can be sold from Tuesday. Let that supply clear first." },
  { id: "t6", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Fri Jan 1 (markets closed): the US chip export act was due to become law around now without the president's signature. China has promised 'resolute countermeasures' but named none in the reports we found [investingLive; Quartz]", tickers: "SMH · NVDA · AMAT · LRCX · MP",
    rec: "WATCH: Monday is the first session to price it. A named Chinese measure would test SMH's $410 December low." },
  { id: "t7", ind: "tech", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: up to 303M more Anthropic shares become eligible for sale, with up to 353M more on Jan 19 and again on Feb 2 [Yahoo Finance; StockAnalysis]", tickers: "ANT",
    rec: "WATCH: eligible does not mean sold. The stock rose after the first release on Dec 15." },
  { id: "t8", ind: "tech", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: AMD's CES event at 1:00 pm ET and Intel's at 6:00 pm ET. Nvidia's CEO has no keynote listed [StockTitan; FourWeekMBA]", tickers: "AMD · INTC · NVDA",
    rec: "WATCH: product news can squeeze chip shorts for a day. No position on a keynote alone." },
  { id: "t9", ind: "tech", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: CES 2027 opens (Jan 6–9, CONFIRMED by CTA). Qualcomm speaks at 1:40 pm ET; Lenovo's 8:00 pm ET keynote features the heads of AMD and Intel [CTA; StockTitan]", tickers: "QCOM · AMD · INTC · NVDA",
    rec: "WATCH only: a lighter catalyst than in years with an Nvidia keynote." },
  { id: "t10", ind: "tech", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7 BMO (date confirmed on Yahoo Finance): TD Synnex FQ4. Consensus EPS is $6.01 on revenue of $22.25B, up from $5.99 a month ago", tickers: "SNX · DELL · HPE",
    rec: "WATCH: the estimate change is too small for a lean. A beat supports the PC and server makers." },
  { id: "t11", ind: "tech", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "About Fri Jan 8 (ESTIMATED; Samsung has not announced the day): Samsung's preliminary Q4 results. Analysts expect operating profit near 126 trillion won [Samsung Newsroom; JKN; Edaily]", tickers: "MU · SMH",
    rec: "WATCH: the first hard number on memory profits. A beat could end Micron's slide; a miss extends it." },
  { id: "t12", ind: "tech", dayIdx: 16, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Jan 14, 1:00 am ET (CONFIRMED by TSMC): Q4 results and the first guidance for 2027 spending. Q4 guidance was revenue of $52.3–54.3B and a 65–67% gross margin [TSMC IR]", tickers: "TSM · SMH · NVDA · AVGO",
    rec: "WATCH: higher spending plans lift the whole chip group and hurt the SMH play. Cut size before the report." },
  // ---- ENERGY / MATERIALS
  { id: "e1", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 29: energy led the market, +1.3%. Valero, Phillips 66 and Marathon Petroleum each rose about 3% [TheStreet Pro]", tickers: "VLO · MPC · PSX · XLE",
    rec: "HOLD: refiners are at 20-day highs after their best year on record." },
  { id: "e2", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 30: US crude stocks rose 4.96M barrels against an expected 2.1M draw; USO −2.1% [TheStreet Pro; Yahoo Finance prices]", tickers: "USO · XLE · CVX",
    rec: "WATCH: supply set the price for one day, then the Iran report reversed it." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 31: WTI +5.9% to $80.87 and Brent +7.1% to $90.33 after the New York Times said Trump is weighing major new strikes on Iran. No final decision has been made [TheStreet Pro; NBC News]", tickers: "USO · XLE · XOM · CVX",
    rec: "WATCH: do not chase. A strike extends the move; talks would take the premium out quickly." },
  { id: "e4", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 31: Freeport-McMoRan +12.5% to $56.30, its best day since April 2025, and Comex copper about +10% to $6.02, after a surprise 15% US tariff on refined copper [TheStreet Pro; Quartz]", tickers: "FCX · SCCO · TECK",
    rec: "BUY with defined risk (new play), ideally on a dip toward $54–55. Earlier tariff rallies have faded." },
  { id: "e5", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Fri Jan 1 (markets closed): the 15% tariff on refined copper takes effect and rises to 30% on Jan 1, 2028. Ores and scrap are reported as excluded [Quartz; AOL; NBC News]", tickers: "FCX · SCCO · CARR · LII",
    rec: "HOLD miners, AVOID heavy copper users. ING notes that large US stockpiles may limit the price effect." },
  { id: "e6", ind: "energy", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Weekend of Jan 2–3: possible US decision on Iran strikes while markets are closed. Timing and scale are open [New York Times via TheStreet Pro; NBC News]", tickers: "USO · XLE · GLD · SPY",
    rec: "WATCH: size every position for a Monday gap in either direction." },
  { id: "e7", ind: "energy", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6, 10:30 am ET: EIA weekly crude inventories, after a 4.96M-barrel build [economyfacts.us; TheStreet Pro]", tickers: "USO · XLE · CVX",
    rec: "WATCH: a second large build argues against chasing oil; a draw helps XLE clear $63." },
  // ---- HEALTHCARE / PHARMA
  { id: "h1", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 29: Moderna +6.9%, the best stock in the S&P 500. It gained 3.5% on Wednesday and lost 1.9% on Thursday to $255.01 [TheStreet Pro; Yahoo Finance prices]", tickers: "MRNA",
    rec: "HOLD: the price is twice the 200-day average. Take partial profits rather than add." },
  { id: "h2", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 30: Abbott +4.2% after Medicare set the 2027 payment for its Cologuard Plus test near $745, up from $592 [TheStreet Pro; Asianet Newsable]", tickers: "ABT",
    rec: "BUY dips toward $108 in shares. Its options trade only about 7,300 contracts a day, too thin for a play here." },
  { id: "h3", ind: "health", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Fri Jan 1 (markets closed): Medicare's negotiated prices for 15 more drugs, including Ozempic and Wegovy, take effect (CONFIRMED by CMS) [CMS; KFF]", tickers: "NVO · LLY",
    rec: "HOLD: this was known long ago. The median 2027 list-price rise on other brands is about 4%." },
  { id: "h5", ind: "health", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 11: the J.P. Morgan Healthcare Conference opens in San Francisco (Jan 11–14) [BCG; DLA Piper]", tickers: "XBI · LLY · VRTX · BIIB",
    rec: "WATCH: deals and revenue updates cluster on the first day. XBI closed at a 20-day low of $152.01." },
  { id: "h6", ind: "health", dayIdx: 17, future: true, impact: 2, dir: "BULLISH", conf: 1,
    basis: "Revisions: consensus EPS rose to $2.40 from $2.27 in 30 days, with one increase and no cuts [Yahoo Finance estimates]. One signal",
    headline: "Fri Jan 15 BMO (ESTIMATED: listed by Yahoo Finance, but no company notice found and last year's report came on Jan 27): UnitedHealth Q4. Consensus EPS is $2.40", tickers: "UNH · HUM · ELV · CVS",
    rec: "WATCH: 2027 guidance matters more than the quarter. A raise aims for the 50-day average near $372; a cut breaks $338." },
  // ---- FINANCIALS / MACRO
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 29: the $44B 7-year Treasury sale cleared at 4.985%, 1.5 bp above the market, the largest gap since December 2023. Indirect demand of 50.5% was the lowest since February 2021 [TheStreet Pro]", tickers: "TLT · IEF",
    rec: "SELL rallies in long bonds with defined risk (TLT play)." },
  { id: "f2", ind: "finance", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 29: the S&P 500's 50-day average closed below its 200-day for the first time since April 2025. The index fell 0.3% [TheStreet Pro]", tickers: "SPY · DIA",
    rec: "HOLD: a lagging signal. In similar cases the index was higher six months later 45% of the time." },
  { id: "f3", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 30: Fed minutes said almost all officials see more rate increases as likely appropriate. S&P 500 −0.8%, Russell 2000 −1.5%; Chicago PMI fell to 53.9 [TheStreet Pro]", tickers: "IWM · TLT · SPY",
    rec: "SELL rallies in rate-sensitive assets with defined risk." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 31: S&P 500 −0.90% to 7,265.61, its fourth straight loss and fourth losing month in a row. 439 stocks fell, 58 rose; VIX 17.69 after touching 19.47 [TheStreet Pro; Swingfolio]", tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD cash. The close below 7,300 moves our regime to RISK-OFF; the next level is Thursday's 7,218 low." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 31: the 10-year yield jumped 12 bp to 5.20%, its highest year-end close since 1999; the 30-year reached 5.58%. TLT −1.7%. Odds of a January Fed hike rose to 87% [TheStreet Pro; CME FedWatch]", tickers: "TLT · IWM · KRE",
    rec: "SELL rallies, not the low: TLT is oversold with RSI at 28." },
  { id: "f7", ind: "finance", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 4: first session of 2027. It prices Tesla's deliveries, the chip act and any Iran news at once. Construction spending at 10:00 am ET, +0.4% expected [TheStreet Pro; economyfacts.us]", tickers: "SPY · QQQ · IWM",
    rec: "WATCH: let the first hour settle before adding risk." },
  { id: "f8", ind: "finance", dayIdx: 7, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Jan 5, 10:00 am ET: December ISM manufacturing, 55.1–55.2 expected after 55.4, and November job openings, 7.60–7.75M after 7.74M [TheStreet Pro; TradeEasy; BLS]", tickers: "IWM · TLT · XLI",
    rec: "WATCH: a hot price reading hurts bonds; a weak report squeezes the TLT and IWM shorts." },
  { id: "f9", ind: "finance", dayIdx: 8, future: true, impact: 1, dir: "MIXED",
    headline: "Wed Jan 6: ADP private payrolls at 8:15 am ET, 40,000–45,000 expected after 76,000. Fed voters Barkin (8:30 am) and Daly (1:00 pm) speak [TheStreet Pro; TradeEasy]", tickers: "TLT · SPY",
    rec: "WATCH: the speakers matter more. Any doubt about a January hike would lift bonds." },
  { id: "f10", ind: "finance", dayIdx: 8, future: true, impact: 2, dir: "BEARISH", conf: 2,
    basis: "Revisions: consensus EPS fell to $0.87 from $0.90 in a week, two cuts against one increase [Yahoo Finance estimates]; drift: +0.3% in 10 sessions against +3.9% for SPY [Yahoo Finance prices]",
    headline: "Wed Jan 6 AMC (date confirmed on Yahoo Finance): Jefferies FQ4. Consensus EPS is $0.87 against $0.96 a year ago", tickers: "JEF · GS · MS",
    rec: "WATCH: a first read on deal fees. A miss points to $38.69, the December low; a beat helps the banks reporting Jan 14." },
  { id: "f11", ind: "finance", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7: trade deficit ($131.8B expected) and jobless claims at 8:30 am ET; ISM services at 10:00 am ET, 54.9–55.3 expected after 55.8. Treasury sets next week's sale sizes at 11:00 am [TheStreet Pro; TradeEasy]", tickers: "SPY · TLT · XLI",
    rec: "WATCH services prices, the stickiest part of inflation." },
  { id: "f12", ind: "finance", dayIdx: 10, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Jan 8, 8:30 am ET (CONFIRMED, BLS): December jobs report. 60,000 new jobs expected after −6,000, with unemployment at 4.1% [BLS; TheStreet Pro]", tickers: "TLT · IWM · SPY · GLD",
    rec: "WATCH: another negative number would squeeze the TLT and IWM plays; above 120,000 helps them. TLT rose on 5 of the last 12 report days, so no lean." },
  { id: "f13", ind: "finance", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Sun Jan 10: China's pause on its wider rare-earth export controls ends. No renewal had been reported as of Dec 28 [investingLive]", tickers: "MP · SMH · FXI",
    rec: "WATCH: a lapse would be a quiet answer to the chip act; a renewal would hit MP." },
  { id: "f14", ind: "finance", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 12: 10-year note sale, after a 3-year sale on Jan 11 and before a 30-year sale on Jan 13 (tentative Treasury schedule) [Treasury; fedratecalc]", tickers: "TLT · IEF",
    rec: "WATCH: three weak sales in the last week of 2026 make this the next test of demand." },
  { id: "f15", ind: "finance", dayIdx: 15, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Jan 13, 8:30 am ET (CONFIRMED, BLS): December CPI, after 3.7% y/y in November. The Cleveland Fed model points to 0.00% m/m and 3.39% y/y; Kalshi traders to −0.1% and 3.3%. Fed Beige Book at 2:00 pm [BLS; economyfacts.us; Kalshi]", tickers: "TLT · IWM · GLD · SPY",
    rec: "WATCH: a soft number is the main risk to the bearish plays. Take partial profits before it." },
  { id: "f16", ind: "finance", dayIdx: 16, future: true, impact: 3, dir: "BEARISH", conf: 1,
    basis: "Revisions: JPMorgan EPS fell to $5.81 from $5.86 in 30 days and $5.95 in 90 days, two cuts and no increases [Yahoo Finance estimates]. One signal",
    headline: "Thu Jan 14 BMO (CONFIRMED): JPMorgan at about 6:45 am ET opens bank earnings; Wells Fargo, Morgan Stanley and Citigroup follow. JPMorgan consensus EPS is $5.81. December PPI at 8:30 am ET [Jorgai citing company notices; Yahoo Finance estimates; BLS]", tickers: "JPM · WFC · MS · C · XLF",
    rec: "WATCH: a miss breaks $300; a raised 2027 outlook would lift the group." },
  { id: "f17", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "BEARISH", conf: 1,
    basis: "Revisions: consensus EPS fell to $1.08 from $1.10 in 30 days and $1.16 in 90 days, one cut and no increases [Yahoo Finance estimates]. One signal",
    headline: "Fri Jan 15 BMO (CONFIRMED): Bank of America at about 6:45 am ET. Consensus EPS is $1.08 [Jorgai citing the company; Yahoo Finance estimates]", tickers: "BAC · USB · PNC",
    rec: "WATCH: a miss puts the $44.21 one-year closing low in play; better loan income aims for $48." },
  { id: "f18", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 15: first monthly options expiry of 2027. Markets are closed Mon Jan 18 for Martin Luther King Jr. Day [StockTitan]", tickers: "SPY · QQQ · IWM",
    rec: "WATCH: close or roll January positions before the long weekend." },
  // ---- CONSUMER
  { id: "c2", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 30: Lennar −4.2% to its lowest close since July 2020; the homebuilder ETF ITB −2.4%, and another −1.4% on Thursday [TheStreet Pro; Yahoo Finance prices]", tickers: "LEN · ITB · DHI",
    rec: "AVOID: higher yields and copper both raise costs. RSI is 23, so do not short the low." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 31: travel stocks fell as oil jumped. Norwegian −5.1%, the worst in the S&P 500; United −4.2%, Carnival −4.0%, Delta −3.3% [TheStreet Pro]", tickers: "NCLH · UAL · CCL · DAL",
    rec: "WATCH: these rebound fast if the Iran threat fades. Delta's Jan 12 report is the next test." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Thu Dec 31: AP reported that Trump signed the ban on Chinese vehicles for at least 15 years. GM −0.4% and Ford −0.3% on a weak day [AP via BNN Bloomberg; Yahoo Finance prices]", tickers: "GM · F · TSLA",
    rec: "HOLD: the ban was already priced. GM is up 5.5% in a month." },
  { id: "c5", ind: "consumer", dayIdx: 4, future: true, impact: 3, dir: "BULLISH", conf: 1,
    basis: "Revisions: consensus rose to 481,871 from about 477,000 before late-December updates; the median is 484,831 [Drive Tesla; Admiral Markets]. One signal; the stock's 7% rise in 10 sessions raises the bar",
    headline: "Sat Jan 2 (ESTIMATED from past pattern; priced Mon Jan 4): Tesla Q4 deliveries. Tesla's own compiled consensus is 481,871; Q3 was 486,532 [Drive Tesla; Electrek]", tickers: "TSLA · RIVN",
    rec: "WATCH: about 490,000 clears the bar; below about 470,000 would be sold. No play on one signal." },
  { id: "c6", ind: "consumer", dayIdx: 7, future: true, impact: 1, dir: "BEARISH", conf: 2,
    basis: "Revisions: 11 cuts against 2 increases in 30 days, EPS to $1.25 from $1.27 [Yahoo Finance estimates]; drift: −1.1% in 10 sessions against +3.9% for SPY [Yahoo Finance prices]",
    headline: "Tue Jan 5 BMO (date confirmed on Yahoo Finance): RPM International FQ2. Consensus EPS is $1.25", tickers: "RPM · SHW",
    rec: "WATCH: a paint-and-coatings read on housing. A miss extends the 20-day low of $98.04; a beat aims for the 50-day near $103." },
  { id: "c8", ind: "consumer", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 AMC (CONFIRMED by two calendars): Constellation Brands FQ3, the only S&P 500 report of the week. Consensus EPS is $2.72 against $3.06 a year ago [TheStreet Pro; Yahoo Finance estimates]", tickers: "STZ · TAP",
    rec: "WATCH: the stock is at a 20-day low of $127.32, but estimates are flat, so no lean." },
  { id: "c10", ind: "consumer", dayIdx: 9, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Jan 7 BMO (date confirmed on Yahoo Finance): Lamb Weston FQ2. Consensus EPS is $0.87, with nine increases and no cuts in 30 days", tickers: "LW · CAG",
    rec: "WATCH: the lean from Thursday's report is withdrawn. Estimates are rising but the stock is at a 20-day low, so the signals disagree." },
  { id: "c11", ind: "consumer", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 11: the ICR consumer conference opens (Jan 11–13, CONFIRMED by ICR), alongside the NRF retail show (Jan 10–12) [ICR; NRF]", tickers: "XRT · TGT · NKE",
    rec: "WATCH: companies often update holiday sales here. Avoid short-dated retail options across it." },
  { id: "c12", ind: "consumer", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 12, call 10:00 am ET (CONFIRMED by the company): Delta Air Lines Q4. Consensus EPS is $1.37 on revenue of $19.6B; guidance is $1.15–1.65 [FourWeekMBA citing Delta; Yahoo Finance estimates]", tickers: "DAL · UAL · AAL",
    rec: "WATCH: four estimate increases against one cut, yet the average slipped from $1.43, so no lean. Fuel is the swing factor." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "IWM", name: "iShares Russell 2000 ETF", rank: 1, spot: "$259.94 (Dec 31 close, −0.96%; after-hours ~$259.30, −0.25%; no pre-market on the holiday) [Yahoo Finance / StockAnalysis]", sentiment: "Bearish",
    catalyst: "ISM and job openings Tue Jan 5 · jobs Fri Jan 8 (CONFIRMED), 60K expected · CPI Jan 13 (CONFIRMED) · bank earnings from Jan 14 · Fed decision Jan 27, hike 87% priced · no earnings; last ex-dividend Dec 15",
    iv: "IV ~17.5% ATM (Feb 19) · 30-day IV 17.5%, IVR 15 (one-year range 14.6–34.2%) [OptionCharts] · implied move n/a (no single earnings event) · 1σ to Feb 19 ±$16.67 (±6.4%, 49 days)",
    liq: "A — 30d avg ~1.81M contracts/day, 20d avg ~22.9M shares/day; OI 2,163 / 2,534 on the Feb $277C / $282C, 37,638 / 16,987 / 27,788 on the Feb $260P / $245P / $255P; legs 1.3–9.0% wide ($0.05–0.11) at the Dec 31 close [OptionCharts chain; Yahoo Finance]",
    thesis: "CARRIED, re-checked, strikes re-set; it has fallen 1.0% since Thursday's report. Small caps remain the weakest major index: −2.6% in five sessions and −5.7% in a month, 4.3% under the 50-day ($271.62) and 7.4% under the 200-day ($280.70), RSI 39. Yields at 5.20% and 2.8 hikes priced for 2027 hurt small borrowers most. Targets $256.57 (December closing low), then $250. Risk: put volume is already twice call volume, tax-loss selling is over, and a weak jobs report or soft CPI could start a squeeze. Invalid on a close above $268. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $277C / buy $282C (mids 1.11 − 0.555) · Feb 19 '27 · credit $0.56 · capital ~$444 · max profit ~$56 · BE $277.56 · R:R 1:0.13 · POP ~85% · exit +50% (buy back ~$0.28) / stop on a close above $277; close by Feb 12 (7 days to expiry) — income tier: short strike 1.02σ above spot (Δ 0.15) and above December's $276.71 closing high, so it can survive a bounce; thin payoff, keep it small" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $260P / sell $245P (mids 6.21 − 2.42) · Feb 19 '27 · debit $3.79 · capital ~$379 · max profit ~$1,121 · BE $256.21 · R:R 1:2.96 · POP ~42% · exit +75–100% (~$6.63–7.58) or at $245 / stop −50% (~$1.90) or a close above $268; close by Feb 12 (7 days to expiry) — at-the-money long (Δ −0.47); short leg 0.90σ below, under the $256.57 December closing low" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $255P (mid 4.51) · Feb 19 '27 · debit $4.51 · capital ~$451 · max profit open-ended (~$722 at the 1σ level $243.27) · BE $250.49 · R:R 1:1.60 at 1σ · POP ~29% · exit +75–100% (~$7.89–9.02) / stop −50% (~$2.25) or a close above $268; close by Feb 9 (10 days to expiry) — long put allowed because IV rank is only 15; Δ −0.36; doubles as a portfolio hedge if the S&P 500 breaks 7,218" },
    ] },
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 2, spot: "$77.79 (Dec 31 close, −1.74%; after-hours ~$77.87, +0.10%; no pre-market on the holiday) [Yahoo Finance / StockAnalysis]", sentiment: "Bearish",
    catalyst: "ISM Tue Jan 5 · jobs Fri Jan 8 (CONFIRMED) · 10-year sale Jan 12 · CPI and 30-year sale Jan 13 (CPI CONFIRMED) · Fed decision Jan 27, hike 87% priced, 72% chance of two by March [CME FedWatch via TheStreet Pro] · last ex-distribution Dec 18, next about Feb 1 (EST.)",
    iv: "IV ~12.2% ATM (Feb 19) · 30-day IV 11.9%, IVR 40 (one-year range 8.6–16.8%) [OptionCharts] · implied move n/a (no single earnings event) · 1σ to Feb 19 ±$3.48 (±4.5%, 49 days)",
    liq: "A — 30d avg ~626k contracts/day, 20d avg ~32.5M shares/day; OI 13,252 / 10,486 on the Feb $81P / $76P, 34,827 / 18,692 on the $79P / $75P, 43,078 / 43,083 on the $77P / $74P; legs 2.5–7.4% wide ($0.02–0.15) at the Dec 31 close [OptionCharts chain; Yahoo Finance]",
    thesis: "CARRIED, re-checked and re-struck after a 1.7% drop; Thursday's three ideas are all in profit, so take part of those gains. Oil, copper and weak Treasury sales pushed the 10-year to 5.20% and the 30-year to 5.58%. TLT is 3.7% under its 50-day ($80.79) and 6.3% under its 200-day ($83.02). A close below $77.11, the one-year low, opens $75. Risk: RSI is 28 after eleven days of falling long-bond prices, December CPI looks soft (0.0% m/m or lower), and a second negative jobs report would cut hike odds. Better entered on a bounce toward $78.50–79 than at the low. Invalid on a close above $80. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $81P / sell $76P (mids 3.525 − 0.64) · Feb 19 '27 · debit $2.89 · capital ~$289 · max profit ~$211 · BE $78.11 · R:R 1:0.73 · POP ~55% · exit +50–70% (~$4.33–4.91) or at $76 / stop −50% (~$1.45) or a close above $80; close by Feb 12 (7 days to expiry) — in-the-money long (Δ −0.76) with breakeven above spot, so TLT only has to stay near $78; short leg 0.51σ below" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $79P / sell $75P (mids 1.985 − 0.42) · Feb 19 '27 · debit $1.57 · capital ~$157 · max profit ~$243 · BE $77.43 · R:R 1:1.55 · POP ~47% · exit +75–100% (~$2.75–3.14) or at $75 / stop −50% (~$0.79) or a close above $80; close by Feb 12 (7 days to expiry) — near-the-money long (Δ −0.60); short leg 0.80σ below, past the $77.11 one-year closing low" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $77P / sell $74P (mids 0.965 − 0.27) · Feb 19 '27 · debit $0.70 · capital ~$70 · max profit ~$230 · BE $76.30 · R:R 1:3.29 · POP ~34% · exit +75–100% (~$1.22–1.40) or at $74 / stop −50% (~$0.35) or a close above $80; close by Feb 12 (7 days to expiry) — a spread, not a long put, because IV rank has risen to 40; pays only if the one-year low breaks (long Δ −0.38, short leg 1.09σ)" },
    ] },
  { ticker: "SMH", name: "VanEck Semiconductor ETF", rank: 3, spot: "$431.04 (Dec 31 close, −1.40%; after-hours ~$430.33, −0.16%; no pre-market on the holiday) [Yahoo Finance / StockAnalysis]", sentiment: "Bearish",
    catalyst: "China's answer to the chip export act, possible any day · China's rare-earth pause ends Sun Jan 10 · Samsung preliminary results ~Jan 8 (EST.) · TSMC results Thu Jan 14 (CONFIRMED) · Nvidia about Feb 24 (EST.), after expiry · last ex-dividend Dec 29",
    iv: "IV ~44.9% ATM (Feb 19) · 30-day IV 44.5%, IVR 37 (one-year range 29.3–70.8%) [OptionCharts] · implied move n/a (a fund; holdings report on different days) · 1σ to Feb 19 ±$70.91 (±16.5%, 49 days)",
    liq: "A — 30d avg ~226k contracts/day, 20d avg ~8.7M shares/day; OI 2,276 / 872 on the Feb $450P / $420P, 5,409 / 5,222 on the $430P / $400P, 1,847 / 3,016 on the $410P / $380P; legs 2.3–8.8% wide ($0.35–2.10) at the Dec 31 close, so use limit orders at the mid [OptionCharts chain; Yahoo Finance]",
    thesis: "NEW, replacing GLD. Chips are the weakest large group: SMH lost 4.6% in five sessions and 7.7% in a month, 8.0% under its 50-day ($468.41) and 18.7% under its 200-day ($530.31), RSI 44. Micron has fallen nine days in a row, the export act lands now and China's reply is still open. Put volume on Thursday was three times call volume. Targets $409.58 (December closing low), then $400. Risk: a nine-day Micron slide often snaps back, Micron estimates are still rising, and strong TSMC spending plans on Jan 14 would lift the group. Invalid on a close above $455. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $450P / sell $420P (mids 37.10 − 22.80) · Feb 19 '27 · debit $14.30 · capital ~$1,430 · max profit ~$1,570 · BE $435.70 · R:R 1:1.10 · POP ~56% · exit +75–100% (~$25.03–28.60) or at $420 / stop −50% (~$7.15) or a close above $455; close by Feb 12 (7 days to expiry) — in-the-money long (Δ −0.57) with breakeven above spot; short leg only 0.16σ below. Close to the $1,500 cap, so one contract" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $430P / sell $400P (mids 26.875 − 15.475) · Feb 19 '27 · debit $11.40 · capital ~$1,140 · max profit ~$1,860 · BE $418.60 · R:R 1:1.63 · POP ~46% · exit +75–100% (~$19.95–22.80) or at $400 / stop −50% (~$5.70) or a close above $455; close by Feb 12 (7 days to expiry) — at-the-money long (Δ −0.45); short leg 0.44σ below, just under the $409.58 December closing low" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $410P / sell $380P (mids 18.725 − 10.25) · Feb 19 '27 · debit $8.48 · capital ~$848 · max profit ~$2,152 · BE $401.52 · R:R 1:2.54 · POP ~36% · exit +75–100% (~$14.84–16.96) or at $380 / stop −50% (~$4.24) or a close above $455; close by Feb 12 (7 days to expiry) — pays if the December low breaks (long Δ −0.34, short leg 0.72σ); a spread because one long $400 put would cost more than the $1,500 cap" },
    ] },
  { ticker: "PLTR", name: "Palantir Technologies", rank: 4, spot: "$210.54 (Dec 31 close, −1.12%; after-hours ~$209.18, −0.65%; no pre-market on the holiday) [Yahoo Finance / Morningstar]", sentiment: "Bullish",
    catalyst: "Q4 earnings about Mon Feb 1 AMC (EST. [StockAnalysis]), before the February expiry · cons. EPS $0.52 / rev $2.67B, against $0.25 EPS a year ago · pays no dividend",
    iv: "IV ~58.4% ATM (Feb 19) · 30-day IV 48.7%, IVR 27 (one-year range 40.1–72.0%) [OptionCharts] · implied earnings move about ±13% (1σ, ESTIMATE from the Jan 29 to Feb 19 IV gap) vs. hist. n/a this run · 1σ to Feb 19 ±$45.05 (±21.4%, 49 days)",
    liq: "A — 30d avg ~275k contracts/day, 20d avg ~17.6M shares/day; OI 6,803 / 6,707 / 8,137 / 6,734 / 5,425 on the Feb $200C / $210C / $220C / $230C / $240C; legs 2.5–5.3% wide ($0.35–0.60) at the Dec 31 close [OptionCharts chain; Yahoo Finance]",
    thesis: "CARRIED, re-checked and re-struck; it slipped 1.1% on a day 439 S&P 500 stocks fell. Palantir is up 1.3% in five sessions while the index lost 1.5%, and sits 15.8% above its 50-day ($181.89), RSI 68. Consensus EPS rose to $0.52 from $0.46 in 60 days (17 increases, 1 cut in 30 days), and William Blair puts its Pentagon AI contract at a $1.1B yearly run rate. Target $230. Risk: it trades near 124 times 2026 earnings [Motley Fool], is stretched after a 17% month, and a risk-off market hits expensive stocks first. Better near $205–208 than on a gap up. Invalid on a close below $200. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $200C / sell $220C (mids 24.20 − 14.225) · Feb 19 '27 · debit $9.98 · capital ~$998 · max profit ~$1,002 · BE $209.98 · R:R 1:1.00 · POP ~46% · exit +75–100% (~$17.46–19.96) or at $220 / stop −50% (~$4.99) or a close below $200; close by Feb 12 (7 days to expiry) — in-the-money long (Δ 0.64) with breakeven just under spot; short leg 0.21σ away. The put credit spread was dropped because its $190 leg is now 12% wide" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $210C / sell $230C (mids 18.875 − 10.45) · Feb 19 '27 · debit $8.43 · capital ~$843 · max profit ~$1,157 · BE $218.43 · R:R 1:1.37 · POP ~39% · exit +75–100% (~$14.75–16.86) or at $230 / stop −50% (~$4.21) or a close below $200; close by Feb 12 (7 days to expiry) — at-the-money long (Δ 0.56), short leg 0.43σ away; selling the $230 call offsets most of the earnings volatility. Held through the report by design" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $220C / sell $240C (mids 14.225 − 7.55) · Feb 19 '27 · debit $6.68 · capital ~$668 · max profit ~$1,332 · BE $226.68 · R:R 1:1.99 · POP ~33% · exit +75–100% (~$11.69–13.36) or at $240 / stop −50% (~$3.34) or a close below $200; close by Feb 12 (7 days to expiry) — needs a break of the $216.19 intraday high; a spread because February IV already prices the report (long Δ 0.47, short leg 0.65σ)" },
    ] },
  { ticker: "FCX", name: "Freeport-McMoRan", rank: 5, spot: "$56.30 (Dec 31 close, +12.53%; after-hours ~$56.00, −0.53%; no pre-market on the holiday) [Yahoo Finance / Swingfolio]", sentiment: "Bullish",
    catalyst: "US refined-copper tariff of 15% in force Jan 1, rising to 30% in 2028 · Q4 earnings about Thu Jan 21 BMO (EST. [StockAnalysis; Yahoo Finance]) · cons. EPS $0.97 / rev $8.95B, against $0.47 EPS a year ago · ex-dividend Jan 15",
    iv: "IV ~45.2% ATM (Feb 19) · 30-day IV 45.4%, IVR 26 (one-year range 38.3–65.8%) [OptionCharts] · implied earnings move n/a: the chain shows no clear earnings bump, hist. n/a this run · 1σ to Feb 19 ±$9.32 (±16.6%, 49 days)",
    liq: "A — 30d avg ~40.5k contracts/day, 20d avg ~13.4M shares/day; OI 1,990 on the Feb $50C, 2,192 on the $55C, 1,767 on the $60C; legs 3.1–9.5% wide ($0.07–0.75) at the Dec 31 close, near the limit on the $50C and $55C, so use limit orders at the mid [OptionCharts chain; Yahoo Finance]",
    thesis: "NEW, replacing DIS. Freeport makes about 70% of US refined copper and prices it off Comex, which jumped about 10% on the tariff. The stock closed at a 20-day high, 1.5% above its 50-day ($55.47) but 11.1% under its 200-day ($63.34), RSI 60; calls were 78% of Thursday's option volume. Goldman kept its Buy and $83 target. Target $60, then $63. Risk: you buy after a 12.5% jump, large US stockpiles may cap the premium, consensus EPS slipped to $0.97 from $1.02 in 30 days, Wells Fargo cut it to Equal Weight on Dec 14, and the rest of the market is weak. Better on a dip toward $54–55. Invalid on a close below $52. Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM, wide)", text: "Buy $50C / sell $60C (mids 7.925 − 2.285) · Feb 19 '27 · debit $5.64 · capital ~$564 · max profit ~$436 · BE $55.64 · R:R 1:0.77 · POP ~50% · exit +50–75% (~$8.46–9.87) or at $60 / stop −50% (~$2.82) or a close below $52; close by Feb 12 (7 days to expiry) — deep in-the-money long (Δ 0.78) with breakeven below spot, so part of the jump can fade; short leg 0.40σ away" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $55C / sell $60C (mids 4.55 − 2.285) · Feb 19 '27 · debit $2.27 · capital ~$227 · max profit ~$273 · BE $57.27 · R:R 1:1.20 · POP ~43% · exit +75–100% (~$3.97–4.54) or at $60 / stop −50% (~$1.14) or a close below $52; close by Feb 12 (7 days to expiry) — near-the-money long (Δ 0.60), short leg 0.40σ away at the first target" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $60C (mid 2.29) · Feb 19 '27 · debit $2.29 · capital ~$229 · max profit open-ended (~$333 at the 1σ level $65.62) · BE $62.29 · R:R 1:1.46 at 1σ · POP ~24% · exit +75–100% (~$4.01–4.58) / stop −50% (~$1.15) or a close below $52; close by Feb 9 (10 days to expiry) — long call allowed because IV rank is 26; Δ 0.39; needs follow-through toward the $63.34 200-day average" },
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
// today line sits on the boundary between Jan 1 and Jan 2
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Friday, Jan 1 2027 — Week-ahead edition (NYSE closed for New Year&apos;s Day), built ~2 am ET; stock and option quotes = Thu Dec 31 close (S&amp;P 500 −0.90% to 7,265.61); no pre-market today, so no premium is re-estimated; regime RISK-OFF</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Jan 1)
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
