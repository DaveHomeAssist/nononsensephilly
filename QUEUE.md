# No Nonsense Collective site queue (Dec 21, 2026 to Jan 4, 2027)

> **One task list:** `DB | Agent Work Queue` in Dave's Notion is the task list for every agent, and its page holds the full rules. This file is this repo's claim lock and working copy of those rows. Claim here first by push, then set the matching row (Queue Key `nononsensephilly/Q-001`) to agree. Every new task gets a row too. Close both in the same session, with the date, the result and a commit or PR link. If the two disagree, check git and the PR, then correct both. If you cannot write to Notion, update this file and say so in your report.

## How to claim
This file is the shared work queue for every agent (Grok Bot, Codex, Claude). Full protocol: `/home/box/Dave/queues/CLAIM-PROTOCOL.md` on the shared box.
1. `git fetch origin && git pull --rebase origin main`, then pick the first `open` task whose dependencies are `done`.
2. Set `status: claimed`, `claimed_by` (for example `grokbot:nonsensor`, `codex:mickey`, `claude:duncan`), `claimed_at` and `lease_until` (+2h, America/New_York). Commit `queue: claim Q-00X (<agent>)` and push to `main`.
3. If the push is rejected, pull and re-read this file. If someone else claimed it, pick the next `open` task. Never force-push or overwrite an active claim.
4. Do the work on a branch, open a change for review, merge when every check is green, and verify on https://nononsensephilly.com. Then mark `[x]` / `status: done` with proof in `notes:` and push `queue: complete Q-00X (<agent>)`.
5. One active claim per agent. Tasks marked `blocked` stay parked until the note's blocker clears. This repo is public: keep internal details out of this file, commits and change descriptions.

Status values: `open` | `claimed` | `blocked` | `done`.

## Phase 1: Held items (parked)

- [x] **Q-001** — AfterJinx 2026 event details on the site (venue, status)
  - `status:` `done`
  - `claimed_by:` `codex:mickey`
  - `claimed_at:` `2026-12-28T23:48:51-05:00`
  - `lease_until:` `2026-12-29T01:48:51-05:00`
  - `branch_or_pr:` `codex/event-location`
  - `done_when:` Live site shows the confirmed details on home, /events/, the event page, the .ics file and structured data.
  - `notes:` 2026-12-28. Verified Revolution Field House, arrival instructions and calendar live. On sale unchanged. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/e7e261ba88eb3569781175599b223bfd842d090b).

- [ ] **Q-002** — AfterJinx 2026 price on the site matches the tier on sale
  - `status:` `blocked`
  - `claimed_by:` `none`
  - `claimed_at:` `none`
  - `lease_until:` `none`
  - `branch_or_pr:` `none`
  - `done_when:` Site price equals the tier on sale, verified live.
  - `notes:` Dec 30: removed outdated $30 fixed price; live site links to Posh for current pricing. Posh advertises from $44.99, but exact tier price and fee breakdown are unverified.

