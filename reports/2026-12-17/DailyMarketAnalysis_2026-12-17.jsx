import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Thursday, December 17, 2026 — TRADING DAY, built pre-market ~2:15 am ET (overnight-session quotes ~1:35 am ET; the 4 am pre-market had not opened).
 * Stock closes, 50/200-day averages, RSI and 20-day volume computed from Nasdaq historical daily bars (Wed Dec 16 close), cross-checked
 * against Yahoo chart closes. Option bid/ask, open interest and volume from the Nasdaq option chain (Dec 16 session); per-strike IV and
 * delta computed from those mids (Black-76 on the put-call-parity forward, 30 days from Dec 16); IV rank, IV percentile and 30-day option
 * volume from OptionCharts. 1σ and POP use 29 days (Thu Dec 17 → Jan 15). IWM and XOM traded within 1% of Wednesday's close overnight, so
 * their premiums are Wednesday's closing mids; MSFT (+1.50%) and META (+1.37%) premiums are model re-estimates (ESTIMATE).
 * Regime: RISK-OFF (S&P 500 +1.17% Wednesday to 6,974.08 in a narrow, chip-led bounce, still 6.5% under its 50-day and 5.4% under its 200-day; VIX 23.77 vs VIX3M 24.51; 10-year 4.90%, dollar index 106.6, January hike ~78% priced).
 * Window: last 3 days (Dec 14) → coming 2 weeks (Dec 31).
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

