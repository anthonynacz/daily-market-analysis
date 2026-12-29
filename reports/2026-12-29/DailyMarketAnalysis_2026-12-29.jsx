import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Tuesday, December 29, 2026 — trading-day edition, built ~2 am ET (cash pre-market not yet open).
 * Closes, volume, moving averages and RSI computed from one year of Yahoo daily closes (Mon Dec 28 close).
 * Option bid/ask, open interest, IV and delta from the OptionCharts chain (Jan 15 '27 and Feb 19 '27, Dec 28 close). 1σ and POP use 17 and 52 days.
 * Overnight prices are OptionCharts overnight quotes (~1:53 am ET); DIS premiums are ESTIMATES re-priced at $133.90, all others are Dec 28 closing mids.
 * Regime: NEUTRAL (S&P 500 7,418.97, 0.3% above its 50-day and 200-day; VIX 15.43 vs VIX3M 18.25; 10-year ~5.04%, 2s10s +19 bp;
 * dollar index 106.46; January Fed hike 83–85% priced; Russell 2000 4.6% under its 200-day).
 * Window: last 3 days (Dec 26) → coming 2 weeks (Jan 12).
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

// 18-day axis: Dec 26 .. Jan 12 (last 3 days → coming 2 weeks). Today = index 3 (Dec 29).
const DAYS = [
  { idx: 0, date: "Dec 26", dow: "Sat" },
  { idx: 1, date: "Dec 27", dow: "Sun" },
  { idx: 2, date: "Dec 28", dow: "Mon" },
  { idx: 3, date: "Dec 29", dow: "Tue" }, // TODAY
  { idx: 4, date: "Dec 30", dow: "Wed" },
  { idx: 5, date: "Dec 31", dow: "Thu" },
  { idx: 6, date: "Jan 1", dow: "Fri" },
  { idx: 7, date: "Jan 2", dow: "Sat" },
  { idx: 8, date: "Jan 3", dow: "Sun" },
  { idx: 9, date: "Jan 4", dow: "Mon" },
  { idx: 10, date: "Jan 5", dow: "Tue" },
  { idx: 11, date: "Jan 6", dow: "Wed" },
  { idx: 12, date: "Jan 7", dow: "Thu" },
  { idx: 13, date: "Jan 8", dow: "Fri" },
  { idx: 14, date: "Jan 9", dow: "Sat" },
  { idx: 15, date: "Jan 10", dow: "Sun" },
  { idx: 16, date: "Jan 11", dow: "Mon" },
  { idx: 17, date: "Jan 12", dow: "Tue" },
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
  { id: "t1", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "MIXED",
    headline: "Sun Dec 27: President Trump said he will let the Export Controls Modernization Act become law without his signature on Jan 1. It tightens limits on advanced AI-chip sales to China. The first trading reaction faded: the PHLX Semiconductor index opened 1.7% lower on Monday and closed +0.84% [CNBC; Eurasia Business News; TheStreet Pro]", tickers: "SMH · NVDA · LRCX · ASML · MU",
    rec: "HOLD: chips rose on bad news, so yesterday's QQQ hedge is retired. China's reply is the open risk." },
  { id: "t2", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 28: chip-equipment makers led the rebound. ASML +4.3%, Lam Research +3.8%, KLA +2.3%, Broadcom +1.4% to a 20-day closing high of $404.12. Nvidia was flat at $141.85 and Micron fell 1.8% [TheStreet Pro; Yahoo chart data]", tickers: "LRCX · ASML · KLAC · AVGO · MU",
    rec: "WATCH: Lam is still 12% under its 50-day average. A bounce, not yet a trend change." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 28: large tech and internet stocks did the damage: Alphabet −0.9%, Meta −1.1%, Tesla −2.0%, Oracle −1.9%, Apple and Microsoft −0.6%. Communication services was the weakest sector (−1%) [TheStreet Pro; Yahoo chart data]", tickers: "GOOGL · META · ORCL · AAPL · MSFT",
    rec: "HOLD: no company-specific news was found; Amazon held up best (−0.06%)." },
  { id: "t5", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "BULLISH",
    headline: "TODAY Tue Dec 29: Asian shares rebounded in early trade. Kospi +1.9% at 5,238, Nikkei +1.4% at 60,756, Hang Seng +0.9% (at ~1:55 am ET). Nasdaq-100 futures +0.2% [Yahoo chart data; Investing.com]", tickers: "EWY · SMH · MU · QQQ",
    rec: "HOLD: the relief bid argues against new chip shorts today." },
  { id: "t6", ind: "tech", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): the chip export act takes effect without a signature. China's Commerce Ministry has promised 'resolute countermeasures' and Reuters says wider rare-earth curbs, even a ban, are being considered; no measure or date is named. First priced session: Mon Jan 4 [CNBC; Investing.com; qz.com]", tickers: "SMH · NVDA · AMAT · LRCX · MP",
    rec: "WATCH: a named Chinese measure would hit SMH toward its $410 low; silence or a truce signal helps chips. Yesterday's bearish lean is withdrawn because the group rose on the news." },
  { id: "t8", ind: "tech", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: AMD press conference at CES, 1:00 pm ET with Jack Huynh, then Intel's Global Flagship Event at 6:00 pm ET. A Jensen Huang appearance is a press report only; no Nvidia keynote is listed [Admiral Markets; The Shortcut; StockTitan]", tickers: "AMD · INTC · NVDA",
    rec: "WATCH: launches are the main squeeze risk for chip shorts; keep short-dated single-name chip bets out of this date." },
  { id: "t9", ind: "tech", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: up to 303M more Anthropic shares become eligible for sale; tranches of up to 353M follow on Jan 19 and Feb 2. ANT closed at $154.16 (−1.8%), up 86% in 21 sessions [Highwire; Crypto Briefing; Yahoo chart data]", tickers: "ANT",
    rec: "WATCH: do not chase into new supply. Eligible does not mean sold, and there is only one earlier release of this size to compare with." },
  { id: "t10", ind: "tech", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: CES 2027 opens (Jan 6–9, CONFIRMED). Lenovo's 8:00 pm ET keynote is reported to include AMD's Lisa Su and Intel's Lip-Bu Tan [The Shortcut; Montavio]", tickers: "AMD · INTC · QCOM · NVDA",
    rec: "WATCH only: a lighter catalyst than in years with an Nvidia keynote." },
  { id: "t11", ind: "tech", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7 BMO (CONFIRMED per MarketBeat): TD Synnex FQ4. Consensus EPS $6.01 on revenue of $22.25B [MarketBeat]", tickers: "SNX · DELL · HPE",
    rec: "WATCH: a read on IT and AI-server spending before the large-cap reports. The stock is 4% above its 50-day average." },
  { id: "t12", ind: "tech", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Early January, about Fri Jan 8 (ESTIMATED from last year's Jan 8 release): Samsung Electronics' preliminary Q4 results. DS Investment expects operating profit of 124.7 trillion won; another source puts expectations at 125–130 trillion [BigGo Finance; InvestResearch]", tickers: "MU · SMH",
    rec: "WATCH: the first hard number on memory pricing in 2027. A miss would extend Micron's slide (3% under its 50-day)." },
  { id: "e1", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Sun Dec 27: a tanker was hit about 18 nautical miles off Khasab, Oman, according to UKMTO. Iran claims other tankers struck mines; that is unverified [Daily Caller; Yahoo/ABC live updates]", tickers: "USO · XLE",
    rec: "HOLD: crude has stopped spiking on these headlines." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Mon Dec 28: the US struck a military site and naval shipyard in Havana. Brent spiked, then settled −0.7% at $90.15 and WTI −1.3% at $79.89 after Trump said no more strikes were expected. Two more tankers were hit near Oman; Iran refuses talks while the US blockade lasts [Eurasia Business News; CNBC; Arab News]", tickers: "USO · XLE · RCL · CCL",
    rec: "WATCH: Cuba is a net oil importer, so the Gulf matters more. Cruise lines fell about 2%." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 28: energy was the best sector (+0.5%). Chevron +1.7% to $213.21 and Exxon +0.8% to $161.40, up 6.3% and 4.6% in five sessions [TheStreet Pro; Yahoo chart data]", tickers: "CVX · XOM · XLE",
    rec: "WATCH: Chevron's 50-day average is $214.23. A close above it would make this the first replacement candidate for a bullish play." },
  { id: "e4", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 28: US natural gas for January fell 13.3% to $2.987, the biggest one-day drop since February, on warm forecasts and ample storage (3.655 Tcf). Expand Energy −4.4%, EQT −3.6% [qz.com; Longbridge; TheStreet Pro]", tickers: "UNG · EXE · EQT",
    rec: "AVOID: weather-driven, in thin holiday trading. The January contract expires today." },
  { id: "e5", ind: "energy", dayIdx: 3, future: false, impact: 1, dir: "MIXED",
    headline: "TODAY Tue Dec 29, 4:30 pm ET: API weekly crude inventories (timing may shift for the holiday). WTI $80.63 (+0.9%) at ~1:55 am ET [Waypoint; Yahoo futures]", tickers: "USO · XLE",
    rec: "WATCH: a preview of tomorrow's official figure." },
  { id: "e6", ind: "energy", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 10:30 am ET: EIA weekly crude inventories. Last week showed a surprise 0.8M-barrel build to 423.3M, against a Reuters poll for a 0.76M draw [Waypoint; OGJ; BOE Report]", tickers: "USO · XLE · CVX",
    rec: "WATCH: a second build with tankers under attack would show how well supplied the market is; a draw supports the energy bounce." },
  { id: "e9", ind: "energy", dayIdx: 12, future: true, impact: 1, dir: "MIXED",
    headline: "About Thu Jan 7 (ESTIMATED from last year's Jan 7 filing): Exxon's Q4 earnings-considerations 8-K, the first hint of oil-major Q4 profits [SEC]", tickers: "XOM · CVX",
    rec: "WATCH: it can move consensus for both majors." },
  { id: "h1", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 28: Moderna fell 6.4% to $234.82, the weakest large S&P 500 stock, on profit-taking after a near-700% year. No company-specific cause was confirmed [TheStreet Pro; Investing.com; Yahoo chart data]", tickers: "MRNA · XBI",
    rec: "AVOID chasing: XBI also lost 1.2% but holds its 50-day average ($154.57)." },
  { id: "h3", ind: "health", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30: FDA goal date for Cogent's bezuclastinib. The FDA wants a REMS safety programme and Cogent expects the date to be extended [biotech calendar and company statement of Dec 7, via search]", tickers: "COGT",
    rec: "WATCH: an extension notice is the likely outcome; no position on a single-outcome binary." },
  { id: "h4", ind: "health", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): Medicare's negotiated prices for 15 more drugs take effect (CONFIRMED), including Ozempic and Wegovy at $274 a month against a $959 list price in 2024 [qz.com; CMS figures via search]", tickers: "NVO · LLY",
    rec: "HOLD: the prices have been public for more than a year." },
  { id: "h5", ind: "health", dayIdx: 15, future: true, impact: 1, dir: "MIXED",
    headline: "Sun Jan 10: FDA goal date for Roche's Enspryng in MOG antibody disease (one third-party calendar only). After the window: Dyne Jan 21, Insmed Jan 28, Praxis Jan 29 [pdufa.bio; BioPharmaWatch]", tickers: "RHHBY · DYN · INSM · PRAX",
    rec: "WATCH only: the later three are the real binaries." },
  { id: "h6", ind: "health", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 11: the J.P. Morgan Healthcare Conference opens. Johnson & Johnson, Gilead, Vertex, Regeneron, Moderna and Biogen are among the first-day presenters [Merlin Trader]", tickers: "XBI · JNJ · GILD · VRTX · MRNA",
    rec: "WATCH: deals and revenue pre-announcements cluster around the opening Monday." },
  { id: "h7", ind: "health", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 12: second day of the conference, with Amgen, Novo Nordisk, GSK, Danaher and McKesson listed [Merlin Trader]", tickers: "XLV · AMGN · NVO · GSK · DHR",
    rec: "WATCH: 2027 outlook comments from Novo and Amgen set the tone for obesity drugs." },
  { id: "f1", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 28: S&P 500 −0.16% to 7,418.97 after falling as much as 0.7%; Nasdaq −0.38%, Dow −0.11%, Russell 2000 −0.34%. Gainers and losers were near even (245 to 252), ending a seven-day run of more than 300 gainers. VIX 15.4 [CNBC; TheStreet Pro; Yahoo Finance]", tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD: regime NEUTRAL. The index sits 0.3% above both its 50-day (7,399) and 200-day (7,395); a close under both would turn it defensive." },
  { id: "f2", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 28: both note auctions were soft. $69B of 2-years at 4.864%, the highest since May 2024, and $70B of 5-years at 4.888%, a 0.8 bp tail and the 14th tail in a row; bid-to-cover 2.26 [TheStreet Pro; TokenPost; stockanalysis.com]", tickers: "TLT · SHY · IEF",
    rec: "SELL rallies in bonds with defined risk: TLT closed flat at $79.67, a 20-day low, and is indicated $79.34." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 1, dir: "MIXED",
    headline: "Mon Dec 28: the Dallas Fed manufacturing index jumped to 20.2 (consensus 7.5) and the November goods deficit hit a record $162.7B (expected $145.6B) on AI-related imports [CNBC; TheStreet Pro]", tickers: "XLI · SPY · TLT",
    rec: "HOLD: strong activity supports the case for a January hike." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 28: Coinbase −3.6% to $98.08 on its first session after the Christmas Day theft. The company says a 'small amount'; trackers estimate $80–86M, more than last quarter's $62M operating income [CoinDesk; Yahoo Finance; Yahoo chart data]", tickers: "COIN · MSTR · IBIT",
    rec: "AVOID: the loss is still undisclosed and bitcoin is 11% under its 50-day average." },
  { id: "f5", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 29: $44B of 7-year notes at 1:00 pm ET (CONFIRMED; the prior sale drew 4.708% and a 2.43 bid-to-cover). Case-Shiller (+2.4% y/y expected) and FHFA home prices at 9:00 am ET [TheStreet Pro; JorgAI; Treasury calendars]", tickers: "TLT · IEF · ITB",
    rec: "WATCH the tail: weak demand supports the bearish TLT play, a strong sale is its near-term risk." },
  { id: "f6", ind: "finance", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 30, 2:00 pm ET: minutes of the Dec 8–9 FOMC meeting, which raised rates to 4.00–4.25% by 12–0 (CONFIRMED). January hike odds are 83–85%. Chicago PMI at 9:45 am ET (forecasts 56.1–56.7 after 57.4) [Admiral Markets; HeyGoTrade/Reuters; week-ahead calendars]", tickers: "TLT · SPY · IWM · KRE",
    rec: "WATCH: minutes that treat January as the base case press TLT lower; talk of a pause squeezes the bond short." },
  { id: "f8", ind: "finance", dayIdx: 5, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 31: last session of 2026. Stocks trade until 4:00 pm ET, bonds close at 2:00 pm. Jobless claims at 8:30 am ET (forecasts 185,000–190,000 after 181,000). Markets are closed Fri Jan 1 [Waypoint; CNBC; week-ahead calendars]", tickers: "SPY · TLT",
    rec: "HOLD: year-end flows are noise." },
  { id: "f9", ind: "finance", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Sun Jan 3: the 120th Congress convenes with Democrats controlling both chambers (Senate 56–44) under President Trump. Agenda items include tariffs, health care and oversight; funding runs to Mar 19 [Roll Call; PolitiFact]", tickers: "SPY · XLV · XLF",
    rec: "HOLD: divided government limits big bills; watch committee agendas." },
  { id: "f10", ind: "finance", dayIdx: 9, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Jan 4: first session of 2027, and the first to price Tesla's deliveries and any Chinese reply to the chip act. Construction spending at 10:00 am ET (forecast +0.5% after +1.7%) [Admiral Markets]", tickers: "SPY · QQQ · XLI",
    rec: "HOLD: wait for ISM and job openings on Tuesday." },
  { id: "f11", ind: "finance", dayIdx: 10, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Jan 5, 10:00 am ET (date CONFIRMED by ISM): December ISM manufacturing (forecast 55.0 after 55.4) and November job openings (forecast 7.75M after 7.739M). The Santa-rally window ends at this close [ISM via search; Admiral Markets; CNBC]", tickers: "SPY · TLT · XLI · IWM",
    rec: "WATCH prices paid: with the Fed hiking, a hot ISM hits bonds first; a weak one challenges the bearish TLT play." },
  { id: "f12", ind: "finance", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: ADP private payrolls at 8:15 am ET (forecast +40,000 after +76,000). Jefferies reports FQ4 after the close (CONFIRMED, company release) [Admiral Markets; Jefferies release via Yahoo]", tickers: "JEF · XLF · GS · SPY",
    rec: "WATCH Jefferies for the first read on deal fees before JPMorgan on Jan 14." },
  { id: "f13", ind: "finance", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7: trade balance (forecast −$118.4B after −$120.3B) and jobless claims at 8:30 am ET; ISM services (forecast 55.3 after 55.8, date CONFIRMED by ISM) and factory orders at 10:00 am ET [Admiral Markets; ISM via search]", tickers: "SPY · TLT · XLI",
    rec: "WATCH services prices, the stickiest part of the inflation the Fed is fighting." },
  { id: "f14", ind: "finance", dayIdx: 13, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Jan 8, 8:30 am ET: December jobs report. November payrolls were −6,000 with unemployment at 4.0%; early forecasts range from +70,000 to +125,000. Michigan sentiment at 10:00 am ET. After the window: CPI Jan 13, Fed decision Jan 27 [Admiral Markets]", tickers: "SPY · TLT · IWM · QQQ",
    rec: "WATCH: a second negative print would undercut the January hike and squeeze the bond short. Every January spread on this page closes by this date." },
  { id: "f15", ind: "finance", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Sun Jan 10: China's suspension of its widest rare-earth export rules is still dated to expire. The trade truce now runs to Jul 10, 2027, but Beijing had not published a new notice as of Dec 24 [GlobeNewswire; Business Upturn]", tickers: "MP · FXI · SMH",
    rec: "WATCH: a lapse without a renewal notice would be the quietest way to retaliate for the chip act. MP Materials is up 20% in five sessions." },
  { id: "f17", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 12: 10-year note reopening (tentative Treasury calendar), one day before December CPI. The 30-year sale follows on Jan 13 [tbilldesk; savingsbondcheck]", tickers: "TLT · IEF",
    rec: "WATCH: long-end supply into CPI is the next test for the February TLT puts." },
  { id: "c4", ind: "consumer", dayIdx: 0, future: false, impact: 1, dir: "BULLISH",
    headline: "Dec 24–27: a record 6.2 million people visited AMC theatres over Christmas. Disney's 'Avengers: Doomsday' opened to a record $365M in the US, and the stock hit a one-year closing high of $136.27 on Dec 24 [CNBC; Yahoo chart data]", tickers: "DIS · AMC",
    rec: "BUY Disney with defined risk while it holds $129 (new play)." },
  { id: "c1", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 28: money moved to defensive retail. Dollar Tree +4.3% after a Gates Foundation Trust stake of about $155M was disclosed, Dollar General +3.5%, Target +2.7%. Retail sales excluding cars and gas rose 5.7% from Nov 1 to Dec 20 [TheStreet Pro; Investing.com; IBTimes; Yahoo chart data]", tickers: "DLTR · DG · TGT · XRT",
    rec: "HOLD: a rotation signal. XRT is still 3% under its 50-day average." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 28: Tesla −2.0% to $385.83, just above its 50-day ($383.44). Visible Alpha's Q4 delivery consensus rose to about 479,600 from 477,000; Tesla had not published its own consensus by Monday morning [Yahoo chart data; TeslAnt/Electrek]", tickers: "TSLA",
    rec: "HOLD: the bullish play is retired. The bar is rising while the stock slips." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 28: Uber −1.3% to $60.86, 7% under its 50-day average. Five firms cut ratings or targets between Dec 8 and 14, and Truist followed on Dec 21, on robotaxi competition from Tesla and Waymo [eletric-vehicles.com; Yahoo chart data]", tickers: "UBER · LYFT",
    rec: "SELL rallies under $64.50 with defined risk (new bear put spread play)." },
  { id: "c5", ind: "consumer", dayIdx: 7, future: true, impact: 3, dir: "BULLISH", conf: 1,
    basis: "Revisions: five brokers sit above the ~479.6K consensus, from Piper Sandler's 482.5K to Goldman's 510K [TeslAnt/Electrek]. One signal; the price drift points the other way over five sessions (−1.9%), but drift alone does not count",
    headline: "Sat Jan 2 (ESTIMATED from past pattern; Tesla has not confirmed; priced Mon Jan 4): Tesla Q4 production and deliveries. Consensus is about 479,600 against 418,227 a year ago [TeslAnt/Electrek; Admiral Markets]", tickers: "TSLA · RIVN",
    rec: "WATCH: about 490K clears the bar, below about 470K would be sold. No play: one signal and a weakening chart." },
  { id: "c6", ind: "consumer", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 4 – Tue Jan 5 (ESTIMATED; no company date found): December US auto sales. Cox Automotive forecasts a 16.2M annual rate and sees GM about 6,000 vehicles ahead of Toyota for the quarter [Cox Automotive; Automotive News]", tickers: "GM · F",
    rec: "WATCH: GM is up 6.7% and Ford 5.8% in five sessions, so an in-line number is priced." },
  { id: "c7", ind: "consumer", dayIdx: 10, future: true, impact: 1, dir: "BEARISH", conf: 1,
    basis: "Revisions: 11 estimate cuts against 2 increases in 30 days, consensus EPS down to $1.25 from $1.27 [Yahoo Finance estimates]. One signal",
    headline: "Tue Jan 5 BMO (listed by MarketBeat): RPM International FQ2. Consensus EPS is $1.25 against $1.20 a year ago [MarketBeat; Yahoo Finance estimates]", tickers: "RPM · SHW",
    rec: "WATCH: a paint-and-coatings read on housing. A miss tests $99 (20-day low); a beat aims for $109." },
  { id: "c8", ind: "consumer", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 BMO (listed by MarketBeat): Conagra FQ2. Consensus EPS $0.34 on revenue of $2.92B [MarketBeat]", tickers: "CAG · GIS · XLP",
    rec: "WATCH: the stock is up 6% in five sessions; a guidance cut matters more than the quarter." },
  { id: "c9", ind: "consumer", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 AMC, call Thu Jan 7 at 8:00 am ET (CONFIRMED, company release): Constellation Brands FQ3. Consensus EPS $2.72 on sales of $2.18B, against $3.06 a year ago. The stock hit a 20-day low of $130.92 on Monday (−2.2%) [GlobeNewswire via Quantisnow; Admiral Markets; Yahoo chart data]", tickers: "STZ · TAP",
    rec: "WATCH: a low bar and a weak chart point different ways, so no lean; a guidance cut would extend the slide." },
  { id: "c10", ind: "consumer", dayIdx: 12, future: true, impact: 1, dir: "BULLISH", conf: 1,
    basis: "Revisions: 9 estimate increases and no cuts in 30 days; consensus EPS $0.87 against $0.77 90 days ago [Yahoo Finance estimates]. One signal",
    headline: "Thu Jan 7 BMO, call 9:00 am ET (CONFIRMED): Lamb Weston FQ2. Consensus EPS is $0.87 [Kalkine; MarketBeat; Yahoo Finance estimates]", tickers: "LW · CAG",
    rec: "WATCH only: no chain was checked. A beat with raised guidance aims for the 50-day at $53; a miss breaks $49.68." },
  { id: "c11", ind: "consumer", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 12, call 10:00 am ET (single source, citing the company's Dec 22 notice): Delta Air Lines opens the Q4 season [FourWeekMBA via search]", tickers: "DAL · UAL · AAL",
    rec: "WATCH: 2027 guidance matters more than the quarter; the stock is 1% above its 50-day average." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 1, spot: "$79.67 (Dec 28 close, 0.00%; overnight ~$79.34, −0.4%) [Yahoo / OptionCharts]", sentiment: "Bearish",
    catalyst: "$44B 7-year auction TODAY, 1:00 pm ET (CONFIRMED) · FOMC minutes Wed Dec 30, 2:00 pm ET (CONFIRMED) · ISM and job openings Tue Jan 5, jobs Fri Jan 8, 10-year sale Jan 12 (tentative), CPI Jan 13 · Fed decision Jan 27, hike 83–85% priced, before the February expiry · no earnings; monthly distribution about Feb 1 (EST.)",
    iv: "IV ~10.7% ATM (Jan 15), ~11.2% (Feb 19) · 30-day IV 10.9%, IVR 29 (one-year range 8.6–16.8%) [OptionCharts] · expected move over 7 days ±$0.91 (±1.1%) · 1σ to Jan 15 ±$1.84 (17 days), to Feb 19 ±$3.37 (52 days)",
    liq: "A — 30d avg ~603k contracts/day, 20d avg ~33.4M shares/day; OI 34,250 / 37,638 on the Feb 80/77 puts, 136,851 / 2,253 on the Jan 80/78.50 puts, 33,528 on the Feb 79 puts; legs 2.1–5.1% wide ($0.01–0.03) at the Dec 28 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-checked. Monday's 2- and 5-year sales were both weak (the 5-year tailed for the 14th time in a row), and TLT closed at a 20-day low even with stocks down and a US strike on Cuba, so the haven bid is missing. It is 1.5% under its 50-day ($80.86) and 4.2% under its 200-day ($83.14), RSI 40, with the 10-year at 5.04%. Targets $78.50, then $77.11 (one-year closing low). Risk: a strong 7-year sale or cautious Fed minutes would squeeze it, and November payrolls were negative. Invalid on a close above $81. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (longer-dated)", text: "Buy $80P / sell $77P (mids 1.405 − 0.39) · Feb 19 '27 · debit $1.02 · capital ~$102 · max profit ~$198 · BE $78.98 · R:R 1:1.94 · POP ~43% · exit +75–100% (~$1.79–2.04) or at $77 / stop −50% (~$0.51) or a close above $81; close by Feb 12 (7 days to expiry) — the slower version: 52 days carries it through the Jan 27 Fed decision by design; short leg at the one-year closing low" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $80P / sell $78.50P (mids 0.815 − 0.255) · Jan 15 '27 · debit $0.56 · capital ~$56 · max profit ~$94 · BE $79.44 · R:R 1:1.68 · POP ~45% · exit +75–100% (~$0.98–1.12) or at $78.50 / stop −50% (~$0.28) or a close above $81; close by Jan 8 (7 days to expiry) — slightly in-the-money long (Δ −0.52), short leg 0.64σ below spot; covers the auction, the minutes, ISM and the jobs report" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $79P (mid 0.945) · Feb 19 '27 · debit $0.95 · capital ~$95 · max profit open-ended (~$175 at the 1σ level $76.30) · BE $78.05 · R:R 1:1.84 at 1σ · POP ~32% · exit +75–100% (~$1.66–1.90) / stop −50% (~$0.47) or a close above $81; close by Feb 9 (10 days to expiry) — long put allowed because IV rank is 29; Δ −0.39 with 52 days left" },
    ] },
  { ticker: "AMZN", name: "Amazon.com", rank: 2, spot: "$274.04 (Dec 28 close, −0.06%; overnight ~$273.88, −0.1%) [Yahoo / OptionCharts]", sentiment: "Bullish",
    catalyst: "Relative strength into year-end: flat on a day when Alphabet, Meta and Tesla fell 1–2% · macro before expiry: Fed minutes Dec 30, ISM Jan 5, jobs Jan 8, CPI Jan 13 · Q4 earnings about early February (EST., no date announced), after expiry; cons. EPS $2.39 / rev $245B · no dividend",
    iv: "IV ~27.2% ATM (Jan 15) · 30-day IV 28.2%, IVR 17 (one-year range 24.4–50.1%) [OptionCharts] · no earnings before expiry (EST.), implied earnings move n/a · expected move over 7 days ±$7.63 (±2.8%) · 1σ to Jan 15 ±$16.09 (±5.9%, 17 days)",
    liq: "A — 30d avg ~559k contracts/day, 20d avg ~39.8M shares/day; OI 17,852 / 8,542 on the Jan 250/255 puts, 75,073 / 27,497 on the Jan 275/285 calls, 31,195 / 34,347 on the Jan 280/290 calls; legs 3.1–7.5% wide ($0.06–0.20) at the Dec 28 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-checked; strikes are unchanged because the price moved only $0.17. Amazon is 6.2% above its 50-day ($258.08) and 9.1% above its 200-day ($251.21), RSI 63. AWS grew 39.3% last quarter and Stifel started coverage at Buy with a $325 target on Dec 7. Target $284–290 (one-year closing high $284.02). Risk: it has stalled just under $275 for four sessions; estimates lean down (one increase, four cuts in 30 days); capex has pushed free cash flow negative. Invalid on a close below $258 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $255P / buy $250P (mids 1.245 − 0.8) · Jan 15 '27 · credit $0.44 · capital ~$456 · max profit ~$44 · BE $254.56 · R:R 1:0.10 · POP ~87% · exit +50% (buy back ~$0.22) / stop on a close through $255 or a close below $258; close by Jan 8 (7 days to expiry) — income tier: short strike 1.18σ below spot (Δ −0.13); a high win rate but a thin payoff, so keep it small" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $275C / sell $285C (mids 6.45 − 2.58) · Jan 15 '27 · debit $3.87 · capital ~$387 · max profit ~$613 · BE $278.87 · R:R 1:1.58 · POP ~37% · exit +75–100% (~$6.77–7.74) or at $285 / stop −50% (~$1.94) or a close below $258; close by Jan 8 (7 days to expiry) — at-the-money long (Δ 0.50), short leg 0.68σ away, just above the one-year closing high" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $280C / sell $290C (mids 4.2 − 1.48) · Jan 15 '27 · debit $2.72 · capital ~$272 · max profit ~$728 · BE $282.72 · R:R 1:2.68 · POP ~29% · exit +75–100% (~$4.76–5.44) or at $290 / stop −50% (~$1.36) or a close below $258; close by Jan 8 (7 days to expiry) — needs a breakout through $284; selling the $290 call cuts cost and time decay with under three weeks left" },
    ] },
  { ticker: "DIS", name: "Walt Disney", rank: 3, spot: "$135.30 (Dec 28 close, −0.71%; overnight ~$133.90, −1.0%) [Yahoo / OptionCharts]", sentiment: "Bullish",
    catalyst: "FQ1 earnings about Mon Feb 1, BMO (EST.; the company says only 'February'), before the February expiry · cons. EPS $2.08 / rev $28.07B; company guide ~$5.4B segment operating income · box-office tailwind: 'Avengers: Doomsday' opened to a record $365M · went ex-dividend Dec 16; next record date Jun 11",
    iv: "IV ~28.9% ATM (Feb 19) · 30-day IV 21.9%, IVR 12 (one-year range 19.4–40.4%) [OptionCharts] · implied earnings move about ±5.8% (ESTIMATE from the Jan–Feb IV gap) vs. hist. ±5.0% (last 4 reports: −7.4%, +7.5%, +3.7%, −1.5%; the Feb and May dates are inferred from price data) · 1σ to Feb 19 ±$14.61 (±10.9%, 52 days, from $133.90)",
    liq: "A — 30d avg ~59.8k contracts/day, 20d avg ~12.8M shares/day; OI 2,807 / 3,259 on the Feb 130/140 calls, 3,232 / 3,259 on the Feb 135/140 calls, 3,259 on the Feb 140 calls; legs 5.4–7.3% wide ($0.30–0.65) at the Dec 28 close [OptionCharts chain; Yahoo chart data]; wider than the ETFs, so use limit orders at mid",
    thesis: "NEW, replacing TSLA; premiums are ESTIMATES re-priced at $133.90. Disney made a one-year closing high ($136.27) on Dec 24 and is 10.6% above its 50-day ($122.31), RSI 67. Consensus EPS rose to $2.08 from $1.96 in 60 days (8 increases, 2 cuts in 30 days), and Needham ($160), Goldman ($155) and Guggenheim ($145) raised targets last week. IV rank is only 12. Target $140–145. Risk: a crowded story after a 7.7% month, a 1% overnight dip, falling linear-TV profit, and a February report that can move the stock 7% or more. Invalid on a close below $129. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $130C / sell $140C (mids ESTIMATE at $133.90: 8.446 − 3.543) · Feb 19 '27 · debit $4.90 · capital ~$490 · max profit ~$510 · BE $134.90 · R:R 1:1.04 · POP ~45% · exit +75–100% (~$8.58–9.80) or at $140 / stop −50% (~$2.45) or a close below $129; close by Feb 12 (7 days to expiry) — in-the-money long with 52 days, so a pause after the run does not end the trade; breakeven only 0.7% above the overnight price" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $135C / sell $140C (mids ESTIMATE at $133.90: 5.679 − 3.543) · Feb 19 '27 · debit $2.14 · capital ~$214 · max profit ~$286 · BE $137.14 · R:R 1:1.34 · POP ~39% · exit +75–100% (~$3.75–4.28) or at $140 / stop −50% (~$1.07) or a close below $129; close by Feb 12 (7 days to expiry) — near-the-money long, short leg at $140, just past the one-year high; held through the February report by design, with the loss capped at the debit" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $140C (mid ESTIMATE at $133.90: 3.543) · Feb 19 '27 · debit $3.54 · capital ~$354 · max profit open-ended (~$497 at the 1σ level $148.51) · BE $143.54 · R:R 1:1.40 at 1σ · POP ~24% · exit +75–100% (~$6.20–7.08) / stop −50% (~$1.77) or a close below $129; close by Jan 29, before earnings (EST. Feb 1) — long call allowed because IV rank is 12; sell it into the pre-earnings run-up rather than hold it through the report" },
    ] },
  { ticker: "CRM", name: "Salesforce", rank: 4, spot: "$156.03 (Dec 28 close, −0.41%; overnight ~$155.73, −0.2%) [Yahoo / OptionCharts]", sentiment: "Bearish",
    catalyst: "Estimate cuts and downgrades, no dated company event before expiry: KeyBanc to Underweight with a $145 target (Dec 16) and Wells Fargo's target to $170 (Dec 18) · macro before expiry: jobs Jan 8, CPI Jan 13 · FQ4 earnings about late February (EST.), after both expiries; cons. EPS $3.43 / rev $12.23B",
    iv: "IV ~37.0% ATM (Jan 15), ~40.0% (Feb 19) · 30-day IV 37.9%, IVR 31 (one-year range 24.8–67.9%) [OptionCharts] · no earnings before either expiry (EST.), implied earnings move n/a · 1σ to Jan 15 ±$12.46 (±8.0%, 17 days), to Feb 19 ±$23.56 (52 days)",
    liq: "A — 30d avg ~64.4k contracts/day, 20d avg ~10.4M shares/day; OI 2,494 / 1,066 on the Feb 160/140 puts, 4,431 / 5,875 on the Jan 155/145 puts, 731 on the Feb 150 puts; legs 3.4–5.5% wide ($0.05–0.55) at the Dec 28 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-checked. The clearest downtrend on the list: −20.9% in 21 sessions while XLK gained 7.4%, 22% under its 50-day ($199.60) and 20% under its 200-day ($195.57). Current-quarter EPS estimates show 36 cuts and one increase in 30 days ($3.43 from $3.56), and the revenue guide missed. Targets $150.12 (one-year closing low), then $145. Risk: very oversold (RSI 27), about 12 times forward earnings, 41 of 56 analysts at Buy, and full-year EPS guidance was raised, so a sharp bounce is possible. Invalid on a close above $165. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (longer-dated)", text: "Buy $160P / sell $140P (mids 11.275 − 3.125) · Feb 19 '27 · debit $8.15 · capital ~$815 · max profit ~$1,185 · BE $151.85 · R:R 1:1.45 · POP ~46% · exit +75–100% (~$14.26–16.30) or at $140 / stop −50% (~$4.08) or a close above $165; close by Feb 12 (7 days to expiry) — in-the-money long (Δ −0.52) and 52 days, so an oversold bounce does not end the trade at once" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $155P / sell $145P (mids 4.425 − 1.295) · Jan 15 '27 · debit $3.13 · capital ~$313 · max profit ~$687 · BE $151.87 · R:R 1:2.19 · POP ~38% · exit +75–100% (~$5.48–6.26) or at $145 / stop −50% (~$1.56) or a close above $165; close by Jan 8 (7 days to expiry) — near-the-money long (Δ −0.44), short leg at KeyBanc's $145 target (0.89σ)" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $150P (mid 6.375) · Feb 19 '27 · debit $6.38 · capital ~$638 · max profit open-ended (~$1,115 at the 1σ level $132.47) · BE $143.62 · R:R 1:1.75 at 1σ · POP ~32% · exit +75–100% (~$11.16–12.76) / stop −50% (~$3.19) or a close above $165; close by Feb 9 (10 days to expiry) — long put allowed because IV rank is 31; Δ −0.36; pays if the $150.12 closing low breaks" },
    ] },
  { ticker: "UBER", name: "Uber Technologies", rank: 5, spot: "$60.86 (Dec 28 close, −1.31%; overnight ~$60.81, −0.1%) [Yahoo / OptionCharts]", sentiment: "Bearish",
    catalyst: "Robotaxi headlines: Tesla deliveries about Jan 2 (EST.), CES Jan 6–9 (CONFIRMED) · Q4 earnings about Feb 2–3, BMO (EST.; one tracker says Feb 10), before the February expiry; cons. EPS $1.00 / rev $15.65B · no ex-dividend date found before expiry (n/a)",
    iv: "IV ~40.0% ATM (Feb 19), ~32% (Jan 15) · 30-day IV 31.7%, IVR 16 (one-year range 28.2–50.2%) [OptionCharts] · implied earnings move about ±7.2% (ESTIMATE from the Jan–Feb IV gap) vs. hist. ±6.0% (last 4 reports: −5.2%, +8.5%, −5.3%, +4.9%; the May and Aug dates are inferred from price data) · 1σ to Feb 19 ±$9.19 (±15.1%, 52 days)",
    liq: "A — 30d avg ~119k contracts/day, 20d avg ~22.2M shares/day; OI 1,206 / 1,979 on the Feb 65/55 puts, 1,850 / 1,979 on the Feb 62.50/55 puts, 2,530 on the Feb 60 puts; legs 4.2–6.5% wide ($0.07–0.25) at the Dec 28 close [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing the QQQ hedge. Uber is 6.9% under its 50-day ($65.34) and 14.4% under its 200-day ($71.08), RSI 41, −8.3% in 21 sessions. In December Arete cut it to Sell ($46), Wells Fargo to Equal Weight ($64) and MoffettNathanson to Neutral ($82), all on Tesla and Waymo robotaxis; 16 EPS cuts against 8 increases in 30 days. Targets $57.61 (December closing low), then $55. Risk: 12 of 17 analysts still say Buy, the median target is about $94.50, the stock is already 5.6% off that low, and earnings days split two up, two down. Invalid on a close above $64.50. Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM)", text: "Buy $65P / sell $55P (mids 5.925 − 1.315) · Feb 19 '27 · debit $4.61 · capital ~$461 · max profit ~$539 · BE $60.39 · R:R 1:1.17 · POP ~51% · exit +75–100% (~$8.07–9.22) or at $55 / stop −50% (~$2.31) or a close above $64.50; close by Feb 12 (7 days to expiry) — in-the-money long (Δ −0.63) with breakeven only 0.8% under spot; short leg 0.64σ below, held through earnings by design" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $62.50P / sell $55P (mids 4.35 − 1.315) · Feb 19 '27 · debit $3.04 · capital ~$304 · max profit ~$446 · BE $59.46 · R:R 1:1.47 · POP ~47% · exit +75–100% (~$5.32–6.08) or at $55 / stop −50% (~$1.52) or a close above $64.50; close by Feb 12 (7 days to expiry) — near-the-money long (Δ −0.53); selling the $55 put cuts cost and earnings-volatility exposure" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $60P (mid 3.1) · Feb 19 '27 · debit $3.10 · capital ~$310 · max profit open-ended (~$523 at the 1σ level $51.67) · BE $56.90 · R:R 1:1.69 at 1σ · POP ~36% · exit +75–100% (~$5.42–6.20) / stop −50% (~$1.55) or a close above $64.50; close by Feb 1, before earnings (EST. Feb 2–3) — long put allowed because IV rank is 16; Δ −0.42; exit before the report to avoid the volatility drop" },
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
// today line sits on the boundary between Dec 29 and Dec 30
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Tuesday, Dec 29 2026 — trading-day edition, built ~2 am ET (cash pre-market not yet open; overnight ~1:55 am ET: S&amp;P futures +0.1%, Nasdaq-100 futures +0.2%); stock and option quotes = Mon Dec 28 close (S&amp;P 500 −0.16% to 7,418.97); regime NEUTRAL</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 29)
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
