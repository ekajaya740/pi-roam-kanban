// The names the server and the page share: the Kanban app (`ekajaya.kanban.app`), the Kanban board kind
// (`ekajaya.kanban.board`) that shows in the coding rail's tree and opens the board as a thing view beside the
// sidebar, and the routes the page reads the configured boards and the workspaces they work in from.
import { obj, viewer } from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { kanbanPlugin } from "./plugin.ts";

/** The Kanban app. */
export const KanbanApp = kanbanPlugin.app("app");

/** The board's view: the thing's one view, the board in the workspace area beside the sidebar. */
export const BoardView = kanbanPlugin.view("board");

/**
 * A Kanban board: a content thing with a view of its own, so the board shows in the coding rail's tree (a place's
 * content, above its sessions) and opens there. It stores nothing — the boards come from the feeds the config file
 * lists — and one is seeded in Pi as "Kanban": the root's board, every workspace, switched from its header.
 */
export const BoardKind = kanbanPlugin.thing("board", {
	version: 1,
	state: {},
	ticks: {
		read: { label: messages.message("tickRead"), gives: [], atLeast: viewer },
	},
	input: obj({}),
	seed: { name: "Kanban", input: {} },
});

/** Where the page reads the boards `~/.config/pi/kanban.json` lists: `/x/ekajaya.kanban/boards`. */
export const BOARDS_PATH = kanbanPlugin.route("boards");

/** Where the page reads the workspaces (names, paths, attention): `/x/ekajaya.kanban/workspaces`. */
export const WORKSPACES_PATH = kanbanPlugin.route("workspaces");
