import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Friday, December 4, 2026 — trading-day edition, built ~2 am ET, before the 4:00 am pre-market session opens.
 * Stock and option quotes = Thu Dec 3 close: closes from Yahoo daily bars cross-checked with the Nasdaq quote/option-chain "last trade";
 * option bid/ask, open interest and volume from the Nasdaq option chain (Dec 3 session); per-strike IV and delta are computed from
 * those mids (Black-Scholes on the put-call-parity forward, so dividends are netted out); IV rank and 30-day option volume from
 * OptionCharts. No pre-market quotes existed at build time; the overnight read is index futures (S&P −1.05%, Nasdaq-100 −2.0% after
 * the WSJ's OpenAI report) and Yahoo's 24-hour-session quotes. ORCL and QQQ premiums are re-estimated (ESTIMATE) for their overnight
 * prices. The 8:30 am jobs report lands after this build. Re-price every idea at the open.
 * Window: last 3 days (Dec 1) → coming 2 weeks (Dec 18).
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

// 18-day axis: Dec 1 .. Dec 18 (last 3 days → coming 2 weeks). Today = index 3 (Dec 4).
const DAYS = [
  { idx: 0, date: "Dec 1", dow: "Tue" },
  { idx: 1, date: "Dec 2", dow: "Wed" },
  { idx: 2, date: "Dec 3", dow: "Thu" },
  { idx: 3, date: "Dec 4", dow: "Fri" }, // TODAY
  { idx: 4, date: "Dec 5", dow: "Sat" },
  { idx: 5, date: "Dec 6", dow: "Sun" },
  { idx: 6, date: "Dec 7", dow: "Mon" },
  { idx: 7, date: "Dec 8", dow: "Tue" },
  { idx: 8, date: "Dec 9", dow: "Wed" },
  { idx: 9, date: "Dec 10", dow: "Thu" },
  { idx: 10, date: "Dec 11", dow: "Fri" },
  { idx: 11, date: "Dec 12", dow: "Sat" },
  { idx: 12, date: "Dec 13", dow: "Sun" },
  { idx: 13, date: "Dec 14", dow: "Mon" },
  { idx: 14, date: "Dec 15", dow: "Tue" },
  { idx: 15, date: "Dec 16", dow: "Wed" },
  { idx: 16, date: "Dec 17", dow: "Thu" },
  { idx: 17, date: "Dec 18", dow: "Fri" },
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
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 1 close: semis led a second day. SOX +4.71% to 9,883.19, Nasdaq-100 +1.69% to 27,523.77, S&P 500 +0.81% to 7,404.20; AMD +8.40% to $463.70, Micron +5.96% to $731.58, Broadcom +5.41% to $341.86. Microsoft −2.41% to $475.46 [Yahoo daily bars]", tickers: "SMH · AMD · MSFT",
    rec: "HOLD, do not chase: the bounce left SMH ($469.17 on Dec 3) still 11.1% under its 50-day ($527.96), and overnight OpenAI news (see Dec 4) hits the same names." },
  { id: "t2", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 2 close: Nasdaq-100 −0.57% to 27,367.56, SOX −2.59% to 9,626.80, Nvidia −3.16% to $151.72, MongoDB −19.38% to $270.88. After the close Salesforce beat FQ3 (adj. EPS $4.14 vs $3.44; revenue $11.63B vs $11.47B) but guided Q4 below consensus (EPS $3.39–3.41 vs $3.55; revenue $12.14–12.29B vs $12.34B); Snowflake beat on revenue ($1.74B vs $1.65B) and raised its product-revenue guide to $6.232B [Yahoo daily bars; CNBC]", tickers: "CRM · SNOW · NVDA",
    rec: "SELL rallies in CRM: the guide-down was sold again on Thursday (−4.93% to $182.88), 7.6% under the 200-day ($197.89). Bearish while below $198." },
  { id: "t3", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 3: cybersecurity and quantum stocks surged after the NSA's Dec 2 advisory urged faster migration to post-quantum cryptography (a joint CISA/NSA/ONCD statement said there is no immediate widespread threat). Palo Alto +14.17% to $461.91, CrowdStrike +13.53% to $271.62, Zscaler +14.27%, Cloudflare +13.23%, Fortinet +11.32%; IonQ +20.32%, IBM +8.71% to $274.67 [StockTitan; CNBC; Yahoo daily bars]", tickers: "PANW · CRWD · IBM",
    rec: "HOLD, do not chase a one-day +14%: the advisory names no attack and no new budget. Buy pullbacks only if PANW holds the gap above $405 (Wednesday's close $404.58)." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 3 close: SOX +3.90% to 10,002.29 and Nasdaq-100 +0.89% to 27,610.99. Micron +5.78% to $761.10 after Goldman Sachs upgraded it to Buy (target cut to $1,100 from $1,250, citing DRAM tightness into 2027); AMD +7.14% to $490.43, Lattice +18.09%, Intel +4.23% [CNBC; Yahoo daily bars]", tickers: "MU · AMD · SMH",
    rec: "WATCH: the rally is being reversed overnight (MU −4.8%, see Dec 4). MU is still 11.7% under its 50-day ($862.36) into its Dec 17 report; no new longs until it holds $719 (Wednesday's close)." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 3: Nvidia CEO Jensen Huang testified for more than three hours at Senate Banking. No new rule or bill resulted, but he acknowledged chip diversion (\"I should have been more careful\"), Sen. Warren said she will seek a criminal referral, and the committee authorised a subpoena for Commerce Secretary Lutnick if he skips a Dec 17 hearing. NVDA −0.76% to $150.57 while the SOX rose 3.9% [CNBC; Investing.com; Yahoo daily bars]", tickers: "NVDA",
    rec: "SELL rallies / AVOID: NVDA lagged its sector on an up day and sits 23.3% under its 50-day ($196.43); overnight it traded ~$143.7. Bearish below $149; a bear put spread fits, but QQQ carries the index view here." },
  { id: "t6", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 3: software day-after moves. Salesforce −4.93% to $182.88, Snowflake reversed an early gain to −5.07% at $283.61, C3.ai −34.46% to $7.19 (full-year guidance withdrawn), MongoDB −4.01%. After the close: SentinelOne beat (EPS $0.11 vs $0.09; ~+14% after hours), DocuSign beat and raised ($1.25 vs $1.18; $79.88 after hours, +4.1%), UiPath guided Q4 revenue $502–507M vs $520.6M (−9% to −12%), Guidewire guided below (−12% to −15%), Samsara beat (~−2%) [CNBC; Investing.com; Yahoo]", tickers: "CRM · SNOW · GWRE",
    rec: "AVOID buying software into prints: four of this week's guides (CRM, MDB, PATH, GWRE) were punished despite beats. Adobe reports Dec 9." },
  { id: "t7", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 3: Anthropic (ANT) +8.28% to a record close of $121.04 after Nasdaq said it will join the Nasdaq-100 via fast entry in the annual reconstitution (results Dec 11, effective before the open Dec 21); the stock slid about 4% overnight on the OpenAI report [Nasdaq release via StockTitan; Investing.com; Yahoo daily bars]", tickers: "ANT · QQQ",
    rec: "WATCH: index-add buying is front-loaded and ANT is +46% in five sessions (RSI 72); do not chase. No options play: no chain data was verified for ANT this run." },
  { id: "t8", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "BEARISH",
    headline: "TODAY Fri Dec 4, overnight: the WSJ reported OpenAI is missing its internal Q4 revenue target, with annualised revenue about $50B at end-November, flat for two months and roughly 20% below plan, and its listing now expected in 2027. Nasdaq-100 futures −2.0% and S&P −1.05% vs the 4 pm close at 1:41 am ET (CNBC: −2.5% and −1.16% at 1:19 am). Overnight quotes: Oracle ~$102.7 (−4.6%), Nvidia ~$143.7 (−4.6%), Micron −4.8%, Broadcom −3.9%, CoreWeave −6.8%, Microsoft −1.8%; SoftBank −7.0%, SK Hynix −5.9% [Investing.com; CNBC; Yahoo futures and overnight quotes]", tickers: "QQQ · ORCL · NVDA",
    rec: "SELL rallies / HEDGE: QQQ (~$657.8 overnight) is back under its 200-day ($684.97) and 50-day ($700.03). See the QQQ and ORCL plays; both are invalidated by closes back above those averages ($700 for QQQ, $126 for ORCL)." },
  { id: "t9", ind: "tech", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: Microsoft annual shareholder meeting, 11:30 am ET, virtual (CONFIRMED on microsoft.com). Synopsys FQ4 after the close, call 5:00 pm ET (CONFIRMED by its Nov 5 release; cons. EPS $3.09). SpaceX's 180-day lockup, about 797.6M shares, is listed for Dec 8 or Dec 9 (EST.; trackers conflict). Cisco's annual meeting follows on Dec 15 (CONFIRMED) [microsoft.com; Finviz; StockAlarm; investor.cisco.com]", tickers: "MSFT · SNPS · SPCX",
    rec: "WATCH: MSFT ($467.11, RSI 32) is at its lowest close since August and an OpenAI partner; bearish below $465.51 (20-day low) toward the 200-day ($446.86). No lean: nothing sourced splits these events." },
  { id: "t10", ind: "tech", dayIdx: 8, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9 AMC: Broadcom FQ4, call 5:00 pm ET (CONFIRMED on investors.broadcom.com; cons. EPS $3.45 on Nasdaq/Zacks; prior guide: revenue ~$34.8B). AVGO closed $344.08, 1.8% above its 50-day ($338.07) and 6.3% under its 200-day ($367.30), and traded ~$330.8 overnight (−3.9%). Same day as the FOMC decision [Broadcom IR; Nasdaq API; Yahoo]", tickers: "AVGO · NVDA · MRVL",
    rec: "WATCH: the first AI-capex guide after the OpenAI report. No lean: the overnight drop is drift, not a sourced signal by itself. A strong AI guide targets $367; a miss retests the 20-day low region ($278–312)." },
  { id: "t11", ind: "tech", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 9 AMC: Adobe FQ4, call 5:00 pm ET (CONFIRMED by Business Wire release; company guide: non-GAAP EPS $6.30–6.35, revenue $6.80–6.85B; Nasdaq/Zacks GAAP-basis cons. $5.11). ADBE closed $217.81 (−2.24%), 9.2% under its 50-day ($239.94), RSI 36. Ciena reports Thu Dec 10 BMO (CONFIRMED; cons. EPS $1.77) [Business Wire via InvestingNews; Nasdaq API; Finviz; Yahoo daily bars]", tickers: "ADBE · CIEN",
    rec: "WATCH: a downtrend into a print in a week when software guides were sold, but no sourced lean. Bearish below $213.38 (20-day low); use a bear put spread after the report, not before it." },
  { id: "t12", ind: "tech", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11 after the close: Nasdaq-100 annual reconstitution results (CONFIRMED by Nasdaq's Dec 3 release: Anthropic is added via fast entry; removals not yet named), effective before the open Mon Dec 21 (the Dec 3 edition's Dec 18 was wrong). The Russell semi-annual reconstitution takes effect at the open Dec 14 (CONFIRMED by LSEG) [Nasdaq release via StockTitan; LSEG]", tickers: "QQQ · ANT · IWM",
    rec: "WATCH: avoid named deletion candidates until the list is out; the add is already being bought." },
  { id: "t13", ind: "tech", dayIdx: 13, future: true, impact: 3, dir: "BEARISH", conf: 1, basis: "Read-through: WSJ says OpenAI is ~20% short of its Q4 revenue plan and ORCL fell ~4.6% overnight on it [Investing.com; Yahoo overnight quote]. Jan 15 puts carry 75–79% IV vs 72% on calls, a mild put skew only [Nasdaq chain]",
    headline: "Mon Dec 14 AMC: Oracle FQ2 (EST.: Nasdaq/Zacks \"expected\" Dec 14 after the close; other calendars show Dec 9–10; no company release found). Cons. EPS $1.56 (Nasdaq/Zacks); company guide: revenue +30–34%. ORCL closed $107.69 and traded ~$102.7 overnight after the OpenAI report; the Dec 18 $108 straddle closed at $17.30, an implied move of about ±16% [Nasdaq API; Nasdaq option chain; Yahoo]", tickers: "ORCL",
    rec: "SELL rallies: a miss or cautious backlog commentary extends the break of $99.34 (52-week low); a clean beat with OpenAI reassurance could squeeze toward $126 (50-day). See the ORCL play; spreads only, IV rank is 76." },
  { id: "t14", ind: "tech", dayIdx: 16, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Micron FQ1, call 4:30 pm ET (CONFIRMED by company release; cons. EPS $37.95; guide: revenue $61.5B ± $1.5B). Accenture FQ1 before the open, call 8:00 am ET (CONFIRMED; cons. EPS $3.90). A Senate Banking hearing with Commerce Secretary Lutnick on export controls is slated for the same day (per CNBC's hearing coverage) [Finviz; newsroom.accenture.com; Nasdaq API; CNBC]", tickers: "MU · ACN · SMH",
    rec: "WATCH: Goldman's upgrade (Dec 3) and the OpenAI demand scare pull in opposite directions, so no lean. MU must hold $719 into the print." },
  { id: "e1", ind: "energy", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 1: WTI January +4.87% to $86.41 as attacks on shipping near the Strait of Hormuz intensified; USO +4.42% to $143.55, XLE +1.40% to $63.09, Exxon only +0.38% to $162.11 [Yahoo daily bars; CBS/NYT coverage of the Gulf fighting]", tickers: "USO · XLE · XOM",
    rec: "HOLD: the spike was fully given back by Thursday (WTI $84.36); the risk premium needs fresh escalation to hold." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 3: WTI January −$2.63 (−3.0%) to $84.36 and Brent February −$2.39 (−2.5%) to $92.94 on profit-taking in thin trade, Wednesday's 3.3M-barrel US crude build and talk of a 2027 surplus; there was no ceasefire headline. Energy was the worst S&P sector: XLE −1.27% to $62.83, USO −3.63%, Exxon −1.04% to $161.37, Chevron −1.55%. EIA gas storage −24 Bcf [Rigzone/Bloomberg; Newsquawk; Yahoo daily bars]", tickers: "USO · XLE · XOM",
    rec: "HOLD / do not add: XLE is back 2.4% under its 50-day ($64.39). The Dec 3 XOM call spreads are down ~12–13%; that play is dropped (it is invalid on a close below $156)." },
  { id: "e3", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Fri Dec 4, overnight: WTI ~$84.0 (−0.3% vs the 4 pm print). Iran's Revolutionary Guard claimed another tanker hit a mine, the fourth in 24 hours (a US official disputed related claims); the NYT reports the Hormuz fighting at its most intense since summer and diplomacy deadlocked [Yahoo futures; CBS live coverage; Rigzone]", tickers: "USO · XLE · XOM",
    rec: "WATCH: escalation headlines with falling crude says much is priced. Bullish energy only on a WTI close back above $87; below $82.40 (Monday's close) the December spike is erased." },
  { id: "e4", ind: "energy", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: EIA Short-Term Energy Outlook (CONFIRMED on eia.gov). EIA weekly petroleum reports follow on Wed Dec 9 and Wed Dec 16 at 10:30 am ET (standard schedule) [eia.gov]", tickers: "USO · XLE · XOM",
    rec: "WATCH whether the price deck is raised after the Hormuz incidents; a second weekly crude build would back the surplus narrative." },
  { id: "e5", ind: "energy", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: IEA Oil Market Report (CONFIRMED on iea.org; an older IEA page showed Dec 14) [iea.org]", tickers: "USO · XLE",
    rec: "WATCH the 2027 balance: the IEA's surplus estimate is the counterweight to the Gulf risk premium." },
  { id: "e6", ind: "energy", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 14: OPEC Monthly Oil Market Report (CONFIRMED per OPEC's 2026 schedule via search; the page itself returned an error). No OPEC+ ministerial was found in the window [opec.org schedule via search]", tickers: "USO · XLE",
    rec: "WATCH demand revisions; with no OPEC+ meeting scheduled, supply policy is not a December catalyst." },
  { id: "h1", ind: "health", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 2: rotation into healthcare. XLV +1.69% to $183.84, XBI +2.45% to $164.29, Lilly +2.44% to $1,410.55, UnitedHealth +2.47% to $359.25. After the close the FDA approved Novo Nordisk's 25 mg once-daily Ozempic pill for type 2 diabetes (NVO +0.90% Thursday) [Yahoo daily bars; CNBC]", tickers: "XLV · XBI · NVO",
    rec: "BUY/HOLD the sector on strength: XBI is 7.6% above its 50-day and XLV 2.1% above. XLV options failed the liquidity gate again (quotes 30–100% wide), so XBI carries the view; see the XBI play." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Thu Dec 3: Biogen +18.71% to $308.25 after litifilimab met its primary endpoint in the Phase 3 AMETHYST cutaneous-lupus trial (p = 0.0001), although the two systemic-lupus trials (TOPAZ-1 and -2) missed; Baird raised its target to $307. XBI +0.20% to $164.62 on a day XLV fell 0.72% [CNBC; Mugglehead; Yahoo daily bars]", tickers: "BIIB · XBI",
    rec: "HOLD BIIB, do not chase: it closed above the new Baird target. The read for XBI is that good data is being paid for; bullish above $160." },
  { id: "h3", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 3: DexCom −15.92% to $71.54 after a CMS draft would cover glucose monitors for non-insulin type 2 patients only with an A1c requirement; Baird cut it to Neutral (target $78 from $105). Moderna −2.66% to $245.96 on a Deutsche Bank cut to Sell (one source reported −6%). XLV −0.72% to $182.52 [Yahoo Finance; GuruFocus; CNBC; Yahoo daily bars]", tickers: "DXCM · MRNA · XLV",
    rec: "AVOID DXCM until the comment period (to mid-January) clarifies the rule; a bear put spread fits only on a failed bounce toward $78, and its chain was not verified this run." },
  { id: "h4", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 3 AMC: Veeva FQ3 beat (EPS $2.40 vs $2.34; revenue $953.4M vs $935.2M) but billings missed ($594M vs $611.4M) and the Q4 EPS guide (~$2.29) is under the $2.31 consensus: about −7% after hours from a $267.48 close. Cooper FQ4 was in line (EPS $1.08 vs $1.07); COO closed −2.96% at $57.78 [CNBC; Investing.com; Yahoo daily bars]", tickers: "VEEV · COO",
    rec: "WATCH: another software-style guide punished. VEEV is bearish below $250 after the open; no options play (chain not verified)." },
  { id: "h5", ind: "health", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7, 9:00 am–1:00 pm ET: Eli Lilly Innovation Day, webcast (CONFIRMED on investor.lilly.com). ASH late-breaking abstracts post online at 9:00 am (CONFIRMED per hematology.org guide). Tue Dec 8: J&J Enterprise Business Review (CONFIRMED) and the San Antonio Breast Cancer Symposium opens, Dec 8–11 (CONFIRMED on aacr.org) [investor.lilly.com; hematology.org; jnj.com; aacr.org]", tickers: "LLY · JNJ · XBI",
    rec: "WATCH: LLY ($1,390.95) is 6.6% above its 50-day ($1,305.44); support $1,333 (20-day low). Pipeline days rarely move a stock this size by themselves, so no lean." },
  { id: "h6", ind: "health", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12: FDA target date for Vanda's imsidolimab in generalized pustular psoriasis (CONFIRMED by Vanda's Feb 25 release; VNDA $4.23; a Saturday, so action could come Friday). The ASH annual meeting runs Dec 12–15 in New Orleans (CONFIRMED on hematology.org; plenary Dec 13 per one secondary source) [Vanda release via Finviz; hematology.org]", tickers: "VNDA · XBI",
    rec: "WATCH: a single-outcome FDA binary with no sourced signal; size any position for a total loss on a rejection. ASH is the in-window catalyst for the XBI play." },
  { id: "h7", ind: "health", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: FDA target date for Corcept's relacorilant in Cushing's syndrome (EST.: the company confirms a June 17 resubmission and a six-month review but states no date). CORT closed $74.61, +11.1% in three sessions [ir.corcept.com; Yahoo daily bars]", tickers: "CORT · XBI",
    rec: "WATCH: a binary after a run-up; no lean (single-outcome events are capped at low confidence and nothing sourced splits it)." },
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 1: the 10-year yield closed above 5% (Yahoo ^TNX 5.05%) and TLT fell 2.00% to $79.88. It has held there since: 5.08% on both Dec 2 and Dec 3, with TLT $79.80 and $79.87 [Yahoo daily bars]", tickers: "TLT · IEF",
    rec: "HOLD / no new position: TLT has gone nowhere for three sessions into payrolls and the FOMC; the Dec 3 bearish TLT play is flat and is dropped. Bearish again below $79.11 (20-day low), bullish above $81.50." },
  { id: "f2", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 3: Bitcoin fell about 12% to a session low of $50,855, a two-year low, after the NSA's post-quantum advisory (Coinbase's CEO called a \"Code Red\" on crypto security); liquidations topped $2B in 24 hours and November spot-ETF outflows were a record $6.20B. IBIT −12.01% to $29.67, Strategy −15.49% to $70.96, Coinbase −9.92% to $97.38 [The Block; crypto.news/Farside; CoinGlass via The Block; Yahoo daily bars]", tickers: "IBIT · MSTR · COIN",
    rec: "TAKE PROFITS on the Dec 3 IBIT puts (the long $30 put more than doubled). No new short here: RSI is 23 and IV rank 75, so selling the hole is poor risk/reward. Sell rallies toward $33–34 with call spreads instead." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 3: financials fell with no company news found. XLF −1.07% to $56.60, KRE −2.09% to $67.02 (a fifth straight decline, RSI 32), Bank of America −2.08% to $47.49, JPMorgan −1.29% to $320.91. Put volume swamped calls: put/call 8.99 in KRE (337k contracts, 3× its 30-day average) and 6.97 in XLF. TD −4.13% and Royal Bank −0.48% after small EPS misses; CIBC +3.42% on a beat and a 19% dividend increase [Yahoo daily bars; OptionCharts; GuruFocus; Rallies.ai]", tickers: "BAC · KRE · XLF",
    rec: "SELL rallies in banks: BAC is 12.8% under its 200-day ($54.49) and 3% above its 52-week low ($46.12). See the BAC play (KRE's quotes were too wide for the liquidity gate). Wrong on a close above $50." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3 data: jobless claims 181k vs 195k expected (a holiday week); ISM services 55.8 vs ~54.6 with prices paid down to 68.5 from 73.0; factory orders +1.0% vs +0.4%; Challenger job cuts 75,321. The 10-year ended 5.076% and the 2-year 4.858% (Newsquawk). S&P 500 +0.06% to 7,405.98, Dow −0.20% to 51,156.87, Russell 2000 −0.09%; VIX 18.46 vs VIX3M 20.31; dollar index at a year-to-date high near 105.1; GLD +2.21% to $342.82. Treasury set next week's auctions at $58B, $39B and $22B [Newsquawk via StockNow; Daily Economics; Yahoo daily bars]", tickers: "SPY · TLT · GLD",
    rec: "HOLD: strong activity data with a Fed hike priced keeps yields pinned. The S&P closed 0.6% above its 200-day (7,365) and futures imply an open below it; hedge rather than add." },
  { id: "f5", ind: "finance", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Fri Dec 4, 8:30 am ET: November jobs report (CONFIRMED on bls.gov). Consensus payrolls +86k to +92k vs +165k prior, unemployment 4.1%, hourly earnings +0.3% m/m. UMich preliminary sentiment at 10:00 (~53 vs 51.5; EST.). The S&P quarterly rebalance announcement is expected after the close, effective before the open Dec 21 (EST.; no S&P notice retrieved). Overnight: S&P futures −1.05%, gold futures −2.4% from the 4 pm print; President Trump said Fed Chair Warsh told him to expect \"high\" jobs numbers [BLS; Newsquawk; CNBC; Investing.com; Yahoo futures; Seeking Alpha]", tickers: "SPY · TLT · IWM",
    rec: "WATCH: the report lands after this edition was built, so there is no outcome and no lean. A strong print with the Fed hiking pressures TLT below $79.11 and growth stocks further; a weak one squeezes TLT toward $81.50." },
  { id: "f6", ind: "finance", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7 – Tue Dec 8: $58B 3-year note auction Monday and $39B 10-year reopening Tuesday (CONFIRMED on TreasuryDirect); consumer credit Mon 3:00 pm; trade balance Tue 8:30 am ET (CONFIRMED on bea.gov). Goldman Sachs US Financial Services Conference, Dec 7–9 (CONFIRMED): Schwab Tue 9:20, Goldman's CFO ~10:00, Truist 10:40, BlackRock 2:20 pm; Wed: BofA's CEO 9:00 (secondary), US Bancorp 9:20, JPMorgan's CFO 10:00, Blackstone 12:20 [TreasuryDirect; federalreserve.gov; bea.gov; company releases]", tickers: "TLT · XLF · BAC",
    rec: "WATCH the auction tails and mid-quarter comments on credit and trading; BofA's Wednesday slot is the nearest scheduled catalyst for the BAC play." },
  { id: "f7", ind: "finance", dayIdx: 8, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9: FOMC statement and projections 2:00 pm ET, press conference 2:30 pm (CONFIRMED on federalreserve.gov). Target range now 3.75–4.00%; CME FedWatch as quoted by CNBC implies about a 92% chance of a 25 bp hike, with the rest on 50 bp (other sources 90–100% / 8–10%; the live CME page was not retrieved) [Federal Reserve; CNBC; Yahoo Finance; Daily Economics]", tickers: "TLT · SPY · KRE",
    rec: "WATCH the dots and any 50 bp dissent: a path of several more 2027 hikes hurts TLT, banks' credit books and small caps; a one-and-done tone squeezes all three. No lean: the hike is priced." },
  { id: "f8", ind: "finance", dayIdx: 9, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 10, 8:30 am ET: November CPI (CONFIRMED on bls.gov). Cleveland Fed nowcast (updated Dec 3): headline −0.06% m/m and 3.73% y/y, core +0.21% m/m and 2.87% y/y; Trading Economics shows a 0.0% headline consensus vs +0.4% prior. Also the $22B 30-year bond reopening (CONFIRMED) and weekly jobless claims [BLS; Cleveland Fed; Trading Economics; TreasuryDirect]", tickers: "TLT · SPY · QQQ",
    rec: "WATCH: the Dec 3 edition's bullish-TLT lean is withdrawn: the nowcast (−0.06%) sits on top of the 0.0% consensus, so there is no measurable surprise to lean on. Core at +0.2% is the number that matters for the January meeting." },
  { id: "f9", ind: "finance", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: federal funding expires at 11:59 pm (per shutdown trackers; no stopgap text found, though Senate leaders voiced cautious optimism and The Hill calls a continuing resolution all but inevitable). Fed speakers return after the blackout: Waller 2:00 pm and Cook 2:15 pm ET (CONFIRMED on federalreserve.gov) [governmentshutdowntracker; The Hill; Federal Reserve]", tickers: "SPY · IWM",
    rec: "HOLD: a lapse matters more for delayed data than for prices; the first post-meeting Fed remarks matter more." },
  { id: "f10", ind: "finance", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: November PPI (CONFIRMED on bls.gov) and the Empire State survey (CONFIRMED on newyorkfed.org) [BLS; New York Fed]", tickers: "TLT · SPY",
    rec: "WATCH PPI as the follow-through to CPI, especially energy pass-through after early December's oil spike." },
  { id: "f11", ind: "finance", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16: November retail sales 8:30 am ET and business inventories 10:00 (CONFIRMED on census.gov); industrial production 9:15 (CONFIRMED on federalreserve.gov). Lennar's FQ4 date is unconfirmed (Nasdaq shows Dec 15; cons. EPS $1.44) [Census; Federal Reserve; Nasdaq API]", tickers: "XRT · SPY · LEN",
    rec: "WATCH retail sales against strong online holiday tallies and weak store-based guides (Macy's, Hormel, Victoria's Secret); a miss would say demand was pulled forward by promotions." },
  { id: "f12", ind: "finance", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: ECB and Bank of England rate decisions (both CONFIRMED on the central banks' calendars); US housing starts, import prices and the Philly Fed survey at 8:30 am ET (CONFIRMED) [ecb.europa.eu; bankofengland.co.uk; Census; BLS; Philadelphia Fed]", tickers: "FXE · EWU · TLT",
    rec: "WATCH: a run of G7 decisions in one week keeps global long yields in play; the dollar (105.1) is already at its high for the year." },
  { id: "f13", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18: Bank of Japan decision (CONFIRMED on boj.or.jp). December quad witching (third Friday; no exchange page retrieved, EST.), with the S&P and Nasdaq-100 rebalance trades at the close ahead of the Dec 21 effective date [Bank of Japan; index-rebalance calendars]", tickers: "SPY · QQQ · EWJ",
    rec: "HOLD: expect heavy volume and pin risk; avoid opening new positions into the close. The plays here use Jan 15 expiries to stay clear of it." },
  { id: "c1", ind: "consumer", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 2: store-based retail and autos sold off. Macy's −15.38% to $20.97 on a full-year guide below the Street despite a Q3 beat (guide detail per the Dec 3 edition); Ford −6.90% to $11.47 and GM −4.39% to $81.86; American Eagle −4.76% to $21.01 before its report. Follow-through Thursday: Macy's −2.53%, American Eagle −2.67%, Ford −1.31% [Yahoo daily bars; Dec 3 edition for the guide]", tickers: "M · F · AEO",
    rec: "SELL / AVOID store-based apparel and Ford: no bounce two days later. F is bearish below $11.05 (20-day low)." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 3 BMO: Dollar General Q3 EPS $1.49 vs $1.42, revenue $11.13B vs $11.14B, comps +3.1% vs +3.2%; fell ~4% premarket and closed +0.53% at $134.02. Kroger adj. EPS $1.23 vs $1.16, identical sales +0.1% vs +0.5%; closed +1.21% at $67.75. PVH +6.06% to $100.11 after an EPS beat (search-only detail). Five Below +3.24% to $213.97 the day after its beat and raise [CNBC; Yahoo daily bars]", tickers: "DG · KR · FIVE",
    rec: "HOLD value retail: buyers showed up after soft opens. DG needs a close above $139.30 to extend; FIVE is still 5.8% under its 50-day ($227.06)." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 3: Hormel −11.60% to $19.51 (Q4 adj. EPS $0.34 vs $0.37; FY27 EPS guide $1.32–1.42 vs $1.57). Victoria's Secret fell about 28% on a below-estimate quarter (StockTitan/BigGo; ticker shown as VSXY on Yahoo). Stellantis −3.85% to $3.50 on a UBS cut to Sell. Moody's cut Nike to A3 from A2 with a negative outlook (NKE +1.72% to $36.07). Hershey −0.56% after agreeing to buy Built for $2.8B in cash [CNBC; StockTitan; Yahoo daily bars]", tickers: "HRL · NKE · STLA",
    rec: "AVOID guide-cutters: a low share price is not support. Nike reports Dec 17 with a fresh downgrade behind it; bearish below $32.89 (20-day low)." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3: Tesla's annual meeting re-elected Musk, Denholm and Straubel and passed the advisory pay vote (percentages not disclosed). Chair Denholm said no SpaceX agreement has been reached and none is guaranteed; CNBC reported hours earlier that the sides aim to announce by Christmas. TSLA +0.04% to $424.76, 11.3% above its 50-day ($381.62) [CNBC via MLQ; The Information; Yahoo daily bars]", tickers: "TSLA · SPCX",
    rec: "HOLD: no deal, no vote, no reaction. Support $400; with Nasdaq futures −2% a +12% five-day run is exposed, so no new longs today." },
  { id: "c5", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Thu Dec 3 AMC: Ulta Beauty Q3 EPS $5.90 vs $5.63, revenue $3.08B vs $2.99B, comps +5.8%; full-year EPS guide raised to $29.05–29.25, still under the $29.38 consensus. ULTA closed −1.96% at $636.45 and was $638.99 after hours (+0.4%; other sources flat to +2%) [Investing.com; Motley Fool; Yahoo]", tickers: "ULTA",
    rec: "HOLD: a beat with a guide just under consensus and a flat reaction; above the 50-day ($611.93) the trend is intact. No options play (thin chain, ~0.5M shares a day)." },
  { id: "c6", ind: "consumer", dayIdx: 6, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7 AMC: Toll Brothers FQ4, call Tue 8:30 am ET (CONFIRMED by company release; cons. EPS $4.88). TOL closed $143.96, a fourth straight decline. GameStop's Q3 date conflicts (Dec 7 AMC on Earnings Whispers, Dec 8 on Nasdaq; EST.; cons. EPS $0.20) [Finviz; Nasdaq API; Earnings Whispers; Yahoo daily bars]", tickers: "TOL · ITB · GME",
    rec: "WATCH: with the 10-year above 5%, orders and incentives matter more than the quarter; ITB ($94.63) is sitting on its 200-day. No sourced lean." },
  { id: "c7", ind: "consumer", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8 BMO: AutoZone FQ1, call 10:00 am ET (CONFIRMED; cons. EPS $36.06, revenue ~$4.95B); Ollie's (cons. $0.77) and Academy ($1.22), both CONFIRMED. After the close: Lululemon Q3, call 4:30 pm ET (CONFIRMED by its Nov 24 release; cons. EPS $0.98) and Casey's (CONFIRMED; $5.78). LULU closed $103.14, 17.6% under its 200-day ($125.13) [Finviz; Nasdaq API; Yahoo daily bars]", tickers: "LULU · AZO · CASY",
    rec: "WATCH: LULU is bearish below $100.01 (20-day low) and a bear put spread fits after a weak print, but no signal sourced this run supports a lean; AZO's share price ($3,157) is too high for $1,500 defined-risk structures." },
  { id: "c8", ind: "consumer", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 9: Lowe's Analyst & Investor Conference, 8:00 am ET (CONFIRMED by press release); Chewy Q3 BMO, call 8:00 am (CONFIRMED; cons. EPS $0.19); Campbell's FQ1 BMO (company-announced per a secondary source; $0.44); Rivian Autonomy & AI Day (CONFIRMED on rivian.com) [company releases; Finviz; Nasdaq API]", tickers: "LOW · CHWY · RIVN",
    rec: "WATCH Lowe's 2027 outlook against 5% yields and Home Depot's stronger tape (HD $354.87, 9.7% above its 50-day); no lean." },
  { id: "c9", ind: "consumer", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 10 AMC: Costco FQ1, call 5:00 pm ET (date per Costco IR via a secondary preview; the IR page did not load; cons. EPS $4.89). COST closed $1,095.26, 7.7% above its 50-day ($1,016.95), RSI 62 [secondary preview; Nasdaq API; Yahoo daily bars]", tickers: "COST · WMT",
    rec: "HOLD: extended into the print, so an in-line quarter may not be enough; no sourced lean this run." },
  { id: "c10", ind: "consumer", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: Nike FQ2 after the close, release ~4:15 pm and call 5:00 pm ET (CONFIRMED by its Nov 20 release; cons. EPS $0.34). General Mills FQ2 before the open (CONFIRMED; $0.96); CarMax BMO (EST.; $0.41). Darden follows Fri Dec 18 BMO (CONFIRMED; $2.28). Disney's $1.00 dividend has a Dec 16 record date (CONFIRMED by its Nov 17 release; ex-date not stated) [Finviz; Nasdaq API; Disney release]", tickers: "NKE · GIS · DRI",
    rec: "WATCH: Nike enters with a Moody's downgrade and a stock 16.2% under its 200-day ($43.02); bearish below $32.89, but no lean without revisions or skew data." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "ORCL", name: "Oracle", rank: 1, spot: "$107.69 (Thu Dec 3 close, +0.47%; overnight ~$102.81, -4.5%, Yahoo 24-hour session ~2 am ET; pre-mkt n/a before 4 am) [Yahoo / Nasdaq, which shows $107.68]", sentiment: "Bearish",
    catalyst: "WSJ (Dec 3 evening): OpenAI ~20% short of its Q4 revenue plan · FQ2 earnings Mon Dec 14 AMC (EST.: Nasdaq/Zacks; other calendars Dec 9–10; no company release) · cons. EPS $1.56 (Nasdaq/Zacks) / rev n/a; company guide: revenue +30–34% · Broadcom Dec 9 AMC read-through · jobs TODAY, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · ex-dividend date n/a (not returned by Nasdaq; check before holding a short call that goes in the money)",
    iv: "IV ~75% (Jan 15 expiry; 130C 72.4%, 105P 74.8%, 85P 79.0%) · IVR 76, IV percentile 97 · earnings before expiry: implied move ~±16% (Dec 18 $108 straddle $17.30 at the close) vs hist. n/a this run · 1σ to Jan 15 ±$26.4 (±25.7%) from $102.81", liq: "A — 30d avg ~292k contracts/day (Thu 205k, P/C 0.71), 20d avg ~30.3M shares/day; OI 10,669 / 19,739 on the Jan 130C/140C, 6,453 / 5,050 on the Jan 105P/85P, 13,186 / 7,130 on the Jan 95P/80P; legs 3–7% wide at the Dec 3 close [Nasdaq option chain; OptionCharts]",
    thesis: "CARRIED and re-struck (then $107.19, close $107.69, overnight ~$102.81: working). The overnight WSJ report that OpenAI, the customer behind much of Oracle's AI backlog, is ~20% short of its revenue plan hit the stock hardest among large caps; it was already 14.6% under its 50-day ($126.14) and 28.8% under its 200-day ($151.23), RSI 42, and now trades near its 52-week low ($99.34). Risk: this is selling into a 4.6% gap with IV rank 76, options already price ~±16% for a report whose date is unconfirmed, and a reassuring backlog update could squeeze it violently (one recent reaction was +35.9% per the Dec 3 edition). Premiums are re-estimated for the overnight price and must be re-priced at the open. Invalid on a close above $126 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $130C / buy $140C (ESTIMATE at $102.81: 2.67 − 1.56; Dec 3 close mids 3.825 − 2.32) · Jan 15 '27 · credit $1.11 · capital ~$889 · max profit ~$111 · BE $131.11 · R:R 1:0.12 · POP ~79% · exit +50% (buy back ~$0.56) / stop on a close above $126; close by Jan 8 (7 days to expiry) — income tier: short strike at ~1.03σ (Δ +0.21 est.), 27% above the overnight price and outside the ~±16% implied earnings move; it holds through the estimated Dec 14 report, where a gap up is the risk" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $105P / sell $85P (ESTIMATE at $102.81: 11.58 − 3.54; Dec 3 close mids 9.425 − 2.675) · Jan 15 '27 · debit $8.05 · capital ~$805 · max profit ~$1,195 · BE $96.95 · R:R 1:1.48 · POP ~46% · exit +75–100% (~$14.09–16.10) / stop −50% (~$4.03) or a close above $126 — near-the-money long (Δ -0.48 est.), short leg at ~0.67σ, well below the 52-week low ($99.34); expires a month after the estimated report" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $95P / sell $80P (ESTIMATE at $102.81: 6.81 − 2.42; Dec 3 close mids 5.35 − 1.8) · Jan 15 '27 · debit $4.38 · capital ~$438 · max profit ~$1,062 · BE $90.62 · R:R 1:2.42 · POP ~36% · exit +75–100% (~$7.67–8.76) / stop −50% (~$2.19) or a close above $126 — OTM long (Δ -0.33 est.) that pays on a clean break of $99.34; a spread, not a long put, because IV rank is 76 and earnings IV will be crushed" },
    ] },
  { ticker: "QQQ", name: "Invesco QQQ Trust (Nasdaq-100)", rank: 2, spot: "$672.16 (Thu Dec 3 close, +0.89%; overnight ~$657.70, -2.2%, Yahoo 24-hour session ~2 am ET, in line with Nasdaq-100 futures −2.0%; pre-mkt n/a before 4 am) [Yahoo / Nasdaq, which shows $672.11]", sentiment: "Bearish",
    catalyst: "INDEX HEDGE · OpenAI revenue shortfall (WSJ, Dec 3 evening) · jobs report TODAY 8:30 am ET · FOMC Wed Dec 9 (CONFIRMED; +25 bp ~92% priced) · Broadcom and Adobe Dec 9 AMC · CPI Thu Dec 10 · Oracle Dec 14 (EST.) · Micron Dec 17 · Nasdaq-100 reconstitution effective Dec 21 · no earnings (ETF); quarterly ex-dividend expected in the second half of December (EST.; date not sourced)",
    iv: "IV ~24.5% (Jan 15 expiry; 710C 20.2%, 655P 24.9%, 625P 28.3%) · IVR 32, IV percentile 66 · no earnings (ETF); payrolls, FOMC and CPI are the binaries, implied move n/a · 1σ to Jan 15 ±$55.3 (±8.4%) from $657.70", liq: "A — 30d avg ~9.08M contracts/day (Thu P/C 1.30), 20d avg ~60.4M shares/day; OI 24,325 / 26,696 on the Jan 710C/720C, 13,251 / 17,941 on the Jan 655P/625P, 17,188 on the Jan 635P; every leg 1–2% wide at the Dec 3 close [Nasdaq option chain; OptionCharts]",
    thesis: "NEW (index hedge; this is the put-floor play). The Nasdaq-100 closed 4.0% under its 50-day (28,775) and 1.9% under its 200-day (28,151) even after a +6% five-day bounce, and futures erased Thursday's gain overnight on the OpenAI report: QQQ ~$657.70 is back below both averages ($700.03 and $684.97) with a Fed hike on Dec 9, the 10-year at 5.08% and the dollar at a high for the year. A hedge is cheap relative to realised volatility: IV rank is 32 while 30-day historical volatility is 42%. Risk: the index is still 8.5% above its 20-day low ($606.23), dip-buyers have won three times since late November, and a soft payrolls or CPI would lift long-duration growth first. Premiums are re-estimated for the overnight price. Trigger: stay hedged while QQQ is below $685; invalid on a close above $700 (the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $710C / buy $720C (ESTIMATE at $657.70: 3.56 − 2.17; Dec 3 close mids 6.385 − 4.165) · Jan 15 '27 · credit $1.39 · capital ~$861 · max profit ~$139 · BE $711.39 · R:R 1:0.16 · POP ~85% · exit +50% (buy back ~$0.69) / stop on a close above $700; close by Jan 8 (7 days to expiry) — income tier: short strike at ~0.95σ (Δ +0.15 est.), above the 50-day ($700.03); it profits if the index simply fails to reclaim its averages" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $655P / sell $625P (ESTIMATE at $657.70: 19.98 − 11.19; Dec 3 close mids 14.215 − 7.775) · Jan 15 '27 · debit $8.79 · capital ~$879 · max profit ~$2,121 · BE $646.21 · R:R 1:2.41 · POP ~42% · exit +75–100% (~$15.38–17.58) / stop −50% (~$4.39) or a close above $700 — near-the-money long (Δ -0.45 est.), short leg at ~0.59σ, above the 20-day low ($606.23); spans payrolls, the FOMC, CPI and the Broadcom, Oracle and Micron reports" },
      { profile: "Aggressive", strategy: "Long Put (OTM)", text: "Buy $635P (ESTIMATE at $657.70: 13.59; Dec 3 close mids 9.505) · Jan 15 '27 · debit $13.59 · capital ~$1,359 · max profit ~$62,141 (to zero) · BE $621.41 · R:R n/a (uncapped) · POP ~25% · exit +75–100% (~$23.78–27.18) / stop −50% (~$6.79) or a close above $700; close by Jan 5 (10 days to expiry) — a long put is acceptable with IV rank 32 and implied volatility (24%) well under realised (42%) (Δ -0.32 est., 42 days); the largest capital at risk in this edition, so size it as the hedge it is" },
    ] },
  { ticker: "DIS", name: "Walt Disney", rank: 3, spot: "$129.95 (Thu Dec 3 close, −1.07%; overnight ~$129.97, +0.0%, Yahoo 24-hour session; pre-mkt n/a before 4 am) [Yahoo / Nasdaq, which shows $129.925]", sentiment: "Bullish",
    catalyst: "Post-earnings drift: FQ4 (Nov 17) adj. EPS $1.77 vs ~$1.67, a $3B cost-savings target and a guide for mid-to-high-teens FY27 adjusted EPS growth · $1.00 dividend, record date Dec 16 (CONFIRMED by the Nov 17 release; ex-date not stated, EST. Dec 16) · jobs TODAY, FOMC Dec 9, CPI Dec 10, retail sales Dec 16 · next earnings date n/a (Zacks has none), so none before Jan 15 is assumed, not confirmed",
    iv: "IV ~22.5% (Jan 15 expiry; 125C 23.2%, 130C 22.5%, 135C 22.4%, dividend-adjusted) · IVR 14, IV percentile 11 · no earnings before expiry (date n/a); implied move n/a · 1σ to Jan 15 ±$10.0 (±7.7%)", liq: "A — 30d avg ~45k contracts/day (Thu 29k, P/C 1.38), 20d avg ~12.0M shares/day; OI 6,673 / 9,246 / 6,701 on the Jan 125C/130C/135C; legs 7–9% wide at the Dec 3 close. The 140C (14% wide) and the 115P (31%) fail the gate, so there is no put credit spread and no strike above $135 [Nasdaq option chain; OptionCharts]",
    thesis: "NEW. Disney is the strongest large-cap chart outside defensives: +13.8% on the month to its highest closes since April 2022, 13.9% above its 50-day ($114.09) and 23.9% above its 200-day ($104.88), after a beat with a multi-year cost plan and a double-digit FY27 earnings guide; it held $129.97 overnight while Nasdaq futures fell 2%. Implied volatility is at the bottom of its range (IV rank 14), so long premium is cheap. Risk: RSI is 71, the average analyst target (~$131) is roughly the current price and Phillip Securities downgraded on valuation, so the stock can stall, and a broad risk-off tape drags momentum leaders last but hard. The $1.00 dividend (record Dec 16) lowers the forward and creates early-assignment risk on a short call that is in the money before the ex-date. Invalid on a close below $124 (below the Nov 25 breakout close, $125.60). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $125C / sell $135C (mids 6.725 − 1.9) · Jan 15 '27 · debit $4.83 · capital ~$483 · max profit ~$517 · BE $129.83 · R:R 1:1.07 · POP ~48% · exit +75–100% (~$8.45–9.66) / stop −50% (~$2.42) or a close below $124 — lower-risk tier: in-the-money long (Δ +0.69), breakeven just under spot, short leg at ~0.5σ above the 20-day high ($131.64); close or roll before the Dec 16 ex-date if the $135 call is in the money" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $130C / sell $135C (mids 3.775 − 1.9) · Jan 15 '27 · debit $1.88 · capital ~$188 · max profit ~$312 · BE $131.88 · R:R 1:1.66 · POP ~40% · exit +75–100% (~$3.29–3.76) / stop −50% (~$0.94) or a close below $124 — at-the-money long (Δ +0.50), short leg at ~0.5σ; pays in full on a 3.9% rise" },
      { profile: "Aggressive", strategy: "Long Call (OTM)", text: "Buy $135C (mid 1.9) · Jan 15 '27 · debit $1.90 · capital ~$190 · max profit uncapped · BE $136.90 · R:R n/a (uncapped) · POP ~23% · exit +75–100% (~$3.32–3.80) / stop −50% (~$0.95) or a close below $124; close by Jan 5 (10 days to expiry) — a long call is acceptable with IV rank 14 (Δ +0.31, 42 days); it needs a new leg higher above $135" },
    ] },
  { ticker: "BAC", name: "Bank of America", rank: 4, spot: "$47.49 (Thu Dec 3 close, −2.08%; overnight ~$47.24, −0.5%, Yahoo 24-hour session; pre-mkt n/a before 4 am) [Yahoo / Nasdaq]", sentiment: "Bearish",
    catalyst: "Sector breakdown with heavy put buying (Dec 3) · BofA's CEO at the Goldman Sachs financials conference Wed Dec 9, 9:00 am ET (secondary source) · FOMC Dec 9 (CONFIRMED; hike ~92% priced), CPI Dec 10 · Q4 earnings Fri Jan 15 BMO (EST.: Nasdaq/Zacks \"expected\"; cons. EPS $1.13 / rev n/a), the morning of expiry, so every idea closes by Jan 14 · ex-dividend date n/a (not returned by Nasdaq); no short call is used",
    iv: "IV ~29.9% (Jan 15 expiry; 49P 28.6%, 47P 29.9%, 45P 31.3%, 44P 31.9%) · IVR 35, IV percentile 53 · earnings fall on expiry morning (EST.); implied move n/a · 1σ to Jan 15 ±$4.88 (±10.3%)", liq: "A — 30d avg ~120k contracts/day (Thu 251k, P/C 0.33), 20d avg ~34.7M shares/day; OI 8,903 / 49,923 on the Jan 49P/45P, 35,360 / 4,762 on the Jan 47P/44P, 4,303 on the Jan 46P; legs 2–8% wide, $0.03–0.12, at the Dec 3 close. The 55C (26% wide) fails the gate, so there is no 1σ call credit spread [Nasdaq option chain; OptionCharts]",
    thesis: "NEW. Banks broke down on Thursday without a headline: XLF −1.07%, KRE −2.09% for a fifth straight loss, and Bank of America −2.08% to $47.49, which is 7.2% under its 50-day ($51.19), 12.8% under its 200-day ($54.49) and 3% above its 52-week low ($46.12), RSI 35, with lower highs since $53.03. Put volume ran 9 to 1 over calls in KRE and 7 to 1 in XLF, and a market pricing several Fed hikes with the 10-year above 5% is a credit and deposit-cost story, not a margin tailwind. Risk: no cause was found for the selling, BAC's own options flow was call-heavy (P/C 0.33), it is oversold near a 52-week low where it has bounced before, and the CEO speaks Dec 9. KRE was the first choice but its quotes were 15–40% wide. All tiers are puts; exits come before the Jan 15 report. Invalid on a close above $50 (above Tuesday's $48.70 and the 20-day midpoint). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $49P / sell $45P (mids 2.74 − 0.985) · Jan 15 '27 · debit $1.76 · capital ~$176 · max profit ~$224 · BE $47.24 · R:R 1:1.27 · POP ~50% · exit +75–100% (~$3.08–3.52) / stop −50% (~$0.88) or a close above $50 — lower-risk tier in place of a call credit spread: in-the-money long (Δ -0.61), breakeven just under spot, short leg below the 52-week low ($46.12); close by Jan 14, before the Jan 15 report" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $47P / sell $44P (mids 1.705 − 0.72) · Jan 15 '27 · debit $0.99 · capital ~$99 · max profit ~$201 · BE $46.01 · R:R 1:2.03 · POP ~40% · exit +75–100% (~$1.73–1.98) / stop −50% (~$0.49) or a close above $50 — near-the-money long (Δ -0.44), short leg at ~0.71σ, through the 52-week low; close by Jan 14, before the Jan 15 report" },
      { profile: "Aggressive", strategy: "Long Put (OTM)", text: "Buy $46P (mid 1.305) · Jan 15 '27 · debit $1.31 · capital ~$131 · max profit ~$4,469 (to zero) · BE $44.69 · R:R n/a (uncapped) · POP ~30% · exit +75–100% (~$2.29–2.62) / stop −50% (~$0.66) or a close above $50; close by Jan 5 (10 days to expiry) — a long put is acceptable with IV rank 35 (Δ -0.36, 42 days); pays on a break of $46.12" },
    ] },
  { ticker: "XBI", name: "SPDR S&P Biotech ETF", rank: 5, spot: "$164.62 (Thu Dec 3 close, +0.20%; overnight ~$163.08, −0.9%, Yahoo 24-hour session; pre-mkt n/a before 4 am) [Yahoo / Nasdaq, which shows $164.60]", sentiment: "Bullish",
    catalyst: "Sector leadership (healthcare is the only group well above both moving averages) · Biogen's lupus win Dec 3 (+18.7%) · Lilly Innovation Day and ASH abstracts Mon Dec 7 (CONFIRMED) · SABCS Dec 8–11 · Vanda FDA date Dec 12 · ASH annual meeting Dec 12–15 (CONFIRMED) · Corcept FDA date Dec 17 (EST.) · FOMC Dec 9, CPI Dec 10 · no earnings (ETF); a December distribution is likely before expiry (EST.; date not sourced)",
    iv: "IV ~30.4% (Jan 15 expiry; 155C 32.5%, 160C 31.5%, 170C 30.4%) · IVR 33, IV percentile 45 · no earnings (ETF); implied move n/a · 1σ to Jan 15 ±$17.2 (±10.4%)", liq: "A — 30d avg ~31k contracts/day (Thu 23k, P/C 1.41), 20d avg ~8.9M shares/day; OI 2,463 / 2,446 / 6,393 on the Jan 155C/160C/170C (the 170C traded 5,214 on Thursday); legs 5–7% wide at the Dec 3 close. The 165C (16%), 175C (28%) and 150P (12%) fail the gate, so strikes are limited to these three [Nasdaq option chain; OptionCharts]",
    thesis: "NEW. Biotech is where the tape is strongest in a risk-off week: XBI is +6.2% on the month while the S&P is −2.2%, 7.6% above its 50-day ($152.96) and 13.7% above its 200-day ($144.80), RSI 64, within 3% of its 52-week high ($169.89), and it rose on Thursday while XLV fell. Good data is being rewarded (Biogen +18.7%) and the calendar is dense: Lilly's pipeline day, SABCS, ASH (Dec 12–15) and two FDA dates. Risk: small-cap biotech is long-duration and the Fed is about to hike with the 10-year at 5.08%; XBI slipped ~0.9% overnight with futures; DexCom showed policy risk is live; and the option market is the thinnest of the five plays, so use limit orders at the mid. Invalid on a close below $156 (well under Tuesday's $160.36 and toward the 50-day). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM, wide)", text: "Buy $155C / sell $170C (mids 13.05 − 4.675) · Jan 15 '27 · debit $8.38 · capital ~$838 · max profit ~$662 · BE $163.38 · R:R 1:0.79 · POP ~51% · exit +75–100% (~$14.67–16.76) / stop −50% (~$4.19) or a close below $156 — lower-risk tier: in-the-money long (Δ +0.73), breakeven below spot, short leg at the 52-week high ($169.89); the put side is too wide for a credit spread" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $160C / sell $170C (mids 9.65 − 4.675) · Jan 15 '27 · debit $4.98 · capital ~$498 · max profit ~$502 · BE $164.98 · R:R 1:1.01 · POP ~48% · exit +75–100% (~$8.71–9.96) / stop −50% (~$2.49) or a close below $156 — long leg slightly in the money (Δ +0.63) because the $165 strike failed the liquidity gate; short leg at the 52-week high" },
      { profile: "Aggressive", strategy: "Long Call (OTM)", text: "Buy $170C (mid 4.675) · Jan 15 '27 · debit $4.68 · capital ~$468 · max profit uncapped · BE $174.68 · R:R n/a (uncapped) · POP ~27% · exit +75–100% (~$8.19–9.36) / stop −50% (~$2.34) or a close below $156; close by Jan 5 (10 days to expiry) — a long call is acceptable with IV rank 33 (Δ +0.40, 42 days) on the most active strike in the expiry; it needs a breakout through $169.89" },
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
// today line sits on the boundary between Dec 4 and Dec 5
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Friday, Dec 4 2026 — built ~2 am ET, before pre-market opens (overnight: S&P futures −1.05%, Nasdaq-100 −2.0% after the WSJ said OpenAI is ~20% short of its revenue plan; jobs report due 8:30 am); stock and option quotes = Thu Dec 3 close</b> · window: last 3 days → next 2 weeks ·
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
                ▸ TODAY (Dec 4)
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
