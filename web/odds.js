(() => {
/* Fair odds for the other leagues. Data: data/leagues.json, built by plx/leagues.py. */
const D = JSON.parse(document.getElementById("data").textContent);
const app = document.getElementById("app");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const odd = (p) => (p > 0 ? (1 / p).toFixed(2) : "–");
const pc = (p) => Math.round(p * 100) + "%";
const pp = (x) => { const r = Math.round(x * 1000) / 10; return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toFixed(1); };
// The bookmakers' average 1 · X · 2, the chances in it with the margin taken out, and our home-advantage chance minus theirs.
function bookCells(m, book) {
  const b = book && book[m.h + "|" + m.a];
  if (!b || m.hw == null) return `<td class="mono">–</td><td class="mono">–</td><td class="mono">–</td>`;
  const inv = b.map((o) => 1 / o), s = inv[0] + inv[1] + inv[2], q = inv.map((v) => v / s);
  const g = [m.hw - q[0], m.hd - q[1], m.hl - q[2]].map((x) => `<span style="${x >= 0.05 ? "color:var(--good)" : ""}">${pp(x)}</span>`);
  return `<td class="mono">${b.map((o) => o.toFixed(2)).join(" · ")}</td><td class="mono">${q.map(pc).join(" · ")}</td><td class="mono">${g.join(" · ")}</td>`;
}
/* ---------- Excel download: every match of the season in all five leagues, as on this page ---------- */
const z2 = (n) => String(n).padStart(2, "0");
const local = (t) => { const d = new Date(t); return `${d.getFullYear()}-${z2(d.getMonth() + 1)}-${z2(d.getDate())} ${z2(d.getHours())}:${z2(d.getMinutes())}`; };
const n2 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 100) / 100);
const n1 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 10) / 10);
const fo = (p) => (p > 0 ? n2(1 / p) : null);
function xlRows(F) {
  const ix = Object.fromEntries(F.cols.map((k, i) => [k, i]));
  return F.rows.map((r) => {
    const g = (k) => r[ix[k]], p = g("p"), xg = g("xg"), ha = g("ha"), hxg = g("hxg"), b = g("book"), hs = g("hs"), as = g("as");
    const q = b ? (() => { const v = b.map((o) => 1 / o), s = v[0] + v[1] + v[2]; return v.map((x) => x / s); })() : null, o = {};
    o["League"] = g("lg"); o["Kickoff (your time)"] = local(g("t")); o["Home"] = g("h"); o["Away"] = g("a");
    ["1", "X", "2"].forEach((s, i) => { o["Fair odds " + s] = p ? fo(p[i]) : null; });
    o["Expected goals home"] = xg ? xg[0] : null; o["Expected goals away"] = xg ? xg[1] : null;
    ["1", "X", "2"].forEach((s, i) => { o["With home adv. " + s] = ha ? fo(ha[i]) : null; });
    o["Exp. goals home (home adv.)"] = hxg ? hxg[0] : null; o["Exp. goals away (home adv.)"] = hxg ? hxg[1] : null;
    ["1", "X", "2"].forEach((s, i) => { o["Bookmakers " + s] = b ? b[i] : null; });
    ["1", "X", "2"].forEach((s, i) => { o["Bookmaker % " + s] = q ? n1(q[i] * 100) : null; });
    ["1", "X", "2"].forEach((s, i) => { o["Gap (points) " + s] = q && ha ? n1((ha[i] - q[i]) * 100) : null; });
    o["Over 2.5 %"] = g("o25") != null ? n1(g("o25") * 100) : null;
    o["Home goals"] = hs ?? null; o["Away goals"] = as ?? null; o["Result"] = hs == null ? "" : hs > as ? "1" : hs === as ? "X" : "2";
    o["xG from football-data"] = g("fb") ? "yes" : "";
    return o;
  });
}
const XL_NOTES = [
  ["Kickoff (your time)", "Kickoff in the time zone of the device that downloaded the file."],
  ["Fair odds 1 · X · 2", "Our odds, 1 ÷ chance, no margin, no home advantage (the tested model). A played match uses the prediction made before its round; a coming one the latest ratings."],
  ["Expected goals", "The goals the model expects for each side."],
  ["With home adv. 1 · X · 2", "The same model with home advantage put back in, with its expected goals."],
  ["Bookmakers 1 · X · 2", "The average price across bookmakers from football-data.co.uk, collected on Tuesday for midweek games and on Friday for the weekend. Empty: not out yet."],
  ["Bookmaker % 1 · X · 2", "The chances in those prices with the margin taken out."],
  ["Gap (points) 1 · X · 2", "Our chance with home advantage minus the bookmakers', in percentage points."],
  ["Over 2.5 %", "Our chance of three or more goals."],
  ["Result", "1, X or 2 at full time. Empty: not played yet."],
  ["xG from football-data", "yes: Understat had not published the match, so football-data.co.uk xG was used (the * on the page)."],
];
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("Could not load " + src)); document.head.appendChild(s); }); }
async function exportExcel(btn) {
  const was = btn.textContent;
  btn.disabled = true; btn.textContent = "Preparing…";
  try {
    const [F] = await Promise.all([fetch("fair_odds_season.json", { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error("season file " + r.status); return r.json(); }),
      window.XLSX ? null : loadScript("https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js")]);
    const X = window.XLSX, wb = X.utils.book_new(), rows = xlRows(F);
    const add = (rs, name, w) => { const ws = X.utils.json_to_sheet(rs); if (rs.length) { ws["!cols"] = Object.keys(rs[0]).map((k) => ({ wch: w[k] || Math.max(8, Math.min(14, k.length + 1)) })); ws["!autofilter"] = { ref: ws["!ref"] }; } X.utils.book_append_sheet(wb, ws, name); };
    const W = { "League": 15, "Kickoff (your time)": 17, "Home": 18, "Away": 18 };
    add(rows, "All leagues", W);
    for (const lg of [...new Set(rows.map((r) => r.League))]) add(rows.filter((r) => r.League === lg), lg.slice(0, 31), W);
    add(XL_NOTES.map(([c, w]) => ({ "Column": c, "What it is": w })), "Columns", { "Column": 26, "What it is": 120 });
    const out = X.write(wb, { bookType: "xlsx", type: "array" });
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    a.href = url; a.download = `fair_odds_${String(F.season || D.season).replace(/[^0-9A-Za-z]+/g, "-")}.xlsx`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    btn.textContent = was;
  } catch (err) {
    btn.textContent = "Download failed, try again";
    console.error(err);
  } finally { btn.disabled = false; }
}
const S = { lg: 0, r: null };
try { const s = JSON.parse(localStorage.getItem("plx-odds") || "{}"); if (Number.isInteger(s.lg) && s.lg < D.leagues.length) S.lg = s.lg; } catch (e) { /* storage blocked */ }
function save() { try { localStorage.setItem("plx-odds", JSON.stringify({ lg: S.lg })); } catch (e) { /* storage blocked */ } }
function day(dt) { const d = new Date(dt.replace(" ", "T") + "Z"); return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" }); }
function dayISO(d) { return d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : "–"; }
function span(x) { const ds = x.matches.map((m) => m.dt).sort(), a = day(ds[0]), b = day(ds[ds.length - 1]); return a === b ? a : `${a} – ${b}`; }
function render() {
  const L = D.leagues[S.lg];
  const rounds = L.rounds.map((x) => x.r);
  if (S.r == null || !rounds.includes(S.r)) S.r = L.next_round || rounds[rounds.length - 1];
  const R = L.rounds.find((x) => x.r === S.r);
  const done = R.matches.filter((m) => m.hs != null);
  const fav = done.filter((m) => { const p = [m.pw, m.pd, m.pl], i = p.indexOf(Math.max(...p)), res = m.hs > m.as ? 0 : m.hs === m.as ? 1 : 2; return i === res; }).length;
  app.innerHTML = `
  <section class="sec" style="padding-top:18px"><span class="kicker">PL X-ray · ${esc(D.season)}</span>
    <h2 style="font-family:var(--f-display);font-weight:900;font-size:clamp(34px,8vw,64px);line-height:.95;text-transform:uppercase;margin-top:6px">Fair odds</h2>
    <p class="note" style="margin-top:8px">The same model as the Premier League forecast. Each round is predicted only from the rounds before it, using match xG and goals (50/50), with recent matches counting for more. Early rounds lean on pre-season strength. The main odds use no home advantage, as tested. The column with home advantage puts it back in, to compare with bookmaker prices. Fair odds are 1 ÷ chance, with no bookmaker margin. <a href="index.html" style="color:var(--ink)">Back to the Premier League</a> · <a href="value.html" style="color:var(--ink)">Value picks</a></p>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px"><button type="button" data-xl style="background:var(--panel);color:var(--ink);border:1px solid var(--faint);border-radius:8px;padding:6px 12px;font:inherit;font-weight:600;cursor:pointer">Download Excel · whole season</button><span class="note">Every match of all five leagues, the Premier League included, with the columns below, from the first round to the last.</span></div></section>
  <section class="sec"><div class="tabs" role="tablist">${D.leagues.map((l, i) => `<button role="tab" aria-selected="${i === S.lg}" data-lg="${i}">${esc(l.label)}</button>`).join("")}</div>
    <div class="row" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px"><span class="kicker">Matches</span>
      <select id="rd" style="background:var(--panel);border:1px solid var(--faint);border-radius:8px;padding:5px 8px">${L.rounds.map((x) => `<option value="${x.r}" ${x.r === S.r ? "selected" : ""}>${span(x)}${x.r === L.next_round ? " (next)" : ""}</option>`).join("")}</select>
      ${done.length ? `<span class="note">Favourite won ${fav} of ${done.length}</span>` : ""}</div>
    <div class="panel" style="margin-top:12px"><div class="tw"><table class="probs"><thead><tr><th class="l">Match</th><th>1</th><th>X</th><th>2</th><th>Expected goals</th><th>With home advantage<br>1 · X · 2</th><th>Bookmakers<br>1 · X · 2</th><th>Bookmaker %<br>1 · X · 2</th><th>Gap (points)<br>1 · X · 2</th><th>Over 2.5</th><th>Result</th></tr></thead><tbody>
    ${R.matches.map((m) => `<tr><td class="l"><span class="note" style="display:block">${day(m.dt)}</span><b>${esc(m.h)}</b> – <b>${esc(m.a)}</b></td><td class="mono">${odd(m.pw)}</td><td class="mono">${odd(m.pd)}</td><td class="mono">${odd(m.pl)}</td><td class="mono">${m.lh.toFixed(2)}–${m.la.toFixed(2)}</td><td class="mono">${m.hw != null ? `${odd(m.hw)} · ${odd(m.hd)} · ${odd(m.hl)}<span class="note" style="display:block">${m.hlh.toFixed(2)}–${m.hla.toFixed(2)}</span>` : "–"}</td>${bookCells(m, L.book)}<td class="mono">${pc(m.o25)}</td><td class="mono">${m.hs != null ? m.hs + "–" + m.as + (m.fb ? "*" : "") : "–"}</td></tr>`).join("")}
    </tbody></table></div></div>
    <p class="note" style="margin-top:10px">Every column reads home, draw, away, like the match and the result. Bookmakers: the average price across bookmakers from football-data.co.uk, collected on Tuesday for midweek games and on Friday for the weekend. Bookmaker %: the chances in those prices with the margin taken out (1 ÷ odds, scaled to add up to 100%). Gap: our chance with home advantage minus the bookmakers', in percentage points; green from +5 points.</p>
    ${L.home_adv ? `<p class="note" style="margin-top:10px">Home advantage in ${esc(L.label)} at the moment: the home side gets ${Math.round((L.home_adv - 1) * 100)}% more expected goals and the away side ${Math.round((1 - 1 / L.home_adv) * 100)}% fewer, from this season's home and away scoring steadied by the three seasons before.</p>` : ""}
    ${L.postponed && L.postponed.length ? `<p class="note" style="margin-top:10px">Postponed, waiting for a new date: ${L.postponed.map((m) => esc(m.h) + " – " + esc(m.a)).join(", ")}.</p>` : ""}
    ${L.source && L.source.understat === "kept" ? `<p class="note" style="margin-top:10px">Understat, the usual xG source, did not answer on this update, so its last copy (results through ${esc(dayISO(L.source.through))}) is used.${L.source.filled ? ` ${L.source.filled} ${L.source.filled === 1 ? "match" : "matches"} played since then, marked *, ${L.source.filled === 1 ? "comes" : "come"} from football-data.co.uk, with xG rescaled by ${Number(L.source.scale).toFixed(2)} to Understat's level (measured on ${L.source.overlap} matches both sources have).` : ""} Understat's own data replaces this as soon as it is back.</p>` : ""}
    <p class="note" style="margin-top:10px">Matches are grouped by kickoff: a group closes when a club would play twice in it, or after a gap of more than two and a half days. A group can differ from the official matchday. Data: match xG from Understat, refreshed weekly. The model does not know about injuries, suspensions or a change of manager.</p></section>`;
}
app.addEventListener("click", (e) => { const x = e.target.closest("[data-xl]"); if (x) { if (!x.disabled) exportExcel(x); return; } const b = e.target.closest("[data-lg]"); if (!b) return; S.lg = +b.dataset.lg; S.r = null; save(); render(); });
app.addEventListener("change", (e) => { if (e.target.id === "rd") { S.r = +e.target.value; render(); } });
render();
window.__odds = { S, render };
})();
