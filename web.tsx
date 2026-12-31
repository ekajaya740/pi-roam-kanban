// The Kanban app and the Kanban board thing: boards from any plugin that serves a board feed (ekajaya.persistent,
// ekajaya.proactive, ...), drawn as one board of every task in a set of columns by its state, scoped to the workspace
// it is opened at — a workspace switcher moves the scope. Refreshes every 2 s. It shows twice: as the app, and as
// the seeded board thing ("Kanban") in the coding rail's tree, whose view draws the same board beside the sidebar.
import { Button, Card, Stack, Text } from "@earendil-works/elanor-react";
import {
	defineFacet,
	PAGE_SIGN_IN_STORAGE,
	SIGN_IN_STORAGE,
	type ThingId,
	Translations,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
	type AppProps,
	appView,
	CheckIcon,
	KeyboardArrowDownIcon,
	Menu,
	type ThingViewProps,
	thingPage,
	useLinks,
	useMessages,
	usePopup,
	ViewAgendaIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useState } from "react";
import { BOARDS_PATH, BoardKind, BoardView, KanbanApp, WORKSPACES_PATH } from "./contract.ts";
import {
	type BoardFeed,
	type BoardList,
	type BoardSource,
	type CardState,
	type FeedCard,
	parseBoardFeed,
	parseBoardListAnswer,
	parseWorkspacesAnswer,
	type Tone,
	type WorkspaceRow,
	type WorkspacesAnswer,
} from "./feed.ts";
import styles from "./kanban.module.css";
import { messages } from "./messages.ts";

const REFRESH_MS = 2_000;

/** The board's columns, left to right: every work state a feed's card can name. */
const STATE_COLUMNS: readonly { readonly id: CardState; readonly tone: Tone }[] = [
	{ id: "working", tone: "info" },
	{ id: "scheduled", tone: "info" },
	{ id: "paused", tone: "warn" },
	{ id: "idle", tone: "neutral" },
	{ id: "done", tone: "ok" },
	{ id: "stopped", tone: "muted" },
];

/** A card's state from its column's id, for a feed that leaves `state` out of its cards. */
const COLUMN_STATES: Readonly<Record<string, CardState>> = {
	working: "working",
	running: "working",
	scheduled: "scheduled",
	paused: "paused",
	idle: "idle",
	done: "done",
	stopped: "stopped",
};

type Item = {
	readonly card: FeedCard;
	readonly source: string;
	readonly state: CardState;
};

type BoardState =
	| { readonly kind: "loading" }
	| { readonly kind: "failed"; readonly error: string }
	| { readonly kind: "board"; readonly feed: BoardFeed };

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
	thingPage(self, BoardKind, {
		title: messages.message("kindTitle"),
		icon: ViewAgendaIcon,
		views: [
			{
				id: BoardView,
				title: messages.message("view"),
				area: "main",
				component: BoardThingScreen,
			},
		],
	});
	self.contribute(Translations, messages.translations);
});

/** The app: the board scoped at the workspace the address is at; the switcher opens the app at another. */
function KanbanScreen({ path }: AppProps) {
	const links = useLinks();
	const current = path.at(-1)?.workspace ?? "";
	const openScope = (workspace: string) =>
		links.open({ kind: "workspace", workspace: workspace as WorkspaceId }, { kind: "app", app: KanbanApp });
	return <KanbanBoard current={current} openScope={openScope} />;
}

/** The board thing's view: the board scoped at the place it is seen from, beside the sidebar; the switcher moves it. */
function BoardThingScreen({ workspace, thing }: ThingViewProps<typeof BoardKind>) {
	const links = useLinks();
	const openScope = (target: string) =>
		links.open({ kind: "thing", workspace: target as WorkspaceId, thing: thing as ThingId });
	return <KanbanBoard current={workspace} openScope={openScope} />;
}

