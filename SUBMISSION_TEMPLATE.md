---
title: "It’s Not Actually Black: My 2026 Flight Recorder, Built with Snowflake"
published: false
tags: devchallenge, newyearchallenge, snowflake
---

*This is my submission for the [DEV New Year Challenge: Build Your 2026 Archive](https://dev.to/challenges/new-year-2026-12-30).*

## What I built

Real flight recorders are painted bright orange so they can be found after a crash. This one holds the messy, real record of my 2026: 611 GitHub commits across 46 non-fork repositories and 8 posts on DEV, for 619 events in total.

I turned those records into an interactive year archive. Open the orange box, fly through the month chart, read the project stories, and inspect the Snowflake proof. There’s also a live GitHub ticket maker so visitors can try the idea with their own public profile.

## What surprised me

- My late-night share looked like 5.3% in raw UTC timestamps (33 events). In India time, it was 24.1% (149 events).
- April was not a dead month: the commit log contains 30 April commits. My actual longest quiet stretch was May 2–24, a 21-day break.
- July was my busiest month with 148 events, not October.
- I kept the one-second, zero-commit `backup` repository in the record. It became the subject of a real Snowflake Time Travel delete and restore demonstration.

I also compare the record with 365,524 public GitHub Archive events from 85,146 actors. That cohort is labeled separately; it is not presented as a personal baseline.

## Try it and view the code

- **Live archive:** https://black-box-2026.ansujkmeher.workers.dev/
- **Public repository:** https://github.com/ANSUJKMEHER/black-box-2026
- **Demo:** open the recorder, choose Auto-Play Year, flip GitHub (UTC) ↔ India (IST), and replay Delete → Restore in Data Proof.

## How Snowflake fits

I loaded the real events into Snowflake Enterprise and used timestamp-aware tables and queries to check the story: Dynamic Tables, UTC-to-IST conversion, an irregular `ASOF JOIN`, `QUALIFY`, `LAG`, `MATCH_RECOGNIZE`, a Zero-Copy Clone, and 90-day Time Travel. The Data Proof section includes the SQL and seven verified query IDs. Trial limits prevented Cortex inference, so I left it optional and make no claim based on fabricated model output.

## How it was built

The archive is plain HTML, CSS, and JavaScript modules with static JSON, inline SVG, and Canvas. It has no build step, runtime framework, or sign-in requirement. The visual language comes from the real orange flight recorder and aviation records, with the data kept inspectable.

## Before publishing

This draft is intentionally `published: false`. Add final screenshots or a demo video, review every claim, and publish before the challenge deadline. The challenge requires a public repository plus a deployed project, demo video, or screenshots.
