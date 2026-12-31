// The board feed and the config file's checks: what a feed or a config file answers with, and what is refused.
import assert from "node:assert/strict";
import { it } from "node:test";
import { parseBoardFeed, parseBoardList, parseBoardListAnswer, parseWorkspacesAnswer } from "../feed.ts";

it("reads a board feed with columns, cards, details, badges, a state and an open target", () => {
	const parsed = parseBoardFeed({
		version: 1,
		title: "Objectives",
		subtitle: "from the plugin",
		updatedAt: 1_700_000_000_000,
		columns: [
			{
				id: "running",
				title: "Running",
				tone: "info",
				cards: [
					{
						id: "o1",
						title: "Fix the tests",
						subtitle: "make them pass",
						body: "verify output",
						badges: ["verify gate"],
						details: [{ label: "Round", value: "2 of 10" }],
						tone: "warn",
						state: "working",
						open: { workspace: "ws-1", thing: "t-1" },
					},
					{ title: "No id, no open" },
				],
			},
		],
	});
	assert.ok("feed" in parsed);
	assert.equal(parsed.feed.title, "Objectives");
	assert.equal(parsed.feed.columns.length, 1);
	const [first, second] = parsed.feed.columns[0]!.cards;
	assert.equal(first.id, "o1");
	assert.equal(first.tone, "warn");
	assert.equal(first.state, "working");
	assert.deepEqual(first.open, { workspace: "ws-1", thing: "t-1" });
	assert.deepEqual(first.details, [{ label: "Round", value: "2 of 10" }]);
	assert.equal(second.id, "running-1");
	assert.equal(second.open, undefined);
	assert.equal(second.state, undefined);
});

it("refuses a feed that is not version 1 or lacks its title or columns", () => {
	assert.deepEqual(parseBoardFeed(null), { problem: "the feed is not a JSON object" });
	assert.match(problemOf(parseBoardFeed({ version: 2, title: "x", columns: [] })), /not 1/);
	assert.match(problemOf(parseBoardFeed({ version: 1, columns: [] })), /no title/);
	assert.match(problemOf(parseBoardFeed({ version: 1, title: "x" })), /no columns/);
	assert.match(problemOf(parseBoardFeed({ version: 1, title: "x", columns: [{}] })), /has no cards/);
	assert.match(problemOf(parseBoardFeed({ version: 1, title: "x", columns: [{ id: "c", cards: [{}] }] })), /no title/);
});

function problemOf(parsed: ReturnType<typeof parseBoardFeed>): string {
	return "problem" in parsed ? parsed.problem : "";
}

it("reads the config file's boards, defaulting a missing title to its url", () => {
	const parsed = parseBoardList(
		'{ "boards": [{ "url": "/x/ekajaya.persistent/board" }, { "title": "Mine", "url": "http://127.0.0.1:9/b" }] }',
	);
	assert.ok("boards" in parsed);
	assert.deepEqual(parsed.boards, [
		{ title: "/x/ekajaya.persistent/board", url: "/x/ekajaya.persistent/board" },
		{ title: "Mine", url: "http://127.0.0.1:9/b" },
	]);
});

it("refuses a config file that is not JSON, has no boards or a board URL it cannot fetch", () => {
	assert.match(problemOfList(parseBoardList("{")), /not JSON/);
	assert.match(problemOfList(parseBoardList("{}")), /no "boards"/);
	assert.deepEqual(parseBoardList("[]"), { boards: [] });
	assert.match(problemOfList(parseBoardList('{"boards":[{}]}')), /no url/);
	assert.match(problemOfList(parseBoardList('{"boards":[{"url":"ftp://x"}]}')), /must start/);
});

function problemOfList(parsed: ReturnType<typeof parseBoardList>): string {
	return "problem" in parsed ? parsed.problem : "";
}

it("reads the boards answer the route gives the page, keeping a problem", () => {
	assert.deepEqual(parseBoardListAnswer({ boards: [], config: "/c/kanban.json" }), {
		boards: [],
		config: "/c/kanban.json",
	});
	assert.deepEqual(parseBoardListAnswer({ boards: [{ url: "/x/b" }], config: "/c", problem: "bad file", board: "" }), {
		boards: [{ title: "/x/b", url: "/x/b" }],
		config: "/c",
		problem: "bad file",
	});
	assert.deepEqual(parseBoardListAnswer({ boards: [], config: "/c", board: "b-1" }), {
		boards: [],
		config: "/c",
		board: "b-1",
	});
	assert.equal(parseBoardListAnswer("nonsense").problem, "the boards answer is not an object");
});

it("reads the workspaces answer: names, paths and attention, and an error when there is one", () => {
	assert.deepEqual(
		parseWorkspacesAnswer({
			workspaces: [
				{
					workspace: "s1",
					name: "A session",
					kind: "pi.sessions.session",
					path: [
						{ workspace: "root", name: "Root" },
						{ workspace: "s1", name: "A session" },
					],
					attention: "working",
				},
				{ workspace: "s2", kind: "pi.sessions.session", attention: "bogus" },
			],
		}),
		{
			workspaces: [
				{
					workspace: "s1",
					name: "A session",
					kind: "pi.sessions.session",
					path: [
						{ workspace: "root", name: "Root" },
						{ workspace: "s1", name: "A session" },
					],
					attention: "working",
				},
				{ workspace: "s2", name: "s2", kind: "pi.sessions.session", path: [], attention: "none" },
			],
		},
	);
	assert.equal(parseWorkspacesAnswer({ workspaces: [], error: "nope" }).error, "nope");
	assert.equal(parseWorkspacesAnswer("nonsense").error, "the workspaces answer is not an object");
});
