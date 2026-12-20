import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Sunday, December 20, 2026 — WEEK-AHEAD EDITION (markets closed; built ~2–4 am ET; no pre-market, futures reopen 6 pm ET).
 * Stock and ETF closes, 20-day volume and 5/10/21-session changes from Yahoo chart data (Fri Dec 18 close); 50/200-day averages and RSI computed
 * from one year of Yahoo daily closes and cross-checked against stockanalysis.com for the single stocks. Option bid/ask, open interest, volume,
 * per-strike IV and delta from the OptionCharts chain (Jan 15 '27, Dec 18 close); IV rank and 30-day option volume from OptionCharts.
 * 1σ and POP use 26 days (Sun Dec 20 → Jan 15). After-hours quotes (7:53–7:59 pm ET Friday) were within 1% of the close for all five plays,
 * so premiums are Friday's closing mids.
 * Regime: NEUTRAL (S&P 500 +1.46% Friday to 7,301.33, +5.9% in three sessions, but still 1.9% under its 50-day and 1.1% under its 200-day; VIX 17.39 vs VIX3M 20.29; 10-year 4.98%, 2-year 4.81%, dollar index 106.29, January hike ~84% priced).
 * Window: last 3 days (Dec 17) → coming 2 weeks (Jan 3).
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

// 18-day axis: Dec 17 .. Jan 3 (last 3 days → coming 2 weeks). Today = index 3 (Dec 20).
const DAYS = [
  { idx: 0, date: "Dec 17", dow: "Thu" },
  { idx: 1, date: "Dec 18", dow: "Fri" },
  { idx: 2, date: "Dec 19", dow: "Sat" },
  { idx: 3, date: "Dec 20", dow: "Sun" }, // TODAY
  { idx: 4, date: "Dec 21", dow: "Mon" },
  { idx: 5, date: "Dec 22", dow: "Tue" },
  { idx: 6, date: "Dec 23", dow: "Wed" },
  { idx: 7, date: "Dec 24", dow: "Thu" },
  { idx: 8, date: "Dec 25", dow: "Fri" },
  { idx: 9, date: "Dec 26", dow: "Sat" },
  { idx: 10, date: "Dec 27", dow: "Sun" },
  { idx: 11, date: "Dec 28", dow: "Mon" },
  { idx: 12, date: "Dec 29", dow: "Tue" },
  { idx: 13, date: "Dec 30", dow: "Wed" },
  { idx: 14, date: "Dec 31", dow: "Thu" },
  { idx: 15, date: "Jan 1", dow: "Fri" },
  { idx: 16, date: "Jan 2", dow: "Sat" },
  { idx: 17, date: "Jan 3", dow: "Sun" },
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
const LEAN_RECORD = { hits: 10, misses: 10, since: "2026-11-16" };

// ------------------------------------------------------------------ events
// dayIdx maps the event date onto the 9-day axis above.
const EVENTS = [
  { id: "t1", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 18: Micron's first session after its beat-and-raise ended −6.22% at $806.37 on 70.0M shares (1.70x the 20-day average), after trading as low as $764.38 (TheFly flagged −9.6% intraday). It closed back above its 50-day ($791.85) and 200-day ($802.42); $804.30 after hours. Reuters cites export controls, China weakness and data-centre regulation; the CEO told CNBC data-centre demand is 'higher than what we projected'. Memory peers followed: SanDisk −4.38%, Western Digital −3.93%, Seagate −2.73%. The rest of semis held: SMH +0.50% to $470.61 (a 20-day closing high, +14.9% in three sessions, still 3.5% under its 50-day at $487.74 and 10.9% under its 200-day), Nvidia +2.50% to $141.22, AMD +1.12% to $512.84, Broadcom +0.51% to $391.05 (Wells Fargo 2027 top pick, target $475), Intel +0.36% [Yahoo chart data; stockanalysis; StockTitan; Reuters via search; TipRanks]", tickers: "MU · SNDK · WDC · SMH · AVGO",
    rec: "HOLD MU only above $791.85–802.42 (its 50- and 200-day): buyers defended that zone intraday, but a beat that is sold 6% is still distribution. A close below $764.38 (Friday's low) says the memory trade has topped; SMH needs a close over $487.74 to repair its trend." },
  { id: "t2", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Dec 18: megacaps and software carried the tape on the largest options expiration on record. Apple +2.75% to $337.76 on 146.1M shares (14.6% of the S&P 500's gain on its own), Microsoft +2.95% to $452.15 on 2.2x volume, back above its 200-day ($449.39; Citi sees 45% upside, a JPMorgan 2027 pick), Tesla +4.60% to $393.33, Meta +1.23% to $712.46 (another 20-day closing high, 9.7% above its 50-day), Amazon +1.91% to $264.38, through the $262.48 December closing high, Alphabet +0.92% to $282.49. Software: IGV +3.19% to $104.43 (above its 50-day at $102.32), CrowdStrike +5.8%, Fortinet +5.8%, Palo Alto about +4.5%. Trump said Amazon and Microsoft will sign a White House AI accord. After hours: META $715.00, AMZN $266.17 [Yahoo chart data; stockanalysis; Avalon Capital / metatradingclub recaps; TheFly]", tickers: "META · AMZN · MSFT · AAPL · IGV",
    rec: "BUY strength selectively: META and AMZN are above both moving averages and both made new December closing highs (see the plays tab). MSFT has reclaimed its 200-day but is still 9.9% under its 50-day, so it is a repair, not yet a leader. Rebalance-day volume flatters every breakout; look for follow-through on normal volume." },
  { id: "t3", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18: the export-control overhang moved again without hurting Nvidia (+2.50% to $141.22, erasing early losses; still 18.9% under its 50-day at $174.14). Commerce added 47 entities in 11 countries to the Entity List, including a Megaspeed affiliate in Indonesia. Bloomberg reported Nvidia has proposed owning overseas servers and taking the first ~$5 an hour of rental revenue; Commerce Secretary Lutnick said the company faces a possible large fine; CNBC reported Nvidia is making cloud providers report suspected violations. Rep. French Hill said the investigation 'is not over'. Michael Burry said he closed his NVDA puts and bought calls [CNBC; The Hill; Bloomberg / NYT headlines via stockanalysis; Business Insider; Yahoo chart data]", tickers: "NVDA · AMD · SMH",
    rec: "WATCH: the stock is rising on bad-news days, which is how bottoms start, but a fine, indictments and a Jan 29 Senate deadline are all still open. Keep NVDA exposure defined-risk; $130.35 (Thursday's low) is support, $165.05 (the 20-day closing high) is the level that would confirm a turn." },
  { id: "t4", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Dec 18: Anthropic +12.78% to $155.07, a record close (high $155.99) on 564.1M shares vs 135.7M on Thursday, as index funds bought ahead of its Nasdaq-100 entry; its first close above a $2 trillion market value, +23.1% in ten sessions. The average analyst target ($148.57) is now below the price; $153.91 after hours. Four state attorneys general sued on Dec 17 to stop frontier-model training by Anthropic, OpenAI, Meta, SpaceX and Alphabet. Other rebalance-day volumes: Broadcom 100.3M shares, Amazon 89.6M, Microsoft 62.7M [Yahoo chart data; stockanalysis; Fast Company]", tickers: "ANT · QQQ · META · GOOGL",
    rec: "HOLD, do not add: the forced buyer finished at Friday's close, the price is above the average target, and the next lock-up tranche (up to ~303M shares) is Jan 5. Trim into strength; a close back under $137.50 (Thursday's close) would say the index add marked the high." },
  { id: "t5", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 18: Salesforce fell on software's best day in a month: CRM −0.99% to $157.66 on 1.82x volume while IGV rose 3.19%. It is 24.1% under its 50-day ($207.74) and 19.8% under its 200-day ($196.63), RSI 24, −12.5% in ten sessions, a point above its $156.77 Dec 16 closing low. Analysts keep cutting: KeyBanc to Sell with a $145 target (Dec 15), Morgan Stanley's target to $185 from $235 (Dec 17), Wells Fargo's to $170 from $200 (Dec 18); the Information reported its AI fee push 'backfired with customers'. Elsewhere: Progress Software −21.74% after results; Accenture rebounded +3.82% to $222.15 on 4.2x volume after Thursday's −3.13% [Yahoo chart data; stockanalysis statistics and forecast pages; TheFly / MarketWatch / Barron's headlines via stockanalysis; $158.25 after hours]", tickers: "CRM · IGV · PRGS · ACN",
    rec: "AVOID / SELL rallies in CRM: relative weakness on a strong software day, after a weak Q4 guide and three target cuts in a week, is the bearish tell. Bearish below $165 (the Dec 11–14 closes); the 52-week closing low is $150.12. See the plays tab for a bear put spread." },
  { id: "t6", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 17: the chip squeeze that started the three-day rally. SMH +8.33% to $468.28, Nvidia +11.75% to $137.77, AMD +11.60% to $507.18, on Trump's remark that he would 'love to' sell 'non-elite' AI chips to China and a reported ~$17B Anthropic financing for Nvidia chips; Commerce Secretary Lutnick's three-hour Senate testimony produced no new restriction. After the close Micron reported FQ1 revenue of $63.61B vs $62.12B consensus and adjusted EPS of $39.93 vs $38.34, guided FQ2 to about $68B vs $67.64B, and was sold (see Friday). The Nasdaq-100 gained 4.39% to 27,406.29 [Yahoo chart data; CNBC; prior-run sources re-checked against Yahoo closes]", tickers: "SMH · NVDA · AMD · MU",
    rec: "HOLD: three sessions have added 14.9% to SMH on a presidential remark with no policy change behind it. Do not chase; the Dec 15 lows (NVDA $119.22, Nasdaq-100 25,728) are the line the rebound must hold." },
  { id: "t7", ind: "tech", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 21: index changes take effect before the open (CONFIRMED, S&P DJI and Nasdaq releases): Anthropic, General Motors, Hilton, Kimberly-Clark and Medline trade as Nasdaq-100 members; Cheniere and Roivant join the S&P 500. It is Anthropic's first session without index demand behind it. Broadcom goes ex-dividend (stockanalysis). Earnings are micro-caps only (Ennis, Limoneira, RF Industries), and no large-cap tech company reports Dec 21–31. No IPOs are listed for the week [press.spglobal.com / Nasdaq releases via prior run and CNBC; investing.com earnings calendar; stockanalysis IPO calendar]", tickers: "ANT · QQQ · AVGO",
    rec: "WATCH ANT's first hour: after +12.8% on 564M shares, a fade on Monday would confirm the buying was mechanical. No scheduled tech catalyst until CES; year-end liquidity thins from Wednesday." },
  { id: "t8", ind: "tech", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Sun Jan 3 and just beyond the window: Anthropic's next lock-up tranche is Tue Jan 5, up to ~303M shares, then Jan 19 and Feb 2, up to ~353M each (ESTIMATED: secondary sources citing the prospectus; the Dec 15 tranche saw the stock rise 4.88%). CES runs Jan 6–9 (CONFIRMED) with an Intel keynote Tue Jan 5 at 3:00 pm PT (CONFIRMED, Intel media alert) and an AMD event the same morning (secondary source); no Nvidia keynote is listed. The US–China trade truce expires Jan 10; Trump said Dec 10 it will be extended but no new end date is published [secondary lock-up trackers; Intel media alert; CES listings via search]", tickers: "ANT · INTC · AMD · NVDA",
    rec: "WATCH: Jan 5 is the first unlock with no index buyer on the other side. For chips the truce date is the binary; hedge with January put spreads rather than selling shares." },
  { id: "e1", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Dec 18: energy stocks rose a second day while crude paused. XLE +2.32% to $60.05 on 1.63x volume (still 5.9% under its 50-day at $63.82, just under its 200-day at $60.30), Exxon +2.78% to $154.31 on 2.6x volume, clearing the $152.54 Dec 11 gap-day close, Chevron +1.95% to $200.57, SLB +3.25%, Baker Hughes +3.19%, Valero +2.84%. Crude: February Brent settled $90.02 (+0.40%), January WTI $81.25 (−0.32%); on the week Brent +6.19%, WTI +5.25%. USO +0.44% to $136.62 on 0.59x volume ($137.00 after hours). Baker Hughes: oil rigs 476 (+4; forecast 471), total 612. Yahoo's continuous CL=F and BZ=F rolled to new contracts on Friday, so their −1.0% and −2.1% prints are artefacts [Yahoo contract data CLF27 / BZG27; CNBC; Edge weekly summary; GuruFocus rig count; stockanalysis]", tickers: "XLE · XOM · CVX · SLB · USO",
    rec: "HOLD energy equities; they are finally confirming crude. XLE needs a close above its 200-day ($60.30), then $63.64 (the 20-day closing high). For crude itself, USO above its 200-day ($134.39) keeps the bullish case (see the plays tab)." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Sat Dec 19 (markets closed): the Gulf escalated again. Iran's Revolutionary Guards said four more tankers exploded or burned in and east of Hormuz, two blamed on 'mines on unauthorised routes' (CENTCOM rejects the mine claims; Reuters could not verify), and barred Hormuz traffic from Saturday evening to Sunday morning, citing storms. Houthis threatened Jeddah and all Saudi Red Sea ports after a coalition strike on Ras Isa; the coalition says it downed a missile and a drone aimed at Riyadh. Vortexa puts early-December Hormuz crude flows near 60% of pre-war levels vs about 85% in October. Russia says drones hit the Crimean Bridge (single source). No ceasefire signal. Crude futures reopen Sunday 6:00 pm ET [Reuters via Investing.com; Iran International; Times of Israel live blog; Al Jazeera headline]", tickers: "USO · XLE · XOM",
    rec: "WATCH the Sunday-night open: the headlines lean higher for crude, but Tuesday's Trump–Eisenkot meeting can cut either way. Use defined-risk structures; USO above $145.46 (the 20-day closing high) would confirm a new leg, below $132.34 the bounce has failed." },
  { id: "e3", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 18: gold and natural gas fell. February gold −1.52% to $3,677.90 (−1.76% on the week; session low near $3,630 after the Michigan survey) as the dollar hit a 21-month high per Kitco (dollar index 106.29 on Yahoo, 106.44 on another source) and the Bank of Japan's hike failed to weaken it. GLD −1.53% to $333.99, 6.1% under its 50-day ($355.66) and 15.1% under its 200-day ($393.46), 3.4% above the $322.87 closing low of the past year; $335.05 after hours. January natural gas −1.00% to $3.571, −10.07% on the week; Mizuho downgraded EQT, Antero, Gulfport, CNX and Comstock on a lower Henry Hub outlook; UNG $10.17 [Yahoo chart data; Kitco headlines via stockanalysis; Edge weekly summary; Everhint analyst roundup]", tickers: "GLD · UNG · EQT",
    rec: "SELL rallies in gold while GLD is under $341 (the Dec 11 close): a hiking Fed, a 4.98% 10-year and a 21-month-high dollar are all headwinds, and three bounces this month have failed. A bear put spread fits (IV rank 23). Avoid gas producers after a −10% week." },
  { id: "e4", ind: "energy", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 17: crude's second 4% day. WTI settled $81.51 (+4.05%) and Brent $89.66 after at least eight tankers were hit in 24 hours near Fujairah and Basra, the most in a day since the war began on Feb 28; the Revolutionary Guards declared a 'new phase' of managing Hormuz. USO +2.78% to $136.02, back above its 200-day; XLE +2.62% to $58.69, Exxon +2.20% to $150.13 [Yahoo chart data; CNBC; investingLive (prior run), closes re-checked]", tickers: "USO · XLE · XOM",
    rec: "BUY dips while USO holds its 200-day ($134.39): the supply shock is now daily. Below $132.34 (the Dec 16 close) the breakout has failed." },
  { id: "e5", ind: "energy", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 21: January WTI futures stop trading (ESTIMATED: CME calendar via search; the CME page returned an error), in the first session after a weekend of new tanker incidents and with February already the active contract at $80.69. Thin pre-holiday trade and an expiring front month can exaggerate moves [CME calendar via search; Yahoo contract data]", tickers: "USO · XLE",
    rec: "WATCH: judge the trend by USO's 200-day ($134.39) and the February contract, not the expiring January price. Cut size into the holiday." },
  { id: "e6", ind: "energy", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Dec 22: Trump meets Israel's new prime minister Gadi Eisenkot at Mar-a-Lago (date per Times of Israel, Axios and Iran International; a Reuters piece says Dec 23, so ESTIMATED). Trump said 'I would say yes' to deciding the Iran path at the meeting; other reports say the decision comes after the new year. Eisenkot's adviser says the priority is enriched uranium, not regime change. The US has notified Congress of about $7B in arms sales to Israel. API inventories at 4:30 pm ET (ESTIMATED, usual slot) [Times of Israel live blog; Iran International; Reuters via Investing.com]", tickers: "USO · XLE · XOM · LMT",
    rec: "WATCH: a two-sided binary. Broader strikes would add to the risk premium; a negotiating track or a delay would take several dollars out of Brent quickly. Call spreads, not outright calls or shares, into the meeting." },
  { id: "e7", ind: "energy", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: EIA weekly petroleum report 10:30 am ET (CONFIRMED, eia.gov: no holiday change) and natural-gas storage moved up to 12:00 pm ET (CONFIRMED, ir.eia.gov). Baker Hughes rig count is likely moved to Wednesday (ESTIMATED; its site was not reachable). Last prints: crude −2.1M barrels vs +0.86M expected, the first draw in more than a month; gas −55 Bcf; US output is near a record 14.2M b/d. Consensus and API figures are not yet published [eia.gov; ir.eia.gov; search snippet for Baker Hughes]", tickers: "USO · UNG · XLE",
    rec: "WATCH: a second straight crude draw supports WTI above $80; a build would be read against record output. Thin holiday trade exaggerates inventory surprises, so use spreads." },
  { id: "e8", ind: "energy", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 29 – Thu Dec 31: January natural-gas futures expire Dec 29 (ESTIMATED, exchange calendar via search); EIA petroleum report Wed Dec 30, 10:30 am ET (CONFIRMED, no exception listed); February Brent expires on ICE Dec 30 (ESTIMATED); EIA gas storage Thu Dec 31, 10:30 am ET (CONFIRMED, standard slot). No OPEC+ meeting falls in the window: the Nov 29 ministerial deferred 2027 output levels to June 6, 2027 'or earlier', and the seven-country subgroup set no next date. No energy company of size reports before late January [eia.gov; ir.eia.gov; Barchart / ICE calendars via search; OPEC statements via search]", tickers: "USO · UNG · XLE · XOM",
    rec: "HOLD: with no supply decision scheduled, Gulf headlines and weekly inventories set the price. EIA's December outlook still sees 2027 inventory builds, the medium-term case against the war premium." },
  { id: "e9", ind: "energy", dayIdx: 17, future: true, impact: 1, dir: "MIXED",
    headline: "Sun Jan 3: the new Congress is seated and Senate Democrats take committee gavels, with an Iran-war probe planned. EIA's next short-term energy outlook is Jan 12 (just beyond the window) [Times of Israel / Haaretz via search; eia.gov]", tickers: "USO · XLE",
    rec: "HOLD: oversight hearings are noise for crude unless they constrain strikes; the Jan 12 outlook is the next read on 2027 balances." },
  { id: "h1", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 18: health care was the worst sector on a +1.5% day (XLV +0.13% to $178.04, −0.79% on the week, 1.9% under its 50-day). Eli Lilly −0.75% to $1,315.00, a fourth straight decline and a 20-day closing low (intraday low $1,285.35; 2.6% under its 50-day at $1,350.79). Novo Nordisk −4.28% to $38.49 the day after the FDA approved Glemway: Barron's called it a 'defensive stopgap' and Novo plans to price it below Lilly's. Merck −1.36% to $136.02, Pfizer −0.85% to $25.79 (RSI 30, on 2.7x volume), AstraZeneca −1.37%, XBI −1.30% to $158.43 (still 3.0% above its 50-day). Bristol Myers +1.95% to $54.98 and Gilead +1.29% to $156.56 were the exceptions [Yahoo chart data; stockanalysis; BioPharma Dive; Barron's via search]", tickers: "XLV · LLY · NVO · MRK · PFE",
    rec: "AVOID adding to large-cap pharma: money rotated out of defensives into tech all week. LLY must hold $1,285 (Friday's low); a close below it opens the 200-day far below. XBI above $153.87 keeps biotech's uptrend." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 1, dir: "MIXED",
    headline: "Fri Dec 18 – Sat Dec 19: two more FDA rejections for manufacturing, not clinical, reasons. Hansa Biopharma received a complete response letter for imlifidase on Dec 18 (a day before its goal date) citing compliance at a contract plant in Germany, with no new studies requested. Camurus announced one for CAM2029 on Dec 19 over open inspection findings at a European contract manufacturer. With Praxis on Dec 15 that is three year-end rejections, two tied to third-party plants. Hansa closed −1.38% in Stockholm on Dec 18 (timing vs the release unverified); Camurus reacts Monday [company releases via newzino and search; pdufa.bio]", tickers: "HNSA.ST · CAMX.ST · PRAX",
    rec: "WATCH: contract-manufacturing inspections are the live risk for small companies with year-end goal dates; keep binary positions small and in shares." },
  { id: "h3", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 17: UnitedHealth +3.03% to $349.16 after a judge ended the 15-year Medicare Advantage billing case; Moderna +9.61% to $242.05 on an interim efficacy win for its cancer vaccine with Merck's Keytruda in bladder cancer; the FDA approved Novo Nordisk's Glemway (CagriSema). Friday gave part of it back: UNH −0.54% to $347.28 (8.4% under its 50-day), MRNA −0.53% to $240.76 [Yahoo chart data; stockanalysis; prior-run sources, closes re-checked]", tickers: "UNH · MRNA · NVO",
    rec: "WATCH UNH: a legal overhang is gone, but it needs a close above $362.97 (the 20-day closing high) to call a turn; it reports Jan 26." },
  { id: "h4", ind: "health", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: FDA goal date for Mineralys' lorundrostat in hypertension (CONFIRMED, ir.mineralystx.com). No early action has been reported; MLYS fell 5.88% to $12.64 on Friday. The company cites five positive trials and a sales force in place. No analyst odds or usable options data were retrieved [ir.mineralystx.com; Yahoo chart data]", tickers: "MLYS",
    rec: "WATCH: a single-outcome binary in a thin name during a run of year-end rejections. Approval with a broad label is the upside case; a delay or a manufacturing-related letter is the risk. Shares only, small size, no lean." },
  { id: "h5", ind: "health", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: FDA goal date for Gilead / Kite's anito-cel in fourth-line multiple myeloma (CONFIRMED by Gilead filings; Gilead closed its roughly $7.8B Arcellx acquisition on Apr 29, 2026). Gilead guided at least $6.0B of cumulative sales through 2029; GILD +1.29% to $156.56 on Friday. No decision has been reported [company filings via search; Yahoo chart data]", tickers: "GILD",
    rec: "HOLD: approval is the expected outcome and little upside is priced; a delay would hurt more than an approval helps. No option play." },
  { id: "h6", ind: "health", dayIdx: 10, future: true, impact: 1, dir: "MIXED",
    headline: "Sun Dec 27 – Wed Dec 30: FDA goal dates for Viatris' fast-acting meloxicam MR-107A-02 (Dec 27, CONFIRMED by the company; a Sunday, so action may come earlier; VTRS $19.74) and Saol's SL1009 (Dec 30, CONFIRMED by company release; private). Cogent's bezuclastinib (nominal date Dec 30; COGT $26.37) is expected to be extended because the FDA requires a risk-management programme. No FDA advisory committee is listed for Dec 21 – Jan 15 [investor.viatris.com via prior run; PR Newswire; pdufa.bio; fda.gov advisory calendar]", tickers: "VTRS · COGT",
    rec: "HOLD: low-impact decisions in holiday trade; treat a Cogent extension as already known." },
  { id: "h7", ind: "health", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): Medicare's negotiated prices for 15 more drugs take effect, including semaglutide at $274 a month vs a $959 list price, plus Ibrance, Xtandi, Pomalyst, Trelegy, Austedo, Vraylar, Otezla, Linzess and Calquence (ESTIMATED detail: secondary sources citing CMS; cms.gov not retrieved). The prices have been public since they were announced, so this is a known step-down rather than a surprise [secondary sources citing CMS]", tickers: "NVO · PFE · BMY · ABBV · AZN",
    rec: "HOLD: priced in, but it is one more reason NVO, PFE and BMY, all near 52-week lows, lack a January catalyst. Wait for JPM-week guidance." },
  { id: "h8", ind: "health", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Just beyond the window: ImmunityBio's Anktiva goal date in papillary bladder cancer is Wed Jan 6 (CONFIRMED, immunitybio.com; IBRX $3.77, −5.16% on Friday; commentary flags single-arm data). The J.P. Morgan Healthcare Conference runs Jan 11–14 in San Francisco (dates consistent across listings; organiser page not retrieved). UnitedHealth reports Jan 26, Bristol Myers Feb 2 (CONFIRMED, Business Wire). No healthcare company of size reports Dec 21 – Jan 3 [immunitybio.com; conference listings via search; Business Wire]", tickers: "XBI · IBRX · UNH · BMY",
    rec: "WATCH: position for JPM-week pre-announcements rather than the year-end FDA dates; XBI remains the sector's relative-strength leader." },
  { id: "f1", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Dec 18: a third straight gain. S&P 500 +1.46% to 7,301.33 (+5.92% in three sessions, the best such run since April 2025; +3.33% on the week), Dow +1.23% to 49,574.63, Nasdaq Composite +1.92% to 24,888.18, Nasdaq-100 +1.53% to 27,826.76 (at its 50-day, 27,869), Russell 2000 +0.72% to 2,687.17. VIX −14.7% to 17.39 vs VIX3M 20.29. All 11 sectors rose: communication services +2.58%, energy +2.32%, consumer discretionary +2.00%, technology +1.69%; health care +0.13% and real estate +0.20% lagged. NYSE advancers led 1,904 to 771 (single newsletter source). Quarterly expiration was the largest on record, about $7.6T notional per Citigroup or $8.3T per Asym Research. The S&P 500 is still 1.9% under its 50-day (7,439) and 1.1% under its 200-day (7,379). SPY $727.39 (+1.15% price change after going ex-dividend) [Yahoo chart data; CNBC; Reuters; Avalon Capital / metatradingclub recaps]", tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD, add only on confirmation: the rally is now broad enough to respect, but the index is under both moving averages and the five largest stocks supplied 45% of Friday's gain. A close above 7,379–7,439 (SPY ~$736–742) is the repair signal; back under 7,196 (Thursday's close) the squeeze is fading." },
  { id: "f2", ind: "finance", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18 data and rates: the Q3 current-account deficit widened to $361.4B vs about $320–328B expected (4.4% of GDP); University of Michigan final December sentiment 56.4 vs 55.7 preliminary, with 1-year inflation expectations at 3.5% (3.7% in November) and long-run 3.2%; the leading index fell 0.5% in November vs −0.1% expected; the Atlanta Fed's Q4 GDPNow is down to 1.5% from 3.1% on Dec 1. Treasury par yields: 2-year 4.81% (unchanged), 10-year 4.98% (−1 bp), 30-year 5.37%; 2s10s +17 bp; on the week the 10-year rose 10 bp. TLT $80.34 (−0.30% on price; stockanalysis shows +0.11%, consistent with a distribution going ex on Friday, not confirmed). Dollar index 106.29 (+0.23%). A January hike is 84% priced (third-party FedWatch tracker). Fed: Hammack expects to 'raise rates a few more times in 2027'; Goolsbee does not want to commit to hikes; Trump said he is 'disappointed' in Chair Warsh 'so far' [bea.gov; CNBC; conference-board.org; atlantafed.org; home.treasury.gov; frenzycap FedWatch tracker; Yahoo chart data; 24/7 Wall St]", tickers: "TLT · UUP · SPY",
    rec: "HOLD, no new bond short: yields are near 5% with a hike priced, but growth trackers are rolling over (GDPNow 1.5%, leading index −0.5%), so TLT is boxed between $79.80 and $82.34. Friday's bearish TLT play is closed for that reason (see the plays tab)." },
  { id: "f3", ind: "finance", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 18: regional banks fell on an up day again: KRE −0.23% to $61.19 (RSI 24, 11.6% under its 50-day, 1.6% above its 52-week closing low of $60.24). Large banks rose: XLF +1.22% to $54.91, back above its 200-day ($54.35), JPMorgan +1.11% to $304.23, Wells Fargo +1.88% to $78.40, Citi +2.00%, Goldman +1.03%. JPMorgan confirmed Q4 results for Thu Jan 14, about 7:00 am ET. Schwab's thinkorswim is back online after a two-day outage (CNBC; SCHW +0.89%). Bitcoin about $45,700 at Friday's Yahoo close and $46,500 on Sunday; Coinbase +0.86% to $93.67. The Senate confirmed a new CFPB chief 50–47 [Yahoo chart data; Business Wire via search; CNBC; investingLive]", tickers: "KRE · XLF · JPM · WFC · COIN",
    rec: "AVOID regionals: KRE cannot bounce even with the market +5.9% in three days. Its option quotes were too wide at Friday's close to pass this report's liquidity gate, so there is no play; bearish below $60.24. HOLD large banks into the Jan 14 reports." },
  { id: "f4", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 17: the S&P 500 rose 3.19% to 7,196.60, its second-best day of 2026, while Treasury yields jumped (10-year 4.99%, 2-year 4.81%) on jobless claims of 181k, import prices +0.8% and an ECB hike. Overnight into Friday the Bank of Japan raised its rate to 1.50% on a 7–2 vote; USD/JPY ended Friday at 161.50 (−0.40%), the Nikkei +1.20% to 60,482, and EWJ rose 0.29% to $88.63, so this report's bearish lean on the decision was a miss [Yahoo chart data; home.treasury.gov; investingLive (prior run), closes re-checked]", tickers: "SPY · TLT · EWJ",
    rec: "HOLD: stocks and yields rising together is a growth-scare unwind, not a policy pivot; the Dec 15 low (S&P 6,893) is the line for the bears." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Sat Dec 19 (markets closed): at Mar-a-Lago, Trump threatened to pull US troops from South Korea unless Seoul closes a $90B trade gap and pays more for defence; no deal, no tariff specifics and no deadline, consultations continue. Commerce's 47 Entity List additions took effect Friday. Reuters notes the S&P 500 is on track for a fourth straight monthly decline, the first such year-end streak since 1941, and that the Santa-rally window runs Dec 24 – Jan 5 [CNBC; Al Jazeera; Reuters via Yahoo]", tickers: "EWY · SPY",
    rec: "WATCH EWY on Monday; for US indices this is noise unless a tariff number appears. December is still negative for the S&P 500 (−0.3% over 21 sessions), which keeps year-end performance chasing alive." },
  { id: "f6", ind: "finance", dayIdx: 4, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Dec 21: Chicago Fed national activity index 8:30 am ET (ESTIMATED: calendar-sourced; prior −0.06). Treasury sells $95B of 13-week and $82B of 26-week bills (CONFIRMED, TreasuryDirect). Index changes take effect at the open. No Fed speakers are on the Board's calendar Dec 21–31 (federalreserve.gov) [Investrade calendar; TreasuryDirect; federalreserve.gov]", tickers: "SPY · TLT",
    rec: "HOLD: a quiet data day; the first session after a record expiration shows whether Friday's breakouts hold without options-related flows." },
  { id: "f7", ind: "finance", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: Conference Board consumer confidence 10:00 am ET (CONFIRMED, conference-board.org; consensus about 101.5–101.6 vs 103.3). Treasury reopens the 20-year bond, $13B at 1:00 pm ET (CONFIRMED, TreasuryDirect), plus $54B of 52-week and $90B of 6-week bills. Richmond Fed survey 10:00 am (tentative) [conference-board.org; TreasuryDirect; finviz calendar; NY Fed calendar]", tickers: "TLT · SPY · XRT",
    rec: "WATCH the 20-year: a weak auction with the 10-year at 4.98% would push TLT toward its $79.80 low; a strong one into year-end is the risk to bond shorts. Michigan sentiment rose in December, so a confidence miss would be a mild surprise. No lean." },
  { id: "f8", ind: "finance", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22 BMO: Paychex FQ2, call 9:30 am ET (CONFIRMED, company release). Consensus EPS $1.28–1.30 on revenue of $1.62–1.64B (vendors differ); the company guided Q2 revenue growth to about 4% and FY27 EPS to $5.90–6.01. PAYX $109.81 (+1.83% Friday on 3.0x volume), 3.0% under its 50-day ($113.17), 3.5% above its 200-day. Signals conflict: the stock fell on 5 of the last 7 report days (−8.77% in September), but Friday's option flow was call-heavy (put/call volume 0.29 on about twice normal volume) and Cintas beat and raised on Dec 17. Implied move to Jan 15 about ±6.3% [company release; Yahoo chart data; OptionCharts; stockanalysis]", tickers: "PAYX · ADP",
    rec: "WATCH: no lean, the reaction history and the positioning point in opposite directions. A hold of the 200-day ($106.08) after the print is the buy signal; a guide below 4% growth breaks it." },
  { id: "f9", ind: "finance", dayIdx: 6, future: true, impact: 3, dir: "BEARISH", conf: 1, basis: "Cleveland Fed nowcast for November core PCE is +0.25% m/m and 3.36% y/y vs consensus +0.2% and 3.3% [clevelandfed.org inflation nowcasting, updated Dec 18]; a hot core → yields up → TLT down. Not counted: TLT fell on 5 of the last 8 PCE days (under 70%) and rose on the last two [Yahoo chart data]; a January hike is already 84% priced",
    headline: "Wed Dec 23, 8:30 am ET: November personal income and outlays with PCE inflation (CONFIRMED, bea.gov; consensus core +0.2% m/m and 3.3% y/y, headline +0.1% and 3.7%; October core +0.3% / 3.3%), Q3 GDP third estimate (CONFIRMED; 4.3% expected, unchanged) and durable goods (consensus sources conflict on the sign). New home sales 10:00 am (about 650–675k vs 701k). Treasury reopens the 2-year floating-rate note ($28B) and the 5-year TIPS ($24B) (CONFIRMED, TreasuryDirect). Jobless claims probably move to this session because federal offices close Dec 24 (ESTIMATED; calendars conflict; about 190k vs 181k). The Atlanta Fed updates GDPNow. Last full session before Christmas [bea.gov; Reuters poll / FXStreet via search; TreasuryDirect; NY Fed calendar; atlantafed.org]", tickers: "TLT · SPY · ITB",
    rec: "WATCH: the nowcast points to a core print that rounds up to +0.3% m/m or 3.4% y/y, which would lift the 2-year and weigh on TLT; with a January hike already 84% priced the damage should be modest. A clean +0.2% is the relief case for bonds and for small caps." },
  { id: "f10", ind: "finance", dayIdx: 7, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 24 – Fri Dec 25: NYSE closes at 1:00 pm ET on Thursday (bonds 2:00 pm) and is closed Friday (nyse.com, carried from the prior run; calendars agree). Federal offices are closed Dec 24, so the Fed's Thursday releases move to Mon Dec 28 (CONFIRMED, federalreserve.gov). The Santa-rally window (last five sessions of the year and first two of the next) opens Thursday [nyse.com via prior run; federalreserve.gov; Reuters via Yahoo]", tickers: "SPY · TLT",
    rec: "HOLD: no new positions into a half-day; short-dated options lose three non-trading days of time value over the long weekend." },
  { id: "f11", ind: "finance", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 28 – Tue Dec 29: Treasury sells 2-year and 5-year notes on Monday and 7-year notes on Tuesday (dates CONFIRMED on the tentative schedule; sizes are announced Dec 23–24, n/a), all settling Dec 31, alongside 13- and 26-week bills. The Fed's delayed weekly releases land Monday. Case-Shiller home prices are due this week (day not confirmed) [Treasury tentative auction schedule; TreasuryDirect; federalreserve.gov]", tickers: "TLT · SHY · SPY",
    rec: "WATCH: three coupon auctions in two thin sessions with the 2-year at 4.81%; a tail at the 2-year says the front end has further to reprice, strong year-end demand is the risk to bond bears." },
  { id: "f12", ind: "finance", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 2:00 pm ET: minutes of the Dec 8–9 FOMC meeting, which raised the funds rate 25 bp to 4.00–4.25% on a 12–0 vote (CONFIRMED, federalreserve.gov). Since then Williams, Hammack and Waller have pointed to more hikes in 2027 and Goolsbee has pushed back. Chicago PMI is listed on Dec 28, 30 or 31 depending on the calendar (ESTIMATED; prior 57.4). Next FOMC Jan 26–27 (CONFIRMED) [federalreserve.gov; 24/7 Wall St; calendar listings via search]", tickers: "TLT · SPY · XLF",
    rec: "WATCH: how many members wanted a faster pace is the tell; hawkish minutes hit the 2-year, gold and regional banks first. No reason to pre-position in a holiday-thin tape." },
  { id: "f13", ind: "finance", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 31 – Fri Jan 1: a full NYSE session on Thursday with jobless claims at 8:30 am ET (tentative, NY Fed calendar) and the 2-, 5- and 7-year notes settling; markets are closed Friday Jan 1. The data that matter follow: construction spending Mon Jan 4 (CONFIRMED, census.gov), JOLTS Tue Jan 5 (CONFIRMED, bls.gov), the December jobs report Fri Jan 8 (CONFIRMED; consensus about +75k after −6k, unemployment 4.1%), CPI Wed Jan 13 (CONFIRMED). Banks: JPMorgan Jan 14 and US Bancorp Jan 15 (CONFIRMED by the companies); Citi, Wells Fargo and Morgan Stanley Jan 14, Bank of America Jan 15, Goldman Jan 19 (ESTIMATED) [NY Fed calendar; census.gov; bls.gov; Business Wire; stockanalysis]", tickers: "SPY · TLT · XLF · JPM",
    rec: "HOLD: the next real macro test is the Jan 8 jobs report, a week before January option expiry. Year-end liquidity is thin, so use spreads and keep size small." },
  { id: "c1", ind: "consumer", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Dec 18 BMO: Carnival +6.51% to $31.25 on 75.4M shares (4.7x the 20-day average), a new 20-day closing high and 9.8% above its 50-day. FQ4 adjusted EPS $0.24 vs its ~$0.20 guide (consensus $0.22–0.25 depending on vendor, so beat-or-miss varies by source) on revenue of $6.46B. FY27 adjusted EPS guide about $2.50 vs $2.56 consensus and Q1 about $0.07 vs $0.11, but yields are guided up about 3.2%, nearly two-thirds of 2027 is booked, and the dividend rises 33% to $0.20 a quarter. Goldman named CCL and Royal Caribbean 2027 top picks. Royal Caribbean +5.91% to $325.23, Norwegian +6.96% [investing.com; TheFly; TipRanks; Yahoo chart data]", tickers: "CCL · RCL · NCLH",
    rec: "HOLD / buy pullbacks toward $29.88 (the old 20-day high): a stock that rallies 6.5% on a below-consensus guide is under accumulation. No option play: at Friday's close most CCL strikes were quoted wider than this report's 10% limit despite IV rank 2." },
  { id: "c2", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Dec 18 BMO: Darden +5.99% to $245.37, a record close, on 3.4x volume even though FQ2 adjusted EPS of $2.21 missed the $2.26 consensus (supply costs): sales +6% to $3.29B, comparable sales +3.6%, the low end of the FY27 EPS guide raised to $11.20 (range $11.20–11.35), and an exclusive Uber Eats deal for Olive Garden from early 2027. CarMax added +7.03% to $60.25 on 2.5x volume after Thursday's +13.9% (now 15.5% above its 50-day, RSI 68). Consumer discretionary was a top-three sector (XLY +2.00% to $117.67) [stockanalysis; TheFly; Yahoo chart data]", tickers: "DRI · KMX · XLY",
    rec: "HOLD winners, don't chase: DRI above $244.79 (the prior high) keeps the breakout; KMX is +25% in three sessions and extended. Both option chains are too thin for spreads." },
  { id: "c3", ind: "consumer", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 18: Nike −6.65% to $31.75, a 52-week low, on 73.6M shares (3.0x) in its first session after FQ2 (revenue −11%, all four regions down). Bloomberg reported a hiring freeze, travel cuts and an admission of share loss; Morgan Stanley sees downside to the implied second half. Winnebago −6.00% to $21.61 after FQ1 adjusted EPS of $0.22 vs $0.33 and a cut to its FY27 guide ($1.40–2.00). Other 52-week lows on an up day: General Mills −2.82% to $29.93, Lennar −3.13% to $64.02 (−10.4% in three sessions), KB Home −2.61% to $39.52, D.R. Horton −1.32% to $130.60; ITB −0.75% to $84.32 [Yahoo chart data; Bloomberg / TheFly headlines via stockanalysis; StockTitan]", tickers: "NKE · WGO · GIS · LEN · ITB",
    rec: "AVOID / SELL rallies: names making 52-week lows on heavy volume in a +5.9% market face tax-loss selling into year-end. Bearish NKE below $33.45 (Friday's high). No option play: the Jan 15 $30 put and $37.50 call were quoted wider than 10% of mid at Friday's close." },
  { id: "c4", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 17: Lennar −5.49% to $66.09 on 3.9x volume after its FQ4 miss (EPS $0.79 ex-items vs $1.43 consensus, orders −20%, Q1 gross margin guided to about 11%), with November housing starts −7.1% and permits −8.2% m/m, both below consensus. CarMax +13.90% to $56.29 on an FQ3 beat; Nike reported after the close (see Friday) [Yahoo chart data; stockanalysis; CNBC (prior run), closes re-checked]", tickers: "LEN · ITB · KMX",
    rec: "AVOID builders: the group could not lift on either of the two best market days in a month." },
  { id: "c5", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Sun Dec 20: Disney's 'Avengers: Doomsday' took a record $180M on its opening day (including $75M of previews), and weekend projections run $360–388M (Deadline $360–380M, Boxoffice Pro about $377M, The Numbers $388M) against the $360.1M record. That beats Disney's own ~$310M but is below the $400–425M pre-release forecasts; global was about $533M through Friday. Critics 42%, audience 84% on Rotten Tomatoes. 'Dune: Part Three' is tracking $79–84M. Studio estimates arrive today. Super Saturday: only the NRF forecast (a record 173.8M shoppers) is available, no traffic read yet. Disney closed Friday at $129.12 (+2.18%) [Variety; Deadline; Boxoffice Pro; The Numbers; NRF; Yahoo chart data]", tickers: "DIS · WBD · CNK · IMAX",
    rec: "WATCH: a record that falls short of the whisper number is a coin-flip for Monday; DIS needs a close above $133.17 (the 20-day closing high) to break out. No lean." },
  { id: "c6", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 21: the first session to price the weekend: Disney on the final box-office count, retailers on any Super Saturday traffic reads (none published as of Sunday morning), and Camurus on its FDA letter. XRT closed Friday at $85.98 (+1.34%), 2.2% under its 50-day ($87.94) and −4.8% in a month while the S&P 500 is −0.3% [Yahoo chart data; Deadline; NRF]", tickers: "DIS · XRT · WMT · TGT",
    rec: "HOLD: retail is not pricing a strong holiday, so the bar is low; XRT back above $87.94 would be the first sign of a January rebound trade." },
  { id: "c7", ind: "consumer", dayIdx: 5, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "Shares fell the session after 6 of the last 8 reports (−2.96%, +16.65%, −1.55%, −8.54%, −0.63%, −0.45%, −5.21%, +4.82%; three of the dates inferred from volume) [Yahoo chart data]; close-peer read-through and revisions: Lennar missed FQ4 EPS by 45% and fell to a 52-week low, KBH revenue consensus has drifted from ~$1.59B to ~$1.53B, Barclays downgrade Dec 10 [stockanalysis; Earnings Whispers]. Not counted: Friday's put/call volume of 7.93 (only 2,883 contracts); drift −15.1% in ten sessions is offset by RSI 30 and 14.1% short interest",
    headline: "Tue Dec 22 AMC: KB Home FQ4 and FY26, call 5:00 pm ET (CONFIRMED, company release Dec 8). Consensus EPS $1.19–1.22 on revenue of $1.53–1.56B (vendors differ; whisper $1.15); its own guide is revenue of $1.45–1.65B and a 16.0–16.6% gross margin. KBH −2.61% to $39.52 on Friday, a 52-week low, −15.1% in ten sessions, 14.4% under its 50-day ($46.17), RSI 30, short interest 14.1% of float. Barclays cut it to Hold on Dec 10 (target $43). Options are thin (2,883 contracts on Friday vs a 941 average), so it fails this report's liquidity gate. New home sales follow Wednesday at 10:00 am [company release; Earnings Whispers / investing.com; Yahoo chart data; stockanalysis; OptionCharts]", tickers: "KBH · LEN · DHI · ITB",
    rec: "AVOID longs into the print; no option play (liquidity gate). A miss likely extends the slide toward the mid-$30s; a clean beat can squeeze a 14% short interest, so do not short shares into it either." },
  { id: "c8", ind: "consumer", dayIdx: 9, future: true, impact: 1, dir: "MIXED",
    headline: "Sat Dec 26 – Mon Dec 28: Mastercard SpendingPulse, the first hard holiday-sales read (ESTIMATED: no date announced; last year's came Dec 23, so it could arrive earlier). The bar is Mastercard's own forecast of +5.5% ex-autos and gas [Mastercard forecast via prior run and search]", tickers: "XRT · AMZN · WMT · TGT · MA",
    rec: "HOLD: a print at or above +5.5% supports the online winners (AMZN) first; a miss with XRT already weak argues for waiting for January comps." },
  { id: "c9", ind: "consumer", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Jan 2: Tesla Q4 production and deliveries (ESTIMATED date, per Goldman; Tesla's IR page was not reachable). Consensus about 477K (Visible Alpha), which would be +14% y/y; Goldman is at 510K. Q3 beat at 486.5K vs 469K. TSLA +4.60% to $393.33 on Friday, +12.65% on the week, back above its 50-day ($381.61) and 200-day ($379.07); IV rank 9. Headlines cut both ways: a Cybercab crash in an Austin suburb on Dec 17, a California driverless-testing application, EU approval for its assisted-driving software [Goldman / Visible Alpha via search; Yahoo chart data; OptionCharts; WSJ / TechCrunch headlines via stockanalysis]", tickers: "TSLA",
    rec: "WATCH: one broker above consensus is not a sourced lean. A print above 490K with the stock over $381 opens $424.76 (the 20-day closing high); below 470K it likely retests the 200-day. Earnings are estimated for Jan 27." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "META", name: "Meta Platforms", rank: 1, spot: "$712.46 (Fri Dec 18 close, +1.23%; after hours ~$715.00, +0.36% at 7:59 pm ET; week-ahead edition, no pre-market on Sunday) [Yahoo chart data / stockanalysis ($712.46)]", sentiment: "Bullish",
    catalyst: "Relative strength and a breakout: a second straight 20-day closing high, +15.6% in a month vs S&P 500 −0.3% · Reuters / The Information (Dec 17): an enterprise version of its Muse AI assistant planned for H1 2027; 'JPMorgan likes just two Magnificent 7 stocks for 2027' (Invezz headline) · PCE Dec 23, FOMC minutes Dec 30, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, before expiry) · Q4 earnings Jan 27 AMC (EST., stockanalysis), after expiry; cons. EPS n/a this run · last ex-dividend Dec 14 ($2.10); next ~March (EST.), after expiry",
    iv: "IV ~35% ATM (Jan 15; 710C 35.1%, 730C 34.2%, 740C 33.8%, 770C 33.0%, 640P 38.3%, 630P 38.8%) · 30-day IV 34.9%, IVR 34 (one-year range 23.5–57.2%) [OptionCharts] · no earnings before expiry, implied move n/a (next-week expected move ±4.2%) · 1σ to Jan 15 ±$66.6 (±9.3%, 26 days)", liq: "A — 30d avg ~466k contracts/day (Fri 474k, put/call volume 0.47), 20d avg ~15.7M shares/day; OI 5,678 on the 640P, 6,851 on the 630P, 3,545 on the 710C, 4,212 on the 740C, 4,230 on the 730C, 5,853 on the 770C; legs 2.3–9.1% wide ($0.30–1.25) at the Dec 18 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED and working (Friday's report $703.80 → $712.46, +1.23%), strikes re-set higher. Meta remains the megacap leading the tape: $712.46 is 9.7% above its 50-day ($649.70) and 13.4% above its 200-day ($628.06), RSI 65, with new 20-day closing highs on both Thursday and Friday; short interest is 2.7% of float and IV has fallen to rank 34, so call spreads cost less than a week ago. Target $740, then $770 (the 52-week closing high is $777.59); the 1σ level is $779. Risk: it is +13.9% in ten sessions, Friday's volume was rebalance-inflated, EU and UK regulators landed fresh fines and a failed Ofcom challenge last week, and leaders are usually sold last if the index rolls over under its 50-day. Invalid on a close below $650 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $640P / buy $630P (mids 5.5 − 4.25) · Jan 15 '27 · credit $1.25 · capital ~$875 · max profit ~$125 · BE $638.75 · R:R 1:0.14 · POP ~86% · exit +50% (buy back ~$0.62) / stop on a close through $640 or a close below $650; close by Jan 8 (7 days to expiry) — income tier: short strike 1.09σ below spot (Δ −0.14) and $10 under the 50-day; profits if META simply stays above $640" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $710C / sell $740C (mids 29.9 − 16.3) · Jan 15 '27 · debit $13.60 · capital ~$1,360 · max profit ~$1,640 · BE $723.60 · R:R 1:1.21 · POP ~42% · exit +75–100% (~$23.80–27.20) / stop −50% (~$6.80) or a close below $650; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.55), short leg at the $740 first target (0.41σ); R:R above 1:1" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $730C / sell $770C (mids 20.23 − 7.88) · Jan 15 '27 · debit $12.35 · capital ~$1,235 · max profit ~$2,765 · BE $742.35 · R:R 1:2.24 · POP ~31% · exit +75–100% (~$21.61–24.70) / stop −50% (~$6.17) or a close below $650; close by Jan 5 (10 days to expiry) — pays ~2.2× on a continuation toward $770 (0.86σ, just under the 52-week high); a spread rather than a long call because the 730C alone costs $2,023, over the capital cap" },
    ] },
  { ticker: "AMZN", name: "Amazon.com", rank: 2, spot: "$264.38 (Fri Dec 18 close, +1.91%; after hours ~$266.17, +0.68% at 7:59 pm ET; week-ahead edition, no pre-market on Sunday) [Yahoo chart data / stockanalysis ($264.38)]", sentiment: "Bullish",
    catalyst: "Breakout through the $262.48 December closing high on 2.06x volume (rebalance day) · Dec 18 headlines: a Zipline drone-delivery deal (CNBC), BofA sees limited cost from New York City's delivery bill (TheFly), Trump says Amazon and Microsoft will sign a White House AI accord (Reuters via TheFly) · Mastercard SpendingPulse ~Dec 26–28 (EST.; bar +5.5%) · PCE Dec 23, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, before expiry) · Q4 earnings Feb 4 AMC (EST., stockanalysis), after expiry; cons. EPS n/a this run · no dividend",
    iv: "IV ~29.5% ATM (Jan 15; 265C 29.6%, 275C 28.6%, 280C 28.0%, 240P 33.8%, 230P 36.4%) · 30-day IV 29.2%, IVR 21 (one-year range 23.8–50.1%) [OptionCharts] · no earnings before expiry, implied move n/a (next-week expected move ±3.6%) · 1σ to Jan 15 ±$20.8 (±7.9%, 26 days)", liq: "A — 30d avg ~653k contracts/day (Fri 789k, put/call volume 0.43), 20d avg ~43.5M shares/day; OI 13,290 on the 240P, 17,789 on the 230P, 16,315 on the 265C, 27,922 on the 280C, 73,680 on the 275C; legs 3.3–7.7% wide ($0.06–0.30) at the Dec 18 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED and working (Friday's report $259.43 → $264.38, +1.91%), strikes re-set higher. The trigger named on Friday fired: Amazon closed above its $262.48 20-day closing high, 3.0% over its 50-day ($256.59) and 5.9% over its 200-day ($249.71), RSI 57, with short interest only 1.0% of float. Target $275 (73.7k calls open) then $280–284 (the 52-week closing high is $284.02). Holiday data are the near-term catalyst and IV rank is 21, the cheapest of the five plays' call sides. Risk: the breakout volume was inflated by the index rebalance, the stock is still −1.3% over a month, New York's delivery bill adds cost at the margin, and a hot PCE on Wednesday would hit long-duration growth first. Invalid on a close below $249.71 (the 200-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $240P / buy $230P (mids 1.69 − 0.87) · Jan 15 '27 · credit $0.82 · capital ~$918 · max profit ~$82 · BE $239.18 · R:R 1:0.09 · POP ~87% · exit +50% (buy back ~$0.41) / stop on a close through $240 or a close below $249.71; close by Jan 8 (7 days to expiry) — income tier: short strike 1.17σ below spot (Δ −0.13), under both moving averages and the $244.43 December closing low; profits if AMZN simply stays above $240" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $265C / sell $280C (mids 8.85 − 3.05) · Jan 15 '27 · debit $5.80 · capital ~$580 · max profit ~$920 · BE $270.80 · R:R 1:1.59 · POP ~37% · exit +75–100% (~$10.15–11.60) / stop −50% (~$2.90) or a close below $249.71; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.52), short leg at $280 (0.75σ), just under the 52-week closing high; R:R near 1:1.6" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $275C (mid 4.58) · Jan 15 '27 · debit $4.58 · capital ~$458 · max profit open-ended (~$562 at the 1σ level $285.20) · BE $279.58 · R:R 1:1.23 at 1σ · POP ~23% · exit +75–100% (~$8.02–9.16) / stop −50% (~$2.29) or a close below $249.71; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 21; Δ 0.34 on the most liquid strike in the chain (73.7k open interest), 26 days to expiry; needs the breakout to follow through on normal volume" },
    ] },
  { ticker: "CRM", name: "Salesforce", rank: 3, spot: "$157.66 (Fri Dec 18 close, −0.99%; after hours ~$158.25, +0.37% at 7:59 pm ET; week-ahead edition, no pre-market on Sunday) [Yahoo chart data / stockanalysis ($157.66)]", sentiment: "Bearish",
    catalyst: "Estimate and rating pressure after the Dec 2 FQ3 report (weak Q4 revenue guide, stock −10% to −13% that day): KeyBanc cut to Sell, target $145 (Dec 15); Morgan Stanley target $185 from $235 (Dec 17); Wells Fargo $170 from $200 (Dec 18); Canaccord $225 from $260 (Dec 14) [stockanalysis forecast page] · The Information: its AI fee push 'backfired with customers' (TheFly) · year-end tax-loss selling (−38.9% over 52 weeks) · PCE Dec 23, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, before expiry) · next earnings ~late Feb (EST.; not listed), after expiry · last ex-dividend Dec 17, none before expiry",
    iv: "IV ~37.5% ATM (Jan 15; 160P 37.1%, 155P 38.0%, 145P 39.2%, 175C 37.3%, 185C 38.3%) · 30-day IV 37.5%, IVR 30 (one-year range 24.3–67.9%) [OptionCharts] · no earnings before expiry, implied move n/a (next-week expected move ±4.8%) · 1σ to Jan 15 ±$15.8 (±10.0%, 26 days)", liq: "A — 30d avg ~61k contracts/day (Fri 57.8k, put/call volume 0.79), 20d avg ~9.8M shares/day; OI 952 on the 175C, 2,083 on the 185C, 3,628 on the 160P, 2,354 on the 145P, 5,356 on the 155P; legs 4.0–8.8% wide ($0.05–0.40) at the Dec 18 close; the 180C (21% wide) and 140P (13%) fail the gate and are not used [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing the IWM index hedge (bearish, $264.92 → $266.81, +0.71% against; closed). Instead of fighting a market that is +5.9% in three days, this short is a stock that fell on those days: CRM lost 0.99% on Friday while software (IGV) rose 3.19%, is 24.1% under its 50-day ($207.74) and 19.8% under its 200-day ($196.63), and has had a Sell rating and three target cuts in a week on AI-driven pricing pressure; FY28 EPS consensus sits below FY27 on stockanalysis. Target $150.12 (the 52-week closing low), then $145 (KeyBanc's target, the short put strike). Risk: RSI is 24 and the stock is −12.5% in ten sessions, so a January-effect bounce in beaten-down software is the obvious danger; forward P/E is about 10 and 41 of 55 analysts still rate it Buy; short interest is only 2.9% of float. Invalid on a close above $165 (above the Dec 11–14 closes). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $175C / buy $185C (mids 1.5 − 0.57) · Jan 15 '27 · credit $0.93 · capital ~$907 · max profit ~$93 · BE $175.93 · R:R 1:0.10 · POP ~82% · exit +50% (buy back ~$0.47) / stop on a close through $175 or a close above $165; close by Jan 8 (7 days to expiry) — income tier: short strike 1.10σ above spot (Δ 0.18), above the Dec 9 gap-down close ($174.77); profits if CRM simply stays below $175" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $160P / sell $145P (mids 7.4 − 1.94) · Jan 15 '27 · debit $5.46 · capital ~$546 · max profit ~$954 · BE $154.54 · R:R 1:1.75 · POP ~44% · exit +75–100% (~$9.55–10.92) / stop −50% (~$2.73) or a close above $165; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.52), short leg at $145 (0.80σ), KeyBanc's target and below the 52-week low; R:R 1:1.75" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $155P (mid 5.05) · Jan 15 '27 · debit $5.05 · capital ~$505 · max profit open-ended (~$807 at the 1σ level $141.88) · BE $149.95 · R:R 1:1.60 at 1σ · POP ~33% · exit +75–100% (~$8.84–10.10) / stop −50% (~$2.52) or a close above $165; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 30; Δ −0.40 with 26 days to expiry; needs a break of the $156.77 Dec 16 closing low" },
    ] },
  { ticker: "GLD", name: "SPDR Gold Shares", rank: 4, spot: "$333.99 (Fri Dec 18 close, −1.53%; after hours ~$335.05, +0.32% at 7:58 pm ET; week-ahead edition, no pre-market on Sunday) [Yahoo chart data / stockanalysis ($333.99)]", sentiment: "Bearish",
    catalyst: "Dollar at a 21-month high (Kitco; dollar index 106.29), 10-year at 4.98%, a January Fed hike 84% priced; February gold $3,677.90 (−1.52% Fri) · PCE Dec 23 (nowcast leans hot), 2-/5-/7-year auctions Dec 28–29, FOMC minutes Dec 30, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, all before expiry) · FOMC Jan 26–27, after expiry · Gulf escalation is the opposing catalyst (Trump–Eisenkot meeting Dec 22, EST.) · no earnings, no dividend",
    iv: "IV ~24.8% ATM (Jan 15; 335P 24.8%, 325P 25.5%, 315P 26.6%, 360C 25.2%, 370C 25.8%) · 30-day IV 24.8%, IVR 23 (one-year range 19.3–42.9%) [OptionCharts] · no earnings; macro data are the binaries, implied move n/a (next-week expected move ±3.0%) · 1σ to Jan 15 ±$22.1 (±6.6%, 26 days)", liq: "A — 30d avg ~392k contracts/day (Fri 328k, put/call volume 0.66), 20d avg ~10.5M shares/day; OI 21,898 on the 360C, 18,458 on the 370C, 71,931 on the 335P, 5,659 on the 315P, 2,642 on the 325P; legs 2.7–8.7% wide ($0.05–0.30) at the Dec 18 close [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing TLT (bearish, $80.58 → $80.34, −0.30%; working but closed). Both express a hawkish Fed, but TLT is boxed in a $79.80–82.34 range with growth trackers falling (GDPNow 1.5%), while gold is in a clean downtrend: GLD is 6.1% under its 50-day ($355.66) and 15.1% under its 200-day ($393.46), fell on Friday even as the Bank of Japan hiked, and each December bounce has stalled lower ($352.71, $340.79, $339.19). Target $322.87 (the one-year closing low), then $312–315 (the 1σ level and the short put strike). Risk: this is a crowded-consensus short at the low end of a year's range; a Hormuz or Saudi escalation or a soft PCE would spark a sharp safe-haven bid, and several banks published $5,000 targets for 2027 last week. Invalid on a close above $341 (the Dec 11 close). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $360C / buy $370C (mids 1.96 − 0.98) · Jan 15 '27 · credit $0.98 · capital ~$902 · max profit ~$98 · BE $360.98 · R:R 1:0.11 · POP ~84% · exit +50% (buy back ~$0.49) / stop on a close through $360 or a close above $341; close by Jan 8 (7 days to expiry) — income tier: short strike 1.18σ above spot (Δ 0.16), above the 50-day ($355.66) and the Dec 9 bounce high; profits if GLD simply stays below $360" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $335P / sell $315P (mids 8.9 − 2.59) · Jan 15 '27 · debit $6.31 · capital ~$631 · max profit ~$1,369 · BE $328.69 · R:R 1:2.17 · POP ~42% · exit +75–100% (~$11.04–12.62) / stop −50% (~$3.15) or a close above $341; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.48, 71.9k open interest), short leg at $315 (0.86σ), below the one-year closing low; R:R above 1:2" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $325P (mid 4.95) · Jan 15 '27 · debit $4.95 · capital ~$495 · max profit open-ended (~$817 at the 1σ level $311.88) · BE $320.05 · R:R 1:1.65 at 1σ · POP ~27% · exit +75–100% (~$8.66–9.90) / stop −50% (~$2.48) or a close above $341; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 23; Δ −0.31 with 26 days to expiry; a small-premium bet on a break of $322.87" },
    ] },
  { ticker: "USO", name: "United States Oil Fund", rank: 5, spot: "$136.62 (Fri Dec 18 close, +0.44%; after hours ~$137.00, +0.28% at 7:53 pm ET; crude futures reopen Sunday 6:00 pm ET) [Yahoo chart data / stockanalysis ($136.62)]", sentiment: "Bullish",
    catalyst: "Supply shock still building: four more tankers reported hit on Sat Dec 19, Hormuz closed overnight, Houthi threats to Saudi Red Sea ports; Hormuz crude flows ~60% of pre-war (Vortexa) · Brent Feb $90.02, WTI Jan $81.25 on Dec 18; week +6.2% / +5.3% · Trump–Eisenkot meeting Dec 22 (EST.; one source says Dec 23), possible Iran decision · January WTI expiry Dec 21 (EST.) · EIA weekly Dec 23 and Dec 30, 10:30 am ET (CONFIRMED) · no OPEC+ meeting in the window · no earnings, no dividend",
    iv: "IV ~34% ATM (Jan 15; 130C 34.3%, 135C 33.8%, 140C 34.0%, 145C 34.8%, 150C 36.6%) · 30-day IV 33.9%, IVR 7 (one-year range 27.1–128.2%) [OptionCharts] · no earnings; headlines are the binary, implied move n/a (next-week expected move ±4.1%) · 1σ to Jan 15 ±$12.4 (±9.1%, 26 days)", liq: "A — 30d avg ~110k contracts/day (Fri 101k, put/call volume 0.48), 20d avg ~2.7M shares/day; OI 1,280 on the 130C, 6,827 on the 145C, 1,841 on the 135C, 5,963 on the 150C, 2,630 on the 140C; legs 2.2–5.6% wide ($0.08–0.20) at the Dec 18 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED and flat (Friday's report $136.02 → $136.62, +0.44%), strikes kept and re-priced. USO held above its 200-day ($134.39) while crude paused on Friday, energy equities finally confirmed (XLE +2.32%, Exxon +2.78% on 2.6x volume), and the weekend brought more tanker incidents and a temporary Hormuz closure with no ceasefire signal. Implied volatility is at the 7th percentile of its one-year range, so calls are cheap for an event-driven market. Target $145–146.6 (the 20-day closing high and the 50-day), then the 1σ level near $149. Risk: the lowest-conviction play. USO's bounce came on below-average volume (0.59x Friday), US output is near a record 14.2M b/d with rigs rising, EIA still projects 2027 inventory builds, and Tuesday's Mar-a-Lago meeting could just as easily open a negotiating track that erases the premium. Invalid on a close below $132.34 (the Dec 16 close). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM, wide)", text: "Buy $130C / sell $145C (mids 9.2 − 2.29) · Jan 15 '27 · debit $6.91 · capital ~$691 · max profit ~$809 · BE $136.91 · R:R 1:1.17 · POP ~47% · exit +75–100% (~$12.09–13.82) / stop −50% (~$3.46) or a close below $132.34; close by Jan 5 (10 days to expiry) — in-the-money long (Δ 0.72) puts the breakeven at $136.91, about where USO trades, so it profits if crude merely holds its gains; short leg at $145 near the 20-day closing high; used instead of a put credit spread because the 1σ put (the 125P pays $1.22, the 120P is 10.9% wide) leaves no clean spread" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $135C / sell $150C (mids 6.05 − 1.44) · Jan 15 '27 · debit $4.61 · capital ~$461 · max profit ~$1,039 · BE $139.61 · R:R 1:2.25 · POP ~39% · exit +75–100% (~$8.07–9.22) / stop −50% (~$2.31) or a close below $132.34; close by Jan 5 (10 days to expiry) — near-the-money long (Δ 0.58), short leg at $150, about the 1σ level; R:R above 1:2 with implied volatility at the bottom of its range" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $140C (mid 3.78) · Jan 15 '27 · debit $3.78 · capital ~$378 · max profit open-ended (~$524 at the 1σ level $149.02) · BE $143.78 · R:R 1:1.39 at 1σ · POP ~27% · exit +75–100% (~$6.61–7.56) / stop −50% (~$1.89) or a close below $132.34; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 7; Δ 0.42, 26 days to expiry; open-ended exposure to a Hormuz escalation for under $400" },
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
// today line sits on the boundary between Dec 20 and Dec 21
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Sunday, Dec 20 2026 — Week-ahead edition (markets closed; built ~2–4 am ET; no pre-market, futures reopen 6 pm ET); stock and option quotes = Fri Dec 18 close (S&P 500 +1.46% to 7,301.33, +3.33% on the week, still 1.9% under its 50-day; VIX 17.39; 10-year 4.98%; Brent $90.02; weekend: more tanker incidents in the Gulf, record Avengers opening day)</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 20)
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
