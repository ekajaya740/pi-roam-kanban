## [0.2.0] - 2026-12-31

### Added

- A **Kanban** button in the coding app's rail (header control, below + New and Search) that opens the app.
- Board tabs when the config lists more than one board: All, then one per board.
- A board's optional `workspace` (id and name) shows as a chip that opens that workspace.
- The empty state lists both producer feeds (`ekajaya.persistent`, `ekajaya.proactive`).

### Changed

- Polished the app: tabs in the header, columns filling the width evenly (no stray scrollbar), dot-marked column
  tones, plain meta lines instead of badge pills, calmer tone edges, hover/active/focus states, reduced-motion.

## [0.1.0]

### Added

- The Kanban app: board feeds listed in `~/.config/pi/kanban.json`, each drawn as columns of cards, refreshed every 2 s.
- `GET /x/ekajaya.kanban/boards`: the configured boards, the config path and what is wrong with the file.
- The board feed (version 1) schema: columns and cards, tones, badges, details and an `open` target per card.
