// The Kanban app: the board feeds `~/.config/pi/kanban.json` lists — from any plugin that serves one — drawn as rows
// of columns of cards and refreshed every 2 s. With more than one board, tabs pick one; a board that names its
// workspace shows it as a chip that opens it. A card with an `open` target links to that thing (or workspace). The
// coding app's rail carries a Kanban button that opens this app.
import { Button, Card, Stack, Text } from "@earendil-works/elanor-react";
import {
	defineFacet,
	PAGE_SIGN_IN_STORAGE,
	SIGN_IN_STORAGE,
	type ThingId,
	Translations,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { appView, useLinks, useMessages, ViewAgendaIcon } from "@earendil-works/pi-roam/v1/web";
import { type CodingRailSection, CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { useEffect, useState } from "react";
import { BOARDS_PATH, KanbanApp } from "./contract.ts";
import {
	type BoardFeed,
	type BoardList,
	type BoardSource,
	type FeedCard,
	parseBoardFeed,
	parseBoardListAnswer,
} from "./feed.ts";
import styles from "./kanban.module.css";
import { messages } from "./messages.ts";
import { kanbanPlugin } from "./plugin.ts";

const REFRESH_MS = 2_000;
/** The tab that shows every board, where there is more than one. */
const ALL = "all";

type BoardState =
	| { readonly kind: "loading" }
	| { readonly kind: "failed"; readonly error: string }
	| { readonly kind: "board"; readonly feed: BoardFeed };

/** The rail's Kanban button: opens the app from wherever the rail stands. */
function KanbanRail({ root }: { readonly root: WorkspaceId }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	return (
		<Button
			data-kanban-rail=""
			hierarchy="tertiary"
			iconStart={<ViewAgendaIcon />}
			onClick={() => links.open({ kind: "workspace", workspace: root }, { kind: "app", app: KanbanApp })}
		>
			{t("app")}
		</Button>
	);
}

/** The coding rail's header control: below + New and Search (order 3). */
const RAIL_SECTION: CodingRailSection = {
	slot: "header",
	part: kanbanPlugin.id("rail"),
	order: 3,
	component: KanbanRail,
};

/** The page's sign-in token, for a route on this Pi: the tab's own, else the origin's. */
function signInToken(): string | undefined {
	try {
		return sessionStorage.getItem(PAGE_SIGN_IN_STORAGE) ?? localStorage.getItem(SIGN_IN_STORAGE) ?? undefined;
	} catch {
		return undefined;
	}
}

/** Reads a JSON answer; a path on this Pi carries the reader's sign-in, another origin's URL carries none. */
async function readJson(url: string, signal: AbortSignal): Promise<unknown> {
	const headers: Record<string, string> = {};
	const token = url.startsWith("/") ? signInToken() : undefined;
	if (token !== undefined) headers.authorization = `Bearer ${token}`;
	const response = await fetch(url, { cache: "no-store", headers, signal });
	if (!response.ok) throw new Error(`${response.status} ${response.statusText}`.trim());
	return await response.json();
}

function errorText(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

export default defineFacet((_host, self) => {
	appView(self, {
		id: KanbanApp,
		title: messages.message("app"),
		icon: ViewAgendaIcon,
		component: KanbanScreen,
	});
	self.contribute(CodingRailSections, [RAIL_SECTION]);
	self.contribute(Translations, messages.translations);
});

/** The app: the configured boards, each refreshed every 2 s; a new answer replaces what the page shows. */
function KanbanScreen() {
	const { t } = useMessages(messages);
	const [list, setList] = useState<BoardList | undefined>();
	const [listError, setListError] = useState<string | undefined>();
	const [boards, setBoards] = useState<readonly BoardState[]>([]);
	const [picked, setPicked] = useState<string>(ALL);

	useEffect(() => {
		let live = true;
		const controller = new AbortController();
		let listSignature = "";
		let boardSignature = "";
		const tick = async () => {
			try {
				const next = parseBoardListAnswer(await readJson(BOARDS_PATH, controller.signal));
				const nextListSignature = JSON.stringify(next);
				if (nextListSignature !== listSignature) {
					listSignature = nextListSignature;
					if (live) {
						setList(next);
						setListError(undefined);
					}
				}
				const nextBoards = await Promise.all(
					next.boards.map(async (source): Promise<BoardState> => {
						try {
							const parsed = parseBoardFeed(await readJson(source.url, controller.signal));
							return "problem" in parsed
								? { kind: "failed", error: parsed.problem }
								: { kind: "board", feed: parsed.feed };
						} catch (error) {
							return controller.signal.aborted
								? { kind: "loading" }
								: { kind: "failed", error: errorText(error) };
						}
					}),
				);
				const nextBoardSignature = JSON.stringify(nextBoards);
				if (nextBoardSignature !== boardSignature) {
					boardSignature = nextBoardSignature;
					if (live) setBoards(nextBoards);
				}
			} catch (error) {
				if (live && !controller.signal.aborted) setListError(errorText(error));
			}
		};
		void tick();
		const timer = setInterval(() => void tick(), REFRESH_MS);
		return () => {
			live = false;
			controller.abort();
			clearInterval(timer);
		};
	}, []);

	const sources = list?.boards ?? [];
	// A tab for a board that left the config falls back to showing them all.
	const active =
		picked === ALL || sources.length <= 1 || !sources.some((source) => source.url === picked) ? ALL : picked;
	const showing = sources
		.map((source, index) => ({ source, state: boards[index] ?? ({ kind: "loading" } as BoardState) }))
		.filter(({ source }) => active === ALL || source.url === active);

	return (
		<div className={styles.page} data-kanban="">
			<header className={styles.header}>
				<Text className={styles.title} data-kanban-title="">
					{t("title")}
				</Text>
				{sources.length > 1 && (
					<div aria-label={t("boards")} className={styles.tabs} role="tablist">
						{[
							{ key: ALL, title: t("allBoards") },
							...sources.map((source) => ({ key: source.url, title: source.title })),
						].map((tab) => (
							<button
								aria-selected={active === tab.key}
								className={styles.tab}
								data-active={active === tab.key ? "" : undefined}
								data-kanban-tab={tab.key}
								key={tab.key}
								onClick={() => setPicked(tab.key)}
								role="tab"
								type="button"
							>
								{tab.title}
							</button>
						))}
					</div>
				)}
			</header>
			{listError !== undefined && (
				<Text className={styles.error} data-kanban-error="">
					{`${t("boardsError")} ${listError}`}
				</Text>
			)}
			{list?.problem !== undefined && (
				<Text className={styles.error} data-kanban-problem="">
					{list.problem}
				</Text>
			)}
			{list !== undefined && sources.length === 0 && (
				<div className={styles.empty} data-kanban-empty="">
					<Text className={styles.emptyTitle}>{t("noBoards")}</Text>
					<Text className={styles.configPath} data-kanban-config="">
						{list.config}
					</Text>
					<pre className={styles.sample}>
						{`{\n  "boards": [\n    { "title": "Objectives", "url": "/x/ekajaya.persistent/board" },\n    { "title": "Tasks", "url": "/x/ekajaya.proactive/board" }\n  ]\n}`}
					</pre>
				</div>
			)}
			{showing.map(({ source, state }) => (
				<Board key={source.url} source={source} state={state} />
			))}
		</div>
	);
}

/** One board: its title, its workspace chip, then its columns left to right, or its loading or failed state. */
function Board({ source, state }: { readonly source: BoardSource; readonly state: BoardState }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const workspace = state.kind === "board" ? state.feed.workspace : undefined;
	return (
		<section className={styles.board} data-kanban-board={source.url}>
			<div className={styles.boardHead}>
				<Text className={styles.boardTitle} data-kanban-board-title="">
					{state.kind === "board" ? state.feed.title : source.title}
				</Text>
				{workspace !== undefined && (
					<a
						className={styles.workspaceChip}
						data-kanban-workspace={workspace.id}
						href={links.href({ kind: "workspace", workspace: workspace.id as WorkspaceId })}
					>
						{workspace.name}
					</a>
				)}
				{state.kind === "board" && state.feed.subtitle !== undefined && (
					<Text className={styles.boardSubtitle}>{state.feed.subtitle}</Text>
				)}
			</div>
			{state.kind === "loading" ? (
				<Text className={styles.note}>{t("loading")}</Text>
			) : state.kind === "failed" ? (
				<Text className={styles.error} data-kanban-board-error="">
					{`${t("boardFailed")} ${state.error}`}
				</Text>
			) : (
				<div className={styles.columns} data-kanban-columns="">
					{state.feed.columns.map((column) => (
						<div
							className={styles.column}
							data-kanban-column={column.id}
							data-tone={column.tone ?? "neutral"}
							key={column.id}
						>
							<div className={styles.columnHead}>
								<span aria-hidden className={styles.toneDot} />
								<Text className={styles.columnTitle}>{column.title}</Text>
								<span className={styles.count}>{column.cards.length}</span>
							</div>
							{column.cards.length === 0 ? (
								<Text className={styles.emptyColumn}>{t("nothing")}</Text>
							) : (
								<Stack align="stretch" gap="xSmall">
									{column.cards.map((card) => (
										<CardView card={card} key={card.id} />
									))}
								</Stack>
							)}
						</div>
					))}
				</div>
			)}
		</section>
	);
}

/** Items with a key that stays put as the list changes: the item's text and its place among equal ones. */
function keyed<T>(
	items: readonly T[],
	keyOf: (item: T) => string,
): readonly { readonly item: T; readonly key: string }[] {
	const seen = new Map<string, number>();
	return items.map((item) => {
		const base = keyOf(item);
		const count = (seen.get(base) ?? 0) + 1;
		seen.set(base, count);
		return { item, key: `${base}#${count}` };
	});
}

/** One card; a link to its target when it names one. */
function CardView({ card }: { readonly card: FeedCard }) {
	const links = useLinks();
	const target =
		card.open === undefined
			? undefined
			: card.open.thing === undefined
				? { kind: "workspace" as const, workspace: card.open.workspace as WorkspaceId }
				: {
						kind: "thing" as const,
						workspace: card.open.workspace as WorkspaceId,
						thing: card.open.thing as ThingId,
					};
	const tone = card.tone ?? "neutral";
	const content = (
		<Stack align="stretch" gap="xSmall">
			<Stack align="stretch" gap="xxSmall">
				<Text className={styles.cardTitle} data-kanban-card-title="">
					{card.title}
				</Text>
				{card.subtitle !== undefined && <Text className={styles.cardSubtitle}>{card.subtitle}</Text>}
			</Stack>
			{card.badges !== undefined && card.badges.length > 0 && (
				<Text className={styles.cardMeta}>{card.badges.join(" · ")}</Text>
			)}
			{card.details !== undefined && card.details.length > 0 && (
				<div className={styles.details}>
					{keyed(card.details, (detail) => `${detail.label}\u0000${detail.value}`).map(({ item: detail, key }) => (
						<div className={styles.detail} key={key}>
							<span className={styles.detailLabel}>{detail.label}</span>
							<span className={styles.detailValue}>{detail.value}</span>
						</div>
					))}
				</div>
			)}
			{card.body !== undefined && <pre className={styles.cardBody}>{card.body}</pre>}
		</Stack>
	);
	if (target === undefined) {
		return (
			<Card className={styles.card} data-kanban-card={card.id} data-tone={tone} padded={false}>
				{content}
			</Card>
		);
	}
	return (
		<Card
			className={`${styles.card} ${styles.cardLink}`}
			data-kanban-card={card.id}
			data-tone={tone}
			padded={false}
			// biome-ignore lint/a11y/useAnchorContent: Elanor's Card renders its children inside the link.
			render={<a href={links.href(target, { kind: "default" })} />}
		>
			{content}
		</Card>
	);
}
