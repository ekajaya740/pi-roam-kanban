// The Kanban app: the board feeds `~/.config/pi/kanban.json` lists, each drawn as a row of columns of cards, refreshed
// every 2 s. A card with an `open` target is a link to that thing (or workspace) at its own page.
import { Card, Stack, Text } from "@earendil-works/elanor-react";
import {
	defineFacet,
	PAGE_SIGN_IN_STORAGE,
	SIGN_IN_STORAGE,
	type ThingId,
	Translations,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { appView, useLinks, useMessages, ViewAgendaIcon } from "@earendil-works/pi-roam/v1/web";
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

const REFRESH_MS = 2_000;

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
	self.contribute(Translations, messages.translations);
});

/** The app: the configured boards, each refreshed every 2 s; a new answer replaces what the page shows. */
function KanbanScreen() {
	const { t } = useMessages(messages);
	const [list, setList] = useState<BoardList | undefined>();
	const [listError, setListError] = useState<string | undefined>();
	const [boards, setBoards] = useState<readonly BoardState[]>([]);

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

	return (
		<div className={styles.page} data-kanban="">
			<div className={styles.header}>
				<Text className={styles.title} data-kanban-title="">
					{t("title")}
				</Text>
			</div>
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
			{list !== undefined && list.boards.length === 0 && (
				<div className={styles.empty} data-kanban-empty="">
					<Text>{t("noBoards")}</Text>
					<Text className={styles.configPath} data-kanban-config="">
						{list.config}
					</Text>
					<pre className={styles.sample}>
						{`{\n  "boards": [\n    { "title": "Objectives", "url": "/x/ekajaya.persistent/board" }\n  ]\n}`}
					</pre>
				</div>
			)}
			{list?.boards.map((source, index) => (
				<Board key={source.url} source={source} state={boards[index] ?? { kind: "loading" }} />
			))}
		</div>
	);
}

/** One board: its title, then its columns left to right, or its loading or failed state. */
function Board({ source, state }: { readonly source: BoardSource; readonly state: BoardState }) {
	const { t } = useMessages(messages);
	return (
		<section className={styles.board} data-kanban-board={source.url}>
			<div className={styles.boardHead}>
				<Text className={styles.boardTitle} data-kanban-board-title="">
					{state.kind === "board" ? state.feed.title : source.title}
				</Text>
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
								<Text className={styles.columnTitle}>{column.title}</Text>
								<Text className={styles.count}>{String(column.cards.length)}</Text>
							</div>
							<Stack align="stretch" gap="xSmall">
								{column.cards.map((card) => (
									<CardView card={card} key={card.id} />
								))}
							</Stack>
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
		<Stack align="stretch" gap="xxSmall">
			<Text className={styles.cardTitle} data-kanban-card-title="">
				{card.title}
			</Text>
			{card.subtitle !== undefined && <Text className={styles.cardSubtitle}>{card.subtitle}</Text>}
			{card.badges !== undefined && card.badges.length > 0 && (
				<div className={styles.badges}>
					{keyed(card.badges, (badge) => badge).map(({ item: badge, key }) => (
						<span className={styles.badge} key={key}>
							{badge}
						</span>
					))}
				</div>
			)}
			{card.details !== undefined &&
				keyed(card.details, (detail) => `${detail.label} ${detail.value}`).map(({ item: detail, key }) => (
					<div className={styles.detail} key={key}>
						<span className={styles.detailLabel}>{detail.label}</span>
						<span className={styles.detailValue}>{detail.value}</span>
					</div>
				))}
			{card.body !== undefined && <Text className={styles.cardBody}>{card.body}</Text>}
		</Stack>
	);
	if (target === undefined) {
		return (
			<Card className={styles.card} data-kanban-card={card.id} data-tone={tone}>
				{content}
			</Card>
		);
	}
	return (
		<Card
			className={styles.card}
			data-kanban-card={card.id}
			data-tone={tone}
			// biome-ignore lint/a11y/useAnchorContent: Elanor's Card renders its children inside the link.
			render={<a href={links.href(target, { kind: "default" })} />}
		>
			{content}
		</Card>
	);
}
