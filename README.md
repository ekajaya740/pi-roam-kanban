# Kanban

Kanban boards for Pi Roam: reads board feeds other plugins serve (the persistent Objectives, the proactive Tasks, or
any other feed) and shows them, live, as one board scoped to a workspace.

## What it adds

- The **Kanban board** kind (`ekajaya.kanban.board`): a content thing with a view of its own, seeded once in Pi as
  **Kanban**. So the board sits in the coding rail's tree — the root's content, above its sessions — and opens in
  the workspace area **beside the sidebar** instead of taking over the page. Its view draws the board scoped at the
  place it is seen from; the workspace switcher opens the same board at the chosen workspace (still beside the
  sidebar). It stores nothing.
- The **Kanban app** (`ekajaya.kanban.app`, in the app switcher). Refreshes every 2 s.
  - Every task from every feed in one set of columns by its work **state**: Working, Scheduled, Paused, Idle, Done,
    Stopped. A card shows its feed's title as its source.
  - Scoped to the workspace it is opened at: a card is in scope when the workspace it calls (`open.workspace`)
    is that workspace or below it. A **workspace switcher** in the header moves the scope (All workspaces = Pi's
    root, or any workspace the reader can see, indented by its path).
- The route `GET /x/ekajaya.kanban/boards`: the boards listed in the config file, its path, the seeded board thing's
  id (`board`) and what is wrong with the file. Signed-in readers only.
- The route `GET /x/ekajaya.kanban/workspaces`: the workspaces the reader can see (id, name, kind, path from Pi down,
  attention), from the things layer's role places. Signed-in readers only.

There is no agent tool. A plugin that offers a board serves its own feed; this plugin draws any feed that follows the
schema below, so the two never import each other.

## Configure

`~/.config/pi/kanban.json` (or `PI_ROAM_KANBAN_CONFIG`):

```json
{
	"boards": [
		{ "title": "Objectives", "url": "/x/ekajaya.persistent/board" },
		{ "title": "Tasks", "url": "/x/ekajaya.proactive/board" }
	]
}
```

`url` is a path on this Pi or an http(s) URL; `title` is shown until the feed answers with its own title (defaults to
the URL). A missing file lists no boards; a malformed one shows the problem in the app. Every configured board feed's
cards land on the one board, placed by `state`.

## Board feed (version 1)

A plugin serving a board answers `GET <url>` with JSON:

```json
{
	"version": 1,
	"title": "Objectives",
	"subtitle": "from ekajaya.persistent",
	"updatedAt": 1798683231826,
	"columns": [
		{
			"id": "running",
			"title": "Running",
			"tone": "info",
			"cards": [
				{
					"id": "01a2...",
					"title": "Make the tests pass",
					"subtitle": "the goal in a line",
					"body": "a longer text (monospace, wrapped)",
					"badges": ["verify gate"],
					"details": [{ "label": "Round", "value": "2 of 10" }],
					"tone": "warn",
					"state": "working",
					"open": { "workspace": "<workspace id>", "thing": "<thing id>" }
				}
			]
		}
	]
}
```

- `version`: 1 (other versions are refused).
- `title`: the board's title (required); `subtitle`, `updatedAt` (ms) optional.
- `columns[]`: `id`, `title`, optional `tone`, and `cards[]`.
- `cards[]`: `id` (defaults to `<column>-<index>`), `title` (required), optional `subtitle`, `body`, `badges[]`,
  `details[]` (`{ label, value }`), `tone`, `state`, and `open`.
- `tone`: `neutral` (default), `info`, `ok`, `warn`, `err`, `muted`.
- `state`: `working`, `scheduled`, `paused`, `idle`, `done` or `stopped` — the card's column on the board. Left out,
  the card's column id decides (`running` reads as `working`, ...), else `idle`.
- `open`: `{ workspace, thing? }` — a thing seen from that workspace, or the workspace when `thing` is absent. Its
  `workspace` also places the card in the workspace scope.

Feeds are checked, not trusted: wrong JSON, a wrong version or a card without a title is shown as that board's problem,
and the other boards still draw.

### The producers

- `ekajaya.persistent` serves `GET /x/ekajaya.persistent/board`: one card per Objective, with its round, deadline,
  pause reason and verification error tail; states `working`, `paused`, `idle`, `done`, `stopped`.
- `ekajaya.proactive` serves `GET /x/ekajaya.proactive/board`: one card per Task, with its interval, runs today, next
  run and last run; states `scheduled` (an interval), `idle` (manual only) and `paused` (incomplete).

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

The server test starts a whole test Pi (`testServer`) and fetches the routes with a token; it needs no browser.
