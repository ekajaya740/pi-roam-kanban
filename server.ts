// The boards list on the server: `GET /x/ekajaya.kanban/boards` reads `~/.config/pi/kanban.json` and answers the
// board feeds the page fetches, the file's path and what is wrong with it. A signed-in reader only.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { contribute, defineFacet, type JsonValue } from "@earendil-works/pi-roam/v1";
import { Http } from "@earendil-works/pi-roam/v1/server";
import { BOARDS_PATH } from "./contract.ts";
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
	contribute(host, kanbanPlugin.id("boards"), (self) => {
		self.contribute(Http, {
			routes: {
				[`GET ${BOARDS_PATH}`]: {
					handler: async () => {
						const config = configPath();
						const read = readBoards(config);
						const value: Record<string, JsonValue> = {
							boards: read.boards.map((board) => ({ title: board.title, url: board.url })),
							config,
						};
						if (read.problem !== undefined) value.problem = read.problem;
						return { kind: "json", value };
					},
				},
			},
		});
	});
});
