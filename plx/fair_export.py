"""Every match of the season as the fair-odds pages show it, for the Excel download on odds.html.

The Premier League comes from the PL X-ray data (the same model, run here as the browser runs it:
a played match from the ratings before its gameweek, a coming one from the latest ratings), the other
four leagues from data/leagues.json. Bookmaker prices are the ones the pages show.
"""
from __future__ import annotations

COLS = ["lg", "t", "h", "a", "p", "xg", "ha", "hxg", "o25", "book", "hs", "as", "fb"]


def _r(v, d=4):
    return round(v, d) if v is not None else None


def premier_league(pl: dict, book: dict | None) -> list[list]:
    from plx.strength import predict, ratings

    c, der = pl["cfg"], pl["derived"]
    hg = {"home_factor": der["home_factor"], "away_factor": der["away_factor"]}
    teams = list(pl["short"])
    rho, mg, last = c["prediction"]["dixon_coles_rho"], c["prediction"]["max_goals"], int(pl["gw"])
    cache: dict = {}

    def rt(upto: int, home: bool) -> dict:
        k = (upto, home)
        if k not in cache:
            cache[k] = ratings(pl["matches"], teams, pl["prior"], upto, c["ratings"], c["ratings"]["goal_level_prior"], hg if home else None)
        return cache[k]

    played = {(m["h"], m["a"]): m for m in pl["matches"]}
    out = []
    for f in pl["fx"]:
        gw, h, a, ko = int(f[0]), f[1], f[2], f[3]
        m = played.get((h, a))
        upto = int(m["gw"]) - 1 if m else last
        p, q = predict(h, a, rt(upto, False), rho, mg), predict(h, a, rt(upto, True), rho, mg)
        t = (ko or (m["date"] + "T00:00:00Z" if m else None))
        if not t:
            continue
        out.append(["Premier League", t[:16] + "Z", h, a, [_r(p["pw"]), _r(p["pd"]), _r(p["pl"])], [_r(p["lh"], 2), _r(p["la"], 2)],
                    [_r(q["pw"]), _r(q["pd"]), _r(q["pl"])], [_r(q["lh"], 2), _r(q["la"], 2)], _r(p["o25"]),
                    (book or {}).get(f"{h}|{a}"), m["hs"] if m else None, m["as"] if m else None, False])
    return out


def other_leagues(leagues: dict) -> list[list]:
    out = []
    for lg in leagues.get("leagues", []):
        book = lg.get("book") or {}
        for rd in lg["rounds"]:
            for m in rd["matches"]:
                has_ha = m.get("hw") is not None
                out.append([lg["label"], m["dt"].replace(" ", "T")[:16] + "Z", m["h"], m["a"], [m["pw"], m["pd"], m["pl"]],
                            [_r(m["lh"], 2), _r(m["la"], 2)], [m["hw"], m["hd"], m["hl"]] if has_ha else None,
                            [_r(m["hlh"], 2), _r(m["hla"], 2)] if has_ha else None, m.get("o25"), book.get(f"{m['h']}|{m['a']}"),
                            m.get("hs"), m.get("as"), bool(m.get("fb"))])
    return out


def build(pl: dict | None, leagues: dict | None, pl_book: dict | None) -> dict:
    rows = (premier_league(pl, pl_book) if pl and pl.get("derived") else []) + (other_leagues(leagues) if leagues else [])
    rows.sort(key=lambda r: (r[1], r[0], r[2]))
    return {"season": (pl or leagues or {}).get("season"), "cols": COLS, "rows": rows}
