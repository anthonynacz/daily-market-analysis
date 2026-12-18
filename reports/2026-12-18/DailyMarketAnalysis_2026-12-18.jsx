import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Friday, December 18, 2026 — TRADING DAY, built pre-market ~2:30 am ET (overnight-session and after-hours quotes ~2:00–2:15 am ET; the 4 am pre-market had not opened).
 * Stock and ETF closes, 20-day volume and 5/10/21-session changes from Yahoo chart data (Thu Dec 17 close); 50/200-day averages and RSI for ETFs computed
 * from one year of Yahoo daily closes, for stocks from stockanalysis.com statistics pages (closes cross-checked between the two). Option bid/ask, open interest,
 * volume, per-strike IV and delta from the OptionCharts chain (Jan 15 '27, Dec 17 session); IV rank, IV percentile and 30-day option volume from OptionCharts.
 * The Nasdaq API (earnings calendar, option chain) returned HTTP 503 all run. 1σ and POP use 28 days (Fri Dec 18 → Jan 15). All five plays traded within 1% of
 * Thursday's close after hours / overnight, so premiums are Thursday's closing mids.
 * Regime: NEUTRAL (S&P 500 +3.19% Thursday to 7,196.60 on a chip-led short-covering rally, +4.4% in two days, but still 3.4% under its 50-day and 2.4% under its 200-day; VIX 20.38 vs VIX3M 22.01; 10-year 4.99%, 2-year 4.81%, dollar index 106.05, January hike ~80% priced).
 * Window: last 3 days (Dec 15) → coming 2 weeks (Jan 1).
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

// 18-day axis: Dec 15 .. Jan 1 (last 3 days → coming 2 weeks). Today = index 3 (Dec 18).
const DAYS = [
  { idx: 0, date: "Dec 15", dow: "Tue" },
  { idx: 1, date: "Dec 16", dow: "Wed" },
  { idx: 2, date: "Dec 17", dow: "Thu" },
  { idx: 3, date: "Dec 18", dow: "Fri" }, // TODAY
  { idx: 4, date: "Dec 19", dow: "Sat" },
  { idx: 5, date: "Dec 20", dow: "Sun" },
  { idx: 6, date: "Dec 21", dow: "Mon" },
  { idx: 7, date: "Dec 22", dow: "Tue" },
  { idx: 8, date: "Dec 23", dow: "Wed" },
  { idx: 9, date: "Dec 24", dow: "Thu" },
  { idx: 10, date: "Dec 25", dow: "Fri" },
  { idx: 11, date: "Dec 26", dow: "Sat" },
  { idx: 12, date: "Dec 27", dow: "Sun" },
  { idx: 13, date: "Dec 28", dow: "Mon" },
  { idx: 14, date: "Dec 29", dow: "Tue" },
  { idx: 15, date: "Dec 30", dow: "Wed" },
  { idx: 16, date: "Dec 31", dow: "Thu" },
  { idx: 17, date: "Jan 1", dow: "Fri" },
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
const LEAN_RECORD = { hits: 10, misses: 9, since: "2026-11-16" };

// ------------------------------------------------------------------ events
// dayIdx maps the event date onto the 9-day axis above.
const EVENTS = [
  { id: "t1", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 17: chips drove the biggest S&P 500 gain since Nov 23. SMH +8.33% to $468.28 on 1.29x volume (20-day closing high is $469.17; still 4.5% under its 50-day at $490.47 and 11.3% under its 200-day). Nvidia +11.75% to $137.77 on 1.18x volume (21.7% under its 50-day at $175.92), AMD +11.60% to $507.18 (back above its 50-day at $496.19), Broadcom +7.87% to $389.05, Intel +9.21% to $58.59, Arm +12.77%. Drivers: Trump told Reuters he would 'love to' sell 'non-elite' AI chips to China, and a report that Anthropic is lining up about $17B of financing (Apollo, Blackstone, Goldman) to buy Nvidia chips. A US official told NBC there is 'no change to our chip or semiconductor export policy'. After hours: NVDA $135.04 (−1.98%), AMD $497.86 (−1.84%); SMH $454.79 overnight (−2.88%) [Yahoo chart data; stockanalysis; NBC News; Swingfolio close brief; Yahoo quote pages]", tickers: "SMH · NVDA · AMD · AVGO · INTC",
    rec: "HOLD, don't chase an 8% day that rests on a presidential remark with no policy change behind it. Bulls need SMH to close above its 50-day ($490.47); a close back under $447.86 (Thursday's low) says the squeeze is over, where a bear put spread fits." },
  { id: "t2", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17, 9:00 am ET: Commerce Secretary Lutnick's Senate Banking testimony on export controls ran more than three hours and produced no new restriction. He conceded Commerce could have moved earlier against Megaspeed, blamed an interagency delay tied to Xi's visit, said Jensen Huang 'should be investigated' but not indicted, and said indictments of two other individuals would come 'very soon' (the acting Attorney General said he did not authorise that comment). Commitments: stiffer penalties (chipmakers 'must know where their chips are') and a draft rule requiring software that disables chips taken to China. Chair Scott wants Nvidia board members and its general counsel to appear by Jan 29. Reuters reported Dec 15 that Nvidia suspended shipments of several AI chips to Chinese customers; the New York AG is reportedly probing Huang and Megaspeed [CNBC live blog; NPR / PBS via search; investingLive; Newsquawk]", tickers: "NVDA · AMD · SMH",
    rec: "WATCH: the market treated 'no new curbs' as a green light, but the legal overhang (indictments, a NY AG probe, a Jan 29 deadline) is still open. Keep NVDA exposure defined-risk; $130.35 (Thursday's low) is the first support." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 17 AMC: Micron FQ1 FY27 beat and guided above consensus, and the stock was sold. Revenue $63.61B vs $62.12B consensus (above the top of the $61.5B ± $1.5B guide); adjusted EPS $39.93 vs $38.34; gross margin 86.7%; FQ2 guide revenue about $68B vs $67.64B and EPS $43.15 vs $42.33; buyback authorisation raised by $36B. MU had closed +7.24% at $859.81 (a 20-day closing high, +21.1% in five sessions), then traded $802.90 after hours (−6.62%), back at its 50-day ($796.44) and 200-day ($800.37). Headlines blame a revenue guide only ~0.5% above consensus and flat margin guidance; Wells Fargo had cut MU to Equal Weight (target $860 from $1,400) before the print. Read-through after hours: SanDisk −5.44%, Western Digital −2.11% [CNBC; stockanalysis; TheFly / Bloomberg / MarketWatch headlines via stockanalysis; 24/7 Wall St]", tickers: "MU · SNDK · WDC · SMH",
    rec: "AVOID new longs until MU holds $796–800 (its 50- and 200-day) on a closing basis; selling a beat-and-raise is a bearish tell for the memory trade. A close below $796 opens $743–757 (Dec 11–15 closes); bearish traders should use put debit spreads, IV is ~70%." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 17: megacaps joined the rally. Alphabet +5.23% to $279.92 (still 6.3% under its 50-day), Microsoft +4.00% to $439.20 on 1.28x volume (2.2% under its 200-day at $449.19, 12.7% under its 50-day; Morgan Stanley named it a top pick, target $650), Meta +3.82% to $703.80, a new 20-day closing high, 8.3% above its 50-day ($649.87), Amazon +3.65% to $259.43 (above its 50-day at $256.39 and 200-day at $249.48), Apple +0.66% to $328.73 on 1.46x volume, ending a six-day slide. After hours all five were within ±1% (META $700.37, AMZN $259.08, MSFT $439.37) [Yahoo chart data; stockanalysis; 24/7 Wall St]", tickers: "META · MSFT · GOOGL · AMZN · AAPL",
    rec: "BUY strength selectively: META and AMZN are the two megacaps above both moving averages; MSFT needs a close over $449.19 before the downtrend is repaired (yesterday's bearish MSFT play is closed, see the plays tab)." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 17 BMO: Accenture FQ1 FY27 beat, guided the next quarter light and fell. EPS $4.06 vs $3.94 consensus (TheFly; other vendors $3.90), revenue $19.4B vs $19.34B, bookings $21.5B (+2%). FQ2 revenue guide $17.85–18.5B vs $18.66B consensus; FY27 EPS $14.39–14.81 and 3–6% local-currency growth maintained. ACN −3.13% to $213.98 on 2.29x volume (low $210.63), a new 20-day closing low, −10.9% in five sessions, 10.6% under its 50-day ($239.23). Software lagged the tape too: Salesforce +1.58% to $159.24 (RSI 25) after KeyBanc cut it to Underweight (target $145); IGV +3.37% vs Nasdaq-100 +4.39% [TheFly via stockanalysis; Yahoo chart data; Newsquawk]", tickers: "ACN · CRM · IBM · IGV",
    rec: "AVOID ACN and seat-based software: a guide-down sold on a +3% market day is real weakness. Bearish below $210.63 (Thursday's low); the 200-day at $191.69 is the next reference." },
  { id: "t6", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 17: AI-cloud names extended. Oracle +6.75% to $120.01 on 1.22x volume, closing above its 50-day ($118.67) for the first time since its FQ2 report, +24.0% in five sessions, after FERC cleared a gas pipeline for its Stargate campus; KeyBanc lifted its target to $300 from $165. Anthropic +4.64% to $137.50, a record close (high $139.89) one session before it enters the Nasdaq-100; eight firms initiated at Buy, targets up to $175. Palantir +6.47% to $194.80, a 20-day high; CoreWeave +9.44% to $51.61. After hours: ORCL $118.30 (−1.42%), CRWV $50.18 (−2.77%) [stockanalysis; Yahoo chart data; Newsquawk]", tickers: "ORCL · ANT · PLTR · CRWV",
    rec: "HOLD ORCL above $118.67 (the reclaimed 50-day); HOLD ANT but do not add: index-add buying ends at today's close and the Jan 5 lock-up tranche follows." },
  { id: "t7", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 16: Jabil's FQ1 FY27 blowout started the hardware rebound. Core EPS $4.96 vs $4.05 consensus, revenue $12.5B vs $11.01B, FY27 core EPS outlook raised to $22.25 from $17.55. JBL rose from $237.56 to $287.42 (+20.99%) and added +7.16% to $308.00 on Thursday on 2.27x volume, just above its 200-day ($306.85), despite a Baird downgrade to Neutral ('sell into the rally', target $300); $301.88 after hours. Same day: SMH +5.54% to $432.29, Apple's $8.5B commitment to buy memory from Micron's Virginia plant, and a $4.3B investment-grade facility for CoreWeave [stockanalysis; Newsquawk; Yahoo chart data]", tickers: "JBL · MU · SMH · CRWV",
    rec: "HOLD JBL, trim into the 200-day: RSI 70 and +33% in five sessions with a fresh sell-the-rally downgrade. Support is $288 (Thursday's low)." },
  { id: "t8", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 15: Oracle's FQ2 report (Mon Dec 14 AMC) was the lone bright spot on a −1.3% day for the S&P 500: ORCL +9.86% to $108.32. Revenue $22.1B (+38%) vs $21.32B, adjusted EPS $2.04 vs $1.89, cloud infrastructure +146%; remaining performance obligations $638B, down from $664B, and free cash flow −$24.4B; it is refunding about $13.3B of customer prepayments on export-restricted deals. The same day Nvidia closed at $119.22, its 2026 low, and the Nasdaq-100 fell to 25,728.48 [Oracle IR / stockanalysis via search; Newsquawk; Yahoo chart data]", tickers: "ORCL · NVDA · QQQ",
    rec: "HOLD: the Dec 15 low ($119.22 NVDA, 25,728 Nasdaq-100) is now the level the rebound must not revisit; ORCL's shrinking backlog and negative cash flow are the bear case to watch." },
  { id: "t9", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Fri Dec 18: Micron's first regular session after its report coincides with quarterly options expiration and the index rebalance at the close (CONFIRMED, S&P DJI and Nasdaq releases). Nasdaq-100 adds Anthropic (ANT), General Motors, Hilton, Kimberly-Clark and Medline; drops Alnylam, CoreWeave, DexCom, Microchip Technology and Old Dominion. S&P 500 adds Cheniere and Roivant, drops Alexandria Real Estate and Mosaic; S&P MidCap 400 adds Life Time and TG Therapeutics. Nasdaq-100 futures −0.99% and S&P 500 futures −0.49% at ~1:50 am ET; MU $802.90 after hours; BlackBerry (FQ3 EPS $0.09 vs $0.05, FY27 guide raised, FQ4 revenue guide light) $11.38 after hours (−2.81%) [press.spglobal.com; Nasdaq release via Morningstar; Yahoo; stockanalysis; TheFly]", tickers: "MU · QQQ · ANT · CRWV · BB",
    rec: "HOLD: expect heavy closing-auction volume and pinning near big strikes; do not read direction into the last hour. Whether MU holds $796–800 by the close is the tell for semis next week." },
  { id: "t10", ind: "tech", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 21: index changes take effect before the open (CONFIRMED): Anthropic trades as a Nasdaq-100 member and CoreWeave as a non-member for the first time. Broadcom goes ex-dividend (stockanalysis). No large-cap tech company reports between Dec 21 and Dec 31 (only micro-caps such as RF Industries and Ennis on Dec 21), and a dedicated sweep found no big-tech keynote, developer conference, investor day or notable US IPO in the window. Chicago Fed national activity index 8:30 am ET (CONFIRMED, chicagofed.org; prior −0.06) [press.spglobal.com; Nasdaq release via Morningstar; investing.com earnings calendar; stockanalysis; chicagofed.org]", tickers: "ANT · QQQ · AVGO · CRWV",
    rec: "HOLD: with forced index buying finished, ANT trades on its own supply and demand; a first close under $129.96 (Thursday's low) would say the add was the high. No scheduled tech catalyst until CES." },
  { id: "t11", ind: "tech", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 and just beyond the window: early-January tech catalysts. Anthropic lock-up tranche Tue Jan 5, up to ~303M shares, then Jan 19, up to ~353M (ESTIMATED: secondary sources citing the prospectus). CES runs Jan 6–9 in Las Vegas (CONFIRMED dates) with AMD's press conference and an Intel event on the Jan 5 media day; no Nvidia keynote is listed (Huang reported as a 'featured guest'). The US–China trade truce expires Sun Jan 10; Trump and China's commerce ministry say it will be extended but no new end date is published; Section 301 exclusions and the port-fee pause run to Jan 9. Senate Banking wants Nvidia directors to appear by Jan 29 [secondary lock-up trackers; CES listings via search; Washington Post / Bloomberg / Al Jazeera via search; NBC News; CNBC]", tickers: "ANT · NVDA · AMD · INTC",
    rec: "WATCH: Jan 5 is the first unlock with no index demand behind it, so trim ANT strength into year-end rather than add. For chips the truce date is the binary: hedge with January put spreads rather than selling outright." },
  { id: "e1", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 17: crude rose about 4% for a second day. WTI settled $81.51 (+$3.17, +4.05%) and Brent $89.66 (+$3.48), from $76.08 and $83.17 on Tuesday, after at least eight tankers were attacked in 24 hours near Fujairah and Basra, the most since the Gulf war began in February; Wednesday's EIA report had shown a 2.1M-barrel crude draw vs a +0.86M build expected. USO +2.78% to $136.02 on only 0.65x volume, back above its 200-day ($134.18) and 7.3% under its 50-day ($146.80). Equities followed this time: XLE +2.62%, Exxon +2.20% to $150.13 (also a $13.85B Papua LNG final investment decision), Chevron +2.04% to $196.74, SLB +3.60%, Halliburton +3.54%. Overnight: WTI $80.44 (−1.31%), Brent $87.24, USO $136.20 (+0.13%). Investing.com shows February WTI at $80.62 (a different contract) [Yahoo chart data; investingLive; Swingfolio; stockanalysis; Yahoo quote page]", tickers: "USO · XLE · XOM · CVX · SLB",
    rec: "BUY dips while USO holds its 200-day ($134.18): the supply shock is now daily and the equities have started to confirm. Below $132.34 (Wednesday's close) the breakout has failed. Yesterday's bearish XOM play is closed (see the plays tab)." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: natural gas fell and gold bounced. EIA storage for the week ended Dec 11: −55 Bcf to 3,756 Bcf, 153 Bcf above a year ago and 219 Bcf above the five-year average (consensus n/a). January gas fell from $3.897 to $3.607 (−7.4%) on warm forecasts and ample supply; UNG −6.03% to $10.28, $10.04 overnight. Gold futures settled $3,734.60 per Yahoo (+2.6% from $3,638.80; Swingfolio cites $3,720.30, +2.24%) as the dollar index slipped 0.53% to 106.05; GLD +1.22% to $339.19 on 0.69x volume, still 4.9% under its 50-day ($356.55). Overnight gold $3,690.20 (−1.19%), GLD $335.96 (−0.95%) [ir.eia.gov; Yahoo chart data; Swingfolio; Yahoo quote pages]", tickers: "UNG · GLD",
    rec: "AVOID both for now: gas is trading weather, not the oil shock, and gold's bounce came on light volume with 10-year yields at 4.99%. GLD needs a close above $340.79 (the Dec 11 close) first." },
  { id: "e3", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 16: the first US crude draw in more than a month turned oil around. EIA: crude −2.1M barrels vs +0.86M expected; WTI settled $78.34 (+2.97%) from $76.08 and Brent $86.18 from $83.17; USO +3.89% to $132.34. The equities did not follow that day (Exxon +0.18% to $146.90, Chevron +0.73% to $192.81). Analyst action in the same window: Citi cut Devon (target $44 from $60), Diamondback, Matador, Northern Oil and Viper to Neutral. Chevron signed term sheets in Iraq for West Qurna 2 and won a Texas permit for a data-centre power plant [investingLive; Yahoo chart data; 24/7 Wall St; Reuters headlines via stockanalysis; Newsquawk]", tickers: "USO · XOM · CVX · DVN · FANG",
    rec: "HOLD integrateds over shale: Citi's downgrades target the price-sensitive producers. Exxon needs a close above $152.54 (the Dec 11 gap-day close) to confirm the turn." },
  { id: "e5", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Fri Dec 18: Baker Hughes rig count 1:00 pm ET (time ESTIMATED; prior oil rigs 472). Geopolitics is the swing factor: Trump is to decide on Iran after meeting Israel's prime minister next week (no date), and Energy Secretary Wright is in early talks on sending US crude to China for refining. Overnight Brent traded near $87–88 after Thursday's $89.66 settle [investing.com; investingLive; Yahoo chart data]", tickers: "USO · XLE · XOM",
    rec: "HOLD: headline risk runs both ways into the weekend (another tanker strike vs a de-escalation signal). Use defined-risk positions and do not add size on a Friday." },
  { id: "e6", ind: "energy", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 21 – Tue Dec 22: NYMEX January WTI futures stop trading Mon Dec 21 (ESTIMATED: derived from the CME rule, calendar page not retrieved). API weekly inventories Tue Dec 22, 4:30 pm ET (ESTIMATED, usual slot). Front-month expiry in thin pre-holiday trade follows a two-day, 7% rally [CME rule via search; Yahoo chart data]", tickers: "USO · XLE",
    rec: "WATCH: expiry can exaggerate front-month moves; USO holds later contracts, so judge the trend by its 200-day ($134.18), not the expiring price." },
  { id: "e7", ind: "energy", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: two EIA releases in one session: weekly petroleum status report 10:30 am ET (CONFIRMED, eia.gov: no December holiday change) and natural gas storage moved up to 12:00 pm ET (CONFIRMED, ir.eia.gov). Last prints: crude −2.1M barrels vs +0.86M expected; gas −55 Bcf to 3,756 Bcf [eia.gov; ir.eia.gov; investingLive]", tickers: "USO · UNG · XLE",
    rec: "WATCH: a second straight crude draw would support WTI above $80; thin holiday trade exaggerates inventory surprises, so cut size or use spreads into the release." },
  { id: "e8", ind: "energy", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 29 – Thu Dec 31: January natural gas futures expire Dec 29 (ESTIMATED, not verified); EIA petroleum report Wed Dec 30, 10:30 am ET (CONFIRMED) and gas storage Thu Dec 31, 10:30 am ET (regular slot, no change listed). No OPEC+ decision is scheduled: the Nov 29 meeting deferred 2027 quotas to June 6, 2027 'or earlier', and the next monitoring committee is late January or early February with no date published. No energy company of size reports before Exxon and Chevron on Jan 29 (stockanalysis) [eia.gov; Rigzone / TASS via search; stockanalysis]", tickers: "USO · UNG · XLE · XOM",
    rec: "HOLD: no scheduled supply decision before late January, so the Gulf headlines and weekly inventories set the price; expect wide ranges in thin year-end trade." },
  { id: "h1", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 17: Moderna +9.61% to $242.05 (up as much as ~24% intraday) after its cancer vaccine intismeran with Merck's Keytruda cleared an interim efficacy bar in the Phase 2 INTerpath-005 bladder-cancer trial; Merck +2.70% to $137.89. Citi and RBC cautioned on Moderna's valuation after the run. XBI +2.57% to $160.52, 4.4% above its 50-day ($153.69) and +10.5% in a month, the strongest sector trend on the board; XLV +0.83% lagged the market. AstraZeneca agreed to buy Rhythm Pharmaceuticals for about $10B (BioPharma Dive; another report says up to $11.2B) [stockanalysis; Swingfolio; TheFly; BioPharma Dive; Yahoo chart data]", tickers: "MRNA · MRK · XBI · AZN",
    rec: "HOLD biotech winners: XBI above $153.69 keeps the uptrend, and M&A plus clean readouts are supporting it. Do not chase MRNA after a 24% intraday spike that faded to +9.6%." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 17: UnitedHealth +3.03% to $349.16 after a judge ended the 15-year Medicare Advantage billing case, rejecting the Justice Department's $2.1B claim. Volume was light (0.69x) and the stock is still 8.1% under its 50-day ($379.72) and 6.7% under its 200-day ($374.36). Wednesday's investor update guided 2027 adjusted EPS above $23.50 (consensus $23.45) and revenue above $457B (consensus $463.3B), raised FY26 EPS to about $20.75 and planned ~$5B of buybacks in 2027. Next report Jan 26 BMO [stockanalysis; Newsquawk; Yahoo chart data]", tickers: "UNH · HUM · ELV",
    rec: "WATCH: a legal overhang is gone, but a close above $362.97 (the 20-day closing high) is needed to call a turn; below $330.48 the downtrend resumes." },
  { id: "h3", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: the FDA approved Novo Nordisk's Glemway (CagriSema), the first obesity shot pairing a GLP-1 with amylin (22.7% mean weight loss in REDEFINE 1). Novo +1.51% to $40.21 ($40.94 after hours); Eli Lilly −0.46% to $1,325.00, a 20-day closing low and 1.7% under its 50-day ($1,347.88), $1,314.50 after hours, even though BMO named it a 2027 top pick and the EU approved its oral Foundayo (orforglipron) on Dec 16 [stockanalysis; TheFly; Newsquawk; Yahoo chart data]", tickers: "NVO · LLY",
    rec: "HOLD LLY above $1,300; a competitor approval on a day the stock made a 20-day low argues for patience rather than adding. NVO needs follow-through above $41." },
  { id: "h4", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 16: Pfizer fell a second day after its 2027 outlook, −4.10% to $25.50 (from $27.96 on Dec 14), a 20-day closing low. It recovered +2.00% to $26.01 on Thursday on 1.22x volume after Argus called the weakness a buying opportunity; RSI 31.5, 9.7% under its 50-day ($28.81) and 4.0% under its 200-day ($27.10). Merck's tulisokibart 'underwhelmed' in ulcerative colitis while its CORALreef cholesterol trial met its endpoint [Yahoo chart data; stockanalysis; TheFly; BioPharma Dive; Newsquawk]", tickers: "PFE · MRK",
    rec: "AVOID PFE until it reclaims $26.59 (Tuesday's close); oversold bounces under a falling 50-day tend to fade. Ex-dividend Jan 22." },
  { id: "h5", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 14 – Tue Dec 15: Bristol Myers fell about 8.5% to $54.79 after milvexian (with J&J) failed the Phase 3 LIBREXIA stroke trial; it closed Thursday at $53.93 (+0.88%), no recovery. Praxis Precision received an FDA complete response letter for relutrigine on Dec 15, ahead of its Dec 27 goal date (aggregator-sourced). No other CRLs were found for Dec 15–18 [stockanalysis; pdufa.bio]", tickers: "BMY · JNJ · PRAX",
    rec: "AVOID BMY: no base yet after losing a key pipeline asset; bearish below $55." },
  { id: "h6", ind: "health", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: FDA goal date for Mineralys' lorundrostat in hypertension (CONFIRMED, ir.mineralystx.com); no decision reported yet. Also in the window with aggregator-sourced dates (ESTIMATED): Camurus CAM2029 (Dec 18) and Hansa's imlifidase (Dec 19). No FDA advisory committee is listed for Dec 18 – Jan 8 [ir.mineralystx.com; pdufa.bio]", tickers: "MLYS",
    rec: "WATCH: a single-outcome binary in a thin name; approval with a broad label is the upside case, a delay or narrow label the risk. Shares only, small size, no lean." },
  { id: "h7", ind: "health", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: FDA goal date for Gilead / Kite's anito-cel in fourth-line multiple myeloma (date per Arcellx / Gilead filings via search; no decision reported). Gilead −0.44% to $154.56 on Thursday, lagging a +3.2% market [search summaries of company filings; stockanalysis]", tickers: "GILD",
    rec: "HOLD: approval is the expected outcome; the stock's failure to bounce with the market says little is priced for an upside surprise, and a delay would hurt. No option play." },
  { id: "h8", ind: "health", dayIdx: 12, future: true, impact: 1, dir: "MIXED",
    headline: "Sun Dec 27 – Wed Dec 30: FDA goal dates for Viatris' fast-acting meloxicam MR-107A-02 (Dec 27, CONFIRMED, investor.viatris.com; a Sunday, so action may come earlier) and Saol's SL1009 (Dec 30, CONFIRMED by company release). Cogent's bezuclastinib (nominal date Dec 30) is expected to slip: the company said Dec 7 the FDA requires a risk-management programme and it expects the date to be extended [investor.viatris.com; BioSpace; Cogent release via finviz / HCPLive]", tickers: "VTRS · COGT",
    rec: "HOLD: low-impact decisions in holiday trade; treat a Cogent extension as already known." },
  { id: "h9", ind: "health", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Just beyond the window: ImmunityBio's Anktiva goal date Jan 6 (ESTIMATED); the J.P. Morgan Healthcare Conference Jan 11–14 (CONFIRMED), the usual venue for 2027 guidance and pre-announcements; UnitedHealth reports Jan 26 BMO, Pfizer Feb 2, Lilly Feb 3 (stockanalysis). No healthcare company of size reports Dec 21–31 [pdufa.bio; conference listing via search; stockanalysis; investing.com earnings calendar]", tickers: "XBI · XLV · UNH · LLY",
    rec: "WATCH: position for JPM-week pre-announcements rather than the year-end FDA dates; XBI is the sector's relative-strength leader going in." },
  { id: "f1", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 17: the S&P 500 rose 3.19% to 7,196.60, its second-best day of 2026 and the biggest two-day gain since April 2025. Dow +2.21% to 48,973.79, Nasdaq Composite +4.14% to 24,420.18, Nasdaq-100 +4.39% to 27,406.29, Russell 2000 +2.34% to 2,667.86; equal-weight S&P only +1.73%. VIX −14.3% to 20.38. NYSE advancers led decliners 2,219 to 611. All 11 sectors rose: technology +5.71%, energy +2.62%, industrials +2.20%, financials +2.03%; staples +0.34% and health care +0.83% lagged. The index is still 3.4% under its 50-day (7,448) and 2.4% under its 200-day (7,377), and 8.0% below the Oct 6 record. SPY +3.30% to $719.14 on 1.24x volume; $712.83 overnight (−0.88%) [Yahoo chart data; CNBC; Swingfolio; Investing.com; OptionCharts quote widget]", tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD, don't chase: a short-covering rally led by one sector, under both moving averages. A close above SPY $735.65 (the 200-day) is the repair signal; back under $705 (the Dec 11 close) says the bounce failed." },
  { id: "f2", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 17: Treasury yields jumped while stocks rallied. Par curve: 2-year 4.81% (+10 bp), 5-year 4.82% (+9), 10-year 4.99% (+9), 30-year 5.38% (+8); 2s10s +18 bp. Triggers: jobless claims of 181k vs 195k expected (tied for the lowest since 1969), import prices +0.8% m/m vs a decline expected, and an ECB hike with a higher inflation path. TLT gapped down and closed at its low, −1.30% to $80.58 on 1.35x volume, back under its 50-day ($80.69) and 3.4% under its 200-day ($83.39); $80.40 overnight. Fed's Williams (Dec 15): 'some further tightening' is likely in 2027. January hike odds were ~80% as of Dec 15 (investingLive; Kalshi not reachable this run) [home.treasury.gov; CNBC; Yahoo chart data; Yahoo quote page; investingLive]", tickers: "TLT · SHY · SPY",
    rec: "SELL rallies in long bonds: bearish while TLT is under $82.34 (the 20-day closing high); a close below $79.80 (the 20-day low) opens $78. A bear put spread fits, TLT options are cheap (IV rank 29)." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17 data and central banks: jobless claims 181k vs 195k; Philadelphia Fed 2.3 vs about 10–12 expected (sources differ); housing starts 1.191M vs 1.25M (−7.1% m/m) and permits 1.19M vs 1.30M (−8.2%); import prices +0.8% vs −0.2% to −0.4% expected. Bank of England held at 4.00% on a 5–4 vote (four members wanted 4.25%; a February hike is 'possible'). The ECB raised its deposit rate 25 bp to 2.75%, its third hike of 2026, and lifted its 2027 inflation forecast to 3.1% from 2.5%. Dollar index −0.53% to 106.05, EUR/USD about 1.07. November pending home sales: n/a (not retrievable) [CNBC; Swingfolio; bankofengland.co.uk; investingLive; Investing.com]", tickers: "UUP · FXE · FXB · ITB",
    rec: "WATCH: strong labour data with collapsing housing permits is a late-cycle mix; it keeps the Fed hiking (bad for bonds) while hitting builders. Avoid homebuilders." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 17: financials bounced with the market but remain in downtrends. XLF +2.03% to $54.25; JPMorgan +3.04% to $300.90 (8.0% under its 50-day), Bank of America +2.97% to $46.11, Goldman +2.72% to $814.51, Wells Fargo +3.65% to $76.95 on 1.70x volume after a JPMorgan upgrade to Overweight (target $92). KRE only +1.30% to $61.33 (RSI 24, 11.6% under its 50-day) after KRE and KBE fell a record 12 straight sessions through Dec 15; JPMorgan cut M&T Bank to Underweight and Jefferies cut US financials to market weight. Robinhood +12.12% (national trust bank charter application), Coinbase +7.28% to $92.87; bitcoin about $44,800 overnight (Yahoo Dec 17 close $44,772; Swingfolio cites $45,941). Schwab's thinkorswim desktop was offline a second day after 'suspicious activity' [Yahoo chart data; stockanalysis; CNBC; Reuters via Kitco; 24/7 Wall St; Swingfolio]", tickers: "XLF · KRE · JPM · WFC · HOOD · COIN",
    rec: "HOLD large banks, AVOID regionals: KRE's weak bounce after a record losing streak is not a base. XLF closed just under its 200-day ($54.33) and needs to reclaim it; JPMorgan reports Jan 14 BMO." },
  { id: "f5", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 16: the first bounce. S&P 500 +1.17% to 6,974.08, Nasdaq-100 +2.04% to 26,252.68, Russell 2000 +0.82% to 2,606.77; VIX 23.77. November retail sales were flat (0.0%, in line) and industrial production fell 0.1%. Fed Governor Bowman struck the committee's more dovish note on the labour market while Waller said the projections imply two or three more hikes in 2027 [Yahoo chart data; Zacks; investingLive; Axios / Newsquawk via search]", tickers: "SPY · QQQ · IWM",
    rec: "HOLD: Wednesday's low-volume bounce only became a rally on Thursday's policy headlines; the Dec 15 low (S&P 6,893) is the line for the bears." },
  { id: "f6", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 15: the low of the correction so far. S&P 500 −1.30% to 6,893.46, Dow −786 points to 47,714, Nasdaq-100 25,728.48, Russell 2000 2,585.55. November PPI −0.1% m/m (5.7% y/y vs 5.9% expected), Empire State 15.9 vs 10.0. JPMorgan cut its 2027 S&P 500 target; Bank of America flagged fourth-quarter investment-banking fees down about 10%. Shutdown risk is off the table: a stopgap signed Dec 12 funds the government to March 19, 2027 [Yahoo chart data; CNN via search; investingLive; Zacks; Reuters via Kitco; search summaries]", tickers: "SPY · DIA · XLF",
    rec: "WATCH: 6,893 (SPY $688.57) is the level that defines the downtrend; the 4.4% two-day rebound has not yet changed the series of lower highs under the 50-day." },
  { id: "f7", ind: "finance", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Fri Dec 18 (overnight ET): the Bank of Japan raised its policy rate 25 bp to 1.50%, the highest since 1995 and its third hike of 2026, on a 7–2 vote (two members wanted to hold), and said more increases will follow with no timetable. Ueda: no set pace, meeting by meeting, wage talks are key. November core CPI 2.6% y/y. Reaction: USD/JPY 161.10 (−0.65%, low 160.77), 10-year JGB about 2.7%, Nikkei about +1.2%; markets price about 60% for a March hike. EWJ closed Thursday +3.45% at $88.37 ($88.20 after hours) [investingLive; Newsquawk; Yahoo chart data; boj.or.jp meeting dates]", tickers: "EWJ · FXY · SPY",
    rec: "WATCH: a fully priced hike with a split vote is not a carry-unwind trigger; the risk is a yen surge through 160. EWJ is still 3.2% under its 50-day ($91.33)." },
  { id: "f8", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Fri Dec 18: quarterly options and futures expiration with the S&P and Nasdaq-100 rebalance at the close (CONFIRMED). Data: Q3 current account 8:30 am ET (CONFIRMED, bea.gov; consensus −$328.0B vs −$246.0B); University of Michigan final December sentiment 10:00 (CONFIRMED; preliminary 55.7, 1-year inflation expectations 3.5%, 5-year 3.2%); leading index 10:00 (ESTIMATED; consensus −0.1%); Fed Vice Chair for Supervision Bowman on a panel at 11:00 (CONFIRMED, federalreserve.gov), the only Fed Board speaker listed through Dec 31. S&P 500 futures −0.49%, Nasdaq-100 −0.99% at ~1:50 am ET after Micron's after-hours drop [press.spglobal.com; bea.gov; sca.isr.umich.edu; investing.com; federalreserve.gov; Yahoo]", tickers: "SPY · QQQ · IWM",
    rec: "HOLD: expect pinning and heavy closing volume; avoid opening short-dated options into the rebalance. Friday's close after a 4.4% two-day rally matters more than the intraday path." },
  { id: "f9", ind: "finance", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: Conference Board consumer confidence 10:00 am ET (CONFIRMED, conference-board.org; prior 103.3; consensus n/a). 20-year bond reopening (date CONFIRMED on the Treasury tentative schedule; about $13B, ESTIMATED) plus 52-week and 6-week bills. Paychex FQ2 BMO, call 9:30 am (CONFIRMED, company release): consensus EPS $1.27; PAYX $107.84, 4.6% under its 50-day ($113.06), $108.96 after hours. Bank of Japan October-meeting minutes 6:50 pm ET [conference-board.org; Treasury tentative auction schedule; company release via finviz; investing.com; stockanalysis; boj.or.jp]", tickers: "TLT · PAYX · SPY",
    rec: "WATCH the 20-year: weak demand with the 10-year at 4.99% would push TLT toward its $79.80 low. For Paychex wait for the print; no sourced lean." },
  { id: "f10", ind: "finance", dayIdx: 8, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 23, 8:30 am ET: Q3 GDP third estimate (second estimate 4.3%) with corporate profits, November personal income and outlays with PCE inflation (October core PCE 3.3% y/y), and November durable goods (all CONFIRMED, bea.gov / census.gov; consensus n/a this run); new home sales 10:00 (CONFIRMED). 2-year floating-rate note and 5-year TIPS reopenings (dates CONFIRMED, Treasury schedule). Weekly jobless claims may be moved to this session (ESTIMATED: the Labor Department has not posted a holiday schedule; prior 181k). It is the last full session before Christmas [bea.gov; census.gov; Treasury tentative auction schedule; dol.gov]", tickers: "TLT · SPY · ITB",
    rec: "WATCH: with yields at the highs and a January hike ~80% priced, a core PCE of +0.4% m/m would hit the 2-year and stocks; +0.2% is the relief case for TLT. No sourced edge, so no lean." },
  { id: "f11", ind: "finance", dayIdx: 9, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 24 – Fri Dec 25: NYSE closes early at 1:00 pm ET Thursday (options 1:15 pm) and is closed Friday (CONFIRMED, nyse.com). Federal offices are closed Dec 24 by executive order, so the Fed's Thursday releases move to Mon Dec 28 (CONFIRMED, federalreserve.gov); jobless claims are either Wed Dec 23 or Thu Dec 24 (ESTIMATED). BoJ Governor Ueda speaks at Keidanren on Dec 24, time undecided (CONFIRMED, boj.or.jp) [nyse.com; federalreserve.gov; Federal News Network; boj.or.jp]", tickers: "SPY · TLT · EWJ",
    rec: "HOLD: no new positions into a half-day; short-dated options lose three non-trading days of time value over the long weekend." },
  { id: "f12", ind: "finance", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 28 – Tue Dec 29: 2-year and 5-year note auctions Monday and the 7-year Tuesday (dates CONFIRMED on the Treasury tentative schedule; sizes of about $69B, $70B and $44B are ESTIMATED from secondary sources). Monday 8:30 am: advance goods trade balance and inventories (CONFIRMED, census.gov). The BoJ's Summary of Opinions from the Dec 17–18 meeting is out Sunday 6:50 pm ET (CONFIRMED, boj.or.jp). Case-Shiller home prices Tuesday 9:00 am (ESTIMATED) [Treasury tentative auction schedule; census.gov; boj.or.jp]", tickers: "TLT · SHY · SPY",
    rec: "WATCH: three coupon auctions in two thin sessions with the 2-year at 4.81%; a tail at the 2-year says the front end has further to reprice, strong demand is the main risk to bond shorts." },
  { id: "f13", ind: "finance", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 2:00 pm ET: minutes of the Dec 8–9 FOMC meeting, which raised the funds rate 25 bp to 4.00–4.25% on a 12–0 vote (CONFIRMED, federalreserve.gov). Chicago PMI 9:45 am (ESTIMATED; one calendar lists Dec 31). Next FOMC Jan 26–27 (CONFIRMED), with futures pricing about 80% odds of another hike [federalreserve.gov; MNI calendar via search; investingLive; Topstep]", tickers: "TLT · SPY · XLF",
    rec: "WATCH: how many members wanted a faster pace is the tell; hawkish minutes hit the 2-year and banks first. No reason to pre-position in a holiday-thin tape." },
  { id: "f14", ind: "finance", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 31 – Fri Jan 1: full NYSE session Thursday, closed Friday Jan 1 (CONFIRMED, nyse.com); jobless claims 8:30 am Thursday (ESTIMATED); the 2-, 5- and 7-year notes settle. The data that matter come next: ISM manufacturing Mon Jan 4 (ESTIMATED), JOLTS Jan 5, the December jobs report Fri Jan 8 and CPI Wed Jan 13 (all CONFIRMED, bls.gov), then PPI Jan 14 and retail sales Jan 15; JPMorgan, Citi and Wells Fargo report Jan 14 BMO, Bank of America Jan 15 (stockanalysis) [nyse.com; bls.gov; census.gov; stockanalysis]", tickers: "SPY · TLT · XLF",
    rec: "HOLD: the next real macro test is the Jan 8 jobs report. Year-end liquidity is thin, so use spreads rather than outright options and keep size small." },
  { id: "c1", ind: "consumer", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 17: Lennar −5.49% to $66.09, a 52-week low and the S&P 500's worst performer, on 3.90x volume after Wednesday's FQ4 miss (EPS $0.79 ex-items vs $1.43 consensus, revenue $7.65B vs $8.77B, orders −20%, gross margin 12.2%; Q1 gross margin guided to about 11%). Management said the dividend is 'under the microscope'; Truist flagged a possible cut. The data agreed: November housing starts 1.191M vs 1.25M and permits 1.19M vs 1.30M; the NAHB index is 24; the 30-year mortgage rate is 7.32%. ITB +0.04% to $84.96 on a +3.2% market day (9.4% under its 200-day), D.R. Horton −0.29%, KB Home +1.27% to $40.58 ahead of its Dec 22 report [stockanalysis; TheFly; CNBC; Yahoo chart data]", tickers: "LEN · ITB · DHI · KBH",
    rec: "AVOID / SELL rallies: builders could not lift on the best market day in a month while permits fell 8%. Bearish while LEN is under $68.76 (Thursday's high); LEN and KBH options are too thin for spreads, so express it by staying out or via ITB shares." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 17 BMO: CarMax FQ3 crushed estimates and squeezed: EPS $0.76 vs $0.40 consensus, revenue $6.7B (+15.3%) vs $6.68B, a mid-teens EPS growth target through FY30 and about $200M of savings. KMX +13.90% to $56.29 (up 17% intraday, high $58.30) on 3.22x volume, now 8.2% above its 50-day ($52.05); short interest 7.2% of float. Cintas FQ2 also beat and raised (EPS $1.41 vs $1.36; FY27 EPS $5.55–5.61 from $5.45–5.54): CTAS +3.58% to $225.39, $228.59 after hours [TheFly / Reuters via stockanalysis; Yahoo chart data]", tickers: "KMX · CTAS · AN",
    rec: "HOLD KMX, don't chase a 14% gap: buy only a pullback that holds $53.00 (Thursday's open). CTAS above $220.24 (its 50-day) is the steadier trend." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 17 AMC: Nike FQ2 FY27: revenue $11.02B (−11%) vs about $11.10B, down in all four regions (Nike Direct −9%, wholesale −12%); EPS $0.37 vs $0.36–0.38 consensus depending on vendor; gross margin 40.8% (+20 bp); Greater China −29% per the headline (−32% in the transcript summary); FY27 outlook affirmed (revenue down high-single digits, EPS $1.15–1.35 vs $1.25 consensus) with North America shipment delays cited. NKE closed +1.25% at $34.01 on 1.72x volume, then $33.37 after hours (−1.88%); 6.7% under its 50-day ($36.47), short interest 7.3% of float [stockanalysis; TheFly; Yahoo chart data]", tickers: "NKE · LULU · XRT",
    rec: "AVOID: no guide cut, but a fourth region turning negative and a muted reaction keep it a show-me stock. Bearish below $32.92 (the 20-day closing low); a close above $36.47 is needed to change the trend." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: General Mills FQ2 EPS $1.06 vs $0.94 consensus on sales of $4.66B (−4%) vs $4.71B; FY27 EPS $3.00–3.20 reaffirmed but tracking the low end; Piper sees risk to the dividend, the CFO says it is 'committed' to the current rate. GIS +1.68% to $30.80 on 1.52x volume, still 8.5% under its 50-day. FactSet −2.38% to $295.31 on 2.50x volume (organic ASV +7.0%, outlook reaffirmed). Tesla +3.43% to $376.03 on 0.74x volume before a Cybercab crash in an Austin suburb was reported late in the day ($374.75 after hours); Boeing +1.12% to $152.20 on a UPS order for 20 777 freighters; Chipotle −2.45% (about −12% in five sessions) [TheFly / Reuters via stockanalysis; TechCrunch / WSJ headlines via stockanalysis; Yahoo Finance live blog; Yahoo chart data]", tickers: "GIS · FDS · TSLA · BA · CMG",
    rec: "HOLD: staples beat low bars but the guide is at the low end; TSLA sits just under its 50-day ($381.24) with a fresh robotaxi-safety headline, so wait for a close above it." },
  { id: "c6", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Fri Dec 18 BMO: Carnival FQ4, call 10:00 am ET (CONFIRMED): consensus EPS $0.22–0.25 vs the ~$0.20 guide ($0.34 a year ago), revenue about $6.42–6.47B; the first 2027 guide is the swing factor. CCL +2.30% to $29.34 on 1.57x volume, 3.4% above its 50-day; Thursday's option volume was 89,849 contracts vs a 29,445 average. Darden FQ2 (calendar-sourced date): consensus EPS $2.26–2.28, revenue about $3.27B, FY guide $11.10–11.35; DRI $231.51, $236.01 after hours (+1.94%). Winnebago FQ1: consensus $0.33–0.34; WGO −4.01% to $22.99. No results were out at ~2:30 am ET [Seatrade / Benzinga / investing.com; stockanalysis; OptionCharts; Earnings Whispers via search]", tickers: "CCL · DRI · WGO",
    rec: "WATCH: CCL above $29.88 (the 20-day closing high) on a 2027 guide at or over consensus opens $31–32; a cautious booking or fuel comment sends it back to the 50-day ($28.37). Wait for the prints." },
  { id: "c7", ind: "consumer", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Dec 19 – Sun Dec 20: Super Saturday (NRF expects a record 173.8M shoppers vs 158.9M last year) and the opening weekend of Disney's 'Avengers: Doomsday'. Thursday previews were $72M+, an all-time record; opening-weekend forecasts run $395–427M (Boxoffice Pro $400–425M) against the $360M record, well above Disney's own ~$310M; 'Dune: Part Three' (Warner Bros.) took $19M+ in previews. Estimates arrive Sunday and price in Monday. Disney closed at $126.37 [NRF via WWD / Yahoo; Deadline; Boxoffice Pro / Variety via search; Yahoo chart data]", tickers: "DIS · WBD · CNK · IMAX · XRT",
    rec: "WATCH: an opening above $400M would unwind last week's review-driven drop (resistance $129.72, then $132.41); the record previews were public before Friday's session, so much of it may be priced by the close. No lean." },
  { id: "c8", ind: "consumer", dayIdx: 7, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "Close-peer read-through: Lennar's FQ4 missed EPS by 45% ($0.79 vs $1.43), orders −20%, Q1 gross margin guided to ~11%, LEN −5.49% to a 52-week low on 3.9x volume Dec 17 [stockanalysis]; November starts −7.1% and permits −8.2% m/m, both below consensus [CNBC]. Drift: KBH −13.8% in 10 sessions, 20.8% under its 200-day [Yahoo chart data]. Not counted: skew and revisions not sourced this run; P/C volume 4.2 on only 1,316 contracts. Caveat: short interest 14.1% of float and RSI 32, so part of this is priced",
    headline: "Tue Dec 22 AMC: KB Home FQ4 and FY26, call 5:00 pm ET (CONFIRMED, company announcement). Consensus EPS $1.22 (investing.com; $1.19 a week ago on another vendor). KBH +1.27% to $40.58 on Thursday (low $39.08), −13.8% in 10 sessions, 12.3% under its 50-day ($46.26) and 20.8% under its 200-day ($51.23); short interest 14.1% of float. Options are thin: 1,316 contracts on Thursday vs an 893 daily average, 48K total open interest. Wed Dec 23, 10:00 am: November new home sales [company announcement via FinScans / PR Newswire; investing.com; stockanalysis; Yahoo chart data; OptionCharts]", tickers: "KBH · LEN · DHI · ITB",
    rec: "AVOID longs into the print; bearish under $39.08 (Thursday's low). KBH fails the option-liquidity gate (under 1,000 contracts a day), so there is no option play: a miss likely extends the slide, a beat can squeeze a 14% short interest." },
  { id: "c9", ind: "consumer", dayIdx: 11, future: true, impact: 1, dir: "MIXED",
    headline: "Sat Dec 26 – Mon Dec 28: the first hard holiday read, Mastercard SpendingPulse (ESTIMATED: no date announced; the measurement period ends Dec 24). The bar is Mastercard's own forecast of +5.5% ex-autos and gas; its Black Friday read was +5.8%. Retail stocks are not pricing strength: XRT is 3.5% under its 50-day and −3.9% in a month [Mastercard IR; Yahoo chart data]", tickers: "XRT · AMZN · WMT · TGT · MA",
    rec: "HOLD: a print at or above +5.5% is the catalyst for an XRT reclaim of $86.15; a miss with stocks already weak argues for waiting for January comps." },
  { id: "c10", ind: "consumer", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 and just beyond: Tesla Q4 deliveries around Sat Jan 2 – Mon Jan 4 (ESTIMATED; consensus 477–480K, Goldman 510K, Morgan Stanley 485K). CES Jan 6–9. Earnings restart: Conagra Jan 6 BMO and Constellation Brands Jan 6 AMC (both CONFIRMED by the companies), Lamb Weston Jan 7 (CONFIRMED), Delta Jan 8 or Jan 12 (ESTIMATED). December retail sales Jan 15 (CONFIRMED, census.gov). No consumer or industrial large cap reports Dec 23–31, and FedEx next reports Feb 2 [broker estimates via search; company releases; census.gov; investing.com earnings calendar; stockanalysis]", tickers: "TSLA · STZ · CAG · DAL",
    rec: "WATCH: with no scheduled catalysts, year-end tax-loss selling in 52-week-low names (LEN, KBH, NKE, GIS) is the main flow risk; do not add to losers before January." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "META", name: "Meta Platforms", rank: 1, spot: "$703.80 (Thu Dec 17 close, +3.82%; after hours ~$700.37, −0.49% at 7:59 pm ET; the 4 am pre-market had not opened) [Yahoo chart data / stockanalysis ($703.80)]", sentiment: "Bullish",
    catalyst: "Relative strength and a breakout: a new 20-day closing high, through the $687.34 Dec 11 high · The Information / Reuters (Dec 17): an enterprise version of its Muse AI assistant planned for H1 2027 · Micron's post-earnings session and the index rebalance today; PCE Dec 23, FOMC minutes Dec 30, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, before expiry) · Q4 earnings Jan 27 AMC (EST., stockanalysis), after expiry; cons. EPS n/a this run · last ex-dividend Dec 14; next ~March (EST.), after expiry",
    iv: "IV ~40% ATM (Jan 15; 700C 40.1%, 720C 38.7%, 730C 39.0%, 760C 38.4%, 620P 43.6%, 610P 43.9%) · 30-day IV 40.1%, IVR 49, IV percentile 59 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$78.0 (±11.1%, 28 days)", liq: "A — 30d avg ~456k contracts/day (Thu 466k), 20d avg ~15.7M shares/day; OI 5,500 on the 620P, 4,167 on the 610P, 45,427 on the 700C, 4,319 on the 730C, 14,895 on the 720C, 6,990 on the 760C; legs 2.3–9.0% wide ($0.30–1.10) at the Dec 17 close [OptionCharts chain; stockanalysis]",
    thesis: "CARRIED and working (yesterday's report $677.91 → $703.80, +3.82%), strikes re-set higher. Meta is the megacap leading the tape: +14.2% in a month while the S&P 500 is −2.0%, 8.3% above its 50-day ($649.87) and 12.1% above its 200-day ($627.80), RSI 63, and Thursday's close cleared the $687.34 December high that capped it on Dec 11. Target $730, then $760; the 1σ level is $782. Risk: the breakout came on a +4.4% Nasdaq-100 day led by a chip squeeze that is already fading (NVDA −2% and MU −6.6% after hours), volume was only 1.11x, and leaders are usually sold last in a correction. Invalid on a close below $650 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $620P / buy $610P (mids 6.125 − 4.75) · Jan 15 '27 · credit $1.38 · capital ~$862 · max profit ~$138 · BE $618.62 · R:R 1:0.16 · POP ~87% · exit +50% (buy back ~$0.69) / stop on a close through $620 or a close below $650; close by Jan 8 (7 days to expiry) — income tier: short strike 1.07σ below spot (Δ −0.13), $30 under the 50-day; harvests IV rank 49 and profits if META simply stays above $620" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $700C / sell $730C (mids 34.3 − 20.55) · Jan 15 '27 · debit $13.75 · capital ~$1,375 · max profit ~$1,625 · BE $713.75 · R:R 1:1.18 · POP ~43% · exit +75–100% (~$24.06–27.50) / stop −50% (~$6.88) or a close below $650; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.55, 45.4k open interest), short leg at the $730 first target (0.34σ); R:R above 1:1" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $720C / sell $760C (mids 24.125 − 11.425) · Jan 15 '27 · debit $12.70 · capital ~$1,270 · max profit ~$2,730 · BE $732.70 · R:R 1:2.15 · POP ~34% · exit +75–100% (~$22.22–25.40) / stop −50% (~$6.35) or a close below $650; close by Jan 5 (10 days to expiry) — pays ~2.2× on a continuation toward $760 (0.72σ); a spread, not a long call, because IV rank is 49 and ATM IV is 40%" },
    ] },
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 2, spot: "$80.58 (Thu Dec 17 close, −1.30%; overnight ~$80.40, −0.22% at 2:08 am ET) [Yahoo chart data / stockanalysis ($80.58)]", sentiment: "Bearish",
    catalyst: "Yields broke higher on Dec 17: 10-year 4.99% (+9 bp), 2-year 4.81% (+10 bp), 30-year 5.38% [home.treasury.gov] · 20-year reopening Dec 22; PCE and GDP Dec 23; 2- and 5-year auctions Dec 28, 7-year Dec 29; FOMC minutes Dec 30; jobs report Jan 8; CPI Jan 13 (dates CONFIRMED, all before expiry) · FOMC Jan 26–27, after expiry (~80% hike priced) · no earnings; last ex-dividend Dec 1 ($0.325 monthly), next date n/a (only long puts and put spreads used)",
    iv: "IV ~10.9% ATM (Jan 15; 82P 11.4%, 81P 11.0%, 80P 10.8%, 79P 10.9%, 78P 11.2%) · 30-day IV 10.95%, IVR 29, IV percentile 50 [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$2.43 (±3.0%, 28 days)", liq: "A — 30d avg ~728k contracts/day (Thu 1.25M, put/call volume 0.38), 20d avg ~39.3M shares/day; OI 46,651 on the 82P, 40,361 on the 81P, 121,804 on the 80P, 51,477 on the 79P, 48,637 on the 78P; legs 3.3–10.0% wide ($0.02–0.09) at the Dec 17 close [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing MSFT (bearish, $422.29 → $439.20, +4.0% against; the relative-weakness thesis ended when it rose with the Nasdaq). Bonds were the one asset that fell on the rally day: TLT gapped down and closed at its low on 1.35x volume, back under its 50-day ($80.69) and 3.4% under its 200-day ($83.39), as claims hit 181k, import prices rose 0.8%, the ECB hiked and the BoJ followed overnight. Three coupon auctions, PCE, the FOMC minutes, a jobs report and CPI all land before expiry with the Fed still hiking, and options are cheap (IV rank 29) with call-heavy positioning (put/call volume 0.38). Target $79.80 (the 20-day low), then $78. Risk: a risk-off turn in stocks or a soft PCE would bid bonds, and the 10-year has stalled near 5% before. Invalid on a close above $82.34 (the 20-day closing high). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $82P / sell $79P (mids 1.915 − 0.385) · Jan 15 '27 · debit $1.53 · capital ~$153 · max profit ~$147 · BE $80.47 · R:R 1:0.96 · POP ~49% · exit +75–100% (~$2.68–3.06) / stop −50% (~$0.77) or a close above $82.34; close by Jan 5 (10 days to expiry) — in-the-money long (Δ −0.70) puts the breakeven at $80.47, about where TLT trades, so it profits if bonds merely fail to rally; used instead of a bear call credit spread because at 11% IV the 1σ call spread pays about $0.10 on $0.90 of risk" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $81P / sell $78P (mids 1.23 − 0.2) · Jan 15 '27 · debit $1.03 · capital ~$103 · max profit ~$197 · BE $79.97 · R:R 1:1.91 · POP ~41% · exit +75–100% (~$1.80–2.06) / stop −50% (~$0.52) or a close above $82.34; close by Jan 5 (10 days to expiry) — near-the-money long (Δ −0.56), short leg at $78, the 1σ level and just above the 52-week low area; R:R near 1:1.9" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $80P (mid 0.715) · Jan 15 '27 · debit $0.71 · capital ~$71 · max profit open-ended (~$114 at the 1σ level $78.15) · BE $79.29 · R:R 1:1.61 at 1σ · POP ~30% · exit +75–100% (~$1.24–1.42) / stop −50% (~$0.35) or a close above $82.34; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 29; Δ −0.40 on the most liquid strike in the chain (121.8k open interest); a small-premium bet on a 10-year above 5%" },
    ] },
  { ticker: "AMZN", name: "Amazon.com", rank: 3, spot: "$259.43 (Thu Dec 17 close, +3.65%; after hours ~$259.08, −0.13% at 7:59 pm ET; the 4 am pre-market had not opened) [Yahoo chart data / stockanalysis ($259.43)]", sentiment: "Bullish",
    catalyst: "Holiday demand read-through: Super Saturday Dec 19 (NRF: record 173.8M shoppers), Mastercard SpendingPulse ~Dec 26–28 (EST.; bar +5.5%) · PCE Dec 23, jobs report Jan 8, CPI Jan 13, retail sales Jan 15 (CONFIRMED dates; Jan 15 is expiry day) · Q4 earnings Feb 4 AMC (EST., stockanalysis), after expiry; cons. EPS n/a this run · no dividend",
    iv: "IV ~33.5% ATM (Jan 15; 260C 33.5%, 270C 32.1%, 275C 31.5%, 235P 38.0%, 225P 40.3%) · 30-day IV 33.4%, IVR 36, IV percentile 46 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$24.1 (±9.3%, 28 days)", liq: "A — 30d avg ~635k contracts/day (Thu 450k), 20d avg ~43.5M shares/day; OI 18,122 on the 235P, 18,232 on the 225P, 23,360 on the 260C, 73,502 on the 275C, 27,293 on the 270C; legs 3.5–7.0% wide ($0.09–0.35) at the Dec 17 close [OptionCharts chain; stockanalysis]",
    thesis: "NEW, taking the consumer slot. Amazon is the other megacap above both averages: $259.43 is 1.2% over its 50-day ($256.39) and 4.0% over its 200-day ($249.48), flat over ten sessions while the S&P 500 lost 2.8%, and 1.2% from its $262.48 20-day closing high. A close above that level targets $270–275 (73.5k calls open at $275). Holiday data are firm (record Super Saturday forecast, Black Friday spending +5.8% on Mastercard's read) and IV rank is only 36. Risk: New York City just passed a delivery bill that raises its costs, the stock has made no net progress in a month (−3.1%), and Thursday's volume was only 1.10x. Invalid on a close below $249.48 (the 200-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $235P / buy $225P (mids 2.38 − 1.285) · Jan 15 '27 · credit $1.09 · capital ~$891 · max profit ~$109 · BE $233.91 · R:R 1:0.12 · POP ~84% · exit +50% (buy back ~$0.55) / stop on a close through $235 or a close below $249.48; close by Jan 8 (7 days to expiry) — income tier: short strike 1.02σ below spot (Δ −0.16), under both moving averages and the $244.43 20-day low; profits if AMZN simply stays above $235" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $260C / sell $275C (mids 9.925 − 3.875) · Jan 15 '27 · debit $6.05 · capital ~$605 · max profit ~$895 · BE $266.05 · R:R 1:1.48 · POP ~38% · exit +75–100% (~$10.59–12.10) / stop −50% (~$3.02) or a close below $249.48; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.52), short leg at $275 where 73.5k contracts are open (0.65σ); R:R near 1:1.5" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $270C (mid 5.475) · Jan 15 '27 · debit $5.47 · capital ~$547 · max profit open-ended (~$803 at the 1σ level $283.50) · BE $275.47 · R:R 1:1.47 at 1σ · POP ~24% · exit +75–100% (~$9.57–10.94) / stop −50% (~$2.73) or a close below $249.48; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 36; Δ 0.36, 28 days to expiry; needs the breakout through $262.48 to follow through" },
    ] },
  { ticker: "IWM", name: "iShares Russell 2000 ETF (index hedge)", rank: 4, spot: "$264.92 (Thu Dec 17 close, +2.47%; after hours ~$264.70, −0.08% at 7:58 pm ET) [Yahoo chart data / stockanalysis ($264.92)]", sentiment: "Bearish",
    catalyst: "Portfolio hedge, not a single-event trade · quarterly expiration and index rebalance today · PCE and GDP Dec 23, 2-/5-/7-year auctions Dec 28–29, FOMC minutes Dec 30, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, all before expiry) · FOMC Jan 26–27, after expiry (~80% hike priced) · no earnings; last ex-dividend Dec 15, next ~March (EST.), after expiry",
    iv: "IV ~19% ATM (Jan 15; 265P 18.9%, 260P 20.3%, 250P 23.4%, 280C 16.7%, 285C 16.9%) · 30-day IV 18.9%, IVR 16, IV percentile 29 [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$13.9 (±5.3%, 28 days)", liq: "A — 30d avg ~2.04M contracts/day (Thu 2.11M, put/call volume 1.40), 20d avg ~26.7M shares/day; OI 45,781 on the 280C, 43,722 on the 285C, 47,754 on the 265P, 135,101 on the 250P, 74,907 on the 260P; legs 1.3–7.6% wide ($0.03–0.07) at the Dec 17 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED but against (yesterday's report $258.54 → $264.92, +2.47%; the hedge cost money on a +3.2% day), strikes re-set and conviction cut. It stays because the reasons for owning protection got cheaper, not weaker: small caps again lagged (Russell 2000 +2.34% vs Nasdaq-100 +4.39%), IWM is still 3.1% under its 50-day ($273.31) and 5.4% under its 200-day ($280.04), the 2-year jumped 10 bp to 4.81%, housing permits fell 8.2%, KRE (RSI 24) barely bounced, and IWM implied volatility is at the 16th percentile of its range after the VIX fell to 20.4. The hedge pays below $256.57 (the Dec 15 closing low); target $251, the 1σ level. Risk: breadth was 3.6 to 1 positive on Thursday and a year-end chase can carry the laggards; put/call open interest of 2.14 says hedges are crowded. Invalid on a close above $273.31 (the 50-day). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $280C / buy $285C (mids 0.83 − 0.395) · Jan 15 '27 · credit $0.44 · capital ~$456 · max profit ~$44 · BE $280.44 · R:R 1:0.10 · POP ~87% · exit +50% (buy back ~$0.22) / stop on a close through $280 or a close above $273.31; close by Jan 8 (7 days to expiry) — income tier: short strike 1.08σ above spot (Δ 0.13), above both the 50-day ($273.31) and the 200-day ($280.04); profits if IWM simply stays below $280 through the January data" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $265P / sell $250P (mids 5.365 − 1.645) · Jan 15 '27 · debit $3.72 · capital ~$372 · max profit ~$1,128 · BE $261.28 · R:R 1:3.03 · POP ~41% · exit +75–100% (~$6.51–7.44) / stop −50% (~$1.86) or a close above $273.31; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.48), short leg at $250 (135k open interest), 1.07σ lower; R:R near 1:3 because downside skew makes the short put rich" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $260P (mid 3.6) · Jan 15 '27 · debit $3.60 · capital ~$360 · max profit open-ended (~$542 at the 1σ level $250.98) · BE $256.40 · R:R 1:1.51 at 1σ · POP ~28% · exit +75–100% (~$6.30–7.20) / stop −50% (~$1.80) or a close above $273.31; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 16; Δ −0.35, 28 days to expiry; the straight hedge, with the 1σ level as target" },
    ] },
  { ticker: "USO", name: "United States Oil Fund", rank: 5, spot: "$136.02 (Thu Dec 17 close, +2.78%; overnight ~$136.20, +0.13% at 2:05 am ET, with WTI $80.44, −1.31%) [Yahoo chart data / stockanalysis ($136.02)]", sentiment: "Bullish",
    catalyst: "Supply shock: at least eight tankers attacked in 24 hours near Fujairah and Basra; WTI $81.51 (+4.05%), Brent $89.66 on Dec 17 [investingLive] · Trump's Iran decision after meeting Israel's PM next week (no date) · January WTI expiry Dec 21 (EST.) · EIA weekly Dec 23 and Dec 30, 10:30 am ET (CONFIRMED) · no OPEC+ meeting in the window · no earnings, no dividend",
    iv: "IV ~36% ATM (Jan 15; 130C 36.4%, 135C 36.1%, 140C 36.4%, 145C 37.4%, 150C 39.1%) · 30-day IV 36.1%, IVR 9, IV percentile 9 [OptionCharts] · no earnings; headlines are the binary, implied move n/a · 1σ to Jan 15 ±$13.6 (±10.0%, 28 days)", liq: "A — 30d avg ~109k contracts/day (Thu 161k, put/call volume 0.73), 20d avg ~2.85M shares/day; OI 1,294 on the 130C, 7,246 on the 145C, 1,875 on the 135C, 6,535 on the 150C, 3,030 on the 140C; legs 2.7–5.4% wide ($0.09–0.25) at the Dec 17 close [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW and a reversal of this report's own view: the bearish USO play of Dec 15–16 was invalidated when it closed above $135, and the XOM short (bearish, $146.90 → $150.13, +2.2% against) is closed because the oil majors finally followed crude. WTI has gained 7.1% in two sessions to $81.51 as tanker attacks became daily, USO is back above its 200-day ($134.18), and option volatility is at the 9th percentile of its one-year range, so calls are cheap for an event-driven market. Target $145–146 (the 20-day high and the 50-day at $146.80), then the 1σ level near $150. Risk: this is the lowest-conviction play: the rally came on 0.65x volume, crude is −1.3% overnight, 2027 surplus forecasts have not changed, XLE is still 8.2% under its 50-day, and a ceasefire headline would erase the premium quickly. Invalid on a close below $132.34 (Wednesday's close). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM, wide)", text: "Buy $130C / sell $145C (mids 9.125 − 2.54) · Jan 15 '27 · debit $6.58 · capital ~$658 · max profit ~$842 · BE $136.58 · R:R 1:1.28 · POP ~46% · exit +75–100% (~$11.52–13.16) / stop −50% (~$3.29) or a close below $132.34; close by Jan 5 (10 days to expiry) — in-the-money long (Δ 0.70) puts the breakeven at $136.58, about where USO trades, so it profits if crude merely holds its gains; short leg at $145 near the 20-day high; used instead of a put credit spread because the 115P fails the width gate" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $135C / sell $150C (mids 6.15 − 1.665) · Jan 15 '27 · debit $4.49 · capital ~$449 · max profit ~$1,051 · BE $139.49 · R:R 1:2.34 · POP ~38% · exit +75–100% (~$7.86–8.98) / stop −50% (~$2.25) or a close below $132.34; close by Jan 5 (10 days to expiry) — near-the-money long (Δ 0.56), short leg at $150, the 1σ level; R:R above 1:2 with implied volatility at the bottom of its range" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $140C (mid 3.975) · Jan 15 '27 · debit $3.97 · capital ~$397 · max profit open-ended (~$565 at the 1σ level $149.62) · BE $143.97 · R:R 1:1.42 at 1σ · POP ~27% · exit +75–100% (~$6.95–7.94) / stop −50% (~$1.99) or a close below $132.34; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 9; Δ 0.42, 28 days to expiry; open-ended exposure to a Hormuz escalation for under $400" },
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
// today line sits on the boundary between Dec 18 and Dec 19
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Friday, Dec 18 2026 — Trading day, built pre-market ~2:30 am ET (after-hours / overnight quotes ~2:00–2:15 am ET; the 4 am pre-market had not opened); stock and option quotes = Thu Dec 17 close (S&P 500 +3.19% to 7,196.60, still 3.4% under its 50-day; VIX 20.38); overnight: S&P futures −0.49%, Nasdaq-100 futures −0.99%, MU −6.6% after hours, WTI ~$80.44; BoJ hiked to 1.50%</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 18)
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
