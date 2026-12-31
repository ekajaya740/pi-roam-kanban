// The board feed (`version: 1`): the JSON a plugin serving a board answers its feed URL with (GET), and the
// `~/.config/pi/kanban.json` list the page's boards come from. Pure data in, checked data out.

/** How a column or a card reads at a glance: the page colors its edge (`neutral` when absent). */
export type Tone = "neutral" | "info" | "ok" | "warn" | "err" | "muted";

/** One labeled line of a card. */
export type CardDetail = { readonly label: string; readonly value: string };

/**
 * Where a card opens: a thing as seen from `workspace` (`thing`), or the workspace itself (no `thing`). Ids only:
 * a feed names nothing of the page.
 */
export type CardOpen = { readonly workspace: string; readonly thing?: string };

/** One card of a column. */
export type FeedCard = {
	readonly id: string;
	readonly title: string;
	readonly subtitle?: string;
	readonly body?: string;
	readonly badges?: readonly string[];
	readonly details?: readonly CardDetail[];
	readonly tone?: Tone;
	/** Its place on the unified board; left out, its column's id (`working`, `paused`, ...) decides. */
	readonly state?: CardState;
	readonly open?: CardOpen;
};

/** One column: its id, title, tone and cards in order. */
export type FeedColumn = {
	readonly id: string;
	readonly title: string;
	readonly tone?: Tone;
	readonly cards: readonly FeedCard[];
};

/** A board feed, version 1: its title, an optional subtitle, when it was made (ms), and its columns left to right. */
export type BoardFeed = {
	readonly version: 1;
	readonly title: string;
	readonly subtitle?: string;
	readonly updatedAt?: number;
	readonly columns: readonly FeedColumn[];
};

/**
 * The work state a card reads as on the unified board: working (a run in flight), scheduled (waiting for its next
 * run), paused (stopped by a limit, a failed check or missing settings), idle (set up, not started), done or stopped.
 */
export type CardState = "working" | "scheduled" | "paused" | "idle" | "done" | "stopped";

/** What a workspace reads as: its id, name and kind, its path from Pi down, and the agents' attention there. */
export type WorkspaceRow = {
	readonly workspace: string;
	readonly name: string;
	readonly kind: string;
	readonly path: readonly { readonly workspace: string; readonly name: string }[];
	readonly attention: "working" | "needs-you" | "failed" | "none";
};

/** What the workspaces route answers: the workspaces the reader can see, and what went wrong when something did. */
export type WorkspacesAnswer = {
	readonly workspaces: readonly WorkspaceRow[];
	readonly error?: string;
};

/** A board listed in `~/.config/pi/kanban.json`: its title (its URL when absent) and feed URL. */
export type BoardSource = { readonly title: string; readonly url: string };

/**
 * What the page reads from the plugin's route: the boards listed, the config file's path, the seeded board thing's
 * id (when it exists) and what is wrong with the file.
 */
export type BoardList = {
	readonly boards: readonly BoardSource[];
	readonly config: string;
	readonly board?: string;
	readonly problem?: string;
};

const TONES: readonly string[] = ["neutral", "info", "ok", "warn", "err", "muted"];

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
	return typeof value === "string" ? value : undefined;
}

function toneOf(value: unknown): Tone | undefined {
	return typeof value === "string" && TONES.includes(value) ? (value as Tone) : undefined;
}

const STATES: readonly string[] = ["working", "scheduled", "paused", "idle", "done", "stopped"];

/** A card's work state, when it names one of the board's states. */
export function stateOf(value: unknown): CardState | undefined {
	return typeof value === "string" && STATES.includes(value) ? (value as CardState) : undefined;
}

function detailOf(value: unknown): CardDetail | undefined {
	if (!isObject(value)) return undefined;
	const label = text(value.label);
	const val = text(value.value);
	return label === undefined || val === undefined ? undefined : { label, value: val };
}

function cardOf(value: unknown, column: string, index: number): FeedCard | { readonly problem: string } {
	if (!isObject(value)) return { problem: `card ${index + 1} in column "${column}" is not an object` };
	const title = text(value.title);
	if (title === undefined) return { problem: `card ${index + 1} in column "${column}" has no title` };
	const openRaw = value.open;
	const open =
		isObject(openRaw) && typeof openRaw.workspace === "string" && openRaw.workspace !== ""
			? {
					workspace: openRaw.workspace,
					...(text(openRaw.thing) === undefined ? {} : { thing: text(openRaw.thing) }),
				}
			: undefined;
	const badges = Array.isArray(value.badges)
		? value.badges.filter((badge): badge is string => typeof badge === "string")
		: undefined;
	const details = Array.isArray(value.details)
		? value.details.flatMap((detail): CardDetail[] => {
				const parsed = detailOf(detail);
				return parsed === undefined ? [] : [parsed];
			})
		: undefined;
	const tone = toneOf(value.tone);
	const state = stateOf(value.state);
	return {
		id: text(value.id) ?? `${column}-${index}`,
		title,
		...(text(value.subtitle) === undefined ? {} : { subtitle: text(value.subtitle) }),
		...(text(value.body) === undefined ? {} : { body: text(value.body) }),
		...(badges === undefined || badges.length === 0 ? {} : { badges }),
		...(details === undefined || details.length === 0 ? {} : { details }),
		...(tone === undefined ? {} : { tone }),
		...(state === undefined ? {} : { state }),
		...(open === undefined ? {} : { open }),
	};
}

