"""Resilient runner for upstream TTMRank ranking collection in Carol Pages.

TapTap's /webapiv2/app-top/v2/hits endpoint enforces a max page size of 15, so
a 150-game chart requires 10 sequential offset requests with no snapshot cursor.
When a live chart re-orders mid-pagination (e.g. rank 15 shifts to 16), deduplication
yields 149 unique games and the upstream collector aborts the whole Pages build
without retrying the chart.

This wrapper preserves the upstream safety baseline (never overwrite Pages with
truncated/broken data) while adding:
1. Whole-chart retries with backoff on pagination drift or mid-pagination total changes.
2. Stable tiny-shortfall acceptance ONLY when multiple independent full passes
   reach next_page="" with the exact same <=2 missing items on a >=50-item chart.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Any
from urllib.parse import quote
from urllib.request import Request


class ResilientRankingMixin:
    """Mixin overriding TapTapClient.fetch_ranking with whole-chart retry & guard."""

    chart_retries: int = 3
    max_stable_shortfall: int = 2
    min_total_for_shortfall: int = 50
    base_url: str = "https://www.taptap.cn/webapiv2/app-top/v2/hits"
    headers: dict[str, str] = {}
    rank_types: dict[str, str] = {}
    result_cls: Any = None

    def _make_result(self, **kwargs: Any) -> Any:
        return self.result_cls(**kwargs)

    def _fetch_ranking_once(
        self, platform: str, chart: str, limit: int | None = None
    ) -> tuple[Any, dict[str, Any]]:
        items: list[dict[str, Any]] = []
        seen_ids: set[int] = set()
        duplicate_ids: list[int] = []
        metadata: dict[str, Any] = {}
        offset = 0
        attempts = 0
        raw_count = 0
        expected_total: int | None = None
        finished = False

        for _page in range(self.max_pages):
            if limit is not None and len(items) >= limit:
                break
            page_limit = min(self.page_size, limit - len(items)) if limit is not None else self.page_size
            url = (
                f"{self.base_url}?X-UA={quote(self._x_ua(platform), safe='')}&platform={platform}"
                f"&type_name={chart}&from={offset}&limit={page_limit}"
            )
            payload, error, used_attempts = self._get_json(Request(url, headers=self.headers))
            attempts += used_attempts
            if payload is None:
                return (
                    self._make_result(ok=False, error=error or "request failed", attempts=attempts),
                    {"retryable": False, "attempts": attempts},
                )
            if not payload.get("success"):
                message = payload.get("data", {}).get("msg", "TapTap API returned success=false")
                return (
                    self._make_result(ok=False, error=message, attempts=attempts),
                    {"retryable": False, "attempts": attempts},
                )

            data = payload.get("data", {})
            page_items = data.get("list", [])
            if not isinstance(page_items, list):
                return (
                    self._make_result(ok=False, error="TapTap ranking list was not an array", attempts=attempts),
                    {"retryable": False, "attempts": attempts},
                )
            metadata = {**metadata, **data}
            total_value = data.get("total")
            if type(total_value) is int and total_value >= 0:
                if expected_total is None:
                    expected_total = total_value
                elif expected_total != total_value:
                    return (
                        self._make_result(
                            ok=False,
                            error=f"TapTap ranking total changed during pagination: {expected_total} to {total_value}",
                            attempts=attempts,
                        ),
                        {
                            "retryable": True,
                            "finished": False,
                            "expected_total": expected_total,
                            "collected": len(items),
                            "raw_count": raw_count,
                            "duplicate_ids": tuple(sorted(set(duplicate_ids))),
                            "duplicate_count": len(duplicate_ids),
                            "attempts": attempts,
                        },
                    )
            for page_index, entry in enumerate(page_items):
                raw_count += 1
                app_id = entry.get("app", {}).get("id")
                if not app_id:
                    continue
                if app_id in seen_ids:
                    duplicate_ids.append(app_id)
                else:
                    seen_ids.add(app_id)
                    items.append({**entry, "_source_rank": offset + page_index + 1})
            next_offset = self._next_offset(data.get("next_page"), offset)
            if next_offset is None:
                finished = True
                break
            offset = next_offset
            self.sleep(0.08)

        meta: dict[str, Any] = {
            "retryable": False,
            "finished": finished,
            "expected_total": expected_total,
            "collected": len(items),
            "raw_count": raw_count,
            "duplicate_ids": tuple(sorted(set(duplicate_ids))),
            "duplicate_count": len(duplicate_ids),
            "items": items,
            "metadata": metadata,
            "attempts": max(attempts, 1),
        }

        if limit is None:
            if expected_total is None:
                return (
                    self._make_result(ok=False, error="TapTap ranking response omitted total", attempts=max(attempts, 1)),
                    meta,
                )
            if not finished:
                return (
                    self._make_result(
                        ok=False,
                        error=f"TapTap ranking pagination exceeded {self.max_pages} pages",
                        attempts=max(attempts, 1),
                    ),
                    meta,
                )
            if len(items) != expected_total:
                meta["retryable"] = True
                return (
                    self._make_result(
                        ok=False,
                        error=f"TapTap ranking incomplete: expected {expected_total} unique games, collected {len(items)}",
                        attempts=max(attempts, 1),
                    ),
                    meta,
                )

        return (
            self._make_result(
                ok=True,
                data={
                    "title": metadata.get("title", self.rank_types.get(chart, chart)),
                    "description": metadata.get("description", ""),
                    "items": items[:limit],
                    "total": expected_total if expected_total is not None else len(items),
                    "complete": limit is None and finished and len(items) == expected_total,
                },
                attempts=max(attempts, 1),
            ),
            meta,
        )

    def fetch_ranking(self, platform: str, chart: str, limit: int | None = None) -> Any:
        total_rounds = 1 + (max(0, self.chart_retries) if limit is None else 0)
        total_attempts = 0
        last_result = None
        stable_candidates: list[dict[str, Any]] = []

        for round_index in range(total_rounds):
            result, meta = self._fetch_ranking_once(platform, chart, limit)
            total_attempts += meta["attempts"]
            last_result = result
            if result.ok:
                result.attempts = max(total_attempts, 1)
                if round_index > 0:
                    print(
                        f"  [{platform}/{chart}] recovered full ranking "
                        f"({len(result.data['items'])}/{result.data['total']}) on round {round_index + 1}"
                    )
                return result

            if not meta.get("retryable"):
                result.attempts = max(total_attempts, 1)
                return result

            expected_total = meta.get("expected_total")
            collected = meta.get("collected", 0)
            if (
                meta.get("finished")
                and type(expected_total) is int
                and expected_total >= self.min_total_for_shortfall
                and 0 < expected_total - collected <= self.max_stable_shortfall
            ):
                stable_candidates.append(meta)

            if round_index + 1 < total_rounds:
                backoff = min(6.0, 1.5 * (round_index + 1))
                print(
                    f"  [{platform}/{chart}] round {round_index + 1}/{total_rounds} inconsistent "
                    f"({result.error}; raw={meta.get('raw_count')}, dups={meta.get('duplicate_count')}); "
                    f"retrying full chart in {backoff:.1f}s..."
                )
                self.sleep(backoff)

        if len(stable_candidates) >= 2:
            groups: dict[tuple[int, int, tuple[int, ...]], list[dict[str, Any]]] = {}
            for cand in stable_candidates:
                key = (cand["expected_total"], cand["collected"], cand["duplicate_ids"])
                groups.setdefault(key, []).append(cand)
            best_key, best_group = max(groups.items(), key=lambda pair: (len(pair[1]), pair[0][1]))
            if len(best_group) >= 2:
                chosen = best_group[-1]
                expected_total, collected, _dup_ids = best_key
                print(
                    f"  [{platform}/{chart}] upstream consistently returned {collected}/{expected_total} "
                    f"unique games across {len(best_group)}/{total_rounds} full passes "
                    f"(raw={chosen['raw_count']}, dups={chosen['duplicate_count']}); "
                    f"accepting stable upstream snapshot"
                )
                return self._make_result(
                    ok=True,
                    data={
                        "title": chosen["metadata"].get("title", self.rank_types.get(chart, chart)),
                        "description": chosen["metadata"].get("description", ""),
                        "items": chosen["items"],
                        "total": collected,
                        "upstream_total": expected_total,
                        "shortfall_accepted": True,
                        "complete": True,
                    },
                    attempts=max(total_attempts, 1),
                )

        assert last_result is not None
        last_result.attempts = max(total_attempts, 1)
        return last_result


def build_resilient_client(
    tap_client_mod: Any,
    *,
    chart_retries: int = 3,
    max_stable_shortfall: int = 2,
    min_total_for_shortfall: int = 50,
    **client_kwargs: Any,
) -> Any:
    class CarolTapTapClient(ResilientRankingMixin, tap_client_mod.TapTapClient):
        base_url = tap_client_mod.BASE_URL
        headers = tap_client_mod.HEADERS
        rank_types = tap_client_mod.RANK_TYPES
        result_cls = tap_client_mod.CollectionResult

    client = CarolTapTapClient(**client_kwargs)
    client.chart_retries = max(0, chart_retries)
    client.max_stable_shortfall = max(0, max_stable_shortfall)
    client.min_total_for_shortfall = max(1, min_total_for_shortfall)
    return client


def run(engine_dir: Path) -> None:
    engine_dir = engine_dir.resolve()
    src_dir = engine_dir / "src"
    if not (engine_dir / "app" / "fetcher.py").is_file():
        raise FileNotFoundError(f"missing upstream fetcher under {engine_dir}")
    for path in (str(src_dir), str(engine_dir)):
        if path not in sys.path:
            sys.path.insert(0, path)

    from app import fetcher
    from ttmrank import tap_client

    fetcher.CLIENT = build_resilient_client(tap_client)
    os.chdir(engine_dir)
    fetcher.main()


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("engine")
    run(target)
