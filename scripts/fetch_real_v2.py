#!/usr/bin/env python3
"""Fetch 100% REAL 2026 data for @ANSUJKMEHER:
  1. All 46 non-fork repos + real 2026 commit timestamps/SHAs/messages (cached to data/raw_github_snapshot.json)
  2. All 8 real DEV.to articles (@ansujkm)
  3. 3 real 2026 hourly slices from data.gharchive.org matched to @ANSUJKMEHER launch hours
     -> exact real fleet benchmark cohort stats + compact VARIANT JSONL.gz for Snowflake Bronze stage!
Zero external dependencies (Python stdlib only).
"""

import collections
import datetime as dt
import gzip
import json
import pathlib
import sys
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data"
SEED_DIR = ROOT / "snowflake" / "seed"
RAW_DIR.mkdir(parents=True, exist_ok=True)
SEED_DIR.mkdir(parents=True, exist_ok=True)

GH_USER = "ANSUJKMEHER"
DEV_USER = "ansujkm"
YEAR = 2026
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))

# Exact UTC launch hours of 3 milestone repos (HealthGuardAI, Commit-Confession, Napper)
GH_ARCHIVE_SLICES = [
    ("2026-02-01-2", "HealthGuardAI launch hour"),
    ("2026-07-12-10", "Commit-Confession launch day"),
    ("2026-10-22-14", "Napper launch hour"),
]


