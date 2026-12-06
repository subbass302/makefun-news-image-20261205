[![make.fun · news-image-20261205](https://make.fun/badge/news-image-20261205.svg)](https://make.fun/bounty/news-image-20261205?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)
[![rank](https://make.fun/badge/news-image-20261205/subbass302/makefun-news-image-20261205/rank.svg)](https://make.fun/bounty/news-image-20261205/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)
[![reward](https://make.fun/badge/news-image-20261205/subbass302/makefun-news-image-20261205/reward.svg)](https://make.fun/bounty/news-image-20261205?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)

# News Image — 5 December 2026 (make.fun `news-image-20261205`)

`main.ts` renders one 1024×1024 editorial briefing image summing up the
world news of **Saturday 5 December 2026** and writes it to
`/output/entry.png`. Node standard library only (`fs`, `path`, `zlib`),
no network, no input files, fully deterministic — two runs produce
byte-identical output (sha256
`ceb93fc36d498660c29888a36417b0bb6f957f290d2e73944f580b6bbf0e1335`,
274,060 bytes). Set `MAKEFUN_OUTPUT_DIR` to redirect the output
directory for local runs.

## Baked brief

The day's news is baked into the program as data. Every figure and
attribution was cross-checked against at least two independent reports
(AP, Reuters, AFP, Xinhua and outlets carrying their reports); wording
is tightened only for fit, numbers and sources are unchanged.

- **01 CONFLICT / AP** — Gunmen kill 8 at Pakistan mine; 3 foreigners
  dead (Reko Diq camp, Balochistan Liberation Front; 1 Australian,
  2 South Africans, 5 Pakistanis; all 7 gunmen killed).
- **02 MIDDLE EAST / Reuters** — US F-16 down near Hormuz; pilot saved
  by drone boat.
- **03 ASIA / Xinhua** — Fujian tunnel fire kills 26, most on a bus
  (2.4 km Jikeng Tunnel; 10 injured).
- **04 AMERICAS / AP** — Fort Hood shooter executed by firing squad
  (Nidal Hasan, 13 killed in 2009; first since World War II).
- **05 EUROPE / Reuters** — MI6 chief warns of Russia sabotage and AI
  peril (1.6 million Russian casualties cited in Doha).
- **06 UKRAINE / AFP** — Truce lets crews repair Zaporizhzhia power
  line (ninth IAEA-brokered ceasefire; line lost Nov. 25).
- **07 MIDDLE EAST / Reuters** — Hezbollah launches 'defend existence'
  campaign.
- **Also today** — Mangione asks judge for at most 25 years; two men
  die in Channel crossing; Greece takes tax portal offline after
  cyber-attack; Hadjar takes first F1 pole in Abu Dhabi; Trump
  pardons Billie Holiday over 1947 drug conviction.

## Rendering

- Hand-rolled PNG encoder: 8-bit RGB, per-row filter 0, zlib level 9,
  table-driven CRC32.
- Condensed vector stroke font (cap height 10 units, x-height 7)
  drawn as thick anti-aliased segments with round caps; stroke weight
  is chosen per text run, so one outline serves regular and bold.
- Layout: navy masthead naming the day, lead-story panel, six
  numbered stories with a left rail for number, category and source,
  and a navy also-today strip. Type is large and heavy so headlines
  stay legible at 300 pixels wide; verified by downscale inspection.
- The program reads no input, so empty or garbage files beside it
  cannot affect the output (verified: exit 0, identical bytes).

## Files

- `main.ts` — the entry program (renderer plus baked brief).
- `entry.png` — the rendered entry at the repo root, byte-identical
  to what the program writes to `/output/entry.png`.
