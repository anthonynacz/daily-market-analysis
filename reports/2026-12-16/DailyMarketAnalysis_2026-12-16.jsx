import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Wednesday, December 16, 2026 — TRADING DAY, built pre-market ~2:15 am ET (overnight-session quotes ~1:35 am ET; the 4 am pre-market had not opened).
 * Stock closes, 50/200-day averages, RSI and 20-day volume computed from Nasdaq historical daily bars (Tue Dec 15 close), cross-checked
 * against StockAnalysis closes. Option bid/ask, open interest and volume from the Nasdaq option chain (Dec 15 session); per-strike IV and
 * delta computed from those mids (Black-76 on the put-call-parity forward, 31 days from Dec 15); IV rank, IV percentile and 30-day option
 * volume from OptionCharts. 1σ and POP use 30 days (Wed Dec 16 → Jan 15). MSFT, USO, TLT and BA traded within 1% of Tuesday's close
 * overnight, so their premiums are Tuesday's closing mids; META was +1.10% overnight, so its premiums are model re-estimates (ESTIMATE).
 * Regime: RISK-OFF (S&P 500 −1.3% Tuesday to 6,893.46, in correction, under its 50- and 200-day; VIX 25.40 vs VIX3M 25.83; hot core PPI; 2 of 11 sectors above their 50-day).
 * Window: last 3 days (Dec 13) → coming 2 weeks (Dec 30).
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

