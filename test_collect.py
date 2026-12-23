"""Unit tests for Carol Pages resilient TapTap ranking collector."""

from __future__ import annotations

import unittest
from dataclasses import dataclass
from typing import Any
from urllib.parse import parse_qs, urlparse

from collect import ResilientRankingMixin


@dataclass
class DummyResult:
    ok: bool
    data: dict[str, Any] | None = None
    error: str | None = None
    attempts: int = 1


class StubTapClient(ResilientRankingMixin):
    base_url = "https://www.taptap.cn/webapiv2/app-top/v2/hits"
    headers = {"Accept": "application/json"}
    rank_types = {"hot": "热门榜", "sell": "热卖榜"}
    result_cls = DummyResult

    def __init__(self, responses: list[tuple[dict | None, str | None, int]], *, chart_retries: int = 2) -> None:
        self._responses = iter(responses)
        self.max_pages = 100
        self.page_size = 15
        self.chart_retries = chart_retries
        self.max_stable_shortfall = 2
        self.min_total_for_shortfall = 50
        self.sleeps: list[float] = []

    @staticmethod
    def _x_ua(platform: str) -> str:
        return f"DS={'iOS' if platform == 'ios' else 'Android'}"

    @staticmethod
    def _next_offset(next_page: object, current_offset: int) -> int | None:
        if not isinstance(next_page, str) or not next_page:
            return None
        value = int(parse_qs(urlparse(next_page).query)["from"][0])
        return value if value > current_offset else None

    def sleep(self, seconds: float) -> None:
        self.sleeps.append(seconds)

    def _get_json(self, _request: Any) -> tuple[dict | None, str | None, int]:
        return next(self._responses)


def make_pages(ids: list[int], total: int, page_size: int = 15) -> list[tuple[dict, None, int]]:
    out = []
    for offset in range(0, len(ids), page_size):
        chunk = ids[offset : offset + page_size]
        next_offset = offset + page_size
        next_page = (
            f"/webapiv2/app-top/v2/hits?from={next_offset}&limit={page_size}&platform=ios&type_name=hot"
            if next_offset < len(ids)
            else ""
        )
        out.append(
            (
                {
                    "success": True,
                    "data": {
                        "title": "热门榜",
                        "total": total,
                        "list": [{"app": {"id": gid, "title": f"Game {gid}"}} for gid in chunk],
                        "next_page": next_page,
                    },
                },
                None,
                1,
            )
        )
    return out


class CollectGuardTests(unittest.TestCase):
    def test_pagination_drift_149_of_150_recovers_on_retry(self):
        drifted = list(range(1, 16)) + [15] + list(range(16, 150))
        clean = list(range(1, 151))
        client = StubTapClient(make_pages(drifted, 150) + make_pages(clean, 150), chart_retries=2)

        res = client.fetch_ranking("ios", "hot")
        self.assertTrue(res.ok)
        self.assertEqual(len(res.data["items"]), 150)
        self.assertEqual(res.data["total"], 150)
        self.assertTrue(res.data["complete"])
        self.assertNotIn("shortfall_accepted", res.data)
        self.assertIn(1.5, client.sleeps)

    def test_total_changed_mid_pagination_recovers_on_retry(self):
        r1 = [
            (
                {
                    "success": True,
                    "data": {
                        "title": "热门榜",
                        "total": 150,
                        "list": [{"app": {"id": i, "title": f"G{i}"}} for i in range(1, 16)],
                        "next_page": "/webapiv2/app-top/v2/hits?from=15&limit=15&platform=ios&type_name=hot",
                    },
                },
                None,
                1,
            ),
            (
                {
                    "success": True,
                    "data": {
                        "title": "热门榜",
                        "total": 149,
                        "list": [{"app": {"id": i, "title": f"G{i}"}} for i in range(16, 31)],
                        "next_page": "",
                    },
                },
                None,
                1,
            ),
        ]
        r2 = make_pages(list(range(1, 151)), 150)
        client = StubTapClient(r1 + r2, chart_retries=2)

        res = client.fetch_ranking("ios", "hot")
        self.assertTrue(res.ok)
        self.assertEqual(len(res.data["items"]), 150)

    def test_consistent_upstream_149_of_150_accepted_after_multiple_full_passes(self):
        ids_149 = list(range(1, 150))
        client = StubTapClient(make_pages(ids_149, 150) * 3, chart_retries=2)

        res = client.fetch_ranking("ios", "hot")
        self.assertTrue(res.ok)
        self.assertEqual(len(res.data["items"]), 149)
        self.assertEqual(res.data["total"], 149)
        self.assertEqual(res.data["upstream_total"], 150)
        self.assertTrue(res.data["shortfall_accepted"])
        self.assertTrue(res.data["complete"])

    def test_large_shortfall_is_rejected_even_if_repeated(self):
        ids_140 = list(range(1, 141))
        client = StubTapClient(make_pages(ids_140, 150) * 3, chart_retries=2)

        res = client.fetch_ranking("ios", "hot")
        self.assertFalse(res.ok)
        self.assertIn("expected 150 unique games, collected 140", res.error)

    def test_small_chart_shortfall_is_never_relaxed(self):
        client = StubTapClient(make_pages([1], 2) * 3, chart_retries=2)

        res = client.fetch_ranking("ios", "hot")
        self.assertFalse(res.ok)
        self.assertIn("expected 2 unique games, collected 1", res.error)

    def test_unstable_duplicate_churn_is_rejected(self):
        r1 = list(range(1, 16)) + [15] + list(range(16, 150))
        r2 = list(range(1, 31)) + [30] + list(range(31, 150))
        r3 = list(range(1, 46)) + [45] + list(range(46, 150))
        client = StubTapClient(
            make_pages(r1, 150) + make_pages(r2, 150) + make_pages(r3, 150),
            chart_retries=2,
        )

        res = client.fetch_ranking("ios", "hot")
        self.assertFalse(res.ok)
        self.assertIn("expected 150 unique games, collected 149", res.error)

    def test_network_error_does_not_loop_chart_retries(self):
        client = StubTapClient([(None, "connection reset", 3)], chart_retries=3)

        res = client.fetch_ranking("ios", "hot")
        self.assertFalse(res.ok)
        self.assertEqual(res.error, "connection reset")
        self.assertEqual(res.attempts, 3)


if __name__ == "__main__":
    unittest.main()
