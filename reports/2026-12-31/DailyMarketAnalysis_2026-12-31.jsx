import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Thursday, December 31, 2026 — trading-day edition, built ~2 am ET (cash pre-market not yet open).
 * Closes, volume, moving averages and RSI computed from one year of Yahoo Finance daily data (Wed Dec 30 close), closes cross-checked on StockAnalysis.
 * Option bid/ask, open interest, IV and delta from the OptionCharts chain (Jan 15 '27 and Feb 19 '27, Dec 30 close). 1σ and POP use 15 and 50 days.
 * No option premium was re-priced: after-hours prices of all five plays were within 0.4% of the close.
 * Regime: NEUTRAL, one notch from risk-off (S&P 500 7,331.44, under its 50-day 7,387 and 200-day 7,402; VIX 16.82 under VIX3M 19.12; 10-year ~5.06%,
 * 2s10s ~+21 bp; dollar index ~107.0; January Fed hike 85% priced; Russell 2000 ETF 6.5% under its 200-day).
 * Window: last 3 days (Dec 28) → coming 2 weeks (Jan 14).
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

// 18-day axis: Dec 28 .. Jan 14 (last 3 days → coming 2 weeks). Today = index 3 (Dec 31).
const DAYS = [
  { idx: 0, date: "Dec 28", dow: "Mon" },
  { idx: 1, date: "Dec 29", dow: "Tue" },
  { idx: 2, date: "Dec 30", dow: "Wed" },
  { idx: 3, date: "Dec 31", dow: "Thu" }, // TODAY
  { idx: 4, date: "Jan 1", dow: "Fri" },
  { idx: 5, date: "Jan 2", dow: "Sat" },
  { idx: 6, date: "Jan 3", dow: "Sun" },
  { idx: 7, date: "Jan 4", dow: "Mon" },
  { idx: 8, date: "Jan 5", dow: "Tue" },
  { idx: 9, date: "Jan 6", dow: "Wed" },
  { idx: 10, date: "Jan 7", dow: "Thu" },
  { idx: 11, date: "Jan 8", dow: "Fri" },
  { idx: 12, date: "Jan 9", dow: "Sat" },
  { idx: 13, date: "Jan 10", dow: "Sun" },
  { idx: 14, date: "Jan 11", dow: "Mon" },
  { idx: 15, date: "Jan 12", dow: "Tue" },
  { idx: 16, date: "Jan 13", dow: "Wed" },
  { idx: 17, date: "Jan 14", dow: "Thu" },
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
  { id: "t2", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 29: Micron −4.5%, the worst stock in the S&P 500, and the Philadelphia Semiconductor Index −1.9% [TheStreet Pro]", tickers: "MU · SMH · NVDA · AVGO",
    rec: "WATCH: SMH is 7% under its 50-day average. Do not buy dips before China answers the export act." },
  { id: "t3", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 29: Alphabet −1.6% after disclosing that a hacker copied code from two Gemini models; it lost another 1.2% on Wednesday to $282.05 [TheStreet Pro; Yahoo Finance prices]", tickers: "GOOGL · META",
    rec: "HOLD: 15% under its 200-day average, with no sign of a floor yet." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 30: cybersecurity rallied in a falling market on the Gemini code theft. Rubrik +10.2%, Okta +4.8%, CrowdStrike +3.4%, Fortinet +3.3%, Palo Alto +3.0% [TheStreet Pro; StockTitan]", tickers: "RBRK · OKTA · CRWD · FTNT · PANW",
    rec: "HOLD: do not chase. Palo Alto is 31% and Fortinet 36% above the 50-day average, with RSI at 76 and 78." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 30: Palantir +2.1% to $212.92, a one-year closing high, on the cybersecurity theme and an analyst call that its Pentagon AI revenue will double in 2027 [Benzinga; Yahoo Finance/Stocktwits; StockAnalysis]", tickers: "PLTR",
    rec: "BUY with defined risk (new bullish play). Michael Burry is short from about $208, so keep the stop at $200." },
  { id: "t6", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 30: Nvidia −2.5%, Micron −2.0%, Lam Research −3.0% and CoreWeave −4.7% ahead of Friday's China chip restrictions. Semiconductors took about 18 of the S&P 500's 62 lost points [TheStreet Pro; Eurasia Business News; StockTitan]", tickers: "NVDA · MU · LRCX · AMAT · CRWV",
    rec: "AVOID new longs into the export-act start and a possible reply from China." },
  { id: "t7", ind: "tech", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): the chip export act takes effect. China has vowed countermeasures without naming any; its advisers expect small first steps, while Reuters reported that broad rare-earth curbs are being weighed. First priced Mon Jan 4 [Quartz; LetsDataScience; Archyde]", tickers: "SMH · NVDA · AMAT · LRCX · MP",
    rec: "WATCH: a named measure would test SMH's $410 December low; silence or a mild step helps chips." },
  { id: "t8", ind: "tech", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: AMD's CES event at 1:00 pm ET (Jack Huynh), then Intel at 6:00 pm ET. Nvidia has no official keynote; a separate Jensen Huang event is a press report only [AIStockWire; Montavio; The Shortcut]", tickers: "AMD · INTC · NVDA",
    rec: "WATCH: product news can squeeze chip shorts. No position on a keynote alone." },
  { id: "t9", ind: "tech", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: up to 303M more Anthropic shares become eligible for sale; tranches of up to 353M follow on Jan 19 and Feb 2 [Highwire; Admiral Markets; Yahoo Finance]. ANT closed at $153.37 (+2.0%)", tickers: "ANT",
    rec: "WATCH: do not chase into new supply. Eligible does not mean sold." },
  { id: "t10", ind: "tech", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: CES 2027 opens (Jan 6–9, CONFIRMED). Qualcomm's Cristiano Amon speaks at 1:40 pm ET; Lenovo's 8:00 pm ET keynote features AMD's Lisa Su and Intel's Lip-Bu Tan [The Shortcut]", tickers: "QCOM · AMD · INTC · NVDA",
    rec: "WATCH only: a lighter catalyst than in years with an Nvidia keynote." },
  { id: "t11", ind: "tech", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7 BMO (CONFIRMED by the company): TD Synnex FQ4. Consensus EPS is $6.01 on revenue of $22.25B, against $5.99 a month ago [Business Wire; Yahoo Finance estimates]", tickers: "SNX · DELL · HPE",
    rec: "WATCH: the stock is at a 20-day high, so the bar is up. The estimate change is too small for a lean." },
  { id: "t12", ind: "tech", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "About Fri Jan 8 (ESTIMATED from last year's Jan 8 release; no date announced): Samsung Electronics' preliminary Q4 results [Samsung Newsroom]", tickers: "MU · SMH",
    rec: "WATCH: a hard number on memory profits. A miss extends Micron's slide; a beat could end it." },
  { id: "t13", ind: "tech", dayIdx: 17, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Jan 14, 1:00 am ET (CONFIRMED by the company): TSMC Q4 results. Guidance is revenue of $52.3–54.3B and a gross margin of 65–67% [TSMC IR]", tickers: "TSM · NVDA · AVGO · SMH",
    rec: "WATCH: 2027 spending plans set the tone for the whole chip group. Avoid short-dated chip bets into it." },
  { id: "e1", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 28: natural gas had its worst day since February, down about 14% to $2.96 on warm forecasts. Expand Energy −4.4%, EQT −3.6% [TheStreet Pro]", tickers: "UNG · EXE · EQT",
    rec: "AVOID: a weather-driven market in thin holiday trading." },
  { id: "e2", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 29: energy was the only rising sector (+1.3%), led by refiners. Valero, Phillips 66 and Marathon Petroleum each gained about 3% [TheStreet Pro]", tickers: "VLO · MPC · PSX · XLE",
    rec: "HOLD: refiners held most of the gain on Wednesday." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 30: EIA reported a crude build of 4.96M barrels to 428.3M, against an expected 2.1M draw. WTI settled −3.3% at $76.36, Brent −2.6% at $87.03; XLE −0.7% [EIA; TheStreet Pro; StockAnalysis]", tickers: "USO · XLE · CVX",
    rec: "WATCH: supply set the price on Wednesday, but the overnight Iran report reversed it." },
  { id: "e4", ind: "energy", dayIdx: 3, future: false, impact: 3, dir: "BULLISH",
    headline: "TODAY Thu Dec 31, overnight: WTI up about 3.8% to $79.28 and Brent (new front contract) up 3.7% to $87.43 after the New York Times said Trump is weighing major new strikes on Iran. No decision has been made; Houthi attacks on Saudi sites continue [Reuters via Global Banking & Finance; Axios]", tickers: "USO · XLE · CVX · XOM",
    rec: "WATCH: do not chase the gap. A strike lifts XLE toward $64; a denial returns crude to $76." },
  { id: "e6", ind: "energy", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Weekend of Jan 2–3: possible US decision on Iran strikes while markets are closed. Axios says Trump met his security team on Wednesday evening and options are ready; timing and scale are open [Axios; Bloomberg]", tickers: "USO · XLE · GLD · SPY",
    rec: "WATCH: size every position for a Monday gap. Strikes favour oil; talks would remove the premium quickly." },
  { id: "e7", ind: "energy", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6, 10:30 am ET (standard Wednesday schedule): EIA weekly crude inventories, after a 4.96M-barrel build [EIA]", tickers: "USO · XLE · CVX",
    rec: "WATCH: a second large build supports the 2027 surplus case; a draw helps XLE hold $62." },
  { id: "h1", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 29: Moderna +6.9%, the best stock in the S&P 500; it added 3.5% on Wednesday to $259.88 [TheStreet Pro; Yahoo Finance prices]", tickers: "MRNA",
    rec: "HOLD: the stock trades at twice its 200-day average, so take partial profits rather than add." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 30: Abbott +4.2% to $111.44 after Medicare set the 2027 payment for its Cologuard Plus test near $745, up 26% from $592; the draft had proposed a cut to about $504 [Yahoo Finance; Investing.com; TheStreet Pro]", tickers: "ABT",
    rec: "BUY dips toward $108 in shares. Its options average only about 7,000 contracts a day, too thin for a play here." },
  { id: "h3", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 30: the FDA extended its review of Cogent's bezuclastinib in non-advanced systemic mastocytosis by three months to Mar 30, to set up a safety programme for liver risk. The stock lost 1.8% [Stocktwits; MLQ; Yahoo Finance prices]", tickers: "COGT",
    rec: "HOLD: a delay, not a rejection. No position on a single-outcome binary." },
  { id: "h4", ind: "health", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): Medicare's negotiated prices for 15 more drugs take effect (CONFIRMED). Ozempic falls to $274 a month from a $959 list price [CMS; NBC News]", tickers: "NVO · LLY · GSK",
    rec: "HOLD: the prices have been public since November 2025." },
  { id: "h6", ind: "health", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 11: the J.P. Morgan Healthcare Conference opens (Jan 11–14). Vertex, Regeneron, Biogen and Sanofi are listed for the first day [conference tracker on GitHub; Merlin Trader]", tickers: "XBI · VRTX · REGN · BIIB",
    rec: "WATCH: deals and revenue pre-announcements cluster on the opening Monday. XBI is at a 20-day low." },
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 28: the November goods trade deficit hit a record $162.7B against $145.6B expected. The 2-year and 5-year Treasury sales both came in weak. S&P 500 −0.2% [TheStreet Pro]", tickers: "TLT · SPY · SHY",
    rec: "SELL rallies in long bonds with defined risk (TLT play)." },
  { id: "f2", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 29: the $44B 7-year sale cleared at 4.985% with a 1.5 bp tail, the largest since December 2023; indirect demand of 50.5% was the lowest since February 2021 [TheStreet Pro]", tickers: "TLT · IEF",
    rec: "SELL rallies: TLT made another 20-day low on Wednesday." },
  { id: "f3", ind: "finance", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 29: the S&P 500's 50-day average closed below its 200-day, the first 'death cross' since April 2025. The index fell 0.3% to 7,393 [TheStreet Pro]", tickers: "SPY · DIA",
    rec: "HOLD: a lagging signal. The level that matters is 7,300, Wednesday's intraday low." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 30: minutes of the December Fed meeting. Almost all officials see further rate increases as likely appropriate, and a couple favoured a half-point move. A January hike stays 85% priced [StockTitan/CME FedWatch; Eurasia Business News]", tickers: "TLT · IWM · GLD · SPY",
    rec: "SELL rallies in rate-sensitive assets with defined risk. No timing was given, so data can still move the odds." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 30: S&P 500 −0.84% to 7,331.44, a third straight fall; Dow −0.98%, Russell 2000 −1.53%. All 11 sectors fell, 431 of the index's stocks declined and VIX rose to 16.82. Chicago PMI dropped to 53.9 from 57.4 [TheStreet Pro; Yahoo Finance prices]", tickers: "SPY · IWM · DIA · QQQ",
    rec: "HOLD cash for a better entry. Regime NEUTRAL, one notch from RISK-OFF; a close under 7,300 tips it." },
  { id: "f6", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 30: the regional-bank ETF KRE −1.8% to $60.10, a one-year closing low. It is down 13% in a month on a flat yield curve, weak commercial-property loans and heavy short selling [24/7 Wall St.; Kalkine; Yahoo Finance prices]", tickers: "KRE · IWM · FLG",
    rec: "AVOID buying the dip, and do not short it here either: RSI is 25 and short interest doubled since August." },
  { id: "f7", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Thu Dec 31, 8:30 am ET: weekly jobless claims, forecast 185,000–190,000 after 181,000. Stocks trade a full day, bonds close at 2:00 pm ET. S&P 500 futures were about 0.2% lower at 1 am ET [Seeking Alpha; Trading Economics; Yahoo Finance]", tickers: "SPY · TLT · IWM",
    rec: "HOLD: thin volume. A close under 7,344.73 makes December the S&P 500's fourth straight losing month." },
  { id: "f9", ind: "finance", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 4: first session of 2027. It prices Tesla's deliveries, any reply from China and any Iran news at once. Construction spending at 10:00 am ET [Jorgai; Admiral Markets]", tickers: "SPY · QQQ · IWM",
    rec: "WATCH: let the first hour settle before adding risk." },
  { id: "f10", ind: "finance", dayIdx: 8, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Jan 5, 10:00 am ET: December ISM manufacturing (55.4 in November) and November job openings (7.7M in October). No Street consensus was found [Admiral Markets; bfcfinance]", tickers: "TLT · IWM · XLI · SPY",
    rec: "WATCH prices paid (70.2 last time): a hot number hits bonds, a weak one squeezes the TLT and IWM shorts." },
  { id: "f11", ind: "finance", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 AMC (CONFIRMED by the company): Jefferies FQ4 results [Business Wire]", tickers: "JEF · GS · MS",
    rec: "WATCH: a first read on deal fees before the big banks on Jan 14. The stock is 18% under its 200-day average." },
  { id: "f12", ind: "finance", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7: trade balance and jobless claims at 8:30 am ET, ISM services at 10:00 am ET [Jorgai; Admiral Markets]", tickers: "SPY · TLT · XLI",
    rec: "WATCH services prices, the stickiest part of the inflation the Fed is fighting." },
  { id: "f13", ind: "finance", dayIdx: 11, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Jan 8, 8:30 am ET (CONFIRMED, BLS schedule): December jobs report, after −6,000 payrolls and 4.0% unemployment. No consensus has been published yet [Regards of Wall Street; Admiral Markets]", tickers: "TLT · SPY · IWM · GLD",
    rec: "WATCH: another negative print with unemployment at 4.2% would threaten the January hike and squeeze all three bearish plays." },
  { id: "f14", ind: "finance", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Sun Jan 10 (CONFIRMED, MOFCOM Announcement 58): China's pause on six rare-earth and related export controls expires. No renewal has been published [APA Engineering; Monoscope; MashBond]", tickers: "MP · FXI · SMH",
    rec: "WATCH: a lapse would be the quietest way to answer the chip act; a renewal would sink the rare-earth trade." },
  { id: "f15", ind: "finance", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 12: 10-year note reopening, after a 3-year sale on Jan 11 (tentative Treasury schedule) [fedratecalc; tbilldesk]", tickers: "TLT · IEF",
    rec: "WATCH: three weak sales in a row this week make this the next test of demand." },
  { id: "f16", ind: "finance", dayIdx: 16, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Jan 13, 8:30 am ET (CONFIRMED, BLS schedule): December CPI. The Cleveland Fed nowcast is 0.00% m/m and 3.39% y/y, core +0.24%, after 3.7% y/y in November. A 30-year bond sale follows at 1:00 pm ET [Cleveland Fed; Admiral Markets; fedratecalc]", tickers: "TLT · GLD · IWM · SPY",
    rec: "WATCH: the nowcast is soft, a real risk to the bearish trades. Trim before it. No lean without a consensus to compare." },
  { id: "f17", ind: "finance", dayIdx: 17, future: true, impact: 3, dir: "BEARISH", conf: 1,
    basis: "Revisions: consensus EPS fell to $5.81 from $5.86 in 30 days and $5.95 in 90 days, with two cuts and no increases [Yahoo Finance estimates]. One signal",
    headline: "Thu Jan 14 BMO (CONFIRMED): JPMorgan opens bank earnings at about 6:45 am ET, with Wells Fargo, Morgan Stanley and Citigroup the same day. JPMorgan consensus EPS is $5.81. December PPI at 8:30 am ET [Jorgai; Yahoo Finance estimates; Admiral Markets]", tickers: "JPM · WFC · MS · C · XLF",
    rec: "WATCH: a miss breaks $300; strong net interest income and a raised 2027 guide would lift the whole group." },
  { id: "c2", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 29: Uber −3.3% after Kingdom Holding disclosed a partial stake sale. It lost another 1.0% on Wednesday to $58.27, just above its $57.61 December low [Cryptonomist; Nasdaq; Yahoo Finance prices]", tickers: "UBER · LYFT",
    rec: "TAKE partial profits on the bearish play from Wednesday's report: the low is 1% away and most analysts still say Buy." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30: Redbook retail sales rose 12.1% y/y in the week to Dec 26, among the best weeks since 2022, but retail shares fell: Target −2.2%, Macy's −2.7%, Nike −2.8% [TheStreet Pro; Yahoo Finance prices]", tickers: "TGT · WMT · M · NKE",
    rec: "HOLD: strong sales are priced. Wait for company holiday updates from Jan 11." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 30: Lennar −4.2% to $60.63, its lowest close since July 2020; the homebuilder ETF ITB −2.4% to a one-year low [TheStreet Pro; Yahoo Finance prices]", tickers: "LEN · ITB · DHI · TOL",
    rec: "AVOID: margins and orders are falling with mortgage rates above 7%. RSI is 24, so do not short the low." },
  { id: "c5", ind: "consumer", dayIdx: 5, future: true, impact: 3, dir: "BULLISH", conf: 1,
    basis: "Revisions: consensus rose to 481,871 from about 477,000 on Dec 23, and the median estimate is higher at 484,831 [Tesla consensus via Drive Tesla; Admiral Markets]. One signal",
    headline: "Sat Jan 2 (ESTIMATED from past pattern; priced Mon Jan 4): Tesla Q4 deliveries. Tesla's own compiled consensus is 481,871; Q3 was 486,532 [Drive Tesla; Tesla Newswire; Electrek]", tickers: "TSLA · RIVN",
    rec: "WATCH: about 490,000 clears the bar, below about 470,000 would be sold. No play on one signal." },
  { id: "c6", ind: "consumer", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 4 – Tue Jan 5 (ESTIMATED; no company date found): December US auto sales. Cox Automotive forecasts a 16.2M annual rate, up from 15.7M in November [Cox Automotive]", tickers: "GM · F · TM",
    rec: "WATCH: GM is up 7% in a month, so an in-line number is priced." },
  { id: "c7", ind: "consumer", dayIdx: 8, future: true, impact: 1, dir: "BEARISH", conf: 1,
    basis: "Revisions: 11 estimate cuts against 2 increases in 30 days; consensus EPS down to $1.25 from $1.27, and from $1.32 90 days ago [Yahoo Finance estimates]. One signal",
    headline: "Tue Jan 5, about 6:45 am ET (CONFIRMED by the company): RPM International FQ2. Consensus EPS is $1.25 [Business Wire; Yahoo Finance estimates]", tickers: "RPM · SHW",
    rec: "WATCH: a paint-and-coatings read on housing. A miss breaks $98.88 (20-day low); a beat aims for $108." },
  { id: "c8", ind: "consumer", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 BMO (CONFIRMED by the company): Conagra FQ2, call at 9:30 am ET. Consensus EPS is $0.34, unchanged for 60 days [PR Newswire; Yahoo Finance estimates]", tickers: "CAG · GIS · XLP",
    rec: "WATCH: guidance matters more than the quarter. The stock lost 3.3% on Wednesday." },
  { id: "c9", ind: "consumer", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 AMC (listed by two calendars; no company notice retrieved): Constellation Brands FQ3. Consensus EPS is $2.72 on sales of $2.18B, against $3.06 a year ago [TheStreet Pro calendar; StockMarketWatch; Yahoo Finance estimates]", tickers: "STZ · TAP",
    rec: "WATCH: estimates are flat, so no lean, although the stock closed at a 20-day low of $128.14." },
  { id: "c10", ind: "consumer", dayIdx: 10, future: true, impact: 1, dir: "BULLISH", conf: 1,
    basis: "Revisions: 9 estimate increases and no cuts in 30 days; consensus EPS $0.87 against $0.77 90 days ago [Yahoo Finance estimates]. One signal",
    headline: "Thu Jan 7, about 8:00 am ET (CONFIRMED by the company): Lamb Weston FQ2. Consensus EPS is $0.87 [Business Wire; Yahoo Finance estimates]", tickers: "LW · CAG",
    rec: "WATCH only. A beat with raised guidance aims for the 50-day average near $53; a miss breaks $49.68." },
  { id: "c11", ind: "consumer", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 11: the ICR Conference opens in Orlando (Jan 11–13, CONFIRMED). Retailers and restaurants often update holiday sales around it [ICR]", tickers: "XRT · TGT · M · NKE",
    rec: "WATCH: updates come in clusters; avoid short-dated retail options across it." },
  { id: "c12", ind: "consumer", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 12, call 10:00 am ET: Delta Air Lines Q4 results. Consensus EPS is $1.38 on revenue of $19.61B [FourWeekMBA citing Delta's notice; Yahoo Finance estimates]", tickers: "DAL · UAL · AAL",
    rec: "WATCH: four estimate increases against one cut, but the average fell from $1.43, so no lean. Overnight oil gains are a headwind." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 1, spot: "$79.17 (Dec 30 close, −0.35%; after-hours ~$78.97, −0.24%; pre-market not yet open) [Yahoo Finance / StockAnalysis]", sentiment: "Bearish",
    catalyst: "ISM and job openings Tue Jan 5 · jobs Fri Jan 8 (CONFIRMED) · 10-year sale Jan 12 · CPI and 30-year sale Jan 13 (CONFIRMED) · Fed decision Jan 27, hike 85% priced [CME FedWatch via StockTitan] · no earnings; last ex-distribution Dec 18, next about Feb 1 (EST.)",
    iv: "IV ~11.3% ATM (Feb 19) · 30-day IV 10.73%, IVR 26 (one-year range 8.6–16.8%) [OptionCharts] · expected move over 7 days ±$1.15 · 1σ to Feb 19 ±$3.30 (±4.2%, 50 days)",
    liq: "A — 30d avg ~594k contracts/day, 20d avg ~31.1M shares/day; OI 13,273 on the Feb $81P, 37,146 on the Feb $80P, 144,814 on the Feb $78P, 37,911 on the Feb $77P; legs 2.4–4.3% wide ($0.02–0.07) at the Dec 30 close [OptionCharts chain; Yahoo Finance]",
    thesis: "CARRIED, re-checked, strikes re-set. The Fed minutes said almost all officials expect to raise rates further, and this week's 2-, 5- and 7-year sales were all weak. TLT closed at a 20-day low of $79.17, 2.1% under its 50-day ($80.84) and 4.7% under its 200-day ($83.07), RSI 36; the 30-year yield is 5.47%. Targets $78, then $77.11 (one-year closing low). Overnight oil gains add to inflation risk. Risk: the Cleveland Fed nowcast points to a flat December CPI (0.00% m/m), a second negative jobs report would cut hike odds, and an Iran shock could bring safe-haven buying. Invalid on a close above $81. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $81P / sell $77P (mids 2.38 − 0.46) · Feb 19 '27 · debit $1.92 · capital ~$192 · max profit ~$208 · BE $79.08 · R:R 1:1.08 · POP ~50% · exit +75–100% (~$3.36–3.84) or at $77 / stop −50% (~$0.96) or a close above $81; close by Feb 12 (7 days to expiry) — in-the-money long (Δ −0.66) with breakeven almost at spot; short leg 0.66σ below, at the one-year closing low. It runs through jobs, CPI and the Jan 27 Fed decision by design" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $80P / sell $77P (mids 1.69 − 0.46) · Feb 19 '27 · debit $1.23 · capital ~$123 · max profit ~$177 · BE $78.77 · R:R 1:1.44 · POP ~46% · exit +75–100% (~$2.15–2.46) or at $77 / stop −50% (~$0.61) or a close above $81; close by Feb 12 (7 days to expiry) — near-the-money long (Δ −0.56); a cheaper way to the same $77 target (0.66σ)" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $78P (mid 0.74) · Feb 19 '27 · debit $0.74 · capital ~$74 · max profit open-ended (~$139 at the 1σ level $75.87) · BE $77.26 · R:R 1:1.88 at 1σ · POP ~29% · exit +75–100% (~$1.29–1.48) / stop −50% (~$0.37) or a close above $81; close by Feb 9 (10 days to expiry) — long put allowed because IV rank is 26; Δ −0.33, 50 days left; pays most if the $77.11 one-year closing low breaks" },
    ] },
  { ticker: "IWM", name: "iShares Russell 2000 ETF", rank: 2, spot: "$262.45 (Dec 30 close, −1.55%; after-hours ~$262.38, −0.03%; pre-market not yet open) [Yahoo Finance / StockAnalysis]", sentiment: "Bearish",
    catalyst: "ISM Tue Jan 5 · jobs Fri Jan 8 (CONFIRMED) · CPI Jan 13 (CONFIRMED) · bank earnings from Jan 14 · Fed decision Jan 27, hike 85% priced · no earnings; last ex-dividend Dec 15, next not before March (EST.)",
    iv: "IV ~17.4% ATM (Feb 19) · 30-day IV 16.95%, IVR 12 (one-year range 14.6–34.2%) [OptionCharts] · expected move over 7 days ±$5.88 · 1σ to Feb 19 ±$16.95 (±6.5%, 50 days)",
    liq: "A — 30d avg ~1.80M contracts/day, 20d avg ~22.3M shares/day; OI 12,395 on the Feb $270P, 15,465 on the Feb $265P, 24,406 on the Feb $255P, 35,695 on the Feb $250P; legs 1.0–2.2% wide ($0.06–0.10) at the Dec 30 close [OptionCharts chain; Yahoo Finance]",
    thesis: "NEW, replacing UBER. Small caps are the weakest major index: IWM lost 1.55% on Wednesday against 0.90% for SPY and is down 4.1% in a month. It is 3.5% under its 50-day ($271.94) and 6.5% under its 200-day ($280.65), RSI 42. About a third of small-company debt has floating rates against 8% for the S&P 500 [Kalkine], and regional banks (KRE) closed at a one-year low. Options are cheap (IVR 12), so it also works as a portfolio hedge if the S&P 500 breaks 7,300. Targets $256.57 (December closing low), then $250. Risk: short interest is heavy, Citi warned about squeezes, and the S&P 500 has risen in 77% of Januaries after a late-December slip like this one [TheStreet Pro]. Invalid on a close above $270. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $270P / sell $250P (mids 9.79 − 2.77) · Feb 19 '27 · debit $7.02 · capital ~$702 · max profit ~$1,298 · BE $262.98 · R:R 1:1.85 · POP ~53% · exit +75–100% (~$12.29–14.04) or at $250 / stop −50% (~$3.51) or a close above $270; close by Feb 12 (7 days to expiry) — in-the-money long (Δ −0.65) with 50 days, so one bounce does not end the trade; short leg 0.73σ below spot" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $265P / sell $250P (mids 7.11 − 2.77) · Feb 19 '27 · debit $4.34 · capital ~$434 · max profit ~$1,066 · BE $260.66 · R:R 1:2.46 · POP ~47% · exit +75–100% (~$7.59–8.68) or at $250 / stop −50% (~$2.17) or a close above $270; close by Feb 12 (7 days to expiry) — at-the-money long (Δ −0.52); short leg 0.73σ below, under the $256.57 December closing low" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $255P (mid 3.76) · Feb 19 '27 · debit $3.76 · capital ~$376 · max profit open-ended (~$574 at the 1σ level $245.50) · BE $251.24 · R:R 1:1.53 at 1σ · POP ~26% · exit +75–100% (~$6.58–7.52) / stop −50% (~$1.88) or a close above $270; close by Feb 9 (10 days to expiry) — long put allowed because IV rank is only 12; Δ −0.30; doubles as a portfolio hedge if the S&P 500 breaks 7,300" },
    ] },
  { ticker: "DIS", name: "Walt Disney", rank: 3, spot: "$134.86 (Dec 30 close, −0.47%; after-hours ~$134.75, −0.08%; pre-market not yet open) [Yahoo Finance / StockAnalysis]", sentiment: "Bullish",
    catalyst: "FQ1 earnings about Mon Feb 1 (EST. [StockAnalysis]; last year's report was Feb 2), before the February expiry · cons. EPS $2.08 / rev $28.07B, against $1.63 a year ago · next ex-dividend date Jun 11",
    iv: "IV ~30.2% ATM (Feb 19) · 30-day IV 23.08%, IVR 18 (one-year range 19.4–40.4%) [OptionCharts] · implied earnings move roughly ±4–7% (ESTIMATE from the late-January to February IV gap) vs. hist. ±6.2% (Feb −7.4%, May +7.5%, Aug +3.6%; dates inferred from price data, November n/a) · 1σ to Feb 19 ±$15.10 (±11.2%, 50 days)",
    liq: "A — 30d avg ~56.5k contracts/day, 20d avg ~11.4M shares/day; OI 2,801 on the Feb $130C, 3,302 on the Feb $135C, 3,403 on the Feb $140C; legs 4.0–10.0% wide ($0.25–0.65) at the Dec 30 close, so use limit orders at the mid [OptionCharts chain; Yahoo Finance]",
    thesis: "CARRIED, re-checked and re-priced. Disney lost 0.47% on a day the S&P 500 lost 0.84%, and is 1.0% below its one-year closing high ($136.27). It is 9.4% above its 50-day ($123.31), RSI 65. Consensus EPS rose to $2.08 from $1.96 in 60 days (8 increases, 2 cuts in 30 days). 'Avengers: Doomsday' has passed $1.5B worldwide and falls in the quarter to be reported. Target $140–145. Risk: the film's second US weekend fell 68%, the average analyst target is only $140.26, and past reports moved the stock up to 7.5% either way. Invalid on a close below $129. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $130C / sell $140C (mids 9.43 − 4) · Feb 19 '27 · debit $5.43 · capital ~$543 · max profit ~$457 · BE $135.43 · R:R 1:0.84 · POP ~46% · exit +50–75% (~$8.14–9.50) or at $140 / stop −50% (~$2.71) or a close below $129; close by Feb 12 (7 days to expiry) — in-the-money long (Δ 0.66), breakeven close to spot, so a pause after the run does not end the trade; short leg 0.34σ away" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $135C / sell $140C (mids 6.28 − 4) · Feb 19 '27 · debit $2.28 · capital ~$228 · max profit ~$272 · BE $137.28 · R:R 1:1.19 · POP ~41% · exit +75–100% (~$3.99–4.56) or at $140 / stop −50% (~$1.14) or a close below $129; close by Feb 12 (7 days to expiry) — at-the-money long (Δ 0.54); short leg just past the $136.27 one-year closing high; held through the February report by design, loss capped at the debit" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $140C (mid 4.00) · Feb 19 '27 · debit $4.00 · capital ~$400 · max profit open-ended (~$596 at the 1σ level $149.96) · BE $144.00 · R:R 1:1.49 at 1σ · POP ~26% · exit +75–100% (~$7.00–8.00) / stop −50% (~$2.00) or a close below $129; close by Jan 29, before earnings (EST. Feb 1) — long call allowed because IV rank is 18; Δ 0.41; sell into the pre-earnings run-up, not through the report" },
    ] },
  { ticker: "PLTR", name: "Palantir Technologies", rank: 4, spot: "$212.92 (Dec 30 close, +2.11%; after-hours ~$213.62, +0.33%; pre-market not yet open) [Yahoo Finance / StockAnalysis]", sentiment: "Bullish",
    catalyst: "Q4 earnings about Mon Feb 1 (EST. [StockAnalysis]), before the February expiry · cons. EPS $0.52 / rev $2.67B, against $0.25 / $1.41B a year ago · planned single-source FAA contract (notice of Dec 16) · pays no dividend",
    iv: "IV ~56.4% ATM (Feb 19) · 30-day IV 45.24%, IVR 16 (one-year range 40.1–72.0%) [OptionCharts] · ~44.6% ATM (Jan 15) · implied earnings move about ±12.7% (1σ, ESTIMATE from the Jan–Feb IV gap) vs. hist. ±11.2% (last 4: +6.8%, −6.9%, +29.5%, −1.6%; dates inferred from price data) · 1σ to Jan 15 ±$19.26 (±9.0%, 15 days), to Feb 19 ±$44.45 (±20.9%, 50 days)",
    liq: "A — 30d avg ~265k contracts/day, 20d avg ~17.8M shares/day; OI 6,753 on the Feb $210C, 8,215 on the Feb $220C, 6,571 on the Feb $230C, 5,281 on the Feb $240C, 541 on the Jan $192.50P, 6,172 on the Jan $190P; legs 1.2–6.4% wide ($0.06–0.30) at the Dec 30 close [OptionCharts chain; Yahoo Finance]",
    thesis: "NEW, replacing AMZN. Palantir closed at a one-year high of $212.92 while 431 S&P 500 stocks fell, on demand for security and defence software. Consensus EPS rose to $0.52 from $0.46 in 60 days (17 increases, 1 cut in 30 days), and it beat in each of the last four quarters. JPMorgan has a $262 target. Support $204–208, then the 50-day at $181.53; target $230. Risk: it is 17% above its 50-day with RSI 71 after a 26% month, Michael Burry is short from about $208 on valuation, and earnings days have gone both ways. Better on a dip toward $208 than on a gap up. Invalid on a close below $200. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $192.50P / buy $190P (mids 1.74 − 1.4) · Jan 15 '27 · credit $0.34 · capital ~$216 · max profit ~$34 · BE $192.16 · R:R 1:0.16 · POP ~85% · exit +50% (buy back ~$0.17) / stop on a close through $192.50 or a close below $200; close by Jan 8 (7 days to expiry) — income tier: short strike 1.06σ below spot (Δ −0.15), expires before the early-February report; thin payoff, so keep it small" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $210C / sell $230C (mids 20.03 − 11.3) · Feb 19 '27 · debit $8.73 · capital ~$873 · max profit ~$1,127 · BE $218.73 · R:R 1:1.29 · POP ~41% · exit +75–100% (~$15.28–17.46) or at $230 / stop −50% (~$4.37) or a close below $200; close by Feb 12 (7 days to expiry) — near-the-money long (Δ 0.58), short leg 0.38σ away; selling the $230 call offsets most of the earnings volatility. Held through the report by design" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $220C / sell $240C (mids 15.25 − 8.18) · Feb 19 '27 · debit $7.07 · capital ~$707 · max profit ~$1,293 · BE $227.07 · R:R 1:1.83 · POP ~34% · exit +75–100% (~$12.37–14.14) or at $240 / stop −50% (~$3.54) or a close below $200; close by Feb 12 (7 days to expiry) — needs a move past the $216.18 intraday high; a spread rather than a long call because February IV already prices the report (Δ 0.49, short leg 0.61σ)" },
    ] },
  { ticker: "GLD", name: "SPDR Gold Shares", rank: 5, spot: "$322.23 (Dec 30 close, −0.62%; after-hours ~$322.09, −0.04%; pre-market not yet open; spot gold rebounded overnight to ~$3,535 from $3,522) [Yahoo Finance / StockAnalysis]", sentiment: "Bearish",
    catalyst: "Jobs Fri Jan 8 (CONFIRMED) · CPI Wed Jan 13 (CONFIRMED) · Fed decision Jan 27, hike 85% priced · possible US strikes on Iran at any time · no earnings, no dividend",
    iv: "IV ~25.1% ATM (Feb 19) · 30-day IV 25.41%, IVR 25 (one-year range 19.6–42.9%) [OptionCharts] · expected move over 7 days ±$11.50 · 1σ to Feb 19 ±$29.95 (±9.3%, 50 days)",
    liq: "A — 30d avg ~320k contracts/day, 20d avg ~8.1M shares/day; OI 2,780 on the Feb $330P, 17,177 on the Feb $325P, 1,796 on the Feb $315P, 7,972 on the Feb $310P; legs 2.0–2.5% wide ($0.15–0.30) at the Dec 30 close [OptionCharts chain; Yahoo Finance]",
    thesis: "CARRIED, re-checked and ranked last because of Iran. GLD made a one-year closing low of $322.23, 7.5% under its 50-day ($348.29) and 17.1% under its 200-day ($388.52), RSI 36. The dollar index is at a 22-month high near 107 and the Fed is still raising rates; gold is heading for its worst year since 2013. Targets $315, then $310. Risk: strikes on Iran could trigger a sharp squeeze over the long weekend, a soft CPI would help gold, and analysts surveyed by the FT expect about $4,500 an ounce by the end of 2027. If GLD opens more than 1% higher, these premiums are stale, so re-price first. It shares the Fed driver with TLT and IWM, so do not take all three at full size. Invalid on a close above $333. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $330P / sell $310P (mids 15.25 − 6.28) · Feb 19 '27 · debit $8.97 · capital ~$897 · max profit ~$1,103 · BE $321.03 · R:R 1:1.23 · POP ~50% · exit +75–100% (~$15.70–17.94) or at $310 / stop −50% (~$4.49) or a close above $333; close by Feb 12 (7 days to expiry) — in-the-money long (Δ −0.57) and 50 days to absorb an Iran headline spike; short leg 0.41σ below spot" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $325P / sell $310P (mids 12.43 − 6.28) · Feb 19 '27 · debit $6.15 · capital ~$615 · max profit ~$885 · BE $318.85 · R:R 1:1.44 · POP ~47% · exit +75–100% (~$10.76–12.30) or at $310 / stop −50% (~$3.08) or a close above $333; close by Feb 12 (7 days to expiry) — at-the-money long (Δ −0.50); short leg 0.41σ below spot" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $315P (mid 8.00) · Feb 19 '27 · debit $8.00 · capital ~$800 · max profit open-ended (~$1,472 at the 1σ level $292.28) · BE $307.00 · R:R 1:1.84 at 1σ · POP ~32% · exit +75–100% (~$14.00–16.00) / stop −50% (~$4.00) or a close above $333; close by Feb 9 (10 days to expiry) — long put allowed because IV rank is 25; Δ −0.37; pays if gold extends its one-year low" },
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
// today line sits on the boundary between Dec 31 and Jan 1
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Thursday, Dec 31 2026 — trading-day edition, built ~2 am ET (cash pre-market not yet open; S&amp;P 500 futures about −0.2%, crude about +4% overnight on Iran reports); stock and option quotes = Wed Dec 30 close (S&amp;P 500 −0.84% to 7,331.44); regime NEUTRAL, one notch from risk-off</b> · window: last 3 days → next 2 weeks ·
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
