import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Wednesday, December 30, 2026 — trading-day edition, built ~2 am ET (cash pre-market not yet open).
 * Closes, volume, moving averages and RSI computed from one year of StockAnalysis daily closes (Tue Dec 29 close).
 * Option bid/ask, open interest, IV and delta from the OptionCharts chain (Jan 15 '27 and Feb 19 '27, Dec 29 close). 1σ and POP use 16 and 51 days.
 * No option premium was re-priced: after-hours prices were all within 0.2% of the close.
 * Regime: NEUTRAL with a defensive tilt (S&P 500 7,393.40, just under its 50-day 7,394 and 200-day 7,399; VIX 15.56; 10-year ~5.06%, 2s10s ~+19 bp;
 * dollar index ~106.7; January Fed hike ~85% priced; Russell 2000 ETF 5.0% under its 200-day).
 * Window: last 3 days (Dec 27) → coming 2 weeks (Jan 13).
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

// 18-day axis: Dec 27 .. Jan 13 (last 3 days → coming 2 weeks). Today = index 3 (Dec 30).
const DAYS = [
  { idx: 0, date: "Dec 27", dow: "Sun" },
  { idx: 1, date: "Dec 28", dow: "Mon" },
  { idx: 2, date: "Dec 29", dow: "Tue" },
  { idx: 3, date: "Dec 30", dow: "Wed" }, // TODAY
  { idx: 4, date: "Dec 31", dow: "Thu" },
  { idx: 5, date: "Jan 1", dow: "Fri" },
  { idx: 6, date: "Jan 2", dow: "Sat" },
  { idx: 7, date: "Jan 3", dow: "Sun" },
  { idx: 8, date: "Jan 4", dow: "Mon" },
  { idx: 9, date: "Jan 5", dow: "Tue" },
  { idx: 10, date: "Jan 6", dow: "Wed" },
  { idx: 11, date: "Jan 7", dow: "Thu" },
  { idx: 12, date: "Jan 8", dow: "Fri" },
  { idx: 13, date: "Jan 9", dow: "Sat" },
  { idx: 14, date: "Jan 10", dow: "Sun" },
  { idx: 15, date: "Jan 11", dow: "Mon" },
  { idx: 16, date: "Jan 12", dow: "Tue" },
  { idx: 17, date: "Jan 13", dow: "Wed" },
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
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "MIXED",
    headline: "Sun Dec 27: President Trump said he will let the Export Controls Modernization Act become law without his signature. It tightens limits on advanced AI-chip sales to China. Chip stocks fell before Monday's open, recovered by the close, then lost it all on Tuesday [Axios; Yahoo Finance; TheStreet Pro]", tickers: "SMH · NVDA · LRCX · ASML · MU",
    rec: "HOLD: the first reaction was two-way. China's reply is the open risk." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 29: Micron −4.5% to $712.35, its seventh straight loss. TrendForce sees DRAM contract prices up only 3–8% next quarter and NAND down 3–8%, and the Pentagon took China's CXMT off its military list. All 30 semiconductor-index members were lower at midday; SMH closed −1.7% [Yahoo Finance; TheStreet Pro; StockAnalysis]", tickers: "MU · SMH · AMAT · LRCX · NVDA",
    rec: "WATCH: SMH is 6% under its 50-day average. A bearish SMH spread was considered but its option quotes were too wide." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 29: Alphabet −1.6% to $285.55 after disclosing that a hacker copied code from two Gemini 4 models on Dec 24–25. It says no customer or training data was accessed; it does not say whether model weights were taken [CNBC; Reuters; TheStreet Pro]", tickers: "GOOGL · META · MSFT",
    rec: "HOLD: the open question is the model weights. The stock is 14% under its 200-day average." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 29: cybersecurity rallied on the Alphabet breach. Okta +5.0% and Rubrik +4.0% to one-year closing highs, Palo Alto +1.5%, CrowdStrike +1.5%, Fortinet +2.6% [TheStreet Pro; StockAnalysis]", tickers: "OKTA · RBRK · PANW · CRWD · FTNT",
    rec: "HOLD: do not chase. Palo Alto is 28% above its 50-day average with RSI 73." },
  { id: "t6", ind: "tech", dayIdx: 3, future: false, impact: 1, dir: "MIXED",
    headline: "TODAY Wed Dec 30: Asia is mixed. Kospi −1.7%, Nikkei −0.2%, Hang Seng +1.2%, CSI 300 +0.5%. S&P 500 futures were last quoted between flat and +0.1% [CNBC; Investing.com]", tickers: "EWY · SMH · QQQ",
    rec: "HOLD: no clear signal for the US open." },
  { id: "t7", ind: "tech", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): the chip export act takes effect without a signature. China has promised 'resolute countermeasures' and Reuters says wider rare-earth curbs, even a ban, are being weighed; no measure is confirmed. First priced session: Mon Jan 4 [Axios; HuffPost/Reuters; Kalkine]", tickers: "SMH · NVDA · AMAT · LRCX · MP",
    rec: "WATCH: a named Chinese measure would hit SMH toward its $410 December low; silence helps chips." },
  { id: "t8", ind: "tech", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: AMD press conference at CES, 1:00 pm ET with Jack Huynh (CONFIRMED by AMD), then Intel's Global Flagship Event at 6:00 pm ET. A Jensen Huang appearance is a press report only [AMD; The Shortcut; StockTitan]", tickers: "AMD · INTC · NVDA",
    rec: "WATCH: launches are the main squeeze risk for chip shorts." },
  { id: "t9", ind: "tech", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: up to 303M more Anthropic shares become eligible for sale; tranches of up to 353M follow on Jan 19 and Feb 2. ANT closed at $150.34 (−2.5%), 81% above its $83 IPO price [Admiral Markets; Highwire; StockAnalysis]", tickers: "ANT",
    rec: "WATCH: do not chase into new supply. Eligible does not mean sold." },
  { id: "t10", ind: "tech", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: CES 2027 opens (Jan 6–9, CONFIRMED). Lenovo's 8:00 pm ET keynote lists AMD's Lisa Su and Intel's Lip-Bu Tan [The Shortcut; StockTitan]", tickers: "AMD · INTC · QCOM · NVDA",
    rec: "WATCH only: a lighter catalyst than in years with an Nvidia keynote." },
  { id: "t11", ind: "tech", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7 BMO (CONFIRMED per MarketBeat; another calendar shows Jan 14): TD Synnex FQ4. Consensus EPS is $6.01, against $5.99 a month ago [MarketBeat; Yahoo Finance estimates]", tickers: "SNX · DELL · HPE",
    rec: "WATCH: a read on IT and AI-server spending. A miss with weak guidance would hit Dell and HPE too." },
  { id: "t12", ind: "tech", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "About Fri Jan 8 (ESTIMATED; Samsung has not announced a date, the last two January releases were on Jan 8): Samsung Electronics' preliminary Q4 results [Admiral Markets; Quartr]", tickers: "MU · SMH",
    rec: "WATCH: the first hard number on memory profits since the softer price forecast. A miss extends Micron's slide; a beat could end it." },
  { id: "e1", ind: "energy", dayIdx: 1, future: false, impact: 3, dir: "MIXED",
    headline: "Mon Dec 28: the US struck a military site and naval shipyard in Havana. Cuba then announced it would cut diplomatic ties. Crude's jump faded the same day [NBC News; PBS; Nation Thailand/Reuters]", tickers: "USO · XLE · RCL · CCL",
    rec: "WATCH: Trump called it phase one. Gulf shipping matters more for oil than Cuba." },
  { id: "e2", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 28: US natural gas for January fell about 13% to $2.987, the biggest one-day drop in about ten months, on warm forecasts [Energy Intelligence; Daily Caller/CME]. On Tuesday, UNG rose 1.0% and EQT 1.5%", tickers: "UNG · EXE · EQT",
    rec: "AVOID: weather-driven moves in thin holiday trading." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 29: Brent settled −0.9% at $89.37 and WTI −1.2% at $78.93, a second straight fall, although a tanker was hit leaving the Strait of Hormuz and another blast was reported off Iraq [Nation Thailand/Reuters]", tickers: "USO · XLE",
    rec: "HOLD: crude no longer keeps its gains on tanker attacks." },
  { id: "e4", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 29: energy was the best sector again (XLE +1.3%), led by refiners: Valero, Phillips 66 and Marathon Petroleum each rose about 3%. Chevron +0.9% to $215.13, back above its 50-day average ($214.03) [TheStreet Pro; StockAnalysis]", tickers: "VLO · MPC · PSX · CVX · XLE",
    rec: "WATCH: Chevron was the first reserve for a bullish play. The large crude build kept it off the list." },
  { id: "e5", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 29, after the close: API reported a crude build of 8.5M barrels for the week to Dec 25, against expectations of a small draw; gasoline −2.1M, distillates +1.1M [OilPrice.com; Nation Thailand/Reuters]. WTI was $78.52 (−0.5%) overnight [Yahoo Finance/Investing.com]", tickers: "USO · XLE · CVX",
    rec: "AVOID new oil longs until the official figure is out." },
  { id: "e6", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 30, 10:30 am ET: EIA weekly crude inventories. Forecast is a 0.5M-barrel build after +0.8M last week; the API figure points much higher [Investing.com; OilPrice.com]", tickers: "USO · XLE · CVX",
    rec: "WATCH: a build near 8M confirms the API and tests XLE at $63; a small build or a draw supports the energy bounce." },
  { id: "h1", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 29: Moderna +6.9% to $251.00, the best stock in the S&P 500. A federal appeals court ruled it does not owe a further $1.3B to Arbutus and Genevant over Covid vaccine patents [CNBC; Fierce Pharma; StockAnalysis]", tickers: "MRNA · ABUS · PFE",
    rec: "HOLD: a real one-off gain, but the stock already trades at twice its 200-day average." },
  { id: "h3", ind: "health", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 30: FDA goal date for Cogent's bezuclastinib in non-advanced systemic mastocytosis. The FDA wants a REMS safety programme and Cogent expects the date to be extended [pharmabro.si; pdufa.bio]", tickers: "COGT",
    rec: "WATCH: an extension notice is the likely outcome; no position on a single-outcome binary." },
  { id: "h4", ind: "health", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): Medicare's negotiated prices for 15 more drugs take effect (CONFIRMED), including Ozempic and Wegovy at $274 a month against a $959 list price [MedPath; Health Tech Signal]", tickers: "NVO · LLY",
    rec: "HOLD: the prices have been known for a long time." },
  { id: "h5", ind: "health", dayIdx: 14, future: true, impact: 1, dir: "MIXED",
    headline: "Sun Jan 10: FDA goal date for Roche's Enspryng in MOG antibody disease [pdufa.bio; BiopharmaWatch]. After the window: Dyne Jan 21, Insmed Jan 28, Praxis Jan 29", tickers: "RHHBY · DYN · INSM · PRAX",
    rec: "WATCH only: the later three are the real binaries." },
  { id: "h6", ind: "health", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 11: the J.P. Morgan Healthcare Conference opens (Jan 11–14). Vertex, Regeneron, Biogen, Sanofi and Johnson & Johnson are listed for the first day [conference tracker on GitHub; Merlin Trader; Admiral Markets]", tickers: "XBI · VRTX · REGN · BIIB · JNJ",
    rec: "WATCH: deals and revenue pre-announcements cluster around the opening Monday." },
  { id: "f2", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 29: S&P 500 −0.34% to 7,393.40, Nasdaq −0.61%, Dow −0.05%, Russell 2000 −0.22%. The S&P 500's 50-day average (7,394) closed below its 200-day (7,399), the first 'death cross' since April 2025. 204 stocks rose and 290 fell; VIX 15.56 [TheStreet Pro; AP]", tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD: regime NEUTRAL with a defensive tilt. A close above 7,419 repairs it; a slide below 7,300 would turn it risk-off." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 29: the $44B 7-year sale was weak. It cleared at 4.985% with a 1.5 bp tail, the largest since December 2023; bid-to-cover 2.30 and indirect demand of 50.5%, the lowest since February 2021. The 10-year ended near 5.06% [TheStreet Pro; Helious; CNBC]", tickers: "TLT · IEF · SHY",
    rec: "SELL rallies in bonds with defined risk: TLT closed at a 20-day low of $79.45 (bear put spread play)." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 1, dir: "BEARISH",
    headline: "Tue Dec 29: home prices slowed. Case-Shiller 20-city +2.4% y/y (from 2.6%) and the FHFA index −0.6% in October, which analysts call the largest monthly fall since 2011 [S&P Dow Jones; N Globe News]. ITB −0.6%, Lennar −1.1%", tickers: "ITB · LEN · KBH",
    rec: "AVOID homebuilders: ITB is 8% under its 50-day average with mortgage rates above 7%." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 29: Coinbase −1.7% to $96.40. BTIG cut its target to $170 from $240 after the Christmas Day theft, which trackers put near $86M; bitcoin trades around $48,000 [Benzinga; Invezz; StockAnalysis]", tickers: "COIN · MSTR · IBIT",
    rec: "AVOID: Coinbase has not disclosed the size of the loss." },
  { id: "f6", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 29: gold fell 1.5% to about $3,541 an ounce and is on course for its worst year since 2013, as the dollar firmed and yields rose. GLD −1.45% to $324.24, a 20-day low [Jiji/Reuters; StockAnalysis]", tickers: "GLD · NEM",
    rec: "SELL rallies under $333 with defined risk (new bear put spread play)." },
  { id: "f7", ind: "finance", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Wed Dec 30, 2:00 pm ET: minutes of the December Fed meeting, which raised rates to 4.00–4.25% (CONFIRMED). A January hike is about 85% priced. Chicago PMI at 9:45 am ET (forecasts 56.0–56.6 after 57.4; one calendar lists Dec 31) [CNBC; Jiji/CME FedWatch; Seeking Alpha; FXStreet]", tickers: "TLT · GLD · SPY · IWM",
    rec: "WATCH: minutes that treat January as the base case press TLT and GLD; talk of a pause squeezes both shorts at once." },
  { id: "f8", ind: "finance", dayIdx: 4, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 31: last session of 2026. Stocks trade until 4:00 pm ET; bonds close at 2:00 pm. Markets are closed Fri Jan 1 [FourWeekMBA citing NYSE and SIFMA; FinanceFeeds]", tickers: "SPY · TLT",
    rec: "HOLD: year-end flows are noise." },
  { id: "f9", ind: "finance", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Sun Jan 3: the 120th Congress convenes with Democrats controlling both chambers (House 260–175, Senate 56–44) and Hakeem Jeffries their nominee for Speaker [Congress Countdown; Kalshi News]", tickers: "SPY · XLV · XLF",
    rec: "HOLD: divided government limits big bills; watch committee agendas." },
  { id: "f10", ind: "finance", dayIdx: 8, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Jan 4: first session of 2027, and the first to price Tesla's deliveries and any Chinese reply to the chip act. Construction spending at 10:00 am ET (forecast +0.5% after +1.7%) [Admiral Markets]", tickers: "SPY · QQQ · XLI",
    rec: "HOLD: wait for ISM and job openings on Tuesday." },
  { id: "f12", ind: "finance", dayIdx: 9, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Jan 5, 10:00 am ET: December ISM manufacturing (forecast 55.0 after 55.4) and November job openings (forecast 7.75M after 7.739M) [Admiral Markets]", tickers: "TLT · SPY · XLI · IWM",
    rec: "WATCH prices paid: a hot ISM hits bonds first; a weak one challenges the bearish TLT play." },
  { id: "f13", ind: "finance", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: ADP private payrolls at 8:15 am ET (forecast +40,000 after +76,000) [Admiral Markets]", tickers: "SPY · TLT · IWM",
    rec: "WATCH: a warm-up for Friday's jobs report." },
  { id: "f14", ind: "finance", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 (CONFIRMED, company notice): Jefferies FQ4 results. Consensus EPS is $0.87, from $0.90 a week ago [Jefferies IR; Yahoo Finance estimates]", tickers: "JEF · XLF · GS",
    rec: "WATCH: the first read on deal fees before JPMorgan on Jan 14. The estimate comes from only four analysts, so no lean." },
  { id: "f15", ind: "finance", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7: trade balance (forecast −$118.4B after −$120.3B) and jobless claims at 8:30 am ET; ISM services (forecast 55.3 after 55.8) and factory orders at 10:00 am ET [Admiral Markets]", tickers: "SPY · TLT · XLI",
    rec: "WATCH services prices, the stickiest part of the inflation the Fed is fighting." },
  { id: "f16", ind: "finance", dayIdx: 12, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Jan 8, 8:30 am ET: December jobs report. Forecast +70,000 after −6,000, unemployment 4.1% after 4.0% (one calendar's early figures). Michigan sentiment at 10:00 am ET [Admiral Markets]", tickers: "SPY · TLT · IWM · QQQ",
    rec: "WATCH: a second negative print would undercut the January hike and squeeze the TLT and GLD shorts. Every January spread on this page closes by this date." },
  { id: "f17", ind: "finance", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Sun Jan 10: China's pause on its widest rare-earth export rules is dated to expire. The trade truce was extended to Jul 10, but the pause order had not been renewed as of Dec 24 [Kalkine; Canadian Mining Report]", tickers: "MP · FXI · SMH",
    rec: "WATCH: a lapse would be the quietest way to retaliate for the chip act. MP Materials is up 19% in five sessions." },
  { id: "f18", ind: "finance", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 12: 10-year note reopening (scheduled; amounts due Jan 7), and existing home sales at 10:00 am ET (−6.2% last month). A 3-year sale is on Jan 11 [tbilldesk; fedratecalc; Admiral Markets]", tickers: "TLT · IEF · ITB",
    rec: "WATCH: after three weak sales this week, long-end supply just before CPI is the next test for bonds." },
  { id: "f19", ind: "finance", dayIdx: 17, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Jan 13, 8:30 am ET: December CPI (date CONFIRMED across calendars). The Cleveland Fed nowcast is +0.02% m/m and 3.40% y/y, with core at +0.24%, after 3.7% y/y in November; no Street consensus was found. A 30-year bond sale follows at 1:00 pm ET [Cleveland Fed; Admiral Markets; Macro Index]", tickers: "TLT · SPY · GLD · QQQ",
    rec: "WATCH: a print as soft as the nowcast would lift TLT and GLD, so trim February puts before it. No lean without a consensus to compare." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Christmas weekend, Dec 25–27: 'Avengers: Doomsday' took about $118M in the US, down 68% from its opening and short of a $140M forecast; the worldwide total is about $1.5B [ScanX]. Disney slipped 0.7% on Monday and rose 0.15% on Tuesday to $135.50", tickers: "DIS · AMC",
    rec: "HOLD the bullish Disney play while it closes above $129: the stock absorbed the miss." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 29: Uber −3.3% to $58.86 after Kingdom Holding said it sold part of its stake, in a $2.07B sale across 12 companies made between Nov 18 and Dec 28 [The National; Arab News; Investing.com]", tickers: "UBER · LYFT",
    rec: "SELL rallies under $62.50 with defined risk; do not chase a gap below $57." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Tue Dec 29: Tesla published its own Q4 delivery consensus of 481,871 (median 484,831), above the 479,600 from Visible Alpha. The stock closed −0.4% at $384.24, on its 50-day average ($384.03) [GSM Global News; Drive Tesla; StockAnalysis]", tickers: "TSLA",
    rec: "HOLD: the bar moved up and the stock did not." },
  { id: "c4", ind: "consumer", dayIdx: 6, future: true, impact: 3, dir: "BULLISH", conf: 1,
    basis: "Revisions: consensus rose to 481,871 from about 477,000, and UBS (485K), Deutsche Bank (495K), JPMorgan (496K) and Goldman (510K) sit above it [Tesla consensus via GSM Global News; Electrek; Tesla Newswire]. One signal",
    headline: "Sat Jan 2 (ESTIMATED from past pattern; priced Mon Jan 4): Tesla Q4 production and deliveries. Tesla's compiled consensus is 481,871; Q3 was 486,532 [GSM Global News; Tesla Newswire; Electrek]", tickers: "TSLA · RIVN",
    rec: "WATCH: about 490,000 clears the bar, below about 470,000 would be sold. No play: one signal and a flat chart." },
  { id: "c5", ind: "consumer", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 4 – Tue Jan 5 (ESTIMATED; no company date found): December US auto sales. Cox Automotive forecasts a 16.2M annual rate, up from 15.7M in November [Cox Automotive]", tickers: "GM · F",
    rec: "WATCH: GM is up 6% in a month, so an in-line number is priced." },
  { id: "c6", ind: "consumer", dayIdx: 9, future: true, impact: 1, dir: "BEARISH", conf: 1,
    basis: "Revisions: 11 estimate cuts against 2 increases in 30 days, consensus EPS down to $1.25 from $1.27 [Yahoo Finance estimates]. One signal",
    headline: "Tue Jan 5 BMO (listed by MarketBeat; another calendar shows Jan 6): RPM International FQ2. Consensus EPS is $1.25 [MarketBeat; Yahoo Finance estimates]", tickers: "RPM · SHW",
    rec: "WATCH: a paint-and-coatings read on housing. A miss tests $99 (20-day low); a beat aims for $109." },
  { id: "c7", ind: "consumer", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 BMO (listed by MarketBeat): Conagra FQ2. Consensus EPS is $0.34, unchanged for 60 days [MarketBeat; Yahoo Finance estimates]", tickers: "CAG · GIS · XLP",
    rec: "WATCH: the stock is up 7% in five sessions; a guidance cut matters more than the quarter." },
  { id: "c8", ind: "consumer", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 AMC, call Thu Jan 7 at 8:00 am ET: Constellation Brands FQ3. Consensus EPS is $2.72 on sales of $2.18B, against $3.06 a year ago [Admiral Markets; Yahoo Finance estimates]", tickers: "STZ · TAP",
    rec: "WATCH: estimates are flat and the chart is weak, so no lean. A guidance cut would break the $130.92 December low." },
  { id: "c9", ind: "consumer", dayIdx: 11, future: true, impact: 1, dir: "BULLISH", conf: 1,
    basis: "Revisions: 9 estimate increases and no cuts in 30 days; consensus EPS $0.87 against $0.77 90 days ago [Yahoo Finance estimates]. One signal",
    headline: "Thu Jan 7 BMO, about 8:00 am ET (CONFIRMED, company release): Lamb Weston FQ2. Consensus EPS is $0.87 [StockTitan; Yahoo Finance estimates]", tickers: "LW · CAG",
    rec: "WATCH only: no option chain was checked. A beat with raised guidance aims for the 50-day at $53; a miss breaks $49.68." },
  { id: "c10", ind: "consumer", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 12, call 10:00 am ET (CONFIRMED by Delta): Delta Air Lines opens the Q4 season. Consensus EPS is $1.39, inside its $1.15–1.65 guide [Delta IR; Yahoo Finance estimates]", tickers: "DAL · UAL · AAL",
    rec: "WATCH: four estimate increases against one cut, but the average fell from $1.43, so no lean. 2027 guidance matters most." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 1, spot: "$79.45 (Dec 29 close, −0.28%; after-hours ~$79.42, −0.04%; pre-market not yet open) [StockAnalysis / OptionCharts]", sentiment: "Bearish",
    catalyst: "FOMC minutes TODAY, 2:00 pm ET (CONFIRMED) · ISM and job openings Tue Jan 5, jobs Fri Jan 8, 10-year sale Jan 12, CPI and 30-year sale Jan 13 · Fed decision Jan 27, hike ~85% priced, before the February expiry · no earnings; last ex-distribution Dec 18, next about Feb 1 (EST.)",
    iv: "IV ~10.4% ATM (Jan 15), ~11.2% (Feb 19) · 30-day IV 10.6%, IVR 24 (one-year range 8.6–16.8%) [OptionCharts] · expected move over 7 days ±$1.01 (±1.3%) · 1σ to Jan 15 ±$1.73 (16 days), to Feb 19 ±$3.33 (51 days)",
    liq: "A — 30d avg ~600k contracts/day, 20d avg ~32.8M shares/day; OI 36,721 on the Feb $80P, 37,687 on the Feb $77P, 143,537 on the Jan $80P, 2,874 on the Jan $78.50P, 34,386 on the Feb $79P; legs 1.9–4.8% wide ($0.01–0.05) at the Dec 29 close [OptionCharts chain; StockAnalysis]",
    thesis: "CARRIED, re-checked and stronger. Tuesday's 7-year sale tailed 1.5 bp, the most since December 2023, with the weakest foreign (indirect) demand since February 2021. TLT closed at a 20-day low of $79.45 with the 10-year near 5.06%. It is 1.7% under its 50-day ($80.84) and 4.4% under its 200-day ($83.11), RSI 38. Targets $78.50, then $77.11 (one-year closing low). Risk: cautious minutes today, or a soft CPI on Jan 13 (the Cleveland Fed nowcast is only +0.02% m/m), would squeeze it. Invalid on a close above $81. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (longer-dated)", text: "Buy $80P / sell $77P (mids 1.555 − 0.42) · Feb 19 '27 · debit $1.14 · capital ~$114 · max profit ~$186 · BE $78.86 · R:R 1:1.63 · POP ~44% · exit +75–100% (~$1.99–2.28) or at $77 / stop −50% (~$0.57) or a close above $81; close by Feb 12 (7 days to expiry) — the slower version: 51 days carries it through CPI and the Jan 27 Fed decision by design; long leg Δ −0.54, short leg at the one-year closing low (0.73σ)" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $80P / sell $78.50P (mids 0.95 − 0.305) · Jan 15 '27 · debit $0.65 · capital ~$65 · max profit ~$85 · BE $79.35 · R:R 1:1.31 · POP ~48% · exit +75–100% (~$1.14–1.30) or at $78.50 / stop −50% (~$0.33) or a close above $81; close by Jan 8 (7 days to expiry) — slightly in-the-money long (Δ −0.59), short leg 0.55σ below spot; covers today's minutes, ISM and the jobs report, and is closed before CPI" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $79P (mid 1.04) · Feb 19 '27 · debit $1.04 · capital ~$104 · max profit open-ended (~$184 at the 1σ level $76.12) · BE $77.96 · R:R 1:1.77 at 1σ · POP ~33% · exit +75–100% (~$1.82–2.08) / stop −50% (~$0.52) or a close above $81; close by Feb 9 (10 days to expiry) — long put allowed because IV rank is 24; Δ −0.42 with 51 days left" },
    ] },
  { ticker: "GLD", name: "SPDR Gold Shares", rank: 2, spot: "$324.24 (Dec 29 close, −1.45%; after-hours ~$324.87, +0.19%; pre-market not yet open) [StockAnalysis / OptionCharts]", sentiment: "Bearish",
    catalyst: "FOMC minutes TODAY, 2:00 pm ET (CONFIRMED) · jobs Fri Jan 8, CPI Wed Jan 13 · Fed decision Jan 27, hike ~85% priced and ~64% for another in March [CME FedWatch via Jiji] · no earnings, no dividend",
    iv: "IV ~25.0% ATM (Feb 19) · 30-day IV 25.1%, IVR 24 (one-year range 19.6–42.9%) [OptionCharts] · expected move over 7 days ±$9.74 (±3.0%) · 1σ to Feb 19 ±$30.29 (±9.3%, 51 days)",
    liq: "A — 30d avg ~321k contracts/day, 20d avg ~8.3M shares/day; OI 2,724 on the Feb $330P, 7,945 on the Feb $310P, 16,697 on the Feb $325P, 1,734 on the Feb $315P; legs 1.4–2.6% wide ($0.10–0.20) at the Dec 29 close [OptionCharts chain; StockAnalysis]",
    thesis: "NEW, replacing CRM. GLD fell 1.45% on Tuesday to $324.24, a 20-day closing low and 0.4% above its one-year closing low ($322.87). It is 7.2% under its 50-day ($349.44) and 16.7% under its 200-day ($389.21), RSI 37. A firmer dollar (index ~106.7, best year since 2015) and a 10-year above 5% both hurt an asset that pays no interest; spot gold is heading for its worst year since 2013. It did not rally on the Cuba strike. Risk: a cautious Fed, a soft CPI or a wider Gulf war could trigger a sharp squeeze; it shares the Fed driver with TLT, although their daily moves were uncorrelated over 60 sessions (0.0). Invalid on a close above $333. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $330P / sell $310P (mids 14.15 − 5.825) · Feb 19 '27 · debit $8.33 · capital ~$833 · max profit ~$1,167 · BE $321.67 · R:R 1:1.40 · POP ~48% · exit +75–100% (~$14.58–16.66) or at $310 / stop −50% (~$4.17) or a close above $333; close by Feb 12 (7 days to expiry) — in-the-money long (Δ −0.54) and 51 days, so one bounce does not end the trade; short leg 0.47σ below spot" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $325P / sell $310P (mids 11.55 − 5.825) · Feb 19 '27 · debit $5.73 · capital ~$573 · max profit ~$927 · BE $319.27 · R:R 1:1.62 · POP ~45% · exit +75–100% (~$10.03–11.46) or at $310 / stop −50% (~$2.87) or a close above $333; close by Feb 12 (7 days to expiry) — at-the-money long (Δ −0.47), short leg at $310 (0.47σ), under the one-year low" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $315P (mid 7.40) · Feb 19 '27 · debit $7.40 · capital ~$740 · max profit open-ended (~$1,365 at the 1σ level $293.95) · BE $307.60 · R:R 1:1.84 at 1σ · POP ~30% · exit +75–100% (~$12.95–14.80) / stop −50% (~$3.70) or a close above $333; close by Feb 9 (10 days to expiry) — long put allowed because IV rank is 24; Δ −0.34; pays if the $322.87 one-year closing low breaks" },
    ] },
  { ticker: "AMZN", name: "Amazon.com", rank: 3, spot: "$273.99 (Dec 29 close, −0.02%; after-hours ~$274.25, +0.09%; pre-market not yet open) [StockAnalysis / OptionCharts]", sentiment: "Bullish",
    catalyst: "Relative strength into year-end: flat on two down days for big tech · macro before expiry: Fed minutes TODAY, ISM Jan 5, jobs Jan 8, CPI Jan 13 · Q4 earnings about Thu Feb 4 AMC (EST. [StockAnalysis]), after expiry; cons. EPS $2.39 / rev $245B · no dividend",
    iv: "IV ~27.3% ATM (Jan 15) · 30-day IV 28.0%, IVR 14 (one-year range 24.4–50.1%) [OptionCharts] · no earnings before expiry (EST.), implied earnings move n/a · expected move over 7 days ±$8.15 (±3.0%) · 1σ to Jan 15 ±$15.65 (±5.7%, 16 days)",
    liq: "A — 30d avg ~545k contracts/day, 20d avg ~38.5M shares/day; OI 9,358 on the Jan $255P, 17,711 on the Jan $250P, 74,823 on the Jan $275C, 27,285 on the Jan $285C, 31,098 on the Jan $280C, 34,187 on the Jan $290C; legs 3.2–9.7% wide ($0.05–0.20) at the Dec 29 close [OptionCharts chain; StockAnalysis]",
    thesis: "CARRIED, re-checked; strikes are unchanged because the price moved $0.05. Amazon lost 0.02% on Tuesday while Alphabet fell 1.6% and the Nasdaq 0.6%. It is 6.0% above its 50-day ($258.56) and 8.9% above its 200-day ($251.54), RSI 63, and is the only hyperscaler ahead of the Nasdaq-100 this year. Average target about $327 (63 analysts). Target $284–290 (one-year closing high $284.02). Risk: it has stalled under $275 for five sessions; estimates lean down (one increase, four cuts in 30 days); the S&P 500 just made a death cross. Invalid on a close below $258 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $255P / buy $250P (mids 1.145 − 0.725) · Jan 15 '27 · credit $0.42 · capital ~$458 · max profit ~$42 · BE $254.58 · R:R 1:0.09 · POP ~88% · exit +50% (buy back ~$0.21) / stop on a close through $255 or a close below $258; close by Jan 8 (7 days to expiry) — income tier: short strike 1.21σ below spot (Δ −0.12); a high win rate but a thin payoff, so keep it small" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $275C / sell $285C (mids 6.25 − 2.39) · Jan 15 '27 · debit $3.86 · capital ~$386 · max profit ~$614 · BE $278.86 · R:R 1:1.59 · POP ~37% · exit +75–100% (~$6.75–7.72) or at $285 / stop −50% (~$1.93) or a close below $258; close by Jan 8 (7 days to expiry) — at-the-money long (Δ 0.50), short leg 0.70σ away, just above the one-year closing high" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $280C / sell $290C (mids 4.025 − 1.325) · Jan 15 '27 · debit $2.70 · capital ~$270 · max profit ~$730 · BE $282.70 · R:R 1:2.70 · POP ~28% · exit +75–100% (~$4.73–5.40) or at $290 / stop −50% (~$1.35) or a close below $258; close by Jan 8 (7 days to expiry) — needs a breakout through $284; selling the $290 call cuts cost and time decay with 16 days left" },
    ] },
  { ticker: "DIS", name: "Walt Disney", rank: 4, spot: "$135.50 (Dec 29 close, +0.15%; after-hours ~$135.35, −0.11%; pre-market not yet open) [StockAnalysis / OptionCharts]", sentiment: "Bullish",
    catalyst: "FQ1 earnings about Mon Feb 1, BMO (EST. [StockAnalysis]), before the February expiry · cons. EPS $2.08 / rev $28.07B, against $1.63 a year ago · 'Avengers: Doomsday' has passed about $1.5B worldwide, but its second US weekend fell 68% · next ex-dividend date Jun 11",
    iv: "IV ~28.7% ATM (Feb 19) · 30-day IV 22.4%, IVR 14 (one-year range 19.4–40.4%) [OptionCharts] · implied earnings move about ±5.8% (ESTIMATE from the Jan–Feb IV gap) vs. hist. ±6.2% (Feb −7.4%, May +7.5%, Aug +3.6%; dates inferred from price data, November reaction n/a) · 1σ to Feb 19 ±$14.56 (±10.7%, 51 days)",
    liq: "A — 30d avg ~58.0k contracts/day, 20d avg ~11.9M shares/day; OI 2,808 on the Feb $130C, 3,283 on the Feb $140C, 3,254 on the Feb $135C; legs 3.0–4.7% wide ($0.20–0.35) at the Dec 29 close [OptionCharts chain; StockAnalysis]",
    thesis: "CARRIED, re-checked and re-priced. Disney rose 0.15% on a down day to $135.50, 0.6% below its one-year closing high ($136.27). It is 10.3% above its 50-day ($122.80), RSI 67. Consensus EPS rose to $2.08 from $1.96 in 60 days (8 increases, 2 cuts in 30 days), and Needham ($160), Goldman ($155) and Guggenheim ($145) raised targets last week. Target $140–145. Risk: the film's second US weekend took about $118M against a $140M forecast, TD Cowen warns about staying power, and past reports moved the stock up to 7.5%. Invalid on a close below $129. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $130C / sell $140C (mids 9.775 − 4.30) · Feb 19 '27 · debit $5.48 · capital ~$548 · max profit ~$452 · BE $135.48 · R:R 1:0.82 · POP ~48% · exit +50–75% (~$8.22–9.59) or at $140 / stop −50% (~$2.74) or a close below $129; close by Feb 12 (7 days to expiry) — in-the-money long (Δ 0.68) with 51 days, so a pause after the run does not end the trade; breakeven almost at spot" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $135C / sell $140C (mids 6.65 − 4.30) · Feb 19 '27 · debit $2.35 · capital ~$235 · max profit ~$265 · BE $137.35 · R:R 1:1.13 · POP ~43% · exit +75–100% (~$4.11–4.70) or at $140 / stop −50% (~$1.18) or a close below $129; close by Feb 12 (7 days to expiry) — at-the-money long (Δ 0.56), short leg just past the one-year high; held through the February report by design, with the loss capped at the debit" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $140C (mid 4.30) · Feb 19 '27 · debit $4.30 · capital ~$430 · max profit open-ended (~$576 at the 1σ level $150.06) · BE $144.30 · R:R 1:1.34 at 1σ · POP ~26% · exit +75–100% (~$7.52–8.60) / stop −50% (~$2.15) or a close below $129; close by Jan 29, before earnings (EST. Feb 1) — long call allowed because IV rank is 14; Δ 0.43; sell it into the pre-earnings run-up rather than hold it through the report" },
    ] },
  { ticker: "UBER", name: "Uber Technologies", rank: 5, spot: "$58.86 (Dec 29 close, −3.29%; after-hours ~$58.90, +0.07%; pre-market not yet open) [StockAnalysis / OptionCharts]", sentiment: "Bearish",
    catalyst: "Robotaxi headlines: Tesla deliveries about Jan 2 (EST.), CES Jan 6–9 (CONFIRMED) · Q4 earnings about Wed Feb 3, BMO (EST. [StockAnalysis]), before the February expiry; cons. EPS $1.00 / rev $15.65B · pays no dividend",
    iv: "IV ~40.9% ATM (Feb 19) · 30-day IV 33.0%, IVR 22 (one-year range 28.2–50.2%) [OptionCharts] · implied earnings move about ±7.1% (ESTIMATE from the Jan–Feb IV gap) vs. hist. ±6.0% (last 4 reports: −5.1%, +8.5%, −5.3%, +4.9%; dates inferred from price data) · 1σ to Feb 19 ±$9.00 (±15.3%, 51 days)",
    liq: "A — 30d avg ~120k contracts/day, 20d avg ~22.3M shares/day; OI 1,855 on the Feb $62.50P, 1,426 on the Feb $52.50P, 3,909 on the Feb $60P, 1,032 on the Feb $57.50P; legs 3.2–5.4% wide ($0.06–0.20) at the Dec 29 close [OptionCharts chain; StockAnalysis]",
    thesis: "CARRIED with lower strikes after a 3.3% drop to $58.86. Kingdom Holding disclosed that it sold part of its Uber stake, on top of December cuts by Arete (Sell, $46), Wells Fargo and MoffettNathanson over Tesla and Waymo robotaxis. The stock is 9.6% under its 50-day ($65.11) and 17.1% under its 200-day ($71.01), RSI 35; 16 EPS cuts against 8 increases in 30 days. Targets $57.61 (December closing low), then $52.50. Risk: that low is only 2.1% away and could hold, Rosenblatt, Truist, Jefferies and Guggenheim still say Buy, and earnings days split two up, two down. Do not chase a gap below $57. Invalid on a close above $62.50. Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $62.50P / sell $52.50P (mids 5.50 − 1.12) · Feb 19 '27 · debit $4.38 · capital ~$438 · max profit ~$562 · BE $58.12 · R:R 1:1.28 · POP ~50% · exit +75–100% (~$7.67–8.76) or at $52.50 / stop −50% (~$2.19) or a close above $62.50; close by Feb 12 (7 days to expiry) — in-the-money long (Δ −0.61) with breakeven close to spot; short leg 0.71σ below, held through earnings by design" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $60P / sell $52.50P (mids 3.975 − 1.12) · Feb 19 '27 · debit $2.86 · capital ~$286 · max profit ~$464 · BE $57.14 · R:R 1:1.62 · POP ~45% · exit +75–100% (~$5.00–5.72) or at $52.50 / stop −50% (~$1.43) or a close above $62.50; close by Feb 12 (7 days to expiry) — at-the-money long (Δ −0.50); selling the $52.50 put cuts cost and earnings-volatility exposure" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $57.50P (mid 2.775) · Feb 19 '27 · debit $2.78 · capital ~$278 · max profit open-ended (~$486 at the 1σ level $49.86) · BE $54.72 · R:R 1:1.75 at 1σ · POP ~34% · exit +75–100% (~$4.86–5.56) / stop −50% (~$1.39) or a close above $62.50; close by Feb 2, before earnings (EST. Feb 3) — long put allowed because IV rank is 22; Δ −0.39; pays if the $57.61 December low breaks; exit before the report to avoid the volatility drop" },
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
// today line sits on the boundary between Dec 30 and Dec 31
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Wednesday, Dec 30 2026 — trading-day edition, built ~2 am ET (cash pre-market not yet open; S&amp;P 500 futures about flat overnight); stock and option quotes = Tue Dec 29 close (S&amp;P 500 −0.34% to 7,393.40); regime NEUTRAL, defensive tilt</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 30)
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
