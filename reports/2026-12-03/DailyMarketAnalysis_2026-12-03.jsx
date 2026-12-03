import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Thursday, December 3, 2026 — trading-day edition, built ~2–3 am ET, before the 4:00 am pre-market session opens.
 * Stock and option quotes = Wed Dec 2 close: closes from Yahoo daily bars cross-checked with the Nasdaq quote API;
 * option bid/ask, open interest and volume from the Nasdaq option chain (Dec 2 session); per-strike IV and delta are computed
 * from those mids (Black-Scholes); IV rank and 20-day option volume from OptionCharts. No pre-market stock quotes existed at
 * build time; the overnight read is index futures (S&P −0.06%, Nasdaq-100 +0.46%), Bitcoin (−4.3% since the 4 pm close) and
 * 8:00 pm ET after-hours prints. IBIT premiums are re-estimated (ESTIMATE) for its implied open. Re-price every idea at the open.
 * Window: last 3 days (Nov 30) → coming 2 weeks (Dec 17).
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

// 18-day axis: Nov 30 .. Dec 17 (last 3 days → coming 2 weeks). Today = index 3 (Dec 3).
const DAYS = [
  { idx: 0, date: "Nov 30", dow: "Mon" },
  { idx: 1, date: "Dec 1", dow: "Tue" },
  { idx: 2, date: "Dec 2", dow: "Wed" },
  { idx: 3, date: "Dec 3", dow: "Thu" }, // TODAY
  { idx: 4, date: "Dec 4", dow: "Fri" },
  { idx: 5, date: "Dec 5", dow: "Sat" },
  { idx: 6, date: "Dec 6", dow: "Sun" },
  { idx: 7, date: "Dec 7", dow: "Mon" },
  { idx: 8, date: "Dec 8", dow: "Tue" },
  { idx: 9, date: "Dec 9", dow: "Wed" },
  { idx: 10, date: "Dec 10", dow: "Thu" },
  { idx: 11, date: "Dec 11", dow: "Fri" },
  { idx: 12, date: "Dec 12", dow: "Sat" },
  { idx: 13, date: "Dec 13", dow: "Sun" },
  { idx: 14, date: "Dec 14", dow: "Mon" },
  { idx: 15, date: "Dec 15", dow: "Tue" },
  { idx: 16, date: "Dec 16", dow: "Wed" },
  { idx: 17, date: "Dec 17", dow: "Thu" },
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
const LEAN_RECORD = { hits: 3, misses: 3, since: "2026-11-16" };

// ------------------------------------------------------------------ events
// dayIdx maps the event date onto the 9-day axis above.
const EVENTS = [
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 3, dir: "BULLISH",
    headline: "Mon Nov 30 close: Nasdaq-100 +1.27% to 27,065.43 and S&P 500 +0.65% to 7,344.73, led by Alphabet, +7.35% to $295.16. SOX +2.74% to 9,438.71; Microsoft −1.15% to $487.20 [Yahoo daily bars]", tickers: "GOOGL · QQQ · SPY",
    rec: "HOLD: the first leg of the rebound. Alphabet has since given back part of the gap ($291.63 on Dec 2); the pre-gap close, $274.96, is the level that keeps it intact." },
  { id: "t2", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 1 close: semis led a second day. SOX +4.71% to 9,883.19, Nasdaq-100 +1.69% to 27,523.77; AMD +8.40% to $463.70, Micron +5.96% to $731.58, Broadcom +5.41% to $341.86, SMH +3.99% to $467.13 [Yahoo daily bars]", tickers: "SMH · AMD · MU",
    rec: "HOLD, do not chase: Wednesday gave back 2.5% of it. SMH ($455.42) is still 14.2% under its 50-day ($530.61); this is a bounce inside a downtrend until it holds a higher low above $440." },
  { id: "t3", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 1: Microsoft −2.41% to $475.46, its lowest close since August. CNBC attributes it to commercial chief Althoff telling a UBS conference the November Outlook outage could cost nearly $500M and trim M365 Commercial Cloud growth by 1–2 points (this replaces the conflicting reasons in the Dec 2 edition). Wed Dec 2: +0.23% to $476.54; after-hours $473.39 [CNBC; Yahoo daily bars; Finviz]", tickers: "MSFT",
    rec: "WATCH / SELL rallies: a quantified revenue hit is a real reason, but RSI is 35 and the stock held its $468 low. Bearish below $468; back above $493 the breakdown fails. A bear put spread toward the 200-day ($446.52) fits if $468 goes." },
  { id: "t4", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Wed Dec 2: day-two reactions to Tuesday night's reports. MongoDB −19.38% to $270.88 (slower customer adds per Citi, CEO transition), NetApp −6.78% to $167.55, Credo −3.42% to $113.02; GitLab +12.91% to $53.71, Box +8.47% to $49.54, Okta +1.97%. Marvell erased its after-hours drop to close +0.16% at $153.92 (Morgan Stanley target $210 from $196; Summit Insights cut to Hold) [Nasdaq historical API; Finviz]", tickers: "MDB · MRVL · GTLB",
    rec: "WATCH: reactions are splitting on guidance detail, not on the headline beat. Avoid buying software into prints; MRVL holds its trend above $144.93." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 2 close: Nasdaq-100 −0.57% to 27,367.56, SOX −2.59% to 9,626.80. Nvidia −3.16% to $151.72 after CEO Huang acknowledged some chips were diverted to China; the DOJ subpoenaed Nvidia as a witness (not a target) in chip-smuggling probes, and Senators Warren and Wyden questioned its Singapore sales accounting. Intel −3.26%, Micron −1.65%. Alphabet −2.78% to $291.63 (cited causes conflict: a Texas suit over Gemini in schools vs no clear catalyst) [Yahoo daily bars; CNBC; Yahoo Finance/Bloomberg]", tickers: "NVDA · SMH · GOOGL",
    rec: "SELL rallies in NVDA while it is under $156.67 (Tuesday's close): it sits 23% below its 50-day with a public hearing today. Bearish trigger $149.30; a bear put spread fits below it. The Alphabet play is dropped (−2.8% against it)." },
  { id: "t6", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Wed Dec 2 AMC: Salesforce FQ3 beat (adj. EPS $4.14 vs $3.44; revenue $11.63B vs $11.47B) but guided Q4 below consensus (EPS $3.39–3.41 vs $3.55; revenue $12.14–12.29B vs $12.34B; cRPO growth 9% vs ~11%) and agreed to buy Braze for $5.66B: $171.79 after hours, −10.70%. Snowflake FQ3 revenue $1.74B vs $1.65B (+43%), adj. EPS $0.57 vs $0.60, FY product revenue guide raised to $6.232B: $320.60 after hours, +7.32% (other sources +8.6% to about +10%). C3.ai −18.32% after hours (FY guide withdrawn) [CNBC/LSEG; Finviz; HeyGoTrade]", tickers: "CRM · SNOW · AI",
    rec: "SELL / avoid CRM: a guide-down below the 200-day ($197.92) leaves the 20-day low ($179.92) broken at the open. HOLD SNOW; it must hold above $310 (20-day high) to confirm." },
  { id: "t7", ind: "tech", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Thu Dec 3, 10:00 am ET: Senate Banking hearing \"Protecting America's AI Advantage: Oversight of U.S. Export Controls\", Hart 216, with Jensen Huang as sole witness (CONFIRMED on banking.senate.gov; the Dec 2 edition's room was wrong). His written testimony says he \"did not believe Megaspeed was diverting chips to China\". After the close: DocuSign, UiPath and SentinelOne (all CONFIRMED by company release, calls 5:00 pm ET; implied ±10.1%, ±12.8%, ±12.7%), Samsara (EST.; ±10.9%), Guidewire (±16.1%) [banking.senate.gov; CNBC; Earnings-Watcher]", tickers: "NVDA · SMH · DOCU",
    rec: "WATCH: no lean. NVDA closed $151.72 and traded $150.42 after hours; a close below $149.30 turns it bearish, a close above $156.67 says the hearing was priced." },
  { id: "t8", ind: "tech", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8 AMC: Synopsys FQ4 (EST.: MarketBeat says the date is not company-confirmed; cons. EPS $3.09 on Nasdaq/Zacks vs $4.12 non-GAAP on Finviz; implied ±10.1%; last five reactions +13.4, −8.6, −5.2, +0.3, −35.8). SpaceX's main 180-day lockup, about 797.6M shares, releases after the close, so Dec 9 is the first trading day (EST.; trackers citing the prospectus) [Earnings-Watcher; MarketBeat; Nasdaq API]", tickers: "SNPS · SPCX",
    rec: "WATCH: SNPS history is 3 down / 2 up, short of a lean. New SpaceX supply lands the day of the Fed decision; no position on the date alone." },
  { id: "t9", ind: "tech", dayIdx: 9, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9 AMC: Broadcom FQ4, call 2:00 pm PT (CONFIRMED by company release; cons. EPS $3.45 on Nasdaq/Zacks vs $3.82–3.84 on Finviz; revisions 0 up / 0 down; implied ±9.3%; last five reactions −2.7, −12.6, +4.8, −11.4, +9.4). Mizuho cut its target to $475 from $530 on Dec 2. AVGO closed $340.36, just above its 50-day ($338.29). The same day: FOMC decision, and Huang is invited to a closed House Intelligence hearing [Earnings-Watcher; Nasdaq API; CNBC; Yahoo daily bars]", tickers: "AVGO · NVDA · MRVL",
    rec: "HOLD/WATCH: 3 of the last 5 reactions were down but that is not enough history for a lean, and estimates are flat. A strong AI guide targets the 200-day ($367.24); a miss retests $312." },
  { id: "t10", ind: "tech", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 9 AMC: Adobe FQ4 (EST.; cons. EPS $5.11 on Nasdaq/Zacks vs $6.33 non-GAAP; implied ±10.3% to ±11.1% across two Earnings-Watcher pages; last five reactions +1.4, −6.8, −7.6, +2.1, −0.3). ADBE closed $222.81, under its 50-day ($240.40) and 200-day ($245.12), RSI 39 [Earnings-Watcher; Nasdaq API; Yahoo daily bars]", tickers: "ADBE",
    rec: "WATCH: a downtrend into a print right after Salesforce guided down is a risk, but history is 3 down / 2 up. Bearish below $216.95 (20-day low); use a bear put spread after the report, not before it." },
  { id: "t11", ind: "tech", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11 after the close: Nasdaq-100 annual reconstitution announcement, effective Dec 18 (EST.: Reuters citing JPMorgan, which expects Anthropic added and CoreWeave removed; no Nasdaq notice found). Anthropic (ANT) closed $111.78 on Dec 2 [Reuters/JPMorgan; Nasdaq historical API]", tickers: "QQQ · ANT · CRWV",
    rec: "WATCH: expected adds are usually bought before the announcement, not after; avoid named deletion candidates until the list is out." },
  { id: "t12", ind: "tech", dayIdx: 14, future: true, impact: 3, dir: "MIXED",
    headline: "Mon Dec 14 AMC: Oracle FQ2 (EST.: still no Oracle release; Dec 14 on Nasdaq/Zacks, Earnings Whispers and TipRanks, Dec 9 or 10 on other calendars). Cons. EPS $1.56 (Nasdaq/Zacks), revisions 0 up / 0 down; implied ±16.1%; last five reactions −1.7, −8.5, +9.2, −10.8, +35.9. ORCL closed $107.19 (−1.87%), 15.5% under its 50-day. Snowflake said it is coming to Oracle's cloud [Nasdaq API; Earnings-Watcher; CNBC]", tickers: "ORCL",
    rec: "SELL rallies: bearish while under $130, with no formal lean (3 down / 2 up, flat revisions). A bear put spread expiring after the report fits an IV rank of 70; see the ORCL play." },
  { id: "t13", ind: "tech", dayIdx: 17, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Micron FQ1, call 4:30 pm ET (company-confirmed Nov 19 per a secondary source; cons. EPS $37.95 on Nasdaq/Zacks; implied ±14.5%; last five reactions +3.0, +15.7, −3.8, +10.2, −2.8). Accenture reports BMO (EST.; EPS $3.91; ±10.3%). Commerce Secretary Lutnick testifies publicly at Senate Banking on export controls (per CNBC). Quad witching follows on Fri Dec 18 [Earnings-Watcher; Nasdaq API; CNBC]", tickers: "MU · ACN · SMH",
    rec: "WATCH: MU is 17% under its 50-day ($868.58) after a 14% weekly bounce; 3 up / 2 down is no lean. The report sets the tone for memory into year-end." },
  { id: "e1", ind: "energy", dayIdx: 0, future: false, impact: 2, dir: "MIXED",
    headline: "Mon Nov 30: first session after OPEC+'s Nov 29 meeting, now verified from post-meeting coverage: the 2027 output decision was deferred to the next ministerial on June 6, 2027 and capacity baselines were endorsed (the Dec 2 edition's \"targets kept through Q1 2027\" was wrong). WTI −0.82% to $82.40; XLE +0.89% to $62.22 [OGJ; Argus; AP; Yahoo daily bars]", tickers: "USO · XLE · XOM",
    rec: "HOLD: with no supply decision until June, crude trades Gulf security headlines, as Tuesday showed." },
  { id: "e2", ind: "energy", dayIdx: 1, future: false, impact: 3, dir: "BULLISH",
    headline: "Tue Dec 1: WTI January +4.87% to $86.41 on reported tanker mine strikes near Hormuz and missile intercepts over Saudi Arabia (per the Dec 2 edition's sources; price re-verified). USO +4.42% to $143.55, XLE +1.40% to $63.09, Exxon only +0.38% to $162.11 [Yahoo daily bars]", tickers: "USO · XLE · XOM",
    rec: "HOLD energy as a hedge: equities lagged crude, which leaves catch-up room if oil holds $85. See the XOM play." },
  { id: "e3", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Wed Dec 2: WTI January settled $86.99 (+0.67%) and Brent February $95.33 (+0.6%; one secondary source has $87.93 and $96.19). EIA week to Nov 27: crude +3.288M bbl vs −0.4M expected, the largest build in nearly two months; gasoline +1.138M vs +2.3M; distillate +1.193M vs +1.9M; Cushing −0.59M. XLE +0.87% to $63.64, Exxon +0.59% to $163.06, USO +1.33% to $145.46. Natural gas $3.55 [Yahoo daily bars; AP; Trading Economics]", tickers: "USO · XLE · XOM",
    rec: "HOLD: crude shrugged off a bearish inventory print, which says the risk premium, not the balance, is in charge. XLE needs a close above its 50-day ($64.38) to confirm." },
  { id: "e4", ind: "energy", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Thu Dec 3, overnight: Iran's armed forces chief threatened to destroy regional energy infrastructure if Iran's is hit; the NYT calls the fighting the most intense since summer, with at least 15 commercial vessels attacked in the second half of November; President Trump said he is no longer seeking a deal. WTI $86.83 (−0.2%) and Brent February $94.95 (−0.4%) early. Note: Yahoo's BZ=F shows −3% only because it rolled to the March contract [CNBC; NYT via CNBC; Yahoo]", tickers: "USO · XLE · XOM",
    rec: "WATCH: escalation headlines with flat crude means a lot is priced. ING expects a sizable 2027 surplus; a de-escalation headline is the main risk to energy longs." },
  { id: "e5", ind: "energy", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8: EIA Short-Term Energy Outlook (CONFIRMED on eia.gov). EIA weekly petroleum reports follow on Wed Dec 9 and Wed Dec 16 at 10:30 am ET [eia.gov]", tickers: "USO · XLE · XOM",
    rec: "WATCH whether the price deck is raised after the Hormuz incidents; a higher 2027 Brent path would help XLE reclaim its 50-day." },
  { id: "e6", ind: "energy", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: IEA Oil Market Report (CONFIRMED on iea.org). OPEC's monthly report is expected around Mon Dec 14 (UNVERIFIED: no opec.org date found). No OPEC+ meeting falls in the window [iea.org]", tickers: "USO · XLE",
    rec: "WATCH the 2027 balance: the IEA's surplus estimate is the counterweight to the Gulf risk premium." },
  { id: "h1", ind: "health", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 1: managed care sold off on a CMS memo (dated Nov 25, reported Dec 1) warning Medicare Advantage insurers that winning star-rating lawsuits could lower bonus payments on other plans. UnitedHealth closed $350.60, Elevance $376.65, Centene $63.83; XLV −1.37% to $180.79 [inkl; Medical Daily; Nasdaq historical API]", tickers: "UNH · ELV · CNC",
    rec: "HOLD/WATCH: the whole move was retraced on Wednesday (next entry), so the bearish trigger for UNH stays at $341.88, not here." },
  { id: "h2", ind: "health", dayIdx: 2, future: false, impact: 3, dir: "BULLISH",
    headline: "Wed Dec 2: rotation into healthcare with no single catalyst. XLV +1.69% to $183.84 (best sector), XBI +2.45% to $164.29, IBB an all-time intraday high. Amgen +3.38% to $482.40 (a 52-week closing high), Vertex +3.88%, Moderna +5.93%, Lilly +2.44% to $1,410.55 (a reported guidance raise is UNVERIFIED). Managed care rebounded: Humana +5.25% to $432.21, CVS +3.95%, UnitedHealth +2.47% to $359.25. Summit +17.9% to $27.69 on a Wolfe upgrade; Merck KGaA closed its $11.3B Bio-Techne purchase [Yahoo daily bars; CNBC; GuruFocus]", tickers: "XLV · XBI · LLY",
    rec: "BUY/HOLD the sector on strength: XLV is 3.0% above its 50-day and XBI 7.5% above. No options play: XBI, XLV, LLY, AMGN and CVS quotes were 10–60% wide at the close and failed the liquidity gate, so use shares or the ETFs." },
  { id: "h3", ind: "health", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Thu Dec 3 AMC: Cooper FQ4, release 4:15 pm and call 5:00 pm ET (CONFIRMED by its Nov 5 release; cons. EPS $1.07; closed $59.54) and Veeva FQ3 (date per TipRanks; cons. EPS $1.68 on Nasdaq vs $2.34 adjusted; implied ±10.7%; closed $272.20) [Cooper release; TipRanks; Earnings-Watcher]", tickers: "VEEV · COO",
    rec: "WATCH: no lean on either print; software reactions this week have turned on guidance, which is the Veeva risk." },
  { id: "h4", ind: "health", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7, 9:00 am–1:00 pm ET: Eli Lilly Innovation Day, webcast (CONFIRMED by Lilly's Nov 23 release; new to this calendar). ASH late-breaking abstracts are also released (Dec 7 on hematology.org; another note says Dec 9) [investor.lilly.com; hematology.org]", tickers: "LLY · XBI",
    rec: "WATCH: pipeline days rarely move a $1,400 stock by themselves, but LLY is 8.5% above its 50-day ($1,300.64) with IV rank 25; support $1,333 (20-day low)." },
  { id: "h5", ind: "health", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 9, 9:30 am CT: San Antonio Breast Cancer Symposium General Session 1 (pembrolizumab in residual triple-negative disease; sacituzumab tirumotecan OptiTROP-Breast03). The meeting runs Dec 8–11; the Dec 11 session line-up was not re-verified this run, and Alvotech's AVT16 FDA date remains UNVERIFIED [sabcs.org programme via search]", tickers: "MRK · AZN · XBI",
    rec: "WATCH: readouts matter for the breast-cancer franchises; a single session rarely moves a large cap." },
  { id: "h6", ind: "health", dayIdx: 12, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12: FDA target date for Vanda's imsidolimab (aggregator-listed; company release not re-fetched; VNDA $4.45; a Saturday, so action could come Friday). ASH annual meeting opens in New Orleans, Dec 12–15 [FDA calendar aggregators; hematology.org]", tickers: "VNDA · XBI",
    rec: "WATCH: a single-outcome FDA binary with no sourced signal; size any position for a total loss on a rejection." },
  { id: "h7", ind: "health", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15: ASH late-breaking abstracts session, the meeting's main data day [hematology.org]", tickers: "XBI · JNJ · BMY",
    rec: "WATCH: myeloma and lymphoma late-breakers are the read for large-cap haematology franchises; no position on the date alone." },
  { id: "h8", ind: "health", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: FDA target date for Corcept's relacorilant (aggregators and Finexus; not company-verified this run). CORT rose 5.9% to $73.60 on Dec 2; a headline cites $82M of insider sales. Further FDA dates fall just outside the window (Dec 18–23, including Gilead's anito-cel on Dec 23) [FDA calendar aggregators; Finexus; Yahoo]", tickers: "CORT · XBI",
    rec: "WATCH: a binary after a run-up; no lean (single-outcome events are capped at low confidence and nothing sourced splits it)." },
  { id: "f1", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Tue Dec 1: hot 10:00 am data (October JOLTS 7.739M vs ~7.45M expected; ISM manufacturing 55.4, per the Dec 2 edition) pushed the 10-year above 5% (Yahoo ^TNX 5.05%); TLT −2.00% to $79.88, below its 50-day. Late in the day Berkshire Hathaway announced Warren Buffett's death at 96; BRK-B closed +0.39% at $575.96 on Wednesday [Yahoo daily bars; berkshirehathaway.com]", tickers: "TLT · IEF · BRK-B",
    rec: "SELL rallies in long bonds while the 10-year holds above 5%; see the TLT play. Friday's payrolls is the risk to that view." },
  { id: "f2", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "MIXED",
    headline: "Wed Dec 2 close: S&P 500 −0.04% to 7,401.26; Dow +0.63% to 51,257.32, a seventh straight gain; Russell 2000 +0.55% to 2,781.24; advancers 312 vs 170 decliners in the S&P. Best sectors XLV +1.69%, XLU +1.39%, XLP +1.27%; worst XLK −0.89%. VIX 18.38, below VIX3M (20.25). KRE −0.64% to $68.45, a fourth straight decline, while XLF rose 0.65% to $57.21 [Yahoo daily bars; CNBC; AP]", tickers: "SPY · IWM · KRE",
    rec: "HOLD: the S&P is 0.5% above its 200-day (7,362) and 2.3% under its 50-day (7,575): a range, not a trend. Add above SPY $755 (50-day); hedge below $734 (200-day)." },
  { id: "f3", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Wed Dec 2, 8:15 am ET: ADP November employment +76k (consensus 75k per Dow Jones, 80k per Trading Economics); October revised to 67k from 86k; manufacturing −5k. The 10-year still rose to 5.076% and the 2-year was about 4.86% late; TLT −0.10% to $79.80. Dollar index 104.84, then 105.03 early Dec 3, a new high for the year; USD/JPY 160.83. Fed speakers are in blackout [Trading Economics; CNBC; Yahoo; investingLive]", tickers: "TLT · UUP · SPY",
    rec: "WATCH: yields rose on a soft private-payrolls number, which says supply and the Fed matter more than one data point. TLT stays bearish below $81.50." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Wed Dec 2: Bank of Montreal Q4 adjusted EPS C$3.74 vs about C$3.72–3.73, revenue C$9.68B vs C$9.81B (miss), provisions C$718M vs C$745M; NYSE shares +4.13% to $162.81. Scotiabank adjusted EPS C$2.16, in line; shares −0.06% to $84.16. JPMorgan +0.31% to $325.10 [BNN Bloomberg; scotiabank.investorroom.com; Yahoo daily bars]", tickers: "BMO · BNS · JPM",
    rec: "HOLD: lower provisions are being rewarded. Royal Bank, TD and CIBC report this morning." },
  { id: "f5", ind: "finance", dayIdx: 3, future: false, impact: 3, dir: "BEARISH",
    headline: "TODAY Thu Dec 3, overnight: Bitcoin fell to about $56,500 by 2:00 am ET, −4.3% from $59,095 at Wednesday's 4:00 pm ET stock close and below every daily close of the past year on Yahoo. Cited causes: Fed-hike bets with a strong dollar, $314M of spot-ETF outflows, about $389M of liquidations in one hour, and post-quantum security warnings. November was about −25%. IBIT closed $33.72 (−1.37%), 21.5% under its 50-day, RSI 31 [Yahoo; Trading Economics; CoinGlass via TokenPost; Investing.com]", tickers: "IBIT · COIN · MSTR",
    rec: "SELL rallies / AVOID longs: IBIT is set to open near $32.3 (ESTIMATE), under its 52-week low close ($32.92). Oversold bounces are sharp, so use defined-risk structures only; see the IBIT play." },
  { id: "f6", ind: "finance", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Thu Dec 3: jobless claims 8:30 am ET (cons. 195–196k vs 189k), ISM services 10:00 (prior 54.5; consensus n/a this run), factory orders 10:00 (+0.4% vs +1.8%). Treasury announces 3-, 10- and 30-year auction sizes (CONFIRMED via TreasuryDirect). Royal Bank, TD and CIBC report before the open (Nasdaq USD consensus $2.94, $1.76, $1.73). Early futures: S&P −0.06%, Nasdaq-100 +0.46%, Dow −0.51% [Trading Economics; CNBC; TreasuryDirect; Nasdaq API; Yahoo]", tickers: "TLT · SPY · RY",
    rec: "WATCH ISM services prices and the auction sizes; both feed the supply-and-inflation case against long bonds." },
  { id: "f7", ind: "finance", dayIdx: 4, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Dec 4, 8:30 am ET: November jobs report (CONFIRMED on bls.gov). Consensus payrolls +90k vs +165k prior (forecasts range from 60k at TD to 125k at RSM and Pantheon), unemployment 4.1%, hourly earnings +0.3% vs +0.4%. UMich preliminary sentiment 10:00 (53.0 vs 51.5). S&P quarterly rebalance announcement expected after the close, effective Dec 21 (EST.; no S&P notice yet). On 10 jobs days in 2026, SPY rose 5 times and TLT 4 [BLS; Trading Economics; FactSet via search; Yahoo daily bars]", tickers: "TLT · SPY · IWM",
    rec: "WATCH: ADP (+76k) sits a little under the +90k consensus but is too noisy to count as a signal, and history shows no edge, so no lean. A weak print squeezes TLT toward $81.50; a strong one targets $78." },
  { id: "f8", ind: "finance", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7 – Tue Dec 8: 3-year note auction Monday and 10-year reopening Tuesday (both CONFIRMED on Treasury's schedule); trade balance Tue 8:30 am ET (CONFIRMED on bea.gov). Goldman Sachs US Financial Services Conference, Dec 7–9: Galaxy Mon 3:00 pm, Goldman's CFO Tue about 10:00 am, BlackRock's CFO Tue 2:20 pm, US Bancorp Wed 9:20 am, Blackstone's Gray Wed 12:20 pm (JPMorgan's slot was not re-verified) [TreasuryDirect; bea.gov; company releases via search]", tickers: "TLT · XLF · GS",
    rec: "WATCH the auction tails ahead of the Fed, and mid-quarter comments on trading and credit; GS ($846.95) is 4.4% under its 50-day." },
  { id: "f9", ind: "finance", dayIdx: 9, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9: FOMC decision with projections (meeting dates CONFIRMED on federalreserve.gov; the 2:00 pm statement and 2:30 pm press conference times are ESTIMATED, as no link is posted yet). Pricing as quoted Dec 2: a 25 bp hike about 88–92%, the rest on 50 bp (8.5–12% by source; the live CME page was not retrieved). January pricing conflicts across sources (68% to 100% for a further hike) [Federal Reserve; Trading Economics; CNBC; investingLive]", tickers: "TLT · SPY · KRE",
    rec: "WATCH the dots and any 50 bp dissent: a path of two or more further 2027 hikes hurts TLT and small caps; a one-and-done tone squeezes both. No lean: the hike is priced and nothing sourced splits the outcome." },
  { id: "f10", ind: "finance", dayIdx: 10, future: true, impact: 3, dir: "BULLISH", conf: 1, basis: "Cleveland Fed nowcast headline CPI −0.06% m/m vs the +0.1% forecast on Trading Economics (core in line at ~0.2%), a soft headline surprise → TLT up [clevelandfed.org, Dec 2; Trading Economics]. History gives no edge (TLT up on 5 of 11 CPI days in 2026)",
    headline: "Thu Dec 10, 8:30 am ET: November CPI (CONFIRMED on bls.gov; no Street consensus found). Cleveland Fed nowcast, updated Dec 2: headline −0.06% m/m and 3.73% y/y, core +0.21% m/m and 2.87% y/y. Trading Economics shows +0.1% headline and +0.2% core against priors of +0.4% and +0.3%. Also the 30-year bond reopening (CONFIRMED). On 11 CPI days in 2026, TLT rose 5 times and SPY 4 [BLS; Cleveland Fed; Trading Economics; TreasuryDirect; Yahoo daily bars]", tickers: "TLT · SPY · QQQ",
    rec: "WATCH: a soft headline is the main risk to the bearish TLT play and the reason its stop is tight ($81.50). The nowcast predates part of December's oil jump, and core is in line, so the lean is low confidence." },
  { id: "f11", ind: "finance", dayIdx: 11, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 11: federal funding lapses at the end of the day (per shutdown trackers; one says 12:01 am). No stopgap text yet; reports describe movement toward one but a fight over military and Iran-war spending. The Russell reconstitution takes effect after the close (LSEG release, Nov 13) [governmentshutdowntracker; Yahoo; LSEG via search]", tickers: "SPY · IWM",
    rec: "HOLD: a lapse matters more for delayed data than for prices; watch IWM around the index rebalance flows." },
  { id: "f12", ind: "finance", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: November PPI (date per Trading Economics; bls.gov not re-fetched this run; prior 6.5% y/y) [Trading Economics]", tickers: "TLT · SPY",
    rec: "WATCH PPI as the follow-through to CPI, especially energy pass-through after the December oil spike." },
  { id: "f13", ind: "finance", dayIdx: 16, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16: November retail sales 8:30 am ET (prior +0.2%) and industrial production 9:15 (prior −0.4%); dates per Trading Economics, agency pages not re-fetched this run. Lennar's FQ4 date conflicts across calendars (Dec 14, 15 or 16; cons. EPS $1.44, revisions 0 up / 1 down) [Trading Economics; Earnings Whispers; Nasdaq API]", tickers: "XRT · SPY · LEN",
    rec: "WATCH retail sales against strong online holiday tallies and weak department-store guidance; a miss would say demand was pulled forward by promotions." },
  { id: "f14", ind: "finance", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: ECB and Bank of England decisions (dates and odds from aggregators, UNVERIFIED against the official calendars: an ECB hike priced about 92–96%, a BoE hike about 85%); the Bank of Japan follows Dec 18. No US PCE or GDP release falls in the window (both Dec 23, CONFIRMED on bea.gov) [aggregator calendars; bea.gov]", tickers: "FXE · EWU · TLT",
    rec: "WATCH: a run of G7 hikes in one week keeps global long yields under pressure; the dollar (105.03) is already at its high for the year." },
  { id: "c1", ind: "consumer", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 1: Adobe's Cyber Monday tally was $15.6B online (+9.5%); Black Friday online was $13.1B (+11.1%) and in-store +3.8% (Mastercard). Analysts flag Five Below, TJX, Ross and Ulta as winners, Nike and Lululemon as laggards (Lululemon markdowns of 20–60%). Tesla +2.59% to $424.46 on SpaceX merger talk [CNBC; Adobe; Mastercard; Yahoo daily bars]", tickers: "AMZN · TJX · TSLA",
    rec: "BUY/HOLD the online winners: the tallies beat forecasts on both big days. See the AMZN play." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 2: Macy's −15.38% to $20.97 despite a Q3 beat (adj. EPS −$0.06 vs −$0.17; revenue $4.70B vs $4.69B; comps +1%): full-year guidance (sales $21.725–21.825B, EPS $2.20–2.35) sits below the Street at the midpoint. Signet −2.01% to $105.80 (same-store sales −2.2%, sales guide cut). American Eagle fell 10.28% after hours to $18.85 on a revenue miss ($1.43B vs ~$1.452B). XRT −0.60% to $88.02 [CNBC; Finviz; Yahoo daily bars]", tickers: "M · AEO · SIG",
    rec: "SELL / AVOID store-based apparel: beats are not enough when the holiday-quarter guide is light. M is bearish below $20.93 (20-day low); its options are too thin for a spread here." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 2 AMC: Five Below Q3 sales $1.30B (+25.4%) vs ~$1.244B, comps +15.9%, adj. EPS $1.55 vs a $1.08–1.18 guide; full-year sales guide raised to $5.76–5.80B (the EPS guide conflicts by source). Shares $221.00 after hours, +6.63%, after closing −2.80% at $207.26. Also Wednesday: Target +2.91% to $176.26, a 52-week closing high, despite Roth's cut to Sell; Dollar Tree +3.58% [company 8-K via search; GuruFocus; Finviz; Yahoo daily bars]", tickers: "FIVE · TGT · DLTR",
    rec: "BUY on confirmation: value retail is where the holiday strength is. FIVE must reclaim its 200-day ($221.88) and 50-day ($227.33); TGT holds its breakout above $171." },
  { id: "c4", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 2: Ford −6.90% to $11.47 on a recall of more than 700,000 vehicles after two carbon-monoxide deaths and November US sales of 150,255 (−8.9%; EVs −72.5%). GM −4.39% to $81.86 (a CFO warning of a $2B 2027 cost headwind is aggregator-only, UNVERIFIED). November SAAR n/a (Cox forecast 15.8M). The House votes Mon Dec 7 on barring Chinese vehicles from the US market [WSJ headline; CNBC; Yahoo daily bars]", tickers: "F · GM",
    rec: "AVOID / SELL rallies in F below $12.30; the Dec 7 House vote is a possible relief headline for both." },
  { id: "c5", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Thu Dec 3 BMO: Dollar General Q3 (CONFIRMED by its earlier release; cons. EPS $1.40–1.42; revisions 2 up / 0 down; implied ±8.6%; last five reactions +2.5, −3.3, −6.1, +14.0, +0.5; $136.00 after hours vs a $133.32 close). Kroger Q3, call 8:00 am ET (CONFIRMED on Kroger IR; EPS $1.17; ±5.4%) and PVH, call 8:00 am ET (CONFIRMED; EPS $2.60; revisions 0 up / 1 down; ±12.2%). Hormel, Brown-Forman and Victoria's Secret are calendar-listed [Earnings-Watcher; Nasdaq API; Finviz; company releases]", tickers: "DG · KR · PVH",
    rec: "WATCH: yesterday's edition leaned bullish on DG, and Five Below's blow-out comps support that read; buy above $139.30, wrong below $130. Shares only: DG options failed the liquidity gate." },
  { id: "c6", ind: "consumer", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Thu Dec 3, 3:00 pm CT: Tesla annual shareholder meeting, Giga Texas (CONFIRMED per the proxy via secondaries): three directors, say-on-pay and the auditor; no merger vote. No SpaceX deal has been announced; special committees are still negotiating with timing \"by year-end or soon after\" (WSJ via secondaries); BofA sees about a 20% premium. ISS and Glass Lewis oppose Chair Denholm's re-election. TSLA closed $424.59 (+0.03%), $423.00 after hours [Electrek; WSJ via secondaries; Yahoo]", tickers: "TSLA · SPCX",
    rec: "WATCH: the stock is +10.4% in five sessions and 11.5% above its 50-day ($380.73) into a meeting with no deal on the agenda, so no lean. Support $400; any trade is a small defined-risk spread." },
  { id: "c7", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Thu Dec 3 AMC: Ulta Beauty Q3 (date per calendars and HeyGoTrade; cons. EPS now $5.71; revisions 6 up / 0 down; implied ±7.7%; last five reactions −4.2, −4.8, −14.2, +12.7, −7.1). ULTA closed $649.18 [Nasdaq API; Earnings-Watcher; Yahoo daily bars]", tickers: "ULTA",
    rec: "WATCH: rising estimates against a sell-the-news history (4 of the last 5 down) is a real conflict; no position into the print." },
  { id: "c8", ind: "consumer", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 7 AMC: Toll Brothers FQ4 (EST.: Nasdaq \"expected\" and Earnings Whispers; cons. EPS $4.88; revisions 0 up / 2 down; implied move n/a). TOL closed $145.46 (−1.32%). The House votes the same day on barring Chinese vehicles from the US market (per CNBC) [Nasdaq API; Earnings Whispers; CNBC]", tickers: "TOL · ITB · GM",
    rec: "WATCH: with the 10-year above 5%, order and incentive commentary matters more than the quarter; estimates are drifting down but one signal on thin history is not a lean worth trading." },
  { id: "c9", ind: "consumer", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8 BMO: AutoZone FQ1 (EST.; cons. EPS $36.04; revisions 1 up / 0 down; implied ±6.7%; last five reactions +3.3, −9.0, −6.3, −7.2, 0.0). Also Ollie's ($0.77) and Academy ($1.21) before the open and Casey's after it ($5.80; revisions 0 up / 3 down; ±9.2%). GameStop's date is UNVERIFIED (Dec 7 or 8) [Nasdaq API; Earnings-Watcher]", tickers: "AZO · CASY · OLLI",
    rec: "WATCH: AZO's reactions lean down but estimates are edging up, so no lean; its share price is too high for $1,500 defined-risk structures." },
  { id: "c10", ind: "consumer", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 8 AMC: Lululemon Q3 (EST. this run; cons. EPS $0.98; revisions 2 up / 1 down; implied ±11.3%; last five reactions −17.4, −8.6, +3.8, +9.6, −18.6). Holiday checks flag markdowns of 20–60%. LULU closed $103.91, 17.2% under its 200-day ($125.53) [Nasdaq API; Earnings-Watcher; CNBC; Yahoo daily bars]", tickers: "LULU",
    rec: "WATCH: the Dec 2 edition leaned bearish; with revisions now slightly positive against the promotional read-through the signals disagree, so the lean is withdrawn. Bearish below $100 (20-day low)." },
  { id: "c11", ind: "consumer", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 10 AMC: Costco FQ1 (EST.; cons. EPS $4.89; revisions 1 up / 0 down; implied ±4.2%; last five reactions +2.9, −3.9, +1.6, 0.0, −2.9). Ciena reports that morning (EST.; EPS $1.77; ±17.0%); Chewy and Campbell's report Wed Dec 9 BMO (EST.). COST closed $1,090.29, 7.6% above its 50-day [Nasdaq API; Earnings-Watcher; Yahoo daily bars]", tickers: "COST · CIEN · CHWY",
    rec: "HOLD: no lean; COST is extended, so a merely in-line quarter may not be enough." },
  { id: "c12", ind: "consumer", dayIdx: 17, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: Nike FQ2 after the close (EST.; cons. EPS $0.34; implied ±9.6%); General Mills ($0.96; ±7.7%) and CarMax before the open (EST.). NKE closed $35.46, 17.9% under its 200-day. Darden and Carnival (Dec 18) fall just outside the window [Nasdaq API; Earnings-Watcher; Yahoo daily bars]", tickers: "NKE · GIS · KMX",
    rec: "WATCH: Nike was named a holiday laggard; bearish below $32.89 (20-day low), but there is no sourced lean yet." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "ORCL", name: "Oracle", rank: 1, spot: "$107.19 (Wed Dec 2 close, −1.87%; after-hours $106.20 at 8:00 pm ET, −0.9%; pre-mkt n/a at ~2 am ET) [Yahoo / Nasdaq API, which shows $107.18]", sentiment: "Bearish",
    catalyst: "FQ2 earnings Mon Dec 14 AMC (EST.: Nasdaq/Zacks, Earnings Whispers and TipRanks; other calendars Dec 9 or 10; no company release found) · cons. EPS $1.56 (Nasdaq/Zacks; 0 up / 0 down) / rev n/a this run · Broadcom Dec 9 AMC read-through on AI capex · jobs Dec 4, FOMC Dec 9, CPI Dec 10 (CONFIRMED) · ex-dividend date n/a (not returned by Nasdaq; check before holding a short call that goes in the money)",
    iv: "IV ~71% (Jan 15 expiry; 140C 69.3%, 90P 75.1%) · IVR 70, IV percentile 93 · earnings before expiry: implied move ±16.1% vs last five reactions −1.7, −8.5, +9.2, −10.8, +35.9 (avg absolute ±13.2%) · 1σ to Jan 15 ±$26.4 (±24.7%)", liq: "A — 20d avg ~300k contracts/day (Wed 218k, P/C 0.93), 20d avg ~34.5M shares/day; OI 19,627 / 27,503 on the Jan 140C/150C, 14,933 / 14,625 on the Jan 110P/90P, 16,840 / 4,994 on the Jan 100P/85P; legs 3–9% wide [Nasdaq option chain, Dec 2 close; OptionCharts]",
    thesis: "CARRIED and re-struck (then $109.23, now $107.19, −1.9%: working). Oracle fell again on a day healthcare and the Dow rose, and sits 15.5% under its 50-day ($126.87) and 29% under its 200-day ($151.47), −10.1% on the month, RSI 41, with lower highs since $130.77. Salesforce guiding down and MongoDB's −19% show software and cloud guides are being punished into Oracle's own report, where capex funding is the question. Risk: options already price ±16.1% against a ±13% average, one of the last five reactions was +35.9%, estimates are flat rather than falling, Snowflake just chose Oracle's cloud, and the earnings date is unconfirmed. With IV rank at 70 every tier is a spread. Invalid on a close above $130 (the 20-day high, $130.77, and above the 50-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $140C / buy $150C (mids 2.05 − 1.245) · Jan 15 '27 · credit $0.80 · capital ~$920 · max profit ~$80 · BE $140.80 · R:R 1:0.09 · POP ~83% · exit +50% (buy back ~$0.40) / stop on a close above $130; close by Jan 8 (7 days to expiry) — income tier: short strike at ~1.24σ (Δ +0.17), 31% above spot and well outside the ±16.1% implied earnings move; it holds through the estimated Dec 14 report, where a gap up is the risk" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $110P / sell $90P (mids 11.90 − 3.70) · Jan 15 '27 · debit $8.20 · capital ~$820 · max profit ~$1,180 · BE $101.80 · R:R 1:1.44 · POP ~46% · exit +75–100% (~$14.35–16.40) / stop −50% (~$4.10) or a close above $130 — near-the-money long (Δ −0.48), short leg at ~0.65σ, below the 20-day low ($99.34); expires a month after the estimated report" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $100P / sell $85P (mids 7.05 − 2.62) · Jan 15 '27 · debit $4.43 · capital ~$443 · max profit ~$1,057 · BE $95.57 · R:R 1:2.39 · POP ~36% · exit +75–100% (~$7.75–8.86) / stop −50% (~$2.21) or a close above $130 — OTM long (Δ −0.34) that pays on a break of the $99.34 low; a spread, not a long put, because IV rank is 70 and earnings IV will be crushed" },
    ] },
  { ticker: "AMZN", name: "Amazon", rank: 2, spot: "$262.47 (Wed Dec 2 close, −0.00%; after-hours $261.50 at 8:00 pm ET, −0.4%; pre-mkt n/a at ~2 am ET, Nasdaq-100 futures +0.46%) [Yahoo / Nasdaq API]", sentiment: "Bullish",
    catalyst: "AWS re:Invent runs through Dec 4 (developer keynote Dec 2) · holiday tallies: Cyber Monday $15.6B (+9.5%), Black Friday online $13.1B (+11.1%) · $13B convertible closes Dec 4 (per the Dec 2 edition) · RBC reiterated Outperform, target $330 (Dec 2) · jobs Dec 4, FOMC Dec 9, CPI Dec 10 (CONFIRMED), retail sales Dec 16 · no dividend · next earnings date n/a (Zacks has none), so none before Jan 15 is assumed, not confirmed",
    iv: "IV ~33.5% (Jan 15 expiry; 230P 37.1%, 285C 31.8%) · IVR 38, IV percentile 52 · no earnings before expiry (date n/a); implied move n/a · 1σ to Jan 15 ±$30.5 (±11.6%)", liq: "A — 20d avg ~775k contracts/day (Wed 440k, P/C 0.51), 20d avg ~50.4M shares/day; OI 14,920 / 24,544 on the Jan 230P/220P, 14,404 / 20,264 on the Jan 265C/285C, 71,231 / 15,324 on the Jan 275C/295C; legs 1–10% wide (the 230P was quoted locked, 2.34 bid / 2.30 ask, so its mid is approximate) [Nasdaq option chain, Dec 2 close; OptionCharts]",
    thesis: "CARRIED and re-struck (then $262.48, now $262.47, flat: holding). Amazon was unchanged on a day the Nasdaq-100 fell 0.57%, stays above its 50-day ($255.51) and 200-day ($246.95), RSI 54, and is +6.9% on the month while the index is −2.2%. Online holiday tallies beat forecasts on both big days, quarter estimates are 1 up / 0 down and options flow is call-heavy (P/C 0.51). Risk: two flat sessions under the $262–275 November ceiling (20-day high $275.34) is stalling, not strength; the $13B convertible adds hedging supply; and a hot payrolls or hawkish Fed hits long-duration growth first. Invalid on a close below $246 (the 200-day). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $230P / buy $220P (mids 2.32 − 1.345) · Jan 15 '27 · credit $0.97 · capital ~$903 · max profit ~$97 · BE $229.03 · R:R 1:0.11 · POP ~87% · exit +50% (buy back ~$0.48) / stop on a close below $246; close by Jan 8 (7 days to expiry) — income tier: short strike at ~1.06σ (Δ −0.13), below the 20-day low ($235.96) and the 200-day; close early if an earnings date before Jan 15 is announced" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $265C / sell $285C (mids 11.475 − 4.275) · Jan 15 '27 · debit $7.20 · capital ~$720 · max profit ~$1,280 · BE $272.20 · R:R 1:1.78 · POP ~37% · exit +75–100% (~$12.60–14.40) / stop −50% (~$3.60) or a close below $246 — near-the-money long (Δ +0.51), short leg at ~0.74σ, above the 20-day high ($275.34) and the 52-week high close ($284.02); spans payrolls, the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $275C / sell $295C (mids 7.275 − 2.365) · Jan 15 '27 · debit $4.91 · capital ~$491 · max profit ~$1,509 · BE $279.91 · R:R 1:3.07 · POP ~28% · exit +75–100% (~$8.59–9.82) / stop −50% (~$2.46) or a close below $246 — OTM long (Δ +0.38) at the 20-day high; a spread, not a long call, because the January 275 strike carries the most open interest (71,231) and IV rank is 38" },
    ] },
  { ticker: "IBIT", name: "iShares Bitcoin Trust ETF", rank: 3, spot: "$33.72 (Wed Dec 2 close, −1.37%; after-hours $33.48 at 7:58 pm ET; pre-mkt n/a at ~2 am ET — implied open ~$32.27, −4.3%, ESTIMATE from Bitcoin $56,550 at 2:00 am ET vs $59,095 at the 4:00 pm close) [Yahoo / Nasdaq API]", sentiment: "Bearish",
    catalyst: "Bitcoin broke to a new low for the year overnight (~$56,500) · jobs Fri Dec 4, FOMC Wed Dec 9 (a 25 bp hike ~88–92% priced), CPI Thu Dec 10 (CONFIRMED) · dollar index 105.03, a high for the year · $314M of spot-ETF outflows cited · no earnings, no dividend (ETF)",
    iv: "IV ~47% (Jan 15 expiry; 38C 44.8%, 32P 49.6%, 27P 59.7%) · IVR 30, IV percentile 79 · no earnings (ETF); implied move n/a · 1σ to Jan 15 ±$5.27 (±16.3%) from the estimated $32.27", liq: "A — 20d avg ~795k contracts/day (Wed 367k, P/C 1.32), 20d avg ~57.1M shares/day; OI 13,356 / 9,303 on the Jan 38C/43C, 34,863 / 158,756 on the Jan 32P/27P, 46,114 on the Jan 30P; legs 3–9% wide, ≤$0.05 [Nasdaq option chain, Dec 2 close; OptionCharts]",
    thesis: "NEW. Bitcoin lost its November floor overnight, falling 4.3% after the stock close to about $56,500, below every daily close of the past year; IBIT ($33.72) was already 21.5% under its 50-day ($42.95) and 17.1% under its 200-day ($40.70), −22.2% on the month, and should open under its 52-week low close ($32.92). The drivers are macro and still in place: a Fed hike on Dec 9, the dollar at a high for the year and the 10-year above 5%, with ETF outflows and forced liquidations adding supply. Risk: RSI was 31 before the latest drop, so a sharp oversold bounce is likely at some point, and a soft payrolls or CPI would help every rate-sensitive asset; the premiums below are re-estimated for a $32.27 open and must be re-priced live. Invalid on a close above $36 (above Tuesday's $34.19 rebound close). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $38C / buy $43C (ESTIMATE at $32.27: 0.44 − 0.12; Dec 2 close mids 0.745 − 0.22) · Jan 15 '27 · credit $0.32 · capital ~$468 · max profit ~$32 · BE $38.32 · R:R 1:0.07 · POP ~83% · exit +50% (buy back ~$0.16) / stop on a close above $36; close by Jan 8 (7 days to expiry) — income tier: short strike at ~1.09σ (Δ +0.17 est.), 18% above the estimated open; sells a rally rather than chasing the drop. If it fills nearer the close-based credit of $0.53, capital is ~$447" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $32P / sell $27P (ESTIMATE at $32.27: 1.99 − 0.63; Dec 2 close mids 1.435 − 0.43) · Jan 15 '27 · debit $1.36 · capital ~$136 · max profit ~$364 · BE $30.64 · R:R 1:2.68 · POP ~40% · exit +75–100% (~$2.38–2.72) / stop −50% (~$0.68) or a close above $36 — at-the-money long at the estimated open (Δ −0.44 est.), short leg at ~1.0σ, on the strike with the most put open interest (158,756)" },
      { profile: "Aggressive", strategy: "Long Put (OTM)", text: "Buy $30P (ESTIMATE at $32.27: 1.25; Dec 2 close mid 0.87) · Jan 15 '27 · debit $1.25 · capital ~$125 · max profit ~$2,875 (to zero) · BE $28.75 · R:R n/a (uncapped) · POP ~26% · exit +75–100% (~$2.19–2.50) / stop −50% (~$0.62) or a close above $36; close by Jan 5 (10 days to expiry) — a long put is acceptable with IV rank 30 (Δ −0.30 est., 43 days); it needs the breakdown to extend, so size it smallest" },
    ] },
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 4, spot: "$79.80 (Wed Dec 2 close, −0.10%; after-hours $80.10 at 7:50 pm ET, +0.4%; pre-mkt n/a at ~2 am ET; 10-yr 5.076%) [Yahoo / Nasdaq API]", sentiment: "Bearish",
    catalyst: "Claims and ISM services TODAY · November jobs Fri Dec 4, 8:30 am ET (CONFIRMED; cons. +90k) · 3-yr, 10-yr and 30-yr auctions Dec 7, 8 and 10 (CONFIRMED) · FOMC Wed Dec 9 (CONFIRMED; +25 bp ~88–92% priced) · CPI Thu Dec 10 (CONFIRMED; Cleveland Fed nowcast −0.06% headline) · PPI Dec 15, retail sales Dec 16 · ECB and BoE Dec 17 (UNVERIFIED dates) · last ex-date Dec 1 ($0.325); a further December ex-date is EST. (not listed); no short leg is in the money",
    iv: "IV ~12.1% (Jan 15 expiry; 83C 11.6%, 80P 13.1%, 77P 12.8%) · IVR 36, IV percentile 65 · no earnings (ETF); payrolls, FOMC and CPI are the binaries, implied move n/a · 1σ to Jan 15 ±$3.35 (±4.2%)", liq: "A — 20d avg ~668k contracts/day (Wed 394k, P/C 0.34), 20d avg ~40.5M shares/day; OI 182,338 / 31,418 on the Jan 83C/86C, 122,911 / 45,439 on the Jan 80P/77P, 143,060 on the Jan 79P; every leg $0.01–0.04 wide (2–8% of mid) [Nasdaq option chain, Dec 2 close; OptionCharts]",
    thesis: "CARRIED and re-struck (then $79.88, now $79.80, −0.1%: flat). The 10-year rose to 5.076% even after a soft ADP (+76k), a second close above 5%, and TLT is under its 50-day ($80.05) and 4.8% under its 200-day ($83.86), RSI 43, with a Fed hike on Dec 9, three coupon auctions around it, ECB and BoE decisions on Dec 17 and oil near $87. Risk, and it is larger than yesterday: ADP undershot, the Cleveland Fed nowcast has November headline CPI at −0.06% (this edition's one lean is bullish TLT into CPI), calls outnumbered puts 3 to 1 on Wednesday, and the 20-day low at $79.11 is close support. That is why conviction is cut and the stop is tight. Invalid on a close above $81.50 (Monday's close, $81.51). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $83C / buy $86C (mids 0.355 − 0.125) · Jan 15 '27 · credit $0.23 · capital ~$277 · max profit ~$23 · BE $83.23 · R:R 1:0.08 · POP ~80% · exit +50% (buy back ~$0.12) / stop on a close above $81.50; close by Jan 8 (7 days to expiry) — income tier: short strike at ~0.95σ (Δ +0.20), on the strike with the most call open interest (182,338) and just under the 200-day ($83.86); the credit is small because IV is only ~12%" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $80P / sell $77P (mids 1.36 − 0.34) · Jan 15 '27 · debit $1.02 · capital ~$102 · max profit ~$198 · BE $78.98 · R:R 1:1.94 · POP ~37% · exit +75–100% (~$1.79–2.04) / stop −50% (~$0.51) or a close above $81.50 — at-the-money long (Δ −0.47), short leg at ~0.84σ, near the 52-week low close ($77.11); spans payrolls, the auctions, the FOMC and CPI" },
      { profile: "Aggressive", strategy: "Long Put (OTM)", text: "Buy $79P (mid 0.89) · Jan 15 '27 · debit $0.89 · capital ~$89 · max profit ~$7,811 (to zero) · BE $78.11 · R:R n/a (uncapped) · POP ~27% · exit +75–100% (~$1.56–1.78) / stop −50% (~$0.45) or a close above $81.50; close by Jan 5 (10 days to expiry) — a long put is acceptable with IV rank 36 and IV near 12% (Δ −0.36, 43 days); pays on a break of the 20-day low ($79.11)" },
    ] },
  { ticker: "XOM", name: "Exxon Mobil", rank: 5, spot: "$163.06 (Wed Dec 2 close, +0.59%; after-hours $163.75 at 7:55 pm ET, +0.4%; pre-mkt n/a at ~2 am ET; WTI $86.83 early Dec 3) [Yahoo / Nasdaq API, which shows $163.08]", sentiment: "Bullish",
    catalyst: "Gulf escalation: Iran's threat to regional energy infrastructure and the heaviest fighting since summer (Dec 3) · EIA STEO Tue Dec 8 (CONFIRMED) · EIA weekly Dec 9 and Dec 16 · IEA Oil Market Report Fri Dec 11 (CONFIRMED) · FOMC Dec 9 · next earnings date n/a (Zacks has none), so none before Jan 15 is assumed, not confirmed · ex-dividend date n/a (not returned by Nasdaq): check it before holding a short call that goes in the money",
    iv: "IV ~26% (Jan 15 expiry; 160C 26.9%, 165C 25.7%, 175C 24.8%) · IVR 43 · no earnings before expiry (date n/a); implied move n/a · 1σ to Jan 15 ±$14.7 (±9.0%)", liq: "A — 20d avg ~67k contracts/day (Wed 35k, P/C 0.59), 20d avg ~15.4M shares/day; OI 6,269 / 10,762 on the Jan 160C/170C, 7,138 / 5,819 on the Jan 165C/175C; call legs 5–10% wide. The put side fails the gate (150P 11% and 145P 15% wide), so there is no put credit spread here [Nasdaq option chain, Dec 2 close; OptionCharts]",
    thesis: "NEW. Energy is the cleanest hedge against the week's main tail risk: WTI settled $86.99 and held it overnight through an inventory build of 3.3M barrels, while Gulf fighting is described as the most intense since summer and OPEC+ has deferred any supply decision to June 2027. Exxon has risen four sessions running to $163.06, is above its 200-day ($157.18), and Q4 estimates are 4 up / 2 down, yet it is still 3.5% under its 50-day ($168.91) and has lagged crude (+0.4% on the day WTI rose 4.9%), which leaves catch-up room toward $170–175 (20-day high $174.61). Risk: crude stayed flat on escalation headlines, so a ceasefire or talks headline would hit hard; ING expects a sizable 2027 surplus; and XOM is −9.2% on the month in a lower-high pattern. Calls only, because the put quotes failed the liquidity gate. Invalid on a close below $156 (under the 20-day low, $156.67, and the 200-day). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $160C / sell $170C (mids 8.10 − 3.20) · Jan 15 '27 · debit $4.90 · capital ~$490 · max profit ~$510 · BE $164.90 · R:R 1:1.04 · POP ~45% · exit +75–100% (~$8.58–9.80) / stop −50% (~$2.45) or a close below $156 — lower-risk tier: in-the-money long (Δ +0.62), breakeven only 1.1% above spot, short leg just above the 50-day ($168.91)" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $165C / sell $175C (mids 5.275 − 1.855) · Jan 15 '27 · debit $3.42 · capital ~$342 · max profit ~$658 · BE $168.42 · R:R 1:1.92 · POP ~36% · exit +75–100% (~$5.98–6.84) / stop −50% (~$1.71) or a close below $156 — near-the-money long (Δ +0.49), short leg at ~0.81σ, at the 20-day high ($174.61)" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $170C / sell $175C (mids 3.20 − 1.855) · Jan 15 '27 · debit $1.35 · capital ~$135 · max profit ~$365 · BE $171.35 · R:R 1:2.70 · POP ~29% · exit +75–100% (~$2.36–2.70) / stop −50% (~$0.68) or a close below $156 — OTM long (Δ +0.35) that needs the 50-day reclaimed; a spread, not a long call, because IV rank is 43 and the 180C was quoted 13% wide" },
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Thursday, Dec 3 2026 — built ~2–3 am ET, before pre-market opens (futures: S&P −0.06%, Nasdaq-100 +0.46%; Bitcoin −4.3% overnight); stock and option quotes = Wed Dec 2 close</b> · window: last 3 days → next 2 weeks ·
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