// 18-day axis: Dec 14 .. Dec 31 (last 3 days → coming 2 weeks). Today = index 3 (Dec 17).
const DAYS = [
  { idx: 0, date: "Dec 14", dow: "Mon" },
  { idx: 1, date: "Dec 15", dow: "Tue" },
  { idx: 2, date: "Dec 16", dow: "Wed" },
  { idx: 3, date: "Dec 17", dow: "Thu" }, // TODAY
  { idx: 4, date: "Dec 18", dow: "Fri" },
  { idx: 5, date: "Dec 19", dow: "Sat" },
  { idx: 6, date: "Dec 20", dow: "Sun" },
  { idx: 7, date: "Dec 21", dow: "Mon" },
  { idx: 8, date: "Dec 22", dow: "Tue" },
  { idx: 9, date: "Dec 23", dow: "Wed" },
  { idx: 10, date: "Dec 24", dow: "Thu" },
  { idx: 11, date: "Dec 25", dow: "Fri" },
  { idx: 12, date: "Dec 26", dow: "Sat" },
  { idx: 13, date: "Dec 27", dow: "Sun" },
  { idx: 14, date: "Dec 28", dow: "Mon" },
  { idx: 15, date: "Dec 29", dow: "Tue" },
  { idx: 16, date: "Dec 30", dow: "Wed" },
  { idx: 17, date: "Dec 31", dow: "Thu" },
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
  { id: "t1", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 16: chips led the rebound. SMH +5.54% to $432.29 (1.00x volume), the first close above $420 since Dec 11 but still 12.4% under its 50-day ($493.61). AMD +9.30% to $454.45, Micron +7.87% to $801.79, TSMC +5.04%, Intel +4.54%, Broadcom +3.07%, Nvidia +3.41% to $123.28 (low $118.25, 0.94x volume, still 30.7% under its 50-day). Drivers: China's readout that Trump is 'willing to export more chips', and Apple's $8.5B deal for US-made Micron memory. AMD's CEO filed to sell 40,000 shares (~$16.3M). QQQ +1.98% to $638.94. Overnight (~1:40 am ET): SMH $441.91 (+2.2%), NVDA $127.32 (+3.3%) [Nasdaq historical / quote; Motley Fool; CNBC; search summary of AMD filings]", tickers: "SMH · AMD · NVDA · MU · TSM · INTC",
    rec: "HOLD / WATCH: average volume on a +5.5% day is a relief bounce, not yet a trend change. Bulls want NVDA above $127.53 (Dec 11 close); a SMH close back under $420 after today's hearing says the gap failed (a bear put spread fits there)." },
  { id: "t2", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 16 BMO: Jabil FQ1 FY27 blowout. Revenue $12.5B (guide $10.6–11.4B), core EPS $4.96 vs ~$4.05 consensus (guide $3.80–4.20), GAAP EPS $3.88. FQ2 guide: revenue $11.5–12.5B, core EPS $4.79–5.39. FY27 outlook raised to revenue $50.4B (from $44.5B), core EPS $22.25 (from $17.55), core margin 6.5%, free cash flow above $1.8B; AI-related revenue ~$27.6B, +92%. JBL +20.99% to $287.42 on 4.01x volume (high $293.50), back above its 50-day ($261.51), 6.2% under its 200-day ($306.58); $291.00 overnight. It broke a run of three sold reports; Ciena also surged [Jabil IR; Nasdaq historical / quote; Yahoo; CNBC]", tickers: "JBL · CIEN · DELL · SMCI",
    rec: "HOLD, don't chase a 21% gap: buy a pullback that holds $266.72 (Wednesday's low); the 200-day at $306.58 is the next test. Positive read-through for AI hardware (DELL, SMCI, CLS)." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16: megacaps split and Microsoft missed the bounce. MSFT +0.00% to $422.29 (1.13x volume) on a +2% day for QQQ: 16.4% under its 50-day ($505.05), 6.0% under its 200-day ($449.02), −11.4% in ten sessions; no company-specific news found. Meta +3.07% to $677.91, above its 50-day ($650.22) and 200-day; Alphabet +1.31% to $266.00. Apple −0.34% to $326.57 (a fourth straight decline) despite the Micron supply deal; Amazon −0.23% to $250.29; Tesla −0.72%. Sources conflict on MSFT's close (Yahoo $419.42, Morningstar $421.86 per search) [Nasdaq historical; search summaries]", tickers: "MSFT · META · GOOGL · AAPL · AMZN",
    rec: "AVOID new MSFT longs below the 200-day ($449.02); a close under $418.67 (Wednesday's low) extends the slide, and a put debit spread fits that break. META is the megacap holding its averages: HOLD above $650." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 16: Oracle follow-through and an AI-cloud squeeze. ORCL +3.79% to $112.42 on 1.56x volume (high $115.58), +14.0% in two sessions since the FQ2 beat, still 5.6% under its 50-day ($119.14) and 25% under its 200-day ($149.07). CoreWeave +14.35% to $47.16 (1.19x volume) on a favourable Baird note and the tech rebound, despite leaving the Nasdaq-100 on Dec 21; it remains 13.3% under its 50-day ($54.40). Palantir +2.81% to $182.96 [Nasdaq historical; Motley Fool; search summary for the Baird note]", tickers: "ORCL · CRWV · PLTR",
    rec: "HOLD ORCL: the gap is holding above $106.61 (Wednesday's low); a close over the 50-day ($119.14) is the buy signal. AVOID chasing CRWV into Friday's index-deletion selling." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 16: Anthropic made a second straight record close the day after its lock-up release: +1.69% to $131.40 (intraday record $134.57, low $125.36) on 0.69x its 20-day average volume; +17.6% in ten sessions. Overnight $134.87 (+2.6%). Reports cite a JPMorgan estimate of $12.7B of index demand ahead of its Nasdaq-100 entry before the open Mon Dec 21. Next lock-up tranches: Jan 5 (up to 303M shares), Jan 19 and Feb 2 (up to 353M each; one table lists Feb 26) [Nasdaq historical / quote; search summaries of lock-up trackers and Motley Fool]", tickers: "ANT · QQQ",
    rec: "HOLD, don't add into the index buy: forced demand ends at Friday's close and the Jan 5 tranche follows. A close under $125.36 (Wednesday's low) would be the first sign supply is winning. No option play: no IV history yet." },
  { id: "t6", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 16: application software was sold on a +2% Nasdaq-100 day. Salesforce −2.69% to $156.77 on 1.56x volume, a new 20-day closing low, 25.5% under its 50-day and −18.5% in ten sessions, after a downgrade to Sell on AI risk to its core product (Barron's headline; broker not confirmed). ServiceNow −1.76% to $75.91 (low $74.24, lowest since early 2023 per Benzinga) as KeyBanc cut its target to $70 from $80, Underweight. Accenture −3.02% to $220.90 on 2.66x volume the day before results. IGV still +1.35% to $97.90, carried by infrastructure names; Adobe +1.59% [Nasdaq historical; Benzinga; Barchart via search]", tickers: "CRM · NOW · ACN · IGV",
    rec: "AVOID seat-based software while it makes lows on up days. Bearish traders: put debit spreads on CRM below $153.53 (Wednesday's low), not outright puts after an 18% slide. Prefer infrastructure software (NET, DDOG)." },
  { id: "t7", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16: Trump–Xi chip follow-up is still one-sided. China's foreign ministry repeated that 'President Trump said the United States is willing to export more chips to China'; the White House did not respond to a request for comment (PBS), and no product, licence or date has been named. The trade truce still expires Jan 10, 2027 with no extension agreed: USTR Greer said he did not expect one at the G20, ties it to rare-earth supply, prefers short extensions, and said new Section 301 investigations are expected before year-end [PBS NewsHour; investinglive; unusualwhales / roic.ai via search]", tickers: "NVDA · AMD · SMH · QQQ",
    rec: "WATCH: Wednesday's 5.5% chip rally rests on an unconfirmed readout. A US confirmation or a truce extension is upside for NVDA / AMD; silence into Jan 10 leaves a gap risk. Use defined-risk positions only." },
  { id: "t8", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Thu Dec 17 BMO: Accenture FQ1 FY27 (CONFIRMED, Nasdaq calendar; results not out at ~2 am ET). Consensus EPS $3.90 (Nasdaq/Zacks, 8 estimates, range $3.71–3.98; year ago $3.94), revenue ~$19.36B vs the $18.95–19.60B guide; FY27 EPS guide $14.39–14.81. Year-ago bookings $20.9B. Revisions 0 up / 3 down in 30 days. Dec 18 $220 straddle $19.65 = ±8.9%; skew flat to call-rich ($210 put $5.10 vs $232.50 call $5.35), put/call OI 0.80. ACN −3.02% to $220.90 on 2.66x volume, three straight declines, 7.5% under its 50-day ($238.89); $221.44 overnight [Nasdaq calendar / forecast / option chain / historical; Accenture guidance via search]", tickers: "ACN · IBM · CTSH",
    rec: "WATCH the bookings number: below $218.58 (20-day closing low) the next reference is Wednesday's $213.08 low; a clean beat after a 6% three-day slide can squeeze toward the 50-day ($238.89). Wait for the print." },
  { id: "t9", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Thu Dec 17, 9:00 am ET: Commerce Secretary Lutnick testifies at Senate Banking on export-control oversight (CONFIRMED by PBS / AP / C-SPAN / CNBC; banking.senate.gov returned 403 on re-fetch). The Republican chairman had threatened a subpoena. Senators of both parties want to know how Nvidia chips reached China via Megaspeed and other data centres (Kennedy: controls are 'leaking like the Titanic'; Moreno: Commerce 'may not be set up' for it); Democrats are probing Cantor Fitzgerald conflicts. Lutnick denies wrongdoing. NVDA Dec 18 $123 straddle $6.12 = ±5.0%, put/call OI 0.65 [PBS; AP via Seattle Times; NBC; Nasdaq option chain]", tickers: "NVDA · AMD · SMH",
    rec: "WATCH: a commitment to suspend or review Nvidia's China / Southeast Asia licences puts $118.25 (Wednesday's low) and the $119.22 closing low back in play (bear put spread if $118 breaks); testimony that echoes the Doral readout targets $127.53–130." },
  { id: "t10", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Thu Dec 17 AMC: Micron FQ1 FY27 (CONFIRMED, Nasdaq calendar); the reaction lands on triple-witching Friday. Guide: revenue $61.5B ± $1.5B, gross margin ~86.25%, EPS $38.15 ± $1.00. Consensus EPS $38.22 (Nasdaq; $38.28–38.49 elsewhere), revenue $61.8–62.3B; the February-quarter guide matters most (FQ2 consensus EPS $41.69). Dec 18 $800 straddle $63.90 = ±8.0%; skew flat ($760 put $15.43 vs $840 call $16.95), put/call OI 0.98; revisions 2 up / 0 down. MU +7.87% to $801.79 on the $8.5B Apple deal, right at its 50-day ($801.00) and 200-day ($798.08); $815.78 overnight. BlackBerry FQ3 also AMC (CONFIRMED): consensus EPS $0.04–0.05, revenue ~$148.5M vs $143–154M guide; $11.50 straddle ±12.5%; BB $11.44 [Nasdaq calendar / forecast / option chain / historical; previews via search]", tickers: "MU · SNDK · WDC · SMH · BB",
    rec: "WATCH: MU ran 11.4% in ten sessions into the print, so the bar is higher than a week ago. Holding $777.70 (Wednesday's low) after the report keeps memory constructive; a February-quarter guide below consensus reopens $739–743. BB: P/C OI 0.36 is crowded-long; don't chase." },
  { id: "t11", ind: "tech", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18, close: index-rebalance auction on quarterly options expiration (third Friday); changes take effect before the open Mon Dec 21 (CONFIRMED, Nasdaq Dec 11 release and S&P DJI Dec 4 release). Nasdaq-100 adds Anthropic, General Motors, Hilton, Kimberly-Clark and Medline; drops Alnylam, CoreWeave, DexCom, Microchip Technology and Old Dominion. S&P 500 adds Cheniere and Roivant, drops Alexandria Real Estate and Mosaic. Micron's post-earnings reaction falls in the same session. The Nasdaq earnings calendar shows no tech reports Friday (Carnival and Darden only). A social-media claim that ANT also joins the S&P 500 is not in S&P's release [Nasdaq release; S&P DJI release; Nasdaq calendar]", tickers: "QQQ · ANT · CRWV · MCHP · MU",
    rec: "HOLD: expect heavy closing-auction volume and pinning near big strikes (QQQ $640, NVDA $125); don't read direction into the last hour. Index-add buying in ANT ends at the close." },
  { id: "t12", ind: "tech", dayIdx: 7, future: true, impact: 1, dir: "MIXED",
    headline: "Mon Dec 21 – Thu Dec 31: index changes effective Dec 21 (CONFIRMED), then a thin tech calendar. The Nasdaq earnings calendar, checked for every weekday Dec 21–31, shows no large-cap tech report (only RF Industries Dec 21 AMC and Endava Dec 22; Paychex Dec 22 BMO is the nearest services name). A dedicated search found no big-tech keynote, developer conference, investor day or large US tech IPO in the window (40C3 hacker congress Dec 26–27; one $31.5M micro-cap IPO listed Dec 21). NYSE closes early at 1:00 pm ET Thu Dec 24 and is shut Fri Dec 25 and Fri Jan 1 (CONFIRMED, nyse.com) [Nasdaq calendar; nyse.com; MarketBeat via search]", tickers: "QQQ · ANT · SMH",
    rec: "HOLD: after Micron there is no scheduled tech catalyst until January, so macro data, the chip-policy headlines and thin holiday liquidity drive the tape. Keep position sizes small; QQQ needs $672 (20-day high) to repair the trend." },
  { id: "t13", ind: "tech", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 31 and just beyond the window: the early-January tech catalysts to position for. Anthropic lock-up tranche Tue Jan 5 (up to 303M shares: 174M Class A, 129M Class N), then Jan 19 (up to 353M) (CONFIRMED by several trackers citing the prospectus; not re-read on EDGAR). CES 2027 runs Wed Jan 6 – Sat Jan 9, media days Jan 4–5: AMD keynote Jan 5, 10:00 am PT with Jack Huynh (ESTIMATED, one listing); Nvidia is not on the official keynote list, though The Information reports Huang will appear (ESTIMATED). The US–China trade truce expires Sun Jan 10 (CONFIRMED) with no extension agreed; Section 301 actions are expected before year-end (no date) [lock-up trackers / Motley Fool; The Shortcut / The Ambient; Supply Chain Dive; investinglive]", tickers: "ANT · NVDA · AMD · SMH",
    rec: "WATCH: the Dec 15 unlock was absorbed with index demand behind it; Jan 5 has none, so trim ANT strength into year-end rather than add. For chips, the Jan 10 truce date is the binary: hedge NVDA / SMH with January put spreads rather than selling outright." },
  { id: "e1", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 16: crude snapped back from four-month lows. WTI settled $78.34 (+2.97%), Brent $86.18 (+3.62%, its biggest gain since early November) after Mon $77.52 / $84.78 and Tue $76.08 / $83.17; a surprise US stock draw and new Gulf tanker attacks outweighed the 2027 surplus view (IEA ~2.5M b/d). USO +3.89% to $132.34 on 0.64x volume, still 1.2% under its 200-day ($133.96). Equities barely followed: XLE +0.40% to $57.19 (RSI 29), Exxon +0.18% to $146.90 (RSI 26), Chevron +0.73% to $192.81, ConocoPhillips +0.41% [Yahoo chart; investinglive; Nasdaq historical]", tickers: "USO · XLE · XOM · CVX",
    rec: "HOLD / no new shorts: USO is back at its 200-day ($134) and the $135 stop is in play; energy equities need XLE back above $58.82 (the Dec 11 close) before a long makes sense." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 16, 10:30 am ET: EIA confirmed the API draw for the week ended Dec 11: crude −2.074M bbl vs +0.860M expected (stocks just over 420M), gasoline +3.109M vs +2.100M, distillate +0.637M vs +1.660M; Cushing and refinery runs n/a (eia.gov blocked from this sandbox). It is the first draw in at least five weeks (prior week +2.361M). WTI bounced off a double bottom near $75.60; next resistance $79.07–79.62, then the 200-hour average at $80.32 [investinglive; Yahoo chart]", tickers: "USO · XLE",
    rec: "WATCH: one draw with a gasoline build is not a trend change, but it took away the inventory argument for shorts; bearish view only returns on a WTI close back under $76." },
  { id: "e3", ind: "energy", dayIdx: 3, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 17 overnight: Gulf tanker attacks are now near-daily and crude is finally pricing them. Reported Wednesday: drones hit two tankers loading near Basra (one ablaze, crews evacuated) and a third 100+ nautical miles offshore; a projectile started an engine-room fire on a tanker ~100 nm east of Ras Al Khafji (UK maritime agency); Iran's Guards said four tankers were burning in Hormuz, two after hitting mines (unverified). Overnight Brent traded above $88 (~+1.8–2%), WTI $79.78 (+1.8%); USO $134.05 (+1.29%) pre-market, Exxon $145.44 (−0.99%) [investinglive; Oilprice; Yahoo chart; Nasdaq quote]", tickers: "USO · XLE · XOM",
    rec: "WATCH: WTI is testing $79.62–80.32 resistance; a USO close above $135 ends the bearish setup. Keep any energy short defined-risk while ships are being hit daily." },
  { id: "e4", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 16: gold fell more than 2% to a two-week low (spot low $3,625; February futures settled $3,638.80, −2.66%) as the dollar and yields rose: 10-year 4.877% (+3.6 bp), retail-sales control group +0.7%, ~84% odds of a January Fed hike. GLD −1.19% to $335.09; overnight futures $3,702 (+1.7%), GLD $337.34 (+0.67%). BofA survey: a record net 33% of fund managers call gold undervalued. Natural gas $3.897 (+1.2%), UNG +0.83% to $10.94 on 0.48x volume; overnight $3.89, UNG $10.83 (−1.01%) [investinglive; Yahoo chart; Nasdaq historical / quote]", tickers: "GLD · UNG",
    rec: "AVOID gold longs while real yields rise: broken support at $3,669 is now resistance and the December low near $3,570 is the test; GLD needs to reclaim $340.79 (the Dec 11 close) first." },
  { id: "e7", ind: "energy", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 21: NYMEX January WTI futures expire (ESTIMATED: Barchart lists 12/21/26; CME's own calendar not retrieved). The January contract trades at $79.78 vs February at $79.40, a $0.38 premium for prompt barrels as tanker attacks tighten nearby supply. API weekly inventories follow Tue Dec 22, 4:30 pm ET (ESTIMATED, usual slot) [Barchart via search; Yahoo chart]", tickers: "USO · XLE",
    rec: "WATCH: expiry in thin pre-holiday trade can exaggerate moves in the front month; USO holds later contracts, so judge the trend by the $135 level, not the expiring price." },
  { id: "e8", ind: "energy", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: two EIA releases in one session. Weekly petroleum status report at 10:30 am ET (CONFIRMED: eia.gov lists no December exception) and natural gas storage moved up to 12:00 pm ET for Christmas (CONFIRMED holiday exception, ir.eia.gov). Last petroleum print: crude −2.074M vs +0.860M expected. Markets close early Dec 24 and are shut Dec 25 [eia.gov; ir.eia.gov; investinglive]", tickers: "USO · UNG · XLE",
    rec: "WATCH: thin holiday trade exaggerates inventory surprises; cut size or use spreads into the release. A second straight crude draw would support WTI above $80." },
  { id: "e9", ind: "energy", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 29 – Thu Dec 31: NYMEX January natural gas expires Dec 29 (ESTIMATED, Barchart); EIA petroleum report Wed Dec 30, 10:30 am ET and gas storage Thu Dec 31, 10:30 am ET (both CONFIRMED on EIA schedules, no exception). ICE February Brent expiry (about Dec 30) not re-verified. No OPEC+ decision is scheduled: the Nov 29 ministerial deferred 2027 targets to June and the next JMMC is late January or early February 2027 (Novak, TASS); no date found for the monthly core-group meeting. No energy company of size reports Dec 17–31 [eia.gov; ir.eia.gov; Barchart; TASS; Nasdaq earnings calendar]", tickers: "USO · UNG · XLE",
    rec: "HOLD: expiry-week rolls in thin trade can whip USO and UNG (January gas $3.89 vs February $3.30 is a steep roll); no scheduled supply decision before late January." },
  { id: "h1", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 14 – Tue Dec 15: a run of trial setbacks. Bristol Myers −8.40% to $54.87 Monday after milvexian (with J&J) missed in the Phase 3 LIBREXIA Stroke trial, then −2.50% and −0.07% to $53.46 (RSI 28, 11.5% under its 200-day). Cabaletta −70.78% to $0.27 Monday after halting an autoimmune cell therapy on a patient death. Barron's reported three deaths among 128 patients on Merck's embibatinib (the $6.7B Terns deal); Merck −2.19% Tuesday. Gilead −3.98% and −3.25% to $154.43. Offsets: Oruka +16.26% Monday on one-year psoriasis data [Nasdaq historical; stockanalysis; BioPharma Dive]", tickers: "BMY · MRK · GILD · CABA",
    rec: "AVOID Bristol Myers until it bases: bearish below $55 (Monday's close); $53.46 is a new 20-day low with no sign of buyers." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 16: Pfizer fell a second day after its below-consensus 2027 guide: −4.10% to $25.50 on 1.84x volume (−8.8% in two sessions), RSI 25, 5.9% under its 200-day ($27.10) and a new 20-day low; no new downgrade found, and positive Elrexfio Phase 3 data did not help. Overnight $25.57 (+0.27%). European pharma ADRs also slid: AstraZeneca −2.10%, GSK −2.21%; Merck −1.23% to $134.27 despite positive enlicitide and tulisokibart Phase 3 results; Lilly −1.21%; J&J −0.85% [Nasdaq historical / quote; stockanalysis]", tickers: "PFE · MRK · AZN · LLY",
    rec: "AVOID: oversold but still falling on volume; bearish below $26.59 (Tuesday's close). A bear put spread fits only if spreads are tight; otherwise wait for a bounce toward $26.59–27.10 to sell." },
  { id: "h3", ind: "health", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Wed Dec 16: UnitedHealth's investor day (Enterprise Summit) held the line. UNH opened −3.2% at $326.94, hit $325.25 (under the $330.48 20-day low), then closed +0.33% at $338.88 on 0.85x volume; overnight $339.50 (+0.18%). Management repeated 2027 adjusted EPS above $23.50 (>13% growth) and revenue above $457B, kept the 13–16% long-term growth framework and will fold pharmacy care delivery into home delivery from Jan 1. Managed care mostly rose: Humana +2.12% to $425.89, Centene +0.99%, Elevance +0.36%, IHF +0.84%; CVS −1.45% to $76.74. UNH is still 10.9% under its 50-day, −17.8% in a month [stockanalysis; Nasdaq historical / quote]", tickers: "UNH · HUM · ELV · CVS",
    rec: "WATCH: the intraday reversal from $325 is the first constructive sign; a close above $343.76 (Wednesday's high) targets $350, a close under $330.48 resumes the downtrend." },
  { id: "h4", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 16: neuroscience readouts lifted biotech. Xenon +24.88% to $52.86 (7.7x volume): azetukalner met the primary endpoint of the Phase 3 X-NOVA2 depression trial, a −3.94-point HAMD-17 difference vs placebo at week six (p=0.00000052); adverse-event discontinuations 19.8%. Alkermes +27.20% to $67.91 (6.6x volume): alixorexton met primary and secondary endpoints in the Phase 2 Vibrance-3 idiopathic hypersomnia study, a read-through for orexin agonists. Oruka +15.63% to $121.75 after pricing an $800M offering at $100. XBI +0.96% to $156.50, above its 50-day ($153.49); XLV +0.26% to $176.34 [company releases via stockanalysis; Reuters; Nasdaq historical]", tickers: "XENE · ALKS · ORKA · XBI",
    rec: "HOLD winners, do not chase: ALKS closed above the $62.63 average analyst target with RSI 83; XENE support is the $42.33 pre-data close. XBI stays constructive above $153.49." },
  { id: "h7", ind: "health", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: FDA goal date for Mineralys' lorundrostat in hypertension (CONFIRMED, company releases; no later update found). The filing rests on Launch-HTN (Phase 3) and Advance-HTN; the open question is how broad the label is. MLYS −2.57% to $12.90, a new 20-day closing low, 24.5% under its 50-day ($17.09), RSI 33; overnight $13.15 (+1.94%). Options are thin and wide: Jan 15 $15 call 1.50/1.80 vs $10 put 0.80/1.45; large open interest in the $20 (20,680) and $25 (12,474) calls looks like older positioning, not a signal [Mineralys IR; Nasdaq historical / option chain]", tickers: "MLYS",
    rec: "WATCH: the stock is priced for disappointment, so an approval with a broad label could squeeze toward $15.85 (20-day high); a delay or narrow label breaks $12. Shares only, small size." },
  { id: "h8", ind: "health", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: FDA goal date for Gilead / Kite's anito-cel in relapsed or refractory multiple myeloma (CONFIRMED, Gilead release; no decision reported yet). New iMMagine-1 data at ASH: 69% of patients progression-free at 18 months; the debate is differentiation vs Carvykti. GILD +0.52% to $155.24, its first gain after a multi-day slide; RSI 32, 5.7% under its 50-day ($164.54), −10.9% in 10 sessions. Dec 24 options: $160 call 1.85/2.29 (open interest 1,174) vs $150 put 0.59/2.50, too wide to read a skew [Gilead / Business Wire; stockanalysis; Nasdaq historical / option chain]", tickers: "GILD",
    rec: "HOLD: approval is the expected outcome and looks priced; a clean label could carry the stock back toward $160, while a close under $154.43 reopens the slide. No option play: spreads too wide." },
  { id: "h9", ind: "health", dayIdx: 13, future: true, impact: 1, dir: "MIXED",
    headline: "Sun Dec 27 – Wed Dec 30: FDA goal date for Viatris' fast-acting meloxicam (MR-107A-02) for acute pain, Dec 27 (CONFIRMED, Viatris IR; a Sunday, so action could come Dec 24 or Dec 28); VTRS +1.47% to $19.29, exactly at its 50-day. Saol's SL1009 (private) Dec 30. Cogent's bezuclastinib decision in non-advanced systemic mastocytosis (Dec 30) is expected to slip after the FDA asked for safety measures; no new date; COGT $26.07. No FDA advisory committee found in the window (fda.gov calendar returned no rows) and no healthcare earnings of size Dec 17–31. J.P. Morgan Healthcare Conference: Jan 11–14, 2027, outside the window [Viatris IR; NeurologyLive; Barron's via stockanalysis; Nasdaq earnings calendar]", tickers: "VTRS · COGT",
    rec: "HOLD: low-impact decisions in holiday trade; VTRS support is $19.01 (20-day low). Position for JPM week pre-announcements in January rather than these dates." },
  { id: "f2", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 15: second straight broad decline. S&P 500 −1.30% to 6,893.46, Dow −1.62% to 47,713.51 (−786 points, negative for 2026), Nasdaq-100 −0.86% to 25,728.48, Russell 2000 −1.34% to 2,585.55; VIX 25.40. SPY $688.57 on 1.24x volume. November PPI −0.1% m/m as expected but core +0.4% vs +0.2% consensus; Empire State 15.9 vs 10.4. Treasuries rallied anyway: 2-year 4.67%, 10-year 4.84%, 30-year 5.24%. The Nasdaq calendar also shows TIC net long-term flows at −$13.7B vs +$164.2B expected, with foreign Treasury buying −$22.8B [Yahoo chart data; Nasdaq historical; AP; Nasdaq economic calendar; home.treasury.gov]", tickers: "SPY · DIA · TLT",
    rec: "REDUCE into strength: Tuesday's low (SPY $688.57 close, S&P 6,893) is now the level to hold; a close back under it reopens the downtrend." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 16: a chip-led bounce. S&P 500 +1.17% to 6,974.08, Nasdaq-100 +2.04% to 26,252.68, Nasdaq Composite +1.48% to 23,448.50, Russell 2000 +0.82% to 2,606.77, Dow +0.43% to 47,916.42 (ending its losing streak). VIX −6.4% to 23.77 (VIX3M 24.51). Drivers: reports the US will allow more chip exports to China after the Trump–Xi meeting and Apple's $8.5B memory deal with Micron (Philadelphia Semiconductor index +5.99%, AMD +9.3%). Narrow: the Dow and small caps lagged, and SPY $696.15 (+1.10%, 1.06x volume) stopped just short of Monday's $697.43 close; it is still 6.4% under its 50-day ($744.09) and 5.3% under its 200-day ($735.49). Advance/decline counts: n/a [Yahoo chart data; Nasdaq historical; Motley Fool; Yahoo Finance live blog]", tickers: "SPY · QQQ · IWM · DIA",
    rec: "HOLD, don't chase: one up day on a single-sector catalyst. A close above $697.43 (overnight $701.28) is the first repair signal; failure there favours a bear call spread above $705." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Wed Dec 16, 8:30 am ET: November retail sales 0.0% m/m ($748.7B), in line with the 0.0% consensus (October revised to +0.3%); ex-autos 0.0% vs −0.1%; control group +0.7% vs +0.4% expected, ex-autos-and-gas +0.7%, as lower gasoline prices masked gains in clothing, electronics and online. Softer elsewhere: industrial production −0.1% vs +0.1% (manufacturing −0.2%, capacity use 76.7%); flash PMIs manufacturing 52.2 vs 54.0, services 51.7 vs 54.5, composite 51.3 from 53.7; NAHB 24 vs 25, the lowest since December 2011. GDPNow Q4 rose to 1.7% from 1.5%. XRT +0.75% to $83.76 [Nasdaq economic calendar; Yahoo Finance; census.gov schedule]", tickers: "XRT · SPY · TLT · ITB",
    rec: "WATCH: strong core spending with weak surveys and housing is a stagflation-tinted mix. Avoid homebuilders (ITB $84.93, −10.2% in 10 sessions) while 30-year mortgage rates sit at 7.32%." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 16: rates and the dollar rose on the firm control group. Treasury par curve: 2-year 4.71% (+4 bp), 10-year 4.90% (+6 bp), 30-year 5.30% (+6 bp), 2s10s +19 bp; TLT −0.84% to $81.64 on 1.22x volume (overnight $81.12). Dollar index +0.85% to 106.62, its highest since March 2025; FXE and FXB closed at 52-week lows ahead of the ECB and BoE. Fed Vice Chair Bowman said she backed last week's hike to 4.00–4.25%, is 'more focused on upside risks to inflation', estimates November core PCE at 3.4% y/y (headline 3.7%) and that policy 'is not on a preset course'. Kalshi for Jan 26–27: 25 bp hike 78–79%, hold 19–20%, unchanged from Tuesday [home.treasury.gov; Nasdaq historical; Yahoo; federalreserve.gov; Kalshi]", tickers: "TLT · UUP · FXE · SPY",
    rec: "HOLD TLT only above $80.50; the two-day bond rally reversed and it remains under its 200-day ($83.43). A strong dollar at 106+ is a headwind for multinationals' Q4 earnings." },
  { id: "f6", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16: banks bounced less than the market and on heavy volume. KRE +0.50% to $60.54 (2.04x volume, one day off its 52-week closing low of $60.24; 13% under its 50-day), XLF +0.68% to $53.17 (2.1% under its 200-day at $54.31), JPMorgan +0.55% to $292.01, Bank of America +1.29% to $44.78, Goldman +2.48% to $792.94, Wells Fargo +1.38%, Citi +1.12%; American Express −0.18% to $289.07, a new 52-week closing low. The KBW Bank index is about 22% below its August 14 record (bear market); cited causes are cyber costs and breaches (Huntington −6.65% on Dec 11 after a hacker claim, $12.84 now), Fed hikes and AI-lending doubts. Wells Fargo's Mayo calls the selloff overdone. No new bank cyber incident was reported Wednesday [Nasdaq historical; JournalArta citing Bloomberg data; Axios]", tickers: "KRE · XLF · JPM · BAC · GS",
    rec: "AVOID new longs until XLF reclaims $54.31; KRE below $60.24 is a fresh breakdown where a bear put spread fits. JPMorgan reports Jan 14 with expense guidance the focus." },
  { id: "f7", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 16: crypto made new lows while stocks bounced. Bitcoin ranged $42,485–45,166 (Yahoo hourly), under Tuesday's $43,633 low, and was about $45,065 at 2 am ET Thursday; the Dec 5 low on Yahoo daily data is $40,864. IBIT −3.54% to $24.76, Coinbase −4.13% to $86.57 (−19.9% in 10 sessions), Strategy −5.51% to $53.63 (−36.1% in 10 sessions), all at 52-week closing lows. Spot bitcoin ETF flows for Dec 15–16: n/a (Farside blocked); the last confirmed figures are six straight weekly outflows through Dec 4 and a record $6.2B out in November [Yahoo chart data; Nasdaq historical; stockanalysis.com; Cointelegraph]", tickers: "IBIT · COIN · MSTR",
    rec: "AVOID: bearish below $45,000; $40,864 is the level that matters, and Strategy's 36% slide in two weeks shows forced selling rather than a base." },
  { id: "f8", ind: "finance", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Thu Dec 17: two central banks before the US open (both dates CONFIRMED on their own sites; results not yet out). Bank of England 7:00 am ET: +25 bp to 4.25% expected (Bank Rate now 4%); Wednesday's UK CPI was 3.6% vs 3.7% expected and unemployment rose to 4.7%. ECB 8:15 am, press conference 8:45: +25 bp expected (deposit rate 2.75%, main refi 2.90%), the third hike of 2026; a Reuters poll is split 38–34 on whether more follow, and December eurozone flash PMIs missed (composite 51.3 vs 52.0). Overnight at ~1:36 am ET: SPY $701.28 (+0.74%), QQQ $647.34 (+1.31%), TLT $81.12 (−0.64%), dollar index 106.47 [bankofengland.co.uk; ecb.europa.eu; Nasdaq economic calendar / quote; Reuters via Morningstar]", tickers: "FXE · FXB · TLT · SPY",
    rec: "WATCH: both hikes are priced and both currencies sit at 52-week lows (FXE $98.46), so a 'last hike' signal extends dollar strength while a hawkish Lagarde pushes global yields up and tests TLT $80.50." },
  { id: "f9", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Thu Dec 17, 8:30 am ET: jobless claims (consensus 195k; prior 193k, 4-week average 191,750, continuing 1.661M), Philadelphia Fed (12.3 vs 6.3), November housing starts 1.260M and permits 1.310M (CONFIRMED, census.gov), import prices −0.4%; pending home sales 10:00 am (+0.2% after −4.7%). Treasury announces sizes for the 20-year, 2-year FRN and 5-year TIPS reopenings (CONFIRMED, Treasury schedule). FactSet FQ1 BMO (CONFIRMED, Nasdaq calendar): consensus EPS $5.03; it beat in each of the last four quarters; FDS $302.51 after +3.84% Wednesday on 2.18x volume. Micron reports AMC and sets Friday's tone for the index [Nasdaq economic / earnings calendar; DOL; census.gov; Treasury tentative auction schedule; Nasdaq historical]", tickers: "SPY · TLT · FDS · ITB",
    rec: "WATCH: claims under 200k keep the January hike at ~79%; housing is the weak spot (NAHB 24). For FactSet, hold rather than chase a stock that ran 3.8% into the print." },
  { id: "f10", ind: "finance", dayIdx: 4, future: true, impact: 3, dir: "BEARISH", conf: 2, basis: "EWJ fell on 6 of the 7 BoJ decision days in 2026 (Jan 23 −0.35%, Mar 19 −0.08%, Apr 28 −0.14%, Jun 16 +0.06%, Jul 31 −0.96%, Sep 18 −0.93%, Oct 30 −2.14%); SPY fell on 5 of 7; EWJ 10-session drift −6.4% [boj.or.jp meeting dates; Nasdaq historical]",
    headline: "Fri Dec 18 (overnight Thu–Fri ET): Bank of Japan decision at the end of its Dec 17–18 meeting (CONFIRMED, boj.or.jp), statement around 10 pm ET Thursday and Ueda's press conference ~1:30 am ET. A hike from 1.25% to 1.50% is almost fully priced after Ueda's Nov 30 signal (Reuters), the third of 2026 and the highest rate since 1995; sources say the BoJ is cautious about a back-to-back January move. USD/JPY 162.16; Japan's November exports rose 11.5% vs 15.1% expected and November national core CPI (consensus 2.6%) lands hours earlier. EWJ $85.42, −6.4% in 10 sessions [boj.or.jp; Reuters via Zawya; Nasdaq economic calendar; Yahoo; Nasdaq historical]", tickers: "EWJ · SPY · FXY",
    rec: "AVOID EWJ into the decision: a priced hike with no January follow-through keeps the yen weak, while a hawkish surprise is a global carry-unwind risk. Bearish below $84.47 (Wednesday's low)." },
  { id: "f11", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18: triple witching and the quarterly index rebalance at the close (ESTIMATED: third Friday; exchange notice not checked). University of Michigan final December sentiment 10:00 am ET (CONFIRMED, sca.isr.umich.edu; consensus 55.7 vs 51.5 final November, 1-year inflation expectations 3.5%, 5-year 3.2%); Q3 current account 8:30 am (CONFIRMED, bea.gov; consensus −$328.0B); leading index 10:00. First session after Micron's results. Friday SPY options: the $682 put costs about $1.71 vs $0.62 for the $710 call, normal index skew [umich; bea.gov; Nasdaq economic calendar / option chain]", tickers: "SPY · QQQ · IWM",
    rec: "HOLD: SPY rose on 2 of the last 4 quarterly expirations, no edge. Expect pinning near $695–700 and heavy closing volume; avoid opening short-dated options into the rebalance." },
  { id: "f12", ind: "finance", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: Conference Board consumer confidence 10:00 am ET (CONFIRMED, conference-board.org; prior 103.3, up 11.4 points in November). 20-year bond reopening at 1:00 pm (CONFIRMED, Treasury schedule; prior reopenings were $13B; the last two 20-year sales cleared at 5.459% and 5.469%; par 20-year yield now 5.33%) plus 52-week bills. Paychex FQ2 BMO (CONFIRMED, Nasdaq calendar): consensus EPS $1.29, no estimate revisions shown; PAYX $107.13, −7.7% in 10 sessions, and it moved −8.77%, −1.72%, +3.03%, −1.72% on its last four reports. Mon Dec 21: 13- and 26-week bills, Chicago Fed activity index [conference-board.org; Treasury tentative schedule; TreasuryDirect; Nasdaq calendar / historical]", tickers: "TLT · PAYX · SPY",
    rec: "WATCH the 20-year tail: weak demand near 5.3% in a holiday week would push TLT toward $80.50; for Paychex wait for the print, three of the last four reactions were negative." },
  { id: "f13", ind: "finance", dayIdx: 9, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 23, 8:30 am ET: Q3 GDP third estimate (consensus 4.3%, unchanged) and November personal income and outlays with PCE (both CONFIRMED, bea.gov); durable goods 8:30 and new home sales 10:00 (CONFIRMED, census.gov; prior 701k). Prior core PCE +0.3% m/m, 3.3% y/y. The Cleveland Fed nowcast for November is headline +0.06% and core +0.25% m/m; Bowman's own estimate is core 3.4% y/y and headline 3.7%, i.e. core ticking up. Also 2-year FRN and 5-year TIPS reopenings (CONFIRMED, Treasury) and the last full session before the holiday. On the last eight PCE days SPY rose 5 times and TLT 3, no edge [bea.gov; census.gov; Cleveland Fed; federalreserve.gov; Nasdaq economic calendar / historical]", tickers: "TLT · SPY",
    rec: "WATCH: core at +0.3% m/m (3.4% y/y) is already in Fed speeches and in the 79% January-hike price; +0.4% would hit the 2-year and stocks, +0.2% is the relief case for TLT above $82." },
  { id: "f14", ind: "finance", dayIdx: 10, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 24: NYSE closes early at 1:00 pm ET (eligible options 1:15 pm) and is closed Fri Dec 25 (CONFIRMED, nyse.com). Weekly jobless claims 8:30 am Thursday per the Nasdaq calendar (ESTIMATED: Labor Department holiday schedule not confirmed). 4- and 8-week bill auctions; Treasury announces 2-, 5- and 7-year note sizes (CONFIRMED, Treasury schedule) [nyse.com; Nasdaq economic calendar; Treasury tentative auction schedule]", tickers: "SPY · TLT",
    rec: "HOLD: no new positions into a half-day; short-dated options lose three non-trading days of time value over the long weekend." },
  { id: "f15", ind: "finance", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 28 – Tue Dec 29: 2-year and 5-year note auctions both on Mon Dec 28 and the 7-year on Tue Dec 29 (CONFIRMED, Treasury tentative schedule; all settle Dec 31). Mon 8:30 am: advance goods trade balance (prior −$149.68B) and wholesale / retail inventories, Dallas Fed manufacturing 10:30 (Nasdaq calendar; ESTIMATED). BoJ Summary of Opinions from the Dec 17–18 meeting is published Mon Dec 28 Tokyo time (CONFIRMED, boj.or.jp). Case-Shiller home prices are not yet listed on the Nasdaq calendar (usual slot Tue Dec 29, ESTIMATED). Par yields now: 2-year 4.71%, 5-year 4.73% [Treasury tentative auction schedule; Nasdaq economic calendar; boj.or.jp; home.treasury.gov]", tickers: "TLT · SHY · SPY",
    rec: "WATCH: three coupon auctions in two thin sessions with a January hike 79% priced; a tail at the 2-year says the front end has further to reprice, strong demand supports TLT." },
  { id: "f16", ind: "finance", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 30, 2:00 pm ET: minutes of the Dec 8–9 FOMC meeting, which raised the funds rate to 4.00–4.25% with projections pointing to at least two more hikes in 2027 (CONFIRMED, federalreserve.gov calendar). Chicago PMI 9:45 am (prior 57.4; Nasdaq calendar, ESTIMATED). Next FOMC Jan 26–27, 2027 (CONFIRMED; one wire story said Jan 28, the Fed's calendar says Jan 27). Kalshi: January 25 bp hike 78–79%, hold 19–20%; March hike 56–57%. On the seven 2026 minutes days SPY rose 4 times and TLT 4, no edge [federalreserve.gov; Kalshi; Nasdaq economic calendar / historical]", tickers: "TLT · SPY · XLF",
    rec: "WATCH: how many members wanted a faster pace is the tell; hawkish minutes hit the 2-year (4.71%) and banks first. No reason to pre-position in a holiday-thin tape." },
  { id: "f17", ind: "finance", dayIdx: 17, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 31: full NYSE session (no early close listed), then closed Fri Jan 1, 2027 (CONFIRMED, nyse.com); year-end rebalancing and the 2-, 5- and 7-year notes settle. Jobless claims 8:30 am (ESTIMATED; not yet on the Nasdaq calendar). No CPI or jobs report falls in the Dec 18–31 window: next are JOLTS Jan 5, the December jobs report Fri Jan 8 and December CPI Wed Jan 13 (PPI Jan 14), all before the Jan 26–27 FOMC (CONFIRMED, bls.gov). No financial-sector earnings of note after Paychex; JPMorgan opens bank earnings Jan 14 (per press report, not checked on IR) [nyse.com; bls.gov; Treasury tentative auction schedule; Nasdaq earnings calendar]", tickers: "SPY · TLT · XLF",
    rec: "HOLD: the next real macro test is the Jan 8 jobs report. Year-end liquidity is thin, so use spreads rather than outright options and keep size small." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Mon Dec 14 – Wed Dec 16: no relief for Boeing after the failed GE9X mid-seal fix. BA −5.44% Monday to $151.17, −0.66% Tuesday, +0.23% Wednesday to $150.52 (−12.9% in 10 sessions; $151.10 overnight). GE Aerospace fell three sessions running, −2.25%, −2.73%, −2.72%, to $320.20 (−7.5% from Friday's $346.19). GE confirmed one solution 'will not meet our mid-seal durability standards' and is moving to a different one; ETOPS testing stays on hold pending FAA approval; Boeing has announced no new 777X delay and no analyst downgrade was found [Aviation Week; The Air Current; 24/7 Wall St; Nasdaq historical / quote]", tickers: "BA · GE",
    rec: "AVOID BA below $160 (Monday's breakdown level); no timeline before Q4 results in late January. GE has now lost more than BA since Friday: WATCH $320, a bear put spread fits only if that breaks." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 16 AMC: Lennar FQ4 was a large miss and the guide was worse. EPS $0.79 ex-items vs $1.44 consensus (GAAP $0.06; $2.03 a year ago); revenue $7.65B vs $8.73B; new orders 15,954 (−20%) vs a 19,500–20,500 guide; deliveries 19,448 vs 22,000–23,000; gross margin 12.2% (14.4% before $163M of impairments) vs a 15.5–16.0% guide. Q1 guide: orders ~16,000, deliveries ~15,500, ASP ~$350K, gross margin ~11% with SG&A ~11%; FY27 deliveries ~70,000 (77,670 in FY26). Miller: the market 'continued to materially deteriorate'. LEN closed −2.14% at $69.93, then $64.70 overnight (−7.5%; after-hours reports range −7.8% to −9.2%). Call today 11:00 am ET. ITB −0.93% to $84.93, D.R. Horton −1.32%, KB Home −1.98% to $40.07; NAHB index 24 vs 25 expected [Lennar 8-K; Investing.com; Yahoo; Nasdaq historical / quote / economic calendar]", tickers: "LEN · ITB · DHI · KBH · TOL",
    rec: "AVOID / SELL rallies: an ~11% gross margin against ~11% SG&A means roughly zero homebuilding profit next quarter. Bearish while LEN is under $68.74 (Wednesday's low); builders with Dec–Jan reports (KBH) are the put-spread candidates." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Wed Dec 16: November retail sales were flat (0.0% vs 0.0% expected; October +0.3%) but the control group rose +0.7% vs +0.4% expected and sales ex-gas +0.5%; restaurants +0.8%; Redbook +9.8% y/y. Retail stocks only stabilised after Tuesday's rout: XRT +0.75% to $83.76 (still under the $85.13 breakdown level), Target +2.37% to $162.37, Costco +0.17% to $1,013.51, Home Depot −0.54% to $328.54, Walmart −0.77% to $119.43, Amazon −0.23% to $250.29, Lowe's −0.57%, XLY −0.29%. M&A: Sportsman's Warehouse +92.8% Tuesday to $2.68 on a $3.05 cash tender from Great Outdoors Group [Reuters via Investing.com; ABC/AP; SEC 8-K; Nasdaq economic calendar / historical]", tickers: "XRT · TGT · COST · HD · WMT · AMZN",
    rec: "HOLD, no chase: a control-group beat that Walmart and Home Depot could not rally on is a weak response. XRT needs a close above $85.13 to repair; under $82.43 (Wednesday's low) the downtrend resumes." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 16: Stellantis −9.60% to $2.73 in New York (Milan −9% to €2.58, the lowest since the 2021 merger; −25% in 10 sessions) after Bloomberg reported at least four suppliers will see year-end payments slip into 2027, one worth more than €50M; Reuters said the company is stretching payment terms to conserve cash and Stellantis did not deny it. Monday it fell −8.08% on plans to idle nine North American assembly plants for one to eight weeks in Q1 2027 to clear inventory. Liquidity is reported at €46.5B and the rating is still investment grade. GM +2.05% to $82.55, Ford +0.53% to $11.43 [Reuters via Yahoo; Bloomberg via Global Banking and Finance; Benzinga; Nasdaq historical]", tickers: "STLA · GM · F",
    rec: "AVOID STLA: cash conservation plus plant idling is a balance-sheet story, not a dip. GM above $80.33 (Wednesday's low) is the relative-strength name; auto suppliers with Stellantis exposure are the second-order risk." },
  { id: "c5", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16: Tesla faded a second regulatory headline. The California DMV confirmed Tesla has applied for a driverless testing permit (it holds only a safety-driver permit; approval would not allow paid driverless rides; no decision date). The stock opened near $371.5 and closed −0.72% at $363.56 on 27.3M shares, below its 36.3M average, on a day QQQ rose 1.98%. The EU-wide approval of 'Tesla Assisted Driving' voted Dec 15 is still not live: rollout waits for the Commission to publish the decision, no date given, HW4 only. $371.44 overnight (+2.2%) [Gotrade; Finwire; Nasdaq historical / quote]", tickers: "TSLA",
    rec: "HOLD: two regulatory wins in two days and the stock is still under Tuesday's $379.02 high and its 50-day. Above $379 it is a momentum long; below $358.93 (Wednesday's low) the news has been sold." },
  { id: "c6", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Thu Dec 17 BMO: CarMax FQ3, General Mills FQ2 and Cintas FQ2 (CONFIRMED, Nasdaq calendar; not yet out at ~3 am ET). CarMax: consensus EPS $0.40 (vs $0.51), revisions 0 up / 3 down; Dec 18 $50 straddle ≈ $4.88 = ±9.9%; KMX +2.85% to $49.42; last four report days +4.7%, −9.0%, −15.1%, −4.2%. General Mills: consensus $0.95 (vs $1.10), 0 up / 2 down; $30 straddle ≈ $1.33 = ±4.4%; GIS −1.27% to $30.29, a new 52-week low, −10.2% in 10 sessions. Cintas: consensus $1.36 (vs $1.21), 1 up / 0 down; ±3.8% ESTIMATED from wide quotes; CTAS $217.59. Also today: 8:30 am housing starts (consensus 1.260M vs 1.309M) and permits (1.310M); 10:00 am pending home sales (+0.2% expected after −4.7%) [Nasdaq calendar / forecast / option chain / historical; NAR schedule]", tickers: "KMX · GIS · CTAS · ITB",
    rec: "WATCH, no pre-print trades: KMX fell on three of four beats and ±10% is priced; GIS at a low with falling estimates needs a held FY guide to bounce (resistance $31.46). After Lennar, weak starts or pending sales would hit builders again." },
  { id: "c7", ind: "consumer", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Thu Dec 17 AMC: Nike FQ2 FY27 (CONFIRMED, Nasdaq calendar); the reaction lands on Friday's triple witching. Consensus EPS $0.36 (range $0.34–0.39; $0.53 a year ago), revenue ≈ $11.1B (−10.6%); Greater China seen ≈ $1.08B (−24%) after −26% in Q1; FY27 guide is revenue down high-single digits and EPS $1.15–1.35, and the CFO gave no gross-margin guide (Q1 42.8%; year-ago Q2 40.6%). Dec 18 $33.50 straddle ≈ $2.72 = ±8.1%. Revisions: quarter 3 up / 1 down, FY28 0 up / 8 down; call OI 273K vs put OI 127K; last four next-session moves −3.6%, +4.9%, −15.5%, −10.5%. NKE −0.62% to $33.59, 7.9% under its 50-day ($36.48); 52-week low $31.97 [Nasdaq calendar / forecast / option chain / historical; IG; Zacks via Nasdaq; FX Leaders]", tickers: "NKE · LULU · XRT",
    rec: "WATCH: gross-margin expansion against the easy 40.6% comparison is the bull case toward the 50-day ($36.48); a cut to the $1.15–1.35 guide or worse China breaks $31.97. No directional trade before the print." },
  { id: "c8", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18 BMO: Carnival FQ4 (CONFIRMED, Nasdaq calendar). Consensus EPS $0.22–0.23 vs the $0.20 guide (net yields +1.7%; $0.34 a year ago), revenue $6.4–6.5B; the first FY27 guide and unhedged fuel are the swing factors. Dec 18 $28.50 straddle ≈ $1.78 = ±6.2%; skew flat (27.5 put $0.40 vs 30 call $0.36); put OI 166K vs call OI 130K; quarter revisions 2 up / 0 down, FY27 1 up / 2 down; last four report days +13.4%, −4.9%, −4.3%, +9.8%. CCL +1.34% to $28.69, just above its 50-day ($28.30). Same morning: Darden FQ2 (consensus $2.26 vs $2.08; FY27 revisions 3 up / 0 down; ±5.2% ESTIMATED from wide quotes; DRI $228.08) and Winnebago FQ1 (consensus $0.30; WGO $23.95, −21.7% in 10 sessions after Thor's weak FY27 guide) [Nasdaq calendar / forecast / option chain / historical; Zacks and GuruFocus via TradingView; Finimize]", tickers: "CCL · DRI · WGO",
    rec: "WATCH: CCL above $28.30 with a FY27 EPS guide at or over the $2.56 consensus opens $30–31 (heavy call OI); a cautious booking comment sends it to $27. DRI has the cleaner estimate trend; restaurants were +0.8% in November retail sales." },
  { id: "c9", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18 – Sun Dec 20: Disney's 'Avengers: Doomsday' opens (CONFIRMED release date); weekend box office is reported Sunday Dec 20 and prices in Monday. Disney fell −2.68% Wednesday to $126.24 on 22.7M shares (about −1.9% after the $1.00 ex-dividend) when TD Cowen's Doug Creutz (Hold, $123 target) warned weak reviews could shorten the run and hurt the Marvel brand; Rotten Tomatoes was 45% on 170+ reviews. Opening forecasts still range from above $300M (TD Cowen) to $375M (Morgan Stanley) and $370–400M (BoxOffice Pro) against the $360M record; Erste upgraded Disney to Buy the same day. DIS is −4.5% in two sessions from a failed 52-week-high test [Pirates and Princesses citing TD Cowen / Morgan Stanley; BoxOffice Pro; Yahoo chart dividend; Nasdaq historical]", tickers: "DIS · CNK · IMAX",
    rec: "WATCH: an opening above $360M despite the reviews would unwind Wednesday's drop (resistance $129.72); under $300M confirms the TD Cowen view and puts the $123 target in play. No lean: forecasts and reviews point opposite ways." },
  { id: "c10", ind: "consumer", dayIdx: 5, future: true, impact: 1, dir: "MIXED",
    headline: "Sat Dec 19: Super Saturday, then the first hard holiday read: Mastercard SpendingPulse (ESTIMATED Dec 23–26; last year's preliminary release came on Dec 23, 2025 and showed +3.9%). The bar this year is Mastercard's own forecast of +5.5% ex-autos and gas for Nov 1 – Dec 24 (online +11%, in-store +3.6%, about 2.8 points of it inflation). Tracking so far is firm: Redbook same-store sales +9.8% y/y last week (TheStreet Pro: big-box sales at their best pace since 2021) and the November control group +0.7%, yet XRT is −4.8% in 10 sessions at $83.76 [Mastercard; Business Wire via search; Nasdaq economic calendar / historical; TheStreet Pro]", tickers: "XRT · AMZN · WMT · TGT · MA",
    rec: "HOLD: data are better than the tape; a SpendingPulse print at or above +5.5% is the catalyst for an XRT reclaim of $85.13, while a miss with stocks already weak argues for staying out until January comps." },
  { id: "c11", ind: "consumer", dayIdx: 8, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "Close-peer read-through: Lennar's Dec 16 FQ4 missed EPS by 45% ($0.79 vs $1.44), orders −20% and 18% under its own guide low end, Q1 gross margin guided to ~11%, LEN −7.5% overnight [Lennar 8-K; Nasdaq quote]; drift: KBH −15.3% in 10 sessions to a 52-week low, 21.9% under its 200-day [Nasdaq historical]. Not counted: revisions 0 up / 0 down; skew flat (Jan 15 $37 put ≈ $1.15 vs $43 call ≈ $1.30); only four reaction observations (1 up / 3 down). Caveat: simple 14-day RSI is 14, so part of this is priced",
    headline: "Tue Dec 22 AMC: KB Home FQ4 and FY26 (CONFIRMED, company release of Dec 8 and Nasdaq calendar). Consensus EPS $1.19 (vs $1.92 a year ago; 7 estimates, none revised in 30 days, so they predate Lennar); revenue consensus n/a. Jan 15 $40 straddle ≈ $4.75 = ±11.9% through expiry (the nearest listed expiry after the report). KBH −1.98% to $40.07, a 52-week low ($39.84 intraday), 21.9% under its 200-day ($51.32); $39.60 on thin overnight volume. Last four next-session moves −3.0%, +16.7%, −1.5%, −8.5%. Wed Dec 23, 10:00 am: November new home sales (prior 701K) [KB Home release; Nasdaq calendar / forecast / option chain / historical / economic calendar]", tickers: "KBH · LEN · DHI · ITB",
    rec: "AVOID longs into the print; bearish under $39.84. The Jan 15 chain is thin (about 13K contracts of open interest), so a bear put spread only with limit orders, e.g. the $40/$35 if Lennar's gap does not recover above $68.74." },
  { id: "c12", ind: "consumer", dayIdx: 17, future: true, impact: 1, dir: "MIXED",
    headline: "Dec 23 – Dec 31: an empty consumer/industrial calendar, then a crowded first week of January. The Nasdaq earnings calendar shows no consumer or industrial large cap reporting Dec 23–31 (Paychex Dec 22 BMO is the last S&P name); FedEx is not in the window: it now reports on a calendar year (last report Oct 28; December quarter consensus $6.38, date n/a). No large-cap consumer investor day, shareholder vote or product event was found for Dec 18–31. Next: Tesla Q4 deliveries (ESTIMATED Jan 2–4; last year's came Jan 2), CES Jan 6–9 in Las Vegas (CONFIRMED; Waymo co-CEO keynote Jan 5, Stellantis CEO also listed), December retail sales Jan 15 (CONFIRMED, Census). Boeing December deliveries and December auto sales dates n/a [Nasdaq calendar / forecast / surprise; CES; Census; Tesla IR via search]", tickers: "TSLA · FDX · BA · GM",
    rec: "WATCH: with no scheduled catalysts, year-end tax-loss selling in 52-week-low names (LEN, KBH, NKE, GIS, BA, WGO) is the main flow risk; do not add to losers before January." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "MSFT", name: "Microsoft", rank: 1, spot: "$422.29 (Wed Dec 16 close, +0.00%; overnight ~$428.61, +1.50% at 1:35 am ET: premiums re-estimated) [Nasdaq historical / Yahoo chart ($422.29)]", sentiment: "Bearish",
    catalyst: "No company event before expiry: relative weakness is the catalyst (flat on a +2.04% Nasdaq-100 day) · Micron Thu Dec 17 AMC and the Lutnick export-control hearing today 9:00 am ET (CONFIRMED) · BoJ Dec 18, PCE Dec 23, FOMC minutes Dec 30, jobs report Jan 8, CPI Jan 13 (all CONFIRMED, before expiry) · FQ2 earnings Jan 27 (EST., Nasdaq algorithm), after expiry; cons. EPS n/a this run · next ex-dividend Feb 18 ($0.98, Nasdaq), after expiry",
    iv: "IV ~36.5% ATM (Jan 15; 430P 36.6%, 400P 39.7%, 380P 41.5%, 475C 34.3%, 480C 34.2%) · 30-day IV 37.2%, IVR 67, IV percentile 85 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$44.1 (±10.3%, 29 days, from $428.61)", liq: "A — 30d avg ~457k contracts/day (Wed 457k), 20d avg ~27.8M shares/day; OI 5,021 on the 475C, 8,187 on the 480C, 9,971 on the 430P, 13,992 on the 400P, 8,729 on the 380P; legs 5.0–9.8% wide ($0.20–1.20) at the Dec 16 close. The 470C (10.2% wide) now fails the gate and is not used; premiums in the ideas are model re-estimates at the overnight price (ESTIMATE) [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED, flat (yesterday's report $422.28 → $422.29), strikes re-set to the overnight price. The new evidence is what it did not do: on a day the Nasdaq-100 rose 2.04% and SMH 5.5%, Microsoft closed unchanged on 1.13x volume, 16.4% under its 50-day ($505.05) and 6.0% under its 200-day ($449.02), −18.5% in a month, with application software sold alongside it (Salesforce −2.7%, ServiceNow −1.8%). Target the $400 round number, then the 1σ level near $384. Risk: RSI 28 is deeply oversold, it is +1.5% overnight with QQQ +1.3%, and a strong Micron print tonight could lift all of tech; IV rank 67 makes puts expensive (hence spreads only). Invalid on a close above $449 (the 200-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $475C / buy $480C (mids ESTIMATE 3.54 − 2.83) · Jan 15 '27 · credit $0.70 · capital ~$430 · max profit ~$70 · BE $475.70 · R:R 1:0.16 · POP ~83% · exit +50% (buy back ~$0.35) / stop on a close through $475 or a close above $449; close by Jan 8 (7 days to expiry) — income tier: short strike 1.05σ above the overnight price (Δ 0.17), 6% under the $505 50-day; harvests IV rank 67 and profits if MSFT simply stays below $475; premiums re-estimated at $428.61 (ESTIMATE; closing mids were 2.745 − 2.18)" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $430P / sell $400P (mids ESTIMATE 17.46 − 7.11) · Jan 15 '27 · debit $10.35 · capital ~$1,035 · max profit ~$1,965 · BE $419.65 · R:R 1:1.90 · POP ~42% · exit +75–100% (~$18.11–20.70) / stop −50% (~$5.17) or a close above $449; close by Jan 5 (10 days to expiry) — near-the-money long (Δ −0.47), short leg 0.65σ lower at the $400 round-number target (14.0k open interest); the short leg offsets expensive IV; premiums re-estimated at $428.61 (ESTIMATE; closing mids were 20.95 − 9.025)" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $400P / sell $380P (mids ESTIMATE 7.11 − 3.45) · Jan 15 '27 · debit $3.65 · capital ~$365 · max profit ~$1,635 · BE $396.35 · R:R 1:4.48 · POP ~23% · exit +75–100% (~$6.39–7.30) / stop −50% (~$1.82) or a close above $449; close by Jan 5 (10 days to expiry) — pays ~4.5× on a continuation leg through $400 toward $380 (~1.10σ); IV rank 67 rules out a long put; premiums re-estimated at $428.61 (ESTIMATE; closing mids were 9.025 − 4.575)" },
    ] },
  { ticker: "IWM", name: "iShares Russell 2000 ETF (index hedge)", rank: 2, spot: "$258.54 (Wed Dec 16 close, +0.77%; overnight ~$259.48, +0.36% at 1:37 am ET) [Nasdaq historical / Yahoo chart ($258.54)]", sentiment: "Bearish",
    catalyst: "Portfolio hedge, not a single-event trade · BoJ decision Fri Dec 18 (CONFIRMED; hike to 1.50% priced) and triple witching · PCE and Q3 GDP Dec 23, 2-/5-/7-year auctions Dec 28–29, FOMC minutes Dec 30, jobs report Jan 8, CPI Jan 13 (CONFIRMED dates, all before expiry) · next FOMC Jan 26–27, after expiry (Kalshi: 25 bp hike 78–79%) · no earnings; ex-dividend date n/a (short calls are out of the money)",
    iv: "IV ~21.6% ATM (Jan 15; 260P 21.4%, 255P 22.6%, 245P 25.3%, 275C 18.8%, 280C 18.6%) · 30-day IV 21.7%, IVR 31, IV percentile 60 [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$15.7 (±6.1%, 29 days)", liq: "A — 30d avg ~2.02M contracts/day (Wed 1.90M, put/call volume 1.93), 20d avg ~26.7M shares/day; OI 25,326 on the 275C, 46,425 on the 280C, 76,505 on the 260P, 108,682 on the 255P, 42,761 on the 245P; legs 1.3–3.9% wide ($0.02–0.09) at the Dec 16 close [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "NEW, the index hedge for a risk-off tape, replacing USO (stopped out in spirit: $127.39 → $132.34, +3.9%, $134.05 overnight against a $135 invalidation as tanker attacks finally lifted crude). Small caps bounced least on Wednesday: Russell 2000 +0.82% vs Nasdaq-100 +2.04%, with IWM 5.5% under its 50-day ($273.56) and 7.7% under its 200-day ($280.03), regional banks (KRE) one day off a 52-week closing low on 2x volume, the 2-year back at 4.71%, a January hike 78–79% priced and Wednesday's data soft where small caps live (NAHB 24, industrial production −0.1%, flash PMIs 52.2 / 51.7). Options are the cheapest of the four plays (IV rank 31). The hedge pays below $256.57 (Tuesday's closing low); target $245, with 1σ at $242.81. Risk: a chip-led rally broadens, RSI 36 is near oversold, and put/call open interest of 2.21 says hedges are already crowded. Invalid on a close above $273.56 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $275C / buy $280C (mids 1.045 − 0.51) · Jan 15 '27 · credit $0.53 · capital ~$447 · max profit ~$53 · BE $275.53 · R:R 1:0.12 · POP ~86% · exit +50% (buy back ~$0.27) / stop on a close through $275 or a close above $273.56; close by Jan 8 (7 days to expiry) — income tier: short strike 1.05σ above spot (Δ 0.14), above the $273.56 50-day; profits if IWM simply stays below $275 through the January data" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $260P / sell $245P (mids 6.565 − 2.205) · Jan 15 '27 · debit $4.36 · capital ~$436 · max profit ~$1,064 · BE $255.64 · R:R 1:2.44 · POP ~41% · exit +75–100% (~$7.63–8.72) / stop −50% (~$2.18) or a close above $273.56; close by Jan 5 (10 days to expiry) — at-the-money long (Δ −0.50), short leg 0.86σ lower at $245, near the 1σ level; R:R above 1:2 in the deepest chain of the four plays" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $255P (mid 4.60) · Jan 15 '27 · debit $4.60 · capital ~$460 · max profit open-ended to zero (~$759 at $242.81) · BE $250.40 · R:R 1:1.65 at $242.81 · POP ~29% · exit +75–100% (~$8.05–9.20) / stop −50% (~$2.30) or a close above $273.56; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 31; Δ −0.38, 29 days to expiry; the straight hedge, with the 1σ level as target" },
    ] },
  { ticker: "META", name: "Meta Platforms", rank: 3, spot: "$677.91 (Wed Dec 16 close, +3.07%; overnight ~$687.20, +1.37% at 1:36 am ET: premiums re-estimated) [Nasdaq historical / Yahoo chart ($677.91)]", sentiment: "Bullish",
    catalyst: "Relative strength: +8.2% in 21 sessions vs QQQ −3.4%, the one megacap above both its 50- and 200-day · overnight it is testing $687.34, the Dec 11 closing high · Micron Thu Dec 17 AMC and the export-control hearing today (CONFIRMED) are the tech-tape binaries · Q4 earnings Jan 27 (EST., Nasdaq algorithm), after expiry; cons. EPS n/a this run · last ex-dividend Dec 14 ($0.525, Nasdaq); next ~March (EST.), after expiry",
    iv: "IV ~42.6% ATM (Jan 15; 600P 46.7%, 590P 47.8%, 690C 42.5%, 710C 41.8%, 720C 41.2%, 740C 41.5%) · 30-day IV 43.2%, IVR 58, IV percentile 75 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$82.6 (±12.0%, 29 days, from $687.20)", liq: "A — 30d avg ~458k contracts/day (Wed 479k), 20d avg ~15.4M shares/day; OI 8,584 on the 600P, 3,687 on the 590P, 2,922 on the 690C, 3,493 on the 710C, 14,849 on the 720C, 4,119 on the 740C; legs 1.5–8.3% wide ($0.25–1.05) at the Dec 16 close. The 580P (18.5% wide) and 750C (11.6%) failed the gate; premiums in the ideas are model re-estimates at the overnight price (ESTIMATE) [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED and working (yesterday's report $657.72 → $677.91, +3.07%), strikes re-set higher. Meta led the megacaps on the bounce while Microsoft was flat and Apple fell: $677.91 is 4.3% above its 50-day ($650.22) and 8.0% above its 200-day ($627.62) while QQQ is still 6% under both, RSI 59, and overnight it trades at the $687.34 December closing high. A close above that level targets $720–740. Risk: it dropped 4.1% from that same high on Dec 14, so this is a retest, not yet a breakout; the bounce was narrow and chip-led, IV rank 58 is not cheap, and a correction eventually takes the leaders. Invalid on a close below $650 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $600P / buy $590P (mids ESTIMATE 6.20 − 5.18) · Jan 15 '27 · credit $1.02 · capital ~$898 · max profit ~$102 · BE $598.98 · R:R 1:0.11 · POP ~87% · exit +50% (buy back ~$0.51) / stop on a close through $600 or a close below $650; close by Jan 8 (7 days to expiry) — income tier: short strike 1.06σ below the overnight price (Δ −0.13), 8% under the 50-day; harvests IV rank 58 and profits if META simply stays above $600; premiums re-estimated at $687.20 (ESTIMATE; closing mids were 7.875 − 6.625)" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $690C / sell $720C (mids ESTIMATE 33.16 − 19.93) · Jan 15 '27 · debit $13.24 · capital ~$1,324 · max profit ~$1,676 · BE $703.24 · R:R 1:1.27 · POP ~42% · exit +75–100% (~$23.17–26.48) / stop −50% (~$6.62) or a close below $650; close by Jan 5 (10 days to expiry) — near-the-money long (Δ 0.53), short leg at $720 (14.8k open interest), 0.40σ above the overnight price and beyond the $687.34 December high; R:R above 1:1; premiums re-estimated at $687.20 (ESTIMATE; closing mids were 29.025 − 17.075)" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $710C / sell $740C (mids ESTIMATE 23.99 − 14.21) · Jan 15 '27 · debit $9.78 · capital ~$978 · max profit ~$2,022 · BE $719.78 · R:R 1:2.07 · POP ~34% · exit +75–100% (~$17.11–19.56) / stop −50% (~$4.89) or a close below $650; close by Jan 5 (10 days to expiry) — pays ~2.1× on a breakout through $687 toward $740 (~0.64σ); a spread, not a long call, because ATM IV is 43%; premiums re-estimated at $687.20 (ESTIMATE; closing mids were 20.725 − 12.075)" },
    ] },
  { ticker: "XOM", name: "Exxon Mobil", rank: 4, spot: "$146.90 (Wed Dec 16 close, +0.18%; overnight ~$147.69, +0.54% at 1:38 am ET; an earlier overnight print showed $145.44) [Nasdaq historical / Yahoo chart ($146.90)]", sentiment: "Bearish",
    catalyst: "Divergence: WTI +2.97% to $78.34 and Brent +3.62% on Dec 16 (EIA crude −2.074M bbl vs +0.860M expected, Gulf tanker attacks) while XOM rose 0.18% and XLE 0.40% · EIA weekly Dec 23 and Dec 30, 10:30 am ET (CONFIRMED) · January WTI expiry Dec 21 (EST.) · no OPEC+ meeting in the window · Q4 earnings Jan 29 (EST., Nasdaq algorithm), after expiry; cons. EPS n/a this run · ex-dividend date n/a (Nasdaq returned none; historically mid-February, ESTIMATE, after expiry)",
    iv: "IV ~27.2% ATM (Jan 15; 155P 25.5%, 150P 25.8%, 145P 27.2%, 140P 28.3%) · 30-day IV 27.2%, IVR 49, IV percentile 20 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$11.2 (±7.7%, 29 days)", liq: "A (put side) — 30d avg ~53.6k contracts/day (Wed 98k, put/call volume 1.74), 20d avg ~14.4M shares/day; OI 4,294 on the 155P, 14,112 on the 150P, 5,089 on the 145P, 5,036 on the 140P; legs 5.1–9.0% wide ($0.17–0.55) at the Dec 16 close. The 135P (14.9% wide) and the 160C (12.6%) failed the gate, so no call credit spread at 1σ is offered [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "NEW, replacing BA (flat, $150.17 → $150.52, thesis intact, but its 140P, 135P and 165C now fail the width gate, leaving too few liquid strikes) and taking the energy slot from USO. Crude's best day since early November did not lift the oil majors: Exxon added 0.18% and sits 12.4% under its 50-day ($167.77) and 6.7% under its 200-day ($157.51) after a gap from $161.01 to $152.54 on Dec 11 and −10.0% in five sessions, with put volume 1.74x calls. When the equities will not follow the commodity up, they tend to follow it down. Target $140, then the 1σ level at $135.66. Risk: this is the weakest-evidence play: RSI 26 is deeply oversold, no company-specific cause for the slide was found, and a verified Hormuz closure would squeeze every energy short. Invalid on a close above $152.54 (the Dec 11 gap-day close). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $155P / sell $140P (mids 9.325 − 1.895) · Jan 15 '27 · debit $7.43 · capital ~$743 · max profit ~$757 · BE $147.57 · R:R 1:1.02 · POP ~53% · exit +75–100% (~$13.00–14.86) / stop −50% (~$3.71) or a close above $152.54; close by Jan 5 (10 days to expiry) — in-the-money long (Δ −0.75) puts the breakeven just above spot, so it profits if XOM merely fails to rally; short leg 0.61σ lower at the $140 target; used because no call credit spread at 1σ passes the gate (160C fails)" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $150P / sell $140P (mids 5.90 − 1.895) · Jan 15 '27 · debit $4.01 · capital ~$401 · max profit ~$599 · BE $145.99 · R:R 1:1.49 · POP ~47% · exit +75–100% (~$7.02–8.02) / stop −50% (~$2.00) or a close above $152.54; close by Jan 5 (10 days to expiry) — long leg just in the money (Δ −0.59, 14.1k open interest), short leg 0.61σ lower at $140; R:R near 1:1.5" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM, tight)", text: "Buy $145P / sell $140P (mids 3.50 − 1.895) · Jan 15 '27 · debit $1.60 · capital ~$160 · max profit ~$340 · BE $143.40 · R:R 1:2.12 · POP ~38% · exit +75–100% (~$2.80–3.20) / stop −50% (~$0.80) or a close above $152.54; close by Jan 5 (10 days to expiry) — pays ~2.1× if XOM closes at or below $140 (~0.61σ); a tight spread instead of a long put because IV rank is 49; the 135P failed the width gate" },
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
// today line sits on the boundary between Dec 17 and Dec 18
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Thursday, Dec 17 2026 — Trading day, built pre-market ~2:15 am ET (overnight-session quotes ~1:35 am ET; the 4 am pre-market had not opened); stock and option quotes = Wed Dec 16 close (S&P 500 +1.17% to 6,974.08, still 6.5% under its 50-day; VIX 23.77); overnight: SPY +0.74%, QQQ +1.31%, WTI ~$79.70; MSFT and META premiums re-estimated (ESTIMATE)</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 17)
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