/** Checks a feed's JSON: the board, or what is wrong with it. Unknown fields are left out. */
export function parseBoardFeed(value: unknown): { readonly feed: BoardFeed } | { readonly problem: string } {
	if (!isObject(value)) return { problem: "the feed is not a JSON object" };
	if (value.version !== 1) return { problem: `the feed is version ${String(value.version)}, not 1` };
	const title = text(value.title);
	if (title === undefined || title === "") return { problem: "the feed has no title" };
	if (!Array.isArray(value.columns)) return { problem: "the feed has no columns" };
	const columns: FeedColumn[] = [];
	for (const [i, raw] of value.columns.entries()) {
		if (!isObject(raw)) return { problem: `column ${i + 1} is not an object` };
		const id = text(raw.id) ?? `column-${i + 1}`;
		if (!Array.isArray(raw.cards)) return { problem: `column "${id}" has no cards` };
		const cards: FeedCard[] = [];
		for (const [j, rawCard] of raw.cards.entries()) {
			const card = cardOf(rawCard, id, j);
			if ("problem" in card) return card;
			cards.push(card);
		}
		const tone = toneOf(raw.tone);
		columns.push({
			id,
			title: text(raw.title) ?? id,
			...(tone === undefined ? {} : { tone }),
			cards,
		});
	}
	const updatedAt =
		typeof value.updatedAt === "number" && Number.isFinite(value.updatedAt) ? value.updatedAt : undefined;
	return {
		feed: {
			version: 1,
			title,
			...(text(value.subtitle) === undefined ? {} : { subtitle: text(value.subtitle) }),
			...(updatedAt === undefined ? {} : { updatedAt }),
			columns,
		},
	};
}

/** Checks the config file's text (`{ "boards": [{ "title", "url" }] }`): the boards, or what is wrong with it. */
export function parseBoardList(
	input: string,
): { readonly boards: readonly BoardSource[] } | { readonly problem: string } {
	let value: unknown;
	try {
		value = JSON.parse(input);
	} catch (error) {
		return { problem: `not JSON: ${error instanceof Error ? error.message : String(error)}` };
	}
	if (Array.isArray(value)) value = { boards: value };
	if (!isObject(value)) return { problem: "the file is not a JSON object" };
	if (!Array.isArray(value.boards)) return { problem: 'the file has no "boards" list' };
	const boards: BoardSource[] = [];
	for (const [i, raw] of value.boards.entries()) {
		if (!isObject(raw)) return { problem: `board ${i + 1} is not an object` };
		const url = text(raw.url);
		if (url === undefined || url === "") return { problem: `board ${i + 1} has no url` };
		if (!url.startsWith("/") && !/^https?:\/\//.test(url)) {
			return { problem: `board ${i + 1}'s url must start with "/" or "http(s)://"` };
		}
		const title = text(raw.title);
		boards.push({ title: title === undefined || title === "" ? url : title, url });
	}
	return { boards };
}

/** Checks the answer of the plugin's own boards route, as the page reads it. */
export function parseBoardListAnswer(value: unknown): BoardList {
	if (!isObject(value)) return { boards: [], config: "", problem: "the boards answer is not an object" };
	const boards: BoardSource[] = [];
	if (Array.isArray(value.boards)) {
		for (const raw of value.boards) {
			if (!isObject(raw)) continue;
			const url = text(raw.url);
			if (url === undefined || url === "") continue;
			boards.push({ title: text(raw.title) ?? url, url });
		}
	}
	const problem = text(value.problem);
	const board = text(value.board);
	return {
		boards,
		config: text(value.config) ?? "",
		...(board === undefined || board === "" ? {} : { board }),
		...(problem === undefined ? {} : { problem }),
	};
}

const ATTENTIONS: readonly string[] = ["working", "needs-you", "failed", "none"];

/** Checks the workspaces route's answer, as the page reads it. */
export function parseWorkspacesAnswer(value: unknown): WorkspacesAnswer {
	if (!isObject(value)) return { workspaces: [], error: "the workspaces answer is not an object" };
	const workspaces: WorkspaceRow[] = [];
	if (Array.isArray(value.workspaces)) {
		for (const raw of value.workspaces) {
			if (!isObject(raw)) continue;
			const workspace = text(raw.workspace);
			if (workspace === undefined || workspace === "") continue;
			const name = text(raw.name) ?? workspace;
			const path = Array.isArray(raw.path)
				? raw.path.flatMap((step): { workspace: string; name: string }[] => {
						if (!isObject(step)) return [];
						const id = text(step.workspace);
						return id === undefined ? [] : [{ workspace: id, name: text(step.name) ?? id }];
					})
				: [];
			const attention =
				typeof raw.attention === "string" && ATTENTIONS.includes(raw.attention)
					? (raw.attention as WorkspaceRow["attention"])
					: "none";
			workspaces.push({ workspace, name, kind: text(raw.kind) ?? "", path, attention });
		}
	}
	const error = text(value.error);
	return { workspaces, ...(error === undefined ? {} : { error }) };
}