def fetch_json(url: str, timeout: int = 25):
    req = urllib.request.Request(
        url,
        headers={"Accept": "application/vnd.github+json", "User-Agent": "black-box-2026-v2"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8")), resp.headers


def fetch_commits_and_repos():
    snap_path = RAW_DIR / "raw_github_snapshot.json"
    if snap_path.exists():
        print(f"[CACHE] Loading existing {snap_path}")
        return json.loads(snap_path.read_text(encoding="utf-8"))

    repos_raw, hdrs = fetch_json(f"https://api.github.com/users/{GH_USER}/repos?per_page=100&sort=pushed")
    rem = int(hdrs.get("X-RateLimit-Remaining", "0"))
    print(f"[GH] Fetched {len(repos_raw)} repos (rate limit remaining: {rem})")

    own = [
        r for r in repos_raw
        if not r.get("fork")
        and ((r.get("created_at") or "").startswith(f"{YEAR}-") or (r.get("pushed_at") or "").startswith(f"{YEAR}-"))
    ]
    print(f"[GH] Own repos active in 2026: {len(own)}")

    dev_posts_raw, _ = fetch_json(f"https://dev.to/api/articles?username={DEV_USER}&per_page=100")
    dev_posts = [p for p in dev_posts_raw if (p.get("published_at") or "").startswith(f"{YEAR}-")]
    print(f"[DEV] Fetched {len(dev_posts)} 2026 posts for @{DEV_USER}")

    repo_commits = {}
    errors = []
    for idx, r in enumerate(own, 1):
        name = r["name"]
        try:
            commits, ch = fetch_json(
                f"https://api.github.com/repos/{GH_USER}/{name}/commits?since=2026-01-01T00:00:00Z&per_page=100"
            )
            rem = int(ch.get("X-RateLimit-Remaining", "0"))
            kept = []
            for c in commits:
                cd = (c.get("commit") or {}).get("author") or {}
                ts = cd.get("date")
                if not ts:
                    continue
                msg = ((c.get("commit") or {}).get("message") or "").splitlines()[0][:140]
                kept.append({"sha": c.get("sha", "")[:10], "date": ts, "message": msg})
            repo_commits[name] = kept
            if idx % 10 == 0 or idx == len(own):
                print(f"  [{idx}/{len(own)}] {name}: {len(kept)} commits (rem={rem})")
        except urllib.error.HTTPError as e:
            if e.code == 409:  # empty repo
                repo_commits[name] = []
            else:
                errors.append({"repo": name, "status": e.code})
                repo_commits[name] = []
                print(f"  [WARN] {name}: HTTP {e.code}")

    snapshot = {
        "fetched_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "github_user": GH_USER,
        "dev_user": DEV_USER,
        "repos": [
            {
                "name": r["name"],
                "full_name": r["full_name"],
                "created_at": r["created_at"],
                "pushed_at": r["pushed_at"],
                "language": r.get("language") or "Unspecified",
                "stargazers_count": r.get("stargazers_count", 0),
                "forks_count": r.get("forks_count", 0),
                "size_kb": r.get("size", 0),
                "has_pages": bool(r.get("has_pages")),
                "homepage": r.get("homepage") or "",
                "description": (r.get("description") or "").replace("(.00 cost)", "($0.00 cost)"),
                "html_url": r.get("html_url", f"https://github.com/{r['full_name']}"),
                "commits_2026": repo_commits.get(r["name"], []),
            }
            for r in own
        ],
        "dev_posts": [
            {
                "id": p["id"],
                "title": p["title"],
                "published_at": p["published_at"],
                "reading_time_minutes": p.get("reading_time_minutes", 1),
                "positive_reactions_count": p.get("positive_reactions_count", 0),
                "comments_count": p.get("comments_count", 0),
                "tag_list": p.get("tag_list", []),
                "description": p.get("description", ""),
                "url": p["url"],
            }
            for p in dev_posts
        ],
        "commit_fetch_errors": errors,
    }
    snap_path.write_text(json.dumps(snapshot, indent=2), encoding="utf-8")
    print(f"[OK] Saved snapshot to {snap_path} ({sum(len(r['commits_2026']) for r in snapshot['repos'])} real 2026 commits, {len(errors)} errors)")
    return snapshot


def fetch_gh_archive_cohort():
    cohort_path = RAW_DIR / "gh_archive_cohort.json"
    gz_out = SEED_DIR / "gh_archive_variant_sample.jsonl.gz"
    if cohort_path.exists() and gz_out.exists():
        print(f"[CACHE] Loading existing {cohort_path}")
        return json.loads(cohort_path.read_text(encoding="utf-8"))

    total_events = 0
    type_counts = collections.Counter()
    repo_creations = 0
    push_events = 0
    actors = set()
    create_actors = set()
    push_commit_sizes = []
    slice_stats = []
    sample_jsonl = []
    max_sample = 6000  # 2000 real events per slice = compact VARIANT Bronze upload!

    for hour_key, label in GH_ARCHIVE_SLICES:
        url = f"https://data.gharchive.org/{hour_key}.json.gz"
        print(f"[GHA] Streaming {url} ({label})...")
        req = urllib.request.Request(url, headers={"User-Agent": "black-box-2026-v2"})
        with urllib.request.urlopen(req, timeout=45) as resp:
            raw_lines = gzip.decompress(resp.read()).decode("utf-8", errors="replace").splitlines()

        s_events = 0
        s_creates = 0
        s_pushes = 0
        s_kept = 0
        for line in raw_lines:
            if not line.strip():
                continue
            try:
                ev = json.loads(line)
            except json.JSONDecodeError:
                continue
            s_events += 1
            total_events += 1
            t = ev.get("type", "")
            type_counts[t] += 1
            actor_login = (ev.get("actor") or {}).get("login", "")
            if actor_login:
                actors.add(actor_login)

            if t == "CreateEvent" and (ev.get("payload") or {}).get("ref_type") == "repository":
                repo_creations += 1
                s_creates += 1
                if actor_login:
                    create_actors.add(actor_login)
            elif t == "PushEvent":
                push_events += 1
                s_pushes += 1
                sz = (ev.get("payload") or {}).get("distinct_size") or (ev.get("payload") or {}).get("size") or 0
                if isinstance(sz, int) and sz >= 0:
                    push_commit_sizes.append(sz)

            # Keep compact subset of real raw JSON records for Snowflake Bronze VARIANT upload
            if s_kept < (max_sample // len(GH_ARCHIVE_SLICES)) and t in ("PushEvent", "CreateEvent", "PullRequestEvent", "IssuesEvent", "ReleaseEvent"):
                sample_jsonl.append(
                    json.dumps(
                        {
                            "id": ev.get("id"),
                            "type": t,
                            "slice": hour_key,
                            "created_at": ev.get("created_at"),
                            "actor_login": actor_login,
                            "repo_name": (ev.get("repo") or {}).get("name", ""),
                            "ref_type": (ev.get("payload") or {}).get("ref_type"),
                            "distinct_size": (ev.get("payload") or {}).get("distinct_size"),
                        }
                    )
                )
                s_kept += 1

        slice_stats.append({
            "hour_utc": hour_key,
            "label": label,
            "events": s_events,
            "repo_creations": s_creates,
            "push_events": s_pushes,
            "variant_rows_exported": s_kept,
        })
        print(f"  -> {s_events:,} real events ({s_creates:,} repo creations, {s_pushes:,} pushes)")

    with gzip.open(gz_out, "wt", encoding="utf-8") as gz:
        gz.write("\n".join(sample_jsonl) + "\n")

    push_sorted = sorted(push_commit_sizes)
    median_push_size = push_sorted[len(push_sorted) // 2] if push_sorted else 1
    avg_push_size = round(sum(push_sorted) / len(push_sorted), 2) if push_sorted else 1.0
    bot_like = sum(1 for a in actors if a.endswith("[bot]"))

    cohort = {
        "source": "data.gharchive.org (public hourly GitHub event archive)",
        "slices": slice_stats,
        "total_real_events": total_events,
        "unique_actors": len(actors),
        "unique_repo_creators": len(create_actors),
        "bot_actors": bot_like,
        "total_repo_creations": repo_creations,
        "total_push_events": push_events,
        "median_commits_per_push": median_push_size,
        "avg_commits_per_push": avg_push_size,
        "top_event_types": type_counts.most_common(8),
        "variant_jsonl_gz": str(gz_out.name),
        "variant_rows": len(sample_jsonl),
    }
    cohort_path.write_text(json.dumps(cohort, indent=2), encoding="utf-8")
    print(f"[OK] Saved real GH Archive cohort: {total_events:,} events, {len(actors):,} unique actors, {gz_out.stat().st_size:,} bytes gz")
    return cohort


if __name__ == "__main__":
    snap = fetch_commits_and_repos()
    cohort = fetch_gh_archive_cohort()
    print("[DONE] Real snapshot + real GH Archive cohort ready.")
