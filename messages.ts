// The plugin's texts people read: the app's title, the board kind and its view, the workspace switcher, the work
// states and the empty and error lines.

import { kanbanPlugin } from "./plugin.ts";

export const messages = kanbanPlugin.messages({
	en: {
		app: "Kanban",
		title: "Kanban",
		kindTitle: "Kanban board",
		view: "Board",
		tickRead: "View",
		allWorkspaces: "All workspaces",
		stateWorking: "Working",
		stateScheduled: "Scheduled",
		statePaused: "Paused",
		stateIdle: "Idle",
		stateDone: "Done",
		stateStopped: "Stopped",
		nothing: "Nothing here",
		noBoards: "No boards listed yet. Add a board feed to this file:",
		boardsError: "The boards could not be read:",
		boardFailed: "this feed could not be read:",
		workspacesError: "The workspaces could not be read:",
	},
	de: {
		app: "Kanban",
		title: "Kanban",
		kindTitle: "Kanban-Board",
		view: "Board",
		tickRead: "Ansehen",
		allWorkspaces: "Alle Arbeitsbereiche",
		stateWorking: "Arbeitet",
		stateScheduled: "Geplant",
		statePaused: "Pausiert",
		stateIdle: "Ruht",
		stateDone: "Fertig",
		stateStopped: "Beendet",
		nothing: "Nichts hier",
		noBoards: "Noch keine Boards eingetragen. Eine Board-Quelle in diese Datei eintragen:",
		boardsError: "Die Boards konnten nicht gelesen werden:",
		boardFailed: "diese Quelle konnte nicht gelesen werden:",
		workspacesError: "Die Arbeitsbereiche konnten nicht gelesen werden:",
	},
});
