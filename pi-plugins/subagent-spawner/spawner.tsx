// The composer's subagent button: a part of the composer's `controls` slot, beside Send inside the field (spawner.css).
// A press opens a dropdown over the models this composer's agents may use — curated as the model curator's preference
// curates the model picker: hidden models left out, favorites first, stars editing that curation in place — with the
// thinking levels the model runs at and a heartbeat choice, and an "Enable team" switch in its footer. Picking a
// model puts a hidden mention chip at the start of the message typed in the composer: the chip renders nothing in the
// text box, but its label is the prompt (the spawn call with that model and thinking level, the heartbeat to check on
// it at, then "Task: "), so the composer's own Send sends it while the text box only shows the person's own words. In
// the chat the chip shows the prompt it carries. While the switch is on, the chip is kept: Send clears the draft, and
// the next message is wrapped again, until the switch goes off. The picked model is never empty — the last used, else
// the chat's current model — and the switch, model, thinking and heartbeat are remembered per person and device.

import {
	type ComposerActions,
	type ComposerChip,
	type ComposerSegment,
	type ComposerValue,
	Composer as ElanorComposer,
	Input,
} from "@earendil-works/elanor-react";
import { bool, nul, num, obj, oneOf, opt, type SessionId, str, union } from "@earendil-works/pi-roam/v1";
import type { ConversationKey, ModelChoice, ThinkingLevel } from "@earendil-works/pi-roam/v1/harness";
import { THINKING_LEVELS } from "@earendil-works/pi-roam/v1/harness";
import type { ModelInfo, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import {
	CheckIcon,
	CloseSmallIcon,
	ExpandMoreIcon,
	Popover,
	SearchIcon,
	SmartToyIcon,
	useAction,
	useHeld,
	useMessages,
	usePageSlot,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import type { ChipProps } from "@earendil-works/pi-roam/v1/web/mentions";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import {
	type CSSProperties,
	type KeyboardEvent,
	type ReactNode,
	type TouchEvent,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	disableChoice,
	enableChoice,
	heartbeatChoice,
	INITIAL_CHOICE,
	isEnabled,
	pickChoice,
	type RememberedChoice as Remembered,
	resolvePicked,
	roundsChoice,
	roundsOf,
	spawnModelOf,
	thinkingChoice,
} from "./choice.ts";
import { SpawnMention, type SpawnSubject } from "./contract.ts";
import { listed, ModelCuration, toggleFavorite } from "./curation.ts";
import { messages } from "./messages.ts";
import {
	contextTag,
	HEARTBEAT_CHOICES,
	offeredThinking,
	ROUND_CHOICES,
	type SpawnModel,
	shortModelName,
	spawnPrompt,
	splitModelName,
} from "./prompt.ts";
import { Segmented } from "./segmented.tsx";
import { subagentSpawnerWeb } from "./web-plugin.ts";

/** Each person's last choice, kept per device in browser storage; a record read back goes through its schema. */
const RememberedChoice = subagentSpawnerWeb.pageSlot<Remembered>("choice", {
	initial: INITIAL_CHOICE,
	stored: {
		version: 1,
		schema: obj({
			provider: union([str(), nul()]),
			model: union([str(), nul()]),
			thinking: opt(union([oneOf(...THINKING_LEVELS), nul()])),
			heartbeat: num(),
			rounds: opt(num()),
			enabled: opt(bool()),
		}),
	},
});

/** A spawn mention as the composer holds it: an Elanor chip naming the model, thinking level and heartbeat, labelled with the prompt. */
type SpawnChip = ComposerChip & {
	readonly kind: "mention";
	readonly type: typeof SpawnMention.name;
	readonly subject: SpawnSubject;
};

/** One model the list offers: its provider's id and name as people know it there, and the model itself. */
type Choice = {
	readonly key: string;
	readonly provider: string;
	readonly providerLabel: string;
	readonly info: ModelInfo;
};

/** What `ConversationChoice` reads for the chat model tag. */
const CHAT_MODEL_READ = ["model"] as const;

/**
 * The spawn mention's chip: nothing in the composer's text box — only the person's own words show there — and the
 * prompt it carries in the chat, where a sent message shows its spawn mention as the prompt's words.
 */
export function SpawnChip({ label, place }: ChipProps<SpawnSubject>): ReactNode {
	if (place === "composer") return null;
	return (
		<span className="ss-said" data-subagent-said="">
			{label.trimStart()}
		</span>
	);
}

/** The composer part: the button in the controls row and its dropdown (see the file's head). */
export function SpawnSubagentButton(props: ComposerButtonProps) {
	// A session's composer can say which model the chat uses (tagging its row "current"); a start screen's has none.
	return props.where.session === undefined ? (
		<SubagentButton chatModel={null} focus={props.focus} where={props.where} />
	) : (
		<SessionSubagentButton focus={props.focus} session={props.where.session} where={props.where} />
	);
}

/** The part inside a session's composer: reads the conversation's chat model, then draws the button. */
function SessionSubagentButton(props: {
	readonly where: ComposerButtonProps["where"];
	readonly session: SessionId;
	readonly focus: () => void;
}) {
	const chatModel = useChatModel(props.session, props.where.conversation);
	return <SubagentButton chatModel={chatModel} focus={props.focus} where={props.where} />;
}

/** The model the conversation's chat uses now (`null`: not known, or none chosen). */
function useChatModel(session: SessionId, conversation: ConversationKey | undefined): ModelChoice | null {
	const params = useMemo(
		() => (conversation === undefined ? undefined : { session, conversation }),
		[session, conversation],
	);
	const hold = useHeld(ConversationChoice, params, CHAT_MODEL_READ);
	return hold.kind === "ready" ? hold.held.data.model : null;
}

/** Whether the viewport is a phone's (< 640 px): the picker is a bottom sheet there, a popover above. */
function usePhone(): boolean {
	const [phone, setPhone] = useState(
		() =>
			typeof window !== "undefined" &&
			typeof window.matchMedia === "function" &&
			window.matchMedia("(width < 640px)").matches,
	);
	useEffect(() => {
		if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
		const query = window.matchMedia("(width < 640px)");
		const update = (): void => setPhone(query.matches);
		update();
		query.addEventListener("change", update);
		return () => query.removeEventListener("change", update);
	}, []);
	return phone;
}

/** The button in the controls row: the trigger, and the dropdown over the models. */
function SubagentButton(props: {
	readonly where: ComposerButtonProps["where"];
	readonly chatModel: ModelChoice | null;
	readonly focus: () => void;
}) {
	const { where, chatModel, focus } = props;
	const { t } = useMessages(messages);
	const popup = usePopup();
	const actions = ElanorComposer.useActions<ComposerChip>();
	// Inside a session, the models its own agents may use; on a start screen, the models a new session's agents there get.
	const offered = useSessionModels(where.workspace, where.session === undefined ? "new" : "own");
	const rows = offered.kind === "ready" ? offered.rows : undefined;
	const [remembered, remember] = usePageSlot(RememberedChoice);
	const enabled = isEnabled(remembered);
	// The model in play: the last picked, else the chat's current model (never empty once rows are offered).
	const picked = rows === undefined ? undefined : resolvePicked(rows, remembered, chatModel);
	// The spawn chip in the composer's message (`undefined`: the message is not wrapped).
	const armed = useArmed();
	const hasChip = ElanorComposer.useValue<ComposerChip, boolean>((value) => value.some(isSpawnChip));
	// Any content besides the hidden spawn chip itself: the chip lives in the value only while the message has
	// other content, so an empty composer stays empty (Send disabled, Stop/Escape work) until something is typed.
	const hasContent = ElanorComposer.useValue<ComposerChip, boolean>((value) =>
		value.some((segment) => !isSpawnChip(segment)),
	);
	const status = ElanorComposer.useStatus();
	const rounds = roundsOf(remembered);
	// The hidden spawn chip lives in the draft only while the message has other content: on ⇒ wrap a non-empty
	// draft (re-arming after Send clears it, or after visiting another composer); off ⇒ strip any stale chip
	// (drafts are per conversation and persist, so turning the switch off only disarms the current composer).
	useEffect(() => {
		if (status.disabled || status.readOnly) return;
		if (!enabled) {
			if (hasChip) disarm(actions);
			return;
		}
		if (picked === undefined) return;
		if (hasContent && !hasChip) {
			insertSpawnChip(actions, spawnModelOf(picked), remembered.heartbeat, rounds);
		} else if (!hasContent && hasChip) {
			disarm(actions);
		}
	}, [hasContent, hasChip, enabled, picked, remembered.heartbeat, rounds, actions, status.disabled, status.readOnly]);
	// The chip is the message's first part: words (or chips) placed before it — a caret at the start of the field, before
	// the invisible chip — go after it, so the prompt always reads before the person's own words.
	const misplaced = useMisplacedChip();
	useEffect(() => {
		if (!misplaced) return;
		const value = actions.getValue();
		const chip = value.find(isSpawnChip);
		if (chip === undefined) return;
		actions.insert([chip, ...value.filter((segment) => segment !== chip)], {
			at: { start: 0, end: lengthOf(value) },
		});
	}, [misplaced, actions]);
	const isPhone = usePhone();
	// On a phone the sheet sits above the on-screen keyboard: size it from the visual viewport.
	const [keyboardBottom, setKeyboardBottom] = useState(0);
	const [viewportHeight, setViewportHeight] = useState<number | undefined>(undefined);
	useEffect(() => {
		if (!isPhone || !popup.open || typeof window === "undefined") return;
		const visual = window.visualViewport;
		if (visual === null || visual === undefined) return;
		const update = (): void => {
			setKeyboardBottom(Math.max(0, Math.round(window.innerHeight - visual.height - visual.offsetTop)));
			setViewportHeight(Math.round(visual.height));
		};
		update();
		visual.addEventListener("resize", update);
		visual.addEventListener("scroll", update);
		return () => {
			visual.removeEventListener("resize", update);
			visual.removeEventListener("scroll", update);
		};
	}, [isPhone, popup.open]);
	const name =
		armed !== undefined
			? shortModelName(armed.subject.modelName)
			: picked !== undefined
				? shortModelName(picked.info.name)
				: (remembered.model ?? chatModel?.model ?? undefined);
	const note =
		offered.kind === "loading"
			? t("loading")
			: offered.kind === "failed"
				? offered.error
				: offered.kind === "unavailable"
					? offered.why
					: "";
	// The ×: the switch goes off, the chip leaves the message, and the caret goes back to the text.
	const remove = (): void => {
		remember((before) => disableChoice(before));
		disarm(actions);
		focus();
	};
	return (
		<span className="ss-chip" data-enabled={enabled ? "true" : undefined} data-open={popup.open ? "true" : undefined}>
			<Popover.Root popup={popup}>
				<Popover.Trigger
					aria-label={name === undefined ? t("open") : enabled ? t("chipOn", name) : t("chipOff", name)}
					className="ss-chip-main"
					data-subagent-spawner=""
					render={<button title={enabled ? t("changeModel") : t("open")} type="button" />}
				>
					<SmartToyIcon className="ss-chip-icon" />
					{name === undefined ? null : <span className="ss-chip-name">{name}</span>}
				</Popover.Trigger>
				<Popover.Portal>
					{isPhone ? (
						<div aria-hidden="true" className="ss-backdrop" onClick={() => popup.onOpenChange(false)} />
					) : null}
					<Popover.Positioner
						align="end"
						className={isPhone ? "ss-sheet-positioner" : undefined}
						side="top"
						sideOffset={8}
						style={
							isPhone
								? ({
										bottom: keyboardBottom,
										"--ss-vv-height": viewportHeight === undefined ? "100dvh" : `${viewportHeight}px`,
									} as CSSProperties)
								: undefined
						}
					>
						<Popover.Popup className="ss-panel" data-subagent-spawner-panel="">
							{rows === undefined ? (
								<span className="ss-note">{note}</span>
							) : (
								<Panel
									armed={armed}
									chatModel={chatModel}
									isPhone={isPhone}
									onClose={() => popup.onOpenChange(false)}
									rows={rows}
								/>
							)}
						</Popover.Popup>
					</Popover.Positioner>
				</Popover.Portal>
			</Popover.Root>
			{enabled ? (
				<button
					aria-label={t("turnOffTeam")}
					className="ss-chip-x"
					data-ss-remove=""
					onClick={remove}
					title={t("turnOffTeam")}
					type="button"
				>
					×
				</button>
			) : (
				// The idle caret sits in the same 20×20 trailing slot as the ×, so the trigger's geometry — and the
				// popover anchored to it — is identical whether subagents are on or off. The main button already
				// opens the picker, so this duplicate is hidden from the tab order and assistive tech.
				<button
					aria-hidden="true"
					className="ss-chip-caret-btn"
					onClick={() => popup.onOpenChange(!popup.open)}
					tabIndex={-1}
					type="button"
				>
					<ExpandMoreIcon className="ss-chip-caret" />
				</button>
			)}
		</span>
	);
}

/**
 * The dropdown's content: title, search (icon, clear, empty state), the models (Favorites first, stars on hover,
 * `current` for the chat's model, context window tags, dimmed packing suffix), the pinned Thinking, Heartbeat and Revisions rows
 * (segmented, fixed label column, Off first), the hint with Turn off, and the keys line.
 */
function Panel({
	armed,
	chatModel,
	isPhone,
	onClose,
	rows,
}: {
	/** The spawn chip in the composer's message (`undefined`: not wrapped). */
	readonly armed: SpawnChip | undefined;
	/** The chat's model in this conversation (`null`: not a session, or not known). */
	readonly chatModel: ModelChoice | null;
	/** A phone's bottom-sheet presentation (see `usePhone`). */
	readonly isPhone: boolean;
	/** Dismisses the picker and returns focus to the trigger (the sheet's ✕, backdrop and swipe). */
	readonly onClose: () => void;
	readonly rows: readonly ProviderRows[];
}) {
	const { t } = useMessages(messages);
	const actions = ElanorComposer.useActions<ComposerChip>();
	const [remembered, remember] = usePageSlot(RememberedChoice);
	const enabled = isEnabled(remembered);
	// The model in play: the last picked, else the chat's current model, else the first offered (never empty).
	const picked = resolvePicked(rows, remembered, chatModel);
	const [curation, setCuration] = usePreference(ModelCuration);
	const starring = useAction();
	const [query, setQuery] = useState("");
	// The keyboard's row: `null` until the keyboard or a search moves it, so opening the list shows no ring.
	const [active, setActive] = useState<number | null>(null);
	const list = useRef<HTMLDivElement>(null);
	const swipeStart = useRef<number | null>(null);
	const [more, setMore] = useState(false);
	const shown = useMemo(() => listed(rows, curation, query), [rows, curation, query]);
	// The rows in drawing order (favorites, then providers), for the keyboard's ↑ ↓ and Enter.
	const choices = useMemo<readonly Choice[]>(
		() => [
			...shown.favorites.map((favorite) => ({
				key: `${favorite.provider}\n${favorite.info.model}`,
				provider: favorite.provider,
				providerLabel: favorite.providerLabel,
				info: favorite.info,
			})),
			...shown.groups.flatMap((row) =>
				row.models.map((info) => ({
					key: `${row.provider}\n${info.model}`,
					provider: row.provider,
					providerLabel: row.name,
					info,
				})),
			),
		],
		[shown],
	);
	const indexOf = useMemo(() => new Map(choices.map((choice, at) => [choice.key, at])), [choices]);
	const activeAt = active === null || choices.length === 0 ? -1 : Math.min(active, choices.length - 1);
	// The thinking row is for the model in play: a model with no level beyond `off` has no thinking row.
	const levels: readonly ThinkingLevel[] | undefined =
		picked === undefined
			? undefined
			: picked.info.thinkingLevels.some((level) => level !== "off")
				? picked.info.thinkingLevels
				: undefined;
	const thinking: ThinkingLevel | undefined = levels === undefined ? undefined : picked?.thinking;
	const isChosen = (provider: string, info: ModelInfo): boolean =>
		picked !== undefined && picked.provider === provider && picked.info.model === info.model;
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
	// Opening the picker scrolls the selected row into view (desktop popover and phone sheet alike).
	useEffect(() => {
		const timer = setTimeout(
			() => list.current?.querySelector('.ss-model[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }),
			50,
		);
		return () => clearTimeout(timer);
	}, []);
	/** Swiping down on the grabber, or on the list while it is at its top, dismisses the sheet. */
	const swipeDown = (event: TouchEvent<HTMLElement>): void => {
		const start = swipeStart.current;
		if (start === null) return;
		swipeStart.current = null;
		if (
			event.touches.length === 0 &&
			event.changedTouches[0] !== undefined &&
			event.changedTouches[0].clientY - start > 60
		) {
			onClose();
		}
	};
	const rounds = roundsOf(remembered);
	/** Puts a spawn chip for `model` (at `heartbeat`, with `rounds` revision rounds) at the start of the composer's message, a chip already there replaced. */
	const arm = (model: SpawnModel, heartbeat: number, rounds: number): void =>
		insertSpawnChip(actions, model, heartbeat, rounds);
	/** A model picked: arms the message with it at the thinking level chosen, where the model runs at it, and turns the switch on. The dropdown stays open. */
	const choose = (provider: string, providerLabel: string, info: ModelInfo): void => {
		const level = offeredThinking(info.thinkingLevels, remembered.thinking ?? null);
		remember((before) => pickChoice(before, provider, info.model, level));
		arm(modelOf(provider, providerLabel, info, level), remembered.heartbeat, rounds);
	};
	/** A thinking level picked: remembered for next time, and the armed chip takes it now. Applies only while on. */
	const setThinking = (level: ThinkingLevel): void => {
		if (!enabled) return;
		remember((before) => thinkingChoice(before, level));
		if (armed !== undefined) {
			const { provider, providerName, model, modelName } = armed.subject;
			arm({ provider, providerName, model, modelName, thinking: level }, remembered.heartbeat, rounds);
		}
	};
	/** A heartbeat picked: remembered for next time, and the armed chip takes it now. Applies only while on. */
	const setHeartbeat = (heartbeat: number): void => {
		if (!enabled) return;
		remember((before) => heartbeatChoice(before, heartbeat));
		if (armed !== undefined) {
			const { provider, providerName, model, modelName, thinking: at } = armed.subject;
			arm({ provider, providerName, model, modelName, thinking: at }, heartbeat, rounds);
		}
	};
	/** A revision-round count picked: remembered for next time, and the armed chip takes it now. Applies only while on. */
	const setRounds = (rounds: number): void => {
		if (!enabled) return;
		remember((before) => roundsChoice(before, rounds));
		if (armed !== undefined) {
			const { provider, providerName, model, modelName, thinking: at } = armed.subject;
			arm({ provider, providerName, model, modelName, thinking: at }, remembered.heartbeat, rounds);
		}
	};
	/** The switch: on wraps the message with the model in play (remembered as picked); off takes the chip away, keeping the pick. */
	const setEnabled = (next: boolean): void => {
		if (next) {
			remember((before) => enableChoice(before, picked));
			if (picked !== undefined) arm(spawnModelOf(picked), remembered.heartbeat, rounds);
		} else {
			remember((before) => disableChoice(before));
			disarm(actions);
		}
	};
	/** Stars or unstars `model` in the model curator's curation, live. */
	const star = (provider: string, model: string): void => {
		void starring.overlap((ctx) => setCuration(toggleFavorite(curation, provider, model), ctx));
	};
	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			if (choices.length === 0) return;
			event.preventDefault();
			const step = event.key === "ArrowDown" ? 1 : -1;
			setActive((before) =>
				before === null
					? step === 1
						? 0
						: choices.length - 1
					: (Math.min(before, choices.length - 1) + step + choices.length) % choices.length,
			);
		} else if (event.key === "Enter") {
			// The keyboard's row, else (a search typed, none moved to) the first match.
			const picked = activeAt >= 0 ? choices[activeAt] : query.trim() === "" ? undefined : choices[0];
			if (picked === undefined) return;
			event.preventDefault();
			choose(picked.provider, picked.providerLabel, picked.info);
		}
	};
	// The provider label renders unconditionally inside .ss-meta: CSS hides it on desktop single-line rows and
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
			<div className="ss-row" data-favorite={favorite ? "true" : undefined} key={entry.key}>
				<button
					aria-selected={chosen}
					className="ss-model"
					data-active={activeAt >= 0 && at === activeAt ? "true" : undefined}
					data-ss-model={entry.info.model}
					onClick={() => choose(entry.provider, entry.providerLabel, entry.info)}
					role="option"
					title={`${entry.info.name} · ${entry.providerLabel}`}
					type="button"
				>
					<span className="ss-name">
						{name.main}
						{name.suffix === "" ? null : (
							<>
								{" "}
								<span className="ss-suffix">{name.suffix}</span>
							</>
						)}
					</span>
					<span className="ss-meta">
						<span className="ss-provider-label">{entry.providerLabel}</span>
						<span className="ss-chips">
							{currentModel ? <span className="ss-current">{t("current")}</span> : null}
							{context === "" ? null : <span className="ss-tag">{context}</span>}
							{free ? <span className="ss-tag">{t("free")}</span> : null}
						</span>
					</span>
					<span aria-hidden="true" className="ss-check">
						{chosen ? <CheckIcon /> : null}
					</span>
				</button>
				<button
					aria-label={starLabel}
					aria-pressed={favorite}
					className="ss-star"
					data-ss-star={entry.info.model}
					onClick={(event) => {
						event.stopPropagation();
						star(entry.provider, entry.info.model);
					}}
					title={starLabel}
					type="button"
				>
					{favorite ? "★" : "☆"}
				</button>
			</div>
		);
	};
	const favoriteEntries = shown.favorites.map((favorite) => ({
		key: `${favorite.provider}\n${favorite.info.model}`,
		provider: favorite.provider,
		providerLabel: favorite.providerLabel,
		info: favorite.info,
	}));
	const nothing = choices.length === 0;
	// The pinned rows: one shared segmented control each (see segmented.tsx) — Thinking for the model in play,
	// Heartbeat and Revisions always.
	const optionsContent = (
		<>
			{levels === undefined || thinking === undefined ? null : (
				<Segmented
					dataAttr="data-ss-thinking"
					enabled={enabled}
					label={t("thinking")}
					onSelect={setThinking}
					options={levels.map((level) => ({ value: level, label: t("level", level) }))}
					value={thinking}
				/>
			)}
			<Segmented
				dataAttr="data-ss-heartbeat"
				enabled={enabled}
				hint={t("heartbeatHint")}
				label={t("heartbeat")}
				onSelect={setHeartbeat}
				options={HEARTBEAT_CHOICES.map((seconds) => ({
					value: seconds,
					label: seconds === 0 ? t("heartbeatOff") : t("heartbeatMinutes", seconds / 60),
				}))}
				value={remembered.heartbeat}
			/>
			<Segmented
				dataAttr="data-ss-rounds"
				enabled={enabled}
				hint={t("revisionsHint")}
				label={t("revisions")}
				onSelect={setRounds}
				options={ROUND_CHOICES.map((count) => ({ value: count, label: count }))}
				value={rounds}
			/>
		</>
	);
	return (
		<>
			{isPhone ? (
				<div
					aria-hidden="true"
					className="ss-grabber"
					onTouchEnd={swipeDown}
					onTouchStart={(event) => {
						swipeStart.current = event.touches[0]?.clientY ?? null;
					}}
				/>
			) : null}
			{isPhone ? (
				<div className="ss-title-row">
					<Popover.Title className="ss-title">{t("title")}</Popover.Title>
					<Popover.Close aria-label={t("close")} className="ss-close" type="button">
						✕
					</Popover.Close>
				</div>
			) : (
				<Popover.Title className="ss-title">{t("title")}</Popover.Title>
			)}
			<div className="ss-searchbox">
				<SearchIcon aria-hidden="true" className="ss-search-icon" />
				<Input
					aria-label={t("search")}
					className="ss-search"
					data-ss-search=""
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
						className="ss-clear"
						data-ss-clear=""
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
			<div
				aria-label={t("models")}
				className="ss-list"
				data-more={more ? "true" : undefined}
				data-ss-list=""
				onScroll={measure}
				onTouchEnd={isPhone ? swipeDown : undefined}
				onTouchStart={
					isPhone
						? (event) => {
								if (list.current?.scrollTop === 0) swipeStart.current = event.touches[0]?.clientY ?? null;
							}
						: undefined
				}
				ref={list}
				role="listbox"
			>
				{nothing ? (
					<div className="ss-empty" role="presentation">
						{query.trim() === "" ? t("noModels") : t("noneFound", query.trim())}
					</div>
				) : null}
				{favoriteEntries.length === 0 ? null : (
					// biome-ignore lint/a11y/useSemanticElements: a fieldset would need its legend; the group's name heads its options.
					<div aria-label={t("favorites")} className="ss-group" role="group">
						<div className="ss-provider ss-provider-favorites">
							<span aria-hidden="true" className="ss-provider-star">
								★
							</span>
							{t("favorites")}
						</div>
						{favoriteEntries.map((entry) => rowFor(entry, true))}
					</div>
				)}
				{shown.groups.map((row) => (
					// biome-ignore lint/a11y/useSemanticElements: a fieldset would need its legend; the provider's name heads its options.
					<div aria-label={row.name} className="ss-group" key={row.provider} role="group">
						<div className="ss-provider">{row.name}</div>
						{row.models.map((info) =>
							rowFor(
								{
									key: `${row.provider}\n${info.model}`,
									provider: row.provider,
									providerLabel: row.name,
									info,
								},
								false,
							),
						)}
					</div>
				))}
			</div>
			<div className="ss-options" data-enabled={enabled ? "true" : undefined}>
				{optionsContent}
			</div>
			<div className="ss-foot">
				<span className="ss-hint" data-ss-hint="">
					{enabled && picked !== undefined ? t("footerOn", shortModelName(picked.info.name)) : t("footerOff")}
				</span>
				<span className="ss-switch-row">
					<button
						className="ss-switch-label"
						data-ss-switch-label=""
						onClick={() => setEnabled(!enabled)}
						type="button"
					>
						{t("enableTeam")}
					</button>
					<button
						aria-checked={enabled}
						aria-label={t("enableTeam")}
						className="ss-switch"
						data-ss-enabled={enabled ? "true" : "false"}
						onClick={() => setEnabled(!enabled)}
						role="switch"
						type="button"
					>
						<span aria-hidden="true" className="ss-switch-knob" />
					</button>
				</span>
			</div>
			{starring.error === undefined ? null : (
				<div className="ss-error" role="alert">
					{starring.error}
				</div>
			)}
			{isPhone ? null : (
				<div aria-hidden="true" className="ss-keys">
					{t("keys")}
				</div>
			)}
		</>
	);
}

