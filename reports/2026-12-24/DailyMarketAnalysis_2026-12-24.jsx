import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Thursday, December 24, 2026 — trading-day edition (half session, 1 pm ET close), built ~2 am ET (cash pre-market not yet open; overnight quotes ~1:56 am ET used instead).
 * Stock and ETF closes, 20-day volume, moving averages and RSI computed from one year of Yahoo daily closes (Wed Dec 23 close) and cross-checked
 * against OptionCharts. Option bid/ask, open interest, volume, per-strike IV and delta from the OptionCharts chain (Jan 15 '27, Dec 23 close);
 * IV rank and 30-day option volume from OptionCharts. 1σ and POP use 22 days (Thu Dec 24 → Jan 15). Overnight quotes were within 1% of the close
 * for all five plays (META, TLT, IWM, TSLA, USO), so every premium is Wednesday's closing mid; none is re-estimated.
 * Regime: NEUTRAL (S&P 500 7,378.44, +5.8% in five sessions, 0.4% under its 50-day and 0.1% under its 200-day; VIX 15.68 vs VIX3M 19.16;
 * 10-year 5.03%, dollar index 106.3; core PCE 3.4% y/y; S&P futures +0.15% overnight).
 * Window: last 3 days (Dec 21) → coming 2 weeks (Jan 7).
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

// 18-day axis: Dec 21 .. Jan 7 (last 3 days → coming 2 weeks). Today = index 3 (Dec 24).
const DAYS = [
  { idx: 0, date: "Dec 21", dow: "Mon" },
  { idx: 1, date: "Dec 22", dow: "Tue" },
  { idx: 2, date: "Dec 23", dow: "Wed" },
  { idx: 3, date: "Dec 24", dow: "Thu" }, // TODAY
  { idx: 4, date: "Dec 25", dow: "Fri" },
  { idx: 5, date: "Dec 26", dow: "Sat" },
  { idx: 6, date: "Dec 27", dow: "Sun" },
  { idx: 7, date: "Dec 28", dow: "Mon" },
  { idx: 8, date: "Dec 29", dow: "Tue" },
  { idx: 9, date: "Dec 30", dow: "Wed" },
  { idx: 10, date: "Dec 31", dow: "Thu" },
  { idx: 11, date: "Jan 1", dow: "Fri" },
  { idx: 12, date: "Jan 2", dow: "Sat" },
  { idx: 13, date: "Jan 3", dow: "Sun" },
  { idx: 14, date: "Jan 4", dow: "Mon" },
  { idx: 15, date: "Jan 5", dow: "Tue" },
  { idx: 16, date: "Jan 6", dow: "Wed" },
  { idx: 17, date: "Jan 7", dow: "Thu" },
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
const LEAN_RECORD = { hits: 10, misses: 11, since: "2026-11-16" };

// ------------------------------------------------------------------ events
// dayIdx maps the event date onto the 9-day axis above.
const EVENTS = [
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 21: the House passed the Export Controls Modernization Act 331–0 after the Senate cleared it by unanimous consent; congressional records show the President received the bill the same day. It widens congressional oversight of AI-chip exports, requires chip tracking against smuggling and presses allies to curb chip-equipment sales to China. Equipment makers led the decline: KLA −3.78% to $147.04, Applied Materials −3.20%, Lam Research −3.07%, AMD −1.54% to $504.94; SMH −0.99% to $465.93 [Reuters explainer via Investing.com; Daily Caller; Yahoo chart data]", tickers: "KLAC · AMAT · LRCX · SMH · AMD",
    rec: "AVOID new longs in chip equipment: these names bounced under 1% on Wednesday while Nvidia rose 4.4%, so the group is still pricing the bill becoming law." },
  { id: "t2", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 21: megacap platforms led a fourth straight index gain. Alphabet +2.72% to $290.16, Broadcom +2.24% to $399.79, Amazon +1.98% to $269.62, Microsoft +1.46%, Meta +1.41% to $722.49, Apple +1.26% [Yahoo chart data]", tickers: "GOOGL · META · AMZN · MSFT · AAPL · AVGO",
    rec: "HOLD winners: Meta and Amazon both closed Wednesday within 0.3% of their 20-day closing highs; leadership has not changed." },
  { id: "t3", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 22: chips sold off hard. PHLX Semiconductor index −4.57% to 9,662.64; Nvidia −4.60% to $134.93 after S&P Global Ratings cut its long-term credit rating one notch to AA− from AA, citing executive oversight and export-control investigations; KLA −5.88%, AMD −5.80% to $475.64, Lam −5.78%, Applied −5.60%, SMH −4.74% to $443.85; XLK −2.28% [Yahoo Finance; Reuters explainer via Investing.com; Yahoo chart data]", tickers: "NVDA · SMH · AMD · KLAC · LRCX · AMAT",
    rec: "HOLD / do not chase either way: Wednesday recovered about 90% of Nvidia's drop but only about a third of SMH's; the bill deadline on Jan 1 decides the next leg." },
  { id: "t4", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "MIXED",
    headline: "Tue Dec 22: President Trump stayed noncommittal on the chip bill ('We'll see') and told the Wall Street Journal that only Nvidia's Blackwell and future top-tier chips should be restricted ('Sell them everything else'); he also warned the bill could drive chip stocks down 'very substantially' and lead to a 'large-scale trade war'. China threatened retaliation, and Reuters reported it is weighing broad new rare-earth export restrictions [Reuters explainer via Investing.com; Daily Caller; Washington Sun; Yahoo Finance]", tickers: "NVDA · SMH · AMAT · MP",
    rec: "WATCH: the President is arguing against the bill but has not said he will veto it; see the Jan 1 deadline below for what each branch does to chip stocks." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 23: chips rebounded. Nvidia +4.36% to $140.81 on about 198M shares, Broadcom +2.75% to $399.65 (Erste Group raised it to Buy from Hold), AMD +2.52% to $487.62; PHLX Semiconductor index +1.75% to 9,831.27 and SMH +1.76% to $451.68. Equipment lagged (Applied +0.72%, Lam +0.67%, KLA +1.57%) and Micron fell 0.37%. S&P 500 technology +1.35% [Yahoo Finance; Swingfolio; Price Target; Yahoo chart data]", tickers: "NVDA · AVGO · AMD · SMH · AMAT",
    rec: "HOLD: a relief bounce in thin volume (12.5B shares vs a 19B average). Nvidia is still 16.6% under its 50-day and SMH 5.8% under; no new chip position before the bill is resolved." },
  { id: "t6", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 23: Anthropic +10.92% to $152.91 on about 152M shares, recovering an 11% two-day fall (−4.24% Monday, −7.17% Tuesday) as Citi kept Buy with a $185 target, Jefferies reaffirmed Buy at $165 and Dan Ives reportedly raised his target to $200; one report says market value is back above $2 trillion and the 52-week high is $155.99. CoreWeave +6.64% to $55.74 (Altimeter stake, $6.1B+ Mississippi data-centre commitment); SpaceX +3.03% to $154.91 (Erste upgrade to Buy; Stifel target $225 from $190) [Yahoo Finance; Motley Fool; Invezz; Swingfolio; Price Target; Yahoo chart data]", tickers: "ANT · CRWV · SPCX",
    rec: "WATCH, do not chase: Anthropic swung 11% down and 11% up in three sessions and up to 303M more shares unlock on Jan 5 (see below)." },
  { id: "t7", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 23: speculative tech and software lagged the rally. Rigetti −6.41% and IonQ −4.56%, a second day of losses for quantum names; AST SpaceMobile −5.18% to $28.56, its second loss after Monday's +16.75%; Wix −6.74% with no company news as mid-sized software fell; Salesforce −0.58% to $153.80, a fifth straight lower close, 24% under its 50-day with RSI 22 [Swingfolio citing Benzinga and Kalkine; Yahoo chart data]", tickers: "RGTI · IONQ · ASTS · WIX · CRM",
    rec: "AVOID: money rotated to megacaps and semis, not to high-beta names; Salesforce is too oversold (RSI 22, put/call volume 3.5) to short here." },
  { id: "t8", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Wed Dec 23, minutes before the close: Treasury Secretary Bessent and USTR Greer said the US–China trade truce (the Busan Agreement) is extended six months, from Jan 10 to Jul 10, 2027; it keeps US tariffs on Chinese goods lower and China's broad rare-earth export controls suspended. The news erased a rare-earth rally that followed the Reuters report on possible Chinese restrictions: MP Materials was up about 10% intraday and closed −1.84% at $40.08; USA Rare Earth fell more than 7% overnight [Yahoo Finance; Stocktwits; Swingfolio; Yahoo chart data]", tickers: "MP · USAR · NVDA · SPY",
    rec: "HOLD: the truce removes a January tariff cliff, which helps the index; SELL strength in rare-earth names, whose rally depended on the truce failing." },
  { id: "t9", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Thu Dec 24 (as of ~2 am ET; the cash pre-market opens at 4 am): S&P 500 futures +0.15% (7,452.75), Nasdaq-100 futures +0.03% (28,151.00), Russell 2000 futures +0.16%, Dow futures +0.28%. Overnight quotes at 1:56 am ET: QQQ $677.13 (−0.02%), Nvidia $140.02 (−0.56%), Meta $732.00 (+0.27%), Tesla $394.45 (+0.11%), Anthropic $154.61 (+1.09%). US stocks close at 1:00 pm ET [Yahoo futures; OptionCharts overnight quotes]", tickers: "QQQ · NVDA · META · TSLA",
    rec: "WATCH: a half session with wide option spreads; enter new structures on Monday rather than into the 1 pm close unless fills are at mid." },
  { id: "t10", ind: "tech", dayIdx: 11, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed; CONFIRMED by Reuters from congressional records): deadline for the President to sign or veto the Export Controls Modernization Act. Reuters says a pocket veto is not expected to be available because the Senate is holding brief holiday sessions, so if he does nothing the bill becomes law without his signature; a veto needs two-thirds of both chambers to override before this Congress ends on Jan 3, and both passed it unanimously. One outlet still describes a pocket veto as possible. No skew or reaction history was sourced, and the branches point in opposite directions [Reuters explainer via Investing.com; BigGo Finance; Daily Caller]", tickers: "NVDA · SMH · AMAT · LRCX · KLAC",
    rec: "WATCH: law by signature or by default → chip equipment retests Tuesday's lows; veto → relief rally, then an override fight. Yesterday's edition treated inaction as killing the bill; Reuters says the opposite, which tilts the default outcome against chips. No lean is set without a sourced signal." },
  { id: "t11", ind: "tech", dayIdx: 14, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Jan 4: CES 2027 media day 1 in Las Vegas. CTA 'Tech Trends to Watch' at 6:00 pm ET, CES Unveiled 7:00–10:00 pm ET, and Samsung's 'The First Look' keynote by TM Roh at 10:00 pm ET. Sony is skipping CES 2027 (schedule last updated Dec 21) [The Shortcut]", tickers: "SSNLF · AAPL · AMZN",
    rec: "WATCH only: consumer-device launches rarely move US megacaps on the day." },
  { id: "t12", ind: "tech", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: CES media day 2. AMD's keynote is at 1:00 pm ET / 10:00 am PT, given by Jack Huynh (CONFIRMED on AMD's CES page; several secondary sites wrongly list Lisa Su); Intel's Global Flagship Event is at 6:00 pm ET; Waymo co-CEO Tekedra Mawakana keynotes at 9:30 pm ET; LG presents at 11:00 am ET. Nvidia has no keynote: its CES page lists only a showcase at the Fontainebleau, and Jensen Huang is not on the official list. AMD closed Wednesday at $487.62, level with its 50-day [amd.com; The Shortcut]", tickers: "AMD · INTC · GOOGL · NVDA",
    rec: "WATCH AMD and Intel: product news lands four days after the chip-bill deadline, so Washington still dominates; no lean without a sourced signal." },
  { id: "t13", ind: "tech", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5 (ESTIMATED: a market digest, not checked against the SEC filing): up to 303M more Anthropic shares become eligible for sale in the next lock-up release. The stock rose 4.88% on the Dec 15 release (this repo's lean log), a single observation, so no lean is set. ANT closed Wednesday at $152.91 [Swingfolio; Yahoo chart data]", tickers: "ANT",
    rec: "WATCH: a supply event with the stock 2% under its high after an 11% one-day jump; stand aside into the date." },
  { id: "t14", ind: "tech", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: CES 2027 show floor opens (Jan 6–9). Qualcomm CEO Cristiano Amon speaks at 1:40 pm ET; Lenovo's Tech World at Sphere at 8:00 pm ET features AMD's Lisa Su and Intel's Lip-Bu Tan, and Nvidia lists Nick Parker as a speaker there; Energy Secretary Chris Wright has a fireside chat at 3:00 pm ET. Take-Two's Strauss Zelnick and the FTC chairman follow on Thu Jan 7 at 1:00 pm ET [The Shortcut; Nvidia CES page via search]", tickers: "QCOM · AMD · INTC · TTWO",
    rec: "WATCH: Qualcomm and Intel are both export-bill names; CES headlines are secondary to the Jan 1 outcome." },
  { id: "e1", ind: "energy", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 22: Brent settled at $93.90 and WTI at $84.34, the highest closes in nearly three weeks, on continuing attacks on tankers and energy infrastructure in the Middle East. Exxon +1.78% to $158.67, Chevron +1.96% to $208.29, XLE +1.49% to $61.45, USO +3.37% to $142.59 [EnergyNow; Global Oil Shock; Yahoo chart data]", tickers: "USO · XOM · CVX · XLE",
    rec: "TAKE PROFITS: the spike was fully reversed on Wednesday (next item); yesterday's bullish Exxon play is closed for that reason." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 23: crude gave back Tuesday's jump. February WTI settled at $81.29 (−$3.05, −3.6%) and Brent at $90.65 (−3.5%; Trading Economics shows $90.36) after President Trump said there is no immediate plan to act against Iran and US inventories rose. USO −3.59% to $137.47 on 2.8M shares, above its 20-day average. Oil equities held: XLE +0.15% to $61.54, Exxon +0.32% to $159.18, Chevron +0.10% [Global Oil Shock citing CNBC; Rio Times; EnergyNow; Yahoo chart data]", tickers: "USO · XLE · XOM · CVX",
    rec: "SELL rallies in crude itself: a failed breakout on a geopolitical spike, with USO 5.8% under its 50-day ($145.89). New bearish USO play (see Top Option Plays); a bear put spread fits while USO stays below $146." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 23, 10:30 am ET: the EIA weekly report for the week ended Dec 18 showed builds across the board. Commercial crude +0.83M barrels to 423.3M against a forecast draw of 0.76M; gasoline +0.9M (1% above the five-year average); distillates +1.7M (3% below); refinery inputs 17.5M b/d, +313K. One outlet reports a 0.4M draw instead, which conflicts with the EIA table [eia.gov table via search; Investing.com; Oil & Gas Journal]", tickers: "USO · XLE · VLO",
    rec: "WATCH: three product builds against an expected draw is a soft read that adds to the bearish crude setup; the next report is Dec 30." },
  { id: "e4", ind: "energy", dayIdx: 2, future: false, impact: 1, dir: "BULLISH",
    headline: "Wed Dec 23: gold steadied. February gold +0.83% to $3,637.40; GLD +0.49% to $331.31, ending a three-session slide but still 6.0% under its 50-day and 2.6% above its one-year closing low ($322.87). OPEC+ context: the Nov 29 ministerial left 2027 quotas undecided until Jun 6, 2027, and Russia's Novak said quotas from January stay at December levels [Swingfolio; Unbiased News; Egypt Oil & Gas; Yahoo chart data]", tickers: "GLD · GDX · USO",
    rec: "HOLD: gold is basing, not trending; no play. The OPEC+ freeze means no supply cut is coming to rescue crude in January." },
  { id: "e5", ind: "energy", dayIdx: 3, future: false, impact: 1, dir: "MIXED",
    headline: "TODAY Thu Dec 24: front-month WTI $80.76 (−0.65%) and USO $136.48 (−0.72%) overnight at about 2 am ET. Yahoo's continuous natural-gas contract shows $3.14 (−11.3%), which may be a contract roll rather than a price move; it was not confirmed elsewhere (ESTIMATE) [Yahoo futures; OptionCharts overnight quote]", tickers: "USO · UNG · XLE",
    rec: "WATCH: crude is drifting lower into a half session; the USO premiums on this page are Wednesday's closing mids because the overnight move is under 1%." },
  { id: "e6", ind: "energy", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 10:30 am ET: EIA weekly petroleum status report for the week ended Dec 25 (CONFIRMED: the Dec 23 report names Dec 30 as the next release). Natural-gas storage follows on Thu Dec 31 (ESTIMATED: standard Thursday slot). No consensus or reaction history was sourced [eia.gov via search]", tickers: "USO · XLE · UNG",
    rec: "WATCH: a second straight crude build would pressure USO toward its 200-day ($134.88); a large draw is the main risk to the bearish play." },
  { id: "e7", ind: "energy", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): OPEC+ production quotas roll into 2027 unchanged from December. No ministerial is scheduled for January: the Nov 29 meeting failed to agree 2027 baselines after disputes over Iraqi and Kazakh capacity and postponed the decision to Jun 6, 2027, with capacity audits due at the end of March. Analysts cited in the coverage see a 2027 surplus of 1.5M to 5M b/d [Moomoo; Unbiased News; Adalytica; Egypt Oil & Gas]", tickers: "USO · XLE · XOM",
    rec: "HOLD: no scheduled OPEC+ catalyst in the window, which leaves crude trading on Gulf headlines and weekly inventories." },
  { id: "h1", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 21: Viking Therapeutics −27.72% to $28.03, its worst day since August 2025, after AbbVie licensed an obesity programme from China's Raynovent ($150M upfront, up to $2.05B in milestones), which cooled takeover hopes; an analyst sees no acquisition before Viking's Phase 3 data in the second half of 2027. AbbVie +0.76% to $287.33 [Stocktwits; TIKR; Journalarta; Yahoo chart data]", tickers: "VKTX · ABBV · LLY",
    rec: "AVOID Viking: no bounce in two sessions ($28.13 Wednesday) and the next catalyst is months away." },
  { id: "h2", ind: "health", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 22: the FDA granted accelerated approval to Gilead's CAR-T therapy anito-cel (from the Arcellx acquisition) for multiple myeloma, a day before its Dec 23 goal date. Gilead +3.76% to $161.51 and +0.28% more on Wednesday to $161.97; Legend Biotech, partner on the rival Carvykti, −12.14% to $17.16 and −1.52% Wednesday [Benzinga; PDUFA calendars via search; Yahoo chart data]", tickers: "GILD · LEGN · JNJ",
    rec: "HOLD Gilead: the approval was expected and the stock is still 2.1% under its 50-day; AVOID Legend until Carvykti share data arrives." },
  { id: "h3", ind: "health", dayIdx: 2, future: false, impact: 1, dir: "BULLISH",
    headline: "Wed Dec 23: health care rose with the market. XLV +0.68% to $179.76 (1.2% under its 50-day), Amgen +1.48% to $473.88, AbbVie +0.89%, Eli Lilly +0.57%. MiMedx +19.86% to $3.50 on FDA 510(k) clearance for its AXIOFILL NXT wound product; Armata +22% on a rebound from a 52-week low; Compass Pathways slipped about 1.3% to roughly $11 after an FDA priority review with a Jul 4, 2027 target date [Yahoo Finance; RTTNews; Schaeffer's; Yahoo chart data]", tickers: "XLV · AMGN · MDXG · CMPS",
    rec: "HOLD: the sector gained 1.9% in five sessions against 5.5% for SPY, neither leading nor breaking; XLV options average about 27k contracts a day, too thin at the strikes for a play." },
  { id: "h4", ind: "health", dayIdx: 6, future: true, impact: 1, dir: "MIXED",
    headline: "Sun Dec 27 (ESTIMATED: aggregator calendars only, and they conflict): FDA goal dates listed for Praxis Precision Medicines' relutrigine and Viatris's fast-acting meloxicam. One calendar already shows a complete response letter for relutrigine while others show it pending. The date is a Sunday, so any action would come on Dec 24 or Dec 28 [TheraRadar; pdufa.bio; BiopharmaWatch via search]", tickers: "PRAX · VTRS",
    rec: "WATCH only: conflicting single-outcome binaries; no position." },
  { id: "h5", ind: "health", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30: FDA goal date for Cogent Biosciences' bezuclastinib in non-advanced systemic mastocytosis. The date is likely to slip: Cogent said on Dec 8 that the FDA will require a REMS safety programme (liver safety) and that it expects the goal date to be extended; no new date has been announced. COGT closed Wednesday at $26.67 [OncLive; HCPLive; Finviz company release]", tickers: "COGT · BPMC",
    rec: "WATCH: an extension notice is the expected outcome, not an approval; single-outcome FDA binaries are capped at low confidence and none is set here." },
  { id: "h6", ind: "health", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): Medicare's negotiated prices for 15 more Part D drugs take effect, including semaglutide at $274 per 30-day supply against a 2024 list price of $959, Janumet at $80 and Otezla at $1,650. CMS puts the saving at 44% had the prices applied in 2024; Reuters reports 36%, about $8.5B [KFF; Reuters via Yahoo; NORC]", tickers: "NVO · MRK · AMGN · PFE",
    rec: "HOLD: the prices have been public for a year, so Jan 1 is not new information for the stocks." },
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 21: a fourth straight gain. S&P 500 +0.66% to 7,349.16; Nasdaq Composite +0.52% to 25,017.28; Dow +0.45% to 49,799.83; Russell 2000 +0.32% to 2,695.66; XLC +1.09% led and XLP −2.11% lagged [Yahoo chart data]", tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD: the rally from the mid-December low was already 5% old here; the 50-day and 200-day averages overhead are the test." },
  { id: "f2", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 22: the first decline in five sessions. S&P 500 −0.42% to 7,318.07; Nasdaq Composite −1.08% to 24,745.98; Nasdaq-100 −1.33%; Dow −0.04%; Russell 2000 −0.70% to 2,676.87. The Conference Board's consumer confidence index fell 10.2 points to 92.2, the largest one-month drop since August 2021 and below every estimate in Bloomberg's survey (about 102 expected); expectations fell to 73.8, back under the 80 level tied to recession risk; 12-month inflation expectations 5.4% [Conference Board via PR Newswire / Morningstar; stockanalysis; Yahoo chart data]", tickers: "SPY · QQQ · IWM · XRT",
    rec: "WATCH: confidence falling while the Fed is hiking is a stagflation mix; it supports keeping the small-cap hedge." },
  { id: "f3", ind: "finance", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: Treasury sold $13B of reopened 20-year bonds at 5.440% (5.459% previously), a 0.1 bp tail to the 5.439% when-issued yield, with a 2.80 bid-to-cover, the highest since January; one desk graded it strong, another called it mediocre. TLT −0.13% to $79.88 [investingLive; Newsquawk; aktiencheck; Yahoo chart data]", tickers: "TLT · IEF",
    rec: "WATCH: decent demand and the long bond still closed lower; $183B of 2-, 5- and 7-year notes follow on Dec 28–29." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 23: stocks rebounded in thin trade. Dow +0.65% (+325.23) to 50,106.46, its first close above 50,000 since Dec 9; S&P 500 +0.82% to 7,378.44; Nasdaq Composite +1.14% to 25,028.96; Russell 2000 +0.44% to 2,688.78; VIX −9.6% to 15.68, a one-month low. 409 S&P 500 stocks rose and 94 fell; all 11 sector funds gained, led by industrials +1.28% (GE +2.35%, Caterpillar +2.10%) and technology +1.26%. Volume 12.5B shares against a 19B 20-day average [Yahoo Finance; Swingfolio; Motley Fool; Yahoo chart data]", tickers: "SPY · DIA · QQQ · XLI",
    rec: "HOLD with a hedge: regime NEUTRAL. The S&P 500 is 0.4% under its 50-day (7,411) and 0.1% under its 200-day (7,388) after +5.8% in five sessions; breadth was strong but volume was a third below normal." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Wed Dec 23, 8:30 am ET: November PCE. Headline +0.1% m/m and 3.8% y/y (3.7% expected by Dow Jones; October 3.9%); core +0.2% m/m (0.3% in October) and 3.4% y/y, the highest since late 2023 (sources differ on whether 3.3% or 3.4% was expected); real consumer spending +0.3%; Q3 GDP unrevised at 4.3%. CME FedWatch odds of a January hike to 4.25–4.50%: 86.1% per Stocktwits, 82.7% per another digest. The 10-year closed at 5.03% (+2 bp) and TLT at $79.89 (+0.01%), so the bond reaction was flat [BEA via stockanalysis; Yahoo Finance; Stocktwits; Swingfolio; Yahoo chart data]", tickers: "TLT · SPY · IWM · KRE",
    rec: "HOLD the bearish TLT play: the monthly core was in line, but a 3.4% annual rate with a hike 83–86% priced keeps the pressure on long bonds; the trigger is still a close below $79.80." },
  { id: "f6", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: growth data missed and stocks rose anyway. Durable goods orders −1.6% to $340.6B, the first fall in six months (−0.6% to −0.7% expected), with core capital goods orders −1.5% against +0.7% expected; new home sales −11.1% to a 562K annual rate, the lowest since September 2022 (650K expected), months' supply 10.1; initial jobless claims 181K (190K expected), four-week average 184,500. XLI +1.28%, ITB +0.53% to $84.20, Lennar +0.89% [mlq.ai; CNBC via Swingfolio; Fed Up Report; Investrade; Yahoo chart data]", tickers: "XLI · ITB · LEN · IWM",
    rec: "WATCH: weak orders and housing with a tight labour market is the mix that keeps the Fed hiking into a slowdown; it argues for the small-cap hedge, not for shorting builders at RSI 25–35." },
  { id: "f7", ind: "finance", dayIdx: 2, future: false, impact: 1, dir: "BULLISH",
    headline: "Wed Dec 23: banks advanced. Wells Fargo +1.42% to $79.41, Bank of America +0.77%, JPMorgan +0.48% to $308.99, XLF +0.49% to $55.52; KRE +0.66% to $61.01 (RSI 26, 1.3% above its 52-week closing low). Zacks notes the Fed has capped JPMorgan's GSIB surcharge at 4.5% for 2027, avoiding a scheduled rise to 5%, with the stock down 4.6% year to date. Paychex +1.19% to $110.80 [Yahoo Finance; Zacks; Yahoo chart data]", tickers: "WFC · JPM · BAC · KRE · XLF",
    rec: "HOLD: large banks are 4–5% under their 50-day averages; AVOID shorting regional banks this oversold." },
  { id: "f8", ind: "finance", dayIdx: 3, future: false, impact: 1, dir: "MIXED",
    headline: "TODAY Thu Dec 24: NYSE and Nasdaq close at 1:00 pm ET and the bond market at 2:00 pm; federal offices are closed, so there is no data and the Fed's releases move to Monday (CONFIRMED, federalreserve.gov). Today opens the 'Santa Claus rally' window (last five sessions of December plus the first two of January), which Ryan Detrick says has gained more than 76% of the time. The outcome is pending [Swingfolio; federalreserve.gov; Stocktwits]", tickers: "SPY · QQQ · IWM",
    rec: "HOLD: a low-volume half session; not a reason to add risk, and option spreads will be wide." },
  { id: "f9", ind: "finance", dayIdx: 4, future: true, impact: 1, dir: "MIXED",
    headline: "Fri Dec 25: US stock and bond markets are closed for Christmas; the Fed's Friday releases also move to Mon Dec 28 (CONFIRMED, federalreserve.gov) [federalreserve.gov; Swingfolio]", tickers: "SPY · TLT",
    rec: "HOLD: nothing to trade; three days of time decay come out of short-dated options over the long weekend." },
  { id: "f10", ind: "finance", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 28: Treasury auctions $69B of 2-year and $70B of 5-year notes (sizes and dates per an auction calendar that marks them announced; one site lists different days) with the 10-year at 5.03%. Dallas Fed manufacturing survey at 10:30 am ET; the Fed's H.8 and H.4.1 releases at 4:15 and 4:30 pm ET (CONFIRMED, federalreserve.gov). SPY rose on the first session after Christmas in 6 of the last 8 years, but two of those gains were 0.01–0.5% and the auctions are the event here; no bond-side signal was sourced [TFTC auction calendar; Swingfolio; federalreserve.gov; Yahoo chart data]", tickers: "TLT · SHY · SPY",
    rec: "WATCH the tails: $139B in one day in a holiday week is the test for the bearish TLT play; a strong pair of auctions is its main risk." },
  { id: "f11", ind: "finance", dayIdx: 8, future: true, impact: 1, dir: "MIXED",
    headline: "Tue Dec 29: Treasury auctions $44B of 7-year notes; the 2-, 5- and 7-year issues settle Thu Dec 31 [TFTC auction calendar; structurex guide via search]", tickers: "TLT · IEF",
    rec: "WATCH: the last coupon supply of the year; a tail would add to pressure on long bonds." },
  { id: "f12", ind: "finance", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 2:00 pm ET: minutes of the Dec 8–9 FOMC meeting, at which the Fed raised rates to 4.00–4.25% (CONFIRMED, federalreserve.gov December calendar). With a January hike 83–86% priced, the minutes matter for how many more moves were discussed. No reaction history or skew was sourced [federalreserve.gov; Yahoo Finance]", tickers: "TLT · SPY · IWM · KRE",
    rec: "WATCH: minutes that treat a January hike as the base case pressure TLT and IWM; any discussion of a pause would squeeze both bearish plays." },
  { id: "f13", ind: "finance", dayIdx: 10, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 31: last session of 2026. Weekly jobless claims at 8:30 am ET; the Fed's H.4.1 at 4:30 pm ET (CONFIRMED, federalreserve.gov). Markets are closed Fri Jan 1. SPY fell on the year's final session in 5 of the last 8 years, short of the 70% needed for a lean [Swingfolio; federalreserve.gov; Yahoo chart data]", tickers: "SPY · TLT",
    rec: "HOLD: year-end rebalancing flows are noise (JPMorgan strategists estimated about $140B of equity buying against bond selling into quarter-end); do not open credit spreads in the final hour." },
  { id: "f14", ind: "finance", dayIdx: 14, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Jan 4: first trading day of 2027. Construction spending at 10:00 am ET (census.gov schedule). One third-party dashboard also lists the ISM manufacturing PMI today; see Jan 5. SPY rose on the first session of the year in 4 of the last 8 years, so there is no seasonal lean [census.gov via search; econglance; Yahoo chart data]", tickers: "SPY · XLI · VMC",
    rec: "HOLD: new-year inflows are not reliable; wait for ISM and JOLTS." },
  { id: "f15", ind: "finance", dayIdx: 15, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Jan 5, 10:00 am ET: JOLTS job openings for November (CONFIRMED, bls.gov) and the ISM manufacturing PMI for December (ESTIMATED: Jan 4 or Jan 5; ISM's calendar carries a New Year's holiday adjustment that could not be read this run, and third-party calendars disagree). Consensus n/a for both [bls.gov; ismworld.org via search; econglance]", tickers: "SPY · XLI · IWM · TLT",
    rec: "WATCH prices paid and new orders: after durable goods −1.6%, a weak ISM revives growth fears (bonds up, small caps down); a strong one with the Fed hiking hits bonds. Review both bearish plays that morning." },
  { id: "f16", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Jan 7 and the days after: the Fed's H.4.1 on Thu Jan 7 and consumer credit on Fri Jan 8 at 3:00 pm ET (CONFIRMED, federalreserve.gov); December jobs report Fri Jan 8 at 8:30 am ET, CPI Wed Jan 13, PPI Thu Jan 14 (all CONFIRMED, bls.gov); Fed decision Jan 27 (per a market digest). The Fed's calendar lists no speeches for Jan 1–10 [federalreserve.gov; bls.gov; Swingfolio]", tickers: "SPY · TLT · IWM · QQQ",
    rec: "WATCH: the jobs report and CPI both land before the Jan 15 expiry used on this page; the exit dates on each idea (Jan 5 and Jan 8) come before or on the jobs report by design." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Mon Dec 21: consumer stocks split on an up day. Target −4.58% to $159.19, XLP −2.11% to $87.26, XRT −1.78%, KB Home −4.61% ahead of its report; General Motors +7.44% to $91.43 and Ford +5.40% to $12.50. The drivers were not sourced this run [Yahoo chart data]", tickers: "TGT · XLP · XRT · GM · F",
    rec: "HOLD: staples have recovered only part of the drop (XLP $88.37, 1.6% under its 50-day); GM options average about 13k contracts a day, below this report's liquidity gate." },
  { id: "c2", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 22: Mastercard SpendingPulse (company release) showed US holiday retail sales +5.7% year on year from Nov 1 through Dec 20, above its +5.5% forecast: online +13.7%, in-store +2.9%, electronics and software +18.4%, restaurants +6%, apparel +3%, jewellery +1%. Visa's monitor put growth at 5%. Amazon +1.19% to $272.83, Costco +1.66%, Walmart +1.05% [Mastercard press release; WCAX / AP; Yahoo chart data]", tickers: "AMZN · COST · WMT · XRT",
    rec: "HOLD Amazon: the data favours online over stores by almost five to one. Yesterday's Amazon play is not carried only because it duplicates the Meta bet (see Top Option Plays); the thesis is intact." },
  { id: "c3", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 22 AMC: KB Home missed and the stock rose anyway. FQ4 adjusted EPS $1.07 against $1.22 expected, revenue $1.54B against $1.56B, full-year EPS $3.06 against $6.15 a year ago; management cited higher mortgage rates and persistent inflation. Shares fell 3.6% after hours to $37.30, then closed Wednesday +2.30% at $39.59 as buyers appeared near the 52-week low ($37.38) [company release / SEC 8-K; Investing.com; Yahoo chart data]", tickers: "KBH · LEN · ITB",
    rec: "AVOID shorting builders: bad news stopped pushing the group lower even with new home sales at a four-year low. This repo's bearish lean on the report is scored a miss." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 23: Disney +2.11% to $134.94 on 11.0M shares, its highest close in more than four years, after three target raises: Goldman Sachs to $155 from $143 (Buy), Needham to $160 from $135 (its top pick for 2027) and Guggenheim to $145 from $135 (Buy). LSEG counts 30 buy ratings, three holds and one underperform [CNBC; Invezz; Investing.com; Yahoo chart data]", tickers: "DIS · CMCSA · NFLX",
    rec: "BUY on pullbacks toward $130: 11.3% above its 50-day with RSI 68. No option play: on the Jan 15 chain the $140 and $145 calls and the $130 put are 12–37% wide, which fails this report's 10% gate." },
  { id: "c5", ind: "consumer", dayIdx: 5, future: true, impact: 1, dir: "MIXED",
    headline: "Sat Dec 26 (ESTIMATED: no date announced): Mastercard's final SpendingPulse read through Dec 24 usually follows Christmas; the season stood at +5.7% through Dec 20 against a +5.5% forecast [Mastercard press release]", tickers: "MA · AMZN · WMT · XRT",
    rec: "WATCH: a final figure at or above +5.7% supports online retail; a markdown-driven mix would show up in store-based retailers first." },
  { id: "c6", ind: "consumer", dayIdx: 12, future: true, impact: 2, dir: "BULLISH", conf: 1,
    basis: "Sell-side trackers all sit above the ~477K Visible Alpha consensus: Goldman ~510K, Deutsche Bank 495K, UBS ~485K, Morgan Stanley 484.7K, Piper Sandler 482.5K (cut from 489K) [Tesla Newswire; Drive Tesla Canada; Coinpaper]. One signal only; no skew or reaction history sourced, and Goldman's figure needs a strong December",
    headline: "Sat Jan 2 (ESTIMATED: Tesla has not confirmed the date; several sources expect on or around Jan 2, and a weekend release would be priced Mon Jan 4): Tesla Q4 production and deliveries. Visible Alpha consensus about 477K; Q4 2025 was 418,227, a miss against a 422,850 company-compiled consensus. TSLA closed Wednesday at $394.02, 3.0% above its 50-day [Tesla Newswire; Drive Tesla Canada; TradingKey; Yahoo chart data]", tickers: "TSLA · RIVN",
    rec: "BUY with defined risk into the report: a figure near 490K+ clears the bar; below about 470K would be sold. IV rank is 0, so a call spread is cheap (new play, see Top Option Plays)." },
  { id: "c7", ind: "consumer", dayIdx: 15, future: true, impact: 1, dir: "MIXED",
    headline: "Tue Jan 5 (ESTIMATED: calendars conflict): RPM International FQ2 before the open per Earnings Whispers; Lamb Weston FQ2 is listed for Jan 5 by Earnings Whispers and Jan 7 by Yahoo Finance; neither company's own notice was retrieved. Consensus n/a [Earnings Whispers; Yahoo Finance]", tickers: "LW · RPM",
    rec: "WATCH only: unconfirmed dates and thin option chains; no position." },
  { id: "c8", ind: "consumer", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: the first large consumer earnings of 2027. Conagra Brands FQ2 before the open with Q&A at 9:30 am ET (CONFIRMED, company release); Constellation Brands FQ3 after the close with its call on Thu Jan 7 at 8:00 am ET (CONFIRMED, company release; Investing.com's Jan 7 and Earnings Whispers' Jan 5 are superseded). Conagra closed Wednesday at $13.22 (+2.64%), Constellation at $134.63. Consensus n/a; no reaction history or skew was sourced [company releases via Finviz; ir.cbrands.com]", tickers: "CAG · STZ · XLP",
    rec: "WATCH: staples are 1.6% under their 50-day as a group; guidance on input costs and volumes matters more than the quarter." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "META", name: "Meta Platforms", rank: 1, spot: "$730.22 (prior close Wed Dec 23, −0.25%; cash pre-market not yet open at ~2 am ET; overnight ~$732.00 (+0.27%, 1:56 am ET), within 1% of the close so premiums are Wednesday's closing mids) [Yahoo chart data ($730.22) / OptionCharts ($730.03)]", sentiment: "Bullish",
    catalyst: "Relative strength: +7.7% in five sessions and +22.2% in a month; Wednesday's −0.25% left it 0.2% under the Dec 22 20-day closing high ($732.04) · analysts: Strong Buy consensus from 63 analysts, average target $840.88 [stockanalysis]; no dated rating change found for Dec 23 · macro before expiry: 2- and 5-year auctions Dec 28, 7-year Dec 29, FOMC minutes Dec 30 (CONFIRMED, federalreserve.gov), chip-bill deadline Jan 1, JOLTS Jan 5 and jobs report Jan 8 (CONFIRMED, bls.gov), ISM Jan 4–5 (EST.), CPI Jan 13 · Q4 earnings Jan 27 AMC (EST., stockanalysis), after expiry; cons. EPS n/a · last ex-dividend Dec 14 ($2.10 a year), none before expiry",
    iv: "IV ~32% ATM (Jan 15; 730C 32.1%, 750C 31.5%, 760C 31.2%, 780C 30.8%, 670P 35.1%, 660P 35.8%) · 30-day IV 33.0%, IVR 28 (one-year range 23.5–57.2%) [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$57.4 (±7.9%, 22 days)",
    liq: "A — 30d avg ~451k contracts/day (Wed 430k, put/call volume 0.70), 20d avg ~14.8M shares/day; OI 2,958 on the 670P, 3,124 on the 660P, 4,923 on the 730C, 5,633 on the 760C, 67,258 on the 750C, 7,001 on the 780C; legs 4.1–9.2% wide ($0.30–1.00) at the Dec 23 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck: $732.04 → $730.22 (−0.25%) since yesterday's edition, flat; all three ideas sit near their entry values. Meta remains the megacap leading the tape: 12.5% above its 50-day ($648.91) and 16.0% above its 200-day ($629.26), RSI 67, short interest 2.7% of float, and it held its gains on a day money rotated back into chips. Target $750–760 (67k calls open at $750), then $777.59 (the 52-week closing high). Risk: +22% in a month is extended and Wednesday was the first session it lagged a rising market; core PCE at a three-year high (3.4%) with a January hike 83–86% priced hits long-duration growth first; the chip-bill outcome on Jan 1 can swing the whole Nasdaq. Invalid on a close below $650 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $670P / buy $660P (mids 5.05 − 3.825) · Jan 15 '27 · credit $1.23 · capital ~$877 · max profit ~$123 · BE $668.77 · R:R 1:0.14 · POP ~85% · exit +50% (buy back ~$0.62) / stop on a close through $670 or a close below $650; close by Jan 8 (7 days to expiry) — income tier: short strike 1.05σ below spot (Δ −0.15) and $20 above the 50-day stop level; profits if META simply stays above $670" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $730C / sell $760C (mids 24.5 − 11.9) · Jan 15 '27 · debit $12.60 · capital ~$1,260 · max profit ~$1,740 · BE $742.60 · R:R 1:1.38 · POP ~40% · exit +75–100% (~$22.05–25.20) / stop −50% (~$6.30) or a close below $650; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.53), short leg at $760 (0.52σ), inside the path to the 52-week closing high; R:R above 1:1" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $750C / sell $780C (mids 15.4 − 6.75) · Jan 15 '27 · debit $8.65 · capital ~$865 · max profit ~$2,135 · BE $758.65 · R:R 1:2.47 · POP ~30% · exit +75–100% (~$15.14–17.30) / stop −50% (~$4.33) or a close below $650; close by Jan 5 (10 days to expiry) — pays ~2.5× on a continuation to $780 (0.87σ, just past the 52-week closing high of $777.59); a spread rather than a long call because the 750C alone costs about $1,540, over the capital cap" },
    ] },
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 2, spot: "$79.89 (prior close Wed Dec 23, +0.01%; cash pre-market not yet open at ~2 am ET; overnight ~$79.94 (+0.06%, 1:56 am ET), within 1% of the close so premiums are Wednesday's closing mids) [Yahoo chart data ($79.89) / OptionCharts ($79.89)]", sentiment: "Bearish",
    catalyst: "A hiking Fed and heavy supply: core PCE 3.4% y/y on Dec 23, the highest since late 2023; January hike 83–86% priced (CME FedWatch via Stocktwits and Swingfolio) · $69B 2-year and $70B 5-year auctions Mon Dec 28, $44B 7-year Tue Dec 29 (TFTC auction calendar) · FOMC minutes Wed Dec 30 2:00 pm (CONFIRMED, federalreserve.gov) · JOLTS Jan 5 and jobs report Jan 8 (CONFIRMED, bls.gov), ISM Jan 4–5 (EST.), CPI Jan 13; all before expiry · Fed decision Jan 27, after expiry · monthly distribution: the next ex-dividend date is expected in the first days of January (EST., not re-sourced this run), before expiry · no earnings",
    iv: "IV ~10.4% ATM (Jan 15; 80P 10.4%, 79.5P 10.4%, 78P 10.7%, 82C 10.9%, 83C 11.8%) · 30-day IV 10.4%, IVR 23 (one-year range 8.6–16.8%) [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$2.04 (±2.6%, 22 days)",
    liq: "A — 30d avg ~630k contracts/day (Wed 460k, put/call volume 1.41), 20d avg ~35.9M shares/day; OI 93,811 on the 82C, 171,639 on the 83C, 133,652 on the 80P, 49,791 on the 78P, 1,727 on the 79.5P; legs 3.9–7.4% wide ($0.01–0.03) at the Dec 23 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck: $79.88 → $79.89 (+0.01%) since yesterday's edition, flat; all three ideas are near breakeven. The PCE report did not rescue bonds: TLT traded down to $79.60 intraday and has not had a meaningful up close in seven sessions (from $82.34 on Dec 14); it is 1.2% under its 50-day ($80.85) and 4.0% under its 200-day ($83.22), RSI 42, with the 10-year at 5.03% and the 30-year at 5.43%. $183B of coupon supply lands Monday and Tuesday and puts are cheap (IV rank 23). A close below $79.80 (the 20-day closing low) is the trigger; targets $78, then $77.11 (the one-year closing low). Risk: Wednesday's growth data were weak (durable goods −1.6%, new home sales at a four-year low, confidence 92.2), which can bid bonds; Tuesday's 20-year auction drew a 2.80 bid-to-cover; this trade is correlated with the IWM hedge, so size the two together. Invalid on a close above $81 (above the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $82C / buy $83C (mids 0.245 − 0.135) · Jan 15 '27 · credit $0.11 · capital ~$89 · max profit ~$11 · BE $82.11 · R:R 1:0.12 · POP ~80% · exit +50% (buy back ~$0.06) / stop on a close through $82 or a close above $81; close by Jan 8 (7 days to expiry) — income tier: short strike 1.03σ above spot (Δ 0.20), $1.15 above the 50-day ($80.85); a $1-wide spread with a small credit, so it is sized in multiples; the short call is out of the money, so the early-January distribution carries no early-assignment risk unless TLT trades through $82" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $80P / sell $78P (mids 0.775 − 0.175) · Jan 15 '27 · debit $0.60 · capital ~$60 · max profit ~$140 · BE $79.40 · R:R 1:2.33 · POP ~41% · exit +75–100% (~$1.05–1.20) / stop −50% (~$0.30) or a close above $81; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.47, 134k open interest), short leg at $78 (0.93σ, 50k open interest), above the $77.11 one-year low so the target is realistic; R:R above 1:2" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $79.5P (mid 0.555) · Jan 15 '27 · debit $0.56 · capital ~$56 · max profit open-ended (~$109 at the 1σ level $77.85) · BE $78.94 · R:R 1:1.95 at 1σ · POP ~33% · exit +75–100% (~$0.98–1.12) / stop −50% (~$0.28) or a close above $81; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 23; Δ −0.38 with 22 days to expiry; a small-premium bet that supply and data push TLT to the $77–78 lows" },
    ] },
  { ticker: "IWM", name: "iShares Russell 2000 ETF (index hedge)", rank: 3, spot: "$266.77 (prior close Wed Dec 23, +0.45%; cash pre-market not yet open at ~2 am ET; overnight ~$267.34 (+0.21%, 1:56 am ET), within 1% of the close so premiums are Wednesday's closing mids) [Yahoo chart data ($266.77) / OptionCharts ($266.78)]", sentiment: "Bearish",
    catalyst: "Portfolio hedge into a hiking Fed and weakening domestic data: 10-year 5.03%, January hike 83–86% priced · Dec 23 data: durable goods −1.6% with core capital goods orders −1.5%, new home sales 562K (lowest since Sep 2022) · consumer confidence 92.2 on Dec 22 with expectations at 73.8 · regional banks near their 52-week low (KRE $61.01, RSI 26) · 2- and 5-year auctions Dec 28, 7-year Dec 29, FOMC minutes Dec 30 (CONFIRMED, federalreserve.gov), JOLTS Jan 5 and jobs report Jan 8 (CONFIRMED, bls.gov), ISM Jan 4–5 (EST.), CPI Jan 13; all before expiry · no earnings · quarterly distribution was paid in December per earlier editions; none expected before expiry (EST., not re-sourced this run)",
    iv: "IV ~14.7% ATM (Jan 15; 267P 14.7%, 264P 15.5%, 257P 18.1%, 277C 13.5%, 282C 13.9%) · 30-day IV 14.9%, IVR 0 (the lowest reading of the past year; range 15.0–34.2%) [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$9.63 (±3.6%, 22 days)",
    liq: "A — 30d avg ~1.88M contracts/day (Wed 1.39M, put/call volume 1.34), 20d avg ~24.3M shares/day; OI 1,999 on the 277C, 1,301 on the 282C, 2,240 on the 267P, 4,571 on the 257P, 2,183 on the 264P; legs 1.4–6.9% wide ($0.02–0.05) at the Dec 23 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck: $265.58 → $266.77 (+0.45%) since yesterday's edition, slightly against: the put spread and long put are likely at a small loss and the call credit spread is near its entry value. Small caps are still the weakest index: the Russell 2000 gained 0.44% on a day the S&P 500 rose 0.82%, and IWM is 2.1% under its 50-day ($272.42) and 4.8% under its 200-day ($280.30), RSI 47. Wednesday added weak orders and housing data to a 5% 10-year, and protection is the cheapest it has been in a year (IV rank 0). The hedge triggers on a close below $264; targets $257 (the Dec 15 closing low was $256.57). Risk: this is a hedge, not a forecast: the Santa-rally window opens today, 409 S&P 500 stocks rose on Wednesday, the trade truce was extended, and futures are +0.2% overnight. Invalid on a close above $277 (the December closing high, $276.97). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $277C / buy $282C (mids 0.765 − 0.29) · Jan 15 '27 · credit $0.48 · capital ~$452 · max profit ~$48 · BE $277.48 · R:R 1:0.11 · POP ~84% · exit +50% (buy back ~$0.24) / stop on a close through $277 (the short strike and the invalidation level); close by Jan 8 (7 days to expiry) — income tier: short strike 1.06σ above spot (Δ 0.16), at the December closing high and above the 50-day; profits if IWM simply stays below $277; small credit, so size it as a hedge overlay" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $267P / sell $257P (mids 3.545 − 1.175) · Jan 15 '27 · debit $2.37 · capital ~$237 · max profit ~$763 · BE $264.63 · R:R 1:3.22 · POP ~42% · exit +75–100% (~$4.15–4.74) / stop −50% (~$1.19) or a close above $277; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.46), short leg at $257 (1.02σ), just above the Dec 15 closing low; R:R above 1:3 because implied volatility is at a one-year low" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $264P (mid 2.495) · Jan 15 '27 · debit $2.50 · capital ~$250 · max profit open-ended (~$436 at the 1σ level $257.14) · BE $261.50 · R:R 1:1.74 at 1σ · POP ~30% · exit +75–100% (~$4.38–5.00) / stop −50% (~$1.25) or a close above $277; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 0; Δ −0.35 with 22 days to expiry; the pure hedge, loses only the premium if the rally resumes" },
    ] },
  { ticker: "TSLA", name: "Tesla", rank: 4, spot: "$394.02 (prior close Wed Dec 23, +0.47%; cash pre-market not yet open at ~2 am ET; overnight ~$394.45 (+0.11%, 1:56 am ET), within 1% of the close so premiums are Wednesday's closing mids) [Yahoo chart data ($394.02) / OptionCharts ($394.02)]", sentiment: "Bullish",
    catalyst: "Q4 production and deliveries ~Sat Jan 2 (EST.: Tesla has not confirmed; a weekend release is priced Mon Jan 4) · Visible Alpha consensus ~477K against sell-side trackers of 482.5K–510K (Goldman ~510K, Deutsche Bank 495K, UBS ~485K, Morgan Stanley 484.7K, Piper Sandler 482.5K); Q4 2025 was 418,227 · analysts: Buy consensus from 47 analysts, average target $407.37 [stockanalysis]; UBS is Neutral with a $430 target · Q4 earnings Jan 27 AMC (EST., stockanalysis), after expiry; cons. EPS n/a · macro before expiry: FOMC minutes Dec 30, jobs report Jan 8, CPI Jan 13 · no dividend",
    iv: "IV ~36.5% ATM (Jan 15; 395C 37.0%, 410C 35.6%, 420C 35.6%, 355P 40.6%, 345P 42.4%) · 30-day IV 36.8%, IVR 0 (the lowest reading of the past year; range 36.8–63.3%) [OptionCharts] · deliveries are the binary before expiry; implied move for the report n/a, historical reaction not sourced · 1σ to Jan 15 ±$35.3 (±9.0%, 22 days)",
    liq: "A — 30d avg ~1.68M contracts/day (Wed 1.98M, put/call volume 0.65), 20d avg ~34.8M shares/day; OI 1,973 on the 355P, 4,190 on the 345P, 3,627 on the 395C, 15,876 on the 420C, 10,243 on the 410C; legs 2.8–8.6% wide ($0.15–0.70) at the Dec 23 close [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing AMZN (bullish, $272.83 → $273.24, +0.15%, flat; its ideas are near entry value and the thesis is intact, but it is the same megacap-momentum bet as Meta, so the slot goes to a dated catalyst in a different industry). Tesla reports deliveries in about nine days with every sell-side tracker retrieved above the consensus, and options are at their cheapest of the past year (IV rank 0), so defined-risk upside is inexpensive. The stock is +8.4% in five sessions, 3.0% above its 50-day ($382.44) and 4.0% above its 200-day ($378.99), RSI 56, short interest 2.0% of float. Target $420–425 (the 20-day closing high is $424.76). Risk: the lean rests on one signal; Piper cut its estimate on weak China demand and Goldman's 510K needs a strong December; Q4 2025 deliveries missed; forward P/E is 184 and the average analyst target is only 3% above spot. Invalid on a close below $378 (under both moving averages). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $355P / buy $345P (mids 2.85 − 1.86) · Jan 15 '27 · credit $0.99 · capital ~$901 · max profit ~$99 · BE $354.01 · R:R 1:0.11 · POP ~87% · exit +50% (buy back ~$0.50) / stop on a close through $355 or a close below $378; close by Jan 8 (7 days to expiry) — income tier: short strike 1.10σ below spot (Δ −0.13) and $24 under the 200-day; it is held through the deliveries report by design, so it loses if a miss drives TSLA more than 10% lower" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $395C / sell $420C (mids 14.65 − 5.325) · Jan 15 '27 · debit $9.33 · capital ~$933 · max profit ~$1,567 · BE $404.33 · R:R 1:1.68 · POP ~37% · exit +75–100% (~$16.33–18.66) / stop −50% (~$4.67) or a close below $378; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.52), short leg at $420 (0.74σ, 15.9k open interest), just under the 20-day closing high ($424.76); expires 13 days after the expected report; R:R above 1:1.6" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $410C (mid 8.1) · Jan 15 '27 · debit $8.10 · capital ~$810 · max profit open-ended (~$1,123 at the 1σ level $429.33) · BE $418.10 · R:R 1:1.39 at 1σ · POP ~24% · exit +75–100% (~$14.18–16.20) / stop −50% (~$4.05) or a close below $378; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 0; Δ 0.36 with 22 days to expiry and 10.2k open interest; needs a clear beat and a push through $418" },
    ] },
  { ticker: "USO", name: "United States Oil Fund", rank: 5, spot: "$137.47 (prior close Wed Dec 23, −3.59%; cash pre-market not yet open at ~2 am ET; overnight ~$136.48 (−0.72%, 1:56 am ET), within 1% of the close so premiums are Wednesday's closing mids) [Yahoo chart data ($137.47) / OptionCharts ($137.47)]", sentiment: "Bearish",
    catalyst: "Failed breakout in crude: February WTI −3.6% to $81.29 and Brent −3.5% to $90.65 on Dec 23, erasing Tuesday's three-week high after President Trump said there is no immediate plan on Iran · EIA Dec 23: crude +0.83M bbl against a forecast draw of 0.76M, gasoline +0.9M, distillates +1.7M · next EIA report Wed Dec 30 (CONFIRMED, eia.gov) and Jan 6 (EST.) · OPEC+: no January meeting; 2027 quotas frozen at December levels with the decision postponed to Jun 6, 2027, and analysts see a 2027 surplus of 1.5M–5M b/d · no earnings, no dividend",
    iv: "IV ~33% ATM (Jan 15; 138P 32.9%, 135P 33.1%, 130P 34.2%, 148C 34.5%, 150C 35.2%) · 30-day IV 34.0%, IVR 7 (one-year range 27.1–128.2%) [OptionCharts] · no earnings; Gulf headlines and weekly inventories are the binaries, implied move n/a · 1σ to Jan 15 ±$11.14 (±8.1%, 22 days)",
    liq: "A — 30d avg ~101k contracts/day (Wed 81k, put/call volume 0.83), 20d avg ~2.4M shares/day (Wed 2.8M); OI 564 on the 148C, 6,275 on the 150C, 529 on the 138P, 3,114 on the 130P, 1,518 on the 135P; legs 4.3–8.1% wide ($0.08–0.20) at the Dec 23 close [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing XOM (bullish, $158.67 → $159.18, +0.32%, flat; closed near breakeven because Wednesday's 3.6% drop in crude removed the catalyst the play rested on). The same evidence now points the other way for oil itself: Tuesday's spike to a three-week high failed within a day, inventories rose across crude, gasoline and distillates against an expected draw, OPEC+ has no meeting until June, and USO sits 5.8% under its 50-day ($145.89), RSI 49. Puts are cheap (IV rank 7). Targets $134.88 (the 200-day), then $130; the 20-day closing low is $127.39. Risk: attacks on tankers and Gulf energy facilities are continuing and one escalation headline can add $3 to crude overnight, as it did on Tuesday; USO is still 1.9% above its 200-day, so the first target is support, not open air; oil equities did not confirm the drop (XLE +0.15%). Invalid on a close above $146 (above the 50-day and the 20-day closing high of $145.46). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $148C / buy $150C (mids 1.39 − 1.115) · Jan 15 '27 · credit $0.28 · capital ~$172 · max profit ~$28 · BE $148.28 · R:R 1:0.16 · POP ~79% · exit +50% (buy back ~$0.14) / stop on a close through $148 or a close above $146; close by Jan 8 (7 days to expiry) — income tier: short strike 0.95σ above spot (Δ 0.21), about the 1σ level and $2 above the 50-day and the 20-day closing high; a $2-wide spread with a small credit, sized in multiples; the $155 call would make a wider spread but is 13.5% wide and fails the gate" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $138P / sell $130P (mids 4.7 − 1.725) · Jan 15 '27 · debit $2.98 · capital ~$298 · max profit ~$502 · BE $135.02 · R:R 1:1.68 · POP ~43% · exit +75–100% (~$5.22–5.96) / stop −50% (~$1.49) or a close above $146; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.50), short leg at $130 (0.67σ, 3.1k open interest), above the 20-day closing low ($127.39) so the target is realistic; R:R near 1:1.7" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $135P (mid 3.3) · Jan 15 '27 · debit $3.30 · capital ~$330 · max profit open-ended (~$537 at the 1σ level $126.33) · BE $131.70 · R:R 1:1.63 at 1σ · POP ~31% · exit +75–100% (~$5.78–6.60) / stop −50% (~$1.65) or a close above $146; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 7; Δ −0.39 with 22 days to expiry; pays if crude follows through below the 200-day, loses only the premium on a new Gulf spike" },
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
// today line sits on the boundary between Dec 24 and Dec 25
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Thursday, Dec 24 2026 — trading-day edition (half session, 1 pm ET close), built ~2 am ET (cash pre-market not yet open; overnight ~1:56 am ET: S&amp;P futures +0.15%, Nasdaq-100 futures +0.03%); stock and option quotes = Wed Dec 23 close (S&amp;P 500 +0.82% to 7,378.44); regime NEUTRAL</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 24)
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
