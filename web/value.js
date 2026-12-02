(() => {
/* Value picks: the bookmaker average adjusted by recent shots and form. Data: built by plx/value.py. */
const D = JSON.parse(document.getElementById("data").textContent);
const app = document.getElementById("app");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const o2 = (x) => (x ? Number(x).toFixed(2) : "–");
const fair = (p) => (p > 0 ? (1 / p).toFixed(2) : "–");
const pct = (x, d = 1) => (x == null ? "–" : (x > 0 ? "+" : "") + (x * 100).toFixed(d) + "%");
const sgn = (x) => (x > 0 ? "+" : "") + Number(x).toFixed(2);
const S = { only: false };
try { const s = JSON.parse(localStorage.getItem("plx-value2") || "{}"); S.only = !!s.only; } catch (e) { /* storage blocked */ }
const save = () => { try { localStorage.setItem("plx-value2", JSON.stringify({ only: S.only })); } catch (e) { /* storage blocked */ } };
const when = (t) => new Date(t).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dayOf = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const R = D.rules;
const ruleText = (r) => r.kind === "reverse" || r.kind === "away_dog" ? esc(r.what) + " Measured at the average price." : `Edge at least ${Math.round(r.min_edge * 100)}%${r.min_odds ? `, average price ${o2(r.min_odds)}–${o2(r.max_odds)}` : ""}${r.elo_not_higher ? ", and our Elo rating gives that side no more than the bookmakers do" : ""}. Measured at the ${r.paid_at === "best" ? "best price on offer" : "average price"}.`;
const KEYS = Object.keys(R);
const mark = (m) => (m.marks || []).map((k) => `<span style="display:inline-block;padding:1px 7px;border-radius:6px;background:var(--gold);color:var(--bg);font-weight:700;margin-left:4px">${k.rule} · ${k.side}</span>`).join("");
/* ---------- Excel download: every priced match of the season, and every pick ---------- */
// Kickoff in the viewer's own time zone, as yyyy-mm-dd hh:mm.
const BUD = (t) => { const d = new Date(t), z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; };
const r2 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 100) / 100);
const r1 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 10) / 10);
const inv = (p) => (p > 0 ? r2(1 / p) : null);
const noMargin = (o) => { const v = o.map((x) => 1 / x), s = v[0] + v[1] + v[2]; return v.map((x) => x / s); };
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("Could not load " + src)); document.head.appendChild(s); }); }
function matchRows(F) {
  const ix = Object.fromEntries(F.season_cols.map((k, i) => [k, i]));
  return F.season_rows.map((r) => {
    const g = (k) => r[ix[k]], avg = g("avg"), best = g("best") || [], ha = g("ha"), nh = g("nh"), p = g("p"), elo = g("elo"), x = g("x") || {}, hs = g("hs"), as = g("as");
    const q = avg ? noMargin(avg) : null, o = {};
    o["League"] = g("lg"); o["Kickoff (your time)"] = BUD(g("t")); o["Home"] = g("h"); o["Away"] = g("a");
    ["1", "X", "2"].forEach((s, i) => { o["Avg odds " + s] = avg ? avg[i] : null; });
    ["1", "X", "2"].forEach((s, i) => { o["Best odds " + s] = best[i] || null; });
    ["1", "X", "2"].forEach((s, i) => { o["Bookmaker % " + s] = q ? r1(q[i] * 100) : null; });
    ["1", "X", "2"].forEach((s, i) => { o["xG fair odds " + s] = nh ? inv(nh[i]) : null; });
    ["1", "X", "2"].forEach((s, i) => { o["xG fair odds with home adv. " + s] = ha ? inv(ha[i]) : null; });
    ["1", "X", "2"].forEach((s, i) => { o["Gap (points) " + s] = ha && q ? r1((ha[i] - q[i]) * 100) : null; });
    o["xG over 2.5 %"] = g("o25") != null ? r1(g("o25") * 100) : null;
    ["1", "X", "2"].forEach((s, i) => { o["Shots-and-form fair odds " + s] = p ? inv(p[i]) : null; });
    o["Shots-and-form edge 1 %"] = p && avg ? r1((p[0] * avg[0] - 1) * 100) : null;
    o["Shots-and-form edge 2 %"] = p && avg ? r1((p[2] * avg[2] - 1) * 100) : null;
    ["1", "X", "2"].forEach((s, i) => { o["Elo % " + s] = elo ? r1(elo[i] * 100) : null; });
    o["Shots on target diff (last 8)"] = x.sotd ?? null; o["Shots diff (last 8)"] = x.shd ?? null; o["Goal diff (last 8)"] = x.gd ?? null; o["Form points diff (last 5)"] = x.form ?? null;
    o["Marked"] = g("marks") || ""; o["Home goals"] = hs; o["Away goals"] = as;
    o["Result"] = hs == null ? "" : hs > as ? "1" : hs === as ? "X" : "2";
    return o;
  });
}
function pickRows() {
  let run = 0;
  return [...D.history].sort((a, b) => (a.t < b.t ? -1 : 1)).map((h) => { run += h.profit; return {
    "League": h.lg, "Kickoff (your time)": BUD(h.t), "Home": h.h, "Away": h.a, "Rule": h.rule, "Side": h.side, "Our odds": r2(h.fair), "Price": h.price,
    "Edge %": r1(h.edge * 100), "Home goals": h.hs, "Away goals": h.as, "Won": h.won ? "yes" : "no", "Profit (units)": r2(h.profit), "Running (units)": r2(run),
    "Live test": h.t.slice(0, 10) >= ((D.tracking || {})[h.rule] || D.tracking_from) ? "yes" : "no" }; });
}
const COLUMN_NOTES = [
  ["Kickoff (your time)", "Kickoff in the time zone of the device that downloaded the file."],
  ["Avg odds 1 · X · 2", "The average price across bookmakers (football-data.co.uk), collected one to three days before kickoff. 1 = home win, X = draw, 2 = away win."],
  ["Best odds 1 · X · 2", "The best price on offer at the same time."],
  ["Bookmaker % 1 · X · 2", "The chances in the average prices with the margin taken out."],
  ["xG fair odds 1 · X · 2", "Our xG model, without home advantage: the main fair odds on the Premier League and Fair odds pages. Played matches use the prediction made before their round."],
  ["xG fair odds with home adv. 1 · X · 2", "The same model with home advantage put back in (rule R uses these)."],
  ["Gap (points) 1 · X · 2", "Our chance with home advantage minus the bookmakers', in percentage points."],
  ["xG over 2.5 %", "Our chance of three or more goals."],
  ["Shots-and-form fair odds 1 · X · 2", "The bookmaker average shifted by recent shots and form (rule C). Empty: one side had played fewer than five league matches."],
  ["Shots-and-form edge 1 / 2 %", "Shots-and-form chance × average price − 1, for the home and the away win."],
  ["Elo % 1 · X · 2", "The chances from Elo ratings, which only see results."],
  ["Shots on target diff (last 8)", "Home side's shots on target for minus against, average of its last 8 league matches, minus the same for the away side. The other three inputs work the same way."],
  ["Marked", "The value rules that marked the match, and the side."],
  ["Result", "1, X or 2 at full time. Empty: not played yet (only matches with prices out are listed)."],
  ["Picks sheet", "Every pick of the rules this season: one unit a bet at the price shown. Live test = after the rule's tracking start."],
];
async function exportExcel(btn) {
  const was = btn.textContent;
  btn.disabled = true; btn.textContent = "Preparing…";
  try {
    const [F] = await Promise.all([fetch(D.season_file, { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error("season file " + r.status); return r.json(); }),
      window.XLSX ? null : loadScript("https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js")]);
    const X = window.XLSX, wb = X.utils.book_new();
    const add = (rows, name, widths) => { const ws = X.utils.json_to_sheet(rows); if (rows.length) ws["!cols"] = Object.keys(rows[0]).map((k) => ({ wch: widths[k] || Math.max(8, Math.min(16, k.length + 1)) })); ws["!autofilter"] = rows.length ? { ref: ws["!ref"] } : undefined; X.utils.book_append_sheet(wb, ws, name); };
    add(matchRows(F), "Matches", { "League": 15, "Kickoff (your time)": 17, "Home": 18, "Away": 18, "Marked": 10 });
    add(pickRows(), "Picks", { "League": 15, "Kickoff (your time)": 17, "Home": 18, "Away": 18 });
    add(COLUMN_NOTES.map(([c, w]) => ({ "Column": c, "What it is": w })), "Columns", { "Column": 34, "What it is": 120 });
    const out = X.write(wb, { bookType: "xlsx", type: "array" });
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    a.href = url; a.download = `top5_betting_${String(D.season).replace(/[^0-9A-Za-z]+/g, "-")}.xlsx`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    btn.textContent = was;
  } catch (err) {
    btn.textContent = "Download failed, try again";
    console.error(err);
  } finally { btn.disabled = false; }
}
const xlBtn = () => (D.season_file ? `<button type="button" class="xl" data-xl style="background:var(--panel);color:var(--ink);border:1px solid var(--faint);border-radius:8px;padding:6px 12px;font:inherit;font-weight:600;cursor:pointer">Download Excel · whole season</button>` : "");
function line(s) { return s.n ? `${s.n} bets, ${s.won} won, <b>${sgn(s.profit)}</b> units (${pct(s.roi)})` : "no bets yet"; }
function render() {
  const up = D.upcoming.filter((m) => !S.only || (m.marks && m.marks.length));
  const nMarked = D.upcoming.filter((m) => m.marks && m.marks.length).length;
  let run = 0;
  const hist = [...D.history].reverse().map((h) => { run += h.profit; return { ...h, run }; }).reverse();
  app.innerHTML = `
  <section class="sec" style="padding-top:18px"><span class="kicker">PL X-ray · ${esc(D.season)}</span>
    <h2 style="font-family:var(--f-display);font-weight:900;font-size:clamp(34px,8vw,64px);line-height:.95;text-transform:uppercase;margin-top:6px">Value picks</h2>
    <p class="note" style="margin-top:8px">The bookmakers price recent results a little too strongly and recent shots a little too weakly. We start from their average price, with the margin taken out, and shift it by each side's last eight league matches: shots on target, shots, goals, and points from the last five. Edge is our chance × the average price − 1. A second check uses Elo, which only sees results: when Elo rates a side higher than the bookmakers do, the bookmakers have usually seen something Elo has not, so a pick needs Elo to rate it no higher. Only home and away wins are marked. <a href="index.html" style="color:var(--ink)">Premier League</a> · <a href="odds.html" style="color:var(--ink)">Fair odds</a></p>
    ${D.season_file ? `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px">${xlBtn()}<span class="note">All five leagues from the first round: bookmaker prices, our odds, the rules' marks and results, plus every pick.</span></div>` : ""}</section>
  <section class="sec"><h3 class="kicker">${KEYS.length === 1 ? "The rule" : "The rules"}</h3>
    <div style="display:flex;gap:12px;flex-wrap:wrap">
    ${KEYS.map((k) => `<div class="panel" style="padding:14px 16px;flex:1 1 280px"><span style="align-self:flex-start;display:inline-block;padding:1px 9px;border-radius:6px;background:var(--gold);color:var(--bg);font-weight:800">${k}</span>
      <p class="note" style="margin-top:8px">${ruleText(R[k])}</p>
      ${R[k].found_on ? `<p class="note" style="margin-top:6px">Older seasons it was found on: ${R[k].found_on.bets} bets, ${sgn(R[k].found_on.units)} units (${pct(R[k].found_on.return)}), up in ${esc(R[k].found_on.seasons_up)} seasons.</p>` : ""}
      ${R[k].checked ? `<p class="note" style="margin-top:6px">Later seasons, used only to check it: ${R[k].checked.bets} bets, ${sgn(R[k].checked.units)} units (${pct(R[k].checked.return)}), up in ${esc(R[k].checked.seasons_up)} seasons.</p>` : ""}
      ${R[k].found_text ? `<p class="note" style="margin-top:6px">${esc(R[k].found_text)}</p>` : ""}
      <p class="note" style="margin-top:6px">From ${dayOf((D.tracking || {})[k] || D.tracking_from)}, the real test: ${line(D.summary[k].test)}.</p>
      <p class="note" style="margin-top:6px">This season so far: ${line(D.summary[k].season)}.</p></div>`).join("")}
    </div>
    <p class="note">${esc(D.model.trained_on)} ${esc(D.model.checked_on)} A season of a few dozen bets can easily end in the red even if the rule works; judge it over hundreds. Your bookmaker may pay less than the average: a pick only holds if your price is at least our fair odds × (1 + the rule's edge).</p></section>
  <section class="sec"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><h3 class="kicker" style="margin:0">Next matches</h3>
    <span class="note">${nMarked} marked of ${D.upcoming.length}</span>
    <label class="note" style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="only" ${S.only ? "checked" : ""}> Only marked</label></div>
    <div class="panel"><div class="tw"><table class="probs"><thead><tr><th class="l">Match</th><th>Average 1 · X · 2</th><th>Our odds 1 · X · 2</th><th>Edge 1 / 2</th><th>xG odds 1 · X · 2</th><th>xG edge on 2</th><th>Fair odds 2 · value</th><th>Mark</th></tr></thead><tbody>
    ${up.map((m) => `<tr${m.marks && m.marks.length ? ' style="background:var(--panel2)"' : ""}><td class="l"><span class="note" style="display:block">${esc(m.lg)} · ${esc(when(m.t))}</span><b>${esc(m.h)}</b> – <b>${esc(m.a)}</b></td>
      <td class="mono">${m.avg ? m.avg.map(o2).join(" · ") : "–"}</td><td class="mono">${m.p ? m.p.map(fair).join(" · ") : "–"}</td>
      <td class="mono">${m.edge ? pct(m.edge[0]) + " / " + pct(m.edge[1]) : "–"}</td>
      <td class="mono">${m.ha ? m.ha.map(fair).join(" · ") : "–"}</td><td class="mono">${m.ha && m.avg ? pct(m.ha[2] * m.avg[2] - 1) : "–"}</td><td class="mono">${m.nh && m.avg ? fair(m.nh[2]) + " · " + pct(m.avg[2] / (Math.round(100 / m.nh[2]) / 100) - 1) : "–"}</td><td class="mono" style="white-space:nowrap">${mark(m)}</td></tr>`).join("") || `<tr><td class="l" colspan="8">${D.upcoming.length ? "No match is marked." : "Prices for the next matches are not out yet. They usually appear on Tuesday for midweek games and on Friday for the weekend."}</td></tr>`}
    </tbody></table></div></div>
    <p class="note">Mark: the rule and the side, 1 = home win, 2 = away win. "Our odds" is the shots-and-form model (rule C); "–" there: one side has played fewer than five league matches this season. "xG odds" are the home-advantage fair odds from the Premier League and Fair odds pages (rule R); a big edge on the away side there marks the home side. "Fair odds 2" is the main fair odds for the away win from the Fair odds page, without home advantage, and value is the average away price ÷ those odds − 1 (rule A).</p></section>
  <section class="sec"><h3 class="kicker">Every pick so far</h3>
    ${hist.length ? `<div class="panel"><div class="tw"><table class="probs"><thead><tr><th class="l">Match</th><th>Pick</th><th>Our odds</th><th>Price</th><th>Result</th><th>Profit</th><th>Running</th></tr></thead><tbody>
    ${hist.map((h) => `<tr><td class="l"><span class="note" style="display:block">${esc(h.lg)} · ${esc(when(h.t))}${h.t.slice(0, 10) >= ((D.tracking || {})[h.rule] || D.tracking_from) ? " · test" : ""}</span><b>${esc(h.h)}</b> – <b>${esc(h.a)}</b></td>
      <td class="mono">${h.rule} · ${h.side}</td><td class="mono">${o2(h.fair)}</td><td class="mono">${o2(h.price)}</td><td class="mono">${h.hs}–${h.as}</td>
      <td class="mono" style="color:var(${h.won ? "--good" : "--bad"})">${sgn(h.profit)}</td><td class="mono">${sgn(h.run)}</td></tr>`).join("")}
    </tbody></table></div></div>` : `<p class="note">No picks yet this season.</p>`}
    <p class="note">One unit a bet, at the price collected one to three days before kickoff. "Running" adds up every pick from the start of the season. Prices and results: football-data.co.uk. Updated ${esc(new Date(D.updated).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}.${D.problems && D.problems.length ? ` Problems on this update: ${D.problems.map(esc).join("; ")}.` : ""}</p></section>`;
}
app.addEventListener("click", (e) => { const b = e.target.closest("[data-xl]"); if (b && !b.disabled) exportExcel(b); });
app.addEventListener("change", (e) => { if (e.target.id === "only") { S.only = e.target.checked; save(); render(); } });
render();
window.__value = { S, render };
})();
