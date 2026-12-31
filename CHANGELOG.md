## [0.4.0] - 2026-12-31

### Removed

- The Fleet view and the Board/Fleet tabs. Fleet is not the kanban's job; the board is the app's one view.
  The workspaces route stays (the workspace switcher and the scoping read it).

## [0.3.0] - 2026-12-31

### Added

- The **board** is one unified view of every feed: columns by work state (Working, Scheduled, Paused, Idle, Done,
  Stopped); cards carry `state` (or their column id decides).
- The board is **scoped by workspace**: cards whose `open.workspace` is the opened workspace or below it; a workspace
  switcher in the header moves the scope (All workspaces, or any workspace the reader can see).
- The **fleet** view: not scoped by workspace; workspaces (sessions) by attention, each with the tasks from every feed
  calling it.
- GET /x/ekajaya.kanban/workspaces: the workspaces the reader can see, name, path and attention.

### Changed

- Removed the per-board tabs and the board's optional workspace field (superseded by scoping and the fleet).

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
