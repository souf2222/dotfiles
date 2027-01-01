// The model list the judge row opens as a nested popover: search (icon, clear, empty state), the models
// (Favorites first, stars on hover, `current` for the chat's model, context window tags, dimmed packing
// suffix), and the pinned Thinking row for the judge's picked model. Split out of council.tsx (mirroring
// the segmented.tsx split) so the panel file keeps the chip, panel and judge row; no behavior change.
//
// The rows are plain buttons, not a listbox: each row pairs its model button with a star button, and a
// listbox may contain only options and groups of options, so the stars would be invalid children. ↑↓ from
// the search input move and focus the active row's button (so assistive technology announces it), and ↑↓
// on a focused row keep moving; Enter picks the active row from the input, or natively from its button.
//
// The list draws inside `Popover.Popup` in council.tsx's JudgeRow; this module only renders its content.

import { Input } from "@earendil-works/elanor-react";
import type { ModelChoice, ThinkingLevel } from "@earendil-works/pi-roam/v1/harness";
import type { ModelInfo, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { CheckIcon, CloseSmallIcon, Popover, SearchIcon, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import type { KeyboardEvent, ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listed, ModelCuration, toggleFavorite } from "./curation.ts";
import { messages } from "./messages.ts";
import { contextTag, offeredThinking, splitModelName } from "./models.ts";
import { Segmented } from "./segmented.tsx";

/** The judge the list is opened for, as far as the list reads it: its provider, model and thinking level
 * (`null`: no model picked yet). The panel's remembered judge carries more (names, aspect); the list needs
 * only this, so it does not import the panel's storage types. */
export type ModelListJudge = {
	readonly provider: string;
	readonly model: string;
	readonly thinking: ThinkingLevel;
} | null;

/** One model the list offers: its provider's id and name as people know it there, and the model itself. */
type Choice = {
	readonly key: string;
	readonly provider: string;
	readonly providerLabel: string;
	readonly info: ModelInfo;
};

/** One row in drawing order, tagged with whether it sits under Favorites. */
type ChoiceEntry = Choice & {
	readonly favorite: boolean;
};

/** A rendered group of the list (Favorites, then one per provider), built once: `choices` and the
 * group rendering both derive from this, so keyboard navigation and drawing cannot desync. */
type EntryGroup = {
	readonly key: string;
	/** The provider's name (`""` for Favorites, whose heading is the favorites text). */
	readonly label: string;
	readonly favorite: boolean;
	readonly entries: readonly ChoiceEntry[];
};

/**
 * The model list the subagent picker uses, as a nested popover's content: search (icon, clear, empty state), the
 * models (Favorites first, stars on hover, `current` for the chat's model, context window tags, dimmed packing
 * suffix), and the pinned Thinking row for the judge's picked model.
 */
export function ModelList({
	rows,
	judge,
	judgeNumber,
	chatModel,
	onPick,
	onThinking,
}: {
	readonly rows: readonly ProviderRows[];
	readonly judge: ModelListJudge;
	readonly judgeNumber: number;
	/** The chat's model in this conversation (`null`: not a session, or not known). */
	readonly chatModel: ModelChoice | null;
	readonly onPick: (provider: string, providerLabel: string, info: ModelInfo) => void;
	readonly onThinking: (level: ThinkingLevel) => void;
}) {
	const { t } = useMessages(messages);
	const [curation, setCuration] = usePreference(ModelCuration);
	const starring = useAction();
	const [query, setQuery] = useState("");
	// The keyboard's row: `null` until the keyboard or a search moves it, so opening the list shows no ring.
	const [active, setActive] = useState<number | null>(null);
	const list = useRef<HTMLUListElement>(null);
	const [more, setMore] = useState(false);
	const shown = useMemo(() => listed(rows, curation, query), [rows, curation, query]);
	// The list built once, in drawing order (favorites, then providers): `choices` (the flat list for the
	// keyboard's ↑ ↓ and Enter) and the group rendering both derive from these groups, so the active ring
	// cannot land on a row the drawing did not produce.
	const entryGroups = useMemo<readonly EntryGroup[]>(() => {
		const groups: EntryGroup[] = [];
		if (shown.favorites.length > 0) {
			groups.push({
				key: "favorites",
				label: "",
				favorite: true,
				entries: shown.favorites.map((favorite) => ({
					key: `${favorite.provider}\n${favorite.info.model}`,
					provider: favorite.provider,
					providerLabel: favorite.providerLabel,
					info: favorite.info,
					favorite: true,
				})),
			});
		}
		for (const row of shown.groups) {
			groups.push({
				key: row.provider,
				label: row.name,
				favorite: false,
				entries: row.models.map((info) => ({
					key: `${row.provider}\n${info.model}`,
					provider: row.provider,
					providerLabel: row.name,
					info,
					favorite: false,
				})),
			});
		}
		return groups;
	}, [shown]);
	const choices = useMemo<readonly ChoiceEntry[]>(() => entryGroups.flatMap((group) => group.entries), [entryGroups]);
	const indexOf = useMemo(() => new Map(choices.map((choice, at) => [choice.key, at])), [choices]);
	const activeAt = active === null || choices.length === 0 ? -1 : Math.min(active, choices.length - 1);
	const currentInfo =
		judge === null
			? undefined
			: rows.find((row) => row.provider === judge.provider)?.models.find((info) => info.model === judge.model);
	// A model with no level beyond `off` has no thinking row.
	const levels: readonly ThinkingLevel[] | undefined =
		currentInfo === undefined
			? undefined
			: currentInfo.thinkingLevels.some((level) => level !== "off")
				? currentInfo.thinkingLevels
				: undefined;
	const thinking: ThinkingLevel | undefined =
		levels === undefined || judge === null ? undefined : offeredThinking(levels, judge.thinking);
	const isChosen = (provider: string, info: ModelInfo): boolean =>
		judge !== null && judge.provider === provider && judge.model === info.model;
	// Scroll only the list: measure whether there is more below, to fade its bottom edge.
	const measure = useCallback(() => {
		const el = list.current;
		if (el === null) return;
		setMore(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
	}, []);
	// biome-ignore lint/correctness/useExhaustiveDependencies: measures again as the list's rows change.
	useEffect(() => measure(), [measure, shown]);
	useEffect(() => {
		const el = list.current;
		if (el === null || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => observer.disconnect();
	}, [measure]);
	// The keyboard's row stays in view.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `activeAt` scrolls the row it names into view.
	useEffect(() => {
		list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
	}, [activeAt]);
	/** Stars or unstars `model` in the model curator's curation, live. */
	const star = (provider: string, model: string): void => {
		void starring.overlap((ctx) => setCuration(toggleFavorite(curation, provider, model), ctx));
	};
	/** Moves the keyboard row by `step` and focuses its button, so the move is announced: a `data-active`
	 * attribute alone is invisible to assistive technology. The buttons render in `choices` order. */
	const moveActive = (step: number): void => {
		if (choices.length === 0) return;
		const next =
			active === null
				? step === 1
					? 0
					: choices.length - 1
				: (Math.min(active, choices.length - 1) + step + choices.length) % choices.length;
		setActive(next);
		list.current?.querySelectorAll<HTMLButtonElement>(".bc-model")[next]?.focus();
	};
	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			if (choices.length === 0) return;
			event.preventDefault();
			moveActive(event.key === "ArrowDown" ? 1 : -1);
		} else if (event.key === "Enter") {
			// The keyboard's row, else (a search typed, none moved to) the first match.
			const picked = activeAt >= 0 ? choices[activeAt] : query.trim() === "" ? undefined : choices[0];
			if (picked === undefined) return;
			event.preventDefault();
			onPick(picked.provider, picked.providerLabel, picked.info);
		}
	};
	// The provider label renders unconditionally inside .bc-meta: CSS hides it on desktop single-line rows and
	// shows it muted on phone line 2 (before the chips).
	const rowFor = (entry: Choice, favorite: boolean): ReactNode => {
		const at = indexOf.get(entry.key) ?? 0;
		const chosen = isChosen(entry.provider, entry.info);
		const currentModel =
			chatModel !== null && chatModel.provider === entry.provider && chatModel.model === entry.info.model;
		const name = splitModelName(entry.info.name);
		const context = contextTag(entry.info.contextWindow);
		const free = entry.info.cost.input === 0 && entry.info.cost.output === 0;
		const starLabel = favorite ? t("unfavorite", entry.info.name) : t("favorite", entry.info.name);
		return (
			<li className="bc-row" data-favorite={favorite ? "true" : undefined} key={entry.key}>
				<button
					aria-current={chosen ? "true" : undefined}
					className="bc-model"
					data-active={activeAt >= 0 && at === activeAt ? "true" : undefined}
					data-bc-model={entry.info.model}
					onClick={() => onPick(entry.provider, entry.providerLabel, entry.info)}
					onKeyDown={(event) => {
						if (event.key === "ArrowDown" || event.key === "ArrowUp") {
							event.preventDefault();
							moveActive(event.key === "ArrowDown" ? 1 : -1);
						}
					}}
					type="button"
				>
					<span className="bc-name">
						{name.main}
						{name.suffix === "" ? null : (
							<>
								{" "}
								<span className="bc-suffix">{name.suffix}</span>
							</>
						)}
					</span>
					<span className="bc-meta">
						<span className="bc-provider-label">{entry.providerLabel}</span>
						<span className="bc-tags">
							{currentModel ? <span className="bc-current">{t("current")}</span> : null}
							{context === "" ? null : <span className="bc-tag">{context}</span>}
							{free ? <span className="bc-tag">{t("free")}</span> : null}
						</span>
					</span>
					<span aria-hidden="true" className="bc-check">
						{chosen ? <CheckIcon /> : null}
					</span>
				</button>
				<button
					aria-label={starLabel}
					aria-pressed={favorite}
					className="bc-star"
					data-bc-star={entry.info.model}
					onClick={() => star(entry.provider, entry.info.model)}
					title={starLabel}
					type="button"
				>
					{favorite ? "★" : "☆"}
				</button>
			</li>
		);
	};
	const nothing = choices.length === 0;
	return (
		<>
			<Popover.Title className="bc-model-title">{t("changeModel", judgeNumber)}</Popover.Title>
			<div className="bc-searchbox">
				<SearchIcon aria-hidden="true" className="bc-search-icon" />
				<Input
					aria-label={t("search")}
					className="bc-search"
					data-bc-search=""
					onChange={(event) => {
						const next = event.target.value;
						setQuery(next);
						setActive(next.trim() === "" ? null : 0);
					}}
					onKeyDown={onKeyDown}
					placeholder={t("search")}
					value={query}
				/>
				{query === "" ? null : (
					<button
						aria-label={t("searchClear")}
						className="bc-clear"
						data-bc-clear=""
						onClick={() => {
							setQuery("");
							setActive(null);
						}}
						onMouseDown={(event) => event.preventDefault()}
						type="button"
					>
						<CloseSmallIcon />
					</button>
				)}
			</div>
			<ul
				aria-label={t("models")}
				className="bc-list"
				data-bc-list=""
				data-more={more ? "true" : undefined}
				onScroll={measure}
				ref={list}
			>
				{nothing ? (
					<li className="bc-empty">{query.trim() === "" ? t("noModels") : t("noneFound", query.trim())}</li>
				) : null}
				{entryGroups.map((group) => (
					<li className="bc-group" key={group.key}>
						{group.favorite ? (
							<div className="bc-provider bc-provider-favorites">
								<span aria-hidden="true" className="bc-provider-star">
									★
								</span>
								{t("favorites")}
							</div>
						) : (
							<div className="bc-provider">{group.label}</div>
						)}
						<ul className="bc-rows">{group.entries.map((entry) => rowFor(entry, group.favorite))}</ul>
					</li>
				))}
			</ul>
			{levels === undefined || thinking === undefined ? null : (
				<div className="bc-model-options">
					<Segmented
						dataAttr="data-bc-thinking"
						enabled={true}
						label={t("thinking")}
						onSelect={onThinking}
						options={levels.map((level) => ({
							value: level,
							label: t("level", level),
						}))}
						value={thinking}
					/>
				</div>
			)}
			{starring.error === undefined ? null : (
				<div className="bc-error" role="alert">
					{starring.error}
				</div>
			)}
			{/* ↑↓ and ⏎ are handled by the search input above; this hint lives here, where they work. */}
			<div aria-hidden="true" className="bc-keys">
				{t("listKeys")}
			</div>
		</>
	);
}
