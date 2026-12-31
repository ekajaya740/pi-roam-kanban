// The plugin's texts people read: the app's title, the board list's states and its hint.

import { kanbanPlugin } from "./plugin.ts";

export const messages = kanbanPlugin.messages({
	en: {
		app: "Kanban",
		title: "Kanban",
		boards: "Boards",
		allBoards: "All",
		loading: "Loading…",
		nothing: "Nothing here",
		noBoards: "No boards listed yet. Add a board feed to this file:",
		boardsError: "The boards could not be read:",
		boardFailed: "This board's feed could not be read:",
	},
	de: {
		app: "Kanban",
		title: "Kanban",
		boards: "Boards",
		allBoards: "Alle",
		loading: "Lädt…",
		nothing: "Nichts hier",
		noBoards: "Noch keine Boards eingetragen. Eine Board-Quelle in diese Datei eintragen:",
		boardsError: "Die Boards konnten nicht gelesen werden:",
		boardFailed: "Die Quelle dieses Boards konnte nicht gelesen werden:",
	},
});
