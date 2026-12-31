// The names the server and the page share: the Kanban app (`ekajaya.kanban.app`) and the routes the page reads the
// configured boards and the workspaces they work in from.
import { kanbanPlugin } from "./plugin.ts";

/** The Kanban app. */
export const KanbanApp = kanbanPlugin.app("app");

/** Where the page reads the boards `~/.config/pi/kanban.json` lists: `/x/ekajaya.kanban/boards`. */
export const BOARDS_PATH = kanbanPlugin.route("boards");

/** Where the page reads the workspaces (names, paths, attention): `/x/ekajaya.kanban/workspaces`. */
export const WORKSPACES_PATH = kanbanPlugin.route("workspaces");