/** The board: the configured boards and the workspaces, each refreshed every 2 s. */
function KanbanBoard({
	current,
	openScope,
}: {
	readonly current: string;
	readonly openScope: (workspace: string) => void;
}) {
	const { t } = useMessages(messages);
	const [list, setList] = useState<BoardList | undefined>();
	const [listError, setListError] = useState<string | undefined>();
	const [boards, setBoards] = useState<readonly BoardState[]>([]);
	const [workspaces, setWorkspaces] = useState<WorkspacesAnswer | undefined>();

	useEffect(() => {
		let live = true;
		const controller = new AbortController();
		let listSignature = "";
		let boardSignature = "";
		let workspaceSignature = "";
		const tick = async () => {
			try {
				const nextList = parseBoardListAnswer(await readJson(BOARDS_PATH, controller.signal));
				const nextListSignature = JSON.stringify(nextList);
				if (nextListSignature !== listSignature) {
					listSignature = nextListSignature;
					if (live) {
						setList(nextList);
						setListError(undefined);
					}
				}
				const nextBoards = await Promise.all(
					nextList.boards.map(async (source): Promise<BoardState> => {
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
				const nextWorkspaces = parseWorkspacesAnswer(await readJson(WORKSPACES_PATH, controller.signal));
				const nextWorkspaceSignature = JSON.stringify(nextWorkspaces);
				if (nextWorkspaceSignature !== workspaceSignature) {
					workspaceSignature = nextWorkspaceSignature;
					if (live) setWorkspaces(nextWorkspaces);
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

	// Every task from every feed, in one list: the board's cards.
	const sources = list?.boards ?? [];
	const items: Item[] = [];
	const failures: { readonly source: BoardSource; readonly error: string }[] = [];
	sources.forEach((source, index) => {
		const state = boards[index];
		if (state?.kind === "failed") failures.push({ source, error: state.error });
		if (state?.kind !== "board") return;
		for (const column of state.feed.columns) {
			for (const card of column.cards) {
				const cardState = card.state ?? COLUMN_STATES[column.id.toLowerCase()] ?? "idle";
				items.push({ card, source: state.feed.title, state: cardState });
			}
		}
	});

	const stateLabel: Record<CardState, string> = {
		working: t("stateWorking"),
		scheduled: t("stateScheduled"),
		paused: t("statePaused"),
		idle: t("stateIdle"),
		done: t("stateDone"),
		stopped: t("stateStopped"),
	};

	const workspaceRows = workspaces?.workspaces ?? [];
	const byId = new Map(workspaceRows.map((row) => [row.workspace, row] as const));
	const rootId =
		byId.get(current)?.path[0]?.workspace ?? workspaceRows.find((row) => row.path.length <= 1)?.workspace ?? "";
	const atRoot = current === rootId || current === "";
	const scoped = atRoot
		? items
		: items.filter((item) => {
				const workspace = item.card.open?.workspace;
				if (workspace === undefined) return false;
				if (workspace === current) return true;
				const row = byId.get(workspace);
				return row?.path.some((step) => step.workspace === current) ?? false;
			});

	return (
		<div className={styles.page} data-kanban="">
			<header className={styles.header}>
				<Text className={styles.title} data-kanban-title="">
					{t("title")}
				</Text>
				{list !== undefined && sources.length > 0 && (
					<div className={styles.controls}>
						<WorkspacePicker current={current} rootId={rootId} rows={workspaceRows} open={openScope} />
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
			{failures.map(({ source, error }) => (
				<Text className={styles.error} data-kanban-board-error={source.url} key={source.url}>
					{`${source.title}: ${t("boardFailed")} ${error}`}
				</Text>
			))}
			{workspaces?.error !== undefined && (
				<Text className={styles.error} data-kanban-workspaces-error="">
					{`${t("workspacesError")} ${workspaces.error}`}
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
			{list !== undefined && sources.length > 0 && (
				<section className={styles.board} data-kanban-board="" data-scope={current}>
					{!atRoot && (
						<div className={styles.boardHead}>
							<Text className={styles.boardTitle} data-kanban-scope-title="">
								{byId.get(current)?.name ?? current}
							</Text>
						</div>
					)}
					<div className={styles.columns} data-kanban-columns="">
						{STATE_COLUMNS.map((column) => {
							const rows = scoped.filter((item) => item.state === column.id);
							return (
								<BoardColumn
									count={rows.length}
									empty={rows.length === 0}
									id={column.id}
									key={column.id}
									title={stateLabel[column.id]}
									tone={column.tone}
								>
									<Stack align="stretch" gap="xSmall">
										{rows.map((item) => (
											<ItemCard item={item} key={item.card.id} />
										))}
									</Stack>
								</BoardColumn>
							);
						})}
					</div>
				</section>
			)}
		</div>
	);
}

/** The workspace switcher: All workspaces (Pi's root) or any workspace the reader can see, indented by its path. */
function WorkspacePicker({
	current,
	rootId,
	rows,
	open,
}: {
	readonly current: string;
	readonly rootId: string;
	readonly rows: readonly WorkspaceRow[];
	readonly open: (workspace: string) => void;
}) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const here = rows.find((row) => row.workspace === current);
	const atRoot = current === rootId || current === "";
	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger
				render={<Button data-kanban-scope="" hierarchy="secondary" iconEnd={<KeyboardArrowDownIcon />} />}
			>
				<span className={styles.scopeLabel}>
					{atRoot ? t("allWorkspaces") : (here?.name ?? current.slice(0, 8))}
				</span>
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="end" sideOffset={4}>
					<Menu.Popup className={styles.popup} data-kanban-scope-menu="">
						<Menu.Group>
							<Menu.Item
								data-kanban-scope-item={rootId}
								endAdornment={atRoot ? <CheckIcon /> : undefined}
								onClick={() => open(rootId)}
							>
								{t("allWorkspaces")}
							</Menu.Item>
							{rows.map((row) => (
								<Menu.Item
									data-kanban-scope-item={row.workspace}
									endAdornment={row.workspace === current ? <CheckIcon /> : undefined}
									key={row.workspace}
									onClick={() => open(row.workspace)}
								>
									<span
										className={styles.scopeItem}
										style={{ paddingInlineStart: `${Math.max(0, row.path.length - 1) * 12}px` }}
									>
										{row.name}
									</span>
								</Menu.Item>
							))}
						</Menu.Group>
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}

/** One column: its tone dot, its title, its count, then its cards (or the quiet empty line). */
function BoardColumn({
	id,
	title,
	tone,
	count,
	empty,
	children,
}: {
	readonly id: string;
	readonly title: string;
	readonly tone: Tone;
	readonly count: number;
	readonly empty: boolean;
	readonly children: ReactNode;
}) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.column} data-kanban-column={id} data-tone={tone}>
			<div className={styles.columnHead}>
				<span aria-hidden className={styles.toneDot} />
				<Text className={styles.columnTitle}>{title}</Text>
				<span className={styles.count}>{count}</span>
			</div>
			{empty ? <Text className={styles.emptyColumn}>{t("nothing")}</Text> : children}
		</div>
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

/** One task on the board: its source, title, subtitle, meta, details and body; a link when it names a target. */
function ItemCard({ item }: { readonly item: Item }) {
	const links = useLinks();
	const { card, source, state } = item;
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
				<Text className={styles.cardSource}>{source}</Text>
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
			<Card
				className={styles.card}
				data-kanban-card={card.id}
				data-source={source}
				data-state={state}
				data-tone={tone}
				padded={false}
			>
				{content}
			</Card>
		);
	}
	return (
		<Card
			className={`${styles.card} ${styles.cardLink}`}
			data-kanban-card={card.id}
			data-source={source}
			data-state={state}
			data-tone={tone}
			padded={false}
			// biome-ignore lint/a11y/useAnchorContent: Elanor's Card renders its children inside the link.
			render={<a href={links.href(target, { kind: "default" })} />}
		>
			{content}
		</Card>
	);
}
