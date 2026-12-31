// The boards route on a real Pi (`testServer`): it lists the boards in the config file named by
// PI_ROAM_KANBAN_CONFIG, and answers only a signed-in reader.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { owner, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { BOARDS_PATH } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let server: TestServer;
let token: string;
let folder: string;
let config: string;

before(async () => {
	server = await testServer({ plugins: [ROOT] }, context);
	token = server.token(await owner(server, context));
	folder = mkdtempSync(join(tmpdir(), "kanban-test-"));
	config = join(folder, "kanban.json");
	process.env.PI_ROAM_KANBAN_CONFIG = config;
});

after(async () => {
	delete process.env.PI_ROAM_KANBAN_CONFIG;
	rmSync(folder, { recursive: true, force: true });
	await server.close(context);
});

function boardsUrl(): string {
	return `http://127.0.0.1:${server.port}${BOARDS_PATH}`;
}

type Answer = {
	readonly boards: readonly { title: string; url: string }[];
	readonly config: string;
	readonly board?: string;
	readonly problem?: string;
};

async function read(signedIn: boolean): Promise<{ status: number; body: Answer | undefined }> {
	const response = await fetch(boardsUrl(), {
		headers: signedIn ? { authorization: `Bearer ${token}` } : {},
	});
	const body = response.status === 200 ? ((await response.json()) as Answer) : undefined;
	return { status: response.status, body };
}

it("answers 401 without a signed-in reader", async () => {
	assert.equal((await read(false)).status, 401);
});

it("lists no boards and no problem when the file is absent, and the seeded board thing's id", async () => {
	const { status, body } = await read(true);
	assert.equal(status, 200);
	assert.equal(typeof body?.board, "string");
	assert.ok((body?.board ?? "").length > 0);
	assert.deepEqual(
		{ boards: body?.boards, config: body?.config, problem: body?.problem },
		{
			boards: [],
			config,
			problem: undefined,
		},
	);
});

it("lists the boards the file names", async () => {
	writeFileSync(config, JSON.stringify({ boards: [{ title: "Objectives", url: "/x/ekajaya.persistent/board" }] }));
	const { body } = await read(true);
	assert.deepEqual(
		{ boards: body?.boards, config: body?.config, problem: body?.problem },
		{
			boards: [{ title: "Objectives", url: "/x/ekajaya.persistent/board" }],
			config,
			problem: undefined,
		},
	);
});

it("says what is wrong with a file that does not parse", async () => {
	writeFileSync(config, "{ nope");
	const { status, body } = await read(true);
	assert.equal(status, 200);
	assert.deepEqual(body?.boards, []);
	assert.match(body?.problem ?? "", /not JSON/);
});
