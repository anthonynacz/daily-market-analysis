import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Wednesday, December 23, 2026 — trading-day edition, built ~2 am ET (cash pre-market not yet open; overnight quotes ~2:02 am ET used instead).
 * Stock and ETF closes, 20-day volume, moving averages and RSI computed from one year of Yahoo daily closes (Tue Dec 22 close) and cross-checked
 * against OptionCharts. Option bid/ask, open interest, volume, per-strike IV and delta from the OptionCharts chain (Jan 15 '27, Dec 22 close);
 * IV rank and 30-day option volume from OptionCharts. 1σ and POP use 23 days (Wed Dec 23 → Jan 15). Overnight quotes were within 1% of the close
 * for all five plays (META, AMZN, TLT, IWM, XOM), so every premium is Tuesday's closing mid; none is re-estimated.
 * Regime: NEUTRAL (S&P 500 7,318.07, +6.2% in five sessions but 1.4% under its 50-day and 0.9% under its 200-day; VIX 17.35 vs VIX3M 20.13;
 * 10-year 5.01%, 2-year 4.85%, dollar index 106.3; Nasdaq-100 futures −0.5% overnight; November PCE due 8:30 am ET).
 * Window: last 3 days (Dec 20) → coming 2 weeks (Jan 6).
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

// 18-day axis: Dec 20 .. Jan 6 (last 3 days → coming 2 weeks). Today = index 3 (Dec 23).
const DAYS = [
  { idx: 0, date: "Dec 20", dow: "Sun" },
  { idx: 1, date: "Dec 21", dow: "Mon" },
  { idx: 2, date: "Dec 22", dow: "Tue" },
  { idx: 3, date: "Dec 23", dow: "Wed" }, // TODAY
  { idx: 4, date: "Dec 24", dow: "Thu" },
  { idx: 5, date: "Dec 25", dow: "Fri" },
  { idx: 6, date: "Dec 26", dow: "Sat" },
  { idx: 7, date: "Dec 27", dow: "Sun" },
  { idx: 8, date: "Dec 28", dow: "Mon" },
  { idx: 9, date: "Dec 29", dow: "Tue" },
  { idx: 10, date: "Dec 30", dow: "Wed" },
  { idx: 11, date: "Dec 31", dow: "Thu" },
  { idx: 12, date: "Jan 1", dow: "Fri" },
  { idx: 13, date: "Jan 2", dow: "Sat" },
  { idx: 14, date: "Jan 3", dow: "Sun" },
  { idx: 15, date: "Jan 4", dow: "Mon" },
  { idx: 16, date: "Jan 5", dow: "Tue" },
  { idx: 17, date: "Jan 6", dow: "Wed" },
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
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Sun Dec 20 (markets closed): the Senate passed the chip export-control package by unanimous consent. The Export Controls Modernization Act combines four earlier proposals (AI OVERWATCH, Chip Security, BLADE and MATCH Acts); it limits the administration's ability to license advanced AI chips to China, adds anti-smuggling safeguards and gives Congress oversight of licences. Nvidia's first session afterwards was flat (+0.16% Monday), so the reaction is scored mixed [CNBC; Kharon; Barchart via Yahoo Finance; Yahoo chart data]", tickers: "NVDA · SMH · AMAT · LRCX",
    rec: "HOLD: the weekend vote alone did not move Nvidia; the selling came with the House vote and the S&P rating cut (see Dec 21–22). No action on this item by itself." },
  { id: "t2", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 21: the House passed the Export Controls Modernization Act 331–0, sending it to the President. Chip-equipment makers led the decline: KLA −3.78% to $147.04, Applied Materials −3.20%, Lam Research −3.07%, Qualcomm −2.19%, AMD −1.54% to $504.94; SMH −0.99% to $465.93 [CNBC; SCMP; Yahoo chart data]", tickers: "KLAC · AMAT · LRCX · SMH · AMD · QCOM",
    rec: "AVOID new longs in chip equipment until the bill's fate is known: these names fell another 5–6% on Tuesday and sit 15–17% under their 50-day averages." },
  { id: "t3", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 21: megacaps led a fourth straight gain. Alphabet +2.72% to $290.16, Broadcom +2.24% to $399.79, Amazon +1.98% to $269.62, Microsoft +1.46%, Meta +1.41% to $722.49, Apple +1.26%; S&P 500 +0.66% to 7,349.16 and Nasdaq Composite to 25,017.28 [Zacks; Yahoo chart data]", tickers: "GOOGL · META · AMZN · MSFT · AAPL · AVGO",
    rec: "HOLD winners: Meta and Amazon extended to new 20-day closing highs again on Tuesday while chips fell, which is the relative strength the bullish plays rest on." },
  { id: "t4", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 21: the Nasdaq-100 reconstitution took effect. Anthropic fell 4.24% to $148.50 on its first day in the index; AST SpaceMobile rose 16.75% to $32.83 (up as much as 26% intraday), the largest move among tracked AI and tech names; General Motors, another addition, rose 7.44% to $91.43 [Yahoo Finance / Investopedia headline; FourWeekMBA; Yahoo chart data]", tickers: "ANT · ASTS · GM",
    rec: "WATCH: Anthropic lost another 7.17% on Tuesday (two-day −11%); do not chase index-inclusion moves, they reversed within a session for ASTS as well." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 22: chips sold off hard and ended the four-day rally. PHLX Semiconductor index −4.57% to 9,662.63; Nvidia −4.60% to $134.93 on about 199M shares after S&P Global Ratings cut its long-term credit rating one notch to AA− from AA with a negative outlook (governance, internal controls and possible export-control violations under investigation); KLA −5.88%, AMD −5.80% to $475.64, Lam −5.78%, Applied −5.60%, SMH −4.74% to $443.85, Intel −3.94%, Micron −3.26%, TSMC ADR −3.06%, Broadcom −2.71%; XLK −2.28% [CEO Economy; Motley Fool; Eurasia Business News; Yahoo chart data]", tickers: "NVDA · SMH · AMD · KLAC · LRCX · AMAT · MU",
    rec: "SELL rallies / AVOID: Nvidia is 20.9% under its 50-day and SMH 7.9% under. Do not open new bearish positions here either: the President may not sign the bill (next item), which would squeeze shorts." },
  { id: "t6", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Tue Dec 22: the President was noncommittal on the chip bill: 'We'll see' when asked whether he will sign, and he told the Wall Street Journal he has reservations because it could push chip stocks down. Both chambers have left Washington, so declining to sign could kill the bill without a formal veto (a pocket veto); no report says he intends that. China rejected the legislation and warned of countermeasures, with no specifics. Nvidia rose 0.67% after hours and was $133.65 (−0.85%) overnight at 2:02 am ET [CNBC; ABC News; BigGo Finance; Eurasia Business News; OptionCharts]", tickers: "NVDA · SMH · AMAT · LRCX · KLAC",
    rec: "WATCH: this turns the bill into a two-way binary. A signature is largely priced after two days of selling; a pocket veto would be the surprise and would lift chips sharply. Yesterday's bearish Nvidia play is closed for that reason." },
  { id: "t7", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 22: recent-listing and space names were sold with tech. Anthropic −7.17% to $137.85; Rocket Lab −7.98% to $56.24; AST SpaceMobile −8.25% to $30.12, giving back half of Monday's jump; SpaceX −0.94% to $150.35 even though Starship Flight 16 recovered both stages, including the first catch of the Super Heavy booster (analysts also cite a recent lock-up expiry) [CEO Economy; Motley Fool; HeyGoTrade; Yahoo chart data]", tickers: "ANT · RKLB · ASTS · SPCX",
    rec: "AVOID: high-beta listings are trading on supply and sentiment, not news; Anthropic faces another lock-up tranche around Jan 5 (see below)." },
  { id: "t8", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 22: megacap platforms held up while chips fell. Meta +1.32% to $732.04, a fourth straight 20-day closing high, even as KeyBanc trimmed its target to $880 from $905 (Overweight kept) on higher AI infrastructure costs; Stifel reiterated Buy ($765) on Monday; Amazon +1.19% to $272.83, also a 20-day closing high; XLC +0.87% to $116.23; Alphabet −0.08%, Microsoft +0.03%, Apple −0.14% [Investing.com; Benzinga; stockanalysis; Yahoo chart data]", tickers: "META · AMZN · XLC · GOOGL · MSFT",
    rec: "BUY on strength with defined risk: Meta is 12.7% above its 50-day and Amazon 6.2% above; both option plays are carried and re-struck (see Top Option Plays)." },
  { id: "t9", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 23 (as of ~2 am ET; the cash pre-market opens at 4 am): Nasdaq-100 futures −0.48% (27,679.75), S&P 500 futures −0.21% (7,367.75), Russell 2000 futures −0.11%. Overnight quotes at 2:02 am ET: QQQ $666.37 (−0.42%), Nvidia $133.65 (−0.85%), Meta $727.98 (−0.57%), Amazon $272.00 (−0.26%), Tesla $388.54 (−0.92%). The chip bill is on the President's desk with no signing announced [Yahoo futures; OptionCharts overnight quotes; Eurasia Business News]", tickers: "QQQ · NVDA · SMH · META",
    rec: "WATCH: thin holiday tape. A signing statement or a veto signal can arrive at any time; keep chip exposure small and defined-risk until it does." },
  { id: "t10", ind: "tech", dayIdx: 13, future: true, impact: 3, dir: "MIXED",
    headline: "Sat Jan 2 (ESTIMATED: the Constitution gives the President ten days, Sundays excepted, to sign or return a bill; the presentment date has not been published, so the deadline falls around Jan 2–4): last day for action on the Export Controls Modernization Act. With Congress adjourned, an unsigned bill would lapse. Reaction history and skew were not sourced, and the two outcomes point in opposite directions [CNBC; BigGo Finance; ABC News]", tickers: "NVDA · SMH · AMAT · LRCX · KLAC",
    rec: "WATCH: signature → chip equipment and Nvidia likely retest Tuesday's lows; no signature → a sharp relief rally. Neither side has an evidence edge, so no lean is set." },
  { id: "t12", ind: "tech", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5: CES media day 2. Waymo co-CEO Tekedra Mawakana keynotes at 6:30 pm PT / 9:30 pm ET at the Venetian. One schedule lists AMD at 10:00 am PT and Intel at 3:00 pm PT that day, but other sources place Lisa Su and Lip-Bu Tan only at Lenovo's Jan 6 event, so those slots are unconfirmed (ESTIMATED). No Nvidia or Jensen Huang keynote appears in any schedule retrieved. AMD closed Tuesday at $475.64 (−5.80%) [The Shortcut; freshcalendars; lasvegaswonders]", tickers: "AMD · INTC · GOOGL · NVDA",
    rec: "WATCH AMD around CES: it is 2.9% under its 50-day after Tuesday's drop; a product-led bounce is possible but the export bill dominates." },
  { id: "t13", ind: "tech", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Jan 5 (ESTIMATED: third-party summaries of the Nov 18 prospectus; not checked against the SEC filing): Anthropic's next lock-up tranche, up to 303M shares (174M Class A and 129M Class N), the same size as the Dec 15 release. Further releases of up to 353M shares follow on Jan 19 and Feb 2. The stock rose 4.88% on the Dec 15 release (this repo's lean log), one observation, so no lean is set. ANT closed Tuesday at $137.85 against an $83 IPO price [everything-pr; hyperbook; regardsofwallstreet]", tickers: "ANT",
    rec: "WATCH: supply events with the stock still 66% above its IPO price; the December tranche was absorbed, so do not assume a drop. Stand aside into the date." },
  { id: "t14", ind: "tech", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: CES 2027 show floor opens (Jan 6–9). Qualcomm's Cristiano Amon keynotes at 10:40 am PT; Lenovo's Tech World at Sphere at 5:00 pm PT features AMD's Lisa Su and Intel's Lip-Bu Tan (ESTIMATED: secondary schedules that conflict on some times) [freshcalendars; The Shortcut; exposheet]", tickers: "QCOM · AMD · INTC · LNVGY",
    rec: "WATCH: Qualcomm (−2.03% Tuesday to $161.79) and Intel (−3.94% to $56.87) are both bill-exposed; CES headlines are secondary to Washington." },
  { id: "e1", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 21: energy firmed for a fourth session. XLE +0.83% to $60.55; Chevron +1.85% to $204.29; Exxon +1.03% to $155.90; USO +0.97% to $137.94. Vistra rose 6.46% to $148.90 on an agreement with Amazon and X-energy to study a 960 MW nuclear project; X-energy was up about 18% pre-market [StockTitan; Seeking Alpha movers; Yahoo chart data]", tickers: "XLE · CVX · XOM · VST · USO",
    rec: "HOLD energy: the bounce from the Dec 15 closing low ($56.96 on XLE) had breadth; Tuesday's oil spike extended it." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 22: crude jumped more than 3% to a near three-week high. February Brent settled at $93.90 (+$3.29, +3.6%) and WTI at $84.34 (+$2.67, +3.3%; another report shows +$2.86). Drivers: the Houthis claimed attacks on Saudi energy facilities, Iran's Revolutionary Guards said four tankers were ablaze near the Strait of Hormuz, vessels were struck near the UAE and at Basra, and Kuwait's army reported an Iranian drone attack. Exxon +1.78% to $158.67, Chevron +1.96% to $208.29, XLE +1.49% to $61.45, USO +3.37% to $142.59 [Nation Thailand / Reuters; Eurasia Business News; Bloomberg headline; Yahoo chart data]", tickers: "USO · XOM · CVX · XLE",
    rec: "BUY dips in large-cap energy with defined risk: Exxon is back above its 200-day ($157.59) with crude at a three-week high (new play, see Top Option Plays). Risk: one de-escalation headline reverses the move." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Tue Dec 22, after the close: President Trump met Israel's prime minister Gadi Eisenkot at Mar-a-Lago and said the US and Israel are 'not looking for anything immediate' and have 'no immediate plan at all' on Iran. Brent eased to about $93.42 afterwards; overnight WTI is $83.49 (−1.01%) and USO $140.83 (−1.26%) at 2:02 am ET. The statement came after the US close, so the cash reaction is still pending [The Statesman; Newsquawk; Yahoo futures; OptionCharts]", tickers: "USO · XLE · XOM · LMT",
    rec: "HOLD: no strike plan removes the tail, but the shipping attacks that lifted crude are continuing; a giveback of about 1% against a 3.3% gain leaves the trend up." },
  { id: "e4", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 22: gold fell for a third straight session. Spot touched $3,567.71, the lowest since Nov 27, then recovered to about $3,601 by the evening after the weak consumer-confidence reading; silver fell 1.5–2.5%. GLD −0.81% Monday and −0.49% Tuesday to $329.68, 6.8% under its 50-day and 2.1% above its one-year closing low ($322.87) [Kitco via Eurasia Business News; Yahoo chart data]", tickers: "GLD · SLV · GDX",
    rec: "HOLD / take profits on bearish gold positions: the target is only about 2% away and Tuesday's intraday reversal shows buyers near the lows. Yesterday's GLD play is closed in profit." },
  { id: "e5", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 23: EIA weekly petroleum status report. Schedules conflict for the holiday week: one calendar keeps the standard Wednesday 10:30 am ET slot, another moves it to Thursday Dec 24 at 11:00 am ET (ESTIMATED; the EIA holiday table retrieved covers only 2025). No API inventory figure for Tuesday was found. Natural gas is $3.53, −9.6% in five sessions [tradingnewsterminal; marlinfx; eia.gov; Yahoo futures]", tickers: "USO · UNG · XLE",
    rec: "WATCH: inventory data matters less than Gulf headlines this week; treat a draw as a second-order positive for the energy play." },
  { id: "e6", ind: "energy", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30 – Thu Dec 31: EIA weekly petroleum report (ESTIMATED: standard Wednesday 10:30 am ET; a holiday shift is possible) and natural-gas storage (ESTIMATED: standard Thursday 10:30 am ET). No OPEC+ meeting date for the window was found: the search returned only 2025–26 statements, in which the eight producers said they meet monthly [eia.gov; opec.org statements via search]", tickers: "USO · UNG · XLE · XOM",
    rec: "WATCH: with WTI near $84, a second straight weekly gain would put the 50-day ($88.66) in play; no lean without a sourced signal." },
  { id: "h1", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 21: Viking Therapeutics −27.72% to $28.03 (a market digest shows $28.39, −26.8%), among the day's largest decliners; the cause was not re-sourced this run (yesterday's edition tied it to AbbVie licensing a rival obesity portfolio). AbbVie +0.76% to $287.33 [StockMarketWatch digest; Seeking Alpha movers; Yahoo chart data]", tickers: "VKTX · ABBV · LLY",
    rec: "AVOID Viking: it lost another 0.43% on Tuesday with no bounce; takeover premium is gone." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 22: the FDA granted accelerated approval to Gilead's CAR-T therapy Zenddmya (anito-cel, acquired with Arcellx for about $7.8B) for multiple myeloma after at least three prior lines, a day before its Dec 23 goal date. Gilead +3.76% to $161.51 on 1.15x volume. Legend Biotech, partner on rival Carvykti, −12.14% to $17.16 on 2x volume (another source shows −14.03% to $16.79); Oppenheimer called it the worst case for Carvykti, while TD Cowen said Zenddmya's safety may be less differentiated than expected [Investing.com via Yahoo Finance; BioPharmCatalyst; TipRanks; Yahoo chart data]", tickers: "GILD · LEGN · JNJ · BMY",
    rec: "HOLD Gilead: the approval was expected and the stock is still 2.2% under its 50-day; AVOID Legend until Carvykti share data arrives. Gilead options trade about 12k contracts a day, below this report's liquidity gate." },
  { id: "h4", ind: "health", dayIdx: 2, future: false, impact: 1, dir: "MIXED",
    headline: "Tue Dec 22: health care lagged again. XLV +0.27% to $178.54, 1.7% under its 50-day and +1.5% in five sessions against +6.2% for the S&P 500; Eli Lilly +0.55% to $1,321.72, Pfizer +0.61% to $26.27 (RSI 36), UnitedHealth −1.32% to $344.11 [Yahoo chart data]", tickers: "XLV · LLY · PFE · UNH",
    rec: "HOLD: the sector is neither leading nor breaking; XLV options trade about 28k contracts a day, too thin at the strikes for a play." },
  { id: "h5", ind: "health", dayIdx: 7, future: true, impact: 1, dir: "MIXED",
    headline: "Sun Dec 27 (ESTIMATED: one aggregator only): FDA goal date listed for Praxis Precision Medicines' relutrigine. It falls on a Sunday, so any action would come Dec 24 or Dec 28. Yesterday's edition listed a Viatris meloxicam date on the same day; neither was confirmed against a company filing this run [askdona FDA calendar]", tickers: "PRAX · VTRS",
    rec: "WATCH only: single-source date and a single-outcome binary; no position." },
  { id: "h6", ind: "health", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Jan 1 (markets closed): Medicare's negotiated prices for 15 more Part D drugs take effect, including semaglutide at $274 per 30-day supply against a 2024 list price of $959; Calquence, Ofev and Ibrance take the largest cuts. Discounts range from 38% to 85%; estimates of the saving differ (36% or about $8.5B per Reuters; 44% or $12B per BioPharma Dive) [KFF; Reuters via Yahoo; BioPharma Dive]", tickers: "NVO · PFE · AZN · AMGN",
    rec: "HOLD: the prices have been public for a year, so Jan 1 is not new information for the stocks." },
  { id: "h8", ind: "health", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 (ESTIMATED: tracker listing): FDA goal date for ImmunityBio's Anktiva plus BCG in BCG-unresponsive bladder cancer; yesterday's edition recorded this date as possibly moot, so it remains unresolved. The 45th J.P. Morgan Healthcare Conference follows on Jan 11–14 in San Francisco (dates per several law-firm listings and J&J's release for its Jan 11 presentation), the usual venue for pre-announcements [theraradar; jnj.com; Bass Berry & Sims]", tickers: "IBRX · XBI · JNJ",
    rec: "WATCH: single-outcome FDA binaries are capped at low confidence and this one is unconfirmed; the conference week is the larger sector catalyst." },
  { id: "f1", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Mon Dec 21: a fourth straight gain. S&P 500 +0.66% to 7,349.16; Nasdaq Composite to 25,017.28; SPY +0.56% to $731.48, DIA +0.41%, IWM +0.29% to $267.59; XLC +1.09% led and XLP −2.11% lagged [Zacks; Yahoo chart data]", tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD: the streak ended Tuesday with the S&P 500 still under its 50-day (7,419.99) and 200-day (7,385.07); that overhead band is the level to clear." },
  { id: "f2", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 22: stocks fell for the first time in five sessions. S&P 500 −0.42% to 7,318.07; Nasdaq Composite −1.08% to 24,745.98; Nasdaq-100 −1.33% to 27,528.26; Dow −0.04% to 49,781.23; Russell 2000 −0.70% to 2,676.87 (2.4% under its 50-day, 5.1% under its 200-day); VIX 17.35 against a three-month VIX of 20.13. Technology −2.1% while most other sectors rose; of 44 tracked large caps 18 rose and 25 fell. FMC −12.34% to $3.34 after suspending its dividend [CEO Economy; Eurasia Business News; Schwab; Yahoo chart data]", tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD with a hedge: regime NEUTRAL. The index is 1.4% under its 50-day and 0.9% under its 200-day; small caps are weakest, which is why the IWM hedge is carried." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 22: Conference Board consumer confidence fell 10.2 points to 92.2 in December from 102.4, against forecasts of 101.6–102.0, the steepest drop in years. The expectations index fell to 73.8, under the 80 level the Board ties to recession risk; present situation −11.4 to 119.9. The Board cited equity losses, higher rates signalled by the Fed, persistent inflation and weaker job perceptions. SPY −0.38%; XRT +0.04% [Conference Board via PR Newswire; Advisor Perspectives; stockanalysis; Yahoo chart data]", tickers: "SPY · XRT · XLY · IWM",
    rec: "WATCH: a confidence shock with the Fed still hiking is a stagflation mix; it supports the small-cap hedge and argues against adding cyclical consumer longs." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: Treasury sold $13B of reopened 20-year bonds at 5.440% (5.459% in November), a 0.1 bp tail to the 5.439% when-issued yield; bid-to-cover 2.80 (2.63 prior), indirects 61.55%, dealers 6.3% (13.1% prior). Yields barely moved: 10-year 5.01–5.02%, 2-year 4.85%, 30-year 5.41%; TLT −0.13% to $79.88, a sixth straight lower close [Newsquawk; mlq.ai; Helious; CEO Economy; Yahoo chart data]", tickers: "TLT · IEF · SPY",
    rec: "WATCH: demand was fine, yet the long bond still closed lower; $183B of 2-, 5- and 7-year notes follow on Dec 28–29 (new bearish TLT play)." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 22 BMO: Paychex FQ2 adjusted EPS $1.30 against a $1.29 consensus; revenue $1.63B (+4%) against $1.64B; management raised its fiscal 2027 outlook for PEO and Insurance on double-digit growth there. PAYX +1.90% to $109.50 on 2.2x volume, still 3.4% under its 50-day [GlobeNewswire company release; AP via Yahoo Finance; Yahoo chart data]", tickers: "PAYX · ADP",
    rec: "HOLD: a one-cent beat with a revenue miss does not change the trend; small-business hiring commentary was steady, not strong." },
  { id: "f6", ind: "finance", dayIdx: 2, future: false, impact: 1, dir: "MIXED",
    headline: "Tue Dec 22 analyst calls: KBW cut Coinbase to Market Perform with a $104 target (from $221); the stock closed +0.26% at $97.08 as bitcoin rose about 5% to roughly $47,200 and IBIT gained 5.22%. Raymond James cut Chubb to Outperform (target $400 from $425; CB +1.06%) and raised Hartford to Strong Buy and Kemper to Outperform; StoneX raised Bank of Hawaii to Buy. JPMorgan +0.51% to $307.50; Bank of America −0.79%; KRE −0.15% to $60.61 (RSI 22, 0.6% above its 52-week low) [Benzinga; TipRanks / The Fly; Yahoo chart data]", tickers: "COIN · CB · JPM · KRE · IBIT",
    rec: "AVOID shorting regional banks at RSI 22 with short interest reported above 100% of shares; Coinbase held a downgrade, so no bearish play there either." },
  { id: "f7", ind: "finance", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Wed Dec 23, 8:30 am ET: November personal income and outlays with PCE inflation, and the Q3 GDP third estimate (both CONFIRMED, bea.gov). Consensus: core PCE +0.2% m/m and 3.3% y/y (prior +0.3%); headline flat m/m and 3.7% y/y; GDP 4.3%, unchanged. The Cleveland Fed nowcast of Dec 17 has core at 0.25% m/m and 3.36% y/y, so the risk is a core that rounds up. Futures price about an 85% chance of a 25 bp hike on Jan 27. Results are not out at the time of writing [bea.gov; Barchart via Yahoo Finance; StockTitan; CNBC via search]", tickers: "TLT · SPY · IWM · KRE",
    rec: "WATCH the core rounding: 0.3% m/m → yields up, TLT and IWM down (both bearish plays gain); 0.2% or lower → a relief bid in bonds and small caps. Wait for the print before entering either." },
  { id: "f8", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 23: durable goods for November at 8:30 am ET (consensus −0.5% after +0.2%; ex-transportation +0.4%); initial jobless claims at 8:30 am, moved up a day for the Christmas Eve federal closure according to CNBC and Briefs, though two calendars still show Thursday (ESTIMATED; consensus 190K, single source); new home sales at 10:00 am (consensus 655K after 701K, about −6%) [ActionForex; wforex; CNBC; macrobullseye]", tickers: "SPY · XLI · ITB · TLT",
    rec: "WATCH: second-tier next to PCE; new home sales matter most for builders after KB Home's miss." },
  { id: "f9", ind: "finance", dayIdx: 4, future: true, impact: 1, dir: "BULLISH", conf: 1,
    basis: "SPY rose in the last session before Christmas in 6 of the last 8 years (2018 −2.64%, 2019 0.00%, 2020 +0.39%, 2021 +0.62%, 2022 +0.58%, 2023 +0.20%, 2024 +1.11%, 2025 +0.35%) [Yahoo chart data]. One signal only; the +5.8% five-session run was not counted and raises the bar",
    headline: "Thu Dec 24 – Fri Dec 25: NYSE and Nasdaq close at 1:00 pm ET on Thursday (1:15 pm for eligible options) and are closed Friday for Christmas (CONFIRMED, nyse.com). Federal offices are closed Thursday. Overnight equity trading resumes Sunday Dec 27 at 9 pm ET [nyse.com; coinpaper]", tickers: "SPY · QQQ · IWM",
    rec: "HOLD: a low-volume half session with a positive seasonal lean; not a reason to add risk, and option spreads will be wide." },
  { id: "f10", ind: "finance", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 28: Treasury auctions $69B of 2-year and $70B of 5-year notes (sizes per the Treasury refunding table; dates per auction schedules) with the 10-year at 5.01%. Advance goods trade balance for November at 8:30 am ET (prior −$149.5B; consensus n/a). SPY rose on the first session after Christmas in 6 of the last 8 years, but the auctions are the event here and no bond-side signal was sourced [Treasury refunding statement; mondeumcapital; Census calendar via search; Yahoo chart data]", tickers: "TLT · SHY · SPY",
    rec: "WATCH the tails: $139B in one day in a holiday week is the test for the bearish TLT play; a strong pair of auctions is its main risk." },
  { id: "f11", ind: "finance", dayIdx: 9, future: true, impact: 1, dir: "MIXED",
    headline: "Tue Dec 29: Treasury auctions $44B of 7-year notes; the 2-, 5- and 7-year issues all settle Thursday Dec 31 (sizes per the refunding table) [Treasury refunding statement; mondeumcapital]", tickers: "TLT · IEF",
    rec: "WATCH: the 7-year is historically the weakest of the three; a tail would add to pressure on long bonds." },
  { id: "f12", ind: "finance", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 2:00 pm ET: minutes of the Dec 8–9 FOMC meeting, at which the Fed raised rates to 4.00–4.25% (date listed on the Federal Reserve's December calendar; a third-party calendar notes it is not formally confirmed). The next meeting is Jan 26–27 with a hike about 85% priced, so the minutes matter for how many more moves were discussed. BLS metro-area employment is at 10:00 am ET. No reaction history or skew was sourced [federalreserve.gov; regardsofwallstreet; bls.gov]", tickers: "TLT · SPY · IWM · KRE",
    rec: "WATCH: minutes that describe a January hike as the base case pressure TLT and IWM; any discussion of a pause would squeeze both bearish plays." },
  { id: "f13", ind: "finance", dayIdx: 11, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 31 – Fri Jan 1: last session of 2026 (no early close appeared in the NYSE holiday results retrieved; ESTIMATED full session); markets are closed Friday Jan 1 (CONFIRMED, nyse.com). SPY fell on the year's final session in 5 of the last 8 years, short of the 70% needed for a lean [nyse.com; Yahoo chart data]", tickers: "SPY · TLT",
    rec: "HOLD: year-end rebalancing flows are noise; the credit spreads on this page should not be opened in the final hour of the year." },
  { id: "f14", ind: "finance", dayIdx: 15, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Jan 4: first trading day of 2027. Construction spending for November at 10:00 am ET (CONFIRMED, census.gov). SPY rose on the first session of the year in 4 of the last 8 years, so there is no seasonal lean [census.gov; Yahoo chart data]", tickers: "SPY · XLI · VMC",
    rec: "HOLD: new-year inflows are not reliable; wait for ISM on Tuesday." },
  { id: "f15", ind: "finance", dayIdx: 16, future: true, impact: 3, dir: "MIXED",
    headline: "Tue Jan 5, 10:00 am ET: ISM manufacturing PMI for December (CONFIRMED: ISM's own notice names Jan 5; some calendars show Jan 4) and JOLTS job openings for November (CONFIRMED, bls.gov January schedule; day placement read from the page layout). Consensus n/a for both [ismworld.org; bls.gov]", tickers: "SPY · XLI · IWM · TLT",
    rec: "WATCH prices paid and new orders: a strong ISM with the Fed hiking is bad for bonds and small caps; a weak one after the confidence drop revives growth fears. Both bearish plays should be reviewed that morning." },
  { id: "f16", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6 and the days after: ISM services Thu Jan 7 at 10:00 am ET (CONFIRMED, ISM); trade balance and factory orders Thu Jan 7 (CONFIRMED, census.gov); December jobs report Fri Jan 8 at 8:30 am ET, CPI Wed Jan 13, PPI Thu Jan 14 (all CONFIRMED, bls.gov); FOMC Jan 26–27 (federalreserve.gov, tentative until confirmed). No ADP release date was found [ismworld.org; census.gov; bls.gov; federalreserve.gov]", tickers: "SPY · TLT · IWM · QQQ",
    rec: "WATCH: the jobs report and CPI both land before the Jan 15 expiry used on this page; the exit dates on each idea (Jan 5 and Jan 8) come before or on the jobs report by design." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Sun Dec 20: Disney's 'Avengers: Doomsday' opened to an estimated $365M domestically, a record (the previous high was $360M for 'Spider-Man: Brand New Day'), and about $975M worldwide, the second-largest global launch; critics' score 44%. Disney rose 1.25% on Monday and 1.09% on Tuesday to $132.15, 0.8% under its 52-week closing high of $133.17 [The Walt Disney Company; TheWrap; Yahoo chart data]", tickers: "DIS · CNK · IMAX",
    rec: "HOLD Disney: 9.5% above its 50-day with RSI 64; a close above $133.17 would be a breakout, but its January option quotes were too wide for this report's gate." },
  { id: "c2", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 21: staples, big-box retail and builders were sold on an up day. Target −4.58% to $159.19; XLP −2.11% to $87.26; Costco −1.00%; XRT −1.78% to $84.45; KB Home −4.61% to $37.70 and Lennar −1.78% ahead of KB Home's report; ITB −1.22% to $83.29 [Yahoo chart data; OptionCharts]", tickers: "TGT · XLP · XRT · KBH · LEN",
    rec: "HOLD / AVOID: staples recovered part of it Tuesday (XLP +0.80%, Target +0.91%); XLP put/call volume of 4.3 on Tuesday shows hedging demand, not a clean short." },
  { id: "c3", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Mon Dec 21: autos rallied. General Motors +7.44% to $91.43, Ford +5.40% to $12.50, Rivian +10.26% to $13.86; Tesla −0.46%. Tuesday reversed part of it: GM −2.33% to $89.30, Rivian −5.19%, Ford +0.16%, Tesla +0.16% to $392.16. The driver was not re-sourced this run [Seeking Alpha movers; Yahoo chart data]", tickers: "GM · F · RIVN · TSLA",
    rec: "HOLD: GM is 6.4% above its 50-day after the index-inclusion jump; its options trade about 12k contracts a day, below the liquidity gate." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 22: Mastercard SpendingPulse, as reported by Investing.com and Stocktwits, shows US retail sales excluding autos and gas up 5.7% year on year for Nov 1–Dec 20, the strongest season since 2022, with e-commerce +13.7%, in-store +2.9% and electronics leading (the release was not found on Mastercard's newsroom in a second search; its forecast was +5.5%). Amazon +1.19% to $272.83, Costco +1.66%, Walmart +1.05%, Target +0.91%; XRT +0.04% [Investing.com; Stocktwits via TradingView; Mastercard forecast page; Yahoo chart data]", tickers: "AMZN · COST · WMT · TGT · XRT",
    rec: "BUY the online winner, not the group: e-commerce grew almost five times as fast as stores, which fits Amazon's breakout; XRT did not respond." },
  { id: "c5", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 22 AMC: KB Home FQ4 missed. EPS $1.07 (vs $1.55 a year ago) against a consensus near $1.23; revenue $1.54B against $1.56B; deliveries 3,240 (−10%); net orders 1,827 (−24%); cancellation rate 25% (18% a year ago); housing gross margin 14.1% (17.0%); Q1 deliveries guided to 2,000–2,100. Management blamed higher mortgage rates, pricing pressure and inventory charges. The stock closed +2.65% at $38.70 before the report, then fell 4.42% after hours to $36.39 and was $36.96 (−4.47%) overnight [PR Newswire company release; Benzinga; Investing.com; OptionCharts]", tickers: "KBH · LEN · DHI · ITB",
    rec: "AVOID builders: orders −24% and a 25% cancellation rate confirm Lennar's read. No option play: KBH, LEN, DHI and ITB all trade under 20k contracts a day." },
  { id: "c6", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 23: the first session to price KB Home's miss, with new home sales for November at 10:00 am ET (consensus 655K after 701K). KBH indicated −4.5% overnight; Lennar closed Tuesday at $62.76, a 52-week closing low (RSI 23); ITB $83.76 (RSI 33). The outcome is pending [OptionCharts; ActionForex; Yahoo chart data]", tickers: "KBH · LEN · DHI · ITB",
    rec: "WATCH: a new-home-sales miss on top of KB Home's orders would extend the lows; the group is deeply oversold, so do not short the open." },
  { id: "c7", ind: "consumer", dayIdx: 6, future: true, impact: 1, dir: "MIXED",
    headline: "Sat Dec 26 (ESTIMATED: no date announced): Mastercard's final SpendingPulse read for Nov 1–Dec 24 is usually published just after Christmas; the forecast was +5.5% ex-autos with online +11% and in-store +3.6%, and the Dec 22 reports already put the season at +5.7% through Dec 20 [Mastercard forecast page; Investing.com]", tickers: "MA · AMZN · WMT · XRT",
    rec: "WATCH: a final figure at or above +5.7% supports the Amazon play; a markdown-driven mix would show up in store-based retailers first." },
  { id: "c8", ind: "consumer", dayIdx: 13, future: true, impact: 2, dir: "BULLISH", conf: 1,
    basis: "Sell-side trackers all sit above the ~477K Visible Alpha consensus: Goldman ~510K, Deutsche Bank 495K, UBS 485K, Piper Sandler 482.5K [Tesla Newswire; Drive Tesla Canada]. One signal only; no skew or reaction history sourced, and Goldman notes its figure needs a strong December",
    headline: "Sat Jan 2 (ESTIMATED: Tesla has not confirmed the date; several sources expect on or around Jan 2, and a weekend release would be priced Mon Jan 4): Tesla Q4 production and deliveries. Visible Alpha consensus about 477K; Q3 was 486,532 and Q4 2025 was 418,227. TSLA closed Tuesday at $392.16, 2.6% above its 50-day [Tesla Newswire; Drive Tesla Canada; TradingKey; Yahoo chart data]", tickers: "TSLA · RIVN",
    rec: "WATCH: a figure near 490K+ would clear the bar; a miss below about 470K after a 13% month would be sold. Options IV rank is 11, so a defined-risk call spread is the cheap way to express it." },
  { id: "c9", ind: "consumer", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Jan 6: the first consumer earnings of 2027. Conagra Brands FQ2 before the open, call 9:30 am ET (CONFIRMED, company release of Dec 4). Constellation Brands FQ3 after the close, call Thu Jan 7 at 8:00 am ET (CONFIRMED, company announcement via finviz; MarketBeat's Jan 7 and another calendar's Jan 5 are superseded). Consensus n/a for both; no reaction history or skew was sourced [Conagra investor relations; finviz; MarketBeat]", tickers: "CAG · STZ · XLP",
    rec: "WATCH: staples are 2.0% under their 50-day as a group; guidance on input costs and volumes matters more than the quarter." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "META", name: "Meta Platforms", rank: 1, spot: "$732.04 (prior close Tue Dec 22, +1.32%; cash pre-market not yet open at ~2 am ET; overnight ~$727.98 (−0.57%, 2:02 am ET), within 1% of the close so premiums are Tuesday's closing mids) [Yahoo chart data ($732.04) / OptionCharts ($732.15)]", sentiment: "Bullish",
    catalyst: "Relative strength: a fourth straight 20-day closing high, +11.3% in five sessions, and +1.32% on a day the Nasdaq-100 fell 1.33% · analysts: KeyBanc trimmed its target to $880 from $905 and kept Overweight (Dec 22, higher AI costs); Stifel reiterated Buy, $765 (Dec 21); Strong Buy consensus from 63 analysts, average target $840.88 [stockanalysis] · PCE today 8:30 am ET, 2- and 5-year auctions Dec 28, 7-year Dec 29, FOMC minutes Dec 30, ISM and JOLTS Jan 5, jobs report Jan 8, CPI Jan 13 (dates CONFIRMED by bea.gov, bls.gov, ISM and the Fed calendar; all before expiry) · Q4 earnings Jan 27 (EST., stockanalysis), after expiry; cons. EPS n/a · last ex-dividend Dec 14 ($2.10 a year), none before expiry",
    iv: "IV ~34% ATM (Jan 15; 730C 34.5%, 750C 33.7%, 760C 33.2%, 780C 32.9%, 665P 37.8%, 655P 38.5%) · 30-day IV 35.1%, IVR 34 (one-year range 23.5–57.2%) [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$63.0 (±8.6%, 23 days)",
    liq: "A — 30d avg ~452k contracts/day (Tue 295k, put/call volume 0.70), 20d avg ~15.0M shares/day; OI 564 on the 665P, 1,158 on the 655P, 4,884 on the 730C, 5,577 on the 760C, 67,131 on the 750C, 6,979 on the 780C; legs 0.2–3.6% wide ($0.05–0.50) at the Dec 22 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck: $722.49 → $732.04 (+1.32%) since yesterday's edition; the credit spread and both call spreads are likely in profit. Meta is the megacap leading the tape and it rose through Tuesday's chip selloff: 12.7% above its 50-day ($649.56) and 16.4% above its 200-day ($628.87), RSI 68, short interest 2.7% of float. Target $750–760 (67k calls open at $750), then $777.59 (the 52-week closing high). Risk: +11% in five sessions with RSI near 70 is extended, KeyBanc cut 2027–28 EPS estimates on AI costs, Nasdaq-100 futures are −0.5% overnight, and a hot PCE this morning hits long-duration growth first. Invalid on a close below $650 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $665P / buy $655P (mids 5.325 − 4.125) · Jan 15 '27 · credit $1.20 · capital ~$880 · max profit ~$120 · BE $663.80 · R:R 1:0.14 · POP ~86% · exit +50% (buy back ~$0.60) / stop on a close through $665 or a close below $650; close by Jan 8 (7 days to expiry) — income tier: short strike 1.06σ below spot (Δ −0.14) and $15 above the 50-day stop level; profits if META simply stays above $665" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $730C / sell $760C (mids 28.075 − 14.55) · Jan 15 '27 · debit $13.53 · capital ~$1,353 · max profit ~$1,647 · BE $743.53 · R:R 1:1.22 · POP ~41% · exit +75–100% (~$23.67–27.05) / stop −50% (~$6.76) or a close below $650; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.55), short leg at $760 (0.44σ), inside the path to the 52-week closing high; R:R above 1:1" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $750C / sell $780C (mids 18.475 − 8.875) · Jan 15 '27 · debit $9.60 · capital ~$960 · max profit ~$2,040 · BE $759.60 · R:R 1:2.13 · POP ~32% · exit +75–100% (~$16.80–19.20) / stop −50% (~$4.80) or a close below $650; close by Jan 5 (10 days to expiry) — pays ~2.1× on a continuation to $780 (0.76σ, just past the 52-week closing high of $777.59); a spread rather than a long call because the 750C alone costs about $1,848, over the capital cap" },
    ] },
  { ticker: "AMZN", name: "Amazon", rank: 2, spot: "$272.83 (prior close Tue Dec 22, +1.19%; cash pre-market not yet open at ~2 am ET; overnight ~$272.00 (−0.26%, 2:02 am ET), within 1% of the close so premiums are Tuesday's closing mids) [Yahoo chart data ($272.83) / Yahoo Finance quote page ($272.83) / OptionCharts ($272.71)]", sentiment: "Bullish",
    catalyst: "Breakout follow-through: a third straight 20-day closing high, +8.8% in five sessions · holiday data: Mastercard SpendingPulse as reported Dec 22 shows retail ex-autos and gas +5.7% for Nov 1–Dec 20 with e-commerce +13.7% and in-store +2.9% (Investing.com / Stocktwits; not found on Mastercard's own newsroom); a final read is likely ~Dec 26 (EST.) · analysts: Strong Buy from 63 analysts, average target $327.20 [stockanalysis]; no dated rating change found for Dec 22 · PCE today 8:30 am ET, 2- and 5-year auctions Dec 28, 7-year Dec 29, FOMC minutes Dec 30, ISM and JOLTS Jan 5, jobs report Jan 8, CPI Jan 13 (dates CONFIRMED by bea.gov, bls.gov, ISM and the Fed calendar; all before expiry) · Q4 earnings Feb 4 (EST., stockanalysis), after expiry; cons. EPS n/a · no dividend",
    iv: "IV ~28% ATM (Jan 15; 270C 28.8%, 280C 27.4%, 285C 26.9%, 250P 32.6%, 240P 35.4%) · 30-day IV 28.2%, IVR 17 (one-year range 23.8–50.1%) [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$19.4 (±7.1%, 23 days)",
    liq: "A — 30d avg ~601k contracts/day (Tue 543k, put/call volume 0.40), 20d avg ~43.1M shares/day; OI 18,700 on the 250P, 13,119 on the 240P, 31,490 on the 270C, 27,587 on the 285C, 28,330 on the 280C; legs 0.6–4.6% wide ($0.01–0.25) at the Dec 22 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck: $269.62 → $272.83 (+1.19%) since yesterday's edition; all three ideas are likely in profit. The breakout through the $262.48 December high has now held for three sessions and the first hard holiday read favours online over stores by almost five to one: Amazon is 6.2% above its 50-day ($257.00) and 9.0% above its 200-day ($250.29), RSI 63, short interest 1.0% of float, and call-heavy (put/call 0.40). Target $280, then $284.02 (the 52-week closing high). IV rank 17 keeps calls cheap. Risk: consumer confidence fell to 92.2 with expectations at 73.8, the SpendingPulse figure is second-hand, Nasdaq-100 futures are −0.5%, and a hot PCE would hit growth multiples. Invalid on a close below $250 (the 200-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $250P / buy $240P (mids 1.545 − 0.765) · Jan 15 '27 · credit $0.78 · capital ~$922 · max profit ~$78 · BE $249.22 · R:R 1:0.08 · POP ~87% · exit +50% (buy back ~$0.39) / stop on a close below $250 (the short strike and the 200-day); close by Jan 8 (7 days to expiry) — income tier: short strike 1.18σ below spot (Δ −0.13), at the 200-day ($250.29) and below the 50-day; profits if AMZN simply stays above $250" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $270C / sell $285C (mids 9.925 − 3.275) · Jan 15 '27 · debit $6.65 · capital ~$665 · max profit ~$835 · BE $276.65 · R:R 1:1.26 · POP ~41% · exit +75–100% (~$11.64–13.30) / stop −50% (~$3.33) or a close below $250; close by Jan 5 (10 days to expiry) — near-the-money long (Δ 0.59, 31.5k open interest), short leg at $285 (0.63σ), just past the 52-week closing high; R:R above 1:1" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $280C (mid 4.975) · Jan 15 '27 · debit $4.98 · capital ~$498 · max profit open-ended (~$724 at the 1σ level $292.21) · BE $284.98 · R:R 1:1.45 at 1σ · POP ~26% · exit +75–100% (~$8.71–9.95) / stop −50% (~$2.49) or a close below $250; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 17; Δ 0.39 with 23 days to expiry and 28.3k open interest; needs a push through the $284 high" },
    ] },
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 3, spot: "$79.88 (prior close Tue Dec 22, −0.13%; cash pre-market not yet open at ~2 am ET; overnight ~$79.90 (+0.03%, 2:02 am ET), within 1% of the close so premiums are Tuesday's closing mids) [Yahoo chart data ($79.88) / OptionCharts ($79.88)]", sentiment: "Bearish",
    catalyst: "A hiking Fed and heavy supply: PCE today 8:30 am ET (CONFIRMED, bea.gov; consensus core +0.2% m/m, Cleveland Fed nowcast 0.25%) · $69B 2-year and $70B 5-year auctions Mon Dec 28, $44B 7-year Tue Dec 29 (sizes per the Treasury refunding table) · FOMC minutes Wed Dec 30 2:00 pm · ISM manufacturing and JOLTS Jan 5, jobs report Jan 8, CPI Jan 13 (CONFIRMED, ISM and bls.gov; all before expiry) · FOMC Jan 26–27 with a 25 bp hike about 85% priced, after expiry · Tuesday's $13B 20-year sale was solid (5.440%, 0.1 bp tail, bid-to-cover 2.80) and TLT still closed lower · monthly distribution: last ex-dividend Dec 18 ($0.3256); the next is about Jan 4 (EST. from the Oct 1 / Nov 2 / Dec 1 pattern), before expiry · no earnings",
    iv: "IV ~10.5% ATM (Jan 15; 80P 10.5%, 79.5P 10.5%, 78.5P 10.5%, 82C 11.1%, 83C 11.9%) · 30-day IV 10.4%, IVR 23 (one-year range 8.6–16.8%) [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$2.10 (±2.6%, 23 days)",
    liq: "A — 30d avg ~638k contracts/day (Tue 376k, put/call volume 0.45), 20d avg ~36.2M shares/day; OI 94,485 on the 82C, 171,677 on the 83C, 132,982 on the 80P, 650 on the 78.5P, 1,696 on the 79.5P; legs 3.6–6.5% wide ($0.01–0.03) at the Dec 22 close [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing GLD (bearish, $331.29 → $329.68, −0.49%, working; closed in profit because its first target, the $322.87 one-year low, is only 2.1% away and gold reversed off a four-week low on Tuesday). Long bonds are the cleaner expression of the same rates view, with dated catalysts: TLT has made six straight lower closes from $82.34, sits 1.2% under its 50-day ($80.82) and 4.1% under its 200-day ($83.26), RSI 42, while the 10-year holds 5.01% and the 2-year 4.85%. $183B of coupon supply lands next week and puts are cheap (IV rank 23). A close below $79.80 (the Dec 2 close and 20-day low) is the trigger; targets $78, then $77.11 (the one-year closing low). Risk: the confidence drop to 92.2 is a growth scare that can bid bonds; Tuesday's auction demand was good; a soft PCE today would squeeze shorts; this trade is correlated with the IWM hedge, so size the two together. Invalid on a close above $81 (above the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $82C / buy $83C (mids 0.275 − 0.155) · Jan 15 '27 · credit $0.12 · capital ~$88 · max profit ~$12 · BE $82.12 · R:R 1:0.14 · POP ~78% · exit +50% (buy back ~$0.06) / stop on a close through $82 or a close above $81; close by Jan 8 (7 days to expiry) — income tier: short strike 1.01σ above spot (Δ 0.22), $1.18 above the 50-day ($80.82); the Dec 14 closing high was $82.34; a $1-wide spread with a small credit, so it is sized in multiples; the short call is out of the money, so the ~Jan 4 distribution carries no early-assignment risk unless TLT trades through $82" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $80P / sell $78.5P (mids 0.775 − 0.265) · Jan 15 '27 · debit $0.51 · capital ~$51 · max profit ~$99 · BE $79.49 · R:R 1:1.94 · POP ~43% · exit +75–100% (~$0.89–1.02) / stop −50% (~$0.26) or a close above $81; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.46, 133k open interest), short leg at $78.50 (0.66σ), above the $77.11 one-year low so the target is realistic; R:R near 1:2" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $79.5P (mid 0.56) · Jan 15 '27 · debit $0.56 · capital ~$56 · max profit open-ended (~$116 at the 1σ level $77.78) · BE $78.94 · R:R 1:2.07 at 1σ · POP ~33% · exit +75–100% (~$0.98–1.12) / stop −50% (~$0.28) or a close above $81; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 23; Δ −0.37 with 23 days to expiry; a small-premium bet that supply and data push TLT to the $77–78 lows" },
    ] },
  { ticker: "IWM", name: "iShares Russell 2000 ETF (index hedge)", rank: 4, spot: "$265.58 (prior close Tue Dec 22, −0.75%; cash pre-market not yet open at ~2 am ET; overnight ~$265.43 (−0.05%, 2:02 am ET), within 1% of the close so premiums are Tuesday's closing mids) [Yahoo chart data ($265.58) / OptionCharts ($265.56)]", sentiment: "Bearish",
    catalyst: "Portfolio hedge into a hiking Fed and a weakening consumer: 10-year 5.01%, January hike about 85% priced · consumer confidence fell to 92.2 on Dec 22 with expectations at 73.8, below the 80 recession marker · KB Home orders −24% with a 25% cancellation rate (Dec 22 AMC) · regional banks pinned at their 52-week low (KRE $60.61, RSI 22) · PCE today 8:30 am ET, 2- and 5-year auctions Dec 28, 7-year Dec 29, FOMC minutes Dec 30, ISM and JOLTS Jan 5, jobs report Jan 8, CPI Jan 13 (dates CONFIRMED by bea.gov, bls.gov, ISM and the Fed calendar; all before expiry) · no earnings · last ex-dividend Dec 15 ($1.054), none before expiry",
    iv: "IV ~16.1% ATM (Jan 15; 267P 15.9%, 262P 17.4%, 255P 20.0%, 277C 14.5%, 282C 14.9%) · 30-day IV 16.3%, IVR 3 (one-year range 15.8–34.2%) [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$10.7 (±4.0%, 23 days)",
    liq: "A — 30d avg ~1.90M contracts/day (Tue 1.49M, put/call volume 1.71), 20d avg ~25.0M shares/day; OI 1,968 on the 277C, 1,235 on the 282C, 2,248 on the 267P, 120,515 on the 255P, 36,784 on the 262P; legs 1.1–6.3% wide ($0.02–0.05) at the Dec 22 close [OptionCharts chain; Yahoo chart data]",
    thesis: "CARRIED, re-struck: $267.59 → $265.58 (−0.75%) since yesterday's edition, working: the put spread and long put are likely in profit and the call credit spread is near its entry value. Small caps remain the weakest index: the Russell 2000 is 2.6% under its 50-day ($272.62) and 5.2% under its 200-day ($280.24), RSI 46, and it fell 0.70% on a day most sectors rose. Tuesday added two domestic-economy warnings (confidence, housing orders) to a 5% 10-year. Protection is still close to its cheapest in a year (IV rank 3). The hedge triggers on a close below $264 (under the Dec 17 close of $264.92); targets $256.57 (the Dec 15 closing low) and $255. Risk: this is a hedge, not a forecast: the pre-Christmas session has been up in 6 of the last 8 years, January seasonality favours small caps, and a soft PCE today would squeeze shorts toward the 50-day. Invalid on a close above $277 (the December closing high, $276.97). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $277C / buy $282C (mids 0.775 − 0.32) · Jan 15 '27 · credit $0.46 · capital ~$454 · max profit ~$46 · BE $277.46 · R:R 1:0.10 · POP ~85% · exit +50% (buy back ~$0.23) / stop on a close through $277 (the short strike and the invalidation level); close by Jan 8 (7 days to expiry) — income tier: short strike 1.06σ above spot (Δ 0.15), at the December closing high and above the 50-day; profits if IWM simply stays below $277; small credit, so size it as a hedge overlay" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $267P / sell $255P (mids 4.605 − 1.445) · Jan 15 '27 · debit $3.16 · capital ~$316 · max profit ~$884 · BE $263.84 · R:R 1:2.80 · POP ~44% · exit +75–100% (~$5.53–6.32) / stop −50% (~$1.58) or a close above $277; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.52), short leg at $255 (0.99σ, 120.5k open interest), just under the Dec 15 closing low; R:R near 1:3 because implied volatility is near a one-year low" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $262P (mid 2.80) · Jan 15 '27 · debit $2.80 · capital ~$280 · max profit open-ended (~$435 at the 1σ level $254.85) · BE $259.20 · R:R 1:1.55 at 1σ · POP ~28% · exit +75–100% (~$4.90–5.60) / stop −50% (~$1.40) or a close above $277; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 3; Δ −0.35 with 23 days to expiry and 36.8k open interest; the pure hedge, loses only the premium if the rally resumes" },
    ] },
  { ticker: "XOM", name: "Exxon Mobil", rank: 5, spot: "$158.67 (prior close Tue Dec 22, +1.78%; cash pre-market not yet open at ~2 am ET; overnight ~$158.32 (−0.22%, 2:02 am ET), within 1% of the close so premiums are Tuesday's closing mids) [Yahoo chart data ($158.67) / OptionCharts ($158.67) / CEO Economy close table ($158.67)]", sentiment: "Bullish",
    catalyst: "Crude at a near three-week high: February Brent $93.90 (+3.6%) and WTI $84.34 (+3.3%) on Dec 22 after attacks on Saudi facilities, tankers near Hormuz, Basra and Kuwait · counter-catalyst: President Trump said after the close there is 'no immediate plan' on Iran; WTI $83.49 (−1.0%) overnight · EIA petroleum report today or Thu Dec 24 (EST., schedules conflict) and Dec 30 (EST.) · analysts: Buy consensus, average target $183.57 [stockanalysis] (MarketBeat shows Hold, $176.48; Benzinga $166.69); JPMorgan cut its target to $174 from $199, Overweight (Dec 15); Scotiabank initiated at Sector Outperform, $188 (Dec 14) · Q4 earnings Jan 29 (EST., stockanalysis), after expiry; cons. EPS n/a · last ex-dividend Nov 16 ($4.28 a year); the next is expected in February (EST.), after expiry",
    iv: "IV ~25% ATM (Jan 15; 155C 25.9%, 160C 25.1%, 165C 24.6%) · 30-day IV 25.0%, IVR 37 (one-year range 18.4–36.4%) [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$10.0 (±6.3%, 23 days)",
    liq: "A — 30d avg ~51.9k contracts/day (Tue 68.1k, put/call volume 0.25), 20d avg ~15.0M shares/day; OI 5,303 on the 155C, 7,271 on the 160C, 8,716 on the 165C; legs 1.4–1.7% wide ($0.03–0.10) at the Dec 22 close [OptionCharts chain; Yahoo chart data]",
    thesis: "NEW, replacing NVDA (bearish, $141.44 → $134.93, −4.60%, working; closed in profit because the President's 'We'll see' turns the chip bill into a two-way binary in which a signature is priced and a pocket veto is the surprise). Exxon is the liquid way to own the energy bounce after XLE's option quotes failed the 10% width gate: +8.2% in five sessions from the Dec 15 closing low ($146.63), back above its 200-day ($157.59) on Tuesday, forward P/E 11.4, short interest 1.1%, and call-heavy flow. Target $163.31 (the Dec 9 close and 20-day high), then $166.68 (the 50-day). Risk: the rally rests on Gulf attack headlines and crude is already −1% overnight on the 'no immediate plan' remark; the stock is still 4.8% under its 50-day with RSI 50, so this is a bounce inside a downtrend; JPMorgan cut its target last week. Invalid on a close below $154 (under the Dec 18 close of $154.31). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $155C / sell $160C (mids 6.55 − 3.675) · Jan 15 '27 · debit $2.88 · capital ~$288 · max profit ~$212 · BE $157.88 · R:R 1:0.74 · POP ~52% · exit at ~80% of max profit (spread worth ~$4.58 of $5.00) / stop −50% (~$1.44) or a close below $154; close by Jan 5 (10 days to expiry) — in-the-money long (Δ 0.67), short leg at $160; breakeven is below spot, so it pays if Exxon merely holds the 200-day and reaches $160 (0.13σ); used instead of a put credit spread because the strikes at or beyond 1σ ($148 and below) fail the open-interest or width gate" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $160C / sell $165C (mids 3.675 − 1.795) · Jan 15 '27 · debit $1.88 · capital ~$188 · max profit ~$312 · BE $161.88 · R:R 1:1.66 · POP ~36% · exit +75–100% (~$3.29–3.76) / stop −50% (~$0.94) or a close below $154; close by Jan 5 (10 days to expiry) — near-the-money long (Δ 0.48, 7.3k open interest), short leg at $165 (0.63σ), just under the 50-day ($166.68); R:R above 1:1.6" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $165C (mid 1.795) · Jan 15 '27 · debit $1.80 · capital ~$180 · max profit open-ended (~$187 at the 1σ level $168.67) · BE $166.80 · R:R 1:1.04 at 1σ · POP ~20% · exit +75–100% (~$3.14–3.59) / stop −50% (~$0.90) or a close below $154; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 37; Δ 0.29 with 23 days to expiry and 8.7k open interest; needs crude to keep rising and a move through the 50-day" },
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
// today line sits on the boundary between Dec 23 and Dec 24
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Wednesday, Dec 23 2026 — trading-day edition, built ~2 am ET (cash pre-market not yet open; overnight ~2:02 am ET: S&amp;P futures −0.21%, Nasdaq-100 futures −0.48%); stock and option quotes = Tue Dec 22 close (S&amp;P 500 −0.42% to 7,318.07); regime NEUTRAL</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 23)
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
