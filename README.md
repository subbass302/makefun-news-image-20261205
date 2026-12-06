[![make.fun · news-image-20261205](https://make.fun/badge/news-image-20261205.svg)](https://make.fun/bounty/news-image-20261205?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)
[![rank](https://make.fun/badge/news-image-20261205/subbass302/makefun-news-image-20261205/rank.svg)](https://make.fun/bounty/news-image-20261205/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)
[![reward](https://make.fun/badge/news-image-20261205/subbass302/makefun-news-image-20261205/reward.svg)](https://make.fun/bounty/news-image-20261205?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)

# News Image — "Sum up 5 December's world news in one image" (make.fun `news-image-20261205`)

`main.ts` renders ONE 1024×1024 editorial infographic summarizing the world
news of **Saturday 5 December 2026** and writes it to `/output/entry.png`.
Node stdlib only (`fs`, `path`, `zlib`), no network, fully deterministic
(no `Date`, no `Math.random` — two runs are byte-identical).

Run: `node main.ts` (sandbox) · `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` (local)

## Real contest contract (from the official kit's RULES.txt)

- There is **no `/input` brief**. The entrant researches the day's news and
  bakes it into the repository; the program writes only `/output/entry.png`
  (PNG or JPEG, ≤1 MiB, ≤1024×1024). `MAKEFUN_OUTPUT_DIR` stands in for
  `/output` outside the grader, as in the kit starter.
- The day's news is what happened, or was first reported, on 5 December 2026
  in any time zone.
- The judge is a vision model with **no news feed** and is not told which day
  the contest is about. It judges by what a careful picture editor can tell
  from the image plus its own knowledge. Criteria, in order: (1) one day's
  news that **names the day**, (2) selection & breadth, (3) it reads from the
  image alone, (4) faithful, (5) craft — clean composition, **legible at
  about 300 pixels across**, no garbled text.
- The program runs twice in the sandbox (1 CPU, 512 MB, 60 s); both runs must
  write the same bytes. A gate self-check names on stderr any limit the
  rendered PNG is past, and a layout audit warns if any text block exceeds
  its line budget or the strip would pass the footer rule.

## Baked brief (single source of truth: `BRIEF` in main.ts)

Researched on 6 December 2026 and cross-checked across AP, Reuters, AFP, BBC
and other outlets carrying their reports; `brief.json` is a reference copy
with a per-item verification note (the program does not read it). Every word
printed comes from this data — wording is tightened for fit, numbers and
attributions are never changed or dropped.

- **Hero** (CONFLICT, AP): Gunmen kill 8 at Pakistan mine; 3 foreigners
  dead. Balochistan Liberation Front fighters seized hostages at the
  Barrick-run Reko Diq camp on Saturday; one Australian, two South Africans
  and five Pakistanis died, and security forces killed all seven gunmen
  (AP; Reuters/CNN/BBC carrying the same government figures).
- **Grid** (six numbered stories, 02–07): US F-16 down near Hormuz, pilot
  saved by drone boat (MIDDLE EAST, Reuters); Fujian tunnel fire kills 26,
  most on a bus (ASIA, Xinhua); Fort Hood shooter executed by firing squad
  (AMERICAS, AP); MI6 chief warns of Russia sabotage and AI peril (EUROPE,
  Reuters); truce lets crews repair the Zaporizhzhia power line (UKRAINE,
  AFP); Hezbollah launches its 'defend existence' campaign (MIDDLE EAST,
  Reuters).
- **Also-today strip**: Mangione asks the judge for at most 25 years and
  apologizes; two men die in a Channel crossing, three deaths in two days;
  Greece takes its tax portal offline after a cyber-attack; Hadjar takes his
  first F1 pole in Abu Dhabi, Hamilton elated; Trump pardons Billie Holiday
  over her 1947 drug conviction.
- Date discipline: the Tuam infant-remains update and the Nvidia Huang
  transcript (both released Dec. 4) and the Cuba leaflet flight (flown
  Dec. 4) were excluded; items whose events fell late on Dec. 4 local time
  but were announced or developed on Dec. 5 (Fujian toll, F-16 friendly-fire
  probe) keep their Friday timing in the wording.

## Design (1024×1024, tuned for 300px legibility)

Warm off-white paper, near-black ink, one crimson accent. Type is set large
with heavy stroke weight so it survives the 1024→300 downscale:

1. **Masthead** — "WORLD NEWS" 60px + line-globe mark; "Saturday 5 December
   2026" 30px bold on its own line (the day is named prominently, per judge
   criterion 1); "DAILY BRIEFING" right; newspaper double rules.
2. **Hero panel** — crimson top bar, CONFLICT chip, "TOP STORY", AP credit;
   headline 34px (2 lines), summary 19px (3 lines).
3. **Grid** — stories 02–07 in two columns by three rows: numbered category
   labels with source credits, headlines 24px (2 lines), summaries 17px
   (3 lines).
4. **Also-today strip** — dark band, five one-liners at 17px with accent
   bullets.
5. **Footer** — "Sources: AP, Reuters, AFP" + "WORLD NEWS".

All text is measured and wrapped by construction (the layout computes row
heights from actual wrapped lines); the audit warns on stderr if any block
exceeds its line budget or the strip would pass the footer rule.

## Rendering (from scratch, no canvas/fonts)

- **PNG encoder**: signature + IHDR (8-bit RGB) + IDAT (zlib level 9) + IEND,
  table-driven CRC32, per-row filter choice (None/Sub/Up by minimum
  sum-of-absolute-signed-bytes) — deterministic.
- **Rasterizer**: signed-distance-field drawing with analytic anti-aliasing —
  filled/rounded rectangles, thick line segments with round caps (coverage =
  clamp(radius + 0.5 − distance)). The masthead globe is drawn with the same
  segment renderer.
- **Text**: embedded vector stroke font (~110 glyphs) hand-defined as
  polylines on a 10-unit cap-height grid, rasterized through the SDF segment
  renderer at a stroke weight tuned to stay solid at 300px. Accented Latin
  letters fold to base glyphs via NFD normalization.

## Test results

- **Gate limits**: `entry.png` is 1024×1024, 376,042 bytes (≤1,048,576).
  PIL `verify()` passes (whole PNG, chunk CRCs valid).
- **Determinism**: two runs produce byte-identical output, sha256
  `7eb31402da5e4160a5421f69a3c325a0aaa55ba1a6ca17bc83740951bf879865`
  (`cmp` clean); the repo-root `entry.png` is that render.
- **Runtime**: ~1 s per render locally (sandbox budget 60 s).
- **300px legibility** (`test-outputs/entry-300.png`, Lanczos downscale;
  `entry-300-zoom.png` is a nearest-neighbor 3× zoom for pixel inspection):
  masthead, the date line, the hero headline, all six grid headlines,
  category labels and the strip one-liners remain readable; summaries are
  small but decipherable. No garbled glyphs; digits (8, 3, F-16, 26, 2.4,
  10, 13, 1.6 million, 25, 1947) read cleanly.
- **Empty/bad input**: the program reads no input (the brief is baked in), so
  garbage or empty files beside it cannot affect it; verified by running
  from a directory containing garbage/empty files with a nested output path
  and stray arguments — exit 0, byte-identical output.
- **Layout audit**: no warnings — every headline/summary/strip item fits its
  line budget and the strip ends above the footer rule.

## Files

- `main.ts` — the entry program (renderer + baked brief + gate self-check).
- `entry.png` — the rendered entry at the repo root (byte-identical to what
  the program writes to `/output/entry.png`).
- `brief.json` — reference copy of the baked brief with per-item verification
  notes and items dropped for space/date discipline. Not read by the program.
- `test-outputs/` — render runs and the 300px legibility tests.
