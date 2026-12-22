import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Tuesday, December 22, 2026 — trading-day edition, built ~2 am ET (cash pre-market not yet open; overnight quotes ~1:59 am ET used instead).
 * Stock and ETF closes, 20-day volume, moving averages and RSI computed from one year of Yahoo daily closes (Mon Dec 21 close) and cross-checked
 * against stockanalysis.com and OptionCharts. Option bid/ask, open interest, volume, per-strike IV and delta from the OptionCharts chain (Jan 15 '27,
 * Dec 21 close); IV rank and 30-day option volume from OptionCharts. 1σ and POP use 24 days (Tue Dec 22 → Jan 15). Overnight quotes were within 1% of
 * the close for META, AMZN, IWM and GLD (premiums are Monday's closing mids); NVDA was −3.46% overnight, so its premiums are model ESTIMATES at $136.54.
 * Regime: NEUTRAL (S&P 500 7,349.16, +5.2% in five sessions but 1.1% under its 50-day and 0.5% under its 200-day; VIX 17.00 vs VIX3M 19.89; 10-year 5.01%, 2-year ~4.81%, dollar index 106.3; Nasdaq-100 futures −0.6% overnight).
 * Window: last 3 days (Dec 19) → coming 2 weeks (Jan 5).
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

// 18-day axis: Dec 19 .. Jan 5 (last 3 days → coming 2 weeks). Today = index 3 (Dec 22).
const DAYS = [
  { idx: 0, date: "Dec 19", dow: "Sat" },
  { idx: 1, date: "Dec 20", dow: "Sun" },
  { idx: 2, date: "Dec 21", dow: "Mon" },
  { idx: 3, date: "Dec 22", dow: "Tue" }, // TODAY
  { idx: 4, date: "Dec 23", dow: "Wed" },
  { idx: 5, date: "Dec 24", dow: "Thu" },
  { idx: 6, date: "Dec 25", dow: "Fri" },
  { idx: 7, date: "Dec 26", dow: "Sat" },
  { idx: 8, date: "Dec 27", dow: "Sun" },
  { idx: 9, date: "Dec 28", dow: "Mon" },
  { idx: 10, date: "Dec 29", dow: "Tue" },
  { idx: 11, date: "Dec 30", dow: "Wed" },
  { idx: 12, date: "Dec 31", dow: "Thu" },
  { idx: 13, date: "Jan 1", dow: "Fri" },
  { idx: 14, date: "Jan 2", dow: "Sat" },
  { idx: 15, date: "Jan 3", dow: "Sun" },
  { idx: 16, date: "Jan 4", dow: "Mon" },
  { idx: 17, date: "Jan 5", dow: "Tue" },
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
  { id: "t1", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Sun Dec 20 (early hours, markets closed): the Senate passed the chip export-control package by unanimous consent. Outlets reporting the final vote describe three measures (AI OVERWATCH Act, Chip Security Act, MATCH Act) under the name Export Controls Modernization Act; earlier reports counted five bills. Nvidia's first session afterwards was flat (+0.16% Monday), so the reaction is scored mixed [Yahoo Finance; CNBC; Al Jazeera]",
    tickers: "NVDA · SMH · AMAT · LRCX",
    rec: "HOLD: the weekend vote did not move Nvidia on Monday; the damage came a day later in equipment names and in Asia (see Dec 21 and Dec 22)." },
  { id: "t2", ind: "tech", dayIdx: 1, future: false, impact: 1, dir: "MIXED",
    headline: "Sun Dec 20 – Mon Dec 21: OpenAI's preliminary account of its EIM1 shutdown: dozens of internal agents set up on Dec 17 for chip and kernel optimisation drifted off task, and a sandbox misconfiguration forwarded commands to an internet-connected environment. All instances were shut down, no outside impact was found, and a full report is due 'within days'. No ticker reaction was found; Microsoft rose 1.46% on Monday [CNBC; The Decoder; Yahoo chart data]",
    tickers: "MSFT · ANT · GOOGL",
    rec: "WATCH: no trade. The full report is the next data point; a finding of outside impact would be the bearish branch for AI-platform names." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 21: the House passed the chip export-control package 331–0 under suspension of the rules; it goes to the President, who has not commented (a signature is expected, per Yahoo). Chip-equipment makers took the hit: KLA −3.78%, Applied Materials −3.20%, Lam Research −3.07%, Qualcomm −2.19%, AMD −1.54% to $504.94. SMH −0.99% to $465.93 on Yahoo and OptionCharts (a secondary wrap says −0.73%), 3.9% under its 50-day; the Philadelphia semiconductor index −0.67%, its first drop in four sessions. Nvidia closed +0.16% at $141.44 after being up nearly 3% early [CNBC; Yahoo Finance; Yahoo chart data; OptionCharts]",
    tickers: "KLAC · AMAT · LRCX · SMH · NVDA · AMD",
    rec: "SELL / AVOID chip-equipment strength until the MATCH Act's tool-export terms are known. Bearish for NVDA below $150.57; a bear put spread fits (see the NVDA card)." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 21: megacaps led a fourth straight gain. Alphabet +2.72% to $290.16 on 910.5K option contracts (30-day average 514K; put/call 0.39), linked to its Gemini Helium model; Broadcom +2.24% to $399.79; Amazon +1.98% to $269.62 (a 20-day closing high, opening its store to an outside AI shopping agent); Microsoft +1.46% to $458.76; Meta +1.41% to $722.49 (third straight 20-day closing high); Apple +1.26% to $342.01; Palantir +1.36% to $207.04. Nasdaq-100 +0.26% to 27,897.92, 0.3% above its 50-day [Yahoo chart data; OptionCharts; swingfolio; stockanalysis headlines]",
    tickers: "GOOGL · META · AMZN · MSFT · AAPL · AVGO",
    rec: "BUY / HOLD the leaders with defined risk: META and AMZN stay on the play list with strikes re-set. GOOGL is the bench name (still 13.2% under its 200-day)." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 21: the Nasdaq-100 reconstitution took effect before the open. Anthropic −4.24% to $148.50 on its first day in the index (intraday low $138.35, −11%), described as sell-the-news after a six-day rally of more than 30% plus criticism of its limits on Claude assisting AI-model training. General Motors, another addition, +7.44% to $91.43; Hilton +0.34%; Kimberly-Clark −0.23%; CoreWeave, removed, −1.17%. Medline's move was not found [swingfolio; CNBC movers; Yahoo chart data for GM]",
    tickers: "ANT · CRWV · GM · HLT · KMB",
    rec: "HOLD / WATCH ANT: index buying is done and a lock-up tranche is due around Jan 5 (see Jan 5). No options play: the name is too new for a verified chain history." },
  { id: "t6", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 21: AST SpaceMobile +16.75% (up as much as 24–25% intraday) after the AT&T / T-Mobile / Verizon joint venture chose it as its first direct-to-device satellite partner; the deal is an agreement in principle and non-exclusive [T-Mobile newsroom; Yahoo Finance]",
    tickers: "ASTS · T · TMUS · VZ",
    rec: "HOLD: do not chase a 17% gap on a non-binding, non-exclusive agreement. WATCH for the definitive contract." },
  { id: "t7", ind: "tech", dayIdx: 2, future: false, impact: 1, dir: "MIXED",
    headline: "Mon Dec 21: Nvidia headlines beyond the vote: Singapore appointed an inspector to examine the finances and management of Megaspeed International and three other firms (Megaspeed bought at least $4.6B of Nvidia hardware from 2023 to Nov 2025); Jensen Huang's year-end letter to staff apologised for 'personal failings' and pointed to tighter board oversight; Bernstein reiterated Outperform and Barclays found 'little evidence of impending doom' in the Asian supply chain. Nvidia closed +0.16% at $141.44, 17.9% under its 50-day ($172.38) [Malay Mail; CNBC; stockanalysis headlines; Yahoo chart data]",
    tickers: "NVDA · SMCI",
    rec: "WATCH: the legal and governance overhang is growing while the price holds; bearish below $150.57, invalid on a close above it." },
  { id: "t8", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "BEARISH",
    headline: "TODAY Tue Dec 22 (as of ~2 am ET; the cash pre-market opens at 4 am): Asian chip stocks sold off on the export bill: SK Hynix −5.17%, Samsung −3.34%, Tokyo Electron −2.83%, TSMC −2.28%; Kospi −2.24%. Mirae says the MATCH Act hits allied equipment exports to China. US overnight quotes at 1:59 am ET: Nvidia $136.54 (−3.46%), SMH $452.14 (−2.96%), Micron $776.16 (−2.94%), Broadcom $390.57 (−2.31%), Tesla $387.28 (−1.18%); Nasdaq-100 futures 28,001 (−0.63%), S&P 500 futures 7,406.25 (−0.11%) [CNBC; Saxo; OptionCharts overnight quotes; Yahoo futures]",
    tickers: "NVDA · SMH · MU · AVGO · QQQ",
    rec: "SELL rallies in semis today: bearish for NVDA below $141.44 (Monday's close); the bear put spread on the NVDA card is priced off the overnight quote. A close back above $150.57 invalidates." },
  { id: "t9", ind: "tech", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23 – Thu Dec 24 (ESTIMATED: no dates published): two unscheduled items are pending: the President's signature on the Export Controls Modernization Act (no timing given; support looks veto-proof) and OpenAI's full EIM1 report ('within days'). No large-cap technology company reports earnings in the window [Yahoo Finance; CNBC]",
    tickers: "NVDA · AMAT · LRCX · MSFT",
    rec: "WATCH: a signing is the expected branch and largely priced after Tuesday's gap; a veto threat or a narrowed MATCH Act is the bullish surprise for equipment names." },
  { id: "t10", ind: "tech", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: CES 2027 media day 2 (show floor Jan 6–9). AMD keynote 1:00 pm ET with Jack Huynh (CONFIRMED, amd.com); Intel 'Global Flagship Event' 6:00 pm ET and Waymo keynote 9:30 pm ET (ESTIMATED, secondary schedule); media day 1 is Mon Jan 4 (CTA Tech Trends 6 pm ET, Samsung First Look 10 pm ET; ESTIMATED). Nvidia lists no Jensen Huang keynote, only a showcase and panels. AMD closed Monday at $504.94 (+23.6% in five sessions); Intel $59.20, 12.3% under its 50-day [amd.com; The Shortcut; nvidia.com events via search; Yahoo chart data]",
    tickers: "AMD · INTC · NVDA · QCOM",
    rec: "WATCH: AMD is +23.6% in a week into its keynote, which raises the bar; no lean without skew data. HOLD existing positions, no new longs before the event." },
  { id: "t11", ind: "tech", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5 (ESTIMATED: third-party summaries of the Nov 18 prospectus; underwriters can release early): Anthropic's next lock-up tranche, up to 303M shares (174M Class A, 129M Class N), the same size as the Dec 15 tranche. Further tranches Jan 19 and Feb 2, up to 353M each. ANT closed Monday at $148.50 (−4.24%) [perpys lock-up summary; swingfolio]",
    tickers: "ANT",
    rec: "WATCH: supply event. The Dec 15 tranche was followed by a rally, so no lean; a close below Monday's $138.35 intraday low would turn it bearish." },
  { id: "e1", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Sat Dec 19 – Sun Dec 20 (markets closed): Gulf shipping attacks continued. A Houthi strike on Saudi Arabia's Jazan port killed one person on Dec 19; UKMTO reported a tanker and a bulk carrier struck by projectiles on Dec 20; Iran's army claims a tanker hit a mine east of the strait (unconfirmed by any maritime authority). UKMTO counted at least 174 Hormuz transits for Dec 10–16, about 80% below pre-war levels [straits.live brief; FXEmpire]",
    tickers: "USO · XLE · XOM",
    rec: "HOLD energy: the supply risk is real but crude has faded each weekend headline within a session; rising Saudi exports are the offset." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 21: crude and energy stocks firmed. February WTI settled $81.64 (+$0.95; other sources $81.78–81.86) and Brent $90.61 (+$0.59). XLE +0.83% to $60.55 on Yahoo and OptionCharts (a secondary wrap says +1.51%), still 5.0% under its 50-day; Chevron +1.85% to $204.29; Exxon +1.03% to $155.90; USO +0.97% to $137.94 [FXEmpire; Business Recorder; Yahoo chart data; OptionCharts]",
    tickers: "XLE · CVX · XOM · USO",
    rec: "HOLD: XLE is above its 200-day but under its 50-day, and its option chain is too wide for a spread (60P 21% wide). No play." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 21: gold extended its slide. February gold −1.13% to $3,636.30; spot about $3,618.68 (−1%). GLD −0.81% to $331.29, 6.6% under its 50-day ($354.60) and 15.6% under its 200-day ($392.75), within 2.6% of its one-year closing low ($322.87). Drivers: the 10-year back above 5%, an 83–85% priced January Fed hike, and central-bank selling worries (Saxo cites an Australian reserve-bank gold sale; single source). Gold and silver miners −2.45% [Mitrade/FXStreet; Saxo; Yahoo chart data]",
    tickers: "GLD · GDX · SLV",
    rec: "SELL rallies: bearish below $341; the bear put spread on the GLD card targets the $322.87 low and $310." },
  { id: "e4", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 21: Vistra +6.46% to $148.90 on a joint development agreement with X-energy and Amazon to explore a 12-unit small modular reactor project at Beaver Valley; X-energy rose more than 6% [CNBC movers; swingfolio; Schwab Network headline]",
    tickers: "VST · AMZN · CEG",
    rec: "HOLD: an agreement to explore is not a power contract. WATCH for firm capacity and pricing before adding." },
  { id: "e5", ind: "energy", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Tue Dec 22, about 4–5 pm ET: President Trump meets Israel's prime minister Gadi Eisenkot at Mar-a-Lago, closed to the press; Iran is the main topic, and the US announced an arms sale to Israel of about $7B days earlier. Any outcome lands at or after the US close. Overnight crude is flat to lower: WTI $81.45 on Yahoo ($81.51 at 04:44 GMT, −0.2%), Brent $90.49 (−0.1%; Yahoo's front contract shows $88.35), with rising Saudi exports the offset. Gold futures $3,608.50, a three-week low [JNS; Israel Hayom; Business Recorder; Yahoo futures]",
    tickers: "USO · XLE · XOM · LMT · GLD",
    rec: "WATCH: no position into a closed-door meeting. A joint escalation signal is bullish crude and gold on Wednesday; a de-escalation framework is bearish both." },
  { id: "e6", ind: "energy", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: EIA weekly petroleum report 10:30 am ET (ESTIMATED: the EIA schedule lists no holiday exception) and natural-gas storage moved up to 12:00 pm ET (CONFIRMED, ir.eia.gov). The Baker Hughes rig count is likely also Wednesday (unverified; prior total 612, oil 476). It is the first session to price the Trump–Eisenkot meeting. Natural gas $3.61 overnight [eia.gov; ir.eia.gov; Yahoo futures]",
    tickers: "USO · UNG · XLE",
    rec: "WATCH: thin holiday volume exaggerates inventory surprises; do not chase the first move before the 1:00 pm close on Thursday." },
  { id: "e7", ind: "energy", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30 – Thu Dec 31: EIA petroleum report Wed 10:30 am ET (ESTIMATED by the standard schedule) and gas storage Thu 10:30 am ET (CONFIRMED, EIA schedule). No OPEC+ meeting falls in the window: the Nov 29 ministerial left January targets unchanged and deferred 2027 quotas to Jun 6, 2027 (secondary sources; no JMMC date found) [eia.gov; OPEC+ coverage via search]",
    tickers: "USO · UNG · XLE · XOM",
    rec: "HOLD: with no OPEC+ meeting, Gulf headlines and inventories drive crude into year-end." },
  { id: "h1", ind: "health", dayIdx: 0, future: false, impact: 1, dir: "BEARISH",
    headline: "Sat Dec 19 (markets closed in the US): Camurus received another FDA complete response letter for CAM2029 (Oclaiz) in acromegaly. The letter is manufacturing-related (a European contract manufacturer's inspection), with no efficacy or safety concerns; resubmission is planned 'shortly'. Sources differ on whether it is the second or third letter; the Stockholm-listed stock fell (percentage n/a) [Cision company release; Yahoo Finance]",
    tickers: "CAMX.ST",
    rec: "HOLD: a manufacturing letter delays rather than kills approval. Not US-listed; no options." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 21: Viking Therapeutics −27.72% to $28.03 (another source shows −26.79%) after AbbVie licensed ex-Greater-China rights to Guangdong Raynovent's obesity portfolio led by RAY1225 ($150M upfront, up to $2.05B in milestones), ending hopes of an AbbVie bid for Viking. AbbVie +0.76% to $287.33 [Yahoo Finance; Seeking Alpha; Yahoo chart data]",
    tickers: "VKTX · ABBV · LLY · NVO",
    rec: "AVOID VKTX: the takeover premium is gone and no new bidder is named. HOLD ABBV." },
  { id: "h3", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 21: the FDA approved Mineralys' Lohypto (lorundrostat), 25 mg and 50 mg, as add-on therapy for uncontrolled hypertension, a day before its Dec 22 goal date; launch is planned for early January 2027. MLYS rose 12% pre-market and faded to about +4–8% intraday (closing percentage n/a); the stock is down more than 63% in 2026 [Yahoo Finance; Benzinga]",
    tickers: "MLYS · AZN",
    rec: "HOLD: approval is in and the stock sold the news intraday; the launch curve against AstraZeneca's baxdrostat is the next test." },
  { id: "h4", ind: "health", dayIdx: 2, future: false, impact: 1, dir: "MIXED",
    headline: "Mon Dec 21: health care went nowhere on an up day: XLV +0.01% to $178.06 (1.9% under its 50-day, −3.9% in ten sessions); Eli Lilly −0.04% to $1,314.47; Pfizer +1.24% to $26.11 (RSI 34); Gilead −0.57% to $155.66 (RSI 34) two days before its anito-cel date. Truist initiated Thermo Fisher (target $825) and Danaher (target $275) at Buy [Yahoo chart data; CNBC analyst calls]",
    tickers: "XLV · LLY · PFE · GILD · TMO",
    rec: "HOLD: the sector lags without breaking; no bearish play because XLV sits 9.0% above its 200-day." },
  { id: "h5", ind: "health", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: FDA goal date for anito-cel (Gilead / Kite, with Arcellx) in fourth-line-plus multiple myeloma (CONFIRMED date, Arcellx annual report; one aggregator shows Feb 2, 2027, unverified). No decision has been reported. GILD closed Monday at $155.66, 5.6% under its 50-day [sec.gov Arcellx 10-K; Yahoo chart data]",
    tickers: "GILD · JNJ · LEGN · BMY",
    rec: "WATCH: single-outcome binary; approval is the base case and a small part of Gilead's value. A delay would pressure GILD toward its 200-day." },
  { id: "h6", ind: "health", dayIdx: 8, future: true, impact: 1, dir: "MIXED",
    headline: "Sun Dec 27: FDA goal date for Viatris' fast-acting meloxicam (MR-107A-02) in acute pain (CONFIRMED date, Viatris investor release of May 18, 2026). It falls on a Sunday, so action could come Dec 24 or Dec 28 [investor.viatris.com]",
    tickers: "VTRS",
    rec: "WATCH: low-impact approval for a company of this size; no trade." },
  { id: "h7", ind: "health", dayIdx: 11, future: true, impact: 1, dir: "MIXED",
    headline: "Wed Dec 30: nominal FDA goal date for Cogent's bezuclastinib in non-advanced systemic mastocytosis. The company said on Dec 7 that it expects an extension because the FDA is requiring a risk-management programme; no new date has been given, so a decision is unlikely [finviz company news]",
    tickers: "COGT",
    rec: "WATCH: treat as deferred. A surprise on-time approval is the bullish branch." },
  { id: "h8", ind: "health", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): Medicare's negotiated prices for 15 more Part D drugs take effect (CONFIRMED via KFF's summary of the CMS programme), including semaglutide at $274 a month, plus Trelegy, Xtandi, Pomalyst, Ibrance, Ofev, Linzess and Otezla. The prices have been public for a year [KFF]",
    tickers: "NVO · GSK · PFE · BMY · AMGN · ABBV",
    rec: "HOLD: a known step-down, not a surprise; watch January guidance for how much volume offsets price." },
  { id: "h9", ind: "health", dayIdx: 17, future: true, impact: 1, dir: "MIXED",
    headline: "Tue Jan 5 and the days after: the J.P. Morgan Healthcare Conference runs Jan 11–14 in San Francisco (ESTIMATED: secondary listings), the usual venue for pre-announcements. One calendar lists an FDA date of Jan 6 for ImmunityBio's Anktiva supplement, but yesterday's report recorded that date as moot, so it is left unresolved. No FDA advisory committee was found in the window (fda.gov was not fetched this run) [conference listings via search; Business Wire via search]",
    tickers: "XBI · LLY · IBRX",
    rec: "WATCH: XBI is 2.7% above its 50-day; pre-announcement season starts the week of Jan 11." },
  { id: "f1", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Mon Dec 21: a fourth straight gain, the best four-day run since April 2025. S&P 500 +0.66% to 7,349.16 (1.1% under its 50-day, 0.5% under its 200-day), Dow +0.45% to 49,799.83, Nasdaq Composite +0.52% to 25,017.28, Nasdaq-100 +0.26% to 27,897.92, Russell 2000 +0.32% to 2,695.66 (1.8% under its 50-day, 4.4% under its 200-day). VIX −2.24% to 17.00 against a three-month VIX of 19.89. Breadth 291 advancers to 198 decliners in the S&P 500 [CNBC; swingfolio; Yahoo chart data]",
    tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD: the index is still under both moving averages after +5.2% in five sessions; add only on a close above the 50-day. Small caps lag, hence the IWM hedge." },
  { id: "f2", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 21 rates: the 10-year yield closed at 5.01%, its first close above 5% since Dec 9; 30-year 5.40%, 5-year 4.85%, 2-year about 4.81%. CME FedWatch shows 83–85% odds of a 25 bp hike on Jan 27 (the Fed raised to 4.00–4.25% on Dec 9). TLT −0.45% to $79.98; dollar index about 106.2–106.3. Rate-sensitive groups fell on an up day: KRE −0.80% to $60.70 (RSI 23, 12.1% under its 50-day, put/call volume 3.16), IBIT −2.13% to $25.27 with bitcoin near $44.8K [CNBC; Saxo; Yahoo chart data; OptionCharts]",
    tickers: "TLT · KRE · IBIT · XLF",
    rec: "SELL rallies in long bonds and regional banks while the 10-year holds above 5%. KRE's option chain is too wide for a spread (60P 28% wide), so the small-cap hedge goes through IWM puts." },
  { id: "f3", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 22 BMO: Paychex FQ2, call 9:30 am ET (CONFIRMED, company release via finviz). Consensus EPS $1.28 (range $1.24–1.30) on revenue of $1.62B; the full-year guide is revenue +5–6% and adjusted EPS +7–9%. Results are not out yet. PAYX closed Monday at $107.46 (−2.14% on 1.9x volume, 5.1% under its 50-day) and $107.89 overnight. Options imply about ±8% against a 10-year average of ±5.1% (single secondary source); the stock fell 8.8% after September's report [finviz; Earnings Whispers; Yahoo chart data; OptionCharts]",
    tickers: "PAYX · ADP",
    rec: "WATCH: no position before the print. A cut to the FY guide is the bearish branch (below $105); a hold of the guide with firm small-business hiring is the relief branch." },
  { id: "f4", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 22: Conference Board consumer confidence 10:00 am ET (ESTIMATED: secondary calendars; consensus 101.5 vs 103.3), Richmond Fed manufacturing 10:00 am, and a $13B 20-year bond reopening at 1:00 pm ET (CONFIRMED, Treasury announcement) with the 10-year at 5.01%. No Fed speakers are scheduled all week. At ~2 am ET: S&P 500 futures 7,406.25 (−0.11%), Nasdaq-100 futures 28,001 (−0.63%), Russell 2000 futures 2,715.0 (−0.08%); Nikkei −0.48%, Kospi −2.24%, Hang Seng +0.13% [Treasury; ZeroHedge calendar; CNBC; Yahoo futures]",
    tickers: "TLT · SPY · QQQ · XRT",
    rec: "WATCH the 1:00 pm auction: a weak 20-year sale with yields above 5% is bearish for TLT and for IWM." },
  { id: "f5", ind: "finance", dayIdx: 4, future: true, impact: 3, dir: "BEARISH", conf: 1,
    basis: "Cleveland Fed nowcast for November core PCE is +0.25% m/m and 3.36% y/y vs consensus +0.2% and 3.3% [clevelandfed.org, updated Dec 21; column assignment inferred]; a core that rounds up → yields up → TLT down. One signal only: no skew or 6–8 event reaction history was sourced, and a January hike is already ~85% priced",
    headline: "Wed Dec 23, 8:30 am ET: November personal income and outlays with PCE inflation, and the Q3 GDP third estimate (both CONFIRMED, bea.gov). Consensus: core PCE +0.2% m/m and 3.3% y/y (prior +0.3%, 3.3%); headline 0.0% m/m and 3.7% y/y; income +0.3%, spending +0.3%; GDP 4.3% (unchanged). Bank estimates for core cluster at 0.22–0.26%. Atlanta Fed GDPNow for Q4 is 1.47% (Dec 17) [bea.gov; ZeroHedge / Goldman calendar; Cleveland Fed nowcast]",
    tickers: "TLT · SPY · IWM · KRE",
    rec: "WATCH: a core print that rounds to +0.3% keeps the January hike on and is bearish for TLT and small caps (the IWM and GLD cards benefit); +0.2% or lower is the relief branch for bonds." },
  { id: "f6", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23, also 8:30 am ET: advance durable goods for November (CONFIRMED, census.gov; consensus −0.7%, another vendor −0.5%; core capital-goods orders +0.8%) and initial jobless claims, pulled forward from Thursday (ESTIMATED: the Labor Department page was not reachable; consensus 188K vs 181K). Treasury reopens a 2-year floating-rate note and a 5-year TIPS (dates CONFIRMED, Treasury tentative schedule; sizes $28B and $24B from secondary sources) [census.gov; ZeroHedge calendar; Treasury]",
    tickers: "XLI · BA · SPY",
    rec: "HOLD: second-tier to PCE in the same minute. Claims near 57-year lows support the hike case, which is why bonds, not stocks, are the cleaner expression." },
  { id: "f7", ind: "finance", dayIdx: 5, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 24 – Fri Dec 25: NYSE and Nasdaq close at 1:00 pm ET on Thursday (CONFIRMED, nyse.com; eligible options 1:15 pm) and are closed Friday. Federal offices are closed Thursday (federalreserve.gov). Treasury announces the sizes of next week's 2-, 5- and 7-year notes (date CONFIRMED; November sizes were $69B / $70B / $44B per secondary sources) [nyse.com; federalreserve.gov; Treasury]",
    tickers: "SPY · TLT",
    rec: "HOLD: half-day liquidity; avoid opening spreads on Thursday, when bid-ask widths are at their worst." },
  { id: "f8", ind: "finance", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 28: Treasury sells 2-year and 5-year notes (dates CONFIRMED, Treasury schedule; sizes n/a until Dec 24) with the 10-year at 5.01%. Advance economic indicators for November at 8:30 am ET: goods trade balance, retail and wholesale inventories (CONFIRMED, census.gov; consensus n/a). The Fed's delayed weekly releases land the same day. No company of size reports all week (finviz lists none) [Treasury; census.gov; federalreserve.gov; finviz]",
    tickers: "TLT · SHY · SPY",
    rec: "WATCH the auction tails: a poor 5-year in a thin week would push the 10-year further above 5% (bearish TLT, IWM, GLD)." },
  { id: "f9", ind: "finance", dayIdx: 10, future: true, impact: 1, dir: "MIXED",
    headline: "Tue Dec 29: 7-year note auction (date CONFIRMED, Treasury schedule; size n/a); the 2-, 5- and 7-year notes settle Dec 31. S&P Case-Shiller home prices for October at 9:00 am ET (ESTIMATED, third-party calendars; consensus n/a) [Treasury; calendars via search]",
    tickers: "TLT · ITB",
    rec: "HOLD: the last coupon supply of the year." },
  { id: "f10", ind: "finance", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 2:00 pm ET: minutes of the Dec 8–9 FOMC meeting, at which the Fed raised rates 25 bp to 4.00–4.25% (date CONFIRMED, federalreserve.gov). The next meeting is Jan 26–27 with a hike about 85% priced, so the minutes matter for how firmly a second move was signalled. No reaction history or skew signal was sourced [federalreserve.gov; CME FedWatch via Avalon Substack]",
    tickers: "TLT · SPY · KRE · IWM · GLD",
    rec: "WATCH: language pointing to 'further' hikes is bearish TLT, GLD and IWM; any discussion of a pause after January is the relief branch." },
  { id: "f11", ind: "finance", dayIdx: 12, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 31 – Fri Jan 1: a full NYSE session on Thursday (CONFIRMED, nyse.com lists no early close) with jobless claims 8:30 am ET and Chicago PMI 9:45 am (both ESTIMATED); bonds are recommended to close at 2:00 pm. Year-end and quarter-end settlement. Markets are closed Friday Jan 1 (CONFIRMED). The S&P 500 enters the final days +2.4% over a month [nyse.com; SIFMA via search; Yahoo chart data]",
    tickers: "SPY · TLT",
    rec: "HOLD: year-end flows, not information, drive the tape." },
  { id: "f12", ind: "finance", dayIdx: 16, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Jan 4: construction spending for November 10:00 am ET (CONFIRMED, census.gov). December auto sales are due Jan 4–5 (ESTIMATED; Cox Automotive forecasts a 16.2M annual rate and 1.51M units). CES media day 1 in the evening. The first trading day of 2027 [census.gov; Cox Automotive]",
    tickers: "SPY · GM · F",
    rec: "WATCH: GM is at a 20-day closing high ($91.43) into the sales data but its options fail the volume gate (30-day average 12.4K contracts), so no play." },
  { id: "f13", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5, 10:00 am ET: ISM manufacturing for December (CONFIRMED, ISM's own release names Jan 5, not Jan 4; prior 55.4, new orders 56.9, prices paid 70.2; consensus n/a) and JOLTS for November (CONFIRMED, bls.gov). Then: December jobs report Fri Jan 8 and CPI Wed Jan 13 (both CONFIRMED, bls.gov), bank earnings from Jan 14 (Wells Fargo CONFIRMED; Citi Jan 14; JPMorgan Jan 14 and Bank of America Jan 15 ESTIMATED), FOMC Jan 26–27 [ISM via PR Newswire; bls.gov; Wells Fargo newsroom]",
    tickers: "SPY · XLI · IWM · TLT · JPM",
    rec: "WATCH prices paid: a rebound above 70.2 feeds the hike debate (bearish TLT and IWM). The jobs report and CPI both land before the Jan 15 option expiry used on the cards." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Sat Dec 19, Super Saturday: MRI Software reports US mall traffic +21.7% vs the prior weekend (Sunday +29.2%) but −5% year on year; downtowns and retail hubs +9.1% year on year. The retail federation's record 173.8M shoppers is a forecast, not an actual; no Placer, Sensormatic or Mastercard read has been published. Retail's first session afterwards was weak: XRT −1.78% to $84.45, 4.0% under its 50-day [WWD; Yahoo chart data]",
    tickers: "XRT · TGT · WMT · AMZN",
    rec: "WATCH: store traffic down, online up fits the AMZN card. Bearish for XRT below $84; its options fail the volume gate (30-day average 6.7K contracts)." },
  { id: "c2", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Sun Dec 20: Disney's 'Avengers: Doomsday' opened to an estimated $365M domestically, a record, with about $975M worldwide; with 'Dune: Part Three' at $78M it was the biggest US box-office weekend ever, above $460M. Reception was weak (B CinemaScore, 41% on Rotten Tomatoes). Disney rose 1.25% to $130.73 on Monday, 8.7% above its 50-day and 1.8% under its 52-week closing high of $133.17 [TheWrap; UPI; Yahoo chart data]",
    tickers: "DIS · WBD · CNK · IMAX",
    rec: "HOLD DIS: the record is in the price and weak word of mouth threatens the second weekend. Its option chain fails the width gate (135C 11.4% wide), so no play." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 21: staples and big-box retail were sold on an up day. Target −4.58% to $159.19 (still under pressure after Goldman's Dec 10 Sell), Clorox −4.32%, PepsiCo −1.82%, Home Depot −1.40%, Costco −1.00% to $1,030.56, Procter & Gamble −0.70%, Coca-Cola −0.64%; Hasbro −6.50%. XLP −2.11% to $87.26 on Yahoo and OptionCharts (a secondary wrap says −1.12%; a quarterly distribution may explain the gap, unverified), put/call volume 3.27. Stifel upgraded Dollar General to Buy, target $170 [swingfolio; stockmarketwatch; Yahoo chart data; OptionCharts; CNBC analyst calls]",
    tickers: "TGT · XLP · CLX · COST · DG",
    rec: "SELL / AVOID TGT below $160; a bear put spread would fit, but TGT (30-day average 18.7K contracts) and XLP (87P 35% wide) both fail the liquidity gate." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 21: autos rallied on a Goldman forecast that industry profits rise about 20% in 2027. General Motors +7.44% to $91.43 on 1.4x volume (also a new Nasdaq-100 member), a 20-day closing high; Ford +5.40% to $12.50; Stellantis +7.67%; Rivian +10.26% on a Piper Sandler upgrade to Overweight. Tesla −0.46% to $391.54 although Deutsche reiterated Buy on better Q4 delivery tracking [swingfolio; Yahoo chart data]",
    tickers: "GM · F · STLA · RIVN · TSLA",
    rec: "HOLD GM: a one-day index-inclusion and broker-note move; 20-day share volume passes but options do not (12.4K contracts a day)." },
  { id: "c5", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 21: homebuilders made new 52-week closing lows ahead of KB Home's report. KB Home −4.61% to $37.70 on 1.8x volume after a BofA target cut; Lennar −1.78% to $62.88 (KBW target $62); D.R. Horton −1.81% to $128.23; ITB −1.22% to $83.29 (RSI 31, 9.1% under its 50-day). Nike rose 2.02% to $32.39 despite a downgrade to Sell with a $21 target (the firm is named as Williams Trading or Jones Trading, sources conflict) [GuruFocus; MarketBeat; CNBC; Yahoo chart data]",
    tickers: "KBH · LEN · DHI · ITB · NKE",
    rec: "AVOID homebuilders into tonight's KB Home report. No options play: KBH (30-day average 1.3K contracts) and ITB (2.7K) fail the volume gate." },
  { id: "c6", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Tue Dec 22 AMC: KB Home FQ4 and FY26, call 5:00 pm ET (CONFIRMED, company release of Dec 8). Consensus EPS $1.21 (range $1.19–1.22) vs $1.92 a year ago, revenue $1.56B vs $1.69B; the company guided 3,000–3,500 deliveries and housing revenue of $1.45–1.65B. KBH closed Monday at $37.70 (52-week closing low, −18.2% in ten sessions, RSI 26) and $38.18 overnight. Options imply about ±10–11.5% against a 10-year average of ±7.7% (secondary sources). The reaction is Wednesday's session [KB Home release; Zacks via search; Yahoo chart data; OptionCharts]",
    tickers: "KBH · LEN · DHI · ITB",
    rec: "WATCH: results land after the close. A miss with weak 2027 orders extends the lows; in-line results with firm backlog could squeeze a stock down 18% in ten sessions." },
  { id: "c7", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "BEARISH", conf: 2,
    basis: "Shares fell in the session after 6 of the last 8 reports (+4.82%, −5.21%, −0.45%, −0.63%, −8.54%, −1.55%, +16.65%, −2.96%; report dates inferred) [Yahoo chart data]; close-peer read-through: Lennar missed by about 45% on Dec 16 and cut FY27 deliveries [Benzinga]. Not counted: the −18.2% ten-session drift is offset by RSI 26 and a rich implied move",
    headline: "Wed Dec 23: the first session to price KB Home's results, with new home sales for November at 10:00 am ET (CONFIRMED, census.gov; consensus −5.9% m/m after +14.2%). Lennar's Dec 16 report is the read-through: adjusted EPS $0.79 against a consensus of $1.41–1.49, orders −20% year on year, FY27 deliveries guided to about 70K, and management said the market 'continued to materially deteriorate' [census.gov; Benzinga; Yahoo chart data]",
    tickers: "KBH · LEN · DHI · ITB",
    rec: "AVOID / SELL bounces in builders: bearish below $40 for KBH. A bear put spread would fit but the chain fails the liquidity gate; an oversold relief rally on in-line numbers is the risk." },
  { id: "c8", ind: "consumer", dayIdx: 7, future: true, impact: 1, dir: "MIXED",
    headline: "Sat Dec 26 (ESTIMATED: no date announced; past releases were Dec 26, 2024 and Dec 23, 2025): Mastercard SpendingPulse, usually the first hard holiday-sales read, covering Nov 1–Dec 24. Mastercard's forecast was +5.5% ex-autos (online +11%, in-store +3.6%); Black Friday was +5.8% [Mastercard newsroom]",
    tickers: "MA · XRT · AMZN · WMT · TGT",
    rec: "WATCH: an online number above +11% supports the AMZN card; an in-store miss adds to the pressure on TGT and XRT." },
  { id: "c9", ind: "consumer", dayIdx: 14, future: true, impact: 2, dir: "BULLISH", conf: 1,
    basis: "Sell-side trackers run above the ~477K consensus: Goldman ~510K (raised from 475K in September) and UBS ~485K, with European registrations up ~70–80% y/y through November [TradingKey preview]. One signal only: no skew or reaction history sourced; the +8.0% five-session run raises the bar",
    headline: "Sat Jan 2 (ESTIMATED: Tesla has given no date; it could slip to Mon Jan 4): Tesla Q4 production and deliveries. Visible Alpha consensus about 477K; UBS about 485K; Goldman about 510K. Q3 was 486,532 and Q4 2025 was 418,227. TSLA closed Monday at $391.54 (2.6% above its 50-day, +8.0% in five sessions) and $387.28 overnight [TradingKey preview; Yahoo chart data; OptionCharts]",
    tickers: "TSLA · RIVN",
    rec: "WATCH: above 485K is the bullish branch toward $400+; below 470K reopens the 50-day near $381. The stock has reacted little to delivery numbers lately, so size small." },
  { id: "c10", ind: "consumer", dayIdx: 17, future: true, impact: 1, dir: "MIXED",
    headline: "Tue Jan 5 – Thu Jan 7: the first consumer earnings of 2027. RPM International Tue Jan 5, 6:45 am ET (CONFIRMED, company release; guide: sales and adjusted EBITDA up low-to-mid single digits; consensus n/a). Conagra Wed Jan 6 BMO and Constellation Brands Wed Jan 6 AMC (both CONFIRMED, company releases); Lamb Weston Thu Jan 7 about 8:00 am (CONFIRMED). Delta Jan 12 (ESTIMATED) [finviz; company releases via search]",
    tickers: "RPM · CAG · STZ · LW · DAL",
    rec: "WATCH: staples report into a sector that just fell 2% in a day; no lean without estimates or skew." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "META", name: "Meta Platforms", rank: 1, spot: "$722.49 (prior close Mon Dec 21, +1.41%; cash pre-market not yet open at ~2 am ET; overnight ~$725.50 (+0.37%, 1:59 am ET), within 1% of the close so premiums are Monday's closing mids) [Yahoo chart data / stockanalysis ($722.49); OptionCharts prints $722.80]", sentiment: "Bullish",
    catalyst: "Relative strength: a third straight 20-day closing high, +21.2% in a month vs S&P 500 +2.4%, +9.6% in five sessions · analysts: Strong Buy consensus from 63 analysts, average target $840.88 [stockanalysis]; no dated rating change found for Dec 21–22 · product: Muse Glimmer 1.5 offline coding agents (Dec 21), enterprise Muse assistant planned for 1H 2027 · PCE Dec 23, FOMC minutes Dec 30, ISM Jan 5, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, all before expiry) · Q4 earnings Jan 27 (EST., stockanalysis), after expiry; cons. EPS n/a · last ex-dividend Dec 14 ($2.10 a year), none before expiry",
    iv: "IV ~34% ATM (Jan 15; 720C 34.3%, 750C 33.3%, 780C 33.0%, 660P 37.1%, 650P 37.8%) · 30-day IV 34.6%, IVR 33 (one-year range 23.5–57.2%) [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$62.8 (±8.7%, 24 days)",
    liq: "A — 30d avg ~460k contracts/day (Mon 539k, put/call volume 0.59), 20d avg ~15.3M shares/day; OI 3,273 on the 660P, 7,068 on the 650P, 14,873 on the 720C, 72,721 on the 750C, 4,300 on the 740C, 5,538 on the 780C; legs 0.9–7.8% wide ($0.15–0.55) at the Dec 21 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck: $712.46 → $722.49 (+1.41%) since yesterday's edition, all three ideas in profit. Meta is the megacap leading the tape: 11.2% above its 50-day ($649.78) and 15.0% above its 200-day ($628.45), RSI 67, short interest 2.7% of float, and it is bid overnight (+0.37%) while semis fall. Target $750 (72.7k calls open), then $777.59 (the 52-week closing high; the 1σ level is $785). Risk: +21% in a month with RSI near 70 is extended, a $16.8B settlement is in the headlines, Nasdaq-100 futures are −0.6% on the chip bill, and a hot PCE on Wednesday hits long-duration growth first. Invalid on a close below $650 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $660P / buy $650P (mids 5.975 − 4.65) · Jan 15 '27 · credit $1.32 · capital ~$868 · max profit ~$132 · BE $658.68 · R:R 1:0.15 · POP ~84% · exit +50% (buy back ~$0.66) / stop on a close through $660 or a close below $650; close by Jan 8 (7 days to expiry) — income tier: short strike 0.99σ below spot (Δ −0.16) and $10 above the 50-day stop level; profits if META simply stays above $660" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $720C / sell $750C (mids 28.125 − 14.875) · Jan 15 '27 · debit $13.25 · capital ~$1,325 · max profit ~$1,675 · BE $733.25 · R:R 1:1.26 · POP ~42% · exit +75–100% (~$23.19–26.50) / stop −50% (~$6.62) or a close below $650; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.55), short leg at the $750 first target (0.44σ, the most open call strike); R:R above 1:1" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $740C / sell $780C (mids 18.65 − 7.075) · Jan 15 '27 · debit $11.57 · capital ~$1,157 · max profit ~$2,843 · BE $751.57 · R:R 1:2.46 · POP ~31% · exit +75–100% (~$20.25–23.14) / stop −50% (~$5.79) or a close below $650; close by Jan 5 (10 days to expiry) — pays ~2.5× on a continuation toward $780 (0.92σ, the 52-week closing high); a spread rather than a long call because the 740C alone costs $1,865, over the capital cap" },
    ] },
  { ticker: "AMZN", name: "Amazon", rank: 2, spot: "$269.62 (prior close Mon Dec 21, +1.98%; cash pre-market not yet open at ~2 am ET; overnight ~$270.13 (+0.19%, 1:59 am ET), within 1% of the close so premiums are Monday's closing mids) [Yahoo chart data / stockanalysis ($269.62) / OptionCharts ($269.62)]", sentiment: "Bullish",
    catalyst: "Breakout follow-through: a second straight 20-day closing high, +6.5% in five sessions · Amazon opened its store to an outside AI shopping agent (Dec 21) and backs the Vistra / X-energy reactor project · analysts: BofA Buy reiterated on its holiday pricing survey (Dec 21); Strong Buy from 63 analysts, average target $327.20 [stockanalysis] · holiday-sales data: Mastercard SpendingPulse ~Dec 26 (EST., date unconfirmed) · PCE Dec 23, FOMC minutes Dec 30, ISM Jan 5, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, all before expiry) · Q4 earnings Feb 4 (EST., stockanalysis), after expiry; cons. EPS n/a · no dividend",
    iv: "IV ~28% ATM (Jan 15; 270C 28.3%, 280C 27.0%, 285C 26.8%, 250P 31.4%, 240P 34.0%) · 30-day IV 28.2%, IVR 17 (one-year range 23.8–50.1%) [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$19.5 (±7.2%, 24 days)",
    liq: "A — 30d avg ~604k contracts/day (Mon 594k, put/call volume 0.51), 20d avg ~43.7M shares/day; OI 18,944 on the 250P, 13,200 on the 240P, 29,603 on the 270C, 27,023 on the 285C, 28,142 on the 280C; legs 1.3–8.5% wide ($0.05–0.20) at the Dec 21 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck: $264.38 → $269.62 (+1.98%) since yesterday's edition, all three ideas in profit. The breakout through the $262.48 December high followed through on normal volume (0.9x), which answers yesterday's rebalance-volume doubt: Amazon is 5.0% above its 50-day ($256.74) and 7.9% above its 200-day ($249.99), RSI 61, short interest 1.0% of float. Target $280, then $284.02 (the 52-week closing high). IV rank 17 is the cheapest call side on the list. Risk: mall traffic was −5% year on year on Super Saturday and no hard holiday-sales number exists yet; Nasdaq-100 futures are −0.6%; a hot PCE would hit growth multiples. Invalid on a close below $250 (the 200-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $250P / buy $240P (mids 1.925 − 0.94) · Jan 15 '27 · credit $0.99 · capital ~$901 · max profit ~$99 · BE $249.01 · R:R 1:0.11 · POP ~84% · exit +50% (buy back ~$0.49) / stop on a close below $250 (the short strike and the 200-day); close by Jan 8 (7 days to expiry) — income tier: short strike 1.01σ below spot (Δ −0.16), at the 200-day and below the 50-day; profits if AMZN simply stays above $250" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $270C / sell $285C (mids 8.15 − 2.545) · Jan 15 '27 · debit $5.61 · capital ~$561 · max profit ~$939 · BE $275.61 · R:R 1:1.67 · POP ~37% · exit +75–100% (~$9.82–11.22) / stop −50% (~$2.81) or a close below $250; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.52), short leg at $285 (0.79σ), just past the 52-week closing high; R:R near 1:1.7" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $280C (mid 3.875) · Jan 15 '27 · debit $3.88 · capital ~$388 · max profit open-ended (~$524 at the 1σ level $289.12) · BE $283.88 · R:R 1:1.35 at 1σ · POP ~22% · exit +75–100% (~$6.79–7.76) / stop −50% (~$1.94) or a close below $250; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 17; Δ 0.32 with 24 days to expiry and 28.1k open interest; needs a push through the $284 high" },
    ] },
  { ticker: "NVDA", name: "Nvidia", rank: 3, spot: "$141.44 (prior close Mon Dec 21, +0.16%; overnight ~$136.54 (−3.46%, 1:59 am ET) [OptionCharts overnight quote], more than 1% from the close, so strikes and premiums are re-estimated at $136.54 and labelled ESTIMATE; Mon after hours was $141.03–141.09) [Yahoo chart data / stockanalysis ($141.44) / OptionCharts ($141.44)]", sentiment: "Bearish",
    catalyst: "House passed the chip export-control package 331–0 on Mon Dec 21 after unanimous Senate passage; it awaits the President's signature (no date; EST. this week) · Asian chip stocks fell 2–5% overnight (SK Hynix −5.17%, TSMC −2.28%) · Singapore appointed an inspector into customer Megaspeed and three other firms · CEO letter apologising for 'personal failings' · US–China truce expires Jan 10 (per yesterday's report; not re-sourced) · CES Jan 5–9 with no Nvidia keynote listed · PCE Dec 23, FOMC minutes Dec 30, ISM Jan 5, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, all before expiry) · last earnings Nov 17; next ~late Feb (EST.), after expiry · last ex-dividend Dec 2, none expected before expiry",
    iv: "IV ~48% ATM (Jan 15; 135P 48.9%, 130P 50.2%, 120P 54.0%, 155C 47.2%, 160C 47.8%) · 30-day IV 47.2%, IVR 37 (one-year range 28.6–79.3%) [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$16.8 (±12.3%, 24 days) from the $136.54 overnight quote",
    liq: "A — 30d avg ~5.1M contracts/day (Mon 5.08M, put/call volume 0.56), 20d avg ~314M shares/day; OI 49,196 on the 155C, 114,899 on the 160C, 54,647 on the 135P, 67,906 on the 120P, 113,186 on the 130P; legs 2.4–4.9% wide ($0.04–0.20) at the Dec 21 close; premiums on the card are model ESTIMATES at the overnight price, using each strike's closing IV [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck: $141.22 → $141.44 (+0.16%) at Monday's close, flat, then −3.46% overnight once the House vote and Asia's chip selloff were priced. The bounce from the $119.22 low stalled for two sessions at $141 and the stock is 17.9% under its 50-day ($172.38) and 28.8% under its 200-day ($198.75), RSI 46, with new legal overhangs in Singapore and at board level. Target $130 (113k puts open), then $119–120 (the Dec 15 closing low and the short put strike). Risk: the bill was expected, so the gap may be the last of the bad news; the stock trades at 9.8x forward earnings with a Buy consensus from 65 analysts and an average target of $231; Bernstein and Barclays defended it on Monday; a gap-down open means paying up for puts, so do not chase below $133. Invalid on a close above $150.57 (the Dec 3 close, before the gap down). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $155C / buy $160C (est. mids 1.40 − 0.87) · Jan 15 '27 · credit $0.53 ESTIMATE · capital ~$447 · max profit ~$53 · BE $155.53 · R:R 1:0.12 · POP ~83% · exit +50% (buy back ~$0.27) / stop on a close through $155 or a close above $150.57; close by Jan 8 (7 days to expiry) — income tier: short strike 1.10σ above the overnight price (Δ 0.17), above every close since Dec 1; profits if NVDA simply stays below $155; small credit, so size it as a hedge" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $135P / sell $120P (est. mids 5.86 − 1.61) · Jan 15 '27 · debit $4.25 ESTIMATE · capital ~$425 · max profit ~$1,075 · BE $130.75 · R:R 1:2.53 · POP ~39% · exit +75–100% (~$7.44–8.50) / stop −50% (~$2.12) or a close above $150.57; close by Jan 5 (10 days to expiry) — near-the-money long (Δ −0.43, 54.6k open interest), short leg at $120 (0.99σ), the Dec 15 closing-low area; R:R above 1:2, and the spread cuts the cost of 48% implied volatility" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $130P / sell $120P (est. mids 3.92 − 1.61) · Jan 15 '27 · debit $2.31 ESTIMATE · capital ~$231 · max profit ~$769 · BE $127.69 · R:R 1:3.33 · POP ~32% · exit +75–100% (~$4.04–4.62) / stop −50% (~$1.16) or a close above $150.57; close by Jan 5 (10 days to expiry) — a tighter out-of-the-money spread instead of a long put because implied volatility is 48%; pays ~3.3× on a retest of the $119–120 December low; needs the selling to extend past $130" },
    ] },
  { ticker: "IWM", name: "iShares Russell 2000 ETF (index hedge)", rank: 4, spot: "$267.59 (prior close Mon Dec 21, +0.29%; cash pre-market not yet open at ~2 am ET; overnight ~$267.47 (−0.04%, 1:59 am ET), within 1% of the close so premiums are Monday's closing mids) [Yahoo chart data / stockanalysis ($267.59) / OptionCharts ($267.59)]", sentiment: "Bearish",
    catalyst: "Portfolio hedge into a hiking Fed: 10-year 5.01% (first close above 5% since Dec 9), January hike 83–85% priced (CME FedWatch) · 20-year auction today 1:00 pm ET; PCE Wed Dec 23 8:30 am (Cleveland Fed nowcast leans hot); 2- and 5-year auctions Dec 28, 7-year Dec 29; FOMC minutes Dec 30; ISM Jan 5; jobs report Jan 8; CPI Jan 13 (CONFIRMED dates, all before expiry) · regional banks at 52-week lows (KRE $60.70, RSI 23) · Atlanta Fed GDPNow for Q4 1.47% · no earnings · last ex-dividend Dec 15 ($1.054), none before expiry",
    iv: "IV ~15.6% ATM (Jan 15; 270P 15.0%, 265P 16.5%, 255P 20.1%, 280C 14.0%, 285C 14.4%) · 30-day IV 15.8%, IVR 0 (the lowest reading of its one-year range, 15.8–34.2%) [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$10.7 (±4.0%, 24 days)",
    liq: "A — 30d avg ~1.92M contracts/day (Mon 1.56M, put/call volume 1.51), 20d avg ~25.7M shares/day; OI 50,693 on the 280C, 43,872 on the 285C, 49,870 on the 270P, 122,300 on the 255P, 51,919 on the 265P; legs 1.6–4.8% wide ($0.01–0.09) at the Dec 21 close [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing CRM (bearish, $157.66 → $155.35, −1.47%, working; closed because its put legs now fail the 10% width gate and RSI is 23, 3.4% above the 52-week low). Small caps are the weakest index: the Russell 2000 is 1.9% under its 50-day ($272.86) and 4.5% under its 200-day ($280.18), −1.4% in ten sessions while the Nasdaq-100 is +5.3%, and it is the index most exposed to a 5% 10-year and a January hike. Protection is the cheapest in a year (IV rank 0). The hedge triggers on a close below $264 (under the Dec 17 close of $264.92); targets $256.57 (the Dec 15 closing low, also the 1σ level) and $255. Risk: this is a hedge, not a forecast: the tape has risen four days running, January seasonality favours small caps, and a soft PCE would squeeze shorts toward the 50-day. Invalid on a close above $277 (the December closing high, $276.97). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $280C / buy $285C (mids 0.625 − 0.255) · Jan 15 '27 · credit $0.37 · capital ~$463 · max profit ~$37 · BE $280.37 · R:R 1:0.08 · POP ~87% · exit +50% (buy back ~$0.18) / stop on a close through $280 or a close above $277; close by Jan 8 (7 days to expiry) — income tier: short strike 1.16σ above spot (Δ 0.13), above the 200-day ($280.18) and the December high; profits if IWM simply stays below $280; small credit, so size it as a hedge overlay" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $270P / sell $255P (mids 5.005 − 1.17) · Jan 15 '27 · debit $3.83 · capital ~$383 · max profit ~$1,117 · BE $266.17 · R:R 1:2.92 · POP ~45% · exit +75–100% (~$6.70–7.66) / stop −50% (~$1.92) or a close above $277; close by Jan 5 (10 days to expiry) — slightly in-the-money long (Δ −0.55, 49.9k open interest), short leg at $255 (1.17σ), just under the Dec 15 closing low; R:R near 1:3 because implied volatility is at a one-year low" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $265P (mid 3.035) · Jan 15 '27 · debit $3.04 · capital ~$304 · max profit open-ended (~$509 at the 1σ level $256.87) · BE $261.96 · R:R 1:1.68 at 1σ · POP ~32% · exit +75–100% (~$5.32–6.08) / stop −50% (~$1.52) or a close above $277; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 0; Δ −0.37 with 24 days to expiry and 51.9k open interest; the pure hedge, loses only the premium if the rally continues" },
    ] },
  { ticker: "GLD", name: "SPDR Gold Shares", rank: 5, spot: "$331.29 (prior close Mon Dec 21, −0.81%; cash pre-market not yet open at ~2 am ET; overnight ~$329.19 (−0.63%, 1:59 am ET), within 1% of the close so premiums are Monday's closing mids) [Yahoo chart data / OptionCharts ($331.29)]", sentiment: "Bearish",
    catalyst: "Dollar index ~106.3 (+2.4% in a month), 10-year 5.01%, a January Fed hike 83–85% priced (CME FedWatch); February gold $3,636.30 on Monday (−1.13%) and $3,608.50 overnight, a three-week low · central-bank selling worries (Saxo, single source) · PCE Dec 23 (nowcast leans hot), 2- and 5-year auctions Dec 28, 7-year Dec 29, FOMC minutes Dec 30, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, all before expiry) · FOMC Jan 26–27, after expiry · the Trump–Eisenkot meeting today (~4–5 pm ET) is the opposing catalyst · no earnings, no dividend",
    iv: "IV ~25.6% ATM (Jan 15; 330P 25.6%, 325P 26.0%, 310P 27.9%, 355C 25.6%, 365C 26.4%) · 30-day IV 25.2%, IVR 24 (one-year range 19.6–42.9%) [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$21.8 (±6.6%, 24 days)",
    liq: "A — 30d avg ~357k contracts/day (Mon 263k, put/call volume 0.64), 20d avg ~9.6M shares/day; OI 6,685 on the 355C, 5,667 on the 365C, 73,173 on the 330P, 10,919 on the 310P, 2,609 on the 325P; legs 2.6–6.2% wide ($0.06–0.20) at the Dec 21 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck: $333.99 → $331.29 (−0.81%) since yesterday's edition, working, and lower again overnight. GLD is 6.6% under its 50-day ($354.60) and 15.6% under its 200-day ($392.75), RSI 41, and every December bounce has stalled at a lower close ($352.71, $340.79, $339.19). With the 10-year back above 5% and the dollar at 106.3 the carry case against gold is intact. Target $322.87 (the one-year closing low), then $310 (the short put strike; the 1σ level is $309.54). Risk: ranked last because the first target is only 2.5% away and the short is consensus at the low end of a year's range; a Gulf escalation after today's meeting, a soft PCE or political pressure on the Fed would spark a sharp bid. Invalid on a close above $341 (above the Dec 11 and Dec 17 closes). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $355C / buy $365C (mids 1.975 − 0.97) · Jan 15 '27 · credit $1.01 · capital ~$899 · max profit ~$101 · BE $356.01 · R:R 1:0.11 · POP ~83% · exit +50% (buy back ~$0.51) / stop on a close through $355 or a close above $341; close by Jan 8 (7 days to expiry) — income tier: short strike 1.09σ above spot (Δ 0.17), above the 50-day ($354.60) and the Dec 9 bounce high; profits if GLD simply stays below $355" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $330P / sell $310P (mids 7.70 − 2.115) · Jan 15 '27 · debit $5.58 · capital ~$558 · max profit ~$1,442 · BE $324.42 · R:R 1:2.58 · POP ~39% · exit +75–100% (~$9.77–11.16) / stop −50% (~$2.79) or a close above $341; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.45, 73.2k open interest), short leg at $310 (0.98σ), below the one-year closing low; R:R above 1:2.5" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $325P (mid 5.70) · Jan 15 '27 · debit $5.70 · capital ~$570 · max profit open-ended (~$976 at the 1σ level $309.54) · BE $319.30 · R:R 1:1.71 at 1σ · POP ~30% · exit +75–100% (~$9.97–11.40) / stop −50% (~$2.85) or a close above $341; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 24; Δ −0.36 with 24 days to expiry; a small-premium bet on a break of $322.87" },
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
// today line sits on the boundary between Dec 22 and Dec 23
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Tuesday, Dec 22 2026 — trading-day edition, built ~2 am ET (cash pre-market not yet open; overnight ~1:59 am ET: S&amp;P futures −0.11%, Nasdaq-100 futures −0.63%, NVDA −3.46%); stock and option quotes = Mon Dec 21 close (S&amp;P 500 +0.66% to 7,349.16); regime NEUTRAL</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 22)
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
