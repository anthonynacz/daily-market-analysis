import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Sunday, December 6, 2026 — Week-ahead edition (markets closed), built ~2-3 am ET.
 * Stock and option quotes = Fri Dec 4 close: closes, 50/200-day averages and RSI from Nasdaq daily bars, cross-checked with the
 * Nasdaq quote/option-chain "last trade" and Friday market wraps; option bid/ask, open interest and volume from the Nasdaq option
 * chain (Dec 4 session); per-strike IV and delta are computed from those mids (Black-Scholes on the put-call-parity forward, so
 * dividends are netted out); IV rank and 30-day option volume from OptionCharts. No pre-market exists on a Sunday; index futures
 * reopen at 6 pm ET. Bitcoin (~$43.6k at 1:57 am ET Sunday) is the only live weekend price. Re-price every idea at Monday's open.
 * Window: last 3 days (Dec 3) → coming 2 weeks (Dec 20).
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

// 18-day axis: Dec 3 .. Dec 20 (last 3 days → coming 2 weeks). Today = index 3 (Dec 6).
const DAYS = [
  { idx: 0, date: "Dec 3", dow: "Thu" },
  { idx: 1, date: "Dec 4", dow: "Fri" },
  { idx: 2, date: "Dec 5", dow: "Sat" },
  { idx: 3, date: "Dec 6", dow: "Sun" }, // TODAY
  { idx: 4, date: "Dec 7", dow: "Mon" },
  { idx: 5, date: "Dec 8", dow: "Tue" },
  { idx: 6, date: "Dec 9", dow: "Wed" },
  { idx: 7, date: "Dec 10", dow: "Thu" },
  { idx: 8, date: "Dec 11", dow: "Fri" },
  { idx: 9, date: "Dec 12", dow: "Sat" },
  { idx: 10, date: "Dec 13", dow: "Sun" },
  { idx: 11, date: "Dec 14", dow: "Mon" },
  { idx: 12, date: "Dec 15", dow: "Tue" },
  { idx: 13, date: "Dec 16", dow: "Wed" },
  { idx: 14, date: "Dec 17", dow: "Thu" },
  { idx: 15, date: "Dec 18", dow: "Fri" },
  { idx: 16, date: "Dec 19", dow: "Sat" },
  { idx: 17, date: "Dec 20", dow: "Sun" },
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
    headline: "Thu Dec 3, evening: the WSJ reported OpenAI's annualised revenue was about $50B at end-November, flat versus two months earlier and nearly 20% below its internal Q4 target. A spokesman said only that it is \"still in the very early stages\"; no dated statement from Sam Altman was found. Friday's losses in AI-linked stocks trace to this report [WSJ via Yahoo and TradingView; Financial Frontier]", tickers: "ORCL · NVDA · CRWV",
    rec: "SELL rallies in OpenAI-dependent names until the company answers the report with numbers; Oracle's Dec 14 (EST.) report is the next hard test." },
  { id: "t2", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 4: Nvidia −7.81% to $138.81 after it filed a Form 12b-25 saying its 10-Q for the quarter ended Oct 25 will be late (it intends to file within the five-day extension, by Wed Dec 9). It cited a board investigation opened Nov 8 into the CEO's ties to a former executive of Megaspeed, a Singapore customer suspected of diverting chips to China, disclosed material weaknesses in internal control, and said prior control conclusions and PwC's control report should no longer be relied upon; it says past financial statements were not misstated. First missed quarterly deadline since 2006 [filing as summarised by CNBC, TechCrunch and Semafor reports; the EDGAR document itself was not opened; Nasdaq daily bars]", tickers: "NVDA · SMH · QQQ",
    rec: "SELL rallies / AVOID: 28.7% under the 50-day ($194.71), RSI 35, and the filing risk is open until the 10-Q lands. Bearish below $152; see the NVDA play (bear put spreads; a bear call spread for income)." },
  { id: "t3", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 4 close: semis gave back the week's bounce. SOX −6.40% to 9,362.48; SMH −6.05% to $440.79 (16.0% under its 50-day); Broadcom −7.82% to $317.18, AMD −8.01% to $451.14, Intel −7.22% to $58.51, Micron −4.47% to $727.08, CoreWeave −12.23% to $47.94, Arm −10.15%, Cerebras −17.7%. Nasdaq-100 −2.59% to 26,895.39; QQQ −2.64% to $654.41, 4.5% under its 200-day ($685.23). Anthropic +4.10% to $126.00 (one source) [market wraps: swingfolio, ceoeconomy, Unusual Whales; Nasdaq daily bars]", tickers: "SMH · QQQ · AVGO",
    rec: "HEDGE / SELL rallies: QQQ is below both moving averages with Broadcom, the Fed and CPI in the next four sessions. See the QQQ play; it is invalid on a close above $686." },
  { id: "t4", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 4: Oracle −9.44% to $97.52 (other wraps: $97.43), below its prior 52-week low ($99.34) and its lowest in more than three years. Its 5-year CDS hit a record 384.87 bp and three of its dollar bonds hit record-high yields; OpenAI is its largest cloud customer. Option volume was 399k contracts vs a 293k 30-day average [ceoeconomy; TradingKey; OptionCharts; Nasdaq daily bars]", tickers: "ORCL",
    rec: "TAKE PROFITS on the Dec 4 edition's ORCL put spreads; no new short at a fresh low with IV rank 90 and earnings a week out. Bearish again on a failed bounce toward $108; wrong above $126." },
  { id: "t5", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 4, software day-after moves: SentinelOne +19.98% to $31.89 (revenue $314.7M vs $310M, outlook raised, $300M buyback); DocuSign +15.07% to $88.28 (EPS $1.25 vs $1.18, full-year revenue guide raised to $3.513–3.515B); UiPath −8.5% to $10.44 (Q4 revenue guide $502–507M vs $520.6M); Guidewire −7.95% to $139.09 (full-year revenue guide trimmed). Fortinet +8.3% to $178.25 on a Scotiabank upgrade (target $240 from $140) [Unusual Whales; Newsquawk; Benzinga; Factrail; swingfolio]", tickers: "DOCU · S · PATH",
    rec: "HOLD winners, AVOID guide-cutters: the market is paying for raises and punishing any trimmed guide. That raises the bar for Adobe on Dec 9." },
  { id: "t6", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 4: Microsoft −3.66% to $450.00, down 8.69% on the week (reported as its worst week since March 2020) and 0.6% above its 200-day ($447.12), RSI 27. Alphabet −2.17% to $285.39, Amazon −1.65%, Palantir −2.12%; Apple −0.28% and Meta −0.29% held (Scotiabank upgraded Meta, target $750) [Nasdaq daily bars; Company Chronicle; Unusual Whales]", tickers: "MSFT · GOOGL · META",
    rec: "WATCH $446–447 in MSFT (200-day and 20-day low): a close below it is a fresh breakdown and a bear put spread fits; oversold at RSI 27, so do not short into the level." },
  { id: "t7", ind: "tech", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: Microsoft annual shareholder meeting, 11:30 am ET, virtual (CONFIRMED, SEC proxy). Synopsys FQ4 after the close, call 5:00 pm ET (CONFIRMED, Nov 5 release; cons. EPS $3.09 Zacks basis / $4.12 Street, revenue $2.56B). SpaceX's 180-day lockup expires after the close, so shares are first sellable Wed Dec 9 (EST.; share counts conflict: 342M to 1.1B) [SEC DEF 14A; PR Newswire; TheStreet Pro; Motley Fool]", tickers: "SNPS · MSFT · SPCX",
    rec: "WATCH: Synopsys' last five reactions split 2 up / 3 down (one −35.8%), so no lean. For SPCX, lockup supply arrives on FOMC day; avoid new longs until it clears." },
  { id: "t8", ind: "tech", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9: Nvidia's extended 10-Q deadline (five days from the Dec 4 Form 12b-25; the company says it intends to file in that window, EST. as to the exact day). A House Intelligence Committee classified session with CEO Jensen Huang is reported for Thu Dec 10 (EST., one source). Senate Banking's chairman is weighing a subpoena of the full board; President Trump said Friday he saw \"nothing criminal\" [CNBC/TechCrunch summaries of the filing; Axios; political.org]", tickers: "NVDA · SMH",
    rec: "WATCH: a clean filing with no restatement would squeeze shorts toward $150–152; a second delay or a restatement opens $124.50 (the 20-day and 52-week low). A single-outcome binary with no sourced signal, so no lean." },
  { id: "t9", ind: "tech", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9 AMC: Broadcom FQ4, call 5:00 pm ET (CONFIRMED on investors.broadcom.com; cons. EPS $3.45 Zacks basis / $3.83 Street, revenue $34.88B vs a ~$34.8B guide). Options imply about ±7% for the report alone and ±10.8% on the Dec 11 straddle. AVGO closed $317.18, 6.0% under its 50-day. Same afternoon as the FOMC [Broadcom IR; TheStreet Pro; ApexVol; Nasdaq daily bars]", tickers: "AVGO · MRVL · SMH",
    rec: "WATCH: the last eight reactions split 4 up / 4 down (last four: 1 up, 3 down) and estimates are flat, so no lean. A strong AI guide targets the 50-day ($337); a miss retests $278 (52-week low)." },
  { id: "t10", ind: "tech", dayIdx: 6, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "ADBE fell after 6 of its last 8 reports (+1.4, −6.8, −7.6, +2.1, −0.3, −5.3, −13.8, −13.7%) [ApexVol]; read-through: Salesforce and MongoDB were sold on growth guides this week and Adobe missed the Zacks consensus three quarters running [Nasdaq/Zacks; Unusual Whales]",
    headline: "Wed Dec 9 AMC: Adobe FQ4, call 5:00 pm ET (CONFIRMED, Business Wire Nov 30; cons. EPS $5.11 Zacks basis / $6.33 Street, revenue $6.83B vs a $6.80–6.85B target). ADBE closed $218.60, 8.7% under its 50-day ($239.53), RSI 37; options imply about ±6.9% for the report [Business Wire via Finviz; TheStreet Pro; ApexVol; Nasdaq daily bars]", tickers: "ADBE · CRM",
    rec: "AVOID owning it into the print; a bear put spread fits after a weak guide and a close below $213.38 (20-day low). A beat with a raised FY27 outlook would squeeze toward $240." },
  { id: "t11", ind: "tech", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11 after the close: Nasdaq-100 annual reconstitution, full add/delete list (CONFIRMED by Nasdaq's Dec 3 release; Anthropic's fast-entry add is already announced), effective before the open Mon Dec 21. JPMorgan expects at least five changes and forecasts CoreWeave's removal (a forecast, not an announcement). The Russell semi-annual reconstitution takes effect at Friday's close (CONFIRMED, LSEG) [Nasdaq release; LSEG; JPMorgan via secondary reports]", tickers: "QQQ · ANT · CRWV",
    rec: "WATCH: avoid forecast deletion candidates into the list; expect heavy closing-auction volume in IWM on Friday." },
  { id: "t12", ind: "tech", dayIdx: 11, future: true, impact: 3, dir: "BEARISH", conf: 1, basis: "Read-through: WSJ says OpenAI, Oracle's largest cloud customer, is ~20% short of its Q4 revenue plan; Oracle's 5-year CDS hit a record 384.87 bp on Dec 4 [TradingKey]. Jan 15 25-delta puts carry 83% IV vs 76% on calls [Nasdaq chain]; past reactions (3 up / 5 down of 8) do not reach the 70% bar",
    headline: "Mon Dec 14 AMC: Oracle FQ2 (EST.: Nasdaq/Zacks, Finviz and ApexVol show Dec 14 after the close; one calendar shows Dec 10; no company release was found). Cons. EPS $1.56 Zacks basis / $1.89 Street; company guide: non-GAAP EPS $1.85–1.93, revenue +30–34%. Options imply about ±10.7% for the report and ±16.9% on the Dec 18 straddle [Nasdaq API; Finviz; ApexVol]", tickers: "ORCL",
    rec: "SELL rallies rather than the low: a cautious backlog or cash-flow update extends the break of $99.34; reassurance on OpenAI could squeeze it toward $108–110. Spreads only, IV rank is 90." },
  { id: "t13", ind: "tech", dayIdx: 14, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Micron FQ1, call 4:30 pm ET (CONFIRMED, company release Nov 19; cons. EPS $37.95; guide $38.15 ± $1.00); options imply about ±8.3%. Accenture FQ1 before the open, call 8:00 am ET (CONFIRMED; cons. EPS $3.90). Commerce Secretary Lutnick is due before Senate Banking on Nvidia's China chip exports (EST.; format disputed) [Finviz; Accenture newsroom; Nasdaq API; ApexVol]", tickers: "MU · ACN · NVDA",
    rec: "WATCH: Micron's last eight reactions split 3 up / 5 down but the last four were 3 up, and Goldman's Dec 3 upgrade offsets TrendForce's lower DRAM price forecast, so no lean. MU must hold $719 into the print." },
  { id: "e1", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 4: WTI −$1.21 (−1.43%) to $83.15 and Brent −1.4% to $91.63 on the weak jobs report and a crude inventory build (other wraps show WTI $83.00); WTI still +0.9% on the week. USO −1.14% to $138.58, XLE +0.13% to $62.91 (2.3% under its 50-day), Exxon +0.58% to $162.30 [Financial Frontier; swingfolio; Nasdaq daily bars]", tickers: "USO · XLE · XOM",
    rec: "HOLD: the settle came before the weekend's escalation (see Dec 5). Bullish energy only on a WTI close back above $87; XLE needs $64.40 (50-day)." },
  { id: "e2", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "MIXED",
    headline: "Fri Dec 4 after the close: S&P Dow Jones Indices said Cheniere Energy (LNG) and Roivant Sciences (ROIV) will join the S&P 500, replacing Alexandria Real Estate and Mosaic, effective before the open Mon Dec 21 (CONFIRMED, S&P release). LNG closed $324.61 (+0.34%) before the news, 10.6% above its 50-day; its option volume was 10.3k contracts vs a 4.5k average [S&P DJI release; Nasdaq daily bars; OptionCharts]", tickers: "LNG · ROIV · MOS",
    rec: "WATCH, do not chase Monday's gap: index-add buying is front-loaded. LNG fails this report's options liquidity gate (about 4.5k contracts a day), so there is no play." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Sat Dec 5: escalation around the Strait of Hormuz after Friday's oil settle. A US F-16 went down near the Strait on Friday (pilot rescued; cause disputed between friendly fire and an Iranian missile); Iran's Revolutionary Guard claimed five tankers exploded attempting to transit, and UKMTO reported tankers struck by projectiles east of Fujairah and Dibba. Talks are at an impasse. Oil has not traded on any of this [Times of Israel; CBS; Axios; Washington Post]", tickers: "USO · XLE · XOM",
    rec: "WATCH Sunday's 6 pm ET futures open: it is the first price for these headlines. No position ahead of a gap that cannot be sized." },
  { id: "e4", ind: "energy", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Mon Dec 7: first full oil session after the weekend's Hormuz escalation. WTI settled $83.15 on Friday; the December spike high was $86.41 (Dec 1 close) [Financial Frontier; the Dec 4 edition for the Dec 1 close]", tickers: "USO · XLE · XOM",
    rec: "WATCH: crude fell on three escalation headlines last week, so the reflex is not reliable and there is no lean. A close above $87 turns energy bullish; a failure to hold any gap says the risk premium is exhausted." },
  { id: "e5", ind: "energy", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: EIA Short-Term Energy Outlook (CONFIRMED on eia.gov). EIA weekly petroleum reports follow on Wed Dec 9 and Wed Dec 16 at 10:30 am ET (CONFIRMED, no holiday shift) [eia.gov]", tickers: "USO · XLE",
    rec: "WATCH whether the price deck is raised for the Gulf fighting; a second straight crude build on Wednesday would back the surplus narrative." },
  { id: "e6", ind: "energy", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: IEA Oil Market Report (EST.: the iea.org page shown in search results says Dec 11, but the page itself returned an error) and the Baker Hughes rig count at 1:00 pm ET (EST., standard schedule) [iea.org via search; Newsquawk]", tickers: "USO · XLE",
    rec: "WATCH the 2027 balance: the IEA's surplus estimate is the counterweight to the Gulf risk premium." },
  { id: "e7", ind: "energy", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 14: OPEC Monthly Oil Market Report (EST., one third-party calendar; opec.org returned an error). OPEC+ met Nov 29 and rolled targets through Q1 2027; no meeting is scheduled in the window and Iraq's quota dispute is the headline risk [third-party calendar; Investing.com]", tickers: "USO · XLE",
    rec: "WATCH demand revisions; supply policy is not a December catalyst." },
  { id: "h1", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 3: DexCom −15.9% after a CMS draft tied glucose-monitor coverage for non-insulin type 2 patients to an A1c requirement; on Friday Leerink cut it to Market Perform (target $79) and Baird to a hold-equivalent [Unusual Whales; DailyTradeAlert]", tickers: "DXCM",
    rec: "AVOID until the comment period clarifies the rule; a bear put spread fits only on a failed bounce, and its chain was not verified this run." },
  { id: "h2", ind: "health", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Fri Dec 4: healthcare was the best S&P sector on a −1.47% day: XLV +1.57% to $185.38 (3.5% above its 50-day), Eli Lilly +2.38% to $1,424.07, Johnson & Johnson +1.48% to $268.29, AbbVie +1.38% to $289.55, Merck +1.27%, Pfizer +1.91%. XBI −0.08% to $164.49, still 7.4% above its 50-day; Biogen −2.18% to $301.54 (BMO upgraded, RBC downgraded); Veeva reversed a premarket −8.8% to close +2.71% [swingfolio; Nasdaq daily bars; Unusual Whales]", tickers: "XLV · LLY · XBI",
    rec: "BUY/HOLD the sector on strength, in shares: XLV's options and now most XBI strikes fail the liquidity gate (quotes 11–30% wide), so the Dec 4 XBI play is dropped rather than carried with a caveat." },
  { id: "h3", ind: "health", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7, 9:00 am–1:00 pm ET: Eli Lilly Innovation Day (CONFIRMED, Lilly release Nov 23; R&D strategy and capital allocation, no 2027 guidance expected). ASH late-breaking abstracts post at 9:00 am (EST.) [Lilly release; ASH meeting guide]", tickers: "LLY · XBI",
    rec: "HOLD LLY: 8.7% above its 50-day and within 3.5% of its high ($1,475.25); pipeline days rarely move a stock this size, so no lean." },
  { id: "h4", ind: "health", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: Johnson & Johnson Enterprise Business Review, 8:30 am to about 3:45 pm ET (CONFIRMED, jnj.com release). San Antonio Breast Cancer Symposium, Dec 8–11 (EST., trade previews): Lilly EMBER-3 final overall survival, AstraZeneca SERENA-4 and T-DXd data, Merck SWOG S1418 [jnj.com; trade previews]", tickers: "JNJ · LLY · AZN",
    rec: "WATCH: JNJ ($268.29) is back at its 50-day ($267.70) after a −2.6% week; long-range targets are the swing factor. No sourced lean." },
  { id: "h5", ind: "health", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12 – Tue Dec 15: ASH annual meeting, New Orleans (CONFIRMED on hematology.org; session times EST.). Saturday: BMS iberdomide, Kura ziftomenib, Legend Carvykti, Kite anito-cel, J&J MonumenTAL-6, Beam risto-cel; Sunday plenary: BeOne MANGROVE; Monday: Genmab EPCORE DLBCL-4. Also Sat Dec 12: FDA target date for Vanda's imsidolimab (company-disclosed via trade press; a Saturday, so action could come Friday) [hematology.org; ASH previews; trade press]", tickers: "XBI · LEGN · VNDA",
    rec: "WATCH: data lands over a weekend, so Monday Dec 14 is the reaction day for biotech. The Vanda date is a single-outcome binary; size for a total loss on a rejection." },
  { id: "h6", ind: "health", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: FDA target date for Corcept's relacorilant in Cushing's syndrome (EST.: three PDUFA calendars; no company confirmation of the exact day). Fri Dec 18: Roivant and Cheniere trade into the S&P 500 at the close [PDUFA calendars; S&P DJI release]", tickers: "CORT · ROIV",
    rec: "WATCH: a binary with no sourced signal (single-outcome events are capped at low confidence), so no lean." },
  { id: "f1", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "MIXED",
    headline: "Fri Dec 4, 8:30 am ET: November payrolls −6,000 vs about +86k to +92k expected, the first decline since July; unemployment 4.0% vs 4.1%; hourly earnings +0.2% m/m vs +0.3%; September and October revised down a combined 78k. The 10-year fell about 6 bp to ~5.02% and the 2-year about 8 bp to ~4.79% (2s10s about +23 bp); TLT +0.80% to $80.51. A 25 bp hike on Dec 9 stayed ~92–97% priced; odds of 50 bp fell to ~3–7%. UMich preliminary sentiment 55.7 vs ~53 [BLS figures via CNBC and secondary reports; Weekend Spread; swingfolio; Nasdaq daily bars]", tickers: "TLT · SPY · IWM",
    rec: "HOLD: weak jobs with a hike still priced is a stagflation-style mix: bonds bounced, stocks did not. TLT is bullish only above $81.50; it stays range-bound into Wednesday's decision." },
  { id: "f2", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Fri Dec 4 close: S&P 500 −1.47% to 7,297.07 (week −0.01%; 6.7% below its Oct 6 record), Dow −0.77% to 50,760.79, Nasdaq Composite −2.37% to 24,186.78, Russell 2000 −0.21% to 2,772.90. SPY $728.08 closed under its 200-day ($734.66) and is 3.4% under its 50-day. VIX +3.21 to 21.67 (one source 21.77); dollar index ~104.9; gold +0.3% to $3,783.30 (sources conflict), GLD +1.19%. Breadth was even, 248 advancers to 246 decliners, so the damage was concentrated in AI, semis and crypto [swingfolio; ceoeconomy; Financial Frontier; Nasdaq daily bars]", tickers: "SPY · QQQ · IWM",
    rec: "HEDGE rather than sell everything: defensives and healthcare rose while tech fell 3.76%. The S&P needs a close back above ~7,365 (200-day area, SPY $735) to repair the chart." },
  { id: "f3", ind: "finance", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 4: Morgan Stanley downgraded Bank of America to Equal Weight (target $58 from $61), Truist to Underweight, and its large-bank industry view to In-Line. BAC −1.45% to $46.80, 0.9% above its Friday low ($46.40) and 1.5% above its 52-week low ($46.12); put volume ran 2.9× calls on 243k contracts, double its average. KRE −0.37% to $66.77 (−5.09% on the week, RSI 31); XLF −0.27% to $56.45. Freedom Holding −25.4% after SEC fraud charges [DailyTradeAlert; Unusual Whales; OptionCharts; Nasdaq daily bars; swingfolio]", tickers: "BAC · KRE · XLF",
    rec: "SELL rallies in banks: BAC is 8.2% under its 50-day and 14.1% under its 200-day with a fresh downgrade. See the BAC play (all put spreads); wrong on a close above $49." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Sat Dec 5: Bitcoin fell to $40,906.74 early Saturday, its lowest since January 2024 and about 66% below its record, from ~$48k at Friday's US close and $52,950 on Dec 3; the trigger remains the NSA/CISA call to speed migration to quantum-resistant cryptography. Standard Chartered cut its 2027 forecast to $100k from $200k; spot ETFs lost $536M on Dec 4. Friday closes: IBIT −7.15% to $27.55 (RSI 20), Strategy −9.24% to $64.40, Coinbase −6.22% to $91.32 [CNBC/Coin Metrics; The Block; Nasdaq daily bars]", tickers: "IBIT · MSTR · COIN",
    rec: "AVOID new shorts in the hole (RSI 20, −39% in a month) and do not catch it either; sell rallies with call spreads only after a bounce. No play: chasing here is poor risk/reward." },
  { id: "f5", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "BEARISH",
    headline: "TODAY Sun Dec 6: Bitcoin ~$43,636 at 1:57 am ET (−2.9% in 24 hours; Coinbase spot $43,669), about 9% below where it stood at Friday's 4 pm stock close. No weekend deal on government funding (deadline Fri Dec 11), no OPEC+ meeting, and no new OpenAI statement were found. Index futures reopen at 6 pm ET [CoinGecko; Coinbase; news search]", tickers: "IBIT · SPY",
    rec: "WATCH the 6 pm futures open for the first read on Hormuz and crypto contagion; nothing to do until prices exist." },
  { id: "f6", ind: "finance", dayIdx: 4, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "Market-implied: bitcoin was ~$43.6k early Sunday vs ~$47.8–48.5k at Friday's 4 pm close, about −9%, and IBIT tracks spot [CoinGecko; Coinbase; swingfolio]. One signal only; the gap closes if bitcoin recovers before Monday's open",
    headline: "Mon Dec 7: first session for crypto-linked stocks after the weekend slide. Also the $58B 3-year note auction at 1:00 pm ET (date CONFIRMED on Treasury's schedule; size EST.), consumer credit at 3:00 pm (CONFIRMED, federalreserve.gov), and the Senate returns at 3:00 pm with a procedural vote on the stopgap-funding vehicle expected early in the week [Treasury schedule; Federal Reserve; senate.gov floor log]", tickers: "IBIT · MSTR · TLT",
    rec: "AVOID buying the open in IBIT, MSTR and COIN: a gap lower into RSI 20 can bounce intraday, but the trend is down until bitcoin reclaims ~$48k." },
  { id: "f7", ind: "finance", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: FOMC day one. Trade balance and revised Q3 productivity at 8:30 am ET (CONFIRMED on bea.gov and bls.gov); $39B 10-year note reopening at 1:00 pm (date CONFIRMED; size EST.) [BEA; BLS; Treasury schedule; Newsquawk]", tickers: "TLT · IEF",
    rec: "WATCH the 10-year auction tail with the yield at ~5.02%: weak demand the day before a hike would undo Friday's bond bounce." },
  { id: "f8", ind: "finance", dayIdx: 6, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9: FOMC statement and projections 2:00 pm ET, Chair Warsh's press conference 2:30 pm (CONFIRMED on federalreserve.gov). Range now 3.75–4.00%; CME FedWatch after payrolls (secondary citations): ~96.6% for a 25 bp hike, ~3.4% for 50 bp; a Reuters poll had 93 of 93 economists on 25 bp. January is ~65% priced for another hike. Possible dissents for a larger move: Waller, Cook, Logan [Federal Reserve; TradingKey; Newsquawk]", tickers: "SPY · TLT · KRE",
    rec: "WATCH the dots and dissents: a path of three more hikes after a negative payrolls print hurts banks and small caps; a one-and-done tone squeezes TLT and IWM. No lean: SPY fell on 4 of 7 decision days this year (two flat), short of the 70% bar, and the hike is priced." },
  { id: "f9", ind: "finance", dayIdx: 7, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 10, 8:30 am ET: November CPI (CONFIRMED on bls.gov). Consensus: headline 0.0% m/m and 3.7% y/y, core +0.2% m/m and 2.9% y/y; the Cleveland Fed nowcast (updated Dec 4) is −0.06% / 3.73% and +0.21% / 2.87%. Also weekly jobless claims and the $22B 30-year bond reopening at 1:00 pm (date CONFIRMED; size EST.) [BLS; Cleveland Fed; Kalshi medians; Treasury schedule]", tickers: "TLT · SPY · QQQ",
    rec: "WATCH core: the nowcast sits on top of consensus, so there is no measurable surprise to lean on. A core print of +0.3% with the Fed hiking pressures TLT below $79.11; +0.1% squeezes it toward $82.81." },
  { id: "f10", ind: "finance", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: federal funding lapses at 11:59 pm unless a stopgap passes (none enacted as of Dec 6; leaders call one all but inevitable, with Iran-war funding the sticking point; prediction-market shutdown odds range 16–44% with unreliable timestamps). First post-blackout Fed remarks: Waller 2:00 pm and Cook 2:15 pm ET (CONFIRMED on federalreserve.gov) [The Hill; Kalshi/Polymarket snapshots; Federal Reserve]", tickers: "SPY · IWM",
    rec: "HOLD: a lapse matters more for delayed data than for prices; the Fed speakers, both possible hawkish dissenters, matter more." },
  { id: "f11", ind: "finance", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: November PPI (CONFIRMED on bls.gov; consensus n/a) and the Empire State survey (EST.). Cisco's annual meeting is at 11:00 am ET (CONFIRMED on investor.cisco.com) [BLS; Scotiabank calendar; Cisco IR]", tickers: "TLT · SPY · CSCO",
    rec: "WATCH PPI as the follow-through to CPI, especially energy pass-through after early December's oil spike." },
  { id: "f12", ind: "finance", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16: November retail sales 8:30 am ET and business inventories 10:00 (CONFIRMED on census.gov; consensus n/a); industrial production 9:15 (CONFIRMED on federalreserve.gov). Lennar FQ4 after the close, call Thu 11:00 am ET (CONFIRMED, Dec 2 release; cons. EPS $1.44); Jabil before the open (EST.; $3.64) [Census; Federal Reserve; Finviz; Nasdaq API]", tickers: "XRT · LEN · JBL",
    rec: "WATCH retail sales against record online holiday tallies and weak store traffic; Lennar's orders and incentives with mortgages at 7.21% matter more than its quarter." },
  { id: "f13", ind: "finance", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: Bank of England (7:00 am ET) and ECB (8:15 am ET) rate decisions (dates CONFIRMED on the central banks' calendars; ECB officials have signalled a hike is likely); US housing starts and import prices at 8:30 am (CONFIRMED on census.gov and bls.gov), jobless claims and the Philly Fed survey (EST.) [bankofengland.co.uk; ecb.europa.eu; Census; BLS]", tickers: "FXE · EWU · TLT",
    rec: "WATCH: a run of G7 decisions in one week keeps global long yields in play." },
  { id: "f14", ind: "finance", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18: Bank of Japan decision (date CONFIRMED on boj.or.jp; a Reuters-poll majority expects a hike). December quarterly options and futures expiration (EST., third Friday) with the S&P quarterly rebalance (CONFIRMED, S&P release Dec 4) and Nasdaq-100 reconstitution trades at the close, effective Mon Dec 21. Darden reports before the open (CONFIRMED; cons. EPS $2.28); Carnival and Paychex are unconfirmed (EST.) [Bank of Japan; S&P DJI; PR Newswire; Nasdaq API]", tickers: "SPY · QQQ · DRI",
    rec: "HOLD: expect heavy volume and pin risk; avoid opening positions into the close. The plays here use Jan 15 expiries to stay clear of it." },
  { id: "c1", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Dec 4, consumer winners: Ulta +5.88% to $673.89 (Q3 EPS $5.90 vs ~$5.67–5.71, revenue $3.081B vs ~$3.00B, comps +5.8%, full-year EPS guide raised to $29.05–29.25); Kroger +3.76% to $70.30 (EPS $1.23 vs $1.16, guide raised, $2B buyback); Ford +5.83% to $11.98 on a Morgan Stanley upgrade to Overweight (target $15); Victoria's Secret +9.62% on a UBS upgrade; H&R Block +5.05% on a raised outlook and $1.5B buyback [company release; Newsquawk; Benzinga; swingfolio; Nasdaq daily bars]", tickers: "ULTA · KR · F",
    rec: "HOLD: beats with raised guides are being paid for even on a −1.5% day. Ford is back at its 50-day ($12.06); it needs a close above $12.71 to turn the trend." },
  { id: "c2", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Fri Dec 4: staples and other defensives were bid. XLP +1.00% to $92.62 (5.3% above its 50-day), Procter & Gamble +0.42% to $175.88, a fifth gain in six sessions and 1.3% under its 52-week high ($178.24), Verizon +2.15%, Coca-Cola +0.92% (despite a Deutsche Bank cut to Hold), Costco +0.89% to $1,105.04. Disney +0.06% to $130.03 held within 1.2% of its high [swingfolio; Nasdaq daily bars; Unusual Whales]", tickers: "PG · XLP · DIS",
    rec: "BUY/HOLD relative strength: PG and DIS did not flinch while the Nasdaq-100 lost 2.6%. See the PG and DIS plays (call spreads with implied volatility near one-year lows)." },
  { id: "c3", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Fri Dec 4: Tesla −3.32% to $410.65 with the tape, still 7.4% above its 50-day. CNBC reported Tesla and SpaceX are in \"heated negotiations\" aiming to announce an all-stock merger by Christmas with SpaceX as the buyer; chair Robyn Denholm said no agreement has been reached; Kalshi showed 74% odds of an announcement by Jan 16. No weekend development was found [CNBC; Kalshi snapshot; Nasdaq daily bars]", tickers: "TSLA · SPCX",
    rec: "HOLD, no new position: deal headlines cut both ways and SpaceX's lockup supply arrives Wednesday. Support $400." },
  { id: "c4", ind: "consumer", dayIdx: 4, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "TOL fell the day after 6 of its last 8 reports (+4.0, +9.8, −2.3, −2.4, −0.6, −0.5, −5.9, −7.0%) [OptionsAI], though the two most recent rose; RBC (Dec 4) and Earnings Whispers flag weak orders, which is commentary rather than a counted signal",
    headline: "Mon Dec 7 AMC: Toll Brothers FQ4, call Tue 8:30 am ET (CONFIRMED, Nov 10 release; cons. EPS $4.88); options imply about ±5.0% [Finviz; Nasdaq API; ApexVol]", tickers: "TOL · ITB",
    rec: "WATCH: orders and incentives with the 10-year at 5% matter more than the quarter. A bear put spread fits on a close below last week's low after the report; a beat on orders would squeeze a stock down 8% in a month." },
  { id: "c5", ind: "consumer", dayIdx: 5, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "AZO fell after 6 of the 8 reports listed (+3.3, −9.8, −6.3, −7.2, −0.0, −0.1, +0.7, −0.2%) [OptionsAI; one report is missing from the page, and three of the six declines were under 0.25%]",
    headline: "Tue Dec 8 BMO: AutoZone FQ1, call 10:00 am ET (CONFIRMED, GlobeNewswire Nov 11; cons. EPS $36.06 Zacks basis / $35.24 Street, revenue $4.94B); options imply about ±4.1%. AZO closed $3,144.10, −7.5% on the week [GlobeNewswire; TheStreet Pro; ApexVol; Nasdaq API]", tickers: "AZO · ORLY",
    rec: "WATCH only: at $3,144 a share no defined-risk structure fits the $1,500 cap. A miss after a −7.5% week may already be partly priced." },
  { id: "c6", ind: "consumer", dayIdx: 5, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8 AMC: Lululemon Q3, call 4:30 pm ET (CONFIRMED, Business Wire Nov 24; cons. EPS $0.98, revenue $2.31B vs a $2.290–2.320B guide); options imply about ±7.5% for the report. First report under CEO Heidi O'Neill after three guidance cuts; short interest ~13% of float. Casey's (cons. EPS $5.78) and GameStop also report after the close (dates per secondary calendars) [Business Wire via Finviz; Zacks; ApexVol; Schaeffer's]", tickers: "LULU · NKE · GME",
    rec: "WATCH: reactions split 3 up / 5 down of the last eight, estimates for next quarter are falling, yet call volume is 2.2× puts (86th percentile): the signals disagree, so no lean. Bearish below $100.01 (20-day low)." },
  { id: "c7", ind: "consumer", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 9: Lowe's Analyst & Investor Conference, 8:00 am ET (CONFIRMED, company release); Rivian Autonomy & AI Day livestream, 1:00 pm ET (CONFIRMED on rivian.com); Chewy (cons. EPS $0.19) and Campbell's ($0.44) before the open (EST., calendar only) [company releases; Nasdaq API]", tickers: "LOW · HD · RIVN",
    rec: "WATCH Lowe's 2027 outlook against 5% yields and Home Depot's stronger tape (HD $356.79, 9.9% above its 50-day); no lean." },
  { id: "c8", ind: "consumer", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 10 AMC: Costco FQ1, release ~4:15 pm ET, call 5:00 pm ET (CONFIRMED on Costco's IR event page; cons. EPS $4.88, revenue $74.73B); options imply about ±2.6%. November net sales (+11.9% to $26.45B) were already reported Dec 2. COST closed $1,105.04, 8.2% above its 50-day and 1.7% under its high [Costco IR; TheStreet Pro; ApexVol; Nasdaq daily bars]", tickers: "COST · WMT",
    rec: "HOLD: reactions split 4 up / 4 down and sales are pre-announced, so no lean; extended into the print, an in-line quarter may not be enough." },
  { id: "c9", ind: "consumer", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: Nike FQ2 after the close, release ~4:15 pm ET (CONFIRMED, Business Wire Nov 20; cons. EPS $0.34); options imply about ±6.6%. NKE closed $34.74 (−3.69% Friday, 19.0% under its 200-day) after Moody's cut its debt rating. General Mills before the open (CONFIRMED; $0.96); Cintas and CarMax before the open (dates per Finviz) [Business Wire; Finviz; Nasdaq API; ApexVol]", tickers: "NKE · GIS · KMX",
    rec: "WATCH: reactions split 3 up / 5 down and next year's estimates are falling, but it beat four quarters running, so no lean. Bearish below $32.89 (20-day low); Lululemon on Dec 8 is the read-through." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "NVDA", name: "Nvidia", rank: 1, spot: "$138.81 (Fri Dec 4 close, −7.81%; pre-mkt n/a, Sunday) [Nasdaq daily bars / market wraps (swingfolio, ceoeconomy); Nasdaq last trade $138.63]", sentiment: "Bearish",
    catalyst: "Late 10-Q: Form 12b-25 filed Dec 4, extended deadline Wed Dec 9 (EST. as to the day) · board investigation into export-control issues and disclosed material weaknesses · House Intelligence session with the CEO Thu Dec 10 (EST.) · Commerce Secretary at Senate Banking Dec 17 (EST.) · Broadcom Dec 9 AMC (CONFIRMED), FOMC Dec 9, CPI Dec 10 · next earnings date n/a (Zacks has none; none is assumed before Jan 15) · last ex-dividend Dec 2 ($0.25), none before expiry",
    iv: "IV ~58% (Jan 15 expiry; 140P 58.3%, 130P 60.4%, 120P 63.5%, 170C 58.0%) · IVR 67, IV percentile 97 · no earnings before expiry; the 10-Q filing is the binary, implied move n/a · 30-day realised 107% · 1σ to Jan 15 ±$27.47 (±19.8%)", liq: "A — 30d avg ~5.76M contracts/day (Fri 4.27M, P/C 0.53), 20d avg ~381M shares/day; OI 203,715 / 92,025 on the Jan 170C/180C, 72,414 / 80,591 on the Jan 140P/120P, 113,161 on the Jan 130P; legs 2–7% wide, $0.06–0.25, at the Dec 4 close; the call-spread strikes sit 22–30% above spot because 1σ is ±20% [Nasdaq option chain; OptionCharts]",
    thesis: "NEW. Nvidia told the SEC on Friday that its 10-Q will be late because of a board investigation into possible export-control violations, and disclosed material weaknesses in internal control; the stock fell 7.81% to $138.81, 28.7% under its 50-day ($194.71) and 31.2% under its 200-day ($201.77), RSI 35, on top of the OpenAI revenue scare. An open accounting and legal question keeps institutions from buying the dip until the filing lands. Risk: the company says no past financials were misstated, the average analyst target is $233.58 with 33 buys, the stock is 41.9% off its high and a clean 10-Q by Dec 9 could trigger a sharp squeeze; call volume still ran 1.9× puts on Friday. IV rank is 67, so every tier is a spread. Invalid on a close above $152 (above Thursday's $150.57 close and Friday's $149.49 high). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $170C / buy $180C (mids 2.47 − 1.495) · Jan 15 '27 · credit $0.97 · capital ~$903 · max profit ~$97 · BE $170.97 · R:R 1:0.11 · POP ~82% · exit +50% (buy back ~$0.48) / stop on a close above $152; close by Jan 8 (7 days to expiry) — income tier: short strike at ~1.14σ (Δ +0.18), 22% above spot and above the Nov 23 close ($165.05); it profits if the stock simply fails to recover while the filing question is open" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $140P / sell $120P (mids 11.325 − 4.0) · Jan 15 '27 · debit $7.32 · capital ~$732 · max profit ~$1,268 · BE $132.68 · R:R 1:1.73 · POP ~44% · exit +75–100% (~$12.81–14.64) / stop −50% (~$3.66) or a close above $152 — near-the-money long (Δ −0.47), short leg at ~0.69σ, just under the 20-day and 52-week low ($124.50); spans the 10-Q deadline, the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $130P / sell $120P (mids 6.925 − 4.0) · Jan 15 '27 · debit $2.92 · capital ~$292 · max profit ~$708 · BE $127.08 · R:R 1:2.42 · POP ~36% · exit +75–100% (~$5.11–5.84) / stop −50% (~$1.46) or a close above $152 — OTM long (Δ −0.33), short leg at ~0.68σ, just under the 20-day and 52-week low ($124.50); a cheaper, tighter version that pays in full on a break of that low, which a restatement or second delay would force. A spread, not a long put, because IV rank is 67" },
    ] },
  { ticker: "QQQ", name: "Invesco QQQ Trust (Nasdaq-100)", rank: 2, spot: "$654.41 (Fri Dec 4 close, −2.64%; pre-mkt n/a, Sunday; futures reopen 6 pm ET) [Nasdaq daily bars / market wraps (gainbot, Unusual Whales); Nasdaq last trade $654.56]", sentiment: "Bearish",
    catalyst: "INDEX HEDGE · OpenAI revenue shortfall (WSJ) and Nvidia's late 10-Q (deadline Dec 9, EST.) · Broadcom and Adobe Wed Dec 9 AMC (CONFIRMED) · FOMC Wed Dec 9 (CONFIRMED; +25 bp ~97% priced) · CPI Thu Dec 10 (CONFIRMED) · Nasdaq-100 reconstitution list Dec 11, effective Dec 21 · Oracle Dec 14 (EST.) · Micron Dec 17 (CONFIRMED) · no earnings (ETF); quarterly ex-dividend expected ~Dec 21 (EST. from the Mar/Jun/Sep pattern on Nasdaq; last $0.75)",
    iv: "IV ~26% (Jan 15 expiry; 655P 26.2%, 625P 29.4%, 605P 31.8%, 710C 21.1%) · IVR 49, IV percentile 91 · no earnings (ETF); FOMC and CPI are the binaries, implied move n/a · 30-day realised 42% · 1σ to Jan 15 ±$58.10 (±8.9%)", liq: "A — 30d avg ~9.18M contracts/day (Fri 2.79M, P/C 1.30), 20d avg ~56.5M shares/day; OI 26,791 / 26,200 on the Jan 710C/720C, 15,006 / 17,948 on the Jan 655P/625P, 17,383 / 10,383 on the Jan 635P/605P; every leg 1.5–4.5% wide at the Dec 4 close [Nasdaq option chain; OptionCharts]",
    thesis: "CARRIED and re-struck (then $672.16, now $654.41, −2.6%: working; this is the portfolio-hedge play). The index failed at its 200-day: QQQ closed 4.5% under it ($685.23) and 6.3% under its 50-day ($698.30) after semis lost 6.4% in a day, and the next four sessions bring Nvidia's filing deadline, Broadcom, a Fed hike and CPI. Realised volatility (42%) is far above implied (26%), so protection is not expensive. Risk: Friday's low ($652.06) held above the Nov 25 close ($633.93), dip-buyers have won three times since late November, breadth outside tech was even, and a dovish-sounding hike after a negative payrolls print would lift growth stocks first. IV rank is now 49, so the Aggressive tier is a spread rather than a long put. Trigger: stay hedged while QQQ is below $685; invalid on a close above $686. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $710C / buy $720C (mids 3.305 − 2.035) · Jan 15 '27 · credit $1.27 · capital ~$873 · max profit ~$127 · BE $711.27 · R:R 1:0.15 · POP ~86% · exit +50% (buy back ~$0.64) / stop on a close above $686; close by Jan 8 (7 days to expiry) — income tier: short strike at ~0.96σ (Δ +0.14), above both the 200-day ($685.23) and the 50-day ($698.30); it profits if the index fails to reclaim its averages" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $655P / sell $625P (mids 22.755 − 12.975) · Jan 15 '27 · debit $9.78 · capital ~$978 · max profit ~$2,022 · BE $645.22 · R:R 1:2.07 · POP ~44% · exit +75–100% (~$17.11–19.56) / stop −50% (~$4.89) or a close above $686 — at-the-money long (Δ −0.48), short leg at ~0.51σ, under the Nov 25 close ($633.93); spans the FOMC, CPI and the Broadcom, Oracle and Micron reports" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $635P / sell $605P (mids 15.67 − 8.91) · Jan 15 '27 · debit $6.76 · capital ~$676 · max profit ~$2,324 · BE $628.24 · R:R 1:3.44 · POP ~34% · exit +75–100% (~$11.83–13.52) / stop −50% (~$3.38) or a close above $686 — OTM long (Δ −0.35), short leg at ~0.85σ, right at the 20-day low ($606.23); pays in full only on a retest of the November low" },
    ] },
  { ticker: "BAC", name: "Bank of America", rank: 3, spot: "$46.80 (Fri Dec 4 close, −1.45%; pre-mkt n/a, Sunday) [Nasdaq daily bars / Nasdaq last trade $46.745; OptionCharts day range $46.41–47.58]", sentiment: "Bearish",
    catalyst: "Morgan Stanley downgrade to Equal Weight, target $58 from $61, with its large-bank view cut to In-Line (Dec 4) · FOMC Wed Dec 9 (CONFIRMED; hike ~97% priced) after a −6k payrolls print · CPI Dec 10 · Q4 earnings Fri Jan 15 before the open (EST.: Nasdaq/Zacks \"expected\"; cons. EPS $1.13 / rev n/a), the morning of expiry, so every idea closes by Jan 14 · ex-dividend date n/a (not returned by Nasdaq); no short call is used",
    iv: "IV ~31% (Jan 15 expiry; 49P 29.0%, 47P 30.6%, 46P 31.2%, 45P 32.2%, 44P 33.1%) · IVR 44, IV percentile 76 · earnings fall on expiry morning (EST.); implied move n/a · 30-day realised 25% · 1σ to Jan 15 ±$4.85 (±10.4%)", liq: "A — 30d avg ~125k contracts/day (Fri 243k, P/C 2.91), 20d avg ~33.7M shares/day; OI 8,903 / 50,194 on the Jan 49P/45P, 36,192 / 4,851 on the Jan 47P/44P, 4,056 on the Jan 46P; legs 2–6% wide, $0.02–0.18, at the Dec 4 close. The 52.5C (20% wide) fails the gate, so there is no 1σ call credit spread [Nasdaq option chain; OptionCharts]",
    thesis: "CARRIED and re-struck (then $47.49, now $46.80, −1.5%: working). The breakdown now has a cause and a sponsor: Morgan Stanley cut BAC and its whole large-bank view on Friday, put volume ran 2.9× calls on double the usual turnover, and the stock closed 8.2% under its 50-day ($51.00), 14.1% under its 200-day ($54.46) and 1.5% above its 52-week low ($46.12), RSI 32; KRE lost 5.1% on the week. A Fed that hikes into a shrinking payroll count is a credit-cost story for banks. Risk: it is oversold at a level that held on Friday ($46.40 low), the consensus target is still $61.15 with no sell ratings, and a one-and-done tone from the Fed would squeeze the group. IV rank is 44, so all three tiers are put spreads; exits come before the Jan 15 report. Invalid on a close above $49 (above the $48.70 Dec 1 close). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $49P / sell $45P (mids 3.06 − 1.165) · Jan 15 '27 · debit $1.90 · capital ~$190 · max profit ~$210 · BE $47.10 · R:R 1:1.11 · POP ~53% · exit +75–100% (~$3.32–3.80) / stop −50% (~$0.95) or a close above $49; close by Jan 14, before the Jan 15 report — lower-risk tier in place of a call credit spread: in-the-money long (Δ −0.65), breakeven above spot, short leg below the 52-week low ($46.12)" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $47P / sell $44P (mids 1.95 − 0.88) · Jan 15 '27 · debit $1.07 · capital ~$107 · max profit ~$193 · BE $45.93 · R:R 1:1.80 · POP ~43% · exit +75–100% (~$1.87–2.14) / stop −50% (~$0.54) or a close above $49; close by Jan 14, before the Jan 15 report — at-the-money long (Δ −0.48), short leg at ~0.58σ, through the 52-week low" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $46P / sell $44P (mids 1.51 − 0.88) · Jan 15 '27 · debit $0.63 · capital ~$63 · max profit ~$137 · BE $45.37 · R:R 1:2.17 · POP ~39% · exit +75–100% (~$1.10–1.26) / stop −50% (~$0.32) or a close above $49; close by Jan 14, before the Jan 15 report — OTM long (Δ −0.40) that needs a clean break of $46.12; a spread instead of a long put because IV rank (44) is above the ~40 line" },
    ] },
  { ticker: "PG", name: "Procter & Gamble", rank: 4, spot: "$175.88 (Fri Dec 4 close, +0.42%; pre-mkt n/a, Sunday) [Nasdaq daily bars / Nasdaq last trade $175.92; OptionCharts day range $175.08–178.13]", sentiment: "Bullish",
    catalyst: "Defensive rotation: staples +1.00% and healthcare +1.57% on a −1.47% S&P day (Dec 4) · FOMC Wed Dec 9 and CPI Thu Dec 10 (CONFIRMED) · retail sales Dec 16 · FQ2 earnings Jan 28 (EST.: Nasdaq algorithm; cons. EPS $1.81 / rev n/a), after the Jan 15 expiry · ex-dividend date n/a (not returned by Nasdaq; the option forward of $176.80 sits above spot, which implies none before expiry)",
    iv: "IV ~18.5% (Jan 15 expiry; 170C 19.0%, 175C 18.5%, 180C 17.8%) · IVR 8, IV percentile 8 · no earnings before expiry (EST.); implied move n/a · 30-day realised 19% · 1σ to Jan 15 ±$11.01 (±6.3%)", liq: "A — 30d avg ~30k contracts/day (Fri 27k, P/C 0.99), 20d avg ~9.2M shares/day; OI 11,563 / 6,447 / 9,059 on the Jan 170C/175C/180C; legs 8–9% wide at the Dec 4 close. The 185C (16% wide) and the 160P and 170P (21% and 12%) fail the gate, so there is no put credit spread and no strike above $180 [Nasdaq option chain; OptionCharts]",
    thesis: "NEW. In a risk-off tape the money is going to staples: PG rose on five of the last six sessions to $175.88, +5.1% on the month while the S&P lost 5.1%, 8.8% above its 50-day ($161.59), 16.6% above its 200-day ($150.89) and 1.3% under its 52-week high ($178.24); it gained on Friday while the Nasdaq-100 fell 2.6%. Implied volatility is at the floor of its one-year range (IV rank 8), so calls are cheap. Risk: RSI is 69, the average analyst target ($179) is only 1.8% above the price so this is a momentum and rotation trade, not a value one; a relief rally in tech would pull money back out of defensives, and one December-quarter estimate was cut. The chain is the thinnest of the five plays: use limit orders at the mid. Invalid on a close below $171 (under last week's $170.94 low). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $170C / sell $180C (mids 8.65 − 2.88) · Jan 15 '27 · debit $5.77 · capital ~$577 · max profit ~$423 · BE $175.77 · R:R 1:0.73 · POP ~52% · exit +75–100% (~$10.10–11.54) / stop −50% (~$2.88) or a close below $171 — lower-risk tier: in-the-money long (Δ +0.74), breakeven a dime under spot, short leg at ~0.37σ just above the 52-week high ($178.24); the put side is too wide for a credit spread" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $175C / sell $180C (mids 5.35 − 2.88) · Jan 15 '27 · debit $2.47 · capital ~$247 · max profit ~$253 · BE $177.47 · R:R 1:1.02 · POP ~46% · exit +75–100% (~$4.32–4.94) / stop −50% (~$1.24) or a close below $171 — near-the-money long (Δ +0.58), short leg above the 52-week high; pays in full on a 2.3% rise" },
      { profile: "Aggressive", strategy: "Long Call (OTM)", text: "Buy $180C (mid 2.88) · Jan 15 '27 · debit $2.88 · capital ~$288 · max profit uncapped · BE $182.88 · R:R n/a (uncapped) · POP ~28% · exit +75–100% (~$5.04–5.76) / stop −50% (~$1.44) or a close below $171; close by Jan 5 (10 days to expiry) — a long call is acceptable with IV rank 8 (Δ +0.39, 42 days); it needs a breakout through $178.24" },
    ] },
  { ticker: "DIS", name: "Walt Disney", rank: 5, spot: "$130.03 (Fri Dec 4 close, +0.06%; pre-mkt n/a, Sunday) [Nasdaq daily bars / Nasdaq last trade $130.02; OptionCharts day range $129.63–131.56]", sentiment: "Bullish",
    catalyst: "Post-earnings drift after the Nov 17 beat and FY27 guide (per the Dec 4 edition; not re-fetched) · relative strength: flat on a −1.47% S&P day · FOMC Dec 9, CPI Dec 10, retail sales Dec 16 (CONFIRMED) · next earnings date n/a (Zacks has none; cons. EPS $2.05 for the December quarter), so none before Jan 15 is assumed, not confirmed · a dividend is expected before expiry (EST.: the option forward, $129.68, is $0.35 below spot; ex-date not returned by Nasdaq, record date Dec 16 per the Dec 4 edition)",
    iv: "IV ~23% (Jan 15 expiry; 125C 24.4%, 130C 23.3%, 135C 22.7%, dividend-adjusted) · IVR 18, IV percentile 17 · no earnings before expiry (date n/a); implied move n/a · 30-day realised 27% · 1σ to Jan 15 ±$10.26 (±7.9%)", liq: "A — 30d avg ~45k contracts/day (Fri 24k, P/C 0.64), 20d avg ~11.9M shares/day; OI 6,672 / 9,229 / 6,703 on the Jan 125C/130C/135C; legs 4–9% wide at the Dec 4 close. The 120P (11% wide) and 140C (10.2%) miss the gate, so there is no put credit spread and no strike above $135 [Nasdaq option chain; OptionCharts]",
    thesis: "CARRIED and re-struck (then $129.95, now $130.03, +0.1%: flat). The thesis is re-validated by what did not happen: Disney held $130 through a −2.6% Nasdaq-100 session, stays 13.5% above its 50-day ($114.58) and 23.8% above its 200-day ($105.00), within 1.2% of its 52-week high ($131.64), and analysts raised more December-quarter estimates than they cut (4 up, 1 down); IV rank is 18, so calls stay cheap. Risk: RSI is 71 and it has gone sideways for four sessions, the average target ($135.17) is only 4% above the price, and in a deeper sell-off momentum leaders are sold last but hard. A short call that is in the money before the mid-December ex-dividend date carries early-assignment risk. Invalid on a close below $125 (under the Nov 25 breakout close, $125.60). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $125C / sell $135C (mids 6.95 − 1.95) · Jan 15 '27 · debit $5.00 · capital ~$500 · max profit ~$500 · BE $130.00 · R:R 1:1.00 · POP ~47% · exit +75–100% (~$8.75–10.00) / stop −50% (~$2.50) or a close below $125 — lower-risk tier: in-the-money long (Δ +0.69), breakeven at spot, short leg at ~0.48σ above the 52-week high ($131.64); close or roll before the ex-dividend date (EST. ~Dec 16) if the $135 call is in the money" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $130C / sell $135C (mids 3.925 − 1.95) · Jan 15 '27 · debit $1.97 · capital ~$197 · max profit ~$303 · BE $131.97 · R:R 1:1.54 · POP ~40% · exit +75–100% (~$3.45–3.94) / stop −50% (~$0.98) or a close below $125 — at-the-money long (Δ +0.50), short leg at ~0.48σ; pays in full on a 3.8% rise" },
      { profile: "Aggressive", strategy: "Long Call (OTM)", text: "Buy $135C (mid 1.95) · Jan 15 '27 · debit $1.95 · capital ~$195 · max profit uncapped · BE $136.95 · R:R n/a (uncapped) · POP ~23% · exit +75–100% (~$3.41–3.90) / stop −50% (~$0.97) or a close below $125; close by Jan 5 (10 days to expiry) — a long call is acceptable with IV rank 18 (Δ +0.31, 42 days); it needs a new leg higher above $135" },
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
// today line sits on the boundary between Dec 6 and Dec 7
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Sunday, Dec 6 2026 — Week-ahead edition (markets closed; built ~3 am ET; no pre-market, futures reopen 6 pm ET); stock and option quotes = Fri Dec 4 close (S&P 500 −1.47%, Nasdaq-100 −2.59%, SOX −6.40% after the OpenAI report, Nvidia's late 10-Q and a −6k payrolls print)</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 6)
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
