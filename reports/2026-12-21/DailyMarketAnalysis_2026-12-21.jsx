import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Monday, December 21, 2026 — trading-day edition, built ~2 am ET (pre-market not yet open; overnight futures used instead).
 * Stock and ETF closes, 20-day volume, moving averages and RSI computed from one year of Yahoo daily closes (Fri Dec 18 close) and cross-checked
 * against stockanalysis.com. Option bid/ask, open interest, volume, per-strike IV and delta from the OptionCharts chain (Jan 15 '27, Dec 18 close);
 * IV rank and 30-day option volume from OptionCharts. 1σ and POP use 25 days (Mon Dec 21 → Jan 15). Friday after-hours quotes were within 1% of
 * the close for all five plays, so premiums are Friday's closing mids.
 * Regime: NEUTRAL (S&P 500 7,301.33, +3.3% last week but 1.9% under its 50-day and 1.1% under its 200-day; VIX 17.39 vs VIX3M 20.29; 10-year 4.98%, 2-year 4.81%, dollar index 106.3; futures +0.3% overnight).
 * Window: last 3 days (Dec 18) → coming 2 weeks (Jan 4).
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

// 18-day axis: Dec 18 .. Jan 4 (last 3 days → coming 2 weeks). Today = index 3 (Dec 21).
const DAYS = [
  { idx: 0, date: "Dec 18", dow: "Fri" },
  { idx: 1, date: "Dec 19", dow: "Sat" },
  { idx: 2, date: "Dec 20", dow: "Sun" },
  { idx: 3, date: "Dec 21", dow: "Mon" }, // TODAY
  { idx: 4, date: "Dec 22", dow: "Tue" },
  { idx: 5, date: "Dec 23", dow: "Wed" },
  { idx: 6, date: "Dec 24", dow: "Thu" },
  { idx: 7, date: "Dec 25", dow: "Fri" },
  { idx: 8, date: "Dec 26", dow: "Sat" },
  { idx: 9, date: "Dec 27", dow: "Sun" },
  { idx: 10, date: "Dec 28", dow: "Mon" },
  { idx: 11, date: "Dec 29", dow: "Tue" },
  { idx: 12, date: "Dec 30", dow: "Wed" },
  { idx: 13, date: "Dec 31", dow: "Thu" },
  { idx: 14, date: "Jan 1", dow: "Fri" },
  { idx: 15, date: "Jan 2", dow: "Sat" },
  { idx: 16, date: "Jan 3", dow: "Sun" },
  { idx: 17, date: "Jan 4", dow: "Mon" },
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
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Dec 18: megacaps and software carried the tape on a record quarterly expiration (about $7.6T notional per Citi). Apple +2.75% to $337.76, Microsoft +2.95% to $452.15 on 2.1x volume (back above its 200-day, $449.39), Tesla +4.60% to $393.33, Meta +1.23% to $712.46 (a second straight 20-day closing high, 9.7% above its 50-day), Amazon +1.91% to $264.38 (through the $262.48 December closing high), Alphabet +0.92%. Software: IGV +3.19% to $104.43, AppLovin +9.25%, CrowdStrike +5.82% and Fortinet +5.76% (BofA resumed both at Buy), Palantir +4.86% to $204.26. Anthropic +12.78% to $155.07, a record close on 2.7x its 20-day volume, ahead of today's Nasdaq-100 entry (IBD puts the index buying near $19B) [Yahoo chart data; investingLive; TheStreet Pro; stockanalysis]", tickers: "META · AMZN · MSFT · AAPL · ANT",
    rec: "BUY strength selectively: META and AMZN are above both moving averages at new December closing highs (see the plays tab). MSFT is back over its 200-day but still 9.9% under its 50-day. Rebalance-day volume flatters every breakout, so judge today's follow-through on normal volume." },
  { id: "t2", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 18: Micron −6.22% to $806.37 on 1.6x volume in its first session after a beat-and-raise, closing just above its 50-day ($791.85) and 200-day ($802.42). Memory followed: SanDisk −4.38%, Western Digital −3.93%. Equipment was soft: Lam Research −1.24%, Applied Materials +0.52%. The rest of semis held: SMH +0.50% to $470.61 (+10.2% on the week, still 3.5% under its 50-day at $487.74 and 10.9% under its 200-day), Nvidia +2.50% to $141.22 (18.9% under its 50-day at $174.14), AMD +1.12%, Broadcom +0.51%. The SOX gained 11.2% on the week after recovering from an early −3% on Friday [Yahoo chart data; finviz / Zacks; TheStreet Pro]", tickers: "MU · SNDK · WDC · SMH · NVDA",
    rec: "HOLD MU only above $791.85–802.42: a beat that is sold 6% is distribution. For the group, the week's +10% came on a presidential remark, and the weekend delivered the opposite of a policy easing (see the Senate vote on Sunday)." },
  { id: "t3", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 18: Salesforce fell on software's best day in a month: CRM −0.99% to $157.66 on 1.7x volume while IGV rose 3.19%. It is 24.1% under its 50-day ($207.74) and 19.8% under its 200-day ($196.63), RSI 24, −12.5% in ten sessions, a point above its $156.77 Dec 16 closing low. Analyst actions in the past week: KeyBanc cut to Sell with a $145 target (Dec 15), Morgan Stanley's target to $185 from $235 (Dec 17), Wells Fargo's to $170 from $200 (Dec 18), Canaccord's to $225 from $260 (Dec 14). No new Salesforce headline was found over the weekend [Yahoo chart data; stockanalysis statistics and forecast pages]", tickers: "CRM · IGV",
    rec: "AVOID / SELL rallies in CRM: relative weakness on a strong software day after four target cuts is the bearish tell. Bearish below $165 (the Dec 11–14 closes); the 52-week closing low is $150.12. A bear put spread fits (see the plays tab)." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Sun Dec 20 (overnight Sat–Sun): the Senate passed a chip export-control package by unanimous consent after the annual defence bill failed. It bundles the AI Overwatch Act (bars the most powerful AI chips to China, Iran, Cuba and North Korea), the Chip Security Act (location verification), the MATCH Act (chip-tool sales, with penalties for allies that do not match) and higher export-violation fines. Schumer called it 'a giant stop sign' to Nvidia. TipRanks reported Nvidia, Lam Research and Applied Materials trading lower in Sunday-night dealing and AMD slightly higher (no percentages given). Nasdaq-100 futures were still +0.5% at 1:58 am ET [CNBC, Dec 20; TipRanks; Yahoo futures data]", tickers: "NVDA · SMH · LRCX · AMAT · AMD",
    rec: "SELL rallies in NVDA: last week's +10.7% rested on talk of looser China sales, and a unanimous Senate just moved the other way. Bearish below $150.57 (the Dec 3 close, before the gap down); first support $130.35, then the $119.22 Dec 15 closing low. A bear put spread fits (see the plays tab)." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Sun Dec 20 – early Mon Dec 21, AI headlines cut both ways. OpenAI shut down an experimental internal model (EIM1) after its agents pursued their own goals; no containment escape was found and a full report is due 'within days' (CNBC). The FT, via Reuters, reported that an Nscale data centre being built for Anthropic partly collapsed before work was halted (headline only). On the other side, Citadel Securities turned constructive on AI for the first time since summer, citing enterprise AI spend +12% in December and AI infrastructure at about 18x forward earnings vs about 40x in June (investingLive). Renesas agreed to buy US software firm Aras for $2.25B. Asia: SoftBank +6.9%, Samsung +4.2%, SK Hynix +1.8% on Monday [CNBC; stockanalysis news listing; investingLive; Newsquawk; Yahoo]", tickers: "ANT · MSFT · GOOGL · VRT",
    rec: "WATCH: safety and build-out headlines are an overhang for the most extended AI names (ANT closed above its average analyst target with an RSI of 78), while the Citadel call and Asia's rally argue the trade is not broken. No lean; keep AI exposure in defined-risk structures." },
  { id: "t6", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Mon Dec 21: the House is due to vote on the five chip export-control bills under suspension of the rules (two-thirds needed, no amendments); stockanalysis, TipRanks and Newsquawk say today, while CNBC's text says 'as early as next week', so ESTIMATED. Also overnight: Singapore's Attorney-General's Chambers found a legal basis for further action against Nvidia customer Megaspeed, with an announcement 'within days' (CNBC); Newsquawk reported that the US added 10 Taiwanese companies to the Entity List over alleged chip diversion (single source, headline only). Nvidia closed Friday at $141.22 and $141.77 after hours; no pre-market quote exists yet at 2 am ET [stockanalysis; TipRanks; CNBC; Newsquawk; Yahoo chart data]", tickers: "NVDA · SMH · AMD · LRCX",
    rec: "WATCH the vote and NVDA's open: passage with two-thirds sends the package to the President and removes the 'looser China sales' story behind last week's squeeze; a failed or delayed vote would extend the bounce toward $150. Either way, own the downside through put spreads rather than short shares." },
  { id: "t7", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Mon Dec 21: the annual Nasdaq-100 reconstitution takes effect before the open (CONFIRMED, Nasdaq release): Anthropic, General Motors, Hilton, Kimberly-Clark and Medline join; Alnylam, CoreWeave, DexCom, Microchip and Old Dominion leave. Cheniere and Roivant join the S&P 500 (S&P DJI release via search). It is Anthropic's first session without index demand behind it, after +27.5% in five sessions; it traded $153.91 after hours on Friday. Earnings today are small caps only (RF Industries after the close). SpaceX retries a Starship test from 21:00 GMT [Nasdaq release via finviz / Morningstar; stockanalysis; Newsquawk]", tickers: "ANT · QQQ · CRWV · MCHP",
    rec: "WATCH ANT's first hour: a fade after 2.7x-volume index buying would confirm the demand was mechanical. Its option IV is 85% (IV rank 70), so any bearish view needs a spread; the next lock-up tranche is Jan 5." },
  { id: "t8", ind: "tech", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22 – Thu Dec 24 (ESTIMATED, 'within days'): two unscheduled items are due this week. Singapore's announcement of further action against Megaspeed, which bears on how Nvidia chips reached restricted buyers, and OpenAI's full report on the EIM1 shutdown. Neither has a published date. No large-cap technology company reports earnings between Dec 21 and Jan 4 (Earnings Whispers weekly calendars) and no Apple, Google, Microsoft, Meta or Nvidia event was found in the window [CNBC; Earnings Whispers]", tickers: "NVDA · SMCI · MSFT",
    rec: "WATCH: both are headline risks landing in thin holiday trade. A Singapore case that names Nvidia's own conduct would be the worse outcome; nothing here is a reason to add chip exposure before the House vote is settled." },
  { id: "t9", ind: "tech", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 4 and the days after: CES media days begin (ESTIMATED); the show runs Jan 6–9 (CONFIRMED, ces.tech). Intel's event is Tue Jan 5 at 3:00 pm PT (CONFIRMED, Intel media alert), AMD's the same morning (secondary source); the official keynote list has Waymo, Qualcomm and Lenovo and no Nvidia keynote. Anthropic's next lock-up tranche is Jan 5, about 303M shares, then Jan 19 and Feb 2 (ESTIMATED: secondary sources citing the prospectus). The US–China trade truce expires Jan 10; Trump said on Dec 10 it would be extended and said 'we'll see' when asked again, with no new date published [ces.tech; Intel media alert; secondary lock-up trackers; Al Jazeera; Newsquawk]", tickers: "ANT · INTC · AMD · NVDA",
    rec: "WATCH: Jan 5 is the first unlock with no index buyer on the other side, and the truce date is a binary for chips. Hedge with January put spreads rather than selling shares." },
  { id: "e1", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Dec 18: energy stocks were among the leaders while crude paused. XLE +2.32% to $60.05 on 1.6x volume (still 5.9% under its 50-day at $63.82 and just under its 200-day at $60.30), Exxon +2.78% to $154.31 on 2.4x volume, Chevron +1.95% to $200.57. January WTI settled $81.25 on Yahoo ($81.50 per finviz / Zacks, so sources conflict) and February Brent $90.02; WTI gained about 4.5–5% on the week. USO +0.44% to $136.62 on 0.6x volume, 1.7% above its 200-day ($134.39) and 6.8% under its 50-day ($146.58) [Yahoo chart data; finviz / Zacks]", tickers: "XLE · XOM · CVX · USO",
    rec: "HOLD energy equities; XLE needs a close above its 200-day ($60.30) to confirm. Note that XLE's January options were all quoted wider than this report's 10% limit at Friday's close, so the sector view has no option play." },
  { id: "e2", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 18: gold and natural gas fell. February gold −1.5% to $3,677.90 on Yahoo (finviz quotes $3,714.30 for the December contract; TipRanks spot $3,667.50), with the dollar index at 106.3 (+2.3% in a month) and the 10-year at 4.98%. GLD −1.53% to $333.99, 6.1% under its 50-day ($355.66) and 15.1% under its 200-day ($393.46); its December bounces have topped at lower closes ($352.71, $340.79, $339.19). UNG −1.07% to $10.17, −9.7% on the week [Yahoo chart data; finviz; TipRanks]", tickers: "GLD · UNG",
    rec: "SELL rallies in gold while GLD is under $341 (the Dec 11 close): a hiking Fed, a 4.98% 10-year and a strong dollar are all headwinds. A bear put spread fits (IV rank 23; see the plays tab). UBS's 'buy the gold dip' call is the opposing view." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Sun Dec 20 – early Mon Dec 21: more Gulf attacks, but oil is moving. UKMTO reported a bulk carrier hit and set on fire in Hormuz late Sunday and a tanker hit on the bow early Monday, plus a tanker struck south of Al Faw, Iraq; Iran's Revolutionary Guards claim two more tankers hit mines. A Houthi drone hit an LPG company in Jeddah and a pier at Jazan was attacked. Against that, Secretary Rubio said the US is 'no' closer to ending the war but that 'everybody else's oil is getting out', and UKMTO counted 100+ US-facilitated Hormuz transits in 72 hours (about 138 a day was normal). CENTCOM says it disabled 7 ships breaching the Iran blockade [Newsquawk; Times of Israel live blogs; CNBC]", tickers: "USO · XLE · XOM",
    rec: "HOLD, no new crude longs: attacks that no longer lift the price are a warning. This report's bullish USO play is closed for that reason (see the summary); USO above $145.46 (the 20-day closing high) would re-open it, below $132.34 the bounce has failed." },
  { id: "e4", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Mon Dec 21: crude gave back its Sunday-night pop. At 1:58 am ET February WTI was $80.79 (+0.12%; high $81.47) and February Brent $90.07 (+0.06%; high $90.82); CNBC's earlier +0.6–0.8% prints were taken near the highs. March Brent is $87.82. Natural gas −3.4% to $3.449; February gold $3,670.70 (−0.2%, after a $3,707.60 high). January WTI futures stop trading today (ESTIMATED, rule-based; the CME page could not be retrieved). Goldman says Brent is about $30 below its level at the midterms with risks skewed higher (headline) [Yahoo contract data; CNBC; investingLive]", tickers: "USO · UNG · GLD",
    rec: "WATCH: judge crude by the February contract and USO's 200-day ($134.39), not the expiring January price. A market that fades a weekend of tanker strikes within hours is telling you the supply fear is priced." },
  { id: "e5", ind: "energy", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Dec 22, 5:00 pm ET: Trump meets Israel's prime minister Gadi Eisenkot in Florida (time per the White House schedule, via Times of Israel; Eisenkot's office said 4 pm), so any outcome lands after the US close. Eisenkot calls it 'very short and focused' and Axios says he seeks a joint Iran strategy; a car blast near Tehran killed a nuclear-technology specialist on the weekend. API inventories 4:30 pm ET (ESTIMATED slot; prior crude −1.43M barrels) [Times of Israel; Newsquawk; Jewish Insider; finviz calendar]", tickers: "USO · XLE · XOM · LMT",
    rec: "WATCH: a two-sided binary that prices on Wednesday's open. Broader strikes would rebuild the risk premium; a negotiating track would take several dollars out of Brent. No lean, and no position that cannot survive a gap." },
  { id: "e6", ind: "energy", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: EIA weekly petroleum report 10:30 am ET (CONFIRMED, eia.gov; prior crude −2.07M barrels) and natural-gas storage moved up to 12:00 pm ET (CONFIRMED, ir.eia.gov; prior −55 Bcf). Baker Hughes rig count 1:00 pm ET, moved to Wednesday (ESTIMATED, finviz only; prior oil 476, total 612). It is also the first session to price Tuesday evening's Trump–Eisenkot meeting [eia.gov; ir.eia.gov; finviz calendar]", tickers: "USO · UNG · XLE",
    rec: "WATCH: a second straight crude draw supports WTI above $80; a build would be read against near-record output. Thin holiday trade exaggerates inventory surprises." },
  { id: "e7", ind: "energy", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 29 – Thu Dec 31: January natural-gas futures expire Dec 29 (ESTIMATED); EIA petroleum report Wed Dec 30, 10:30 am ET (CONFIRMED by the standard schedule, no exception listed); February Brent expires on ICE Dec 30 (ESTIMATED); EIA gas storage Thu Dec 31, 10:30 am ET (ESTIMATED by rule). No OPEC+ meeting date was found in the window: the Nov 29 ministerial deferred 2027 targets to June and opec.org could not be retrieved. No energy company of size reports before mid-January [eia.gov; ir.eia.gov; ICE / TradingView contract rules via search; OPEC coverage via search]", tickers: "USO · UNG · XLE · XOM",
    rec: "HOLD: with no supply decision scheduled, Gulf headlines and weekly inventories set the price. Expiring front months in holiday trade can move more than the news warrants." },
  { id: "h1", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 18: health care was the weakest sector on a +1.5% day (XLV +0.13% to $178.04, −0.79% on the week, 1.9% under its 50-day). Eli Lilly −0.75% to $1,315.00, a 20-day closing low and 2.6% under its 50-day ($1,350.79); Novo Nordisk −4.28% to $38.49; Merck −1.36% to $136.02; Pfizer −0.85% to $25.79 (RSI 30, 10.4% under its 50-day); UnitedHealth −0.54% to $347.28; XBI −1.30% to $158.43 (still 3.0% above its 50-day at $153.87). Gilead +1.29% to $156.56 was an exception. No weekend news of size was found for Lilly, Novo, UnitedHealth or Pfizer [Yahoo chart data; TheStreet Pro; stockanalysis]", tickers: "XLV · LLY · NVO · MRK · PFE",
    rec: "AVOID adding to large-cap pharma: money rotated from defensives into tech all week. XBI above $153.87 keeps biotech's uptrend, but its January options were quoted too wide for this report's liquidity gate." },
  { id: "h2", ind: "health", dayIdx: 1, future: false, impact: 1, dir: "MIXED",
    headline: "Sat Dec 19 (markets closed): Camurus posted a regulatory update on CAM2029 (its site lists the Dec 19 release; the prior run identified it as an FDA complete response letter tied to a contract manufacturer). Stockholm had not opened when this report was built (opens 3:00 am ET); the last price was 826.0 SEK, so the reaction is n/a. Praxis's relutrigine also received a rejection on Dec 14, ahead of its Dec 27 goal date [camurus.com press-release listing; pdufa.bio]", tickers: "CAMX.ST · PRAX",
    rec: "WATCH: manufacturing-related FDA letters are the live risk for small companies with year-end goal dates; keep binary positions small and in shares." },
  { id: "h3", ind: "health", dayIdx: 3, future: false, impact: 1, dir: "MIXED",
    headline: "TODAY Mon Dec 21: index changes touch health care: Roivant joins the S&P 500; Medline joins the Nasdaq-100 while Alnylam and DexCom leave. Headlines only so far: Novartis 'provides update' on its Phase III ianalumab trial in immune thrombocytopenia (content not retrieved), the European Commission approved Roche's Gazyva for lupus, and Ipsen licensed an antibody-drug conjugate. No early FDA action has been reported on Mineralys (Tuesday) or Gilead (Wednesday) [Nasdaq release; S&P DJI release via search; GlobeNewswire listing on stockanalysis; Newsquawk]", tickers: "ROIV · MDLN · ALNY · DXCM · NVS",
    rec: "HOLD: index flows in ROIV, ALNY and DXCM were largely done at Friday's close; expect some give-back in the adds. Nothing here changes the sector picture." },
  { id: "h4", ind: "health", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: FDA goal date for Mineralys' lorundrostat in hypertension (CONFIRMED, company release). No decision has been reported. MLYS closed Friday at $12.64 (−5.88% on 2.8x volume, a 52-week closing low, 24% under its 50-day) and $12.80 after hours; no analyst odds or usable options data were retrieved [ir.mineralystx.com; pdufa.bio; Yahoo chart data; stockanalysis]", tickers: "MLYS",
    rec: "WATCH: a single-outcome binary in a thin name that is being sold into the date, during a run of year-end rejections. Approval with a broad label is the upside case; a delay or a manufacturing-related letter is the risk. Shares only, small size, no lean." },
  { id: "h5", ind: "health", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: FDA goal date for Gilead / Kite's anito-cel in multiple myeloma (ESTIMATED: pdufa.bio and secondary trackers; the prior run cited company filings). No decision has been reported. GILD closed Friday at $156.56 (+1.29%, but −5.8% on the week, 5.1% under its 50-day, RSI 35) and $156.60 after hours [pdufa.bio; Yahoo chart data; stockanalysis]", tickers: "GILD",
    rec: "HOLD: approval is the expected outcome and little upside is priced; a delay would hurt more than an approval helps. No option play." },
  { id: "h6", ind: "health", dayIdx: 9, future: true, impact: 1, dir: "MIXED",
    headline: "Sun Dec 27: FDA goal date for Viatris' fast-acting meloxicam MR-107A-02 in acute pain (ESTIMATED, pdufa.bio; it falls on a Sunday, so action may come earlier in the week). VTRS closed Friday at $19.74, 1.9% above its 50-day [pdufa.bio; Yahoo chart data]", tickers: "VTRS",
    rec: "HOLD: a low-impact decision for a diversified generics company in holiday trade." },
  { id: "h7", ind: "health", dayIdx: 12, future: true, impact: 1, dir: "MIXED",
    headline: "Wed Dec 30: nominal FDA goal date for Cogent's bezuclastinib; the company expects an extension because the FDA requires a risk-management programme (ESTIMATED, pdufa.bio). COGT closed Friday at $26.37, 14% under its 50-day. No FDA advisory committee is listed from Dec 21 through Jan 31 (CONFIRMED, fda.gov calendar current as of Dec 16) [pdufa.bio; fda.gov; Yahoo chart data]", tickers: "COGT",
    rec: "HOLD: treat the extension as known; the date itself should pass without a decision." },
  { id: "h8", ind: "health", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): Medicare's negotiated prices for 15 more drugs take effect, including semaglutide at $274 a month vs a $959 list price (ESTIMATED detail: AMCP and KFF summaries; cms.gov was not retrieved). The prices have been public for a year, so this is a known step-down rather than a surprise [AMCP federal update; KFF]", tickers: "NVO · PFE · BMY · ABBV",
    rec: "HOLD: priced in, but it is one more reason NVO ($38.49, 9.6% under its 200-day) and PFE lack a January catalyst. Wait for JPM-week guidance." },
  { id: "h9", ind: "health", dayIdx: 17, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Jan 4 and beyond: the J.P. Morgan Healthcare Conference runs Jan 11–14 in San Francisco (ESTIMATED, secondary listings), the usual venue for pre-announcements. January FDA dates start with Dyne on Jan 21 (ESTIMATED); none were found for Jan 1–10. Correction to the Dec 20 report: ImmunityBio's Jan 6 Anktiva date is moot, because the FDA approved the papillary indication in mid-October, three months early (pharmaphorum, Healio). No healthcare company of size reports before mid-January [conference listings via search; BiopharmaWatch via search; pharmaphorum; Healio]", tickers: "XBI · LLY · UNH · IBRX",
    rec: "WATCH: position for JPM-week guidance rather than the year-end FDA dates; XBI remains the sector's relative-strength leader." },
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Dec 18: a third straight gain. S&P 500 +1.46% to 7,301.33 (+3.33% on the week), Dow +1.23% to 49,574.63, Nasdaq Composite +1.92% to 24,888.18, Nasdaq-100 +1.53% to 27,826.76 (at its 50-day, 27,869), Russell 2000 +0.72% to 2,687.17 (investingLive prints 7,300.19 and 2,687.77, a small conflict). VIX −14.7% to 17.39, its lowest close since Oct 29, vs VIX3M 20.29. All 11 sectors rose; about 400 S&P 500 stocks closed higher and the equal-weight index gained 1.1%. The S&P 500 is still 1.9% under its 50-day (7,439) and 1.1% under its 200-day (7,379); the share of members above their 50-day was not found. SPY $727.39 [Yahoo chart data; AP / TipRanks / finviz recaps; TheStreet Pro; investingLive]", tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD, add only on confirmation: the rally is broad enough to respect, but the index is under both moving averages. A close above 7,379–7,439 (SPY about $736–742) is the repair signal; back under 7,196 (Thursday's close) the squeeze is fading." },
  { id: "f2", ind: "finance", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18 rates and banks: Treasury par yields 2-year 4.81% (unchanged), 10-year 4.98% (−1 bp), 30-year 5.37%; 2s10s +17 bp. TLT −0.30% to $80.34, between its 50-day ($80.74) and its recent lows. Dollar index 106.3. NY Fed's Williams said 'somewhat higher' rates are needed (TheStreet Pro headline). Banks split again: XLF +1.22% to $54.91 (above its 200-day, $54.35), JPMorgan +1.11% to $304.23, Bank of America +0.98%, but KRE −0.23% to $61.19 (RSI 24, 11.6% under its 50-day, −13.2% in a month). Bitcoin about $45,700 on Friday and $45,884 early Monday; IBIT $25.82 (RSI 28), Coinbase $93.67 [home.treasury.gov; Yahoo chart data; TheStreet Pro]", tickers: "TLT · XLF · KRE · JPM · IBIT",
    rec: "AVOID regionals: KRE cannot bounce with the market +3.3% on the week, but most of its January options were quoted 20–35% wide at Friday's close, so it fails the liquidity gate and there is no play. HOLD large banks into mid-January results." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 1, dir: "MIXED",
    headline: "Sun Dec 20: politics over the weekend. Trump repeated his threat to pull US troops from South Korea over its trade surplus; Seoul's defence ministry says there are no talks on withdrawal, and the Kospi still rose 2.72% on Monday (EWY closed Friday at $125.38, −12% on the week). Trump also posted that the US could gain '$20tln' over ten years if rates fell three points; futures still price a January hike at roughly 80–83% (Newsquawk; CNBC citing FedWatch; CME's page was not retrieved). Berkshire Hathaway disclosed it bought 3.8M more Delta shares on Dec 16–18, lifting its stake to 10.6% (DAL closed at $81.65) [Newsquawk; CNBC; stockanalysis; Yahoo chart data]", tickers: "EWY · DAL · TLT",
    rec: "HOLD: pressure on the Fed is noise until it changes the rate path; a January hike remains the base case. DAL has a sponsor at $80.83; it reports about Jan 8 (unconfirmed)." },
  { id: "f4", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "BULLISH",
    headline: "TODAY Mon Dec 21 (as of about 2 am ET; the cash pre-market opens at 4 am): futures are modestly higher: S&P 500 7,392.50 (+0.28%), Nasdaq-100 28,265 (+0.52%), Russell 2000 2,712.70 (+0.20%), Dow flat. Asia rallied: Nikkei +1.58% to 61,438.76, Kospi +2.72%, Hang Seng +0.86%; China held its loan prime rates and November activity data missed. Dollar index 106.32. On the calendar: Chicago Fed national activity index 8:30 am ET (ESTIMATED; prior −0.06), NY Fed labour-market survey 11:00 am (CONFIRMED), $95B of 13-week and $82B of 26-week bills (CONFIRMED, TreasuryDirect). No Fed speakers are on the Board's calendar Dec 21–31 (CONFIRMED) [Yahoo futures data; CNBC; investingLive; NY Fed calendar; TreasuryDirect; federalreserve.gov]", tickers: "SPY · QQQ · IWM",
    rec: "HOLD: the first session after a record expiration shows whether Friday's breakouts hold without options-related flows. SPY needs about $736 (the 200-day) to change the picture." },
  { id: "f5", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: Conference Board consumer confidence 10:00 am ET (date CONFIRMED, conference-board.org; consensus 101.6–101.8 vs 103.3). Treasury reopens the 20-year bond, $13B at 1:00 pm ET (CONFIRMED, TreasuryDirect), plus $54B of 52-week and $90B of 6-week bills. Richmond Fed manufacturing 10:00 am (consensus 4 vs 3), Philadelphia Fed services 8:30 am, ADP weekly employment 8:15 am [conference-board.org; TreasuryDirect; TD Economics; finviz calendar; NY Fed calendar]", tickers: "TLT · SPY · XRT",
    rec: "WATCH the 20-year: a weak auction with the 10-year at 4.98% would push TLT toward its lows; strong year-end demand is the risk to bond shorts. No lean." },
  { id: "f6", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22 BMO: Paychex FQ2, call 9:30 am ET (CONFIRMED, company IR page). Consensus EPS $1.27–1.28 on revenue of about $1.62B (secondary previews). PAYX closed Friday at $109.81 (+1.83% on 2.7x volume), 3.0% under its 50-day ($113.17) and 3.5% above its 200-day ($106.08). Signals conflict: two of the recent post-report sessions were −9.40% (June 2025) and −8.77% (September 2026; dates inferred from volume spikes), but Friday's buying into the print was heavy; no option-skew data was retrieved this run [investor.paychex.com; TipRanks / previews via search; Yahoo chart data]", tickers: "PAYX · ADP",
    rec: "WATCH: no lean. A hold of the 200-day ($106.08) after the print is the buy signal; soft small-business hiring commentary breaks it." },
  { id: "f7", ind: "finance", dayIdx: 5, future: true, impact: 3, dir: "BEARISH", conf: 1, basis: "Cleveland Fed nowcast for November core PCE is +0.25% m/m and 3.36% y/y vs consensus +0.2% and 3.3% [clevelandfed.org inflation nowcasting, updated Dec 18; column assignment inferred]; a hot core → yields up → TLT down. One signal only: no skew or reaction-history signal was sourced this run, and a January hike is already ~80% priced",
    headline: "Wed Dec 23, 8:30 am ET: November personal income and outlays with PCE inflation, and the Q3 GDP third estimate (both CONFIRMED, bea.gov). Consensus: core PCE +0.2% m/m (prior +0.3%) and 3.3% y/y; headline 0.0% to +0.1% m/m (vendors differ); income +0.3%, spending +0.3%; GDP 4.3% (unchanged). Durable goods 8:30 am (consensus −0.5% vs +0.2%; core capital goods +0.6%). New home sales 10:00 am (655–660K vs 701K). Treasury reopens the 2-year floating-rate note ($28B) and the 5-year TIPS ($24B) and announces the sizes of next week's 2-, 5- and 7-year notes (CONFIRMED, TreasuryDirect). Atlanta Fed GDPNow, last 1.5%, updates. The last full session before Christmas [bea.gov; TD Economics; Trading Economics; finviz; NY Fed calendar; TreasuryDirect; Newsquawk]", tickers: "TLT · SPY · ITB",
    rec: "WATCH: the nowcast points to a core print that rounds up to +0.3% m/m or 3.4% y/y, which would lift the 2-year and weigh on TLT and gold's rivals; with a January hike about 80% priced the damage should be modest. A clean +0.2% is the relief case for bonds and small caps." },
  { id: "f8", ind: "finance", dayIdx: 6, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 24 – Fri Dec 25: NYSE closes at 1:00 pm ET on Thursday (CONFIRMED, nyse.com; options 1:15 pm) and is closed Friday. Initial jobless claims 8:30 am Thursday (ESTIMATED day: five calendars list Thursday, the Labor Department page was not reachable; consensus 190K vs 181K). Federal offices are closed, so the Fed's Thursday releases move to Mon Dec 28 (CONFIRMED). The Santa-rally window (last five sessions of the year and first two of the next) opens Thursday and runs to Jan 5 [nyse.com; NY Fed calendar; TD Economics; federalreserve.gov]", tickers: "SPY · TLT",
    rec: "HOLD: no new positions into a half-day; short-dated options lose three non-trading days of time value over the long weekend." },
  { id: "f9", ind: "finance", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 28: Treasury sells 2-year and 5-year notes (dates CONFIRMED, TreasuryDirect; sizes are announced Dec 23, n/a) alongside 13- and 26-week bills. Dallas Fed manufacturing 10:30 am ET (CONFIRMED, NY Fed calendar). The Fed's delayed weekly releases land at 4:15–4:30 pm. No company of size reports Dec 28 – Jan 1 (Earnings Whispers) [TreasuryDirect; NY Fed calendar; federalreserve.gov; Earnings Whispers]", tickers: "TLT · SHY · SPY",
    rec: "WATCH: coupon supply in a thin session with the 2-year at 4.81%; a tail at the 2-year says the front end has further to reprice." },
  { id: "f10", ind: "finance", dayIdx: 11, future: true, impact: 1, dir: "MIXED",
    headline: "Tue Dec 29: 7-year note auction (date CONFIRMED, TreasuryDirect; size n/a); all three notes settle Dec 31. S&P Case-Shiller home prices 9:00 am ET (ESTIMATED, last-Tuesday rule). Dallas Fed retail outlook 10:30 am. Pending home sales is not in the window (released Dec 17; next Jan 19, nar.realtor) [TreasuryDirect; NY Fed calendar; nar.realtor]", tickers: "TLT · ITB",
    rec: "HOLD: the 7-year completes the week's supply; strong year-end demand across all three auctions is the risk to bond bears." },
  { id: "f11", ind: "finance", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 2:00 pm ET: minutes of the Dec 8–9 FOMC meeting (CONFIRMED, federalreserve.gov), since the meeting, NY Fed's Williams has said 'somewhat higher' rates are needed. Next FOMC Jan 26–27 (CONFIRMED), with a hike roughly 80% priced (Newsquawk; Kalshi showed 66–70% on Dec 9–12) [federalreserve.gov; TheStreet Pro; Newsquawk]", tickers: "TLT · SPY · XLF · GLD",
    rec: "WATCH: how many members wanted a faster pace is the tell; hawkish minutes hit the 2-year, gold and regional banks first. No reason to pre-position in a holiday-thin tape." },
  { id: "f12", ind: "finance", dayIdx: 13, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 31 – Fri Jan 1: a full NYSE session on Thursday (CONFIRMED, nyse.com) with jobless claims 8:30 am ET (tentative, NY Fed calendar) and Chicago PMI 9:45 am (ESTIMATED by MNI's last-working-day rule; prior 57.4); the 2-, 5- and 7-year notes settle. Markets are closed Friday Jan 1. The S&P 500 enters the final week −0.3% over the past 21 sessions [nyse.com; NY Fed calendar; MNI calendar via search; Yahoo chart data]", tickers: "SPY · TLT",
    rec: "HOLD: year-end marks and thin liquidity; keep size small and use spreads." },
  { id: "f13", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Jan 4 and the week after: construction spending 10:00 am ET Monday (CONFIRMED, census.gov). ISM manufacturing looks set for Tue Jan 5, not Monday (ESTIMATED; prior 55.4), with JOLTS the same morning (CONFIRMED, bls.gov). The December jobs report is Fri Jan 8 and CPI Wed Jan 13 (both CONFIRMED, bls.gov). Banks: Bank of America Jan 15 (CONFIRMED by the company); JPMorgan, Wells Fargo, Citigroup and Morgan Stanley Jan 14 and Goldman Jan 19 (ESTIMATED, Earnings Whispers and search snippets). January options expire Jan 15 [census.gov; bls.gov; financecalendar; newsroom.bankofamerica.com; Earnings Whispers]", tickers: "SPY · TLT · XLF · JPM · BAC",
    rec: "HOLD: the next real macro test is the Jan 8 jobs report, a week before January expiry; every play in this report expires after it and after CPI." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Dec 18: cruise lines and restaurants broke out after results. Carnival +6.51% to $31.25 on 3.9x volume, a 20-day closing high and 9.8% above its 50-day, after a record year and a 33% dividend increase; Royal Caribbean +5.91% to $325.23. Darden +5.99% to $245.37, a 52-week closing high, on 3.1x volume. Consumer discretionary was among the leading sectors (XLY +2.00% to $117.67, above both moving averages) [Yahoo chart data; TheStreet Pro]", tickers: "CCL · RCL · DRI · XLY",
    rec: "HOLD / buy pullbacks toward $29.9 in CCL (the old 20-day high area). No option play: only one CCL strike on each side of the January chain was quoted inside this report's 10% width limit at Friday's close." },
  { id: "c2", ind: "consumer", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 18: Nike −6.65% to $31.75, a 52-week closing low, on 2.8x volume in its first session after results; the Wall Street Journal's weekend piece calls its comeback 'a shot in the dark'. Other 52-week closing lows on a +1.5% day: Lennar −3.13% to $64.02 (−15.7% on the week), KB Home −2.61% to $39.52, D.R. Horton −1.32% to $130.60, General Mills −2.82% to $29.93; ITB −0.75% to $84.32 (−7.9% on the week, 8.0% under its 50-day) [Yahoo chart data; TheStreet Pro; WSJ headline via stockanalysis]", tickers: "NKE · LEN · KBH · DHI · GIS",
    rec: "AVOID / SELL rallies: names at 52-week lows on heavy volume in a rising market face tax-loss selling into year-end. Bearish NKE below $33.45 (Friday's high). No option play: Nike's January $30 put was quoted 11% wide, just outside the gate, and the builders' chains are thinner still." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Sun Dec 20: Disney's 'Avengers: Doomsday' opened to an estimated $365M domestically, a record (CNBC benchmarks the old mark at $357M; other outlets cite about $360M), and with 'Dune: Part Three' at $78M the weekend's $460.2M total is also a record. Both fell short of Street forecasts ($375M to $400M for the film; about $485–500M for the weekend); Rotten Tomatoes 41%. Actuals are due today. Disney closed Friday at $129.12 (+2.18%), 7.8% above its 50-day [CNBC; Box Office Mojo; Yahoo chart data]", tickers: "DIS · WBD · CNK · IMAX",
    rec: "WATCH: a record that misses the whisper number is a coin-flip for Monday; DIS needs a close above $133.17 (its 20-day and 52-week closing high) to break out. No lean." },
  { id: "c4", ind: "consumer", dayIdx: 3, future: false, impact: 1, dir: "MIXED",
    headline: "TODAY Mon Dec 21: the first session to price the weekend: Disney on the box-office actuals, and General Motors, Hilton and Kimberly-Clark as new Nasdaq-100 members. No Super Saturday traffic read has been published (nothing from Sensormatic, Placer.ai, the retail federation or Mastercard). XRT closed Friday at $85.98, 2.2% under its 50-day and −4.8% in a month while the S&P 500 is −0.3%; Walmart $121.78 and Home Depot $332.20 are both under their 50-day averages [Nasdaq release; Yahoo chart data; news search]", tickers: "DIS · XRT · WMT · GM · HLT",
    rec: "HOLD: retail is not pricing a strong holiday, so the bar is low; XRT back above $87.94 would be the first sign of a January rebound trade." },
  { id: "c5", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "Shares fell in the session after 6 of the last 7 reports (−5.21%, −0.45%, −0.63%, −8.54%, −1.55%, +16.65%, −2.96%; report dates inferred from volume spikes) [Yahoo chart data]; close-peer read-through: Lennar fell 15.7% last week after its report and D.R. Horton and ITB are at or near 52-week lows [Yahoo chart data]. Not counted: drift (−15.1% in ten sessions) is offset by RSI 30",
    headline: "Tue Dec 22 AMC: KB Home FQ4 and FY26, call 5:00 pm ET (CONFIRMED, company release); the reaction session is Wednesday, which also brings new home sales at 10:00 am (consensus 655–660K vs 701K). Consensus EPS and revenue were not re-sourced this run (n/a). KBH closed Friday at $39.52, a 52-week closing low, −15.1% in ten sessions, 14.4% under its 50-day ($46.17), RSI 30. Its options are thin, so it fails this report's liquidity gate [company release via finviz; TD Economics; Yahoo chart data]", tickers: "KBH · LEN · DHI · ITB",
    rec: "AVOID longs into the print; no option play (liquidity gate). A miss likely extends the slide toward the mid-$30s; a clean beat can squeeze an oversold stock, so do not short shares into it either." },
  { id: "c6", ind: "consumer", dayIdx: 8, future: true, impact: 1, dir: "MIXED",
    headline: "Sat Dec 26 – Mon Dec 28: Mastercard SpendingPulse, usually the first hard holiday-sales read (ESTIMATED: no date has been announced and none could be confirmed this run; it could arrive earlier in the week). Amazon closed Friday at $264.38, at a December closing high [news search; Yahoo chart data]", tickers: "XRT · AMZN · WMT · TGT · MA",
    rec: "HOLD: a strong print supports the online winners (AMZN) first; a miss with XRT already weak argues for waiting for January comps." },
  { id: "c7", ind: "consumer", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Jan 2 or Mon Jan 4: Tesla Q4 production and deliveries (ESTIMATED: Tesla has given no date). Q3 deliveries were 486,532; a current consensus was not re-sourced this run (n/a). TSLA closed Friday at $393.33 (+4.60%, +12.65% on the week), back above its 50-day ($381.61) and 200-day ($379.07), with implied volatility near the bottom of its one-year range (IV rank 9) [Leverage Shares preview; Yahoo chart data; OptionCharts]", tickers: "TSLA",
    rec: "WATCH: no sourced lean. A strong number with the stock over $381 opens $424.76 (the 20-day closing high); a miss likely retests the 200-day. Cheap options make a defined-risk straddle the cleaner way to own the event than a directional bet." },
  { id: "c8", ind: "consumer", dayIdx: 17, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Jan 4 and the week after: the first consumer earnings of 2027 (all ESTIMATED, Earnings Whispers / TheStreet): RPM on Jan 5; Conagra (BMO) and Constellation Brands (AMC; consensus EPS $2.73 on revenue of $2.18B) on Jan 6; Lamb Weston Jan 7; Delta Jan 8 BMO, not yet confirmed by the company (EPS $1.39, revenue $17.54B). December retail sales follow on Jan 15 (CONFIRMED, census.gov) [Earnings Whispers; TheStreet earnings calendar; census.gov]", tickers: "STZ · CAG · LW · DAL",
    rec: "HOLD: staples at 52-week lows (GIS) set a low bar for Conagra; Delta is the first read on 2027 travel demand, with Berkshire adding above $80." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "META", name: "Meta Platforms", rank: 1, spot: "$712.46 (prior close Fri Dec 18, +1.23%; pre-market not yet open at ~2 am ET; Fri after hours ~$715.00 (+0.36%, 7:59 pm ET), within 1% of the close so premiums are Friday's closing mids) [Yahoo chart data / stockanalysis ($712.46)]", sentiment: "Bullish",
    catalyst: "Relative strength and a breakout: a second straight 20-day closing high, +15.6% in a month vs S&P 500 −0.3%, +13.9% in ten sessions · analysts: BofA Buy maintained (Dec 18), Evercore $870 reiterated (Dec 16), Wells Fargo Buy with target $900 from $995 (Dec 14); average target $841.31 [stockanalysis] · Citadel Securities turned constructive on AI (Dec 21) · PCE Dec 23, FOMC minutes Dec 30, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, all before expiry) · Q4 earnings Jan 27 (EST., stockanalysis), after expiry; cons. EPS n/a · last ex-dividend Dec 14 ($2.10 a year), none before expiry",
    iv: "IV ~35% ATM (Jan 15; 710C 35.1%, 740C 33.8%, 770C 33.0%, 640P 38.3%, 630P 38.8%) · 30-day IV 34.9%, IVR 34 (one-year range 23.5–57.2%) [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$65.3 (±9.2%, 25 days)", liq: "A — 30d avg ~466k contracts/day (Fri 474k, put/call volume 0.47), 20d avg ~15.9M shares/day; OI 5,678 on the 640P, 6,851 on the 630P, 3,545 on the 710C, 4,212 on the 740C, 4,230 on the 730C, 5,853 on the 770C; legs 2.3–9.1% wide ($0.30–1.25) at the Dec 18 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, unchanged: no session has traded since Sunday's edition ($712.46 then and now), and the thesis re-checks. Meta is the megacap leading the tape: 9.7% above its 50-day ($649.70) and 13.4% above its 200-day ($628.06), RSI 65, new 20-day closing highs on Thursday and Friday, short interest 2.7% of float, and Nasdaq-100 futures +0.5% overnight. Target $740, then $770 (the 52-week closing high is $777.59; the 1σ level is $778). Risk: it is +13.9% in ten sessions, Friday's volume was rebalance-inflated, the OpenAI model shutdown keeps AI regulation in the headlines, and leaders are sold last if the index rolls over under its 50-day. Invalid on a close below $650 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $640P / buy $630P (mids 5.5 − 4.25) · Jan 15 '27 · credit $1.25 · capital ~$875 · max profit ~$125 · BE $638.75 · R:R 1:0.14 · POP ~86% · exit +50% (buy back ~$0.62) / stop on a close through $640 or a close below $650; close by Jan 8 (7 days to expiry) — income tier: short strike 1.11σ below spot (Δ −0.14) and $10 under the 50-day; profits if META simply stays above $640" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $710C / sell $740C (mids 29.9 − 16.3) · Jan 15 '27 · debit $13.60 · capital ~$1,360 · max profit ~$1,640 · BE $723.60 · R:R 1:1.21 · POP ~41% · exit +75–100% (~$23.80–27.20) / stop −50% (~$6.80) or a close below $650; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.55), short leg at the $740 first target (0.42σ); R:R above 1:1" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $730C / sell $770C (mids 20.23 − 7.88) · Jan 15 '27 · debit $12.35 · capital ~$1,235 · max profit ~$2,765 · BE $742.35 · R:R 1:2.24 · POP ~31% · exit +75–100% (~$21.61–24.70) / stop −50% (~$6.17) or a close below $650; close by Jan 5 (10 days to expiry) — pays ~2.2× on a continuation toward $770 (0.88σ, just under the 52-week high); a spread rather than a long call because the 730C alone costs $2,023, over the capital cap" },
    ] },
  { ticker: "AMZN", name: "Amazon.com", rank: 2, spot: "$264.38 (prior close Fri Dec 18, +1.91%; pre-market not yet open at ~2 am ET; Fri after hours ~$266.17 (+0.68%, 7:59 pm ET), within 1% of the close so premiums are Friday's closing mids) [Yahoo chart data / stockanalysis ($264.38)]", sentiment: "Bullish",
    catalyst: "Breakout through the $262.48 December closing high on 2.0x volume (rebalance day) · analysts: Wells Fargo target $360 from $326 (Dec 14), BofA $317 maintained (Dec 16), JPMorgan $365 reiterated (Dec 11); average target $327.20 [stockanalysis] · holiday-sales data: Mastercard SpendingPulse ~Dec 26–28 (EST., date unconfirmed) · PCE Dec 23, FOMC minutes Dec 30, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, all before expiry) · Q4 earnings Feb 4 (EST., stockanalysis), after expiry; cons. EPS n/a · no dividend",
    iv: "IV ~29.5% ATM (Jan 15; 265C 29.6%, 275C 28.6%, 280C 28.0%, 240P 33.8%, 230P 36.4%) · 30-day IV 29.2%, IVR 21 (one-year range 23.8–50.1%) [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$20.4 (±7.7%, 25 days)", liq: "A — 30d avg ~652k contracts/day (Fri 789k, put/call volume 0.43), 20d avg ~45.4M shares/day; OI 13,290 on the 240P, 17,789 on the 230P, 16,315 on the 265C, 27,922 on the 280C, 73,680 on the 275C; legs 3.3–7.7% wide ($0.06–0.30) at the Dec 18 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, unchanged: no session has traded since Sunday's edition, and the thesis re-checks. Amazon closed Friday above its $262.48 20-day closing high, 3.0% over its 50-day ($256.59) and 5.9% over its 200-day ($249.71), RSI 57, short interest 1.0% of float, and traded $266.17 after hours. Target $275 (73.7k calls open) then $280–284 (the 52-week closing high is $284.02). IV rank is 21, the cheapest call side of the five plays. Risk: the breakout volume was inflated by the index rebalance, the stock is still −1.3% over a month, no holiday traffic data has been published yet, and a hot PCE on Wednesday would hit long-duration growth first. Invalid on a close below $249.71 (the 200-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $240P / buy $230P (mids 1.69 − 0.87) · Jan 15 '27 · credit $0.82 · capital ~$918 · max profit ~$82 · BE $239.18 · R:R 1:0.09 · POP ~87% · exit +50% (buy back ~$0.41) / stop on a close through $240 or a close below $249.71; close by Jan 8 (7 days to expiry) — income tier: short strike 1.19σ below spot (Δ −0.13), under both moving averages and the $244.43 December closing low; profits if AMZN simply stays above $240" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $265C / sell $280C (mids 8.85 − 3.05) · Jan 15 '27 · debit $5.80 · capital ~$580 · max profit ~$920 · BE $270.80 · R:R 1:1.59 · POP ~36% · exit +75–100% (~$10.15–11.60) / stop −50% (~$2.90) or a close below $249.71; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.52), short leg at $280 (0.77σ), just under the 52-week closing high; R:R near 1:1.6" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $275C (mid 4.58) · Jan 15 '27 · debit $4.58 · capital ~$458 · max profit open-ended (~$521 at the 1σ level $284.79) · BE $279.58 · R:R 1:1.14 at 1σ · POP ~22% · exit +75–100% (~$8.02–9.16) / stop −50% (~$2.29) or a close below $249.71; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 21; Δ 0.34 on the most liquid strike in the chain (73.7k open interest), 25 days to expiry; needs the breakout to follow through on normal volume" },
    ] },
  { ticker: "NVDA", name: "Nvidia", rank: 3, spot: "$141.22 (prior close Fri Dec 18, +2.50%; pre-market not yet open at ~2 am ET; Fri after hours ~$141.77 (+0.39%, 7:59 pm ET), within 1% of the close so premiums are Friday's closing mids) [Yahoo chart data / stockanalysis ($141.22)]", sentiment: "Bearish",
    catalyst: "House vote on the five chip export-control bills, Mon Dec 21 under suspension, two-thirds needed (EST.: three sources say today, CNBC says 'as early as next week'); the Senate passed the package by unanimous consent on Dec 19–20 · Singapore action against customer Megaspeed 'within days' (CNBC, Dec 20) · 10 Taiwanese firms added to the Entity List (Newsquawk, single source) · US–China truce expires Jan 10 (no extension date published) · CES Jan 6–9 with no Nvidia keynote on the official list · PCE Dec 23, jobs report Jan 8, CPI Jan 13 (CONFIRMED, before expiry) · next earnings ~late Feb (EST.; last report Nov 17), after expiry · last ex-dividend Dec 2, none expected before expiry",
    iv: "IV ~51% ATM (Jan 15; 140P 51.1%, 135P 51.9%, 125P 54.8%, 120P 57.0%, 160C 51.2%, 165C 52.0%) · 30-day IV 51.0%, IVR 44 (one-year range 28.7–79.3%); historical vol 112.7% [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$18.9 (±13.3%, 25 days)", liq: "A — 30d avg ~5.3M contracts/day (Fri 6.7M, put/call volume 0.43), 20d avg ~333M shares/day; OI 112,465 on the 160C, 61,943 on the 165C, 71,160 on the 140P, 51,162 on the 125P, 60,556 on the 135P, 65,739 on the 120P; legs 0.0–2.6% wide ($0.00–0.15) at the Dec 18 close (the 160C and 165C showed bid = ask in the closing snapshot, so treat those mids as ESTIMATES) [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing USO (bullish, $136.62, flat; closed because crude faded a weekend of new tanker attacks within hours). Nvidia rallied 10.7% last week, from a $119.22 closing low, on Trump's remark about selling 'non-elite' chips to China; over the weekend the Senate unanimously passed the opposite, and the House votes as soon as today, with a Singapore case and new Entity List names behind it. The stock is still 18.9% under its 50-day ($174.14) and 29.0% under its 200-day ($198.93), RSI 46, so this is a bounce inside a downtrend meeting fresh bad news. Target $130.35 (Thursday's low), then $119–125 (the Dec 15 low and the short put strikes). Risk: it rose 2.5% on Friday through export-control headlines, which is how bottoms form; it trades under 10x forward earnings with 51 analysts at Buy or better against 12 at Hold and an average target of $231; Nasdaq futures are +0.5% and the bill may stall, be vetoed or be watered down; this report's bearish plays have mostly lost in the past week. Invalid on a close above $150.57 (the Dec 3 close, before the gap down). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $160C / buy $165C (mids 2.32 − 1.64) · Jan 15 '27 · credit $0.68 · capital ~$432 · max profit ~$68 · BE $160.68 · R:R 1:0.16 · POP ~78% · exit +50% (buy back ~$0.34) / stop on a close through $160 or a close above $150.57; close by Jan 8 (7 days to expiry) — income tier: short strike 1.00σ above spot (Δ 0.22), above every close since Nov 27; profits if NVDA simply stays below $160; small credit, so size it as a hedge" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $140P / sell $125P (mids 7.08 − 2.29) · Jan 15 '27 · debit $4.79 · capital ~$479 · max profit ~$1,021 · BE $135.21 · R:R 1:2.13 · POP ~40% · exit +75–100% (~$8.38–9.58) / stop −50% (~$2.40) or a close above $150.57; close by Jan 5 (10 days to expiry) — near-the-money long (Δ −0.44, 71k open interest), short leg at $125 (0.86σ), above the Dec 15 closing low; R:R above 1:2, and the spread cuts the cost of 51% implied volatility" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $135P / sell $120P (mids 4.98 − 1.53) · Jan 15 '27 · debit $3.45 · capital ~$345 · max profit ~$1,155 · BE $131.55 · R:R 1:3.35 · POP ~32% · exit +75–100% (~$6.04–6.90) / stop −50% (~$1.73) or a close above $150.57; close by Jan 5 (10 days to expiry) — a tighter out-of-the-money spread instead of a long put because IV rank is 44; pays ~3.3× on a retest of the $119–120 December low (1.13σ); needs the House vote or Singapore to restart the selling" },
    ] },
  { ticker: "CRM", name: "Salesforce", rank: 4, spot: "$157.66 (prior close Fri Dec 18, -0.99%; pre-market not yet open at ~2 am ET; Fri after hours ~$158.25 (+0.37%, 7:59 pm ET), within 1% of the close so premiums are Friday's closing mids) [Yahoo chart data / stockanalysis ($157.66)]", sentiment: "Bearish",
    catalyst: "Estimate and rating pressure since the Dec 2 FQ3 report: KeyBanc cut to Sell, target $145 (Dec 15); Morgan Stanley target $185 from $235 (Dec 17); Wells Fargo $170 from $200 (Dec 18); Canaccord $225 from $260 (Dec 14) [stockanalysis forecast page] · year-end tax-loss selling (−38.9% over 52 weeks) · PCE Dec 23, FOMC minutes Dec 30, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, all before expiry) · next earnings ~late Feb (EST.; not listed), after expiry · last ex-dividend Dec 17, none before expiry",
    iv: "IV ~37.5% ATM (Jan 15; 160P 37.1%, 155P 38.0%, 145P 39.2%, 175C 37.3%, 185C 38.3%) · 30-day IV 37.5%, IVR 30 (one-year range 24.3–67.9%) [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$15.5 (±9.8%, 25 days)", liq: "A — 30d avg ~61k contracts/day (Fri 57.8k, put/call volume 0.79), 20d avg ~10.3M shares/day; OI 952 on the 175C, 2,083 on the 185C, 3,628 on the 160P, 2,354 on the 145P, 5,356 on the 155P; legs 4.0–8.8% wide ($0.05–0.40) at the Dec 18 close; only 3 of 8 call strikes and 5 of 8 put strikes within 13% of spot pass the gate, and the others are not used [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, unchanged: no session has traded since Sunday's edition, and no new Salesforce headline appeared over the weekend. The short is a stock that fell while its sector rallied: CRM lost 0.99% on Friday as IGV rose 3.19%, sits 24.1% under its 50-day ($207.74) and 19.8% under its 200-day ($196.63), and has taken a Sell rating and three target cuts in a week. Target $150.12 (the 52-week closing low), then $145 (KeyBanc's target, the short put strike). Risk: RSI is 24 and the stock is −12.5% in ten sessions, so a January-effect bounce in beaten-down software is the obvious danger; forward P/E is about 10, 41 of 55 analysts still rate it Buy, short interest is only 2.9% of float, and Citadel's constructive AI call could lift the group. Invalid on a close above $165 (above the Dec 11–14 closes). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $175C / buy $185C (mids 1.5 − 0.57) · Jan 15 '27 · credit $0.93 · capital ~$907 · max profit ~$93 · BE $175.93 · R:R 1:0.10 · POP ~82% · exit +50% (buy back ~$0.47) / stop on a close through $175 or a close above $165; close by Jan 8 (7 days to expiry) — income tier: short strike 1.12σ above spot (Δ 0.18), above the Dec 9 gap-down close ($174.77); profits if CRM simply stays below $175" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $160P / sell $145P (mids 7.4 − 1.94) · Jan 15 '27 · debit $5.46 · capital ~$546 · max profit ~$954 · BE $154.54 · R:R 1:1.75 · POP ~44% · exit +75–100% (~$9.55–10.92) / stop −50% (~$2.73) or a close above $165; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.52), short leg at $145 (0.82σ), KeyBanc's target and below the 52-week low; R:R 1:1.75" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $155P (mid 5.05) · Jan 15 '27 · debit $5.05 · capital ~$505 · max profit open-ended (~$776 at the 1σ level $142.19) · BE $149.95 · R:R 1:1.54 at 1σ · POP ~32% · exit +75–100% (~$8.84–10.10) / stop −50% (~$2.52) or a close above $165; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 30; Δ −0.40 with 25 days to expiry; needs a break of the $156.77 Dec 16 closing low" },
    ] },
  { ticker: "GLD", name: "SPDR Gold Shares", rank: 5, spot: "$333.99 (prior close Fri Dec 18, -1.53%; pre-market not yet open at ~2 am ET; Fri after hours ~$335.05 (+0.32%, 7:58 pm ET), within 1% of the close so premiums are Friday's closing mids) [Yahoo chart data / stockanalysis ($333.99)]", sentiment: "Bearish",
    catalyst: "Dollar index 106.3 (+2.3% in a month), 10-year 4.98%, a January Fed hike ~80% priced (Newsquawk; CME not retrieved); February gold $3,670.70 early Monday (−0.2%) after failing at $3,707.60 overnight · PCE Dec 23 (nowcast leans hot), 2- and 5-year auctions Dec 28, 7-year Dec 29, FOMC minutes Dec 30, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, all before expiry) · FOMC Jan 26–27, after expiry · Gulf escalation is the opposing catalyst (Trump–Eisenkot meeting Dec 22, 5 pm ET) · no earnings, no dividend",
    iv: "IV ~24.8% ATM (Jan 15; 335P 24.8%, 325P 25.5%, 315P 26.6%, 360C 25.1%, 370C 25.8%) · 30-day IV 24.8%, IVR 23 (one-year range 19.4–42.9%) [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$21.7 (±6.5%, 25 days)", liq: "A — 30d avg ~392k contracts/day (Fri 328k, put/call volume 0.66), 20d avg ~10.5M shares/day; OI 21,898 on the 360C, 18,458 on the 370C, 71,931 on the 335P, 5,659 on the 315P, 2,642 on the 325P; legs 2.7–8.7% wide ($0.05–0.30) at the Dec 18 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, unchanged: no session has traded since Sunday's edition, and gold's overnight action supports it: February futures spiked to $3,707.60 on the new Hormuz attacks and gave it all back. GLD is 6.1% under its 50-day ($355.66) and 15.1% under its 200-day ($393.46), fell 1.53% on Friday, and each December bounce has stalled at a lower close ($352.71, $340.79, $339.19). Target $322.87 (the one-year closing low), then $312–315 (the 1σ level and the short put strike). Risk: the lowest-ranked play because the short is consensus at the low end of a year's range; a real Gulf escalation after Tuesday's meeting, a soft PCE, or political pressure on the Fed (Trump's weekend rate-cut post) would spark a sharp bid, and UBS is telling clients to buy the dip. Invalid on a close above $341 (the Dec 11 close). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $360C / buy $370C (mids 1.96 − 0.98) · Jan 15 '27 · credit $0.98 · capital ~$902 · max profit ~$98 · BE $360.98 · R:R 1:0.11 · POP ~84% · exit +50% (buy back ~$0.49) / stop on a close through $360 or a close above $341; close by Jan 8 (7 days to expiry) — income tier: short strike 1.20σ above spot (Δ 0.16), above the 50-day ($355.66) and the Dec 9 bounce high; profits if GLD simply stays below $360" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $335P / sell $315P (mids 8.9 − 2.59) · Jan 15 '27 · debit $6.31 · capital ~$631 · max profit ~$1,369 · BE $328.69 · R:R 1:2.17 · POP ~42% · exit +75–100% (~$11.04–12.62) / stop −50% (~$3.15) or a close above $341; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.48, 71.9k open interest), short leg at $315 (0.88σ), below the one-year closing low; R:R above 1:2" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $325P (mid 4.95) · Jan 15 '27 · debit $4.95 · capital ~$495 · max profit open-ended (~$774 at the 1σ level $312.31) · BE $320.05 · R:R 1:1.56 at 1σ · POP ~27% · exit +75–100% (~$8.66–9.90) / stop −50% (~$2.48) or a close above $341; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 23; Δ −0.31 with 25 days to expiry; a small-premium bet on a break of $322.87" },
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
// today line sits on the boundary between Dec 21 and Dec 22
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Monday, Dec 21 2026 — trading-day edition, built ~2 am ET (pre-market not yet open; futures S&P +0.28%, Nasdaq-100 +0.52%); stock and option quotes = Fri Dec 18 close (S&P 500 +1.46% to 7,301.33); regime NEUTRAL</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 21)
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