- [x] **Q-003** — AfterJinx 2026 lineup
  - `status:` `done`
  - `claimed_by:` `codex:dot`
  - `claimed_at:` `2026-12-30T10:08:00-05:00`
  - `lease_until:` `2026-12-30T12:08:00-05:00`
  - `branch_or_pr:` `main`
  - `done_when:` Confirmed lineup is live, or the page still says TBA.
  - `notes:` Dec 30: refreshed all seven sets and artist lineup, preserving the Elmwood location. Removed outdated fixed price; Posh link is current. Verified public event page, Home and event dialog after [Pages deployment](https://github.com/DaveHomeAssist/nononsensephilly/actions/runs/52777782772). [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/711d964ad4a3ab91504270ed7939daee6372a53f).

- [ ] **Q-004** — Update NNC status pages in Notion
  - `status:` `open`
  - `claimed_by:` `none`
  - `claimed_at:` `none`
  - `lease_until:` `none`
  - `branch_or_pr:` `none`
  - `done_when:` Notion reflects the current state.
  - `notes:` Unblocked Dec 24: there is no Notion write hold. Dave never asked for one.

- [ ] **Q-005** — Refresh creative assets (flyer, share images, stickers, logo animation) that still carry old text
  - `status:` `blocked`
  - `claimed_by:` `none`
  - `claimed_at:` `none`
  - `lease_until:` `none`
  - `branch_or_pr:` `none`
  - `done_when:` Approved art is live.
  - `notes:` Waiting on creative approval from Nick. Also waits on Q-001.

- [ ] **Q-006** — Legend of Delta 2026: the flyer image still prints the street address (page text says "South Philly")
  - `status:` `blocked`
  - `claimed_by:` `none`
  - `claimed_at:` `none`
  - `lease_until:` `none`
  - `branch_or_pr:` `none`
  - `done_when:` No street address visible in the flyer on /events/legend-of-delta-2026/, the events list or the homepage.
  - `notes:` No clean replacement art in the repo. Waiting on creative approval from Nick.

- [ ] **Q-007** — Linktree and legacy site links point to nononsensephilly.com
  - `status:` `blocked`
  - `claimed_by:` `none`
  - `claimed_at:` `none`
  - `lease_until:` `none`
  - `branch_or_pr:` `none`
  - `done_when:` Linktree links to the site with current wording; the old park-rave-005 Pages site carries a canonical and a link to nononsensephilly.com.
  - `notes:` Linktree needs its account holder. The legacy site lives in another repo. External changes stay parked.

## Phase 2: Site backlog that can ship now

- [x] **Q-008** — Embed click-to-load YouTube video and add VideoObject markup on /events/aftertronics-2026/ and /events/rooftop-nonsense-2025/
  - `status:` `done`
  - `claimed_by:` `grokbot:nonsensor`
  - `claimed_at:` `2026-12-21T23:48:27-05:00`
  - `lease_until:` `2026-12-22T01:48:27-05:00`
  - `branch_or_pr:` `https://github.com/DaveHomeAssist/nononsensephilly/pull/52`
  - `done_when:` Both event pages play each video in place after a click (youtube-nocookie, nothing loaded from YouTube before the click), keep a plain YouTube link when JavaScript is off, carry valid VideoObject entries, all checks green, verified live.
  - `notes:` Done Dec 21, 2026 by grokbot:nonsensor. Merged in #52 (`b38f1ac`), checks green. Live: /events/aftertronics-2026/ shows 5 click-to-load posters and 5 VideoObject entries, /events/rooftop-nonsense-2025/ shows 2 and 2, both HTTP 200. Browser check on the live pages at 390 and 1440 px: no player before click, click and Enter load the youtube-nocookie player, no-JS link works, axe clean.

- [x] **Q-009** — Responsive flyer images (srcset) on /events/
  - `status:` `done`
  - `claimed_by:` `grokbot:nonsensor`
  - `claimed_at:` `2026-12-22T00:00:57-05:00`
  - `lease_until:` `2026-12-22T02:00:57-05:00`
  - `branch_or_pr:` `https://github.com/DaveHomeAssist/nononsensephilly/pull/53`
  - `done_when:` /events/ tiles offer smaller WebP variants through `srcset`/`sizes`, mobile transfer drops measurably, all checks green, verified live.
  - `notes:` Done Dec 22, 2026 by grokbot:nonsensor. Merged in #53 (`bb069d2`), checks green. Added 360w and 540w card copies; /events/ tiles (and the same tiles on artist pages) carry srcset. Live /events/ HTTP 200 with 14 srcset tiles. Flyer bytes on live /events/: 390 px DPR 2 went from 1,508 to 1,061 KiB, 1440 px DPR 1 from 1,508 to 609 KiB. DPR 3 phones and one-column widths up to 367 px still get the 720w card so nothing looks soft. The Cloudflare caching half stays deferred.

- [x] **Q-010** — Event data status cleanup: legend-of-delta-2026 and build warnings
  - `status:` `done`
  - `claimed_by:` `grokbot:nonsensor`
  - `claimed_at:` `2026-12-22T00:16:18-05:00`
  - `lease_until:` `2026-12-22T02:16:18-05:00`
  - `branch_or_pr:` `none`
  - `done_when:` Recorded whether the `on-sale` status on legend-of-delta-2026 needs a change (the data readme says past is worked out from the end time), and any build warning that can be fixed without unconfirmed external data is fixed.
  - `notes:` Done Dec 22, 2026 by grokbot:nonsensor. Audit only, no code or data change needed. (1) legend-of-delta-2026 keeps `status: on-sale`: the data readme says past is worked out from the end time, and the live page and /events/ already show it as Past with no Tickets button and no InStock offer. (2) The only build warning is lineup names with no artist record (Planet, Snotbug, TBA); adding artist records needs confirmed details, so it stays listed. (3) All 14 records: start, end and dateLabel agree (weekday, month, day), JSON-LD startDate/endDate/name match the data, canonicals are correct, every flyer, extra flyer and image exists, video IDs and uploadDate are set, all events are in sitemap.xml. (4) 1,825 internal links and assets across 57 pages resolve; the only unmatched ones are script templates and hash routes the homepage handles in script. (5) Leftover: events/legend-of-delta-2026/legend-of-delta-2026.ics is still served (HTTP 200) but no page links to it since the show is past. Removing it is a deletion, so it is left in place.

- [x] **Q-011** — Verify the contact and rental request handoff (/api/request) on a phone-size screen
  - `status:` `done`
  - `claimed_by:` `grokbot:nonsensor`
  - `claimed_at:` `2026-12-22T00:17:12-05:00`
  - `lease_until:` `2026-12-22T02:17:12-05:00`
  - `branch_or_pr:` `https://github.com/DaveHomeAssist/nononsensephilly/pull/54`
  - `done_when:` Result recorded: the form works at mobile width, or the gap is listed. No real requests sent to the crew inbox (mock the POST).
  - `notes:` Done Dec 22, 2026 by grokbot:nonsensor. Tested the live homepage contact form and the rentals manifest handoff at 375x667 and 390x844 with every POST to the request API intercepted in the browser, so nothing reached the crew inbox. Passed: no horizontal overflow; inputs, selects and textarea are 16px (no iOS zoom); fields are 46-48px tall, the submit button 44px, the remember-me label 40px; every field has a label; empty submit shows inline errors, sets aria-invalid and moves focus to the first bad field; bad email is caught; Tab order follows the form; visible 2px focus outline; axe WCAG 2 A/AA/2.1 AA clean; rental "Continue to request" opens contact with subject Rentals & Production and the manifest in the message; success moves focus to the confirmation. Copy: rentals say quote-only with a technician on site, no rental prices, public email only. Fixed one bug: after a successful send the confirmation showed an empty "Copy request" box, because `.copy-box{display:grid}` overrode `hidden`. Merged in #54 (`099bd7a`), checks green. Live re-test at both widths, contact and rental, success and API-failure paths: the copy box stays hidden after a successful send and still shows the request text when the API fails.

- [ ] **Q-012** — Complete missing event records (set times, production notes, media) where details are confirmed
  - `status:` `blocked`
  - `claimed_by:` `none`
  - `claimed_at:` `none`
  - `lease_until:` `none`
  - `branch_or_pr:` `none`
  - `done_when:` Confirmed details are added; nothing invented.
  - `notes:` Needs details from the crew. Depends on Q-010 listing the gaps.

- [ ] **Q-013** — YouTube metadata and thumbnail drafts (titles, descriptions, branded thumbnails)
  - `status:` `blocked`
  - `claimed_by:` `none`
  - `claimed_at:` `none`
  - `lease_until:` `none`
  - `branch_or_pr:` `none`
  - `done_when:` Drafts ready for upload.
  - `notes:` Upgrade 14. Publishing needs YouTube Studio access; drafts only.

## Phase 3: After the next show (Dec 30 to Jan 4)

- [x] **Q-014** — Move the next show to past on the site after it ends
  - `status:` `done`
  - `claimed_by:` `codex:dot`
  - `claimed_at:` `2027-01-01T23:35:00-05:00`
  - `lease_until:` `2027-01-02T01:35:00-05:00`
  - `branch_or_pr:` `main`
  - `done_when:` Live site shows the show as past, no ticket buttons, archive entry correct.
  - `notes:` Done Jan 1, 2027. AfterJinx explicitly past; Home thank-you/next date TBA and opt-in; archive/detail/dialog verified live without expired sales or address requests. Area-only. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/845d4685b4bb9a38244c18be783bdd388a91cead), [site-check](https://github.com/DaveHomeAssist/nononsensephilly/actions/runs/53249128258), [Pages](https://github.com/DaveHomeAssist/nononsensephilly/actions/runs/53249126937) green. Signup form opened; no real submission.

## Staff workspace

- [x] **Q-015** — Add the staff workspace launcher
  - `status:` `done`
  - `claimed_by:` `codex:mickey`
  - `claimed_at:` `2026-12-28T20:51:12-05:00`
  - `lease_until:` `2026-12-28T22:51:12-05:00`
  - `branch_or_pr:` `codex/staff-launcher`
  - `done_when:` Verify the approved launcher on the live site.
  - `notes:` 2026-12-28. Verified the live launcher and workspace recovery. [Release commit](https://github.com/DaveHomeAssist/nononsensephilly/commit/b828338829869fbf429f4657be2c74c58a64c688).

- [x] **Q-016** — Open the 3D venue map directly
  - `status:` `done`
  - `claimed_by:` `codex:mickey`
  - `claimed_at:` `2026-12-28T21:00:32-05:00`
  - `lease_until:` `2026-12-28T23:00:32-05:00`
  - `branch_or_pr:` `codex/venue-map`
  - `done_when:` Verify the live 3D map, equipment placement and autosave.
  - `notes:` 2026-12-28. Verified live 3D opening view, placement and autosave. [Release commit](https://github.com/DaveHomeAssist/nononsensephilly/commit/702236d2a13f75c4edb68eebf5c748fa07c82c55).

- [x] **Q-017** — Venue tools and placement improvements
  - `status:` `done`
  - `claimed_by:` `codex:mickey`
  - `claimed_at:` `2026-12-28T21:17:07-05:00`
  - `lease_until:` `2026-12-28T23:17:07-05:00`
  - `branch_or_pr:` `codex/venue-tools`
  - `done_when:` Verify tools and saved layouts on the live map.
  - `notes:` 2026-12-28. Verified live tools, presets, placement, exports and reload. [Release commit](https://github.com/DaveHomeAssist/nononsensephilly/commit/4f948dcf8c36cbebc0ab071d69eeb6ba46cd7ddf).

- [x] **Q-018** — Staff venue map: playable front-of-house run level for the next show
  - `status:` `done`
  - `claimed_by:` `grokbot:foh`
  - `claimed_at:` `2026-12-28T21:31:32-05:00`
  - `lease_until:` `2026-12-28T23:31:32-05:00`
  - `branch_or_pr:` `https://github.com/DaveHomeAssist/nononsensephilly/pull/56`
  - `done_when:` /staff/venue/run/ is live: all three rooms, load-in to doors to set to strike, pass or fail objectives, unresolved items shown as warnings, JSON export and printable overhead, working on phone and desktop; /staff/ carries noindex; checks green.
  - `notes:` Done Dec 28, 2026 by grokbot:foh. Merged in #56 (`d38f7fe`), site-check green, including the new tests/venue-run.mjs (headless smoke at 1440x900 and 390x844 plus one full played run). Live check: /staff/venue/run/ HTTP 200, no console errors, the suggested layout passes all 17 checks, and the run reaches a win on desktop and phone. /staff/ pages carry noindex and robots.txt disallows /staff/ (`533fd95`). The existing map is unchanged apart from a link to the run.

- [x] **Q-019** — Staff venue map: LaserCube aim and beam simulation
  - `status:` `done`
  - `claimed_by:` `claude:cloud`
  - `claimed_at:` `2026-12-28T21:33:09-05:00`
  - `lease_until:` `2026-12-28T23:33:09-05:00`
  - `branch_or_pr:` `claude/project-thread-rvii12`
  - `done_when:` The existing map at /staff/venue/ simulates the placed LaserCube: aim, patterns, beam size and safety checks, on phone and desktop, with saved layouts and current tools unchanged.
  - `notes:` 2026-12-28. Released and deployed with checks green; the page was tested in a browser before release. [Release commit](https://github.com/DaveHomeAssist/nononsensephilly/commit/abc3e53c6f1b43a1db0389c83ebb7fe5dc258085). Simulation only. Touches staff/venue/index.html only. Separate from Q-018, which owns /staff/venue/run/.

- [x] **Q-020** — Unify navigation across venue modes
  - `status:` `done`
  - `claimed_by:` `codex:mickey`
  - `claimed_at:` `2026-12-28T21:45:24-05:00`
  - `lease_until:` `2026-12-28T23:45:24-05:00`
  - `branch_or_pr:` `codex/venue-integration`
  - `done_when:` Verify navigation, layout continuity and mobile controls across available modes.
  - `notes:` 2026-12-28. Verified live Map, Laser and Run on desktop and phone widths, including backup, reload and separate rehearsal copy. [Release commit](https://github.com/DaveHomeAssist/nononsensephilly/commit/01e4aa1a10b1e004e52d7c0787ba9e690dd17c66).

- [x] **Q-022** — Venue lighting planner and overhead study
  - `status:` `done`
  - `claimed_by:` `codex:mickey`
  - `claimed_at:` `2026-12-29T00:34:55-05:00`
  - `lease_until:` `2026-12-29T02:34:55-05:00`
  - `branch_or_pr:` `codex/venue-lights`
  - `done_when:` Verify the integrated lighting simulation, camera views and layout preservation on the live site.
  - `notes:` 2026-12-29. Verified desktop and phone lighting previews, festival crowd, autosave isolation, and both moving heads tracking one mirror ball. Simulation only. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/6fca11cbd0b6519002f7b9193e2028b3cb4871fd).

- [x] **Q-023** — Collapsible venue planner sections
  - `status:` `done`
  - `claimed_by:` `codex:mickey`
  - `claimed_at:` `2026-12-29T00:53:46-05:00`
  - `lease_until:` `2026-12-29T02:53:46-05:00`
  - `branch_or_pr:` `codex/venue-panels`
  - `done_when:` Verify collapsible sections and independent display preferences on desktop and phone without changing layouts.
  - `notes:` 2026-12-29. Verified collapsible controls, numbered department lists, visibility, focus, and draft preservation on desktop and mobile layouts. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/28ac87c56f34d0c83d101ff2dbb878e9b4bec7ab).

- [x] **Q-024** — Mirror ball support in the venue planner
  - `status:` `done`
  - `claimed_by:` `codex:mickey`
  - `claimed_at:` `2026-12-29T01:05:59-05:00`
  - `lease_until:` `2026-12-29T03:05:59-05:00`
  - `branch_or_pr:` `codex/venue-hanger`
  - `done_when:` Verify a visible linked mirror ball below the ladder truss in the lighting study, preserving previous drafts.
  - `notes:` 2026-12-29. Verified linked mirror ball, ladder movement, side room and bathroom views, field net, pass-through, snapshots and reload on desktop and mobile layouts. Schematic only. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/7ff73ec4805479758b09e021e4dfccdb2e64c1f6).

- [x] **Q-025** — Venue setup comparisons and multi-view captures
  - `status:` `done`
  - `claimed_by:` `codex:mickey`
  - `claimed_at:` `2026-12-29T01:24:09-05:00`
  - `lease_until:` `2026-12-29T03:24:09-05:00`
  - `branch_or_pr:` `codex/venue-sets`
  - `done_when:` Verify Room 2 setups, comparison, local saves and view exports on desktop and phone.
  - `notes:` 2026-12-29. Verified Room 2 bar, fill speaker and second DJ options, security, comparison, snapshots, undo, reload and dimensioned PNG downloads on live desktop and mobile layouts. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/14f1641276a08d765b2af0bd294e5cc7e9da4a58).

- [x] **Q-026** — Room 2 night scene
  - `status:` `done`
  - `claimed_by:` `codex:mickey`
  - `claimed_at:` `2026-12-29T01:48:04-05:00`
  - `lease_until:` `2026-12-29T03:48:04-05:00`
  - `branch_or_pr:` `codex/venue-night`
  - `done_when:` Verify the bar queue, dancers, DJ lights, field lighting and snapshot preservation.
  - `notes:` 2026-12-29. Verified Room 2 night, bar queue, dancing, DJ lights, field lighting, snapshots, camera preservation, undo, redo and reload on live desktop and mobile layouts. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/b75a6d7b9a9bbbe0c4f8801f31c2d386f0d268f0).


- [x] **Q-027** — Staff venue map: 3D and rendering fixes
  - `status:` `done`
  - `claimed_by:` `grokbot:scaler`
  - `claimed_at:` `2026-12-29T02:05:00-05:00`
  - `lease_until:` `2026-12-29T04:05:00-05:00`
  - `branch_or_pr:` [#58](https://github.com/DaveHomeAssist/nononsensephilly/pull/58), [#59](https://github.com/DaveHomeAssist/nononsensephilly/pull/59)
  - `done_when:` The staff map redraws after a WebGL restore, renders at the host pixel ratio, keeps plan labels readable on a phone, marks estimated walls, shows the field half-wall and truss clearance, and cuts draw calls without changing scanned walls, door or floor. Checks green.
  - `notes:` 2026-12-29. Merged in #58 and #59. Plan render of ?study=overhead at 1440×900, DPR 2, from renderer.info: 1,469 draw calls and 622,408 triangles before, 754 draw calls and 622,580 triangles after. Offscreen plan labels are culled. FieldReturn is an estimated half-wall, and the laser model uses that 1.02 m solid. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/9067d816cee4781e3e42c830aff55a601888f9e2).

- [x] **Q-029** — Staff venue map: FieldReturn is a confirmed full-height wall
  - `status:` `done`
  - `claimed_by:` `grokbot:scaler`
  - `claimed_at:` `2026-12-29T03:05:00-05:00`
  - `lease_until:` `2026-12-29T05:05:00-05:00`
  - `branch_or_pr:` [#61](https://github.com/DaveHomeAssist/nononsensephilly/pull/61)
  - `done_when:` FieldReturn is a solid full-height wall from the floor to the 14'4" ceiling, same thickness as the neighbouring scanned walls, with no netting, ghosting, dashed edge or estimated tag. It is labelled as confirmed on site and not in the scan. The laser model uses the full-height wall again. The other estimated walls and ceiling boxes stay as they are. Checks green.
  - `notes:` 2026-12-29. Merged in #61. FieldReturn is the confirmed full-height wall, labelled wall confirmed on site · not in scan. The laser model uses that full-height solid again. The study readout stayed #15 -36.4° / 35.0° at 10.80 ft and #16 44.9° / 31.6° at 11.91 ft, with 1'4" truss clearance. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/aa77da35e2b96464b3922f680c648f415c3ce564).

- [x] **Q-034** — Staff venue map: remaining walls confirmed on site
  - `status:` `done`
  - `claimed_by:` `grokbot:scaler`
  - `claimed_at:` `2026-12-29T03:52:00-05:00`
  - `lease_until:` `2026-12-29T05:52:00-05:00`
  - `branch_or_pr:` [#65](https://github.com/DaveHomeAssist/nononsensephilly/pull/65)
  - `done_when:` CornerEast, OuterEnd_est, CornerWest and CornerFront are solid full-height walls with the same look as the scanned walls, no ghosting, dashed edges or estimated tags, and labelled as confirmed on site where a label is needed. The estimated walls chip is gone if no wall is still estimated. The 9 ceiling boxes and their estimated readout stay. Laser readout numbers are unchanged or explained. Checks green.
  - `notes:` 2026-12-29. Merged in #65. The remaining scan-gap walls are solid and labelled wall confirmed on site · not in scan. The estimated walls chip is gone. The 9 ceiling boxes stay estimated. The study laser readout stayed #15 -36.4° / 35.0° at 10.80 ft and #16 44.9° / 31.6° at 11.91 ft, with 1'4" truss clearance. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/c2d58ead78d0293a61d9e68bcbb5dc28ad63bf36).

- [x] **Q-035** — Staff venue map: remove added labels and overlays
  - `status:` `done`
  - `claimed_by:` `grokbot:scaler`
  - `claimed_at:` `2026-12-29T05:58:00-05:00`
  - `lease_until:` `2026-12-29T07:58:00-05:00`
  - `branch_or_pr:` [#67](https://github.com/DaveHomeAssist/nononsensephilly/pull/67)
  - `done_when:` The venue map has no confirmed-wall labels, no phone chip, no drawn ceiling obstruction boxes, and no truss or clearance readout that we added. Dave's own labels and the wall geometry stay. Invisible rendering fixes and the laser model internals stay. Checks green.
  - `notes:` 2026-12-29. Merged in #67. Verified live at 1440×900 and 390×844: no confirmed-wall labels, no phone chip, no drawn ceiling boxes, and no truss clearance readout. Dave's room, Passage, Fire Exit, Event Entrance and item labels stay. The five confirmed walls stay full height. The laser model still has the 9 ceiling solids. The study readout stayed #15 -36.4° / 35.0° at 10.80 ft and #16 44.9° / 31.6° at 11.91 ft. No console errors. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/75ae4c67ea3a02612d2ff532e97f7bc83ad97ea7).

- [x] **Q-028** — Staff venue map: site fixes (study opens in Plan, Run failure notice, Escape and canvas access, labels, phone touch targets, Back steps through views)
  - `status:` `done`
  - `claimed_by:` `grokbot:nonsensor`
  - `claimed_at:` `2026-12-29T02:10:00-05:00`
  - `lease_until:` `2026-12-29T04:10:00-05:00`
  - `branch_or_pr:` [#57](https://github.com/DaveHomeAssist/nononsensephilly/pull/57)
  - `done_when:` ?study=overhead opens in Plan; a failed Run load keeps the map with an inline notice; Escape closes the Inspector and phone drawers; the canvas is focusable and labelled with no dark flash on load; door and Room 2 labels match the scan; phone controls are at least 44 px on touch screens; Back steps through views. Verified live at desktop and 390×844. Checks green.
  - `notes:` 2026-12-29. Verified live at 1440×900 and 390×844: the overhead study opens in Plan, a blocked Run keeps the map with an inline notice, Escape closes the Inspector and phone drawer, the canvas is focusable and labelled with no dark flash, the door and Room 2 labels match the scan, no phone control is under 44 px, and Back steps Crowd, 3D, Plan. No console errors. The three.js split is deferred until Q-027 lands. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/ed9d495b2bdec614affed80ed616ca6da3ad2c10).

- [x] **Q-030** — Staff venue map: Back closes Run
  - `status:` `done`
  - `claimed_by:` `grokbot:nonsensor`
  - `claimed_at:` `2026-12-29T03:15:00-05:00`
  - `lease_until:` `2026-12-29T05:15:00-05:00`
  - `branch_or_pr:` [#62](https://github.com/DaveHomeAssist/nononsensephilly/pull/62)
  - `done_when:` Back while Run is open closes Run and returns to the map with the same view; a second Back steps map views. Verified live at desktop and 390×844. Checks green.
  - `notes:` 2026-12-29. Verified live at 1440×900 and 390×844: with Run open, Back closes it and returns to the map with the same camera and URL; Forward shows Run again; leaving Run with its own control removes the extra history step. No console errors. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/041d739ff419c106ac6ace57559ff4a8bda682f9).

- [x] **Q-031** — Staff venue map: Layout tab keeps the walk camera
  - `status:` `done`
  - `claimed_by:` `grokbot:nonsensor`
  - `claimed_at:` `2026-12-29T03:15:00-05:00`
  - `lease_until:` `2026-12-29T05:15:00-05:00`
  - `branch_or_pr:` [#63](https://github.com/DaveHomeAssist/nononsensephilly/pull/63)
  - `done_when:` Opening Layout from Crowd or DJ view keeps the current camera, like the other tabs. Verified live at desktop and 390×844. Checks green.
  - `notes:` 2026-12-29. Verified live at 1440×900 and 390×844: opening Layout from Crowd and from DJ view keeps the walk camera. No console errors. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/d6ddb48efea60353a5f09ea7d0c54c32dc450e19).

- [x] **Q-032** — Staff venue map: Stage button pressed only in the stage view
  - `status:` `done`
  - `claimed_by:` `grokbot:nonsensor`
  - `claimed_at:` `2026-12-29T03:15:00-05:00`
  - `lease_until:` `2026-12-29T05:15:00-05:00`
  - `branch_or_pr:` [#64](https://github.com/DaveHomeAssist/nononsensephilly/pull/64)
  - `done_when:` Stage shows pressed only while the stage camera is active, not in the default overview. Verified live at desktop and 390×844. Checks green.
  - `notes:` 2026-12-29. Verified live at 1440×900 and 390×844: Stage is not pressed in the default overview, pressed after Stage, and cleared after Plan or Overview. No console errors. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/a9694f2154f302299ee658f152c3656d68be7855).

- [x] **Q-033** — Staff venue map: load three.js as a cached file
  - `status:` `done`
  - `claimed_by:` `grokbot:nonsensor`
  - `claimed_at:` `2026-12-29T03:15:00-05:00`
  - `lease_until:` `2026-12-29T05:15:00-05:00`
  - `branch_or_pr:` [#66](https://github.com/DaveHomeAssist/nononsensephilly/pull/66)
  - `done_when:` three.js is served as a separate versioned file instead of inline in the page; autosave and storage keys unchanged; page weight measured before and after. Verified live at desktop and 390×844. Checks green.
  - `notes:` 2026-12-29. Verified live at 1440×900 and 390×844: page 1,779,102 to 886,314 bytes; three.js loads from /staff/venue/vendor/three-r160.181229541248.js (669,883 bytes, about 169 KB gzipped). Planner hash, autosave slots and storage key unchanged; an autosave from the old page restores in the new one. All venue tests and build --check pass locally. No console errors. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/cf8b5d16657000f0b296daed2203cdab413cae35).

- [x] **Q-036** — Staff venue map: backup keeps snapshots, item numbers stay hidden after a resize, phone gear list is readable
  - `status:` `done`
  - `claimed_by:` `claude:cloud`
  - `claimed_at:` `2026-12-29T06:15:50-05:00`
  - `lease_until:` `2026-12-29T08:15:50-05:00`
  - `branch_or_pr:` `claude/venue-top-four`
  - `done_when:` Backup and restore carry named snapshots and still open older files; item numbers do not return after a resize in walk views; gear names and counts read on touch screens at 320 to 768 px. Existing drafts still open. Checks green.
  - `notes:` 2026-12-29. Pushed to main after every venue test passed, together with #67. Pages deploy succeeded. Drafts saved by the previous page open unchanged and older files still import. New tests/venue-backup.mjs. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/5eff9fad4bcb5f4294ea5164d76a1d48dba57838).

- [x] **Q-037** — Staff venue map: keep only the tags that do a job
  - `status:` `done`
  - `claimed_by:` `claude:cloud`
  - `claimed_at:` `2026-12-29T06:34:45-05:00`
  - `lease_until:` `2026-12-29T08:34:45-05:00`
  - `branch_or_pr:` `claude/venue-top-four`
  - `done_when:` Item numbers show on the flat plan and exported sheet without overlapping, and stay off in 3D except the selected item, typed notes and an opt-in switch. Room and exit names stay inside the map and clear of the buttons. Checks green on desktop and phone.
  - `notes:` 2026-12-29. Pages deploy succeeded. New tests/venue-tags.mjs checks overlaps, edges, exits, resize, notes, walk views and the exported sheet at 1440, 1040, 390 and 320 px; every other venue test passes. The live page was not opened from the build container. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/93766290fc99f081e253e379f5444baff238f1d2).

- [x] **Q-038** — Staff venue map: place a planned beam stop on My map
  - `status:` `done`
  - `claimed_by:` `claude:cloud`
  - `claimed_at:` `2026-12-29T11:15:00-05:00`
  - `lease_until:` `2026-12-29T13:15:00-05:00`
  - `branch_or_pr:` `claude/project-thread-rvii12`
  - `done_when:` A beam stop can be placed, moved, sized and removed on My map and saves with the layout. Find a clear tilt can pass when the beams land on it, and the result reads as planned, not cleared to run. Existing drafts and backups still open, and the light study is unchanged. Checks green on desktop and phone.
  - `notes:` 2026-12-29. Pages deploy and site-check succeeded. New tests/venue-stop.mjs covers placing, fitting, editing, undo, reload, bad files and the study on desktop and phone; the other nine map tests pass, and drafts saved by the previous page open unchanged. The live page was not opened from the build container. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/5c6ad65428bef3281f1cadb8313ab59c52d822a0).

## Done

- [x] No-scroll homepage redesign, door-rules block on every event page, quiet-room copy removed, copy rewrite ("Join the mailing list"). Live on `main` at `668e6c6`.

- [x] **Q-021** — Venue legend and tabletop gear
  - `status:` `done`
  - `claimed_by:` `codex:mickey`
  - `claimed_at:` `2026-12-28T22:59:59-05:00`
  - `lease_until:` `2026-12-29T00:59:59-05:00`
  - `branch_or_pr:` `codex/venue-tables`
  - `done_when:` Verify numbered legend, table snapping, linked motion and saved layouts.
  - `notes:` 2026-12-28. Verified live legend, PNG export, touch and desktop placement, linked table movement, undo and reload. [Release commit](https://github.com/DaveHomeAssist/nononsensephilly/commit/b5e5d33a17ec7ab0d9e9283a27b685e69e638427).

- [x] **Q-039** — Distinguish artist credits from booking representation
  - `status:` `done`
  - `claimed_by:` `codex:dot`
  - `claimed_at:` `2026-12-30T10:51:00-05:00`
  - `lease_until:` `2026-12-30T12:51:00-05:00`
  - `branch_or_pr:` `main`
  - `done_when:` No artist booking CTA or redirect to a named-artist inquiry; artist credits and official links retained, general event and rental inquiries work.
  - `notes:` Dec 30: removed booking CTAs from 20 generated artist profiles and the shared artist sheet; retired named booking links resolve to appearance credits without a contact prefill. Event/rental inquiries and artist links preserved. Static checks and [Pages deploy](https://github.com/DaveHomeAssist/nononsensephilly/actions/runs/52785478530) passed; verified guest/member and legacy routes on the live site. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/de447113d6d13f26efcfc51bd75720c4a5ce0e9d).

## Current event update

- [x] **Q-040** — AfterJinx 2026 address by email request
  - `status:` `done`
  - `claimed_by:` `codex:dot`
  - `claimed_at:` `2026-12-30T19:46:00-05:00`
  - `lease_until:` `2026-12-30T21:46:00-05:00`
  - `branch_or_pr:` `main`
  - `done_when:` Public event pages and assets show area only; email request works without marketing signup.
  - `notes:` Dec 30: public pages, flyer, share image and calendar replaced exact location with area-only copy. Live home and event email-request form verified. Transactional request and failure fallback tests passed; actual email delivery not tested, crew replies manually; no marketing signup. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/2831c970de0bab5aee2658d9d60e11b87d719326), [site-check](https://github.com/DaveHomeAssist/nononsensephilly/actions/runs/52873560054), [Pages](https://github.com/DaveHomeAssist/nononsensephilly/actions/runs/52873558245).

- [x] **Q-041** — Private staff calculator and touch layout
  - `status:` `done`
  - `claimed_by:` `codex:mickey`
  - `claimed_at:` `2026-12-30T20:29:00-05:00`
  - `lease_until:` `2026-12-30T22:29:00-05:00`
  - `branch_or_pr:` [#68](https://github.com/DaveHomeAssist/nononsensephilly/pull/68)
  - `done_when:` Verify private access, phone and tablet layouts, and transaction corrections.
  - `notes:` Dec 30: access gate and private view verified live. Browser checks passed at 11 sizes. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/d73ab1066995e7f334db283881f4da4fa69aabfd).

- [x] **Q-042** — Refresh staff calculator opening inventory
  - `status:` `done`
  - `claimed_by:` `codex:mickey`
  - `claimed_at:` `2026-12-30T22:37:00-05:00`
  - `lease_until:` `2026-12-31T00:37:00-05:00`
  - `branch_or_pr:` [#69](https://github.com/DaveHomeAssist/nononsensephilly/pull/69)
  - `done_when:` Verify updated starting quantities and preserve shift records.
  - `notes:` 2026-12-30. Verified live opening stock and existing session. Checked saved shifts, mobile layouts and exports in isolation. [Release](https://github.com/DaveHomeAssist/nononsensephilly/commit/45fc5b5058824008b8487a80b9cb8405eb972106).
