// The names the server and the page share: the Kanban app (`ekajaya.kanban.app`) and the route the page reads the
// configured boards from (`/x/ekajaya.kanban/boards`).
import { kanbanPlugin } from "./plugin.ts";

/** The Kanban app. */
export const KanbanApp = kanbanPlugin.app("app");

/** Where the page reads the boards `~/.config/pi/kanban.json` lists: `/x/ekajaya.kanban/boards`. */
export const BOARDS_PATH = kanbanPlugin.route("boards");
