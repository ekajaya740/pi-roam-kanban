// The board kind, the boards list and the workspaces on the server: the board kind is served (with its one seeded
// thing in Pi, "Kanban", the sidebar's board); `GET /x/ekajaya.kanban/boards` reads `~/.config/pi/kanban.json` and
// answers the board feeds the page fetches, the file's path, the seeded board's id and what is wrong with the file;
// `GET /x/ekajaya.kanban/workspaces` answers the workspaces this reader can see (name, path, kind and attention), for
// the board's workspace switcher and its scoping. Signed-in readers only.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
	type Ctx,
	contribute,
	defineFacet,
	type JsonValue,
	PI_WORKSPACE,
	RolePlaces,
} from "@earendil-works/pi-roam/v1";
import { Http, type HttpResponse, OneThing, thingServer } from "@earendil-works/pi-roam/v1/server";
import { BOARDS_PATH, BoardKind, WORKSPACES_PATH } from "./contract.ts";
import { type BoardSource, parseBoardList } from "./feed.ts";
import { kanbanPlugin } from "./plugin.ts";

/** What reading the config file answers: its boards, and what is wrong with the file when something is. */
export type ReadBoards = { readonly boards: readonly BoardSource[]; readonly problem?: string };

/** The config file's path: `~/.config/pi/kanban.json`, or `PI_ROAM_KANBAN_CONFIG` when set (a test's own). */
export function configPath(): string {
	return process.env.PI_ROAM_KANBAN_CONFIG ?? join(homedir(), ".config", "pi", "kanban.json");
}

/** Reads the config file: its boards, or what is wrong with the file (a missing file lists none, not a problem). */
export function readBoards(path: string): ReadBoards {
	let input: string;
	try {
		input = readFileSync(path, "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return { boards: [] };
		return {
			boards: [],
			problem: `cannot read the file: ${error instanceof Error ? error.message : String(error)}`,
		};
	}
	const parsed = parseBoardList(input);
	return "problem" in parsed ? { boards: [], problem: parsed.problem } : { boards: parsed.boards };
}

export default defineFacet((host) => {
	// The board kind: nothing to serve but its registration (its one thing is seeded in Pi, and the feeds are routes).
	thingServer(host, BoardKind, { implement: () => ({}) });
	contribute(host, kanbanPlugin.id("boards"), (self) => {
		self.contribute(Http, {
			routes: {
				[`GET ${BOARDS_PATH}`]: {
					handler: async (_request, ctx) => {
						const config = configPath();
						const read = readBoards(config);
						const board = (await ctx.get(OneThing, { kind: BoardKind.name })).thing.value;
						const value: Record<string, JsonValue> = {
							boards: read.boards.map((board) => ({ title: board.title, url: board.url })),
							config,
						};
						if (board !== "") value.board = board;
						if (read.problem !== undefined) value.problem = read.problem;
						return { kind: "json", value };
					},
				},
			},
		});
	});
	contribute(host, kanbanPlugin.id("workspaces"), (self) => {
		self.contribute(Http, {
			routes: {
				[`GET ${WORKSPACES_PATH}`]: { handler: (_request, ctx) => workspaces(ctx) },
			},
		});
	});
});

/** The workspaces the reader can see, as the things layer lists them for the rail and the agent tools. */
async function workspaces(ctx: Ctx): Promise<HttpResponse> {
	try {
		const listed = await ctx.get(RolePlaces, {
			under: PI_WORKSPACE,
			kind: "",
			containers: false,
			makes: "",
			activity: true,
		});
		const watched = await listed.list.watch(ctx);
		const value = watched.value;
		await watched.stop();
		const rows = value.rows.map((row) => ({
			workspace: row.workspace,
			name: row.name,
			kind: row.kind,
			path: row.path.map((step) => ({ workspace: step.workspace, name: step.name })),
			attention: row.activity?.attention ?? "none",
		}));
		return { kind: "json", value: { workspaces: rows } as unknown as JsonValue };
	} catch (error) {
		return { kind: "json", value: { workspaces: [], error: String(error) } };
	}
}
