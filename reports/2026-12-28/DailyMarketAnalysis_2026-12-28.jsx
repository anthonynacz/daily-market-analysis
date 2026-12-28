import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Monday, December 28, 2026 — trading-day edition, built ~2 am ET (cash pre-market not yet open).
 * Closes, volume, moving averages and RSI computed from one year of Yahoo daily closes (Thu Dec 24, 1:00 pm ET half-session close).
 * Option bid/ask, open interest, IV and delta from the OptionCharts chain (Jan 15 '27 and Feb 19 '27, Dec 24 close). 1σ and POP use 18 and 53 days.
 * Overnight prices are Yahoo overnight quotes; TSLA premiums are ESTIMATES re-priced at $388.16, all other premiums are Dec 24 closing mids.
 * Regime: NEUTRAL (S&P 500 7,430.93, 0.3% above its 50-day and 0.5% above its 200-day; VIX 14.82 vs VIX3M 18.71; 10-year ~5.03%;
 * dollar index 106.19; January Fed hike ~85% priced; Russell 2000 4.2% under its 200-day; PHLX Semiconductor index −4.4% last week).
 * Window: last 3 days (Dec 25) → coming 2 weeks (Jan 11).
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

// 18-day axis: Dec 25 .. Jan 11 (last 3 days → coming 2 weeks). Today = index 3 (Dec 28).
const DAYS = [
  { idx: 0, date: "Dec 25", dow: "Fri" },
  { idx: 1, date: "Dec 26", dow: "Sat" },
  { idx: 2, date: "Dec 27", dow: "Sun" },
  { idx: 3, date: "Dec 28", dow: "Mon" }, // TODAY
  { idx: 4, date: "Dec 29", dow: "Tue" },
  { idx: 5, date: "Dec 30", dow: "Wed" },
  { idx: 6, date: "Dec 31", dow: "Thu" },
  { idx: 7, date: "Jan 1", dow: "Fri" },
  { idx: 8, date: "Jan 2", dow: "Sat" },
  { idx: 9, date: "Jan 3", dow: "Sun" },
  { idx: 10, date: "Jan 4", dow: "Mon" },
  { idx: 11, date: "Jan 5", dow: "Tue" },
  { idx: 12, date: "Jan 6", dow: "Wed" },
  { idx: 13, date: "Jan 7", dow: "Thu" },
  { idx: 14, date: "Jan 8", dow: "Fri" },
  { idx: 15, date: "Jan 9", dow: "Sat" },
  { idx: 16, date: "Jan 10", dow: "Sun" },
  { idx: 17, date: "Jan 11", dow: "Mon" },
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
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 25 (US markets closed): China's Commerce Ministry said it will 'certainly' take resolute countermeasures over the US chip export act, dropping the earlier 'if'; the Foreign Ministry kept the conditional wording. Reuters reported on Dec 23 that Beijing is weighing wider rare-earth export curbs, possibly a ban, and has not decided. No measure, company or date has been named [mlq.ai and Asia Times via search; Archyde]", tickers: "SMH · NVDA · MP · FXI",
    rec: "WATCH for a named measure: chip equipment and rare-earth users would react first. MP Materials is indicated +6.1% overnight at $44.11." },
  { id: "t2", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Sun Dec 27: President Trump said he will NOT sign the Export Controls Modernization Act but will let it become law, calling it 'bad and dangerous'. That reverses his Dec 24 pledge to sign. It becomes law on Jan 1: it bans sales of Nvidia's Blackwell chips to China and allows H200 exports only with 15 days' notice to Congress. Overnight at ~2 am ET: SMH $439.43 (−2.1%), Nvidia $138.46 (−2.4%), Intel $55.66 (−2.5%), Applied Materials −2.4%, Lam Research $173.49 (−3.1%) [CNBC; ABC News; Benzinga; Yahoo overnight quotes]", tickers: "SMH · NVDA · INTC · AMAT · LRCX · KLAC",
    rec: "SELL rallies in chip names; hedge Nasdaq exposure with defined risk (new QQQ put-spread play). Nvidia says it already counts no China data-centre sales, which limits the direct earnings hit." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Sun Dec 27: a message sent on President Trump's behalf to Republican lawmakers says the chip act makes a Chinese attack on Taiwan 'inevitable', calls the island part of China and asks for an emergency meeting of Congress. Reported by Axios and The Wall Street Journal; Taiwan rejected the remarks. Nasdaq-100 futures fell about 0.8% overnight [Chip Dispatch; Yahoo News/WSJ and Newscord via search; Yahoo futures]", tickers: "QQQ · SMH · TSM · NVDA · AAPL",
    rec: "WATCH: tail risk for every chip designer. It is why this edition adds an index hedge instead of another single-stock chip short." },
  { id: "t4", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "BEARISH",
    headline: "TODAY Mon Dec 28: Asian chip shares fell first. The Kospi closed −2.0% at 5,139, Samsung Electronics −2.7%, SK Hynix about −2.5% despite early HBM4E mass production; Hang Seng −1.2%, Nikkei −0.5%. Singapore charged Megaspeed, a former Nvidia customer, over servers worth about $162M allegedly tied to fraud proceeds. Micron is indicated $740.24 (−2.6%) [CNBC; Yahoo chart data; Yahoo overnight quotes]", tickers: "MU · NVDA · SMH",
    rec: "SELL rallies in memory: Micron would open about 4.6% under its 50-day ($776). A close back above that level would cancel the signal." },
  { id: "t5", ind: "tech", dayIdx: 7, future: true, impact: 3, dir: "BEARISH", conf: 1,
    basis: "Policy path: enactment is now automatic on Jan 1 [ABC News] and China has said it will 'certainly' respond [mlq.ai via search]; response → SMH down. Drift agrees (SMH −4.2% in five sessions [Yahoo chart data]). Single-outcome binary, capped at low; much is already priced",
    headline: "Fri Jan 1 (markets closed; CONFIRMED by the 10-day rule, the bill was presented on Dec 21): the Export Controls Modernization Act becomes law without a signature. First priced session is Mon Jan 4. The open question is Beijing's reply [ABC News; Benzinga; CNBC]", tickers: "SMH · AMAT · LRCX · KLAC · NVDA · INTC",
    rec: "WATCH: a named Chinese measure → SMH retests its Dec 22 area near $444 and then $410 (20-day low); no reply, or a truce signal → relief rally." },
  { id: "t6", ind: "tech", dayIdx: 10, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Jan 4, 10:00 pm ET: Samsung's 'The First Look' presentation opens the CES 2027 media days (CONFIRMED per Admiral Markets; Jan 4–5) [Admiral Markets]", tickers: "SSNLF · AAPL · GOOGL",
    rec: "WATCH only: product news, rarely a mover for US stocks." },
  { id: "t7", ind: "tech", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: AMD at CES, 1:00 pm ET with Jack Huynh (CONFIRMED per Admiral Markets), then Intel's Global Flagship Event at 6:00 pm ET (CONFIRMED). Whether Intel launches Nova Lake there is disputed: TechSpot expects it, a TweakTown item says the launch slips to February. A Jensen Huang media event the same day is a press report only. Waymo speaks at 9:30 pm ET [Admiral Markets; TechSpot and TweakTown via search]", tickers: "AMD · INTC · NVDA · GOOGL",
    rec: "WATCH: a launch is the main squeeze risk for chip shorts; keep single-name chip bets out of this date." },
  { id: "t8", ind: "tech", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: up to 303M more Anthropic shares become eligible for sale under the IPO lock-up schedule; 353M more follow on Jan 19 and again on Feb 2 (an SEC filing shows slightly smaller tranches, 299M and 349M). ANT closed at a record $157.05 on Dec 24, RSI 71 [Motley Fool via Yahoo; Admiral Markets; Yahoo chart data]", tickers: "ANT",
    rec: "WATCH: only one earlier release exists, so there is no pattern to lean on. Do not chase a stock up 92% in 21 sessions into new supply." },
  { id: "t9", ind: "tech", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: CES 2027 opens (Jan 6–9, CONFIRMED). Qualcomm's CEO speaks at 1:40 pm ET, an Nvidia physical-AI panel is listed for 2:10 pm ET, Lenovo Tech World is at 8:00 pm ET with AMD's and Intel's CEOs. Stellantis has withdrawn. No Nvidia keynote is confirmed [Admiral Markets; The Shortcut and others via search]", tickers: "QCOM · NVDA · AMD · INTC",
    rec: "WATCH only: a lighter catalyst than in years with an Nvidia keynote." },
  { id: "t10", ind: "tech", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7 before the open, call 9:00 am ET (CONFIRMED, company release): TD Synnex FQ4. Consensus EPS $6.01 against $3.83 a year ago; two increases and no cuts in 30 days, but the average moved only $0.03. Applied Digital is listed for the same week [Business Wire; Yahoo Finance estimates; TheStreet Pro]", tickers: "SNX · APLD",
    rec: "WATCH: a read on IT and AI-server spending before the large-cap reports." },
  { id: "t11", ind: "tech", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7 – Fri Jan 8 (ESTIMATED from last year's Jan 8 release): Samsung Electronics' preliminary Q4 results. Brokers have been cutting: Kiwoom to 124 trillion won from 134, Daol to 123 from 130.5; Hana stays at 134.1 [fnnews and other Korean reports via search]", tickers: "MU · SMH",
    rec: "WATCH: a miss extends the memory sell-off; a print near 134 trillion won would be the first good news for the group in two weeks. The date and the read-through to Micron are too uncertain for a lean." },
  { id: "e1", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Sat Dec 26: Iran's Revolutionary Guards said five oil tankers struck mines and caught fire near the Strait of Hormuz. US Central Command rejected the claim. On Sunday Iran gave further, conflicting counts (four to six) [Japan Today; Palestine Chronicle and Particle via search]", tickers: "USO · XLE · XOM",
    rec: "HOLD: unverified, and crude did not spike on it (see today's entry)." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Sun Dec 27: a tanker was damaged by an unknown projectile about 18 nautical miles off Khasab, Oman, according to UKMTO. Vice President Vance and Treasury Secretary Bessent have offered Iran direct talks; Tehran has not replied and says seven conditions come first [iux24; Palestine Chronicle via search; Yahoo Finance]", tickers: "USO · XLE · CVX",
    rec: "WATCH: an Iranian yes to talks would take the risk premium out of crude quickly." },
  { id: "e3", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Mon Dec 28: oil barely moved on the weekend's attacks. WTI $81.09 (+0.2%) and the active Brent contract $88.33 (+0.1%) at ~1:43 am ET; other reports quote Brent near $90.7, apparently a different contract month. USO is indicated $137.00 (+0.7%), Exxon $160.52 (+0.2%). Forecasts of a 2027 supply surplus and rising US stocks offset the shipping risk [Yahoo futures; iux24; Rio Times; Yahoo overnight quotes]", tickers: "USO · XLE · XOM · CVX",
    rec: "HOLD: Exxon's 50-day at $166 is the level for a trend change. Its Q4 consensus EPS slipped to $3.96 from $4.11 in 30 days, so there is no bullish play." },
  { id: "e4", ind: "energy", dayIdx: 3, future: false, impact: 1, dir: "BEARISH",
    headline: "TODAY Mon Dec 28: US natural gas futures fell about 6% overnight to $2.93 (at ~1:43 am ET). NOAA's outlook has the western two-thirds of the country warmer than normal through Jan 3, and storage is 6.6% above the five-year average; the January contract expires tomorrow [Yahoo futures; search summary of EIA and NOAA reports]", tickers: "UNG · EQT · LNG",
    rec: "AVOID: weather-driven, and no option chain was checked for a play." },
  { id: "e5", ind: "energy", dayIdx: 4, future: true, impact: 1, dir: "MIXED",
    headline: "Tue Dec 29, 4:30 pm ET: API weekly crude inventories [C. Scott Garliss calendar]", tickers: "USO · XLE",
    rec: "WATCH: a preview of Wednesday's official figure; no position needed." },
  { id: "e6", ind: "energy", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 10:30 am ET: EIA weekly crude inventories. USO rose on 6 of the last 10 Wednesdays, but the last one was −3.6% after a surprise build and the moves are mostly oil headlines, not the report, so no lean is set [C. Scott Garliss calendar; TheStreet Pro; Yahoo chart data]", tickers: "USO · XLE",
    rec: "WATCH: another build with tankers under attack would show how well supplied the market is." },
  { id: "e7", ind: "energy", dayIdx: 6, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 31, 10:30 am ET: EIA natural gas storage [TheStreet Pro]", tickers: "UNG · EQT",
    rec: "WATCH only: mild weather points to a small draw." },
  { id: "e8", ind: "energy", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): OPEC+ enters 2027 with output targets unchanged. The Nov 29 meeting deferred the 2027 baselines to Jun 6 'or earlier', and no January meeting was found [EBC; Oil & Gas Middle East; BigGo via search]", tickers: "USO · XLE · XOM",
    rec: "HOLD: no scheduled supply decision in the window; crude trades on Gulf headlines." },
  { id: "e9", ind: "energy", dayIdx: 13, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Jan 7 (ESTIMATED from last year's Jan 7 filing): Exxon's Q4 earnings-considerations 8-K, the first hint of oil-major Q4 profits [investor.exxonmobil.com; SEC]", tickers: "XOM · CVX · XLE",
    rec: "WATCH: consensus EPS has slipped 3.5% in 30 days; the filing can move it again." },
  { id: "h1", ind: "health", dayIdx: 2, future: false, impact: 1, dir: "BULLISH",
    headline: "Dec 24–27 (sources differ on the day): Eli Lilly's oral obesity drug Foundayo (orforglipron) was approved in Japan. US shares have not traded on it; LLY closed at $1,349.81 on Dec 24 (+1.55%). Novo Nordisk's Glemway, approved Dec 17, is due to launch in January [The CODEW and biotech newsletters via search; Yahoo chart data]", tickers: "LLY · NVO",
    rec: "HOLD Lilly: 0.9% under its 50-day, and the approval was expected. Its option strikes failed the spread test, so there is no play." },
  { id: "h2", ind: "health", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30: FDA goal date for Cogent's bezuclastinib in non-advanced systemic mastocytosis. The FDA wants a REMS safety programme over liver risk and Cogent expects the date to be extended; no new date is published. COGT closed at $26.74, 12% under its 50-day [HCPLive; OncLive; pharmaphorum; Yahoo chart data]", tickers: "COGT",
    rec: "WATCH: an extension notice is the likely outcome; no position on a single-outcome binary." },
  { id: "h3", ind: "health", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): Medicare's negotiated prices for 15 more drugs take effect (CONFIRMED), including Ozempic and Wegovy at $274 a month against a $959 list price in 2024 [Quartz; MedPath; Crowdfunded Wealth via search]", tickers: "NVO · GSK · PFE · LLY",
    rec: "HOLD: the prices have been public for more than a year." },
  { id: "h4", ind: "health", dayIdx: 16, future: true, impact: 1, dir: "MIXED",
    headline: "Sun Jan 10: FDA goal date for Roche's Enspryng in MOG antibody disease (third-party calendar only). After the window: Dyne Jan 21, Insmed Jan 28, Praxis Jan 29 [pdufa.bio]", tickers: "RHHBY · DYN · INSM · PRAX",
    rec: "WATCH only: immaterial for Roche; the later three are the real binaries." },
  { id: "h5", ind: "health", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 11: the J.P. Morgan Healthcare Conference opens in San Francisco (Jan 11–14). Johnson & Johnson presents at 12:00 pm ET (CONFIRMED, company release); GSK and Denali follow on Jan 12 [jnj.com; Merlin Trader via search]", tickers: "XBI · XLV · JNJ · GSK",
    rec: "WATCH: deals and revenue pre-announcements cluster around the opening Monday; XBI is 1.7% above its 50-day." },
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 25: an attacker used a deposit bug to take corporate cash from Coinbase. The company calls it a 'small amount' and says customer funds were untouched; on-chain trackers estimate $80–86M. First trading test is today: COIN is indicated $97.25 (−4.4%), with bitcoin −2.0% at about $48,300 [stockanalysis.com; Fox Business; Yahoo Finance; Yahoo overnight quotes]", tickers: "COIN · IBIT · MSTR",
    rec: "AVOID: 18% under its 50-day with an undisclosed loss. A confirmed figure from the company would remove one unknown." },
  { id: "f2", ind: "finance", dayIdx: 3, future: false, impact: 3, dir: "BEARISH",
    headline: "TODAY Mon Dec 28 (~1:43 am ET; the cash pre-market opens at 4:00 am): S&P 500 futures −0.37%, Nasdaq-100 −0.77%, Russell 2000 −0.24%, Dow −0.12%. Thursday's close: S&P 500 7,430.93 (+0.71%), Nasdaq Composite 25,187.15, VIX 14.82. Last week 417 S&P 500 stocks rose and 81 fell, but the PHLX Semiconductor index lost 4.4% [Yahoo futures; CNBC; TheStreet Pro]", tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD: regime NEUTRAL. The S&P 500 sits only 0.3% above its 50-day (7,406) and 0.5% above its 200-day (7,391); a close under both would turn it defensive." },
  { id: "f3", ind: "finance", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Mon Dec 28: Treasury auctions $69B of 2-year notes at 11:30 am ET and $70B of 5-year notes at 1:00 pm ET, plus $177B of bills (CONFIRMED by three calendars) [TheStreet Pro; C. Scott Garliss; CNBC]", tickers: "TLT · SHY · IEF",
    rec: "WATCH the tails: weak demand supports the bearish TLT play, strong demand is its main near-term risk. TLT is indicated $79.78 (+0.1%)." },
  { id: "f4", ind: "finance", dayIdx: 3, future: false, impact: 1, dir: "MIXED",
    headline: "TODAY Mon Dec 28, 8:30 am ET: advance goods trade balance for November (consensus −$145.8B to −$148B after −$149.7B) and wholesale inventories (+0.5% after +1.0%); Dallas Fed manufacturing at 10:30 am ET (prior 6.8) [TheStreet Pro; Rio Times]", tickers: "SPY · XLI",
    rec: "HOLD: second-tier data in a thin session." },
  { id: "f5", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 29: Treasury auctions $44B of 7-year notes at 1:00 pm ET (CONFIRMED). Case-Shiller home prices (consensus +2.4% y/y after +2.6%) and FHFA prices (−0.1%) at 9:00 am ET [TheStreet Pro; CNBC]", tickers: "TLT · IEF · ITB",
    rec: "WATCH: the last note supply of the year, $183B in two days." },
  { id: "f6", ind: "finance", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 30, 2:00 pm ET: minutes of the Dec 8–9 FOMC meeting, which raised rates to 4.00–4.25% by 12–0 (CONFIRMED by three calendars and the Fed's three-week rule). Chicago PMI at 9:45 am ET (consensus 56.1–56.6 after 57.4). A January hike is about 85% priced [TheStreet Pro; CNBC; federalreserve.gov; Cointribune]", tickers: "TLT · SPY · IWM · KRE",
    rec: "WATCH: minutes that treat January as the base case press TLT lower; any talk of pausing squeezes the bond short." },
  { id: "f7", ind: "finance", dayIdx: 5, future: true, impact: 1, dir: "MIXED",
    headline: "Wed Dec 30, 8:30 pm ET: China's official December PMIs; manufacturing consensus 49.3–49.5 after 49.4 [C. Scott Garliss; TheStreet Pro; Investing Muse]", tickers: "FXI · EEM",
    rec: "WATCH: priced in US trading on Thursday; chip-act headlines matter more for China shares this week." },
  { id: "f8", ind: "finance", dayIdx: 6, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 31: last session of 2026. Stocks trade regular hours, bonds close at 2:00 pm ET. Jobless claims at 8:30 am ET (consensus 185,000–189,000 after 181,000). SPY fell on the year's last session in 5 of the last 8 years, short of the 70% a lean needs. Markets are closed Fri Jan 1 [TheStreet Pro; NYSE; Yahoo chart data]", tickers: "SPY · TLT",
    rec: "HOLD: year-end flows are noise; do not open credit spreads in the final hour." },
  { id: "f9", ind: "finance", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Sun Jan 3: the 120th Congress takes office with Democrats in control of both chambers under President Trump. Stablecoins, prediction markets and bank rules are named as early committee topics [Pillsbury Law; S&P Global]", tickers: "SPY · COIN · XLF",
    rec: "HOLD: divided government limits big tax or spending bills; watch committee agendas." },
  { id: "f10", ind: "finance", dayIdx: 10, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Jan 4: first session of 2027 and the first to price Tesla's deliveries and any Chinese reply to the chip act. Construction spending at 10:00 am ET (forecast +0.5% after +1.7%). SPY rose on the first session in 4 of the last 8 years, so there is no lean [Admiral Markets; Yahoo chart data]", tickers: "SPY · QQQ · XLI",
    rec: "HOLD: wait for ISM and job openings on Tuesday." },
  { id: "f11", ind: "finance", dayIdx: 11, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Jan 5, 10:00 am ET: ISM manufacturing for December (forecast 55.0 after 55.4) and November job openings (forecast 7.75M after 7.739M; date CONFIRMED, bls.gov). The Santa-rally window also ends at this close [bls.gov; Admiral Markets]", tickers: "SPY · TLT · XLI · IWM",
    rec: "WATCH prices paid: with the Fed hiking, a hot ISM hits bonds first; a reading under 53 would challenge the bearish TLT play." },
  { id: "f12", ind: "finance", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: ADP private payrolls at 8:15 am ET (forecast +40,000 after +76,000). Jefferies FQ4 is listed for the same day (ESTIMATED, third-party calendar); consensus EPS slipped to $0.87 from $0.90 a week ago, $0.96 a year ago [Admiral Markets; McGrew Stocks; Yahoo Finance estimates]", tickers: "JEF · XLF · SPY",
    rec: "WATCH Jefferies for the first read on deal fees before JPMorgan and Wells Fargo on Jan 14." },
  { id: "f13", ind: "finance", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7: trade balance (forecast −$118.4B after −$120.3B) and jobless claims at 8:30 am ET; ISM services (55.3 after 55.8) and factory orders at 10:00 am ET [Admiral Markets]", tickers: "SPY · TLT · XLI",
    rec: "WATCH services prices, the stickiest part of the inflation the Fed is fighting." },
  { id: "f14", ind: "finance", dayIdx: 14, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Jan 8, 8:30 am ET: December jobs report (CONFIRMED, bls.gov). November payrolls were −6,000 with unemployment at 4.0%; early forecasts are +70,000 and 4.1%, but a formal consensus is not out yet. Michigan sentiment at 10:00 am ET. After the window: CPI Jan 13, PPI Jan 14, Fed decision Jan 27 [bls.gov; federalreserve.gov; Admiral Markets]", tickers: "SPY · TLT · IWM · QQQ",
    rec: "WATCH: a second negative payroll print would undercut the January hike and squeeze the bond short; every January spread on this page closes by this date." },
  { id: "f15", ind: "finance", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Sun Jan 10: China's order pausing its wider rare-earth export rules was still dated to expire today as of Dec 24, although Beijing confirmed the trade truce runs to Jul 10, 2027. Reuters says the extended truce does not cover export controls [Asia Times and mlq.ai via search]", tickers: "MP · FXI · SMH",
    rec: "WATCH: a lapse without a renewal notice would be the quietest way for Beijing to retaliate." },
  { id: "c1", ind: "consumer", dayIdx: 1, future: false, impact: 1, dir: "BEARISH",
    headline: "Sat Dec 26: retailers expect 18.6% of holiday sales to be returned, up from 16.8% a year ago (early NRF and ReturnPro results). Markets were closed; XRT ended Dec 24 at $84.88, 3.5% under its 50-day [Here Plymouth; Here Rock Hill; Yahoo chart data]", tickers: "XRT · TGT · AMZN · WMT",
    rec: "WATCH January commentary on margins: returns hurt stores and online sellers alike." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 1, dir: "MIXED",
    headline: "Sun Dec 27: Tesla's robotaxi counter passed an estimated 19 million miles, and the first Cybercab went to an outside customer at $29,990. Against that, service in Round Rock, Texas was suspended in mid-December and regulators question the Cybercab's self-certification. TSLA is indicated $388.16 (−1.4%) with the Nasdaq [Tesla North; Yahoo Finance; Foreign Policy Journal via search; Yahoo overnight quotes]", tickers: "TSLA",
    rec: "HOLD: this week is about deliveries; the bullish play is re-struck to the lower price." },
  { id: "c3", ind: "consumer", dayIdx: 8, future: true, impact: 3, dir: "BULLISH", conf: 1,
    basis: "Revisions: six bank and broker estimates run from 482.5K (Piper Sandler) to 510K (Goldman), all above the ~477K consensus [Admiral Markets; Tesla Newswire]. One signal; the last two comparable reports split (−2.6%, +4.65%), too few to count",
    headline: "Sat Jan 2 (ESTIMATED from past pattern, Tesla has not confirmed; priced Mon Jan 4): Tesla Q4 production and deliveries. Consensus is about 477,000 against 418,227 a year ago. Tesla's own compiled consensus was not published as of Dec 23 and may appear Dec 28–31 [Admiral Markets; Tesla Newswire; Drive Tesla Canada]", tickers: "TSLA · RIVN",
    rec: "BUY with defined risk into the report (play carried): about 490K clears the bar, below about 470K would be sold." },
  { id: "c4", ind: "consumer", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 4 – Tue Jan 5 (ESTIMATED; no company date found): December US auto sales. Cox Automotive and J.D. Power both forecast a 16.2M annual rate, against 15.7M in November [Cox Automotive; J.D. Power]", tickers: "GM · F",
    rec: "WATCH: GM and Ford are each up about 10% in five sessions, so an in-line number is priced." },
  { id: "c5", ind: "consumer", dayIdx: 11, future: true, impact: 1, dir: "BEARISH", conf: 1,
    basis: "Revisions: 11 estimate cuts against 2 increases in 30 days, consensus EPS down to $1.25 from $1.27 [Yahoo Finance estimates]. One signal",
    headline: "Tue Jan 5, 6:45 am ET, call 10:00 am (CONFIRMED, company release): RPM International FQ2. Consensus EPS $1.25 against $1.20 a year ago [Business Wire; Yahoo Finance estimates]", tickers: "RPM · SHW",
    rec: "WATCH: a paint-and-coatings read on housing. A miss tests $99 (20-day low); a beat aims for $109." },
  { id: "c6", ind: "consumer", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 (CONFIRMED, company site): Conagra FQ2. Consensus EPS $0.34 against $0.45 a year ago, flat for 30 days. Cal-Maine is listed the same week [conagrabrands.com; Yahoo Finance estimates; TheStreet Pro]", tickers: "CAG · CALM · XLP",
    rec: "WATCH: flat estimates give no lean; a guidance cut matters more than the quarter." },
  { id: "c7", ind: "consumer", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 AMC, call Thu Jan 7 at 8:00 am ET (CONFIRMED, company release): Constellation Brands FQ3. Consensus EPS $2.72 on sales of about $2.18B, against $3.06 a year ago; estimates flat for 30 days. STZ closed at $133.89, 4.0% under its 50-day [Earnings Whispers; TheStreet Pro; Yahoo Finance estimates; Yahoo chart data]", tickers: "STZ · TAP",
    rec: "WATCH: a low bar, but no signal points either way; a guidance cut would test the 20-day low at $132.92." },
  { id: "c8", ind: "consumer", dayIdx: 13, future: true, impact: 1, dir: "BULLISH", conf: 1,
    basis: "Revisions: 9 estimate increases and no cuts in 30 days; consensus EPS $0.87 against $0.77 90 days ago [Yahoo Finance estimates]. One signal",
    headline: "Thu Jan 7, about 8:00 am ET, call 9:00 am (CONFIRMED, company announcement): Lamb Weston FQ2. Consensus EPS $0.87 against $0.69 a year ago [Kalkine; Yahoo Finance estimates]", tickers: "LW · SMPL",
    rec: "WATCH only: no chain was checked. A beat with raised guidance aims for the 50-day at $53; a miss breaks $49.68." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 1, spot: "$79.67 (Dec 24 close, −0.28%; overnight ~$79.78, +0.1%) [Yahoo / OptionCharts]", sentiment: "Bearish",
    catalyst: "Supply and a hiking Fed: $69B 2-year and $70B 5-year auctions TODAY, $44B 7-year Tue Dec 29 (CONFIRMED) · FOMC minutes Wed Dec 30, 2:00 pm ET (CONFIRMED) · ISM and job openings Tue Jan 5, jobs report Fri Jan 8, CPI Wed Jan 13 (CONFIRMED, bls.gov) · Fed decision Jan 27, hike ~85% priced (FedWatch via Cointribune), before the February expiry · no earnings; next ex-dividend about Feb 1 (EST. from the payment pattern)",
    iv: "IV ~9.7% ATM (Jan 15), ~10.8% (Feb 19) · 30-day IV 9.7%, IVR 14 (one-year range 8.6–16.8%) [OptionCharts] · expected move to Jan 8 ±$0.99 (±1.2%) · 1σ to Jan 15 ±$1.71 (18 days), to Feb 19 ±$3.27 (53 days)",
    liq: "A — 30d avg ~618k contracts/day, 20d avg ~34.2M shares/day; OI 136,406 / 2,223 on the Jan 80/78.5 puts, 33,418 / 33,102 / 37,585 on the Feb 80/79/77 puts; legs 2.9–8.0% wide ($0.02–0.04) at the Dec 24 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-checked. TLT closed at a 20-session low, 1.5% under its 50-day ($80.86) and 4.2% under its 200-day ($83.18), RSI 40. The 10-year yields about 5.03%, $183B of notes sell today and tomorrow, and the bond barely rose overnight (+0.1%) despite falling stocks and the Taiwan headlines, which says the haven bid is weak. Targets $78.50, then $77.11 (one-year closing low). Risk: a real Taiwan or Gulf escalation could still trigger a rush into Treasuries; November payrolls were negative, so a weak Jan 8 report would lift bonds hard. Invalid on a close above $81. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (longer-dated)", text: "Buy $80P / sell $77P (mids 1.40 − 0.38) · Feb 19 '27 · debit $1.02 · capital ~$102 · max profit ~$198 · BE $78.98 · R:R 1:1.94 · POP ~42% · exit +75–100% (~$1.79–2.04) or at $77 / stop −50% (~$0.51) or a close above $81; close by Feb 12 (7 days to expiry) — the slower version: 53 days carries it through the Jan 27 Fed decision, which it is meant to hold through; short leg at the one-year closing low" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $80P / sell $78.50P (mids 0.805 − 0.25) · Jan 15 '27 · debit $0.56 · capital ~$56 · max profit ~$94 · BE $79.44 · R:R 1:1.68 · POP ~45% · exit +75–100% (~$0.98–1.12) or at $78.50 / stop −50% (~$0.28) or a close above $81; close by Jan 8 (7 days to expiry) — slightly in-the-money long (Δ −0.52), short leg 0.68σ below spot; covers the auctions, the Fed minutes, ISM and the jobs report" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $79P (mid 0.935) · Feb 19 '27 · debit $0.94 · capital ~$94 · max profit open-ended (~$166 at the 1σ level $76.40) · BE $78.06 · R:R 1:1.77 at 1σ · POP ~32% · exit +75–100% (~$1.65–1.88) / stop −50% (~$0.47) or a close above $81; close by Feb 9 (10 days to expiry) — long put allowed because IV rank is 14; Δ −0.38 with 53 days left" },
    ] },
  { ticker: "AMZN", name: "Amazon.com", rank: 2, spot: "$274.21 (Dec 24 close, +0.35%; overnight ~$272.92, −0.5%) [Yahoo / OptionCharts]", sentiment: "Bullish",
    catalyst: "Relative strength into year-end: 20-day closing high on Dec 24 · macro before expiry: Fed minutes Dec 30, ISM Jan 5, jobs Jan 8, CPI Jan 13 (CONFIRMED) · Q4 earnings about early February (EST., no date announced), after expiry; cons. EPS $2.39 / rev $245B · no dividend",
    iv: "IV ~25.9% ATM (Jan 15) · 30-day IV 26.7%, IVR 11 (one-year range 23.8–50.1%) [OptionCharts] · no earnings before expiry (EST.), implied earnings move n/a · expected move to Jan 8 ±$9.56 (±3.5%) · 1σ to Jan 15 ±$15.80 (±5.8%, 18 days)",
    liq: "A — 30d avg ~581k contracts/day, 20d avg ~40.1M shares/day; OI 8,444 / 18,121 on the 255/250 puts, 75,203 / 27,687 on the 275/285 calls, 30,869 / 34,256 on the 280/290 calls; legs 2.9–6.3% wide ($0.03–0.20) at the Dec 24 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-checked. Amazon is 6.4% above its 50-day ($257.70) and 9.3% above its 200-day ($250.89), RSI 64, and is indicated down less than the Nasdaq-100 overnight (−0.5% against −0.8%). Options are near their cheapest of the year. Target $284–290 (52-week closing high $284.02). Risk: it gained 5.7% in five sessions on holiday volume; estimates are not helping (one increase, four cuts in 30 days); a Chinese reply to the chip act or a worse Taiwan headline would hit all megacaps, which is what the QQQ hedge below is for. Invalid on a close below $257 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $255P / buy $250P (mids 1.435 − 0.965) · Jan 15 '27 · credit $0.47 · capital ~$453 · max profit ~$47 · BE $254.53 · R:R 1:0.10 · POP ~86% · exit +50% (buy back ~$0.23) / stop on a close through $255 or a close below $257; close by Jan 8 (7 days to expiry) — income tier: short strike 1.22σ below spot (Δ −0.14) and under the 50-day average; profits if AMZN simply holds above $255" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $275C / sell $285C (mids 7.00 − 2.965) · Jan 15 '27 · debit $4.04 · capital ~$404 · max profit ~$596 · BE $279.04 · R:R 1:1.48 · POP ~37% · exit +75–100% (~$7.07–8.08) or at $285 / stop −50% (~$2.02) or a close below $257; close by Jan 8 (7 days to expiry) — at-the-money long (Δ 0.51), short leg at $285 (0.68σ), just above the 52-week closing high" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $280C / sell $290C (mids 4.70 − 1.775) · Jan 15 '27 · debit $2.93 · capital ~$293 · max profit ~$707 · BE $282.93 · R:R 1:2.41 · POP ~28% · exit +75–100% (~$5.13–5.86) or at $290 / stop −50% (~$1.47) or a close below $257; close by Jan 8 (7 days to expiry) — needs a breakout through $284; selling the $290 call cuts cost and time decay with under three weeks left" },
    ] },
  { ticker: "CRM", name: "Salesforce", rank: 3, spot: "$156.67 (Dec 24 close, +1.87%; overnight ~$155.71, −0.6%) [Yahoo / OptionCharts]", sentiment: "Bearish",
    catalyst: "Estimate-cut and downgrade cycle, no dated company event before expiry: KeyBanc to Underweight on Dec 15–16 (sources differ) with a $145 target · macro before expiry: jobs Jan 8, CPI Jan 13 (CONFIRMED) · FQ4 earnings about late February (EST. from last year's Feb 25), after both expiries; cons. EPS $3.43 / rev $12.23B",
    iv: "IV ~36.0% ATM (Jan 15), ~39.8% (Feb 19) · 30-day IV 36.5%, IVR 28 (one-year range 24.3–67.9%) [OptionCharts] · no earnings before either expiry (EST.), implied earnings move n/a · 1σ to Jan 15 ±$12.54 (±8.0%, 18 days), to Feb 19 ±$23.78 (53 days)",
    liq: "A — 30d avg ~61.7k contracts/day, 20d avg ~10.2M shares/day; OI 4,418 / 3,662 on the Jan 155/145 puts, 2,453 / 960 on the Feb 160/140 puts, 769 on the Feb 150 put; legs 5.0–9.8% wide ($0.13–0.55) at the Dec 24 close, close to the 10% limit, so use limit orders at mid [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-checked. Salesforce is the clearest downtrend on the list: −18.9% in 21 sessions while XLK gained 6.7%, 22% under its 50-day ($201.41) and 20% under its 200-day ($195.79). Consensus EPS fell to $3.43 from $3.56 in 30 days, with 36 cuts and one increase. Targets $150.12 (one-year closing low), then $145. Risk: it is oversold (RSI 27) and software bounced on Thursday (ServiceNow +2.8%, Adobe +2.1%); it has no direct chip-act exposure, so money leaving chips could rotate into it; the average analyst target is about $246. Invalid on a close above $165. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (longer-dated)", text: "Buy $160P / sell $140P (mids 11.075 − 3.20) · Feb 19 '27 · debit $7.88 · capital ~$788 · max profit ~$1,212 · BE $152.12 · R:R 1:1.54 · POP ~45% · exit +75–100% (~$13.79–15.76) or at $140 / stop −50% (~$3.94) or a close above $165; close by Feb 12 (7 days to expiry) — in-the-money long (Δ −0.51) and 53 days of time, so an oversold bounce does not end the trade at once; expires before the late-February report (EST.)" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $155P / sell $145P (mids 4.575 − 1.405) · Jan 15 '27 · debit $3.17 · capital ~$317 · max profit ~$683 · BE $151.83 · R:R 1:2.15 · POP ~36% · exit +75–100% (~$5.55–6.34) or at $145 / stop −50% (~$1.58) or a close above $165; close by Jan 8 (7 days to expiry) — near-the-money long (Δ −0.43), short leg at KeyBanc's $145 target (0.93σ)" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $150P (mid 6.325) · Feb 19 '27 · debit $6.33 · capital ~$633 · max profit open-ended (~$1,078 at the 1σ level $132.89) · BE $143.67 · R:R 1:1.70 at 1σ · POP ~31% · exit +75–100% (~$11.08–12.66) / stop −50% (~$3.17) or a close above $165; close by Feb 9 (10 days to expiry) — long put allowed because IV rank is 28; Δ −0.35; pays if the $150.12 one-year closing low breaks" },
    ] },
  { ticker: "TSLA", name: "Tesla", rank: 4, spot: "$393.52 (Dec 24 close, −0.13%; overnight ~$388.16, −1.4%) [Yahoo / OptionCharts]", sentiment: "Bullish",
    catalyst: "Q4 deliveries ~Sat Jan 2 (EST.; not confirmed by Tesla; priced Mon Jan 4) · consensus ~477K (Visible Alpha) against six broker estimates of 482.5K–510K; a year ago 418,227 · Tesla's own compiled consensus may appear Dec 28–31 (EST.) · Q4 earnings late January (EST.), after expiry; cons. EPS $0.50 · no dividend",
    iv: "IV ~34.9% ATM (Jan 15) · 30-day IV 37.7%, IVR 5 (one-year range 36.3–63.4%) [OptionCharts] · deliveries are the binary: options expiring Jan 4 price ±$14.98 (±3.8%); the last two deliveries reports moved the stock −2.6% and +4.65% [Admiral Markets] · 1σ to Jan 15 ±$30.49 (±7.9%, 18 days, from $388.16)",
    liq: "A — 30d avg ~1.64M contracts/day, 20d avg ~33.8M shares/day; OI 19,431 / 9,163 on the 350/340 puts, 8,458 / 2,246 on the 390/415 calls, 4,716 / 10,122 on the 405/425 calls; legs 2.2–7.1% wide ($0.09–0.35) at the Dec 24 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck about $5 lower because the overnight price is 1.4% under Thursday's close; all premiums are ESTIMATES re-priced at $388.16. Deliveries are five days away, six brokers sit above consensus, and options are near their cheapest in a year. The stock is still above its 50-day ($382.97) and 200-day ($378.92). Target $415–425 (20-day closing high $424.76). Risk: the lean rests on one signal; Tesla builds and sells in China, so a Chinese reply to the chip act could overshadow a good number; a gap under $378 would end the setup before the report. Invalid on a close below $378. Conviction 3/5 (4/5 yesterday; cut for the China headlines).",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $350P / buy $340P (mids ESTIMATE at $388.16: 2.43 − 1.60) · Jan 15 '27 · credit $0.83 · capital ~$917 · max profit ~$83 · BE $349.17 · R:R 1:0.09 · POP ~89% · exit +50% (buy back ~$0.41) / stop on a close through $350 or a close below $378; close by Jan 8 (7 days to expiry) — income tier: short strike 1.25σ below the overnight price (Δ about −0.11); held through the deliveries report by design, so a drop of about 10% loses" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $390C / sell $415C (mids ESTIMATE at $388.16: 12.95 − 4.30) · Jan 15 '27 · debit $8.65 · capital ~$865 · max profit ~$1,635 · BE $398.65 · R:R 1:1.89 · POP ~35% · exit +75–100% (~$15.14–17.30) or at $415 / stop −50% (~$4.33) or a close below $378; close by Jan 8 (7 days to expiry) — at-the-money long (Δ about 0.49), short leg at $415 (0.88σ); leaves four sessions after the report is first priced on Jan 4" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $405C / sell $425C (mids ESTIMATE at $388.16: 6.91 − 2.60) · Jan 15 '27 · debit $4.31 · capital ~$431 · max profit ~$1,569 · BE $409.31 · R:R 1:3.64 · POP ~24% · exit +75–100% (~$7.54–8.62) or at $425 / stop −50% (~$2.15) or a close below $378; close by Jan 8 (7 days to expiry) — a cheaper, capped bet on a clear beat (about 490K or more); short leg at the 20-day closing high" },
    ] },
  { ticker: "QQQ", name: "Invesco QQQ Trust (index hedge)", rank: 5, spot: "$680.84 (Dec 24 close, +0.53%; Nasdaq-100 futures −0.77% overnight, which implies ~$676) [Yahoo / OptionCharts]", sentiment: "Bearish",
    catalyst: "Chip export act becomes law Fri Jan 1 (CONFIRMED by the 10-day rule), first priced Mon Jan 4 · China has promised countermeasures, no date · Fed minutes Dec 30, ISM Jan 5, jobs Jan 8, CPI Jan 13 (CONFIRMED) · Fed decision Jan 27 and the late-January megacap reports (EST.) fall before the February expiry · distributions are quarterly; none expected before expiry (EST.)",
    iv: "IV ~16.8% ATM (Jan 15), ~19.5% (Feb 19) · 30-day IV 17.4%, IVR 10 (one-year range 14.9–40.6%) [OptionCharts] · implied event move n/a · 1σ to Jan 15 ±$25.40 (±3.7%, 18 days), to Feb 19 ±$50.58 (53 days)",
    liq: "A — 30d avg ~8.37M contracts/day, 20d avg ~44.2M shares/day; OI 38,214 / 45,099 on the Jan 680/660 puts, 7,698 / 17,447 / 9,452 on the Feb 680/650/660 puts; legs 1.0–1.7% wide ($0.08–0.21) at the Dec 24 close [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing INTC. A portfolio hedge for the two bullish plays: QQQ is stuck under its 200-day ($688.55), its 50-day crossed below the 200-day in mid-December, and chips lost 4.4% last week while 417 S&P 500 stocks rose. The weekend added an export act that becomes law on Friday, a promised Chinese reply and the Taiwan warning, yet put options cost near one-year lows (IV rank 10). Trigger: a close under $672.84 (the 50-day) opens $660, then $640. Risk: breadth is strong, the year-end window is usually kind to stocks, and the act has been known for a week; a calm Chinese response would lift QQQ quickly. Invalid on a close above $690. Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (longer-dated)", text: "Buy $680P / sell $650P (mids 18.765 − 10.145) · Feb 19 '27 · debit $8.62 · capital ~$862 · max profit ~$2,138 · BE $671.38 · R:R 1:2.48 · POP ~44% · exit +75–100% (~$15.08–17.24) or at $650 / stop −50% (~$4.31) or a close above $690; close by Feb 12 (7 days to expiry) — the standing hedge: at-the-money long (Δ −0.46) with 53 days covers the Chinese response, the Fed decision and the megacap reports" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $680P / sell $660P (mids 10.44 − 4.82) · Jan 15 '27 · debit $5.62 · capital ~$562 · max profit ~$1,438 · BE $674.38 · R:R 1:2.56 · POP ~41% · exit +75–100% (~$9.84–11.24) or at $660 / stop −50% (~$2.81) or a close above $690; close by Jan 8 (7 days to expiry) — at-the-money long (Δ −0.47), short leg at the $660 support (0.82σ); four sessions remain after the act is first priced" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $660P (mid 12.415) · Feb 19 '27 · debit $12.42 · capital ~$1,242 · max profit open-ended (~$1,732 at the 1σ level $630.26) · BE $647.58 · R:R 1:1.39 at 1σ · POP ~26% · exit +75–100% (~$21.73–24.84) / stop −50% (~$6.21) or a close above $690; close by Feb 9 (10 days to expiry) — long put allowed because IV rank is 10; Δ −0.32; the uncapped version, for a real China or Taiwan escalation" },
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
// today line sits on the boundary between Dec 28 and Dec 29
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Monday, Dec 28 2026 — trading-day edition, built ~2 am ET (cash pre-market not yet open; overnight ~1:43 am ET: S&amp;P futures −0.37%, Nasdaq-100 futures −0.77%); stock and option quotes = Thu Dec 24 1:00 pm ET close (S&amp;P 500 +0.71% to 7,430.93); regime NEUTRAL</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 28)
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