/** The spawn chip in the composer's message, as the person types (`undefined`: the message is not wrapped). */
function useArmed(): SpawnChip | undefined {
	return ElanorComposer.useValue<ComposerChip, SpawnChip | undefined>((value) => value.find(isSpawnChip));
}

/** Whether the spawn chip is in the message with words (or another chip) before it. */
function useMisplacedChip(): boolean {
	return ElanorComposer.useValue<ComposerChip, boolean>((value) => {
		const at = value.findIndex(isSpawnChip);
		return at > 0 && value.slice(0, at).some((segment) => typeof segment !== "string" || segment.trim() !== "");
	});
}

/** Whether `segment` is this plugin's spawn chip (a mention of `SpawnMention`). */
function isSpawnChip(segment: ComposerSegment<ComposerChip>): segment is SpawnChip {
	return (
		typeof segment !== "string" &&
		"kind" in segment &&
		segment.kind === "mention" &&
		"type" in segment &&
		segment.type === SpawnMention.name &&
		"subject" in segment
	);
}

/** A message's length as Elanor's editor counts it: a chip stands for one character. */
function lengthOf(value: ComposerValue<ComposerChip>): number {
	return value.reduce((total, segment) => total + (typeof segment === "string" ? segment.length : 1), 0);
}

/** Puts a spawn chip for `model` (at `heartbeat`, with `rounds` revision rounds) at the start of the composer's message, a chip already there replaced; the person's words and their other chips stay as they are. */
function insertSpawnChip(
	actions: ComposerActions<ComposerChip>,
	model: SpawnModel,
	heartbeat: number,
	rounds: number,
): void {
	const value = actions.getValue();
	const rest = value.filter((segment) => !isSpawnChip(segment));
	const chip: SpawnChip = {
		kind: "mention",
		id: crypto.randomUUID(),
		type: SpawnMention.name,
		subject: { ...model, heartbeat },
		label: `\n${spawnPrompt(model, heartbeat, rounds)}`,
	};
	actions.insert([chip, ...rest] as ComposerValue<ComposerChip>, { at: { start: 0, end: lengthOf(value) } });
}

/** Takes the spawn chip out of the composer's message, leaving the person's own words in it (`false`: none was there). */
function disarm(actions: ComposerActions<ComposerChip>): boolean {
	const value = actions.getValue();
	const rest = value.filter((segment) => !isSpawnChip(segment));
	if (rest.length === value.length) return false;
	return actions.insert(rest, { at: { start: 0, end: lengthOf(value) } });
}

/** The model as the prompt names it: the provider's id and name, the model's name, and the thinking level picked. */
function modelOf(provider: string, providerLabel: string, info: ModelInfo, thinking: ThinkingLevel): SpawnModel {
	return {
		provider,
		providerName: providerLabel,
		model: info.model,
		modelName: info.name,
		thinking,
	};
}
