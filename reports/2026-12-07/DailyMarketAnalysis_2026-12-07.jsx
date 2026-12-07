import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Monday, December 7, 2026 — trading day, built ~2 am ET (pre-market).
 * Stock closes, 50/200-day averages, RSI and 20-day volume from Yahoo daily bars (Fri Dec 4 close), cross-checked with the Nasdaq
 * quote API "last trade"; overnight prices from the Nasdaq quote API (new 23/5 overnight session, ~1:45–1:53 am ET). Option bid/ask,
 * open interest and volume from the Nasdaq option chain (Dec 4 session); per-strike IV and delta computed from those mids
 * (Black-Scholes on the put-call-parity forward); IV rank, IV percentile and 30-day option volume from OptionCharts. NVDA moved
 * −1.46% overnight, so its premiums are re-estimated at $136.79 (labelled ESTIMATE). Earnings-reaction history from SEC 8-K
 * (Item 2.02) filing dates + Yahoo closes. Re-price every idea at the 9:30 am open.
 * Window: last 3 days (Dec 4) → coming 2 weeks (Dec 21).
 *
 * Self-contained: only depends on React. Inline styles + raw SVG, no libs.
 * Drop <MarketMatrix /> anywhere and it renders.
 *
 * ⚠ Educational analysis, NOT financial advice. Option premiums are ESTIMATES
 *   derived from spot + implied vol; confirm live on your broker before trading.
 */

// ------------------------------------------------------------------ palette
const INDUSTRIES = {
  tech: { label: "Technology / Software / Semis", color: "#3b82f6" },
  energy: { label: "Energy / Commodities", color: "#f59e0b" },
  health: { label: "Healthcare / Pharma / Biotech", color: "#10b981" },
  finance: { label: "Financials / Rates / Crypto", color: "#a855f7" },
  consumer: { label: "Consumer / Retail", color: "#ef4444" },
};

const DIR = {
  BULLISH: { glyph: "↑", label: "Bullish" },
  BEARISH: { glyph: "↓", label: "Bearish" },
  MIXED:   { glyph: "↔", label: "Mixed / uncertain" },
};

