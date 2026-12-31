# Kanban

Kanban boards for Pi Roam: reads board feeds other plugins serve and shows their columns and cards, live.

## What it adds

- The **Kanban app** (`ekajaya.kanban.app`, and a **Kanban** button in the coding app's rail): every board listed in
  `~/.config/pi/kanban.json`, one after another, each a row of columns of cards. With more than one board, tabs pick
  one or all. Refreshes every 2 s. A card with an `open` target is a link to that thing (or workspace) at its own page;
  a board's `workspace` shows as a chip that opens it.
- The route `GET /x/ekajaya.kanban/boards`: the boards listed in the config file, its path and what is wrong with the
  file. Signed-in readers only.

There is no kind and no agent tool. A plugin that offers a board serves its own feed; this plugin draws any feed that
follows the schema below, so the two never import each other.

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
the URL). A missing file lists no boards; a malformed one shows the problem in the app.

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
					"open": { "workspace": "<workspace id>", "thing": "<thing id>" }
				}
			]
		}
	]
}
```

- `version`: 1 (other versions are refused).
- `title`: the board's title (required); `subtitle`, `updatedAt` (ms) optional.
- `workspace`: `{ id, name }` optional — the workspace the board belongs to; its header shows a chip that opens that
  workspace. Left out, the board belongs to this Pi.
- `columns[]`: `id`, `title`, optional `tone`, and `cards[]`.
- `cards[]`: `id` (defaults to `<column>-<index>`), `title` (required), optional `subtitle`, `body`, `badges[]`,
  `details[]` (`{ label, value }`), `tone`, and `open`.
- `tone`: `neutral` (default), `info`, `ok`, `warn`, `err`, `muted` — the card's or column's edge colour.
- `open`: `{ workspace, thing? }` — a thing seen from that workspace, or the workspace when `thing` is absent. A thing is
  visible from a workspace when it lives there or above it in the workspace's path.

Feeds are checked, not trusted: wrong JSON, a wrong version or a card without a title is shown as that board's problem,
and the other boards still draw.

### A producer

- `ekajaya.persistent` serves `GET /x/ekajaya.persistent/board`: one column per run status (Running, Paused, Idle,
  Done, Stopped), one card per Objective, with its round, deadline, pause reason and verification error tail.
- `ekajaya.proactive` serves `GET /x/ekajaya.proactive/board`: columns Scheduled, Manual and Incomplete, one card per
  Task with its interval, runs today, next run and last run.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

The server test starts a whole test Pi (`testServer`) and fetches the route with a token; it needs no browser.
