import React, { useState, useMemo } from "react";

/**
 * MarketMatrix — Recency × Impact news matrix for US equities, by industry.
 *
 * Snapshot date: Friday, December 11, 2026 — trading day, built ~2 am ET (pre-market).
 * Stock closes, 50/200-day averages, RSI and 20-day volume computed from Nasdaq historical daily bars (Thu Dec 10 close), cross-checked
 * against StockAnalysis closes; overnight prices from the Nasdaq quote API (overnight session, ~1:50–1:58 am ET). Option bid/ask,
 * open interest and volume from the Nasdaq option chain (Dec 10 session); per-strike IV and delta computed from those mids
 * (Black-Scholes on the put-call-parity forward); IV rank, IV percentile and 30-day option volume from OptionCharts. USO (−2.81%)
 * and META (−1.29%) moved more than 1% overnight, so their premiums are re-estimated at the overnight price (labelled ESTIMATE).
 * Regime: RISK-OFF (S&P 500 −2.91% Dec 10 to 9.9% below its record, under its 50- and 200-day; VIX 26.23; Fed hiking; AI-financing stress).
 * Re-price every idea at the 9:30 am open.
 * Window: last 3 days (Dec 8) → coming 2 weeks (Dec 25).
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

// 18-day axis: Dec 8 .. Dec 25 (last 3 days → coming 2 weeks). Today = index 3 (Dec 11).
const DAYS = [
  { idx: 0, date: "Dec 8", dow: "Tue" },
  { idx: 1, date: "Dec 9", dow: "Wed" },
  { idx: 2, date: "Dec 10", dow: "Thu" },
  { idx: 3, date: "Dec 11", dow: "Fri" }, // TODAY
  { idx: 4, date: "Dec 12", dow: "Sat" },
  { idx: 5, date: "Dec 13", dow: "Sun" },
  { idx: 6, date: "Dec 14", dow: "Mon" },
  { idx: 7, date: "Dec 15", dow: "Tue" },
  { idx: 8, date: "Dec 16", dow: "Wed" },
  { idx: 9, date: "Dec 17", dow: "Thu" },
  { idx: 10, date: "Dec 18", dow: "Fri" },
  { idx: 11, date: "Dec 19", dow: "Sat" },
  { idx: 12, date: "Dec 20", dow: "Sun" },
  { idx: 13, date: "Dec 21", dow: "Mon" },
  { idx: 14, date: "Dec 22", dow: "Tue" },
  { idx: 15, date: "Dec 23", dow: "Wed" },
  { idx: 16, date: "Dec 24", dow: "Thu" },
  { idx: 17, date: "Dec 25", dow: "Fri" },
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
const LEAN_RECORD = { hits: 8, misses: 4, since: "2026-11-16" };

// ------------------------------------------------------------------ events
// dayIdx maps the event date onto the 9-day axis above.
const EVENTS = [
  { id: "t1", ind: "tech", dayIdx: 0, future: false, impact: 2, dir: "BULLISH",
    headline: "Tue Dec 8: software led a narrow rebound. Microsoft +3.99% to $476.88; QQQ +0.86%; Meta +1.54% as its Muse AI assistant expanded into Europe and Stifel started coverage at Buy ($765 target). Micron −1.91% to $665.15 after a Bernstein downgrade to Market Perform [Nasdaq historical; Investing.com; Benzinga]", tickers: "MSFT · META · MU",
    rec: "HOLD, don't chase: Microsoft gave back the whole move and more by Thursday; Meta is the megacap that held." },
  { id: "t2", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 9: software reversed. Microsoft −3.98% to $457.89 and Adobe −5.66% to $208.10 ahead of its report; after the close Adobe guided FY27 revenue to $27.90–28.10B vs ~$29.02B expected (CNBC). ADBE fell a further 1.96% Thursday to $204.01, RSI 31 [Nasdaq historical; CNBC via Swingfolio]", tickers: "MSFT · ADBE · CRM",
    rec: "SELL rallies in MSFT: it lost its 200-day ($448) on Thursday. A bear put debit spread fits; see the MSFT play." },
  { id: "t3", ind: "tech", dayIdx: 1, future: false, impact: 3, dir: "BEARISH",
    headline: "Wed Dec 9, after the close: Nvidia filed its delayed 10-Q. It says export fines tied to Taiwan deliveries for one customer are 'reasonably possible and could be material', lists SEC, DOJ, Commerce and state probes plus a grand-jury subpoena, and calls disclosure controls 'not effective'. NVDA +2.28% to $132.82 in the session, then −5.46% Thursday [StockAnalysis; The Next Web; Nasdaq historical]", tickers: "NVDA · SMH",
    rec: "AVOID: the filing deadline passed but the legal overhang grew. Bearish below $124.50 (the 52-week low); no bounce trade until the probes are scoped." },
  { id: "t4", ind: "tech", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 9, after the close: Broadcom beat and raised (per CNBC/Yahoo coverage) and was the only large gainer in Thursday's rout: AVGO +1.39% Wednesday, +1.99% Thursday to $322.66. At the Barclays conference Charlie Kawwas said its five frontier customers (~80% of the AI business) need more supply than Broadcom can deliver. Overnight $317.42 (−1.6%) [Nasdaq historical; Yahoo Finance; Investing.com; Nasdaq quote API]", tickers: "AVGO · SMH",
    rec: "HOLD: best relative strength in semis, but still 3.5% under its 50-day ($334). Buy only on a close above $335." },
  { id: "t5", ind: "tech", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 10: the AI trade led a rout. Nasdaq-100 −3.25% to 25,980.12; XLK −4.15%, SMH −5.11%; Nvidia −5.46% to $125.57 (lowest close since Nov 20; ~$175B of value lost), AMD −6.94%, Intel −7.42% (Citi target cut; PC-market warning), Microsoft −3.56% to $441.60, Alphabet −3.74%, Apple −3.08%. Triggers: Nscale's pause of a West Virginia campus tied to a ~$45B Anthropic deal, and Jensen Huang's classified House Intelligence testimony, after which lawmakers said they were not satisfied [Nasdaq index and historical data; Yahoo Finance; Swingfolio; NBC News; MarketBeat]", tickers: "QQQ · NVDA · MSFT · AMD · INTC",
    rec: "REDUCE debt-financed AI exposure: QQQ is 8.4% under its 50-day and 7.8% under its 200-day. Rallies toward $650–655 are for selling until financing headlines improve." },
  { id: "t6", ind: "tech", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 10: Ciena −11.61% to $233.57. FQ4 revenue rose 33% to ~$1.80B (beat) but adjusted EPS of $1.89 missed $2.08 on a $128M inventory charge; FY27 revenue guided near $8.6B with a $5B buyback. Caterpillar −7.77% to $530.20 on its data-center power exposure; Nebius −9.87%, CoreWeave −6.41% [CNBC via Swingfolio; Investing.com; Motley Fool; Nasdaq historical]", tickers: "CIEN · CAT · CRWV",
    rec: "AVOID AI-infrastructure suppliers: a beat-and-raise was sold 12%. Bearish while CIEN is below $264 (Wednesday's close)." },
  { id: "t7", ind: "tech", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Fri Dec 11: FTSE Russell's December reconstitution is implemented at the close and takes effect at Monday's open (CONFIRMED, LSEG: 121 Russell 2000 additions, 100 departures; Anthropic joins the Russell 1000). The Nasdaq-100 annual reconstitution list is due after the close (ESTIMATED: Seoul Economic Daily; nasdaq.com unreachable). Overnight futures at ~1 am ET: S&P −0.35%, Nasdaq-100 −0.73%; Taiwan −5.1%, Kospi −4% to −5%, Nikkei ~−3% [LSEG; sedaily; CNBC; Nasdaq quote API]", tickers: "IWM · QQQ · ANT",
    rec: "EXPECT a heavy closing auction. Don't open new short-dated positions into the close; watch the Nasdaq-100 deletion list tonight." },
  { id: "t8", ind: "tech", dayIdx: 6, future: true, impact: 3, dir: "BEARISH", conf: 1, basis: "Read-through: 5-year CDS at a record 384.87 bp and four price-target cuts this week (RBC to $100, Citi, Cantor, Oppenheimer) after the Nscale financing pause [TradingView; Yahoo Finance]. Not counted: skew only mildly put-side (138% vs 131%), EPS revisions 0 up / 0 down, stock fell after 9 of 15 December reports",
    headline: "Mon Dec 14 AMC: Oracle FQ2, call 5:00 pm ET (CONFIRMED, company release Dec 7). Consensus EPS ~$1.89 and revenue ~$21.3B on the Street basis (MarketBeat/Alphastreet); $1.56 on Nasdaq/Zacks. Dec 18 straddle implies ±15.9% vs a two-year median move of 8.9%. 30-day IV 89.5%, IV rank 94. ORCL $96.76, 21% under its 50-day; $93.82 overnight. MKS holds an investor day at 9:00 am (CONFIRMED) [StockTitan; MarketBeat; CNBC; Nasdaq option chain; OptionCharts; Morningstar/GlobeNewswire]", tickers: "ORCL · MKSI",
    rec: "AVOID longs into the print: credit stress is the story. Jefferies calls sentiment 'near max negative', so a relief squeeze is the risk; any position should be a defined-risk spread sized for ±16%." },
  { id: "t9", ind: "tech", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15: Anthropic's first lock-up release, up to ~303M shares or ~21% of the float (prospectus as cited by Motley Fool and Yahoo; further tranches Jan 5, Jan 19, Feb 2). ANT ~$116.20 Thursday (Yahoo widget). Cisco's virtual annual meeting is at 11:00 am ET (CONFIRMED, Cisco newsroom) [Motley Fool; Yahoo Finance; Cisco]", tickers: "ANT · QQQ · CSCO",
    rec: "AVOID ANT until the supply clears: lock-up selling and the Nscale pause pull against Dec 21 index buying." },
  { id: "t10", ind: "tech", dayIdx: 8, future: true, impact: 1, dir: "MIXED",
    headline: "Wed Dec 16 BMO: Jabil FQ1, call 8:30 am ET (CONFIRMED per company release; Nasdaq cons. EPS $3.54, 0 up / 0 down). Dec 18 straddle ±10.7%; JBL $231.06, 13% under its 50-day [6ix; Nasdaq calendar; Nasdaq option chain]", tickers: "JBL",
    rec: "WATCH: a read on AI-server and data-center hardware demand two days after Oracle. No lean: flat revisions, mild skew." },
  { id: "t11", ind: "tech", dayIdx: 9, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Micron FQ1, call 4:30 pm ET (CONFIRMED, company release Nov 19). Consensus EPS ~$38.27 on revenue ~$61.8B vs a guide of $61.5B ± $1.5B (Benzinga); Nasdaq shows $37.95, 0 up / 0 down. Dec 18 straddle ±13.6% (Bloomberg-sourced reports say 8.7%). Shares rose after 5 of the last 8 reports. MU $709.77, 14% under its 50-day [6ix; Benzinga/TradingView; Investing.com; Nasdaq option chain]", tickers: "MU · SMH",
    rec: "WATCH: memory pricing decides it. No lean: flat revisions, near-flat skew (put 120% vs call 113%) and a 5-of-8 history." },
  { id: "t12", ind: "tech", dayIdx: 9, future: true, impact: 2, dir: "BEARISH", conf: 1, basis: "EPS revisions 0 up / 3 down in 4 weeks [Nasdaq/Zacks earnings forecast]; skew near flat (+3 vol pts), so not counted",
    headline: "Thu Dec 17 BMO: Accenture FQ1, call 8:00 am ET (CONFIRMED, Accenture newsroom Dec 1; cons. EPS $3.90). Dec 18 straddle ±9.2%; put IV 79% vs call IV 76%. ACN $240.05, 1.5% above its 50-day; Citi ($245, Hold) and JPMorgan ($265, Overweight) raised targets [Accenture; Nasdaq option chain; Nasdaq/Zacks; Yahoo Finance]", tickers: "ACN · IBM",
    rec: "WATCH: estimates are slipping into the print. A bear put debit spread fits only after a close below $236 (the 50-day)." },
  { id: "t13", ind: "tech", dayIdx: 13, future: true, impact: 2, dir: "MIXED",
    headline: "Mon Dec 21, before the open: index changes take effect. S&P 500 adds Cheniere Energy and Roivant Sciences, replacing Alexandria Real Estate and Mosaic (CONFIRMED, S&P Dow Jones Indices release Dec 4). The Nasdaq-100 reconstitution also takes effect, with Anthropic reported as a fast-entry addition (ESTIMATED: official list not retrieved) [S&P DJI via PR Newswire/StockTitan; sedaily]", tickers: "LNG · ROIV · QQQ · ANT",
    rec: "WATCH: index-add buying is usually front-run into the Dec 18 close; don't chase the adds on the effective date." },
  { id: "e1", ind: "energy", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 9: EIA weekly (week to Dec 4) showed crude +2.4M bbl to 424.6M vs +1.3M expected and gasoline +4.4M. Six Iranian attacks around Hormuz in the two weeks to Dec 6 kept a risk premium; Goldman says Iran's grip on prices is diminishing. USO +0.04% to $137.22 [EIA data via Nation Thailand/Reuters; TT News; Nasdaq historical]", tickers: "USO · XLE",
    rec: "SELL rallies in crude: inventories are building faster than expected. See the USO play." },
  { id: "e2", ind: "energy", dayIdx: 2, future: false, impact: 2, dir: "MIXED",
    headline: "Thu Dec 10: crude held up in the equity rout. Brent settled +0.5% at $90.18 and WTI −0.12% at $81.91 as tanker-attack worries offset surplus expectations; USO −0.65% to $136.33, XLE −1.64% to $61.79, Exxon −1.41%. Natural gas traded $3.81–3.90 intraday on colder forecasts (settle n/a) [Nation Thailand/Reuters; Nasdaq historical; FXEmpire]", tickers: "USO · XLE · XOM",
    rec: "HOLD energy equities only as a relative hedge: XLE is 4.1% under its 50-day but above its 200-day." },
  { id: "e3", ind: "energy", dayIdx: 3, future: false, impact: 3, dir: "BEARISH",
    headline: "TODAY Fri Dec 11, overnight: crude broke lower after the settle. WTI −2.27% to $80.05 and Brent −2.06% to $88.32 (CNBC), with WTI near $79.20 in early Europe, after the US House narrowly passed a non-binding resolution to halt military action against Iran. USO $132.50 overnight (−2.81%), under its $133.36 20-day closing low and $133.07 200-day. The IEA Oil Market Report is due at 4:00 am ET (CONFIRMED, iea.org schedule; contents not yet retrieved); Baker Hughes rig count at 1:00 pm (prior 607) [CNBC; FXStreet; Nasdaq quote API; iea.org; Baker Hughes]", tickers: "USO · XLE · XOM",
    rec: "SELL rallies: bearish while USO is below $140. A close under $133 confirms the break; a bear put debit spread fits. See the USO play." },
  { id: "e4", ind: "energy", dayIdx: 8, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 16, 10:30 am ET: EIA weekly petroleum status report (CONFIRMED: the eia.gov schedule lists no December exceptions). No OPEC+ meeting falls in the window; the Nov 29 meeting ended without agreement on capacity baselines. December OPEC report date n/a [eia.gov; SABQ]", tickers: "USO · XLE",
    rec: "WATCH: a second straight larger-than-expected build would confirm the surplus view; a draw is the squeeze risk for the USO play." },
  { id: "e5", ind: "energy", dayIdx: 15, future: true, impact: 2, dir: "MIXED",
    headline: "Wed Dec 23: EIA weekly petroleum status report at 10:30 am ET (CONFIRMED, no holiday shift listed) and the Baker Hughes rig count, moved to Wednesday for the holiday (ESTIMATED: search summary of the Baker Hughes page). Cheniere joins the S&P 500 two days earlier [eia.gov; Baker Hughes; S&P DJI]", tickers: "USO · XLE · LNG",
    rec: "WATCH: thin pre-holiday trade can exaggerate the reaction." },
  { id: "h1", ind: "health", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 8: Johnson & Johnson's business review guided 2027 adjusted EPS to $10.90–11.10 vs ~$11.55 consensus, with 2029 targets of double-digit sales growth and $30B free cash flow. JNJ −0.03% that day, then −3.52% Thursday to $257.19, 3.8% under its 50-day [Yahoo Finance; Nasdaq historical]", tickers: "JNJ · XLV",
    rec: "HOLD, don't add: the light 2027 guide is now being priced. Support is the 200-day near $252." },
  { id: "h2", ind: "health", dayIdx: 1, future: false, impact: 2, dir: "BULLISH",
    headline: "Wed Dec 9 – Thu Dec 10: Viking Therapeutics +13.07% then +15.57% to $40.39 on unconfirmed AbbVie takeover chatter (a flight-tracker post plus AbbVie's comments on external obesity assets; neither company has confirmed). AbbVie +0.51% Thursday [Zacks; Seeking Alpha; Nasdaq historical]", tickers: "VKTX · ABBV",
    rec: "AVOID chasing a rumour: +31% in two sessions on an unconfirmed report. Stock only, small size, if at all." },
  { id: "h3", ind: "health", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 10: Humana guided 2027 adjusted EPS to at least $20 vs $19.29 consensus (LSEG) and 2028 to at least $42; Argus, Raymond James and KeyBanc ($500 target) upgraded. HUM +0.29% to $425.25 on a day 474 of the 500 largest stocks fell. XLV −2.27%, Lilly −2.68% [MarketScreener/Reuters; Nasdaq historical; Swingfolio]", tickers: "HUM · UNH · XLV",
    rec: "BUY on dips (shares): a guidance beat that held in a −3% tape. Options volume was not verified, so no option play." },
  { id: "h4", ind: "health", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Fri Dec 11: Lilly's EMBER-3 final overall-survival data for imlunestrant at the San Antonio Breast Cancer Symposium (CONFIRMED, sabcs.org). Reported result: median OS ~34.5 vs 23.1 months in ESR1-mutated patients, but the significance boundary was not met. LLY $1,369.98 Thursday (−2.68%), 3.1% above its 50-day [sabcs.org; Medical Daily; Nasdaq historical]", tickers: "LLY · AZN",
    rec: "HOLD LLY: survival data is incremental next to obesity; own shares rather than options." },
  { id: "h5", ind: "health", dayIdx: 4, future: true, impact: 2, dir: "MIXED",
    headline: "Sat Dec 12 – Tue Dec 15: ASH annual meeting, New Orleans (CONFIRMED). Saturday: J&J MonumenTAL-6, Pfizer MagnetisMM-5, BMS EXCALIBER-RRMM, Gilead/Kite anito-cel iMMagine-1 (3:30 pm ET); late-breakers Tuesday. Vanda's imsidolimab FDA action date is Sat Dec 12 (CONFIRMED, company release), so a decision may land Dec 11 or Dec 14 [PR Newswire/Morningstar; OncLive; BioSpace]", tickers: "JNJ · PFE · BMY · GILD · VNDA",
    rec: "WATCH: myeloma data is incremental for large caps; the bigger moves come in small-cap hematology names." },
  { id: "h6", ind: "health", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: Pfizer full-year 2027 guidance call (CONFIRMED, Pfizer release Dec 8). 2026 guide: revenue $59.5–62.5B, adjusted EPS $2.80–3.00. PFE $28.05; Dec 18 straddle ±4.5%; EPS revisions 0 up / 1 down [BioSpace/Business Wire; Nasdaq option chain; Nasdaq/Zacks]", tickers: "PFE · XLV",
    rec: "WATCH: J&J's light 2027 guide set a cautious tone, Humana's a better one; a single down revision is not a lean." },
  { id: "h7", ind: "health", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: FDA action date for Corcept's relacorilant in Cushing's syndrome, a resubmission (ESTIMATED: aggregators only; Corcept has not stated the date). Camurus CAM2029 on Dec 18 (ESTIMATED). The FDA calendar lists no advisory committees for December [pdufa.bio; Corcept IR; fda.gov]", tickers: "CORT",
    rec: "BINARY: approval removes the overhang; a second rejection would be severe. Stock only, small size; no lean on a single-outcome event." },
  { id: "h8", ind: "health", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22 – Wed Dec 23: FDA action dates for Mineralys' lorundrostat in hypertension (Dec 22; CONFIRMED, company release) and Gilead/Kite's anito-cel in multiple myeloma (Dec 23; CONFIRMED in Gilead's Nov 4 release, though an older release cited Feb 2, 2027). Roivant joins the S&P 500 on Dec 21 [Finviz/company release; gilead.com; S&P DJI]", tickers: "MLYS · GILD · ROIV",
    rec: "BINARY: two approvals would support biotech into year-end. Gilead is the lower-risk way to own the anito-cel decision." },
  { id: "f1", ind: "finance", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 8: Citigroup −1.63% to $113.36 after CFO Luchetti guided Q4 investment-banking revenue ~10% lower y/y at the Goldman Sachs conference; S&P 500 +0.48% on a narrow software bounce (SPY +0.45%). 10-year 5.01%, 2-year 4.83% [Yahoo Finance; Nasdaq historical; Treasury par curve]", tickers: "C · BAC · JPM",
    rec: "AVOID banks: Citi set a low bar and Bank of America matched it a day later." },
  { id: "f2", ind: "finance", dayIdx: 1, future: false, impact: 3, dir: "MIXED",
    headline: "Wed Dec 9: the FOMC hiked 25 bp to 4.00–4.25% (12–0) with a median of two more hikes in 2027; Chair Warsh said he is 'not terribly focused on equity markets'. Bonds rallied anyway: 10-year −9 bp to 4.92%, 2-year 4.78%, TLT +0.86%. S&P 500 +0.01% to 7,258.07. November existing home sales fell 6.2% m/m to a 3.49M rate [Treasury par curve; TheStreet Pro; NAR; Nasdaq historical]", tickers: "SPY · TLT · IWM",
    rec: "HOLD hedges: a central bank that is hiking and not watching stocks removes the 'Fed put'. Duration, not equities, got the bid." },
  { id: "f3", ind: "finance", dayIdx: 1, future: false, impact: 2, dir: "BEARISH",
    headline: "Wed Dec 9: at the Goldman conference Bank of America guided Q4 investment-banking fees ~10% lower (markets revenue flat to +1–2%); JPMorgan raised 2027 expenses to $116–117B from ~$114B; Wells Fargo's ROTCE is 16.3% vs a 17–18% target. Northern Trust −6.49% to $158.29 after cutting 2026 revenue growth to 5–6% from 6–7% [Yahoo Finance; que.com; Kalkine; Nasdaq historical]", tickers: "BAC · JPM · NTRS · WFC",
    rec: "SELL rallies in BAC: bearish below $47. A bear put debit spread fits; see the BAC play." },
  { id: "f4", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 10: worst day since Nov 20. S&P 500 −2.91% to 7,046.57 (9.9% below its Oct 6 record), Dow −3.13% to 49,148.59, Russell 2000 −2.99% to 2,653.03; 474 of the 500 largest stocks fell; VIX +26.5% to 26.23. November CPI: −0.1% m/m, 3.7% y/y; core +0.2% (0.245% unrounded), 2.9% y/y, the highest since May. January hike odds on CME FedWatch went 76% → 80% → 74%. Dollar index +1.1% to ~105.75, highest since March 2025; gold −3.3% to $3,709.57, GLD −4.13% [Portfolio Terminal; Yahoo Finance; Swingfolio; TheStreet Pro; Nation Thailand; Nasdaq historical]", tickers: "SPY · QQQ · GLD · UUP",
    rec: "RISK-OFF: SPY is 6.2% under its 50-day and 4.3% under its 200-day ($735). Keep defined-risk hedges; a close back above $725 would be the first sign of repair." },
  { id: "f5", ind: "finance", dayIdx: 2, future: false, impact: 3, dir: "BEARISH",
    headline: "Thu Dec 10: the KBW Bank Index fell ~3% into a bear market (over 21% below its mid-August peak); KRE −2.15% to $63.75, a record ninth straight decline; Bank of America −2.41% to $45.32, a new 52-week closing low (RSI 26); JPMorgan −3.04%, Citi −3.16%; insurers hit (MetLife −7.56%). Bitcoin ~$47,300 (−5.4%): IBIT −5.69%, Strategy −8.23% to $64.33, Coinbase −6.33% [Yahoo Finance; TheStreet Pro; Swingfolio; GuruFocus; Nasdaq historical]", tickers: "BAC · KRE · JPM · MSTR · IBIT",
    rec: "AVOID financials: a hiking Fed, falling deal fees and a flat curve (2s10s +15 bp) are all headwinds. See the BAC play." },
  { id: "f6", ind: "finance", dayIdx: 2, future: false, impact: 2, dir: "BULLISH",
    headline: "Thu Dec 10: long bonds held through a hot-enough CPI. The $22B 30-year reopening drew 5.300% (a 1.1 bp tail) with a 2.57 bid-to-cover vs a 2.45 six-month average and 70.8% indirect bidders; official closes 10-year 4.93%, 2-year 4.78%, 30-year 5.30%. TLT +0.59% to $81.55, above its 50-day; $81.91 overnight. Jobless claims 193k vs ~192k expected; Atlanta Fed GDPNow for Q4 is 1.5% [TreasuryDirect/TheStreet Pro; Treasury par curve; StockAnalysis; Atlanta Fed via investingLive; Nasdaq]", tickers: "TLT · IEF",
    rec: "BUY duration on dips: bonds are trading growth risk, not inflation. See the TLT play (defined-risk call structures)." },
  { id: "f7", ind: "finance", dayIdx: 3, future: false, impact: 3, dir: "MIXED",
    headline: "TODAY Fri Dec 11: government funding lapses at 11:59 pm unless the Senate passes the House stopgap (passed 344–74, funds through Mar 19; needs 60 Senate votes, and the final vote may slip to Saturday). First Fed remarks since the hike: Goolsbee 9:40 am ET (CONFIRMED, Chicago Fed), Waller 2:00 pm on payments and Cook 2:15 pm (CONFIRMED, federalreserve.gov); Barkin 9:40 am (ESTIMATED). No major data [Al Jazeera; Washington Times; The Hill; Chicago Fed; federalreserve.gov; TheStreet Pro]", tickers: "SPY · TLT",
    rec: "WATCH: a brief lapse is a headline risk, not a regime change. Listen for how firmly governors back two more hikes in 2027." },
  { id: "f8", ind: "finance", dayIdx: 7, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 15, 8:30 am ET: November PPI (CONFIRMED, bls.gov; prior +0.3% m/m; consensus not yet posted) and the Empire State survey (ESTIMATED date; prior 7.8). Fed Vice Chair Bowman testifies to Senate Banking at 10:00 am (CONFIRMED). PPI beat forecasts in only 3 of the last 8 releases [bls.gov; NY Fed; federalreserve.gov; Investing.com]", tickers: "TLT · SPY",
    rec: "WATCH: pipeline inflation after a 0.245% core CPI. No lean without a consensus to compare." },
  { id: "f9", ind: "finance", dayIdx: 8, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 16, 8:30 am ET: November retail sales (CONFIRMED, census.gov; prior +0.2%; consensus not yet posted), industrial production 9:15 (CONFIRMED, Fed G.17), business inventories 10:00. The CNBC/NRF Retail Monitor showed November sales +0.2% m/m and +3.4% y/y, the slowest since June 2025 [census.gov; federalreserve.gov; CNBC]", tickers: "XRT · SPY · TLT",
    rec: "WATCH: the first hard read on the holiday consumer. A weak print helps TLT and hurts discretionary; no lean until consensus is posted." },
  { id: "f10", ind: "finance", dayIdx: 9, future: true, impact: 2, dir: "MIXED",
    headline: "Thu Dec 17: Bank of England decision (CONFIRMED date; ~85% priced for +25 bp from 4.00%) and ECB decision (CONFIRMED date; ~95% priced for +25 bp; times ESTIMATED 7:00 and 8:15 am ET). US housing starts and permits, import prices and the Philly Fed at 8:30 am (CONFIRMED); jobless claims (ESTIMATED); flash PMIs (ESTIMATED date) [bankofengland.co.uk; ecb.europa.eu; census.gov; bls.gov; philadelphiafed.org; tastyfx]", tickers: "FXE · TLT · ITB",
    rec: "WATCH: hikes abroad keep global yields high and are a risk to the TLT play; weak housing starts would support it." },
  { id: "f11", ind: "finance", dayIdx: 10, future: true, impact: 3, dir: "MIXED",
    headline: "Fri Dec 18: triple witching and the S&P / Nasdaq-100 rebalance trades in the closing auction (ESTIMATED: third Friday; exchange page not fetched). Bank of Japan decision overnight (CONFIRMED date, boj.or.jp; 87–97% priced for +25 bp from ~1.25%; yen ~161.5 with intervention warnings). University of Michigan final December sentiment 10:00 am (CONFIRMED; preliminary 55.7, 1-year inflation expectations 3.5%) [boj.or.jp; sca.isr.umich.edu; CNBC]", tickers: "SPY · QQQ · EWJ",
    rec: "EXPECT pinning and heavy volume; a BoJ hike with the yen at 161 can jolt global carry trades. Don't open short-dated spreads into the close." },
  { id: "f12", ind: "finance", dayIdx: 14, future: true, impact: 2, dir: "MIXED",
    headline: "Tue Dec 22: Conference Board consumer confidence 10:00 am ET (CONFIRMED; prior 103.3) and a 20-year Treasury reopening (CONFIRMED date, Treasury tentative schedule; size announced Dec 17; prior reopening $13B; 1:00 pm ESTIMATED) [conference-board.org; Treasury]", tickers: "TLT · SPY",
    rec: "WATCH the 20-year: weak long-end demand in thin trade is the cleanest risk to long-duration positions." },
  { id: "f13", ind: "finance", dayIdx: 15, future: true, impact: 3, dir: "MIXED",
    headline: "Wed Dec 23, 8:30 am ET: Q3 GDP third estimate, November personal income and outlays with PCE, and durable goods (all CONFIRMED, bea.gov / census.gov); new home sales 10:00 am; 5-year TIPS and 2-year FRN reopenings. Consensus not yet posted; the Cleveland Fed nowcast for November core PCE is roughly +0.25% m/m (ESTIMATE: column labels were lost in extraction) [bea.gov; census.gov; Treasury; clevelandfed.org]", tickers: "SPY · TLT",
    rec: "WATCH: the Fed's preferred inflation gauge lands in thin pre-holiday trade; no lean until a consensus exists." },
  { id: "f14", ind: "finance", dayIdx: 16, future: true, impact: 1, dir: "MIXED",
    headline: "Thu Dec 24: NYSE closes at 1:00 pm ET (CONFIRMED, nyse.com); jobless claims 8:30 am (ESTIMATED). Fri Dec 25: markets closed. FOMC minutes follow on Dec 30 and the next FOMC is Jan 26–27 (both CONFIRMED, federalreserve.gov) [nyse.com; federalreserve.gov]", tickers: "SPY · QQQ",
    rec: "EXPECT thin liquidity: avoid opening or adjusting spreads in the half session." },
  { id: "c1", ind: "consumer", dayIdx: 0, future: false, impact: 2, dir: "BEARISH",
    headline: "Tue Dec 8, after the close: Lululemon revenue $2.3B (−9%) vs $2.31B; EPS $1.18 excluding a tariff-refund benefit vs $0.99; full-year revenue guide cut to $10.26–10.36B vs $10.46B consensus; exiting footwear in 1H27. LULU +3.66% Wednesday, then −5.48% Thursday to $94.18, near its $90.38 52-week low [Lululemon release; Nasdaq historical]", tickers: "LULU · NKE",
    rec: "AVOID: a guide cut with shrinking revenue; the one-day bounce failed. Bearish below $94." },
  { id: "c2", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 10: Birkenstock −23.05% to $25.01 after FY27 guidance missed estimates; Coty −16.82% on a Goldman Sachs cut to Sell; Target −3.95% (Goldman to Sell, $138 target) and UPS −4.02% (JPMorgan to Underweight, $102 target). Tesla −0.33% to $347.87 with no company news; $344.50 overnight [CNBC via Swingfolio; Unusual Whales; GuruFocus; Nasdaq historical and quote API]", tickers: "BIRK · COTY · TGT · UPS · TSLA",
    rec: "AVOID discretionary names with falling guidance. Tesla held flat in a −3% tape, which is why yesterday's bearish TSLA play is retired rather than re-struck." },
  { id: "c3", ind: "consumer", dayIdx: 2, future: false, impact: 2, dir: "BEARISH",
    headline: "Thu Dec 10, after the close: RH revenue $909M (+2.9%), adjusted EPS −$0.16 vs +$0.69 expected; Q4 growth guide cut to 7–9% from as much as 21%, with the CEO blaming mortgage rates. RH −7.34% to $83.29 in the session and a further ~11–13% after hours. Planet Labs beat but fell 15–17% after hours on its full-year guide [Benzinga; Investing.com; Nasdaq historical]", tickers: "RH · LEN · ITB",
    rec: "AVOID housing-linked discretionary: a housing-linked retailer blaming mortgage rates for weak demand. Bearish read for Lennar on Dec 16." },
  { id: "c4", ind: "consumer", dayIdx: 3, future: false, impact: 2, dir: "MIXED",
    headline: "TODAY Fri Dec 11: first session after Costco's FQ1 (reported Thu after the close). Total revenue $75.77B vs $75.04B; comps +11.0% (+7.7% ex gas and currency); EPS $5.66 including one-time items, ~$4.93 excluding them vs ~$4.93–4.95 expected; lower interest income after the $13.3B special dividend trims Q2 EPS by $0.18–0.20. COST $1,066.32 Thursday (−1.38%); ~$1,068–1,070 after hours (+0.2% to +0.9%) [Costco IR; StockAnalysis; GuruFocus; Nasdaq historical]", tickers: "COST · WMT",
    rec: "HOLD: an in-line quarter with strong comps. The Dec 9 report's bullish lean (low confidence) is scored at today's close." },
  { id: "c5", ind: "consumer", dayIdx: 8, future: true, impact: 2, dir: "BEARISH", conf: 2, basis: "Read-through: RH (Dec 10) blamed mortgage rates for a guide cut and November existing home sales fell 6.2% m/m [Benzinga; NAR]; drift −12.6% in 10 sessions, a new 20-day closing low [Nasdaq historical]. EPS revisions flat (0 up / 0 down) and skew near flat, so neither is counted",
    headline: "Wed Dec 16 AMC: Lennar FQ4, call Thu 11:00 am ET (CONFIRMED, company release Dec 2; cons. EPS ~$1.44–1.45, revenue ~$8.73B; guide $1.30–1.65). Dec 18 straddle ±7.6%; put IV 67% vs call IV 64%. LEN $75.84 (−4.27% Thursday), 7.3% under its 50-day and 5.7% above its $71.78 52-week low [StockTitan; MarketBeat; Nasdaq option chain; Nasdaq historical]", tickers: "LEN · ITB · KBH",
    rec: "AVOID into the print: a miss or soft orders tests $71.78; a relief bounce needs stable margins. A bear put debit spread fits only below $71.78." },
  { id: "c6", ind: "consumer", dayIdx: 9, future: true, impact: 3, dir: "MIXED",
    headline: "Thu Dec 17 AMC: Nike FQ2, release ~4:15 pm, call 5:00 pm ET (CONFIRMED, Business Wire Nov 20; cons. EPS ~$0.36–0.38, revenue ~$11.1–11.2B). Dec 18 straddle ±9.5%; shares fell after 4 of the last 6 reports; Moody's cut Nike to A3 (Dec 4). NKE $34.09, 6.6% under its 50-day. Cintas (cons. $1.36) and FactSet report before the open [Business Wire; Benzinga; Investing.com; CNBC; Nasdaq option chain]", tickers: "NKE · LULU · CTAS",
    rec: "WATCH: no lean. Two upward EPS revisions and call-side skew point up; Lululemon, Birkenstock and the Moody's cut point down. Bearish only below $31.97 (the 52-week low)." },
  { id: "c7", ind: "consumer", dayIdx: 9, future: true, impact: 1, dir: "BEARISH", conf: 2, basis: "EPS revisions 0 up / 2 down in 4 weeks [Nasdaq/Zacks earnings forecast]; drift −12.0% in 10 sessions, RSI 36 [Nasdaq historical]",
    headline: "Thu Dec 17 BMO: General Mills FQ2 (CONFIRMED, Business Wire Nov 19; cons. EPS ~$0.94–0.96 vs $1.10 a year ago, revenue ~$4.71B). Dec 18 straddle ±5.9%. GIS $31.91, a new 20-day closing low, 5.4% under its 50-day [Business Wire; MarketBeat; Nasdaq option chain; Nasdaq historical]", tickers: "GIS · XLP",
    rec: "AVOID into the print: estimates and price are both falling. A miss extends the downtrend; a bounce needs a held full-year guide." },
  { id: "c8", ind: "consumer", dayIdx: 9, future: true, impact: 1, dir: "BEARISH", conf: 1, basis: "EPS revisions 0 up / 2 down in 4 weeks [Nasdaq/Zacks earnings forecast]; skew flat (put 106% vs call 108%), so not counted",
    headline: "Thu Dec 17 BMO: CarMax FQ3, call 8:00 am ET (CONFIRMED, Business Wire Nov 24; Nasdaq cons. EPS $0.40). Dec 18 straddle ±12.8%; KMX $50.04 [Business Wire/Morningstar; Nasdaq option chain; Nasdaq/Zacks]", tickers: "KMX",
    rec: "WATCH: falling estimates into a ±13% implied move. No option idea: the binary is priced rich; wait for the print." },
  { id: "c9", ind: "consumer", dayIdx: 10, future: true, impact: 2, dir: "MIXED",
    headline: "Fri Dec 18 BMO: Carnival FQ4, call 10:00 am ET (CONFIRMED, PR Newswire Dec 9; cons. EPS ~$0.22–0.23, revenue ~$6.4B; 2027 guidance expected; straddle ±7.6%; put IV 65% vs call IV 53%) and Darden FQ2, call 8:30 am (CONFIRMED, PR Newswire Nov 18; cons. $2.28, 2 up / 2 down; straddle ±6.4%) [Yahoo Finance/PR Newswire; IG; Finviz; Nasdaq option chain; Nasdaq/Zacks]", tickers: "CCL · DRI",
    rec: "HOLD: no lean. Carnival's heavy put skew and its one upward revision point in opposite directions." },
  { id: "c10", ind: "consumer", dayIdx: 14, future: true, impact: 1, dir: "MIXED",
    headline: "Tue Dec 22: Paychex FQ2 before the open, call 9:30 am ET (CONFIRMED, company release Dec 8; Nasdaq cons. $1.29) and KB Home Q4 after the close, webcast 5:00 pm (CONFIRMED, company release Dec 8; Nasdaq cons. $1.21) [StockTitan; Kalkine; Nasdaq calendar]", tickers: "PAYX · KBH",
    rec: "WATCH KB Home as the follow-up to Lennar on housing demand; Paychex is a small-business hiring read." },
];

// ------------------------------------------------------------------ options
// Each idea carries a `strategy` (chosen by IV regime, sentiment & binary risk),
// a `profile` (risk appetite), and a stated CAPITAL figure. Defined-risk + cash-
// secured only — no naked shorts; total capital at risk per idea is kept <= $1,500
// (so cash-secured puts only fit genuinely cheap stocks — otherwise use spreads).
const OPTION_PLAYS = [
  { ticker: "MSFT", name: "Microsoft", rank: 1, spot: "$441.60 (Thu Dec 10 close, −3.56%; overnight ~$437.24, −0.99%, at 1:57 am ET) [Nasdaq historical / StockAnalysis ($441.60); Nasdaq quote API overnight]", sentiment: "Bearish",
    catalyst: "Lost its 200-day ($448.44) on Dec 10 in the AI-financing rout (Nscale pause; Nvidia 10-Q probes) · Adobe FY27 revenue-guide miss Dec 9 AMC · Oracle FQ2 Mon Dec 14 AMC (CONFIRMED) is the next read on AI cloud demand · PPI Dec 15, retail sales Dec 16 (CONFIRMED) · FQ2 earnings Jan 27 (EST., Nasdaq algorithm), after expiry · next ex-dividend Feb 18 ($0.98, Nasdaq), after expiry",
    iv: "IV ~37.1% ATM (Jan 15; 440P 37.1%, 420P 38.6%, 410P 39.8%, 390P 41.8%, 495C 33.5%, 500C 33.7%) · 30-day IV 37.0%, IVR 66, IV percentile 84 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$50.7 (±11.5%)", liq: "A — 30d avg ~479k contracts/day, 20d avg ~27.1M shares/day (Thu 25.9M); OI 7,314 / 8,467 on the Jan 440P/410P, 8,774 / 7,494 on the 420P/390P, 53,062 / 25,190 on the 495C/500C; legs 2.7–8.0% wide ($0.15–0.70) at the Dec 10 close; the 495C (8.0%) is the widest. The 505C and 510C failed the 10% gate, so the call spread is $5 wide [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED and re-struck (then $457.89, now $441.60: −3.6%, working). Thursday's close is a new 20-day low, 13.8% under the 50-day ($512.5) and now 1.5% under the 200-day ($448.4), down 17.2% in a month with the stock leading the software and AI-capex unwind; Oracle on Monday is a direct read on debt-funded AI demand. A failed retest of $448 targets ~$410–420. Risk: RSI 32 and three losses in four sessions invite a sharp bounce, a benign Oracle print would squeeze shorts, and IV rank 66 makes puts expensive (hence spreads only). Invalid on a close above $458 (Wednesday's close). Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $495C / buy $500C (mids 3.75 − 3.17) · Jan 15 '27 · credit $0.58 · capital ~$442 · max profit ~$58 · BE $495.58 · R:R 1:0.13 · POP ~84% · exit +50% (buy back ~$0.29) / stop on a close through $495 or a close above $458; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.05σ above spot (Δ 0.16), under the $512.5 50-day; harvests IVR 66 and profits if MSFT simply stays below $495" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $440P / sell $410P (mids 18.90 − 8.62) · Jan 15 '27 · debit $10.28 · capital ~$1,028 · max profit ~$1,972 · BE $429.72 · R:R 1:1.92 · POP ~43% · exit +75–100% (~$17.99–20.56) / stop −50% (~$5.14) or a close above $458; close by Jan 5 (10 days to expiry) — at-the-money long (Δ -0.45), short leg ~0.62σ lower at the $410 target; the short leg offsets expensive IV and R:R is near 1:2" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $420P / sell $390P (mids 11.25 − 4.75) · Jan 15 '27 · debit $6.50 · capital ~$650 · max profit ~$2,350 · BE $413.50 · R:R 1:3.62 · POP ~30% · exit +75–100% (~$11.38–13.00) / stop −50% (~$3.25) or a close above $458; close by Jan 5 (10 days to expiry) — pays ~3.6× on a continuation leg toward $390 (~1σ); IV rank 66 rules out a naked long put" },
    ] },
  { ticker: "BAC", name: "Bank of America", rank: 2, spot: "$45.32 (Thu Dec 10 close, −2.41%; overnight ~$45.25, −0.15%, at 1:50 am ET) [Nasdaq historical / StockAnalysis ($45.32); Nasdaq quote API overnight]", sentiment: "Bearish",
    catalyst: "KBW Bank Index entered a bear market Dec 10; BofA guided Q4 investment-banking fees ~10% lower (Dec 9, Goldman conference) · Fed hiked Dec 9 with two more pencilled in for 2027; 2s10s +15 bp · PPI Dec 15, retail sales Dec 16 (CONFIRMED) · Q4 earnings Jan 15 BMO (EST., Nasdaq 'expected'), the morning of expiry: close before Jan 14 · ex-dividend date n/a (not sourced)",
    iv: "IV ~33.1% ATM (Jan 15; 46P 32.2%, 44P 34.0%, 42P 36.0%, 50C 29.5%, 52.5C 29.2%) · 30-day IV 30.6%, IVR 59, IV percentile 89 [OptionCharts] · earnings fall on expiry morning and every idea exits earlier, implied move n/a · 1σ to Jan 15 ±$4.65 (±10.3%)", liq: "A — 30d avg ~123k contracts/day (Thu 303k), 20d avg ~38.4M shares/day (Thu 50.4M); OI 6,699 / 12,478 on the Jan 46P/42P, 4,520 on the 44P, 34,186 / 30,895 on the 50C/52.5C; legs 3.2–8.7% wide ($0.01–0.07) at the Dec 10 close. XLF and the 40P/41P/43C strikes failed the 10% gate and are not used [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "NEW (replaces Tesla, which held flat in a −3% tape). BAC closed at $45.32, a new 52-week closing low, 9.8% under its 50-day ($50.27) and 16.6% under its 200-day ($54.35), after guiding Q4 investment-banking fees ~10% lower; the KBW Bank Index is in a bear market, KRE has fallen nine sessions in a row, and a hiking Fed with a flat curve (2s10s +15 bp) squeezes loan growth and credit quality. Its puts now pass the bid-ask gate they failed on Wednesday. Target ~$42 (0.7σ). Risk: RSI 26 is deeply oversold, the stock trades near 9–10× earnings, and any Fed speaker softening the 2027 path would spark a bank rally. Invalid on a close above $47. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Call Credit Spread", text: "Sell $50C / buy $52.5C (mids 0.35 − 0.11) · Jan 15 '27 · credit $0.24 · capital ~$226 · max profit ~$24 · BE $50.24 · R:R 1:0.11 · POP ~83% · exit +50% (buy back ~$0.12) / stop on a close through $50 or a close above $47; close by Jan 8 (7 days to expiry) — income tier: short strike ~1.01σ above spot (Δ 0.17), near the $50.27 50-day; thin credit, so size small. Close before Jan 14 (earnings Jan 15 BMO)" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $46P / sell $42P (mids 2.10 − 0.70) · Jan 15 '27 · debit $1.40 · capital ~$140 · max profit ~$260 · BE $44.60 · R:R 1:1.86 · POP ~46% · exit +75–100% (~$2.45–2.80) / stop −50% (~$0.70) or a close above $47; close by Jan 5 (10 days to expiry) — at-the-money long (Δ -0.52), short leg ~0.71σ lower at the $42 target; costs $140 per spread, so size by count, not by the cap. Close before Jan 14" },
      { profile: "Aggressive", strategy: "Bear Put Debit Spread (OTM)", text: "Buy $44P / sell $42P (mids 1.25 − 0.70) · Jan 15 '27 · debit $0.55 · capital ~$55 · max profit ~$145 · BE $43.45 · R:R 1:2.64 · POP ~36% · exit +75–100% (~$0.96–1.10) / stop −50% (~$0.28) or a close above $47; close by Jan 5 (10 days to expiry) — cheap continuation bet: needs $43.45 by expiry; IV rank 59 rules out a naked long put. Close before Jan 14" },
    ] },
  { ticker: "USO", name: "United States Oil Fund", rank: 3, spot: "$136.33 (Thu Dec 10 close, −0.65%; overnight ~$132.50, −2.81%, at 1:52 am ET) [Nasdaq historical / StockAnalysis ($136.33); Nasdaq quote API overnight]", sentiment: "Bearish",
    catalyst: "WTI −2.3% to ~$80 overnight after the US House passed a non-binding resolution to halt military action against Iran · IEA Oil Market Report TODAY Dec 11, 4:00 am ET (CONFIRMED, iea.org) · EIA weekly Dec 16 and Dec 23, 10:30 am ET (CONFIRMED, eia.gov) · no OPEC+ meeting in the window · no earnings, no dividend",
    iv: "IV ~33.4% ATM (Jan 15; 140P 33.0%, 135P 33.2%, 130P 33.7%, 125P 35.0%) · 30-day IV 32.7%, IVR 7, IV percentile 8 [OptionCharts] · no earnings, implied move n/a · 1σ to Jan 15 ±$13.7 (±10.3%) from $132.50", liq: "A — 30d avg ~105k contracts/day, 20d avg ~3.0M shares/day (Thu 1.4M); OI 3,086 / 5,227 on the Jan 140P/125P, 1,650 on the 135P, 3,643 on the 130P; legs 4.7–7.2% wide ($0.12–0.35) at the Dec 10 close. Premiums are re-estimated at the overnight price (ESTIMATE) [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED and re-struck to the overnight price (then $137.22, now $136.33 close and ~$132.50 overnight: −3.4%, working). Crude fell ~2% after Thursday's settle on a House vote to halt action against Iran, taking USO under its $133.36 20-day closing low and $133.07 200-day; Wednesday's EIA report showed larger-than-expected crude and gasoline builds, and the IEA projects a 2027 surplus near 4 mb/d. USO is 8.1% under its 50-day ($148.3) and options are cheap (IV rank 7). Target ~$119–125 (1σ). Risk: the break is overnight only and not yet a close; six Iranian attacks near Hormuz in two weeks mean one headline can add $5 to crude; the resolution is non-binding. Invalid on a close above $140. Conviction 4/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bear Put Debit Spread (ITM, wide)", text: "Buy $140P / sell $125P (mids 9.79 − 2.48; Thu-close mids 7.47 − 1.67) · Jan 15 '27 · debit $7.31 ESTIMATE · capital ~$731 · max profit ~$769 · BE $132.69 · R:R 1:1.05 · POP ~53% · exit +75% (~$12.79) / stop −50% (~$3.65) or a close above $140; close by Jan 5 (10 days to expiry) — in-the-money long (Δ -0.68) puts the breakeven at the overnight price, so it profits if USO merely fails to rebound; R:R about 1:1" },
      { profile: "Moderate", strategy: "Bear Put Debit Spread", text: "Buy $135P / sell $125P (mids 6.58 − 2.48; Thu-close mids 4.80 − 1.67) · Jan 15 '27 · debit $4.10 ESTIMATE · capital ~$410 · max profit ~$590 · BE $130.90 · R:R 1:1.44 · POP ~47% · exit +75–100% (~$7.17–8.20) / stop −50% (~$2.05) or a close above $140; close by Jan 5 (10 days to expiry) — near-the-money long (Δ -0.54), short leg ~0.55σ lower at $125; R:R above 1:1" },
      { profile: "Aggressive", strategy: "Long Put", text: "Buy $130P (mid 4.13; Thu-close mid 2.88) · Jan 15 '27 · debit $4.13 ESTIMATE · capital ~$413 · max profit open-ended to zero (~$707 at $118.80) · BE $125.87 · R:R 1:1.71 at $118.80 · POP ~33% · exit +75–100% (~$7.23–8.26) / stop −50% (~$2.06) or a close above $140; close by Jan 5 (10 days to expiry) — long put allowed because IV rank is 7 and IV percentile 8; Δ -0.40, 35 days to expiry; target is the 1σ level (~$118.80)" },
    ] },
  { ticker: "TLT", name: "iShares 20+ Year Treasury Bond ETF", rank: 4, spot: "$81.55 (Thu Dec 10 close, +0.59%; overnight ~$81.91, +0.44%, at 1:57 am ET) [Nasdaq historical / StockAnalysis ($81.55); Nasdaq quote API overnight]", sentiment: "Bullish",
    catalyst: "Rallied through the Dec 9 hike, the Dec 10 CPI and a 30-year auction (5.300%, 1.1 bp tail, 2.57 bid-to-cover) · Fed speakers today Dec 11 (CONFIRMED) · PPI Dec 15, retail sales Dec 16, 20-year reopening Dec 22, PCE Dec 23 (all CONFIRMED dates) · BoE/ECB Dec 17, BoJ Dec 18 · next FOMC Jan 26–27, after expiry · next monthly ex-dividend date n/a (not sourced), likely before expiry",
    iv: "IV ~11.2% ATM (Jan 15; 81C 11.2%, 83C 11.5%, 84C 11.9%, 79P 11.1%, 78P 11.4%) · 30-day IV 10.9%, IVR 28, IV percentile 48 [OptionCharts] · no earnings; macro data are the binaries, implied move n/a · 1σ to Jan 15 ±$2.83 (±3.5%)", liq: "A — 30d avg ~687k contracts/day (Thu 979k), 20d avg ~38.7M shares/day (Thu 49.1M); OI 49,415 / 32,485 on the Jan 79P/78P, 33,321 / 47,109 on the 81C/84C, 147,240 on the 83C; every leg 1.4–6.9% wide ($0.01–0.02) at the Dec 10 close [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "CARRIED and re-struck (then $81.07, now $81.55: +0.6%, working). Long bonds have now risen through a hawkish hike, a 0.245% core CPI and a tailed 30-year auction: the 10-year is 4.93% vs 5.08% a week ago, 2s10s is +15 bp and GDPNow is 1.5%, so the market is pricing tighter policy slowing growth, and TLT was one of the few assets up on Thursday. It is 1.6% above its 50-day ($80.25) with cheap options (IV rank 28). Target: the $83.59 200-day to $84.4 (1σ). Risk: January hike odds are still ~74%, the BoE, ECB and BoJ are all expected to hike next week, and a hot PPI or strong retail sales would send TLT back toward $79.4. Invalid on a close below $79.38 (the 20-day closing low). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Put Credit Spread", text: "Sell $79P / buy $78P (mids 0.29 − 0.15) · Jan 15 '27 · credit $0.14 · capital ~$86 · max profit ~$14 · BE $78.86 · R:R 1:0.16 · POP ~82% · exit +50% (buy back ~$0.07) / stop on a close through $79 or a close below $79.38; close by Jan 8 (7 days to expiry) — income tier: short strike ~0.90σ below spot (Δ -0.18), the nearest liquid strike to 1σ ($78.72) and just under the $79.38 20-day low; the credit is thin, so this is a small-size, high-probability position" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $81C / sell $84C (mids 1.40 − 0.36) · Jan 15 '27 · debit $1.04 · capital ~$104 · max profit ~$196 · BE $82.04 · R:R 1:1.88 · POP ~42% · exit +75–100% (~$1.82–2.08) / stop −50% (~$0.52) or a close below $79.38; close by Jan 5 (10 days to expiry) — near-the-money long (Δ 0.57), short leg ~0.87σ higher at $84, just above the $83.59 200-day; R:R near 1:2" },
      { profile: "Aggressive", strategy: "Long Call", text: "Buy $83C (mid 0.58) · Jan 15 '27 · debit $0.58 · capital ~$58 · max profit uncapped (~$80 at $84.38) · BE $83.58 · R:R 1:1.38 at $84.38 · POP ~23% · exit +75–100% (~$1.01–1.16) / stop −50% (~$0.29) or a close below $79.38; close by Jan 5 (10 days to expiry) — long call allowed because IV rank is 28 and ATM IV only 11.2%; Δ 0.31, 35 days to expiry; needs a move through the 200-day" },
    ] },
  { ticker: "META", name: "Meta Platforms", rank: 5, spot: "$649.34 (Thu Dec 10 close, −0.28%; overnight ~$640.99, −1.29%, at 1:57 am ET) [Nasdaq historical / StockAnalysis ($649.34); Nasdaq quote API overnight]", sentiment: "Bullish",
    catalyst: "Relative strength: −0.28% on a day the Nasdaq-100 fell 3.25% · Muse AI assistant launched in the EU; Stifel started at Buy ($765), Scotiabank upgraded ($750) this week · ex-dividend Mon Dec 14 ($0.525, Nasdaq) · Nasdaq-100 reconstitution effective Dec 21 (EST.) · Q4 earnings Jan 27 (EST., Nasdaq algorithm), after expiry",
    iv: "IV ~43.5% ATM (Jan 15; 620C 44.6%, 640C 43.8%, 650C 43.4%, 680C 42.5%, 720C 41.2%) · 30-day IV 43.9%, IVR 61, IV percentile 80 [OptionCharts] · no earnings before expiry, implied move n/a · 1σ to Jan 15 ±$86.3 (±13.5%) from $640.99", liq: "A — 30d avg ~442k contracts/day, 20d avg ~14.7M shares/day (Thu 14.9M); OI 5,470 / 3,581 on the Jan 620C/640C, 8,802 / 5,693 on the 650C/680C, 13,927 on the 720C; legs 3.6–7.1% wide ($0.80–2.35) at the Dec 10 close. The 550P and 540P (1σ put strikes) were over 10% wide, so no put credit spread is offered. Premiums are re-estimated at the overnight price (ESTIMATE) [Nasdaq option chain; OptionCharts; Nasdaq historical]",
    thesis: "NEW (replaces Apple, which closed under its $342 invalidation level). Meta is the megacap showing relative strength: +3.5% over five sessions while SPY fell 4.8% and QQQ 5.9%, 3.5% above its 200-day ($627.3) with RSI 54, funded by advertising cash flow rather than the debt markets now punishing Oracle and the neoclouds, and with fresh sell-side support (Stifel Buy, Scotiabank upgrade). A close above the $655.3 50-day and $660.6 targets ~$700. Risk: it is a long in a risk-off tape, it slipped 1.3% overnight and sits just under its 50-day, capex and negative free cash flow are the known bear case, and IV rank 61 is not cheap (hence spreads). Invalid on a close below $627 (the 200-day). Conviction 3/5.",
    ideas: [
      { profile: "Conservative", strategy: "Bull Call Debit Spread (ITM)", text: "Buy $620C / sell $640C (mids 47.77 − 36.40; Thu-close mids 53.67 − 41.60) · Jan 15 '27 · debit $11.37 ESTIMATE · capital ~$1,137 · max profit ~$863 · BE $631.37 · R:R 1:0.76 · POP ~52% · exit +50–70% (~$17.05–19.33; max value $20.00) / stop −50% (~$5.68) or a close below $627; close by Jan 5 (10 days to expiry) — in-the-money long (Δ 0.63) puts the breakeven ~1.5% below the overnight price, so it profits if META just holds $631; used instead of a put credit spread because the 1σ put strikes failed the width gate" },
      { profile: "Moderate", strategy: "Bull Call Debit Spread", text: "Buy $650C / sell $680C (mids 31.48 − 19.44; Thu-close mids 36.30 − 23.10) · Jan 15 '27 · debit $12.04 ESTIMATE · capital ~$1,204 · max profit ~$1,796 · BE $662.04 · R:R 1:1.49 · POP ~38% · exit +75–100% (~$21.07–24.08) / stop −50% (~$6.02) or a close below $627; close by Jan 5 (10 days to expiry) — near-the-money long (Δ 0.50), short leg ~0.45σ higher at $680, above the $660.6 20-day high; R:R near 1:1.5" },
      { profile: "Aggressive", strategy: "Bull Call Debit Spread (OTM)", text: "Buy $680C / sell $720C (mids 19.44 − 9.02; Thu-close mids 23.10 − 11.25) · Jan 15 '27 · debit $10.42 ESTIMATE · capital ~$1,042 · max profit ~$2,958 · BE $690.42 · R:R 1:2.84 · POP ~27% · exit +75–100% (~$18.23–20.84) / stop −50% (~$5.21) or a close below $627; close by Jan 5 (10 days to expiry) — pays ~2.8× on a breakout toward $720 (~0.9σ); IV rank 61 rules out a naked long call" },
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
            Snapshot <b style={{ color: "#e2e8f0" }}>Friday, Dec 11 2026 — trading day, pre-market (~2 am ET overnight session; SPY −0.33%, QQQ −0.66% at 1:57 am ET); stock and option quotes = Thu Dec 10 close, overnight prices ~1:50–1:58 am ET; USO and META premiums re-estimated (ESTIMATE)</b> · window: last 3 days → next 2 weeks ·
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