// 18-day axis: Dec 4 .. Dec 21 (last 3 days → coming 2 weeks). Today = index 3 (Dec 7).
const DAYS = [
  { idx: 0, date: "Dec 4", dow: "Fri" },
  { idx: 1, date: "Dec 5", dow: "Sat" },
  { idx: 2, date: "Dec 6", dow: "Sun" },
  { idx: 3, date: "Dec 7", dow: "Mon" }, // TODAY
  { idx: 4, date: "Dec 8", dow: "Tue" },
  { idx: 5, date: "Dec 9", dow: "Wed" },
  { idx: 6, date: "Dec 10", dow: "Thu" },
  { idx: 7, date: "Dec 11", dow: "Fri" },
  { idx: 8, date: "Dec 12", dow: "Sat" },
  { idx: 9, date: "Dec 13", dow: "Sun" },
  { idx: 10, date: "Dec 14", dow: "Mon" },
  { idx: 11, date: "Dec 15", dow: "Tue" },
  { idx: 12, date: "Dec 16", dow: "Wed" },
  { idx: 13, date: "Dec 17", dow: "Thu" },
  { idx: 14, date: "Dec 18", dow: "Fri" },
  { idx: 15, date: "Dec 19", dow: "Sat" },
  { idx: 16, date: "Dec 20", dow: "Sun" },
  { idx: 17, date: "Dec 21", dow: "Mon" },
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
const LEAN_RECORD = { hits: 5, misses: 3, since: "2026-11-16" };

// ------------------------------------------------------------------ events
// dayIdx maps the event date onto the 9-day axis above.
const EVENTS = [
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 4: Nvidia −7.81% to $138.81 after saying its quarterly 10-Q will be late, citing \"material weaknesses in its internal control over financial reporting\"; the same session absorbed the WSJ report that OpenAI's annualised revenue stalled near $50B, about 20% below its Q4 target. NVDA closed 28.7% under its 50-day ($194.71), RSI 35 [CNBC live blog Dec 7; BBN Times; stockmarketwatch digest; Yahoo daily bars]", tickers: "NVDA · SMH · QQQ",
    rec: "SELL rallies / AVOID new longs until the 10-Q is filed: bearish below $152 (the pre-filing close). See the NVDA play (bear put spreads plus a 1σ bear call spread)." },
  { id: "t2", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 4: semis led the AI unwind. SMH −6.05% to $440.79 (16.0% under its 50-day); Broadcom −7.82% to $317.18, AMD −8.01% to $451.14, Intel −7.22% to $58.51, Micron −4.47% to $727.08, CoreWeave −12.23% to $47.94. Nasdaq-100 −2.59% to 26,895, 4.5% under its 200-day [stockmarketwatch digest; Yahoo daily bars]", tickers: "SMH · AVGO · AMD",
    rec: "WATCH, don't catch: SMH is below both moving averages into Broadcom (Dec 9) and Micron (Dec 17). Wait for a close back above ~$470 before adding chip exposure." },
  { id: "t3", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 4: Oracle −9.44% to $97.52, its lowest close in a year, 22% under its 50-day and 35% under its 200-day; OpenAI, the subject of the revenue report, is its largest cloud customer [Yahoo daily bars; BBN Times]", tickers: "ORCL",
    rec: "AVOID new shorts at the low: earnings Dec 14 (EST.) are the next test. Bearish again on a failed bounce toward $108; a clean beat on remaining performance obligations would squeeze it." },
  { id: "t4", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 4, software split on guidance: DocuSign +15.07% to $88.28 (revenue $896.9M vs ~$889M, full-year guide raised), SentinelOne +19.98% to $31.89, Fortinet +8.31% to $178.25; UiPath −8.5% to $10.44 on a soft Q4 guide despite a beat [Nasdaq/Zacks; 247 Wall St; Motley Fool; Yahoo daily bars]", tickers: "DOCU · S · PATH",
    rec: "HOLD raisers, AVOID guide-cutters: the market is paying for raised outlooks and selling any trim, which sets a high bar for Adobe on Dec 9." },
  { id: "t5", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 4: Microsoft −3.66% to $450.00, −8.69% on the week, RSI 27, only 0.6% above its 200-day ($447); Salesforce −9.07% on the week to $180.23, RSI 30 [Yahoo daily bars]", tickers: "MSFT · CRM · ADBE",
    rec: "WATCH: deeply oversold but no catalyst until Microsoft's annual meeting (Dec 8). A close under the 200-day (~$447) opens the $420s; wait for a reversal day before buying." },
  { id: "t6", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Sun Dec 6: Attorney General Todd Blanche said on ABC there is \"no evidence that Nvidia or Chief Executive Jensen Huang committed any crime\" but the export probe continues; Rep. Moolenaar called Huang's account \"not credible\"; a Wyden/Warren letter says Megaspeed bought ~$12B of Nvidia chips (Mar 2024–Jun 2025), raising related-party disclosure questions. NVDA still fell 1.4% by 10:40 pm ET Sunday [BBN Times; CNBC]", tickers: "NVDA",
    rec: "WATCH: the 'no crime' line did not lift the stock overnight. The disclosure question (Megaspeed) is what the 10-Q must settle; stay bearish below $152." },
  { id: "t7", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "BEARISH",
    headline: "TODAY Mon Dec 7, overnight (23/5 trading on Nasdaq and NYSE Arca began 9 pm ET Sunday): Nasdaq-100 futures −0.55%, S&P futures −0.32% at 1:27 am ET; Nvidia $136.79 (−1.46%), Micron $705.34 (−2.99%), Broadcom $314.39 (−0.88%) at ~1:53 am ET. Kioxia +10.6% in Tokyo on a US listing filing and a ¥2.2T buyback [CNBC; Nasdaq overnight quotes]", tickers: "QQQ · NVDA · MU",
    rec: "HOLD hedges into the open: overnight liquidity is thin on day one (Citi is not live), so treat pre-open prints as indicative only." },
  { id: "t8", ind: "tech", dayIdx: 4, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "SNPS fell the day after 6 of its last 8 reports, avg |move| 10.1% [SEC 8-K Item 2.02 dates + Yahoo bars]; drift: −12.2% in a month, 10.4% under its 50-day [Yahoo]",
    headline: "Tue Dec 8: Synopsys FQ4 after the close (CONFIRMED on the Nasdaq calendar; cons. EPS $3.09). Microsoft's annual meeting 8:30 am PT, virtual: 11 director nominees, four shareholder proposals opposed by the board (CONFIRMED, Microsoft IR)", tickers: "SNPS · MSFT",
    rec: "WATCH SNPS: it fell after 6 of its last 8 reports (avg move ±10.1%). A miss with a weak guide confirms the downtrend; a beat above ~$450 would reverse it." },
  { id: "t9", ind: "tech", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9: Nvidia's extended deadline for the late 10-Q (EST. as to the exact day; five days after the Dec 4 notice). The filing must address the material weaknesses and any Megaspeed related-party disclosure; no restatement has been announced [BBN Times; CFO Dive]", tickers: "NVDA · SMH",
    rec: "WATCH: a clean filing with no restatement could squeeze shorts toward $150; a further delay or a restatement would test the $125.5 52-week low. Defined-risk only." },
  { id: "t10", ind: "tech", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9 AMC: Broadcom FQ4 (CONFIRMED on the Nasdaq calendar; cons. EPS $3.45 Zacks basis, ~$3.89 Street on revenue ~$35.6B). Its last 8 reports split 4 up / 4 down with an average move of ±9.9% [Nasdaq; BBN Times; SEC 8-K dates + Yahoo bars]", tickers: "AVGO · SMH · MRVL",
    rec: "WAIT for the print: AI-networking orders and the OpenAI exposure are the swing factors. A guide above the Street would steady the semis; a light guide extends Friday's selloff." },
  { id: "t11", ind: "tech", dayIdx: 5, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "ADBE fell the day after 6 of its last 8 reports, avg |move| 6.4% [SEC 8-K dates + Yahoo bars]; drift: −12.0% in a month, 8.7% under its 50-day [Yahoo]",
    headline: "Wed Dec 9 AMC: Adobe FQ4 (CONFIRMED; cons. EPS $5.11 Zacks basis / $6.33 Street, revenue $6.83B). IV rank 85; the stock is down 12% in a month and 8.7% under its 50-day [Nasdaq; Yahoo quoteSummary; OptionCharts; Yahoo bars]", tickers: "ADBE · CRM",
    rec: "WATCH: bearish lean; a beat without a raised FY27 outlook has been sold before. A bear call spread above the implied move fits if you want exposure; a raised FY27 outlook flips it." },
  { id: "t12", ind: "tech", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 10: Jensen Huang's classified House Intelligence Committee session (EST., per Reuters as cited by BBN Times). Ciena FQ4 before the open (cons. EPS $1.77; last 8 reports averaged a ±12.5% move) [BBN Times; Nasdaq calendar; SEC 8-K dates + Yahoo bars]", tickers: "NVDA · CIEN",
    rec: "WATCH: headline risk for NVDA lands the day after the 10-Q deadline and the Fed. CIEN: wait for the print." },
  { id: "t13", ind: "tech", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11 after the close: Nasdaq-100 annual reconstitution results (CONFIRMED by Nasdaq's Dec 3 release). Anthropic (ANT) joins via fast entry, effective before the open Dec 21; J.P. Morgan projects CoreWeave's removal [Nasdaq release via Finviz; Zawya]", tickers: "QQQ · ANT · CRWV",
    rec: "WATCH: index-deletion candidates (CRWV) face forced selling into Dec 18; adds tend to run up before the effective date." },
  { id: "t14", ind: "tech", dayIdx: 10, future: true, impact: 3, dir: "BEARISH", conf: 1, basis: "Read-through: WSJ reports OpenAI (Oracle's largest cloud customer) is ~20% short of its Q4 revenue plan [BBN Times; stockmarketwatch]; history is 5 of 8 down, below the 70% bar, so not counted",
    headline: "Mon Dec 14 AMC: Oracle FQ2 (EST.: Nasdaq/Zacks \"expected\"; no company release found; cons. EPS $1.56). Last 8 reports: 3 up / 5 down, avg move ±11.2% [Nasdaq calendar; SEC 8-K dates + Yahoo bars]", tickers: "ORCL",
    rec: "WATCH: bearish lean on the OpenAI read-through, but the stock already sits at a 52-week low. A bear call spread above $110 fits a 'no relief' view; strong RPO conversion would squeeze it." },
  { id: "t15", ind: "tech", dayIdx: 13, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17: Micron FQ1 after the close (cons. EPS $37.95) and Accenture FQ1 before the open (cons. EPS $3.90), both on the Nasdaq calendar. Micron's last 8 reports: 3 up / 5 down, avg ±7.6%; IV 80% [Nasdaq; SEC 8-K dates + Yahoo bars; OptionCharts]", tickers: "MU · ACN · SMH",
    rec: "WAIT: memory pricing vs the AI-capex scare. MU is 15% under its 50-day; a guide above consensus could spark a sharp relief move, a miss extends the slide." },
  { id: "t16", ind: "tech", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 21, before the open: Nasdaq-100 changes take effect (Anthropic added) alongside the S&P 500 quarterly rebalance (Cheniere and Roivant in, Alexandria Real Estate and Mosaic out) (both CONFIRMED by the index providers) [Nasdaq release; S&P Dow Jones Indices press release]", tickers: "QQQ · ANT · LNG",
    rec: "WATCH: closing-auction volume spikes on Fri Dec 18 (also quad witching); avoid market-on-close orders that day." },
  { id: "e1", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 4: WTI −1.54% to $83.06 on demand worries after the −6k payrolls print; USO −1.14% to $138.58, XLE +0.13% to $62.91 (+2.0% on the week) [stockmarketwatch; Yahoo daily bars]", tickers: "USO · XLE · XOM",
    rec: "HOLD energy as a hedge: the sector held up while crude fell, a sign of support from the Gulf risk premium." },
  { id: "e2", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Dec 4 after the close: S&P Dow Jones Indices said Cheniere Energy (LNG) and Roivant Sciences (ROIV) join the S&P 500 before the open Dec 21, replacing Alexandria Real Estate and Mosaic. LNG rose 4.7% after hours (one report) and trades ~$330 overnight vs a $324.61 close [S&P DJI press release; PrimeXBT; Yahoo]", tickers: "LNG · ROIV · MOS",
    rec: "HOLD LNG into index buying (effective Dec 21); trim into strength on Dec 18. MOS faces deletion selling." },
  { id: "e3", ind: "energy", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Sat Dec 5: Iran's Revolutionary Guard Navy said five oil tankers caught fire after explosions in the eastern Strait of Hormuz; the US military disabled a commercial tanker in the Gulf of Oman as Iran peace talks stalled; a Houthi drone hit Riyadh's Faisaliah Tower. Claims not independently verified [CNBC; everhint; gCaptain]", tickers: "USO · XOM · XLE",
    rec: "BUY dips in energy as a portfolio hedge: see the XOM play (bull call spreads). Exit if a ceasefire headline knocks WTI back under $80." },
  { id: "e4", ind: "energy", dayIdx: 3, future: false, impact: 3, dir: "BULLISH",
    headline: "TODAY Mon Dec 7: Brent +1.67% to $93.03 and WTI +1.77% to $84.37 after the weekend's tanker attacks; Exxon $162.80 (+0.3%) and XLE $63.13 (+0.35%) in overnight trading [CNBC; Nasdaq overnight quotes]", tickers: "USO · XLE · XOM",
    rec: "HOLD/ADD energy on dips; watch whether the cash session confirms the overnight crude bid." },
  { id: "e5", ind: "energy", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: EIA Short-Term Energy Outlook (noon ET) and API weekly crude stocks (4:30 pm ET; prior −1.19M bbl); EIA weekly petroleum report Wed Dec 9, 10:30 am ET (prior crude +3.29M bbl) [Nasdaq economic calendar]", tickers: "USO · XLE",
    rec: "WATCH: a higher EIA price deck would support the energy hedge; a 2027 surplus call caps it." },
  { id: "e7", ind: "energy", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: IEA Oil Market Report (4:00 am ET) and the Baker Hughes rig count (1:00 pm ET; prior oil rigs 470) [Nasdaq economic calendar]", tickers: "USO · XLE",
    rec: "WATCH: the IEA's 2027 balance is the bear case for crude; supply losses through Hormuz are the bull case." },
  { id: "h1", ind: "health", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Dec 4: healthcare led a −1.47% tape. XLV +1.57% to $185.38 (3.5% above its 50-day, 14.4% above its 200-day); Eli Lilly +2.38% to $1,424.07; J&J +1.48%, Merck +1.27%, AbbVie +1.38% [stockmarketwatch digest; Yahoo daily bars]", tickers: "XLV · LLY · JNJ",
    rec: "HOLD/ADD defensives: the rotation out of AI hardware into healthcare and staples is intact while the tape is below its 50-day." },
  { id: "h2", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 4: DexCom +1.37% to $72.52 after Thursday's −15.9% on a CMS draft that ties glucose-monitor coverage for non-insulin type 2 patients to an A1c requirement; Baird cut it to Neutral (target $78 from $105). Down 14.8% on the week [247 Wall St; IBTimes AU; Yahoo bars]", tickers: "DXCM",
    rec: "HOLD/AVOID adding: the final CMS coverage decision (expected by year-end) is the next binary." },
  { id: "h3", ind: "health", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Mon Dec 7: Eli Lilly Innovation Day, 9:00 am–1:00 pm ET (CONFIRMED, Lilly release; R&D strategy and capital allocation). ASH late-breaking abstracts post at 9:00 am ET [investor.lilly.com; ASH preview coverage]", tickers: "LLY · XBI",
    rec: "HOLD LLY: it sits 1.3% under its 52-week high; a capital-return surprise is upside, a vague obesity pipeline update a 'sell the news' risk." },
  { id: "h4", ind: "health", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: Johnson & Johnson Enterprise Business Review, 8:30 am to ~3:45 pm ET (CONFIRMED, jnj.com): long-term growth strategy for Innovative Medicine and MedTech [jnj.com; J&J agenda]", tickers: "JNJ · XLV",
    rec: "WATCH: JNJ is flat on the month at its 50-day; raised long-range targets would add to the defensive bid." },
  { id: "h5", ind: "health", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12 – Tue Dec 15: ASH annual meeting, New Orleans (CONFIRMED, hematology.org). Myeloma data from J&J (MonumenTAL-6), Pfizer and BMS on Dec 12. Vanda's Quimilza FDA date Dec 12 (EST., aggregator) [ASH; OncoDaily; Merlintrader]", tickers: "JNJ · BMY · VNDA",
    rec: "WATCH: myeloma readouts were largely toplined already; trade the details, not the headline." },
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "MIXED",
    headline: "Fri Dec 4, 8:30 am ET: November payrolls −6,000 vs ~+90k expected; the 10-year yield fell to ~5.00% from 5.07% and closed ~5.02%; TLT +0.8% while stocks fell [AP via ADN/AJC; stockmarketwatch; Yahoo bars]", tickers: "TLT · SPY · IWM",
    rec: "WATCH: a shrinking job count with a Fed still expected to hike is a stagflation mix; keep duration light until CPI." },
  { id: "f2", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 4 close: S&P 500 −1.47% to 7,297.07 (below its 50-day 7,561 and 200-day 7,367), Dow −0.77% to 50,760.79, Nasdaq −2.37%, Russell 2000 −0.21%; VIX +17.4% to 21.67 (VIX3M 22.54) [stockmarketwatch digest; Yahoo daily bars]", tickers: "SPY · QQQ · IWM",
    rec: "HEDGE: the S&P is under both moving averages into the Fed and CPI. See the SPY play; it is wrong on a close above ~$754 (the 50-day)." },
  { id: "f3", ind: "finance", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 4: Bank of America −1.45% to $46.80, its lowest close in a year, as Morgan Stanley's downgrade to Equal Weight (target $58 from $61; 2027 EPS $5.17; Finimize page undated) cited weaker trading and banking revenue. BAC options traded 243k contracts (194% of the 30-day average), put/call 2.91; KRE −5.1% on the week, RSI 31 [Finimize; OptionCharts; Yahoo bars]", tickers: "BAC · KRE · XLF",
    rec: "SELL rallies toward $49: see the BAC play (bear put spreads, closed before the Jan 15 report)." },
  { id: "f4", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Sat Dec 5: bitcoin fell to about $40,900, its lowest in nearly three years, ending the day down more than 9%, on fears that AI-driven advances threaten its encryption. On Friday IBIT −7.15% to $27.55 (−39% in a month), Strategy −9.24% to $64.40, Coinbase −6.22% [CNBC; Yahoo bars]", tickers: "IBIT · MSTR · COIN",
    rec: "AVOID catching it: IV rank is above 100 on IBIT and MSTR, so any bearish view belongs in spreads, not long puts." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Sun Dec 6: bitcoin rebounded about 7% to $46,251 early Monday in Asia (Yahoo: ~$48,071 at ~1:55 am ET); overnight Strategy +2.9% to $66.25 and Coinbase +1.1% [CNBC; Yahoo; Nasdaq overnight quotes]", tickers: "MSTR · COIN · IBIT",
    rec: "WATCH: analysts cited by CNBC see ~$60k as a ceiling for any relief rally; fade strength rather than chase it." },
  { id: "f6", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "BEARISH",
    headline: "TODAY Mon Dec 7: S&P futures −0.32%, Dow futures −0.34% at 1:27 am ET; Stoxx 50 futures −0.69%, Nikkei −0.34%. 3-year note auction at 1:00 pm ET (prior 4.627%) and NY Fed inflation expectations [CNBC; Nasdaq economic calendar]", tickers: "SPY · TLT",
    rec: "HOLD hedges: a soft open into Fed week; no new longs until the S&P reclaims ~7,350." },
  { id: "f7", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: FOMC day one. Trade balance (cons. −$119.4B) and revised Q3 productivity (cons. +4.3%) at 8:30 am (date CONFIRMED on bls.gov); NFIB 6:00 am; 10-year note reopening 1:00 pm (prior 5.020%) [BLS schedule; Nasdaq economic calendar]", tickers: "TLT · IEF",
    rec: "WATCH the 10-year auction tail: weak demand above 5% would pressure equities before the Fed." },
  { id: "f8", ind: "finance", dayIdx: 5, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9: FOMC statement and projections 2:00 pm ET, press conference 2:30 (CONFIRMED on federalreserve.gov). A 25 bp hike to 4.00–4.25% is ~94.6% priced (CME FedWatch); a January hike trades near 62 cents on a prediction market [federalreserve.gov; BBN Times; CNBC]", tickers: "SPY · TLT · KRE",
    rec: "WATCH the dots: the hike is priced, so the 2027 path decides the reaction. A 'one and done' signal rallies banks and small caps; more hikes hit both." },
  { id: "f9", ind: "finance", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 10, 8:30 am ET: November CPI (CONFIRMED on bls.gov). Consensus headline −0.1% m/m, 3.7% y/y; core +0.2% m/m, 2.9% y/y. The Cleveland Fed nowcast (Dec 4) is in line: −0.06% / 3.73%, core 0.21% / 2.87%. Jobless claims (cons. 193k) and a 30-year bond auction (1:00 pm) the same day [BLS; Nasdaq calendar; Cleveland Fed]", tickers: "TLT · SPY · QQQ",
    rec: "WAIT: the nowcast matches consensus, so there is no edge on the print. A hot core reading (0.3%+) hits TLT and QQQ; a soft one helps both." },
  { id: "f10", ind: "finance", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: federal funding lapses at 11:59 pm without a stopgap (none passed as of Dec 1; Iran-war funding limits in dispute). A prediction-market contract on a shutdown by Dec 12 traded near 18 cents. Fed speakers return (Goolsbee, Barkin, Cook, Waller) [IBTimes; BBN Times; Nasdaq calendar]", tickers: "SPY · IWM",
    rec: "WATCH: a short lapse has rarely moved stocks much, but it would delay data releases." },
  { id: "f11", ind: "finance", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: November PPI (CONFIRMED on bls.gov; prior headline +0.3% m/m) and the Empire State survey (prior 7.8) [BLS; Nasdaq calendar]", tickers: "TLT · SPY",
    rec: "WATCH: pipeline inflation after the Fed; a hot print revives January-hike odds." },
  { id: "f12", ind: "finance", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: Bank of England (7:00 am ET) and ECB (8:15 am ET) decisions; the Bank of Japan decides ~10 pm ET (Dec 18 Tokyo). US housing starts, Philly Fed and import prices at 8:30 am [Nasdaq economic calendar; BBN Times; BLS]", tickers: "FXE · TLT · EWJ",
    rec: "WATCH the BoJ: a hike would strengthen the yen and could pressure carry-funded risk." },
  { id: "f13", ind: "finance", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18: quarterly options and futures expiration (quad witching; the December E-mini expires); SPY's quarterly ex-dividend falls on the third Friday in its recent pattern (EST.); final Michigan sentiment 10:00 am (prior 55.7) [BBN Times; Yahoo dividend history; Nasdaq calendar]", tickers: "SPY · QQQ",
    rec: "WATCH: pinning and closing-auction volume around the index changes; avoid market-on-close orders." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Dec 4, consumer defensives bid: Ulta +5.88% to $673.89 after its Q3 report, Kroger +3.76%, XLP +1.00% to $92.62 (within 0.1% of its 52-week closing high) and Procter & Gamble +0.42% to $175.88, also a 52-week closing high, RSI 69 [Yahoo daily bars; stockmarketwatch]", tickers: "PG · XLP · ULTA",
    rec: "BUY defensives on dips: staples are breaking out while tech breaks down. See the PG play (call debit spreads; IV rank 8)." },
  { id: "c2", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 4: Tesla −3.32% to $410.65 with the tape, still 7.4% above its 50-day. SpaceX–Tesla merger talks run through special committees; reports say an announcement could slip to early 2027 and the China operations remain a hurdle [Yahoo bars; The Next Web; TechRepublic]", tickers: "TSLA",
    rec: "HOLD: no announced terms; a confirmed exchange ratio is the catalyst either way." },
  { id: "c3", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Mon Dec 7 AMC: Toll Brothers FQ4 (CONFIRMED on the Nasdaq calendar; cons. EPS $4.88); TOL $148.00 overnight (+1.7%). It fell after 6 of its last 8 reports (avg ±4.0%) [Nasdaq; SEC 8-K dates + Yahoo bars]", tickers: "TOL · ITB",
    rec: "WAIT for the print: orders and incentives matter more than EPS with the MBA 30-year rate at 7.28% [Nasdaq calendar]." },
  { id: "c4", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "AZO fell on 6 of its last 8 report days, avg |move| 3.8% [SEC 8-K dates + Yahoo bars]; drift: −7.45% in a week [Yahoo]",
    headline: "Tue Dec 8 BMO: AutoZone FQ1 (CONFIRMED on the Nasdaq calendar; cons. EPS $36.06). Down 7.5% on the week into the print [Nasdaq; Yahoo bars]", tickers: "AZO · ORLY",
    rec: "WATCH: bearish lean; a comp beat with stable margins would break the pattern. Defined-risk only on a $3,100 stock." },
  { id: "c5", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8 AMC: Lululemon Q3 (cons. EPS $0.98) and Casey's FQ2 (cons. $5.78); GameStop also reports (CONFIRMED on the Nasdaq calendar). LULU's last 8 reports: 3 up / 5 down with an average move of ±13.5% [Nasdaq; SEC 8-K dates + Yahoo bars]", tickers: "LULU · CASY · GME",
    rec: "WAIT: LULU's moves are large both ways (−17% to +16%); only defined-risk structures sized for a ±13% move." },
  { id: "c6", ind: "consumer", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 9: Lowe's Analyst & Investor Conference, 8:00 am ET, New York (CONFIRMED, company release); Rivian Autonomy & AI Day, 10:00 am PT livestream (CONFIRMED, rivian.com); Campbell's and Chewy before the open [Lowe's via Finviz; rivian.com; Nasdaq calendar]", tickers: "LOW · HD · RIVN",
    rec: "WATCH LOW: RSI 71 and 14% above its 50-day into the event, so the bar is high; targets above the Street are needed to extend." },
  { id: "c7", ind: "consumer", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 10 AMC: Costco FQ1 (CONFIRMED on the Nasdaq calendar; cons. EPS $4.88, revenue n/a). Last 8 reports: 4 up / 4 down, avg ±2.6%; IV rank 51 [Nasdaq; SEC 8-K dates + Yahoo bars; OptionCharts]", tickers: "COST · WMT",
    rec: "HOLD: 8% above its 50-day near a record; comps must beat to extend." },
  { id: "c8", ind: "consumer", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16, 8:30 am ET: November retail sales (prior +0.2%), then industrial production 9:15, flash PMIs 9:45 and the NAHB index 10:00 [Nasdaq economic calendar]", tickers: "XRT · SPY",
    rec: "WATCH: after a −6k payrolls print, a weak control group would confirm the consumer slowdown." },
  { id: "c9", ind: "consumer", dayIdx: 12, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "LEN fell after 6 of its last 8 reports, avg |move| 3.5% [SEC 8-K dates + Yahoo bars]; drift: −13.6% in a month, 9% under its 200-day [Yahoo]",
    headline: "Wed Dec 16 AMC: Lennar FQ4 (cons. EPS $1.44) and Jabil FQ1 before the open (cons. $3.64), both on the Nasdaq calendar. LEN is down 13.6% in a month, 9% under its 200-day [Nasdaq; Yahoo bars]", tickers: "LEN · ITB · JBL",
    rec: "WATCH: bearish lean on LEN; margins under incentive pressure with the MBA 30-year rate at 7.28%. A margin guide better than feared would break it." },
  { id: "c10", ind: "consumer", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: Nike FQ2 after the close (cons. EPS $0.34); General Mills (cons. $0.96) and CarMax before the open (Nasdaq calendar). NKE's last 8 reports: 3 up / 5 down, avg ±7.9% [Nasdaq; SEC 8-K dates + Yahoo bars]", tickers: "NKE · GIS · KMX",
    rec: "WAIT: NKE sits 19% under its 200-day at $34.74; a credible margin floor could spark a short squeeze, a China miss a new low." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "NVDA", name: "Nvidia", rank: 1, spot: "$138.81 (Fri Dec 4 close, −7.81%; overnight ~$136.79, −1.46%, at 1:53 am ET) [Yahoo daily bars / Nasdaq quote (close $138.63 last trade; overnight session)]", sentiment: "Bearish",
    catalyst: "Late 10-Q: extended deadline Wed Dec 9 (EST. as to the day) after a Dec 4 notice citing material weaknesses · AG Blanche: \"no evidence\" of a crime but the export probe continues (Dec 6) · Megaspeed ~$12B chip-purchase disclosure question · House Intelligence session Thu Dec 10 (EST.) · Broadcom Dec 9 AMC, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · next earnings date n/a (Zacks has none; after Jan 15 in the usual pattern) · ex-dividend Dec 2 already passed",
    iv: "IV ~58.6% (Jan 15; 140P 58.6%, 125P 62.0%, 115P 65.8%, 165C 57.6%, 175C 58.5%) · IVR 67, IV percentile 97 [OptionCharts] · no earnings before expiry; the 10-Q filing is the binary, implied move n/a · 1σ to Jan 15 ±$26.2 (±19.2%) from $136.79", liq: "A — 30d avg ~5.76M contracts/day (Fri 4.27M, P/C 0.53), 20d avg ~381M shares/day; OI 72,414 / 22,994 on the Jan 140P/115P, 38,192 on the 125P, 60,564 / 77,683 on the Jan 165C/175C; legs 2–5% wide ($0.05–0.45) at the Dec 4 close. The call legs sit 21–28% above spot because 1σ is ±19% [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "CARRIED and re-struck to the overnight price (then $138.81, now ~$136.79, −1.5%: working). The stock is 28.7% under its 50-day ($194.71), RSI 35, after a late 10-Q with disclosed material weaknesses; Sunday's 'no evidence of a crime' line from the Attorney General failed to lift it overnight, and the Megaspeed related-party question is what the filing must settle. All three tiers expire Jan 15, after the Dec 9 deadline and the Dec 10 House session. Risk: a clean 10-Q with no restatement on Dec 9 could squeeze it 10%+ toward $150, and IV (rank 67) will fall once it files. Invalid on a close above $152 (the pre-filing close). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $165C / buy $175C (re-priced mids 2.47 − 1.45; Fri mids 3.15 − 1.925) · Jan 15 '27 · credit $1.02 ESTIMATE · capital ~$898 · max profit ~$102 · BE $166.02 · R:R 1:0.11 · POP ~81% · exit +50% (buy back ~$0.51) / stop on a close through $165 or a close above $152; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.1σ above spot (Δ ~0.19); profits if NVDA simply stays below $166" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $140P / sell $115P (re-priced mids 11.87 − 3.07; Fri mids 11.325 − 3.025) · Jan 15 '27 · debit $8.80 ESTIMATE · capital ~$880 · max profit ~$1,620 · BE $131.20 · R:R 1:1.84 · POP ~44% · exit +75–100% (~$15.40–17.60) / stop −50% (~$4.40) or a close above $152; close by Jan 5 (10 days to expiry) — near-the-money long (Δ ~−0.50 at $136.79), short leg ~0.84σ lower near the 52-week low area; vega cut by the short leg" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $125P / sell $115P (re-priced mids 5.49 − 3.07; Fri mids 5.30 − 3.025) · Jan 15 '27 · debit $2.41 ESTIMATE · capital ~$241 · max profit ~$759 · BE $122.59 · R:R 1:3.15 · POP ~32% · exit +75–100% (~$4.22–4.82) / stop −50% (~$1.21) or a close above $152; close by Jan 5 (10 days to expiry) — cheap bet on a break of the $125.53 52-week closing low; IV rank 67 rules out a naked long put" },
    ] },
  { ticker: "SPY", name: "SPDR S&P 500 ETF (index hedge)", rank: 2, spot: "$728.08 (Fri Dec 4 close, −1.50%; overnight ~$726.08, −0.27%, at 1:53 am ET) [Yahoo daily bars / Nasdaq quote (overnight session); S&P 500 7,297.07 per stockmarketwatch]", sentiment: "Bearish",
    catalyst: "INDEX HEDGE · FOMC Wed Dec 9 (CONFIRMED; +25 bp ~94.6% priced) · CPI Thu Dec 10 (CONFIRMED; cons. −0.1% / core +0.2%) · funding lapse Dec 11 (~18% odds) · PPI Dec 15, retail sales Dec 16 · quad witching and SPY ex-dividend Dec 18 (EST.) · S&P rebalance Dec 21 · no earnings (ETF)",
    iv: "IV ~17.5% ATM (Jan 15; 725P 17.5%, 695P 21.4%, 700P 20.7%, 670P 24.7%, 770C 13.0%) · IVR 35, IV percentile 85 [OptionCharts]; VIX 21.67 vs VIX3M 22.54 (mild contango) · implied move n/a · 1σ to Jan 15 ±$40.5 (±5.6%)", liq: "A — 30d avg ~13.7M contracts/day (Fri 4.10M, P/C 1.20), 20d avg ~59M shares/day; OI 17,266 / 24,543 on the Jan 725P/695P, 60,133 / 26,326 on the 700P/670P, 20,891 / 22,305 on the 770C/780C; every leg 1.4–2.5% wide ($0.02–0.25) at the Dec 4 close [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "NEW (replaces the QQQ hedge, which overlapped the NVDA short). The S&P 500 closed 3.5% under its 50-day and 1.0% under its 200-day with VIX up 17% and futures down again overnight, into a Fed hike that is fully priced, a CPI print the nowcast says will be in line, and a possible shutdown. The hedge pays if Friday's 7,278 futures low and the ~7,200 area give way (SPY ~$718). Risk: breadth outside tech held up (Russell 2000 −0.21%, healthcare and staples up), the hike is priced, and a 'one and done' Fed could rally the tape back above the 50-day. Invalid on a close above $754 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $770C / buy $780C (mids 1.67 − 0.79) · Jan 15 '27 · credit $0.88 · capital ~$912 · max profit ~$88 · BE $770.88 · R:R 1:0.10 · POP ~89% · exit +50% (buy back ~$0.44) / stop on a close through $770 or a close above $754; close by Jan 8 (7 days to expiry) — pays if SPY stays below its 50-day: short strike ~1σ above spot (Δ 0.11) and above the 20-day closing high ($759.81); short call stays OTM through the Dec 18 ex-dividend unless SPY rallies 6%" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $725P / sell $695P (mids 15.29 − 7.915) · Jan 15 '27 · debit $7.37 · capital ~$737 · max profit ~$2,263 · BE $717.63 · R:R 1:3.07 · POP ~38% · exit +75–100% (~$12.90–14.74) / stop −50% (~$3.69) or a close above $754; close by Jan 5 (10 days to expiry) — the core hedge: at-the-money long (Δ −0.45), short leg ~0.8σ lower near the November low area ($689.81 20-day closing low)" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $700P / sell $670P (mids 8.765 − 4.815) · Jan 15 '27 · debit $3.95 · capital ~$395 · max profit ~$2,605 · BE $696.05 · R:R 1:6.59 · POP ~23% · exit +75–100% (~$6.91–7.90) / stop −50% (~$1.98) or a close above $754; close by Jan 5 (10 days to expiry) — crash-style hedge: pays 6.6× if the Fed/CPI week breaks the November lows; IV rank 35 but put skew is steep, so the short leg offsets it" },
    ] },
  { ticker: "BAC", name: "Bank of America", rank: 3, spot: "$46.80 (Fri Dec 4 close, −1.45%; overnight ~$46.71, −0.19%, at 1:53 am ET) [Yahoo daily bars / Nasdaq quote (close $46.745 last trade); OptionCharts day range $46.62–46.79 overnight]", sentiment: "Bearish",
    catalyst: "Morgan Stanley downgrade to Equal Weight, target $58 from $61, 2027 EPS cut to $5.17 (Finimize; page undated) · FOMC Dec 9 (hike ~94.6% priced) and CPI Dec 10 (CONFIRMED) · Q4 earnings Fri Jan 15 before the open (EST.: Nasdaq/Zacks \"expected\") · ex-dividend Dec 4 ($0.32) already passed, none before expiry",
    iv: "IV ~31% (Jan 15; 49P 29.3%, 47P 30.7%, 46P 31.3%, 45P 32.3%, 44P 33.1%) · IVR 44, IV percentile 76 [OptionCharts] · earnings fall on expiry morning (EST.), so every idea closes Jan 14 · implied move n/a · 1σ to Jan 15 ±$4.70 (±10.0%)", liq: "A — 30d avg ~125k contracts/day (Fri 243k, P/C 2.91), 20d avg ~33.7M shares/day; OI 8,903 / 50,194 on the Jan 49P/45P, 36,192 / 4,851 on the 47P/44P, 4,056 on the 46P; legs 2–6% wide ($0.02–0.18) at the Dec 4 close. The 50C (8% wide) is 0.47σ away and the 52.5C fails the spread test, so there is no 1σ call credit spread [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "CARRIED; strikes unchanged because the stock is unchanged (then $46.80, now ~$46.71: flat). BAC made a new one-year closing low with lower highs since mid-November, 8.2% under its 50-day ($51.00) and 14.1% under its 200-day ($54.46); Friday's put volume ran 2.9× calls on double the usual turnover after the downgrade, and KRE lost 5.1% on the week. A Fed hiking into a shrinking payroll count is a credit-cost and trading-revenue story for banks. Risk: RSI 32 is oversold at the $46.12 intraday 52-week low, consensus targets remain far above, and a dovish dot plot would squeeze the group. Invalid on a close above $49. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $49P / sell $45P (mids 3.06 − 1.165) · Jan 15 '27 · debit $1.90 · capital ~$190 · max profit ~$210 · BE $47.10 · R:R 1:1.11 · POP ~53% · exit +75–100% (~$3.32–3.80) / stop −50% (~$0.95) or a close above $49; close by Jan 5 (10 days to expiry); close by Jan 14, before the Jan 15 report (EST.) — in-the-money long (Δ −0.64) puts the breakeven above spot; used instead of a call credit spread because no liquid call strike sits near 1σ" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $47P / sell $44P (mids 1.95 − 0.88) · Jan 15 '27 · debit $1.07 · capital ~$107 · max profit ~$193 · BE $45.93 · R:R 1:1.80 · POP ~43% · exit +75–100% (~$1.87–2.14) / stop −50% (~$0.54) or a close above $49; close by Jan 5 (10 days to expiry); close by Jan 14, before the Jan 15 report (EST.) — at-the-money long (Δ −0.48), short leg ~0.6σ lower below the 52-week low" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $46P / sell $44P (mids 1.51 − 0.88) · Jan 15 '27 · debit $0.63 · capital ~$63 · max profit ~$137 · BE $45.37 · R:R 1:2.17 · POP ~39% · exit +75–100% (~$1.10–1.26) / stop −50% (~$0.32) or a close above $49; close by Jan 5 (10 days to expiry); close by Jan 14, before the Jan 15 report (EST.) — cheapest way to play a break of $46.12; IV rank 44 is above the 40 cut-off for a naked long put" },
    ] },
  { ticker: "PG", name: "Procter & Gamble", rank: 4, spot: "$175.88 (Fri Dec 4 close, +0.42%; overnight ~$175.95, +0.04%, at 1:46 am ET) [Yahoo daily bars / Nasdaq quote (close $175.92 last trade)]", sentiment: "Bullish",
    catalyst: "Defensive rotation: healthcare +1.57% and staples +1.00% on a −1.47% S&P day (Dec 4) · FOMC Dec 9, CPI Dec 10 (CONFIRMED), retail sales Dec 16 · FQ2 earnings Jan 28 (EST., Nasdaq algorithm), after the Jan 15 expiry · next ex-dividend ~Jan 22 (EST. from the late-January pattern in Yahoo's dividend history), after expiry",
    iv: "IV ~18.5% (Jan 15; 170C 19.1%, 175C 18.5%, 180C 17.8%) · IVR 8, IV percentile 8 [OptionCharts]: options are cheap · no earnings before expiry (EST.); implied move n/a · 1σ to Jan 15 ±$10.64 (±6.0%)", liq: "A — 30d avg ~30k contracts/day (Fri 27k, P/C 0.99), 20d avg ~9.1M shares/day; OI 11,563 / 6,447 / 9,059 on the Jan 170C/175C/180C; legs 8–9% wide at the Dec 4 close. The 185C (16% wide) and the 170P/160P (12%/21%) fail the gate, so there is no put credit spread and no strike above $180 [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "CARRIED; the stock is unchanged (then $175.88, now ~$175.95: flat), so the strikes are too. PG closed at a 52-week high, 8.8% above its 50-day ($161.59) and up 5.1% in a month, while the S&P fell 5%: staples are the tape's relative-strength leader as money leaves AI hardware, and with IV rank 8 calls are the cheapest they have been all year. Risk: RSI 69 is extended, a hawkish Fed lifts real yields that compete with dividend stocks, and a risk-on squeeze would rotate money back out of defensives. Invalid on a close below $170. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $170C / sell $180C (mids 8.65 − 2.88) · Jan 15 '27 · debit $5.77 · capital ~$577 · max profit ~$423 · BE $175.77 · R:R 1:0.73 · POP ~52% · exit +75–100% (~$10.10–11.54) / stop −50% (~$2.88) or a close below $170; close by Jan 5 (10 days to expiry) — in-the-money long (Δ 0.73) puts the breakeven at spot; wins if PG simply holds its breakout" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $175C / sell $180C (mids 5.35 − 2.88) · Jan 15 '27 · debit $2.47 · capital ~$247 · max profit ~$253 · BE $177.47 · R:R 1:1.02 · POP ~46% · exit +75–100% (~$4.32–4.94) / stop −50% (~$1.24) or a close below $170; close by Jan 5 (10 days to expiry) — at-the-money long (Δ 0.57), short leg ~0.4σ higher at the last liquid strike; R:R just above 1:1" },
      { profile: "Aggressive", strategy: "Long Call (OTM)", text: "Buy $180C (mid 2.88) · Jan 15 '27 · debit $2.88 · capital ~$288 · max profit uncapped · BE $182.88 · R:R n/a (uncapped) · POP ~27% · exit +75–100% (~$5.04–5.76) / stop −50% (~$1.44) or a close below $170; close by Jan 5 (10 days to expiry) — IV rank 8 makes a single long call cheap (Δ 0.39, 39 days to expiry)" },
    ] },
  { ticker: "XOM", name: "Exxon Mobil", rank: 5, spot: "$162.30 (Fri Dec 4 close, +0.58%; overnight ~$162.80, +0.31%, at 1:50 am ET) [Yahoo daily bars / Nasdaq quote (close $162.27 last trade)]", sentiment: "Bullish",
    catalyst: "Weekend Hormuz escalation: IRGC says five tankers on fire, US disabled a tanker in the Gulf of Oman, peace talks stalled (Dec 5–6); Brent +1.67% / WTI +1.77% overnight · EIA STEO Dec 8, EIA weekly Dec 9, IEA report Dec 11 (CONFIRMED on the Nasdaq calendar) · Q4 earnings date n/a (Zacks has none; late January in the usual pattern) · last ex-dividend Nov 16 ($1.07); next ~mid-Feb (EST.), after expiry",
    iv: "IV ~27% (Jan 15; 150C 29.4%, 160C 27.4%, 170C 26.1%) · IVR 51, IV percentile 25 [OptionCharts] · no earnings before expiry (EST.); implied move n/a · 1σ to Jan 15 ±$14.32 (±8.8%)", liq: "A — 30d avg ~65k contracts/day (Fri 49k, P/C 0.59), 20d avg ~14.3M shares/day; OI 6,246 / 6,261 / 10,823 on the Jan 150C/160C/170C; legs 6–9% wide at the Dec 4 close. The 155C, 165C and 175C (21%, 10.1%, 15.6% wide) and the 150P (20%) fail the gate, so there is no 1σ put credit spread [Nasdaq option chain; OptionCharts; Yahoo]",
    thesis: "NEW (replaces DIS, which went flat at RSI 71 with no catalyst). Exxon is the portfolio's war-risk hedge: crude rose ~1.7% overnight after the weekend tanker attacks, XLE gained 2.0% last week while the S&P was flat, and XOM held its 200-day ($157.29) with options cheap against their own year (IV percentile 25). Target is the 50-day ($168.91) and the 20-day closing high ($170.59), where the short calls sit. Risk: the trend is weak (3.9% under the 50-day, −4.1% in a month), Friday showed demand fears after the jobs print, and a ceasefire or a 2027-surplus call from the EIA/IEA would deflate the premium. Invalid on a close below $156 (the 20-day closing low, $156.90). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM, wide)", text: "Buy $150C / sell $170C (mids 14.625 − 2.985) · Jan 15 '27 · debit $11.64 · capital ~$1,164 · max profit ~$836 · BE $161.64 · R:R 1:0.72 · POP ~52% · exit +75–100% (~$20.37–23.28) / stop −50% (~$5.82) or a close below $156; close by Jan 5 (10 days to expiry) — deep in-the-money long (Δ 0.81) puts the breakeven near spot; used instead of a put credit spread because the 150P fails the spread test" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $160C / sell $170C (mids 7.525 − 2.985) · Jan 15 '27 · debit $4.54 · capital ~$454 · max profit ~$546 · BE $164.54 · R:R 1:1.20 · POP ~44% · exit +75–100% (~$7.95–9.08) / stop −50% (~$2.27) or a close below $156; close by Jan 5 (10 days to expiry) — near-the-money long (Δ 0.59), short leg at the 50-day/20-day-high target" },
      { profile: "Aggressive", strategy: "Long Call (OTM)", text: "Buy $170C (mid 2.985) · Jan 15 '27 · debit $2.99 · capital ~$299 · max profit uncapped · BE $172.99 · R:R n/a (uncapped) · POP ~23% · exit +75–100% (~$5.23–5.98) / stop −50% (~$1.50) or a close below $156; close by Jan 5 (10 days to expiry) — IV rank 51 is above the 40 cut-off, but IV percentile 25 and a Hormuz supply shock could beat the implied move; Δ 0.33, 39 days to expiry" },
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
// today line sits on the boundary between Dec 7 and Dec 8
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Monday, Dec 7 2026 — trading day, pre-market (~2 am ET overnight session; S&P futures −0.32%, Nasdaq-100 futures −0.55% at 1:27 am ET); stock and option quotes = Fri Dec 4 close, overnight prices ~1:50 am ET; NVDA premiums re-estimated (ESTIMATE)</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 7)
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