// 18-day axis: Dec 13 .. Dec 30 (last 3 days → coming 2 weeks). Today = index 3 (Dec 16).
const DAYS = [
  { idx: 0, date: "Dec 13", dow: "Sun" },
  { idx: 1, date: "Dec 14", dow: "Mon" },
  { idx: 2, date: "Dec 15", dow: "Tue" },
  { idx: 3, date: "Dec 16", dow: "Wed" }, // TODAY
  { idx: 4, date: "Dec 17", dow: "Thu" },
  { idx: 5, date: "Dec 18", dow: "Fri" },
  { idx: 6, date: "Dec 19", dow: "Sat" },
  { idx: 7, date: "Dec 20", dow: "Sun" },
  { idx: 8, date: "Dec 21", dow: "Mon" },
  { idx: 9, date: "Dec 22", dow: "Tue" },
  { idx: 10, date: "Dec 23", dow: "Wed" },
  { idx: 11, date: "Dec 24", dow: "Thu" },
  { idx: 12, date: "Dec 25", dow: "Fri" },
  { idx: 13, date: "Dec 26", dow: "Sat" },
  { idx: 14, date: "Dec 27", dow: "Sun" },
  { idx: 15, date: "Dec 28", dow: "Mon" },
  { idx: 16, date: "Dec 29", dow: "Tue" },
  { idx: 17, date: "Dec 30", dow: "Wed" },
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
const LEAN_RECORD = { hits: 8, misses: 7, since: "2026-11-16" };

// ------------------------------------------------------------------ events
// dayIdx maps the event date onto the 9-day axis above.
const EVENTS = [
  { id: "t1", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "MIXED",
    headline: "Mon Dec 14 AMC: Oracle FQ2 FY27 beat: non-GAAP EPS $2.04 vs $1.89 consensus, revenue $22.1B vs ~$21.3B, cloud infrastructure +146% to $10B; Oracle said it plans no further capital raises through FY2030 apart from refinancing. The stock closed Monday at $98.60 before the print; earlier that day SMH fell 2.85% and Nvidia 3.07% in a chip-led reversal [Nasdaq historical; Benzinga / TipRanks via search]", tickers: "ORCL · SMH · NVDA",
    rec: "HOLD: the print removed the funding worry, but see Tuesday's reaction before chasing; analysts were split (target cut at Citizens JMP, kept at Guggenheim)." },
  { id: "t2", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 15: Oracle +9.86% to $108.32 on 2.68x volume (about +11% at the high) on the FQ2 beat and the no-new-capital pledge; still 9.6% under its 50-day ($119.79) and 27% under its 200-day. Targets moved both ways: Citizens JMP $285→$205, another shop $155→$120 (neutral), Cantor $207 and Guggenheim $400 unchanged. Overnight $110.02 (+1.6%). This scores the Dec 13 report's bearish lean on the print as a MISS [Nasdaq historical / quote; Benzinga / TipRanks via search]", tickers: "ORCL · CRWV · NET",
    rec: "HOLD, don't chase: one strong day inside a downtrend; a close back over the 50-day ($119.79) is the buy signal, a close under $103 (Tuesday's open) says the gap failed." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 15: Nvidia −3.56% to $119.22, a new 52-week closing low (RSI 29, 34% under its 50-day, 0.91x volume). Reuters reported it paused China deliveries of four legally sellable chips and cancelled December RTX Pro 5500 shipments; the FT reported it gave Amazon up to a year to pay for chips; four senators asked Commerce to revoke or suspend its China and Southeast Asia licences, and Lutnick called lax-enforcement reports 'false and bogus'. SMH −1.28% to $409.58 (0.68x volume), Intel −1.04%, SanDisk −4.58%; AMD +1.78%, Micron +0.49%, Broadcom +0.53% [Nasdaq historical; GuruFocus citing Reuters / FT; TradingKey; Investing.com]", tickers: "NVDA · SMH · INTC · SNDK",
    rec: "AVOID bottom-fishing before Thursday's export-control hearing: Jan IV is ~62% (IV percentile 95), so bears should use put debit spreads, not outright puts; bulls wait for a close back above $125." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 15: Anthropic absorbed its first big lock-up release (up to 303M shares): +4.88% to $129.22, a record close (intraday record $131.84), on 173.4M shares vs a 134.1M prior-10-day average. Overnight $133.94 (+3.7%). The Dec 14 report's bearish lean on the unlock is scored a MISS. Next tranches: Jan 5 (303M) and Jan 19 (353M) [Nasdaq historical / quote; The Defiant; Motley Fool via search]", tickers: "ANT · QQQ",
    rec: "HOLD / WATCH: supply was met by index-inclusion demand ahead of Dec 21; the Jan 5 tranche is the next test. No option play: the chain is too young for an IV history." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 15: software split. Cloudflare +10.27% to $343.54 (2.05x volume) on a seven-year, $8.6B+ deal with an unnamed US AI company; Datadog +6.27%, Okta +5.20%; IGV +0.62% to $96.60. Against that: Adobe −3.32% to $198.12 (downgrade), Figma −2.93% to a 52-week low (Piper cut to Neutral), Salesforce −2.07% (RSI 23), Jack Henry −5.36% (Barclays cut on community-bank cyber risk) [CNBC; Nasdaq historical]", tickers: "NET · DDOG · ADBE · CRM",
    rec: "WATCH: AI-infrastructure software is being bought while seat-based software is sold; prefer strength (NET above its 50-day) over cheapness (CRM, ADBE at lows)." },
  { id: "t6", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 15: Microsoft −1.38% to $422.28 (1.13x volume), another 20-day closing low: RSI 28, 16.7% under its 50-day ($507.19), 5.9% under its 200-day ($448.92), −11.5% in five sessions. No new company-specific cause was found and the preliminary review of the Dec 13–14 Azure incidents has not been published. Alphabet −1.51% to $262.57, a 52-week closing low; Apple −1.50% to $327.68, under its 20-day low; Meta −0.22% to $657.72, still above its 50- and 200-day [Nasdaq historical]", tickers: "MSFT · GOOGL · AAPL · META",
    rec: "AVOID new longs in MSFT below the 200-day ($448.92); bearish traders use put debit spreads (IV rank 68). META is the megacap holding its averages." },
  { id: "t7", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 15, evening: Trump–Xi dinner at Doral on the G20 sidelines. Xinhua's readout says the leaders agreed to cooperate on semiconductors and that Trump was 'willing' to export more chips to China; no products, licences or dates, and no matching US statement was found. The trade truce (expires Jan 10) is not formally extended; Greer says talks are 'on track'. Overnight (~1:35 am ET): SMH $418.80 (+2.25%), Micron $767.10 (+3.2%), Nvidia $120.97 (+1.5%), QQQ $633.07 (+1.0%) [investinglive; SCMP; NPR; Nasdaq quote]", tickers: "SMH · NVDA · MU · QQQ",
    rec: "WATCH, don't chase the gap: a one-sided readout the day before a hostile Senate hearing. A SMH close above $420 would be the first higher high since Dec 11." },
  { id: "t8", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 16 BMO: Jabil FQ1 FY27 (CONFIRMED, Nasdaq calendar; results not out at ~2 am ET). Guide: core EPS $3.80–4.20, revenue $10.6–11.4B; consensus ~$4.05 / $10.89B (one preview; Nasdaq/Zacks shows $3.54 on what looks like a GAAP basis). UBS expects a beat and raise. Dec 18 $237.50 straddle $19.15 = ±8.1%. JBL $237.56 (+1.75%, 1.88x volume), $243.00 overnight; the last three reports were sold (−10.0%, −0.1%, −1.4%) [Nasdaq calendar / option chain / historical; Yahoo via search]", tickers: "JBL · DELL · SMCI",
    rec: "WATCH: a raise that holds above the 50-day ($261.95) would be the first AI-hardware print bought in three quarters; a fourth sell-the-news day confirms the group's downtrend." },
  { id: "t9", ind: "tech", dayIdx: 4, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "EPS revisions 0 up / 3 down in 30 days for the quarter, next quarter, FY27 and FY28 [Nasdaq/Zacks earnings forecast]. Not counted: skew only mildly put-rich ($217.50 put $5.55 vs $240 call $4.90), put/call OI 0.79, reaction history 3 up / 5 down",
    headline: "Thu Dec 17 BMO: Accenture FQ1 FY27 (CONFIRMED, Nasdaq calendar). Consensus EPS $3.90 (Nasdaq; others $3.94–3.95; year ago $3.94), revenue ~$19.4B vs the $18.95–19.60B guide. Dec 18 $227.50 straddle $20.05 = ±8.8%. ACN −2.63% to $227.78, 4.4% under its 50-day ($238.34). Last eight report days: 3 up / 5 down, including +15.8% and −18.0% [Nasdaq calendar / forecast / option chain / historical]", tickers: "ACN · IBM · NOW",
    rec: "AVOID ahead of the print: a bookings miss risks the 20-day low ($218.58); a beat with strong AI bookings squeezes it back toward $245." },
  { id: "t10", ind: "tech", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17, 9:00 am ET: Commerce Secretary Lutnick testifies at Senate Banking, 'Oversight of U.S. Export Controls', Hart 216, sole witness (CONFIRMED, banking.senate.gov re-fetched). Senators have asked him to revoke or suspend Nvidia's China and Southeast Asia licences, two days after Xinhua said Trump was willing to export more chips. NVDA Jan 15 straddle ≈ ±14.5% [banking.senate.gov; TradingKey; Nasdaq option chain]", tickers: "NVDA · AMD · SMH",
    rec: "WATCH: a licence-suspension commitment targets NVDA $110; testimony that echoes the Doral readout could squeeze it to $125–130. Defined-risk only." },
  { id: "t11", ind: "tech", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Micron FQ1 FY27 (CONFIRMED, Nasdaq calendar); the reaction lands on triple-witching Friday. Guide: revenue $61.5B ± $1.5B, gross margin ~86.25%, EPS $38.15; consensus EPS $38.22 (Nasdaq; $38.28–38.32 elsewhere), revenue $61.8–62.1B. Dec 18 $742.50 straddle $69.43 = ±9.3%. Signals: revisions 2 up / 0 down, skew flat ($707.50 put $19.23 vs $780 call $20.45), put/call OI 0.99, last eight next-day moves 3 up / 5 down (3 of the last 4 up). MU $743.26, 7.8% under its 50-day; $767.10 overnight. BlackBerry FQ3 the same evening (CONFIRMED; consensus $0.04; straddle ±12.8%) [Nasdaq calendar / forecast / option chain / historical]", tickers: "MU · SNDK · SMH · BB",
    rec: "WATCH: the bar is the gross-margin 'floor' comment holding. Above $806 (50-day) on the reaction turns memory constructive; a guide below $62B revenue reopens $594.51 (the 20-day low)." },
  { id: "t12", ind: "tech", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18, close: index-rebalance auction with quarterly options expiration; changes take effect before the open Mon Dec 21. Nasdaq-100 adds Anthropic, GM, Hilton, Kimberly-Clark and Medline and drops Alnylam, CoreWeave and DexCom (two further deletions, MCHP and ODFL, not re-verified today). S&P 500 adds Cheniere and Roivant, drops Alexandria Real Estate and Mosaic. CRWV +4.27% to $41.24 (ESTIMATED timing: third Friday) [Nasdaq release via Morningstar; S&P DJI release]", tickers: "QQQ · ANT · CRWV · GM",
    rec: "HOLD: expect heavy closing-auction volume and pinning near big strikes; don't read direction into Friday's last-hour prints." },
  { id: "t13", ind: "tech", dayIdx: 8, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Dec 21 – Wed Dec 30: a thin tech calendar. Index changes take effect Dec 21. The Nasdaq earnings calendar shows no large-cap tech reports Dec 21–30, and searches found no big-tech keynote, product event or investor day in the window. CES 2027 is Jan 6–9 (outside the window): AMD showcase Jan 5; Nvidia's keynote date is unconfirmed (Jan 5 or Jan 6 by source). Next Anthropic lock-up Jan 5 [Nasdaq calendar; company teaser / The Information via search]", tickers: "QQQ · AMD · NVDA",
    rec: "HOLD: with no scheduled tech catalysts after Micron, macro (PCE Dec 23, FOMC minutes Dec 30) and thin holiday liquidity drive the tape." },
  { id: "e1", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 15: crude fell to four-month lows. WTI settled $76.08 (−1.9%), Brent $83.17 (−1.9%), both oversold for a third day: demand worries and the expected 2027 surplus outweighed shipping threats; the dollar index topped 106, German ZEW hit a six-month low and China's November refinery runs fell. USO −1.68% to $127.39 (4.8% under its 200-day), XLE −2.26% to $56.96 on 1.55x volume (RSI 27, a new 20-day closing low), Exxon −3.04% to $146.63, Chevron −2.77% (both RSI 25) [Reuters via Yahoo; investinglive; Nasdaq historical]", tickers: "USO · XLE · XOM · CVX",
    rec: "AVOID catching energy equities while crude makes new lows; bearish below USO $135. A bear put spread fits (USO IV rank 9, options cheap)." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15: Gulf shipping risk rose and crude ignored it. A drone hit a tanker loading near Basra, an outbound LNG carrier was struck in the Strait of Hormuz (the second Qatari carrier in a week) and a bulk carrier was boarded off Yemen; an Iranian official said forces had a 'first order' to challenge the US blockade (unverified; no attack on US ships reported). Bloomberg reports Hormuz flows remain resilient [investinglive; Oilprice; Bloomberg headline]", tickers: "USO · XLE · UNG",
    rec: "WATCH: this is the main risk to energy shorts. A verified closure or a strike on a US vessel would gap WTI toward $80+; keep bearish positions defined-risk." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 15, 4:30 pm ET: API reported a surprise crude draw for the week ended Dec 11: crude −1.432M bbl vs +0.5M expected, gasoline +0.495M vs +2.3M, distillate +0.255M vs +1.5M, Cushing −0.695M. Overnight WTI ~$76.44 (+0.5%), Brent ~$83.74 (+0.7%); USO $128.34 (+0.75%), XLE $57.17 (+0.4%) [Oilprice; investinglive; Nasdaq quote]", tickers: "USO · XLE",
    rec: "HOLD shorts with the stop unchanged (USO close above $135): one API draw has not changed the trend, but it removes the easy downside into today's EIA number." },
  { id: "e4", ind: "energy", dayIdx: 2, future: false, impact: 1, dir: "BULLISH",
    headline: "Tue Dec 15: gold rebounded ~0.9–1% to about $3,696–3,708/oz after Monday's ~2% drop, paring gains after the hot core PPI; GLD +1.12% to $339.13 on light volume (0.61x), still 5.3% under its 50-day and 14.2% under its 200-day; SLV +2.20%. Overnight gold ~$3,702, GLD $336.88 (−0.66%). Natural gas ~$3.93 (+2.1%) early Wednesday; UNG $10.85 (−1.36%) [investinglive; Trading Economics; Nasdaq historical / quote]", tickers: "GLD · SLV · UNG",
    rec: "AVOID: a light-volume bounce under both moving averages with the dollar at 106 and another hike priced; no long until GLD reclaims its 50-day ($358)." },
  { id: "e5", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Wed Dec 16, 10:30 am ET: EIA weekly petroleum status report (CONFIRMED, eia.gov: no December exception). Consensus crude +0.5M (investinglive) to +0.9M (Reuters); last week +2.361M vs +1.313M expected. API showed −1.432M. USO on the last 11 EIA Wednesdays: 7 up / 4 down, no usable edge [eia.gov; Reuters; investinglive; Oilprice; Nasdaq historical]", tickers: "USO · XLE",
    rec: "WATCH: a confirmed draw can lift WTI toward $78 (sell-the-rip zone under USO $135); a build after the API draw would send WTI through $76." },
  { id: "e6", ind: "energy", dayIdx: 4, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 17, 10:30 am ET: EIA weekly natural gas storage (CONFIRMED, ir.eia.gov). Estimates −40 to −43 Bcf (NGI; no formal survey found) vs a five-year average of −105 and −168 a year ago; last report −23 Bcf. Baker Hughes rig count Fri Dec 18, 1 pm ET (ESTIMATED; last count 608, oil 472, gas 126) [ir.eia.gov; NGI via search; Rigzone]", tickers: "UNG",
    rec: "HOLD: small withdrawals are known; mild forecasts through Dec 30 cap rallies, LNG feedgas near 20 Bcf/d supports dips. No edge." },
  { id: "e7", ind: "energy", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: two EIA releases on one day: the weekly petroleum status report at 10:30 am ET (CONFIRMED) and natural gas storage moved up to 12:00 pm ET for Christmas (CONFIRMED holiday exception, ir.eia.gov). Holiday-week rig count timing n/a. Markets close early Dec 24 and are shut Dec 25 [eia.gov; ir.eia.gov; nyse.com]", tickers: "USO · UNG · XLE",
    rec: "WATCH: thin holiday trade exaggerates inventory surprises; cut size or use spreads into the release." },
  { id: "e8", ind: "energy", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 29 – Wed Dec 30: NYMEX January natural gas expires Dec 29 (ESTIMATED, third-party calendar); EIA weekly petroleum report Wed Dec 30, 10:30 am ET (CONFIRMED, eia.gov); ICE February Brent expires Dec 30 (single third-party source). No OPEC+ or JMMC meeting falls in the window: the Nov 29 ministerial held Q1 2027 targets and deferred 2027 quotas. No large-cap energy earnings Dec 16–30 on the Nasdaq calendar [eia.gov; third-party futures calendars; Nasdaq earnings calendar]", tickers: "USO · UNG · XLE",
    rec: "HOLD: expiry-week rolls in thin trade can whip USO and UNG; no scheduled supply decision before January." },
  { id: "h1", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 14: Bristol Myers −8.40% to $54.87 after the Phase 3 LIBREXIA Stroke trial of milvexian (partnered with J&J) missed its primary endpoint. Follow-through Tuesday: −2.50% to $53.50 on 1.81x volume, RSI 28, 11.5% under its 200-day, −15.7% in a month; no new company news, but Reuters grouped it with Pfizer on patent cliffs [Nasdaq historical; Reuters via Investing.com]", tickers: "BMY · JNJ",
    rec: "AVOID: a failed pivotal asset plus a patent cliff; only the Jan $52.50–60 puts pass the liquidity gate, so no play is offered. Bearish below $55." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 15, 6:45 am ET: Pfizer guided 2027 below the Street: revenue $58.0–61.0B vs $60.8B consensus and adjusted EPS $2.70–2.90 vs $2.94–2.96, on a ~$5.0B loss-of-exclusivity hit (Eliquis, Ibrance) that widens to ~$7.5B in 2028, 'the low point'; no buybacks; 2026 guide reaffirmed. PFE −4.90% to $26.59 on 2.94x volume, RSI 31, back under its 200-day ($27.10); flat overnight. JPMorgan sees room for consensus to fall [SEC exhibit 99; Reuters via Investing.com; Bloomberg; Nasdaq historical]", tickers: "PFE · BMY · MRK",
    rec: "AVOID / SELL rallies toward $27.10: bearish below the 200-day. A bear put spread would fit, but most Jan strikes are more than 10% wide, so no play is offered." },
  { id: "h3", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 15: large-cap pharma dragged healthcare to a new 20-day closing low: XLV −1.41% to $175.89 (RSI 37, 2.7% under its 50-day). Merck −2.19%, AbbVie −2.11%, J&J −1.49%, Lilly −1.16%; Gilead −3.25% to $154.43, a seventh straight decline (anito-cel differentiation doubts, Biktarvy's Medicare negotiation, a Dec 3 downgrade; no single Tuesday catalyst). Managed care: Elevance −2.38%, Centene −2.00%, Humana +2.01%. XBI −0.56% to $155.01, still above its 50-day [Nasdaq historical; TradingKey]", tickers: "XLV · GILD · MRK · ABBV",
    rec: "HOLD defensives selectively: XLV has lost its 50-day while XBI holds its own. No XLV option play: the chain failed the width gate." },
  { id: "h4", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 15, after the close: the FDA issued a complete response letter for Praxis' relutrigine, saying the EMBOLD study is not adequate, well-controlled evidence (no safety or manufacturing issues); EMERALD reads out in Q1 2027. PRAX closed $388.65 (+7.04%) and traded $316.06 (−18.7%) overnight. The Dec 27 goal date is now moot; ulixacaltamide's Jan 29, 2027 date is unchanged [company release via StockTitan; Nasdaq quote]", tickers: "PRAX · XBI",
    rec: "AVOID: the CRL questions the trial design, not a fixable filing gap; wait for the EMERALD data rather than buying the gap down." },
  { id: "h5", ind: "health", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Wed Dec 16: UnitedHealth investor day (CONFIRMED, CNBC). Tuesday after the close it raised 2026 adjusted EPS to $20.75 (from $20.50) and guided 2027 to at least $23.50 vs $23.45 consensus, with 2027 revenue above $457B vs $463.3B expected. Reaction unclear: CNBC reported shares down more than 1% after hours; Nasdaq showed $338.70 (+0.3%) at 1:35 am ET. UNH closed $337.76, 11.3% under its 50-day [CNBC; Nasdaq quote / historical]", tickers: "UNH · ELV · HUM · CNC",
    rec: "WATCH: an EPS guide in line and revenue light is not enough to reverse a −17% month; above $350 it stabilises, below $330.48 (the 20-day low) the downtrend resumes." },
  { id: "h6", ind: "health", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: FDA goal date for Mineralys' lorundrostat in hypertension (CONFIRMED, company 8-K and Q3 call). Third-party trackers put approval odds at 78–85%; no advisory committee; the open question is the label (broad vs resistant hypertension). MLYS $13.24, 23% under its 50-day. Corcept's relacorilant date moved to Mar 17, 2027 [company filings via search; biopharmawatch; Nasdaq historical]", tickers: "MLYS · CORT",
    rec: "WATCH: approval is the base case but the stock is priced for a narrow label; options are thin, so shares-only and small." },
  { id: "h7", ind: "health", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: FDA goal date for Gilead/Kite (Arcellx) anito-cel in multiple myeloma (CONFIRMED on FDA calendars). Approval is expected (tracker ~88%); the debate is differentiation vs Carvykti after weekend iMMagine-1 data. GILD $154.43, RSI 30, 6.0% under its 50-day. No FDA advisory committee meeting is listed in the window and no healthcare earnings of size Dec 16–30 [FDA calendars via search; fda.gov; Nasdaq earnings calendar / historical]", tickers: "GILD · ACLX",
    rec: "HOLD: approval is priced; a clean label could end the seven-day slide, but the Gilead chain failed the liquidity gate, so no option play." },
  { id: "h8", ind: "health", dayIdx: 14, future: true, impact: 1, dir: "MIXED",
    headline: "Sun Dec 27 – Wed Dec 30: FDA goal date for Viatris' fast-acting meloxicam (MR-107A-02) Dec 27 (CONFIRMED on calendars; a weekend date, so action could come Dec 24 or Dec 28); VTRS $19.01 (−3.06%). Cogent's bezuclastinib (Dec 30) is expected to slip after the FDA required a REMS; no new date. J.P. Morgan Healthcare Conference Jan 11–14, 2027, outside the window [FDA calendars via search; Cogent Dec 7 release; Nasdaq historical]", tickers: "VTRS · COGT",
    rec: "HOLD: low-impact decisions in holiday trade; no signal found on the Viatris outcome." },
  { id: "f1", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Mon Dec 14: an early rally failed and the S&P 500 closed in correction: −1.15% to 6,984.58, Nasdaq-100 −1.37% to 25,951.63, Russell 2000 −0.97% to 2,620.58; SPY $697.43, VIX 24.61. Banks led the decline on cyberattack fears and JPMorgan fell 2.91% to $294.09 [Nasdaq historical; Yahoo chart data; prior report re-checked against closes]", tickers: "SPY · QQQ · IWM · JPM",
    rec: "REDUCE risk into rallies: failed opens are the signature of this tape; wait for a close above the prior day's high before adding." },
  { id: "f2", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 15: a broad second leg down. S&P 500 −1.3% to 6,893.46, Dow −1.6% to 47,713.51 (fifth straight fall), Nasdaq Composite −0.9% (negative for 2026), Nasdaq-100 −0.86% to 25,728.48, Russell 2000 −1.34% to 2,585.55. Over 80% of S&P 500 stocks fell, all 11 sectors closed lower, NYSE decliners over 3-to-1. SPY $688.57 closed under its 20-day low (RSI 31; −4.9% in a week, −8.7% in a month; 7.7% under its 50-day and 6.4% under its 200-day). VIX 25.40 vs VIX3M 25.83, a nearly flat curve [AP; Yahoo chart data; Nasdaq historical]", tickers: "SPY · QQQ · DIA · IWM",
    rec: "REDUCE / HEDGE: bearish below SPY $700 (Monday's close area). RSI 31 and a flat VIX curve argue against pressing new shorts at the lows; hedge with put debit spreads, not outright puts (IV percentile 95)." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 15, 8:30 am ET: November PPI −0.1% m/m (consensus −0.1% to −0.2%), 5.7% y/y; but core +0.4% m/m vs +0.2% expected, services +0.5%, gasoline −15.6%. Empire State 15.9 vs ~10 expected with record employment and the fastest selling prices in four years. NY Fed's Williams: 'some further tightening will likely be appropriate next year'. Kalshi prices a January hike at 78–79%. Treasury par curve: 2-year 4.67% (−5 bp), 10-year 4.84% (−2 bp), 30-year 5.24%; 2s10s +17 bp; dollar index ~106 [CNBC; Nasdaq economic calendar; Reuters via Yahoo; home.treasury.gov; Kalshi; Yahoo]", tickers: "SPY · TLT · UUP",
    rec: "HOLD duration, avoid rate-sensitive equities: the long end rallied through a hot core print (TLT flat at $82.33), which says the market is pricing slower growth, not just more hikes." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 15: banks fell again on 1.7–1.8x volume: KRE −2.13% to $60.24 (a 52-week closing low, RSI 16), XLF −1.58% to $52.81 (2.8% under its 200-day), JPMorgan −1.25% to $290.41 (RSI 24), with Bank of America ($44.21), Wells Fargo, Citi and Goldman ($773.76) all at 52-week closing lows. Cited: fear that high rates raise defaults, a flat curve, cyber risk (Barclays cut Jack Henry). Bowman told Senate Banking exams have resumed in a 'much more challenging threat environment', nothing market-moving. Visa −2.71%, Mastercard −2.55%, Amex −3.51% [AP; Nasdaq historical; FedScoop; CNBC]", tickers: "KRE · XLF · JPM · BAC",
    rec: "AVOID banks; don't short the hole either: RSI 16–25 and JPM IV percentile 95 make new puts expensive. Bearish below XLF $54.30 (200-day); a bear call spread on a bounce is the better entry." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 15: crypto stayed heavy. Bitcoin ranged $43,633–46,093 and was $44,343 at ~2 am ET Wednesday (+0.6% in 24h); spot-ETF outflows were $289M on Monday (Farside via The Block). IBIT −2.4% to $25.67, Coinbase −4.64% to $90.30 and Strategy −3.88% to $56.76, both 52-week closing lows. No recommendation yet from the White House panel on removing Fed Governor Cook [Yahoo; The Block; Nasdaq historical; CNBC]", tickers: "IBIT · COIN · MSTR",
    rec: "AVOID: bearish below $45,000; the Dec 6 low ($42,884) is the level that matters. Coinbase and Strategy chains mostly fail the width gate, so no play." },
  { id: "f6", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "BULLISH",
    headline: "TODAY Wed Dec 16, overnight (~1:35 am ET): US index ETFs bounced on the Doral chip readout: SPY $692.60 (+0.59%), QQQ $633.07 (+1.04%), IWM $257.57 (+0.39%), XLF $52.98 (+0.32%), TLT $82.29 (−0.05%). Asia mixed: Taiex +2.1%, Kospi +0.6%, Nikkei −0.3%, Hang Seng −0.7%. USD/JPY 162.04, dollar index 106.05 [Nasdaq quote; Yahoo]", tickers: "SPY · QQQ · IWM",
    rec: "WATCH: Monday's overnight bounce (+0.9%) was sold by the close. Treat strength as a chance to hedge unless SPY closes above $697.43." },
  { id: "f7", ind: "finance", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Wed Dec 16, 8:30 am ET: November retail sales (CONFIRMED, census.gov). Consensus 0.0% m/m (prior +0.2%), ex-autos −0.1% (prior +0.6%), control group +0.4%. Signals conflict: BofA card spending +0.5% m/m and the Chicago Fed's preliminary ex-auto read +0.5% point above consensus, while gasoline (−15.6% in PPI) drags the headline and SPY fell on 5 of the last 7 release days. Also: Bowman 9:00, industrial production 9:15 (consensus +0.1%; both CONFIRMED, federalreserve.gov), flash PMIs 9:45, NAHB and business inventories 10:00 (ESTIMATED). GDPNow Q4 1.5% [census.gov; Nasdaq economic calendar; BofA Institute; federalreserve.gov; Nasdaq historical]", tickers: "XRT · SPY · TLT",
    rec: "WATCH: a strong control group with a hot core PPI is bad news for rates (TLT support $80.50); a miss feeds the growth scare and helps bonds but not XRT." },
  { id: "f8", ind: "finance", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17: Bank of England 7:00 am ET (+25 bp to 4.25% expected) and ECB 8:15 am with the press conference at 8:45 (+25 bp: deposit rate 2.75%, main refi 2.90%) (ESTIMATED: central-bank sites not checked). US 8:30 am: jobless claims (195k), Philly Fed (12.3 vs 6.3), housing starts 1.260M / permits 1.310M, import prices −0.4%. Treasury announces the 20-year, FRN and TIPS reopening sizes (CONFIRMED, Treasury schedule). FactSet FQ1 BMO (CONFIRMED; consensus EPS $5.03; FDS $291.32, −13.8% in five sessions) [Nasdaq economic / earnings calendar; Treasury tentative auction schedule; Nasdaq historical]", tickers: "TLT · FXE · FDS",
    rec: "WATCH: two more foreign hikes are priced; a hawkish Lagarde lifts global yields and tests TLT's breakout, while soft US claims data supports it." },
  { id: "f9", ind: "finance", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Dec 18: Bank of Japan decision overnight (hike to 1.50% described as near-certain; USD/JPY 162; ESTIMATED date). Triple witching and the quarterly index rebalance at the close (ESTIMATED: third Friday). University of Michigan final December sentiment 10:00 am (consensus 55.7); Q3 current account 8:30 am (CONFIRMED, bea.gov) [investinglive / Reuters; bea.gov; Nasdaq economic calendar]", tickers: "SPY · QQQ · EWJ",
    rec: "HOLD: a BoJ hike with a weak yen is priced, a hawkish surprise is a global risk-off trigger. Expect expiration pinning near SPY $690–700." },
  { id: "f10", ind: "finance", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: Conference Board consumer confidence 10:00 am ET (prior 103.3; date per conference-board.org and the Nasdaq calendar: this corrects yesterday's Dec 29). 20-year bond reopening (CONFIRMED, Treasury schedule; size due Dec 17). Paychex FQ2 BMO (CONFIRMED, Nasdaq calendar; consensus EPS $1.29; PAYX $106.38, −8.1% in five sessions). Mon Dec 21: 13- and 26-week bill auctions [conference-board.org; Treasury tentative auction schedule; Nasdaq calendar / historical]", tickers: "TLT · PAYX · SPY",
    rec: "WATCH the 20-year auction tail: weak demand at 5.2%+ would be the first crack in the bond rally; a strong one supports TLT above $83.47 (200-day)." },
  { id: "f11", ind: "finance", dayIdx: 10, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 23, 8:30 am ET: Q3 GDP third estimate (consensus 4.3%) and November personal income and outlays with PCE (CONFIRMED, bea.gov; consensus not posted; prior core +0.3% m/m, 3.3% y/y). Durable goods 8:30 and new home sales 10:00 (prior 701k). 2-year FRN and 5-year TIPS reopenings (CONFIRMED, Treasury schedule). The only directional input so far is Tuesday's hot core PPI; the Cleveland Fed's November PCE nowcast was not retrievable [bea.gov; Nasdaq economic calendar; Treasury tentative auction schedule; Cleveland Fed]", tickers: "TLT · SPY",
    rec: "WATCH: core PCE at +0.4% would harden the January hike (78–79% priced) and pressure stocks more than bonds; +0.2% is the relief case." },
  { id: "f12", ind: "finance", dayIdx: 11, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 24: NYSE closes at 1:00 pm ET (eligible options 1:15 pm); closed Fri Dec 25 (CONFIRMED, nyse.com). Jobless claims 8:30 am (ESTIMATED). Friday Jan 1 is also a market holiday [nyse.com]", tickers: "SPY · TLT",
    rec: "HOLD: no new positions into a half-day; theta on short-dated options runs through four non-trading days." },
  { id: "f13", ind: "finance", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 28 – Tue Dec 29: 2-year and 5-year note auctions Mon Dec 28 and the 7-year Tue Dec 29 (CONFIRMED, Treasury tentative schedule; sizes announced Dec 24). Advance trade and inventories Mon 8:30 am (carried from yesterday's census.gov check). No jobs report or CPI falls in the window [Treasury tentative auction schedule; census.gov]", tickers: "TLT · SPY",
    rec: "WATCH: three coupon auctions in two thin sessions; poor demand at the front end would say January-hike pricing has further to go." },
  { id: "f14", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 2:00 pm ET: minutes of the Dec 8–9 FOMC meeting, at which the Fed raised rates (CONFIRMED, federalreserve.gov). Next FOMC Jan 26–27, 2027 (CONFIRMED). Kalshi: 25 bp hike 78–79%, hold 19–20% [federalreserve.gov; Kalshi]", tickers: "TLT · SPY · XLF",
    rec: "WATCH: the count of members who saw 'a few more' hikes is the tell. Hawkish minutes hit the 2-year first; TLT has been rallying through hawkish talk." },
  { id: "c1", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 14: Boeing −5.44% to $151.17 on 2.5x volume after tests failed to validate GE's fix for the GE9X mid-seal; GE is switching to an alternate seal design and ETOPS testing is on hold. RBC says entry into service in mid-2027 is in doubt and 2027–2030 free-cash-flow targets are pressured; TD Cowen calls 777X timing the biggest 2027 cash variable. Tuesday: −0.66% to $150.17, a 52-week closing low, RSI 29, 27% under its 200-day [The Air Current / Aviation Week via search; The Standard; Nasdaq historical]", tickers: "BA · GE",
    rec: "AVOID / bearish below $160: no new timeline until Q4 results (Jan 26, EST.). A bear put spread fits (IV rank 57); see the option play." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 15: retailers and payment names sold ahead of retail sales. XRT −2.83% to $83.14 (under its 20-day low and 200-day), Home Depot −2.74%, Target −2.62%, Costco −2.39% to $1,011.81 (RSI 32), Walmart −1.83%, GM −2.78%. AP tied it to households cutting discretionary spending as energy takes more of budgets; JPMorgan's Lakos-Bujas called the consumer 'the next risk'; Jefferies cut its 2027 S&P target to 8,200 from 9,000. Lululemon −3.33% to a 52-week low; Expedia −4.93% (Jefferies cut to Hold) [AP; TheStreet; Nasdaq historical]", tickers: "XRT · HD · COST · TGT",
    rec: "AVOID retail into the 8:30 am print; bearish below XRT $85.13 (the old 20-day low). The XRT chain failed the liquidity gate, so no play." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 15: homebuilders made new lows the day before Lennar reports: ITB −3.44% to $85.73 (8.8% under its 200-day), D.R. Horton −3.36%, Toll −2.83%, Lennar −1.95% to $71.46 (a 52-week closing low on 1.5x volume), KB Home −1.94% to $40.88, RH −2.91%. No builder-specific news; rates are the stated driver. CarMax −5.04% to $48.05 on 1.8x volume two days before its report; Winnebago −8.15% [Nasdaq historical]", tickers: "ITB · LEN · DHI · KMX",
    rec: "AVOID: the group is discounting a weak Lennar print; no long until LEN holds a post-earnings low. The LEN and ITB chains failed the gate." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 15: an EU committee approved bloc-wide use of Tesla's supervised driving software (renamed 'Tesla Assisted Driving') by qualified majority, confirmed by a Commission spokesperson, with conditions: speed margin cut to 10%, stricter driver monitoring, HW4 only; rollout follows publication of the decision (January per one outlet). TSLA +1.00% to $366.18, still 4.0% under its 50-day; $371.09 overnight. Disney −1.88% to $129.72 after failing at its 52-week high [Electrek citing Bloomberg; Nasdaq historical / quote]", tickers: "TSLA · DIS",
    rec: "HOLD: a real regulatory win bought only modestly; above the 50-day ($381.62) it becomes a relative-strength long, below $345.82 the win was faded." },
  { id: "c5", ind: "consumer", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Wed Dec 16 AMC: Lennar FQ4, call Thu Dec 17 11:00 am ET (CONFIRMED, company release and Nasdaq calendar). Consensus EPS $1.44 (range $1.37–1.55; $2.03 a year ago), revenue $8.61–8.81B; guide: orders 19,500–20,500, deliveries 22,000–23,000, gross margin 15.5–16.0%. Dec 18 $71 straddle ≈ $4.95 = ±6.9%. EPS missed in 3 of the last 4; next-session moves +1.7%, −4.9%, +2.6%, −4.5%. Read-through is negative (Toll missed and fell 5.5%; RH −22.6% on a 'sharp and sudden' housing downturn) but revisions are flat and calls outnumber puts. Yesterday's report carried a low-confidence bearish lean, scored tomorrow. LEN $71.46, $72.27 overnight [Nasdaq calendar / forecast / surprise / option chain; company release]", tickers: "LEN · ITB · KBH · DHI",
    rec: "AVOID into the print: gross margin under 15.5% or a weak Q1 order guide targets $66–67; with the stock at a 52-week low, an in-line margin can squeeze it toward $77." },
  { id: "c6", ind: "consumer", dayIdx: 4, future: true, impact: 1, dir: "BEARISH", conf: 2, basis: "EPS revisions 0 up / 2 down for the quarter, 0 up / 4 down for FY27 and 0 up / 3 down for FY28 in 30 days [Nasdaq earnings forecast]; drift: a 52-week low, −6.2% in five sessions, RSI 30 [Nasdaq historical]. Not counted: only four reaction observations (3 up / 1 down)",
    headline: "Thu Dec 17 BMO: General Mills FQ2 (CONFIRMED, Nasdaq calendar). Consensus EPS $0.95 (vs $1.10), revenue $4.71–4.72B. Implied move about ±5% (ESTIMATED from an off-the-money straddle). GIS −2.36% to $30.68, a 52-week low, RSI 30. Cintas FQ2 the same morning (CONFIRMED; consensus $1.36; CTAS $216.53) [Nasdaq calendar / forecast / option chain / historical]", tickers: "GIS · CTAS · XLP",
    rec: "AVOID: a guide cut is the risk, but at a 52-week low an in-line quarter can bounce; no edge worth trading." },
  { id: "c7", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "EPS revisions 0 up / 2 down in 30 days on all four periods [Nasdaq earnings forecast]. Not counted: reaction history is only four observations (1 up / 3 down); skew strikes are unequal distances",
    headline: "Thu Dec 17 BMO: CarMax FQ3 (CONFIRMED, Nasdaq calendar). Consensus EPS $0.40 (MarketBeat $0.425; $0.51 a year ago), revenue $6.48–6.68B by source. Dec 18 $47.50 straddle $5.75 = ±12.0%. KMX −5.04% to $48.05 on 1.8x volume; after hours $46.11–46.89 by source. Report-day moves, last four: +4.7%, −9.0%, −15.1%, −4.2% [Nasdaq calendar / forecast / option chain / historical; Yahoo]", tickers: "KMX · AN · KBH",
    rec: "AVOID: the stock fell on three of four beats and ±12% is already priced; thin options (11k contracts of open interest in the weekly) rule out a play." },
  { id: "c8", ind: "consumer", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Nike FQ2 FY27 (CONFIRMED, company release and Nasdaq calendar); the reaction lands on triple-witching Friday. Consensus EPS $0.36 (others $0.34–0.38; $0.53 a year ago), revenue $11.1B (about −10%); FY27 guide adjusted EPS $1.15–1.35. Dec 18 $34 straddle $2.73 = ±8.1%. Signals conflict: quarter revisions 3 up / 1 down but FY28 0 up / 8 down; next-session moves −3.6%, +4.9%, −15.5%, −10.5%; call OI 265k vs put OI 129k. NKE $33.80, 7.4% under its 50-day, near its 52-week low ($32.92) [Nasdaq calendar / forecast / option chain / historical]", tickers: "NKE · LULU · XRT",
    rec: "WATCH: a stabilising gross margin and China is the bull case from a 52-week low; a third guide cut breaks $32.92. No lean: the signals disagree." },
  { id: "c9", ind: "consumer", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18 BMO: Carnival FQ4 (CONFIRMED, Nasdaq calendar). Consensus EPS $0.22–0.23 vs a ~$0.20 guide, revenue $6.4–6.47B; the first 2027 guide and fuel matter most. Dec 18 $28.50 straddle $1.87 = ±6.6%; report-day moves +13.4%, −4.9%, −4.3%, +9.8%; quarter revisions 2 up / 0 down but FY27 1 up / 2 down; put OI 165k vs call OI 130k. CCL $28.31, at its 50-day. Also BMO: Darden FQ2 (consensus $2.26, revenue $3.27B; DRI $227.12) and Winnebago FQ1 (consensus $0.30; WGO $23.56, −18% in five sessions) [Nasdaq calendar / forecast / option chain / historical]", tickers: "CCL · DRI · WGO",
    rec: "WATCH: WTI at a four-month low is a tailwind for the 2027 guide; a consumer-caution comment in this tape would be punished. No lean." },
  { id: "c10", ind: "consumer", dayIdx: 6, future: true, impact: 1, dir: "MIXED",
    headline: "Sat Dec 19: Super Saturday, the last Saturday before Christmas. Forecasts: NRF holiday sales +4.2% to $1.013T; Adobe online $275.1B (+6.7%), with Cyber Week $48.6B (+9.9%). Thanksgiving-weekend shoppers fell to 182.7M from 202.9M. Mastercard SpendingPulse results date n/a [NRF; Adobe; via search]", tickers: "XRT · AMZN · WMT · TGT",
    rec: "HOLD: online is outgrowing stores; AMZN (above its 200-day) is the relative winner if holiday reads hold up." },
  { id: "c11", ind: "consumer", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22 AMC: KB Home Q4 (CONFIRMED, Nasdaq calendar). Consensus EPS $1.19 (vs $1.92); revenue consensus n/a. KBH $40.88, 20.5% under its 200-day, RSI 31. Wed Dec 23, 10:00 am: November new home sales (prior 701k). No other consumer large-cap earnings Dec 21–30 on the Nasdaq calendar; FedEx is not in the window (next report ESTIMATED Feb 2) [Nasdaq calendar / forecast / historical]", tickers: "KBH · LEN · ITB",
    rec: "WATCH: tonight's Lennar print sets the read-through; no lean until it is known." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "MSFT", name: "Microsoft", rank: 1, spot: "$422.28 (Tue Dec 15 close, −1.38%; overnight ~$425.00, +0.64% at 1:35 am ET) [Nasdaq historical / StockAnalysis ($422.28)]", sentiment: "Bearish",
    catalyst: "No company event before expiry: the tape is the catalyst · preliminary review of the Dec 13–14 Azure incidents still unpublished · Micron Thu Dec 17 AMC and the Lutnick export-control hearing Dec 17, 9:00 am ET (both CONFIRMED) · retail sales today, PCE Dec 23, FOMC minutes Dec 30 (CONFIRMED) · FQ2 earnings Jan 27 (EST., Nasdaq algorithm; cons. EPS $4.86, 0 up / 0 down), after expiry · next ex-dividend Feb 18 ($0.98, Nasdaq), after expiry",
    iv: "IV ~37.5% ATM (Jan 15; 425P 37.1%, 400P 39.7%, 395P 40.1%, 380P 41.8%, 470C 34.3%, 480C 34.2%) · 30-day IV 37.5%, IVR 68, IV percentile 86 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$45.5 (±10.8%, 30 days)", liq: "A — 30d avg ~457k contracts/day (Tue 471k), 20d avg ~27.6M shares/day (Tue 31.1M); OI 8,713 on the 380P, 3,076 on the 395P, 14,102 on the 400P, 5,431 on the 425P, 5,349 on the 470C, 7,362 on the 480C; legs 3.2–7.3% wide ($0.17–0.70) at the Dec 15 close. The 370P (16% wide) failed the gate and is not used [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED and working (yesterday's report $428.19 → $422.28, −1.38%), strikes re-set lower. Microsoft made another 20-day closing low on 1.13x volume: 16.7% under its 50-day ($507.19), 5.9% under its 200-day ($448.92), −11.5% in five sessions and −19.4% in a month, with lower highs since $476.88 (Dec 8); it fell on a day Oracle rose 9.9% and software infrastructure names rallied. Target the $400 round number, then the 1σ level near $377. Risk: RSI 28 is deeply oversold, QQQ is +1.0% overnight on the Trump–Xi chip readout, and IV rank 68 makes puts expensive (hence spreads only). Invalid on a close above $449 (the 200-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $470C / buy $480C (mids 3.55 − 2.325) · Jan 15 '27 · credit $1.22 · capital ~$878 · max profit ~$122 · BE $471.22 · R:R 1:0.14 · POP ~84% · exit +50% (buy back ~$0.61) / stop on a close through $470 or a close above $449; close by Jan 8 (7 days to expiry) — income tier: short strike 1.05σ above spot (Δ 0.16), 7% under the $507 50-day; harvests IV rank 68 and profits if MSFT simply stays below $470" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $425P / sell $395P (mids 18.60 − 7.875) · Jan 15 '27 · debit $10.73 · capital ~$1,073 · max profit ~$1,927 · BE $414.27 · R:R 1:1.80 · POP ~43% · exit +75–100% (~$18.78–21.46) / stop −50% (~$5.37) or a close above $449; close by Jan 5 (10 days to expiry) — near-the-money long (Δ −0.48), short leg 0.60σ lower, just under the $400 round-number target; the short leg offsets expensive IV" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $400P / sell $380P (mids 9.25 − 4.85) · Jan 15 '27 · debit $4.40 · capital ~$440 · max profit ~$1,560 · BE $395.60 · R:R 1:3.55 · POP ~28% · exit +75–100% (~$7.70–8.80) / stop −50% (~$2.20) or a close above $449; close by Jan 5 (10 days to expiry) — pays ~3.5× on a continuation leg through $400 toward $380 (~0.93σ); IV rank 68 rules out a naked long put" },
    ] },
  { ticker: "USO", name: "United States Oil Fund", rank: 2, spot: "$127.39 (Tue Dec 15 close, −1.68%; overnight ~$128.34, +0.75% at 1:35 am ET) [Nasdaq historical / StockAnalysis ($127.39)]", sentiment: "Bearish",
    catalyst: "WTI settled $76.08 (−1.9%) and Brent $83.17 (−1.9%) on Dec 15, four-month lows, despite new tanker strikes near Basra and in Hormuz · API (Dec 15): crude −1.432M bbl vs +0.5M expected · EIA weekly today 10:30 am ET (cons. +0.5M to +0.9M), then Dec 23 and Dec 30 (all CONFIRMED, eia.gov) · no OPEC+ meeting in the window (Q1 2027 targets held) · no earnings, no dividend",
    iv: "IV ~36.6% ATM (Jan 15; 135P 36.2%, 128P 36.5%, 125P 37.0%, 120P 38.3%, 115P 40.4%) · 30-day IV 36.3%, IVR 9, IV percentile 10 [OptionCharts] · no earnings, implied move n/a · 1σ to Jan 15 ±$13.4 (±10.5%, 30 days)", liq: "A — 30d avg ~107k contracts/day (Tue 99k), 20d avg ~2.9M shares/day (Tue 2.3M); OI 4,070 on the 115P, 9,155 on the 120P, 4,623 on the 125P, 5,527 on the 128P, 1,478 on the 135P; legs 2.4–6.2% wide ($0.09–0.30) at the Dec 15 close. XLE was the alternative but its 56P, 57.5P and 59P are 11–16% wide [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED and working (yesterday's report $129.57 → $127.39, −1.68%), Moderate strikes re-set lower. Crude made a four-month low while tankers were being hit in the Gulf: the market is trading the 2027 surplus, a 106 dollar and weak China refinery runs, not the headlines. USO is 4.8% under its 200-day ($133.75) and 13.5% under its 50-day ($147.21), −12.5% in a month; XLE, Exxon and Chevron made new lows on 1.1–1.6x volume. Options are cheap (IV rank 9). Target $114–120 (1σ is $114.03). Risk: the API showed a surprise 1.4M-barrel draw, crude is oversold for a third day (USO RSI 34) and a verified Hormuz disruption would gap it higher. Invalid on a close above $135. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $135P / sell $120P (mids 9.85 − 2.465) · Jan 15 '27 · debit $7.38 · capital ~$738 · max profit ~$762 · BE $127.62 · R:R 1:1.03 · POP ~52% · exit +75–100% (~$12.91–14.76) / stop −50% (~$3.69) or a close above $135; close by Jan 5 (10 days to expiry) — in-the-money long (Δ −0.68) puts the breakeven just above spot, so it profits if USO merely fails to rally; short leg 0.55σ lower at $120" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $128P / sell $115P (mids 5.525 − 1.445) · Jan 15 '27 · debit $4.08 · capital ~$408 · max profit ~$892 · BE $123.92 · R:R 1:2.19 · POP ~41% · exit +75–100% (~$7.14–8.16) / stop −50% (~$2.04) or a close above $135; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.48), short leg 0.93σ lower at $115, near the 1σ level; R:R above 1:2" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $125P (mid 4.15) · Jan 15 '27 · debit $4.15 · capital ~$415 · max profit open-ended to zero (~$682 at $114.03) · BE $120.85 · R:R 1:1.64 at $114.03 · POP ~32% · exit +75–100% (~$7.26–8.30) / stop −50% (~$2.08) or a close above $135; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 9; Δ −0.40, 30 days to expiry; target is the 1σ level" },
    ] },
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 3, spot: "$82.33 (Tue Dec 15 close, −0.01%; overnight ~$82.29, −0.05% at 1:21 am ET) [Nasdaq historical / StockAnalysis ($82.33)]", sentiment: "Bullish",
    catalyst: "10-year 4.84% on Dec 15 (−2 bp) through a hot core PPI (+0.4% vs +0.2%) and Williams' 'further tightening' · retail sales today 8:30 am (cons. 0.0%; control +0.4%) · BoE/ECB Dec 17, BoJ Dec 18 (EST.) · 20-year reopening Dec 22, PCE Dec 23, 2-/5-year auctions Dec 28, 7-year Dec 29, FOMC minutes Dec 30 (all CONFIRMED dates) · next FOMC Jan 26–27, after expiry (Kalshi: hike 78–79%) · last ex-dividend Dec 1 ($0.325, Nasdaq); next date n/a, likely early January, before expiry (ESTIMATE; early-assignment risk on in-the-money short calls)",
    iv: "IV ~11.3% ATM (Jan 15; 81C 11.5%, 82C 11.3%, 83C 11.5%, 85C 12.3%) · 30-day IV 11.3%, IVR 33, IV percentile 58 [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$2.68 (±3.3%, 30 days)", liq: "A — 30d avg ~695k contracts/day (Tue 581k), 20d avg ~38.7M shares/day (Tue 32.4M); OI 37,109 on the 81C, 84,587 on the 82C, 160,390 on the 83C, 138,839 on the 85C; legs 1.7–3.5% wide ($0.01–0.03) at the Dec 15 close. The 78P (12% wide) failed the gate, so no put credit spread at 1σ is offered [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED, flat (yesterday's report $82.34 → $82.33), strikes unchanged because spot is. The test it passed on Tuesday is the thesis: core PPI ran double consensus, Williams called for further tightening, and TLT did not fall while the S&P 500 lost 1.3% and banks hit 52-week lows; the market is pricing tighter policy slowing growth (GDPNow 1.5%, 2s10s +17 bp). It is 2.2% above its 50-day ($80.53) at its 20-day closing high, with options still cheap (IV rank 33). Target the $83.47 200-day, then $85 (1σ is $85.01). Risk: a strong retail control group today, three foreign rate hikes this week, 20-year supply on Dec 22 and a hot PCE on Dec 23 can each send it back to $81; a January hike is ~78% priced. Invalid on a close below $80.50 (the 50-day). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $81C / sell $83C (mids 1.795 − 0.75) · Jan 15 '27 · debit $1.04 · capital ~$104 · max profit ~$96 · BE $82.04 · R:R 1:0.92 · POP ~52% · exit +50% (~$1.56; max value $2.00) / stop −50% (~$0.52) or a close below $80.50; close by Jan 5 (10 days to expiry) — in-the-money long (Δ 0.68) puts the breakeven 0.4% below spot, so it profits if TLT just holds its breakout; a put credit spread was rejected because the only gate-passing pair (80P/79P) sits inside 1σ; close early if the short $83 call is in the money into an ex-dividend date" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $82C / sell $85C (mids 1.19 − 0.285) · Jan 15 '27 · debit $0.90 · capital ~$90 · max profit ~$210 · BE $82.90 · R:R 1:2.33 · POP ~39% · exit +75–100% (~$1.57–1.80) / stop −50% (~$0.45) or a close below $80.50; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.54), short leg 1.00σ higher at $85, beyond the $83.47 200-day; R:R above 1:2" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $83C (mid 0.75) · Jan 15 '27 · debit $0.75 · capital ~$75 · max profit uncapped (~$126 at $85.01) · BE $83.75 · R:R 1:1.68 at $85.01 · POP ~28% · exit +75–100% (~$1.31–1.50) / stop −50% (~$0.38) or a close below $80.50; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 33 and ATM IV only 11%; Δ 0.39, 30 days to expiry; needs a move through the 200-day" },
    ] },
  { ticker: "BA", name: "Boeing", rank: 4, spot: "$150.17 (Tue Dec 15 close, −0.66%; overnight ~$151.00, +0.55% at 1:28 am ET) [Nasdaq historical / StockAnalysis ($150.17)]", sentiment: "Bearish",
    catalyst: "Dec 14: tests failed to validate GE's GE9X mid-seal fix; GE is moving to an alternate design and 777-9 ETOPS testing is on hold · RBC: mid-2027 entry into service in doubt, 2027–2030 free-cash-flow targets pressured · no new timeline expected before Q4 earnings Jan 26 (EST., Nasdaq algorithm; cons. EPS −$0.47, 0 up / 1 down), after expiry · December delivery data in early January (EST.) · no dividend",
    iv: "IV ~35.6% ATM (Jan 15; 160P 35.8%, 150P 35.6%, 145P 37.4%, 140P 38.1%) · 30-day IV 35.4%, IVR 57, IV percentile 68 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$15.3 (±10.2%, 30 days)", liq: "A (put side) — 30d avg ~121k contracts/day (Tue 154k, put/call volume 3.4), 20d avg ~7.4M shares/day (Tue 10.2M); OI 6,179 on the 140P, 8,709 on the 145P, 14,772 on the 150P, 5,899 on the 160P; legs 6.9–9.6% wide ($0.17–1.15) at the Dec 15 close. The 135P (20% wide), 165C (11%) and 175C (27%) failed the gate [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "NEW, replacing JPM as the third short (JPM worked, $294.09 → $290.41, and is not invalidated, but RSI 24, IV percentile 95 and earnings on Jan 14 make it a poor fresh entry). Boeing has a company-specific break rather than a sector one: the GE9X seal fix failed, pushing 777-9 certification risk into 2027–28, and the stock closed at a 52-week low ($150.17) after −8.4% in five sessions, 13.6% under its 50-day ($173.72) and 27% under its 200-day ($205.76), with Tuesday's put volume 3.4x calls. Target $140, then the 1σ level near $135. Risk: RSI 29 is oversold, one analyst calls a slip to 2028 'manageable', and any GE or Boeing statement that the alternate seal protects mid-2027 would squeeze it. Invalid on a close above $160 (Friday's pre-break close was $159.87). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $160P / sell $140P (mids 12.025 − 2.415) · Jan 15 '27 · debit $9.61 · capital ~$961 · max profit ~$1,039 · BE $150.39 · R:R 1:1.08 · POP ~51% · exit +75–100% (~$16.82–19.22) / stop −50% (~$4.80) or a close above $160; close by Jan 5 (10 days to expiry) — in-the-money long (Δ −0.69) puts the breakeven at spot; short leg 0.66σ lower at $140; used because no call credit spread at 1σ passes the gate (165C and 175C fail)" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $150P / sell $140P (mids 5.80 − 2.415) · Jan 15 '27 · debit $3.38 · capital ~$338 · max profit ~$662 · BE $146.62 · R:R 1:1.96 · POP ~41% · exit +75–100% (~$5.92–6.76) / stop −50% (~$1.69) or a close above $160; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.46), short leg 0.66σ lower at the $140 target; the short leg offsets IV rank 57" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM, tight)", text: "Buy $145P / sell $140P (mids 3.925 − 2.415) · Jan 15 '27 · debit $1.51 · capital ~$151 · max profit ~$349 · BE $143.49 · R:R 1:2.31 · POP ~33% · exit +75–100% (~$2.64–3.02) / stop −50% (~$0.76) or a close above $160; close by Jan 5 (10 days to expiry) — pays ~2.3× if BA closes at or below $140 (~0.66σ); a tight OTM spread instead of a long put because IV rank is 57; the 135P failed the width gate" },
    ] },
  { ticker: "META", name: "Meta Platforms", rank: 5, spot: "$657.72 (Tue Dec 15 close, −0.22%; overnight ~$664.95, +1.10% at 1:35 am ET: premiums re-estimated) [Nasdaq historical / StockAnalysis ($657.72)]", sentiment: "Bullish",
    catalyst: "Relative strength: +2.5% in 21 sessions vs QQQ −7.9%, and above its 50- and 200-day while 9 of 11 sectors are below theirs · Stifel initiated at Buy, $765 target (Dec 7); average target ~$844 (TIKR, 62 analysts) · Micron Dec 17 AMC and the export-control hearing Dec 17 (CONFIRMED) are the tech-tape binaries · Q4 earnings Jan 27 (EST., Nasdaq algorithm; cons. EPS $8.12, 1 up / 1 down), after expiry · last ex-dividend Dec 14 ($0.525); next ~March (EST.), after expiry",
    iv: "IV ~42.4% ATM (Jan 15; 580P 47.1%, 570P 47.9%, 670C 42.1%, 700C 40.9%, 730C 40.1%) · 30-day IV 42.7%, IVR 57, IV percentile 72 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$80.9 (±12.2%, 30 days, from $664.95)", liq: "A — 30d avg ~457k contracts/day (Tue 296k), 20d avg ~15.3M shares/day (Tue 11.9M); OI 5,729 on the 570P, 5,811 on the 580P, 3,063 on the 670C, 44,817 on the 700C, 5,061 on the 730C; legs 0.0–3.9% wide ($0.00–0.25) at the Dec 15 close; premiums in the ideas are model re-estimates at the pre-market price (ESTIMATE) [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "NEW, replacing DIS as the second long (DIS went against: $132.21 → $129.72, −1.88%, after failing at its 52-week high; not invalidated above $125, but its put side still fails the gate). Meta is the megacap holding its trend in a correction: $657.72 is above its 50-day ($651.44) and 200-day ($627.51) while QQQ is 8% under both, it lost only 0.2% on Tuesday, and it is +1.1% overnight; Stifel initiated at Buy with a $765 target. Above $687.34 (the December closing high) it targets $700–730. Risk: it fell 4.1% on Monday from that high, the 50-day is only 1% below, capex ($135–145B guided for 2026) left Q3 free cash flow negative, and a correction eventually takes the leaders. Invalid on a close below $640. Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $580P / buy $570P (mids ESTIMATE 6.70 − 5.49) · Jan 15 '27 · credit $1.21 · capital ~$879 · max profit ~$121 · BE $578.79 · R:R 1:0.14 · POP ~86% · exit +50% (buy back ~$0.60) / stop on a close through $580 or a close below $640; close by Jan 8 (7 days to expiry) — income tier: short strike 1.05σ below the pre-market price (Δ −0.14), 11% under the 50-day; harvests IV rank 57 and profits if META simply stays above $580; premiums re-estimated at $664.95 (ESTIMATE; closing mids were 7.75 − 6.375)" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $670C / sell $700C (mids ESTIMATE 31.54 − 18.82) · Jan 15 '27 · debit $12.72 · capital ~$1,272 · max profit ~$1,728 · BE $682.72 · R:R 1:1.36 · POP ~40% · exit +75–100% (~$22.26–25.44) / stop −50% (~$6.36) or a close below $640; close by Jan 5 (10 days to expiry) — near-the-money long (Δ 0.51), short leg at $700 (44.8k open interest), above the $687.34 December high; R:R above 1:1; premiums re-estimated at $664.95 (ESTIMATE; closing mids were 27.95 − 16.275)" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $700C / sell $730C (mids ESTIMATE 18.82 − 10.44) · Jan 15 '27 · debit $8.38 · capital ~$838 · max profit ~$2,162 · BE $708.38 · R:R 1:2.58 · POP ~29% · exit +75–100% (~$14.67–16.76) / stop −50% (~$4.19) or a close below $640; close by Jan 5 (10 days to expiry) — pays ~2.6× on a breakout through $687 toward $730 (~0.80σ); a spread, not a long call, because ATM IV is 42%; premiums re-estimated at $664.95 (ESTIMATE; closing mids were 16.275 − 8.80)" },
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
// today line sits on the boundary between Jun 5 and Jun 6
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Wednesday, Dec 16 2026 — Trading day, built pre-market ~2:15 am ET (overnight-session quotes ~1:35 am ET; the 4 am pre-market had not opened); stock and option quotes = Tue Dec 15 close (S&P 500 −1.3% to 6,893.46, in correction; VIX 25.40); overnight: SPY +0.59%, QQQ +1.04%, WTI ~$76.44 (+0.5%), bitcoin ~$44,343; META premiums re-estimated (ESTIMATE)</b> · window: last 3 days → next 2 weeks ·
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
