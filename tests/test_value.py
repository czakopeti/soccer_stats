"""Value picks: the shots-and-form adjustment, the two rules, and the pick record."""
import csv
import io
import json
import unittest
from pathlib import Path

from plx import value

ROOT = Path(__file__).resolve().parents[1]
MODEL = json.loads((ROOT / "config" / "value_model.json").read_text(encoding="utf-8"))
HEAD = "Div,Date,Time,HomeTeam,AwayTeam,FTHG,FTAG,HS,AS,HST,AST,AvgH,AvgD,AvgA,MaxH,MaxD,MaxA"


def _rows(text):
    return list(csv.DictReader(io.StringIO(HEAD + "\n" + text.strip() + "\n")))


# Rules C and R are off the page but their code stays, so they are tested with their old settings.
ALL_RULES = {**MODEL["retired_rules"], **MODEL["rules"]}
MODEL_ALL = {**MODEL, "rules": ALL_RULES}

class ValueModelTest(unittest.TestCase):
    def test_chances_add_up_and_follow_shots(self):
        avg = [2.5, 3.4, 2.9]
        flat = value.chances(avg, {"sotd": MODEL["mean"]["sotd"], "shd": MODEL["mean"]["shd"], "gd": MODEL["mean"]["gd"], "form": MODEL["mean"]["form"]}, MODEL)
        better = value.chances(avg, {"sotd": 4.0, "shd": 8.0, "gd": MODEL["mean"]["gd"], "form": MODEL["mean"]["form"]}, MODEL)
        self.assertAlmostEqual(sum(flat), 1.0, places=9)
        self.assertGreater(better[0], flat[0])  # out-shooting the opponent lifts the home chance
        luckier = value.chances(avg, {"sotd": MODEL["mean"]["sotd"], "shd": MODEL["mean"]["shd"], "gd": 2.0, "form": 8}, MODEL)
        self.assertLess(luckier[0], flat[0])  # results ahead of shots are priced too high already

    def test_rule_c(self):
        avg = [3.0, 3.4, 2.4]
        p = [0.36, 0.26, 0.38]  # home edge 8% at 3.00, inside the 2.50-5.00 band
        q = value.market(avg)
        lower = [q[0] - 0.02, q[1], q[2] + 0.02]
        higher = [q[0] + 0.02, q[1], q[2] - 0.02]
        self.assertEqual([(k["rule"], k["side"]) for k in value.marks(p, avg, ALL_RULES, lower)], [("C", "1")])
        self.assertEqual(value.marks(p, avg, ALL_RULES, higher), [])  # Elo rates the home side above the market
        self.assertEqual(value.marks(p, avg, ALL_RULES, None), [])  # no Elo, no pick
        self.assertEqual(value.marks([0.33, 0.30, 0.37], avg, ALL_RULES, lower), [])  # edge below 5%

    def test_elo_method(self):
        elo = value.Elo({"newcomer": 1500, "teams": {"X": 1600, "Y": 1500}}, MODEL)
        self.assertAlmostEqual(elo.diff("X", "Y"), 200)
        we = 1 / (10 ** (-200 / 400) + 1)
        elo.add({"HomeTeam": "X", "AwayTeam": "Y", "FTHG": "3", "FTAG": "0"})
        self.assertAlmostEqual(elo.r["X"], 1600 + 20 * (14 / 8) * (1 - we))
        self.assertAlmostEqual(elo.r["X"] + elo.r["Y"], 3100)
        self.assertEqual(elo.diff("Z", "Y") + elo.r["Y"] - 100, 1500)  # a newcomer starts at the newcomer rating
        e = value.elo_chances(200, MODEL)
        self.assertAlmostEqual(sum(e), 1.0)
        self.assertGreater(e[0], e[2])

    def test_no_look_ahead_and_record(self):
        lines = []
        # Five rounds for four clubs; A always out-shoots its opponent but loses.
        pairs = [("A", "B", "C", "D"), ("A", "C", "B", "D"), ("A", "D", "B", "C"), ("B", "A", "D", "C"), ("C", "A", "D", "B")]
        for r, (h1, a1, h2, a2) in enumerate(pairs):
            d = f"{1 + 7 * r:02d}/08/2026"
            for h, a in ((h1, a1), (h2, a2)):
                a_home = h == "A"
                hs, hst = (20, 9) if a_home else (8, 3)
                as_, ast = (20, 9) if a == "A" else (8, 3)
                hg, ag = (0, 1) if a_home else (1, 0) if a == "A" else (1, 1)
                lines.append(f"E0,{d},15:00,{h},{a},{hg},{ag},{hs},{as_},{hst},{ast},2.6,3.4,2.8,2.7,3.5,3.0")
        lines.append("E0,05/09/2026,15:00,A,B,1,0,15,5,6,2,3.0,3.4,2.4,3.2,3.5,2.5")
        # Elo starts A far below the others, so it rates A lower than the market does.
        start = {"newcomer": 1500, "teams": {"A": 1100, "B": 1500, "C": 1500, "D": 1500}}
        out = value.score_league(_rows("\n".join(lines)), _rows("E0,12/09/2026,15:00,A,C,,,,,,,3.0,3.4,2.4,3.2,3.5,2.6"), "Test", MODEL_ALL, start)
        # The sixth match is the first with five matches behind each side; A out-shot everyone but lost.
        picks = [h for h in out["history"] if h["h"] == "A" and h["a"] == "B"]
        self.assertTrue(picks and all(h["side"] == "1" for h in picks))
        self.assertTrue(all(h["won"] for h in picks))
        c = next(h for h in picks if h["rule"] == "C")
        self.assertEqual(c["price"], 3.0)  # rule C is paid at the average price
        nxt = out["upcoming"][0]
        self.assertIn("p", nxt)
        self.assertIn("elo", nxt)
        s = value.summary(out["history"], "C")
        self.assertEqual((s["n"], s["won"]), (1, 1))
        self.assertEqual(value.summary(out["history"], "C", since="2026-10-01")["n"], 0)

    def test_rule_r_reverses_the_xg_away_edge(self):
        rules = ALL_RULES
        avg = [2.2, 3.4, 3.3]
        ha = [0.30, 0.31, 0.39]  # away edge 0.39 * 3.3 - 1 = 28.7%
        self.assertEqual([(k["rule"], k["side"]) for k in value.marks(None, avg, rules, None, ha)], [("R", "1")])
        self.assertEqual(value.marks(None, avg, rules, None, [0.40, 0.29, 0.31]), [])  # away edge only 2.3%
        self.assertEqual(value.marks(None, [4.2, 3.8, 1.8], rules, None, [0.15, 0.25, 0.60]), [])  # home price 4.00 or more
        self.assertEqual(value.marks(None, avg, rules, None, None), [])  # no xG odds, no pick

    def test_rule_r_in_the_record_is_paid_at_the_average_with_xg_fair_odds(self):
        rows = _rows("E0,01/08/2026,15:00,A,B,2,0,8,8,3,3,2.2,3.4,3.3,2.4,3.6,3.5")
        out = value.score_league(rows, [], "Test", MODEL_ALL, None, {("A", "B"): [0.30, 0.31, 0.39]})
        (h,) = [h for h in out["history"] if h["rule"] == "R"]
        self.assertEqual((h["side"], h["price"], h["won"], h["fair"]), ("1", 2.2, True, round(1 / 0.30, 3)))
        self.assertAlmostEqual(h["profit"], 1.2)

    def test_season_download_has_every_priced_match(self):
        rows = _rows("E0,01/08/2026,15:00,A,B,2,0,8,8,3,3,2.2,3.4,3.3,2.4,3.6,3.5\nE0,01/08/2026,17:30,C,D,1,1,8,8,3,3,2.0,3.4,3.9,2.1,3.6,4.1")
        ha = {("A", "B"): [0.30, 0.31, 0.39, 0.25, 0.30, 0.45, 0.52], ("C", "D"): [0.5, 0.3, 0.2]}
        out = value.score_league(rows, _rows("E0,08/08/2026,15:00,B,C,,,,,,,2.5,3.3,2.9,2.6,3.4,3.0"), "Test", MODEL_ALL, None, ha)
        cols = value.SEASON_COLS
        got = {(r[cols.index("h")], r[cols.index("a")]): dict(zip(cols, r)) for r in out["season"]}
        self.assertEqual(set(got), {("A", "B"), ("C", "D"), ("B", "C")})  # the unmarked draw and the next match too
        ab = got[("A", "B")]
        self.assertEqual((ab["ha"], ab["nh"], ab["o25"], ab["marks"], ab["hs"], ab["as"]), ([0.3, 0.31, 0.39], [0.25, 0.3, 0.45], 0.52, "R·1 A·2", 2, 0))
        self.assertEqual((got[("C", "D")]["nh"], got[("C", "D")]["marks"]), (None, ""))
        self.assertIsNone(got[("B", "C")]["hs"])
        # Rule R reads the home-advantage chances, rule A the ones without.
        self.assertEqual([h["rule"] for h in out["history"]], ["R", "A"])
        self.assertEqual(out["history"][1]["fair"], round(1 / 0.45, 3))

    def test_away_underdog_rule(self):
        r = {"A": {"kind": "away_dog", "min_odds": 3.0, "min_value": 0.05, "max_fair_odds": 5.0, "paid_at": "average"}}
        m = lambda avg, a: [k["rule"] + k["side"] for k in value.marks(None, avg, r, nh=[0.4, 0.3, a])]  # noqa: E731
        self.assertEqual(m([2.0, 3.5, 4.2], 1 / 4.0), ["A2"])     # 4.20 / 4.00 = +5%
        self.assertEqual(m([2.0, 3.5, 4.19], 1 / 4.0), [])        # just under 5%
        self.assertEqual(m([2.0, 3.5, 2.99], 1 / 2.5), [])        # under 3.00
        self.assertEqual(m([3.2, 3.5, 3.1], 1 / 2.5), [])         # away is not the underdog
        self.assertEqual(m([1.3, 6.0, 9.0], 1 / 5.01), [])        # fair odds above 5.00
        self.assertEqual(m([1.3, 6.0, 9.0], 1 / 5.0), ["A2"])

    def test_bookmaker_prices_are_keyed_by_our_names(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp)
            (src / "E0.csv").write_text(HEAD + "\nE0,01/08/2026,15:00,Man United,Tottenham,1,0,9,9,3,3,2.10,3.50,3.40,2.2,3.6,3.5\n", encoding="utf-8")
            fx = _rows("E0,12/09/2026,15:00,Tottenham,Man United,,,,,,,2.50,3.40,2.80,2.6,3.5,2.9")
            book = value.bookmaker_prices(src, fx, {"divisions": {"E0": "Premier League"}}, {"E0": {"Man Utd": "Man United", "Spurs": "Tottenham"}})
        self.assertEqual(book, {"Premier League": {"Man Utd|Spurs": [2.1, 3.5, 3.4], "Spurs|Man Utd": [2.5, 3.4, 2.8]}})

    def test_kickoff_is_uk_time(self):
        self.assertEqual(value._iso(value.kickoff("07/11/2026", "17:30")), "2026-11-07T17:30Z")
        self.assertEqual(value._iso(value.kickoff("01/08/2026", "17:30")), "2026-08-01T16:30Z")


if __name__ == "__main__":
    unittest.main()
