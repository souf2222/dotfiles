// The composer's council button: a part of the composer's `controls` slot, beside Send inside the field (council.css).
// Restyled after the "Spawn a subagent" picker (subagent-spawner): same panel width, title, uppercase section labels,
// segmented controls, dividers, footer and keyboard-hints line, and the same model list (Favorites first, provider
// sections, search, context/free chips, `current` tag, stars). A press opens a panel where you pick how many judges
// the council has, a model for each judge (opening the model list as a nested popover from the judge row), the rounds
// cap (1 to 8), the pass score out of 10 on a slider, and an optional benchmark command. Arming puts a small council
// chip (a mention) at the start of the message: the protocol is never in the text box, the worker expands the chip
// when the message is sent (worker.ts). While the chip is there the trigger reads `👥 3 judges ×`; its × removes
// it. Arming is one-shot: Send clears the chip with the draft, while the settings stay remembered.

import { type ComposerChip, type ComposerValue, Composer as ElanorComposer, Input } from "@earendil-works/elanor-react";
import { arr, checkValue, nul, num, obj, oneOf, opt, type SessionId, str, union } from "@earendil-works/pi-roam/v1";
import type { ConversationKey, ModelChoice, ThinkingLevel } from "@earendil-works/pi-roam/v1/harness";
import { THINKING_LEVELS } from "@earendil-works/pi-roam/v1/harness";
import type { ModelInfo, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import {
	ExpandMoreIcon,
	GroupIcon,
	Popover,
	useHeld,
	useMessages,
	usePageSlot,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type CSSProperties, type TouchEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { CouncilMention } from "./contract.ts";
import { messages } from "./messages.ts";
import { ModelList } from "./model-list.tsx";
import { contextTag, offeredThinking, splitModelName } from "./models.ts";
import {
	ASPECT_IDS,
	type AspectId,
	armBlocker,
	aspectById,
	type CouncilConfig,
	type CouncilJudge,
	chipSummary,
	clampJudges,
	clampPassScore,
	clampRounds,
	DEFAULT_JUDGES,
	DEFAULT_PASS_SCORE,
	DEFAULT_ROUNDS,
	defaultAspectFor,
	formatScore,
	MAX_JUDGES,
	MAX_PASS_SCORE,
	MAX_ROUNDS,
	MIN_PASS_SCORE,
	MIN_ROUNDS,
	PASS_SCORE_STEP,
} from "./prompt.ts";
import { Segmented } from "./segmented.tsx";
import { benchmarkCouncilWeb } from "./web-plugin.ts";

/** One judge's remembered model, or `null` while that judge has none picked. The aspect is optional in storage
 * and, at the parse boundary, only a string: records written before aspects existed parse without one, and a
 * renamed or removed aspect id parses as an unknown string instead of refusing the whole record — the runtime
 * fallback (`aspectById(...)?.id ?? pending ?? defaultAspectFor`) then resolves it to the default by index. */
type StoredJudge = Omit<CouncilJudge, "aspect"> & { readonly aspect?: string };
type RememberedJudge = StoredJudge | null;

/** The council settings the panel remembers per person and device. */
type Remembered = {
	readonly count: number;
	/** One entry per possible judge, up to `MAX_JUDGES`; entries past `count` stay for when the count grows again. */
	readonly judges: readonly RememberedJudge[];
	readonly rounds: number;
	readonly passScore: number;
	readonly benchmarkCommand: string;
};

/** One judge's stored model choice: its provider's id and name, the model's id and name, its thinking level, and
 * its aspect (optional: old records have none and fall back to the default by index; the stored version stays 1 so
 * existing settings are not retired). */
const JudgeSchema = obj({
	provider: str(),
	providerName: str(),
	model: str(),
	modelName: str(),
	thinking: oneOf(...THINKING_LEVELS),
	// Tolerant on purpose: an out-of-catalog id must not discard the whole remembered record (judges, models,
	// rounds, pass score, command). The runtime fallback resolves unknown ids to the default by index.
	aspect: opt(str()),
});

/** The remembered settings as stored: the schema a record read back is checked against. */
export const REMEMBERED_COUNCIL_SCHEMA = obj({
	count: num(),
	judges: arr(union([JudgeSchema, nul()])),
	rounds: num(),
	passScore: num(),
	benchmarkCommand: str(),
});

/** A stored record read back through the schema (`undefined`: refused, so the host falls back to `initial`). */
export function parseRememberedCouncil(value: unknown): Remembered | undefined {
	return checkValue(REMEMBERED_COUNCIL_SCHEMA, value) === undefined ? (value as Remembered) : undefined;
}

/** Each person's last council settings, kept per device in browser storage; a record read back goes through its schema.
 * Exported so a page test can seed a stored record (e.g. one carrying the Goal marker) before the panel renders. */
export const RememberedCouncil = benchmarkCouncilWeb.pageSlot<Remembered>("council", {
	initial: {
		count: DEFAULT_JUDGES,
		judges: Array.from({ length: MAX_JUDGES }, () => null),
		rounds: DEFAULT_ROUNDS,
		passScore: DEFAULT_PASS_SCORE,
		benchmarkCommand: "",
	},
	stored: {
		version: 1,
		schema: REMEMBERED_COUNCIL_SCHEMA,
	},
});

/** What `ConversationChoice` reads for the chat model tag. */
const CHAT_MODEL_READ = ["model"] as const;

/** The composer part: the council chip in the controls row and its panel (see the file's head). */
export function CouncilButton(props: ComposerButtonProps) {
	// A session's composer can say which model the chat uses (tagging its row "current"); a start screen's has none.
	return props.where.session === undefined ? (
		<CouncilChip chatModel={null} focus={props.focus} where={props.where} />
	) : (
		<SessionCouncilChip focus={props.focus} session={props.where.session} where={props.where} />
	);
}

/** The part inside a session's composer: reads the conversation's chat model, then draws the chip. */
function SessionCouncilChip(props: {
	readonly where: ComposerButtonProps["where"];
	readonly session: SessionId;
	readonly focus: () => void;
}) {
	const chatModel = useChatModel(props.session, props.where.conversation);
	return <CouncilChip chatModel={chatModel} focus={props.focus} where={props.where} />;
}

/** Whether the viewport is a phone's (< 640 px): the panel is a bottom sheet there, a popover above. */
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

/** The model the conversation's chat uses now (`null`: not known, or none chosen). */
function useChatModel(session: SessionId, conversation: ConversationKey | undefined): ModelChoice | null {
	const params = useMemo(
		() => (conversation === undefined ? undefined : { session, conversation }),
		[session, conversation],
	);
	const hold = useHeld(ConversationChoice, params, CHAT_MODEL_READ);
	return hold.kind === "ready" ? hold.held.data.model : null;
}

/** The chip in the controls row: the trigger, the panel, and the × that removes the armed chip. */
function CouncilChip(props: {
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
	const [remembered] = usePageSlot(RememberedCouncil);
	const armedChip = useArmedChip();
	// Backspace reverts the chip to `@<label>` text (Pi's `chipDeletion: "revert"`); drop that text again.
	useDropRevertedChip();
	const armed = armedChip !== undefined;
	const settings = armedChip?.subject as CouncilConfig | undefined;
	const summary =
		settings !== undefined
			? chipSummary(settings.judges.length, settings.rounds, settings.passScore)
			: chipSummary(
					clampJudges(remembered.count),
					clampRounds(remembered.rounds),
					clampPassScore(remembered.passScore),
				);
	// The armed token reads only the judge count: `👥 3 judges ×`.
	const token = summary.split(",")[0] ?? summary;
	const note =
		offered.kind === "loading"
			? t("loading")
			: offered.kind === "failed"
				? offered.error
				: offered.kind === "unavailable"
					? offered.why
					: "";
	// The ×: the council chip leaves the message and the caret goes back to the text.
	const remove = (): void => {
		const value = actions.getValue();
		actions.insert(withoutCouncil(value), { at: { start: 0, end: lengthOf(value) } });
		focus();
	};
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
	return (
		<span className="bc-chip" data-armed={armed ? "true" : undefined}>
			<Popover.Root modal="trap-focus" popup={popup}>
				<Popover.Trigger
					aria-label={armed ? t("chipLabel", summary) : t("open")}
					className="bc-chip-main"
					data-benchmark-council=""
					render={<button title={armed ? t("changeCouncil") : t("open")} type="button" />}
				>
					<GroupIcon className="bc-chip-icon" />
					{armed ? <span className="bc-chip-name">{token}</span> : <ExpandMoreIcon className="bc-chip-caret" />}
				</Popover.Trigger>
				<Popover.Portal>
					{isPhone ? (
						<div aria-hidden="true" className="bc-backdrop" onClick={() => popup.onOpenChange(false)} />
					) : null}
					<Popover.Positioner
						align="end"
						className={isPhone ? "bc-sheet-positioner" : undefined}
						side="top"
						sideOffset={8}
						style={
							isPhone
								? ({
										bottom: keyboardBottom,
										"--bc-vv-height": viewportHeight === undefined ? "100dvh" : `${viewportHeight}px`,
									} as CSSProperties)
								: undefined
						}
					>
						<Popover.Popup aria-label={t("title")} className="bc-panel" data-benchmark-council-panel="">
							{rows === undefined ? (
								<span className="bc-note">{note}</span>
							) : (
								<Panel
									armed={armed}
									chatModel={chatModel}
									focus={focus}
									isPhone={isPhone}
									onClose={() => popup.onOpenChange(false)}
									rows={rows}
								/>
							)}
						</Popover.Popup>
					</Popover.Positioner>
				</Popover.Portal>
			</Popover.Root>
			{armed ? (
				<button
					aria-label={t("disarmCouncil")}
					className="bc-chip-x"
					data-bc-remove=""
					onClick={remove}
					title={t("disarmCouncil")}
					type="button"
				>
					×
				</button>
			) : null}
		</span>
	);
}

/**
 * The panel's content, after the "Spawn a subagent" picker: title, the judges section (count segmented control, one
 * row per judge opening the shared model list as a nested popover), a divider, the run settings (rounds segmented,
 * pass score slider, optional benchmark command on its own full-width lines), a footer (state copy left, the primary
 * "Arm council" label + switch toggle right, and the keyboard hints line below), and on a phone a bottom
 * sheet whose footer stacks the copy over a full-width label + switch row with no hints. Arming validates on click:
 * an empty judge turns the footer's copy red, highlights and focuses the first empty row, and keeps the popover open.
 */
export function Panel({
	armed,
	chatModel,
	isPhone,
	rows,
	focus,
	onClose,
}: {
	/** Whether the council chip is in the composer's message. */
	readonly armed: boolean;
	/** The chat's model in this conversation (`null`: not a session, or not known). */
	readonly chatModel: ModelChoice | null;
	/** A phone's bottom-sheet presentation (see `usePhone`). */
	readonly isPhone: boolean;
	readonly rows: readonly ProviderRows[];
	readonly focus: () => void;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const actions = ElanorComposer.useActions<ComposerChip>();
	const [remembered, remember] = usePageSlot(RememberedCouncil);
	const [attempted, setAttempted] = useState(false);
	// Aspects chosen for judges with no model picked yet: held until a model is picked, then stored on the judge.
	const [pendingAspects, setPendingAspects] = useState<Readonly<Record<number, AspectId>>>({});
	const commandId = useId();
	const hintId = useId();
	const swipeStart = useRef<number | null>(null);
	const judgeRefs = useRef<Array<HTMLButtonElement | null>>([]);
	const registerJudgeRef = useCallback((at: number, element: HTMLButtonElement | null) => {
		judgeRefs.current[at] = element;
	}, []);
	const count = clampJudges(remembered.count);
	const rounds = clampRounds(remembered.rounds);
	const passScore = clampPassScore(remembered.passScore);
	const judges = useMemo(
		() => Array.from({ length: MAX_JUDGES }, (_, at) => remembered.judges[at] ?? null),
		[remembered.judges],
	);
	const activeJudges = useMemo(() => judges.slice(0, count), [judges, count]);
	/** A judge's effective aspect: the stored one, a pending pick, else the default by index (general for one judge). */
	const aspectFor = useCallback(
		(at: number): AspectId =>
			(judges[at] === null || judges[at] === undefined ? undefined : aspectById(judges[at]?.aspect)?.id) ??
			pendingAspects[at] ??
			defaultAspectFor(at, count),
		[judges, pendingAspects, count],
	);
	const blocker = useMemo(() => armBlocker(activeJudges), [activeJudges]);
	const problem =
		blocker === undefined
			? null
			: blocker.kind === "incomplete"
				? t("incomplete")
				: t("duplicate", blocker.first, blocker.second);
	const valid = blocker === undefined;
	const config = useMemo<CouncilConfig | undefined>(() => {
		if (!valid) return undefined;
		return {
			judges: activeJudges.map((judge, at) => ({ ...judge, aspect: aspectFor(at) }) as CouncilJudge),
			rounds,
			passScore,
			benchmarkCommand: remembered.benchmarkCommand,
		};
	}, [valid, activeJudges, aspectFor, rounds, passScore, remembered.benchmarkCommand]);
	// A measured aspect (today: speed) is what makes the benchmark helper text promise a build; derived from the
	// aspect's `measured` flag, not its id, so a future measured aspect switches the hint too.
	const hasMeasured = useMemo(
		() => Array.from({ length: count }, (_, at) => at).some((at) => aspectById(aspectFor(at))?.measured === true),
		[count, aspectFor],
	);
	const showError = attempted || (armed && blocker !== undefined);
	// The row a failed arm highlights and focuses: the first empty judge, else the second of a duplicate pair.
	const invalidAt =
		!showError || blocker === undefined ? -1 : blocker.kind === "incomplete" ? blocker.at : blocker.second - 1;
	// The chip's settings as a string: what arming inserts, and what an armed chip is kept in step with.
	const configKey = config === undefined ? "" : JSON.stringify(config);
	// The footer's state copy: the blocker while one holds (red after a failed click), else the armed or ready hint.
	const footerError = attempted && blocker !== undefined;
	const footerCopy = blocker !== undefined ? problem : armed ? t("armedHint") : t("pickHint");
	const setCount = (next: number): void => {
		remember((before) => ({ ...before, count: clampJudges(next) }));
	};
	const setJudge = (at: number, judge: RememberedJudge): void => {
		setAttempted(false);
		remember((before) => {
			const next = Array.from({ length: MAX_JUDGES }, (_, index) => before.judges[index] ?? null);
			next[at] = judge;
			return { ...before, judges: next };
		});
	};
	/** Picks a judge's aspect: stored on the judge when a model is picked, held as pending until then. */
	const setAspect = (at: number, aspect: AspectId): void => {
		const judge = judges[at] ?? null;
		if (judge !== null) {
			setJudge(at, { ...judge, aspect });
		} else {
			setPendingAspects((before) => ({ ...before, [at]: aspect }));
		}
	};
	const setRounds = (next: number): void => {
		remember((before) => ({ ...before, rounds: clampRounds(next) }));
	};
	const setScore = (next: number): void => {
		remember((before) => ({ ...before, passScore: clampPassScore(next) }));
	};
	const setCommand = (next: string): void => {
		remember((before) => ({ ...before, benchmarkCommand: next }));
	};
	/** Puts the council chip at the start of the composer's message, replacing one already there. */
	const arm = (key: string): void => {
		const subject = JSON.parse(key) as CouncilConfig;
		const chip = {
			kind: "mention",
			id: crypto.randomUUID(),
			type: CouncilMention.name,
			subject,
			label: `${t("title")}: ${chipSummary(subject.judges.length, subject.rounds, subject.passScore)}`,
		};
		const value = actions.getValue();
		actions.insert([chip, " ", ...withoutCouncil(value)], { at: { start: 0, end: lengthOf(value) } });
	};
	const activate = (): void => {
		if (config === undefined) {
			setAttempted(true);
			const target = blocker === undefined ? -1 : blocker.kind === "incomplete" ? blocker.at : blocker.second - 1;
			if (target !== -1) judgeRefs.current[target]?.focus();
			return;
		}
		arm(configKey);
		onClose();
		focus();
	};
	/** Takes the chip out of the composer's message; the panel stays open so the settings can be adjusted. */
	const deactivate = (): void => {
		const value = actions.getValue();
		actions.insert(withoutCouncil(value), { at: { start: 0, end: lengthOf(value) } });
	};
	/** The footer's label + switch: turning it on arms (validating first), turning it off disarms. */
	const toggleArm = (): void => {
		if (armed) {
			deactivate();
		} else {
			activate();
		}
	};
	// While the council is armed, changing a valid setting updates the chip in the composer.
	const lastSynced = useRef<string | null>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `arm` is new each render; only a settings change counts.
	useEffect(() => {
		if (!armed) {
			lastSynced.current = null;
			return;
		}
		if (configKey === "") return;
		const previous = lastSynced.current;
		lastSynced.current = configKey;
		if (previous !== null && previous !== configKey) arm(configKey);
	}, [armed, configKey]);
	/** Swiping down on the grabber dismisses the phone sheet. */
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
	return (
		<>
			{isPhone ? (
				<div
					aria-hidden="true"
					className="bc-grabber"
					onTouchEnd={swipeDown}
					onTouchStart={(event) => {
						swipeStart.current = event.touches[0]?.clientY ?? null;
					}}
				/>
			) : null}
			{isPhone ? (
				<div className="bc-title-row">
					<Popover.Title className="bc-title">{t("title")}</Popover.Title>
					<Popover.Close aria-label={t("close")} className="bc-close" type="button">
						✕
					</Popover.Close>
				</div>
			) : (
				<Popover.Title className="bc-title">{t("title")}</Popover.Title>
			)}
			<div className="bc-judges-section">
				<div className="bc-no-wrap">
					<Segmented
						dataAttr="data-bc-count"
						enabled={true}
						label={t("judges")}
						onSelect={setCount}
						options={Array.from({ length: MAX_JUDGES }, (_, index) => index + 1).map((n) => ({
							value: n,
							label: n,
						}))}
						value={count}
					/>
				</div>
				<div className="bc-judges" data-bc-judges="">
					{Array.from({ length: count }, (_, at) => (
						<JudgeRow
							aspect={aspectFor(at)}
							at={at}
							chatModel={chatModel}
							duplicate={
								showError &&
								blocker?.kind === "duplicate" &&
								(blocker.first === at + 1 || blocker.second === at + 1)
							}
							invalid={at === invalidAt}
							judge={judges[at] ?? null}
							// biome-ignore lint/suspicious/noArrayIndexKey: a judge's slot is its index; the index is its identity.
							key={at}
							onAspect={(aspect) => setAspect(at, aspect)}
							onPick={(provider, providerLabel, info) => {
								const thinking = offeredThinking(info.thinkingLevels, (judges[at] ?? null)?.thinking ?? null);
								setJudge(at, {
									provider,
									providerName: providerLabel,
									model: info.model,
									modelName: info.name,
									thinking,
									aspect: aspectFor(at),
								});
							}}
							onThinking={(thinking) => {
								const judge = judges[at] ?? null;
								if (judge !== null) setJudge(at, { ...judge, thinking });
							}}
							registerRef={registerJudgeRef}
							rows={rows}
						/>
					))}
				</div>
			</div>
			<div className="bc-options">
				<div className="bc-no-wrap">
					<Segmented
						dataAttr="data-bc-rounds"
						enabled={true}
						label={t("rounds")}
						onSelect={setRounds}
						options={Array.from({ length: MAX_ROUNDS }, (_, index) => index + MIN_ROUNDS).map((n) => ({
							value: n,
							label: n,
						}))}
						value={rounds}
					/>
				</div>
				{/* biome-ignore lint/a11y/useSemanticElements: a fieldset would need its legend; the label beside the slider names it. */}
				<div aria-label={t("passScore")} className="bc-option" role="group">
					<span className="bc-label">{t("passScore")}</span>
					<div className="bc-slider">
						<input
							aria-label={t("passScore")}
							aria-valuetext={t("scoreValue", formatScore(passScore))}
							className="bc-range"
							data-bc-score=""
							max={MAX_PASS_SCORE}
							min={MIN_PASS_SCORE}
							onChange={(event) => setScore(Number(event.target.value))}
							step={PASS_SCORE_STEP}
							style={{ "--bc-range-progress": `${(passScore / MAX_PASS_SCORE) * 100}%` } as CSSProperties}
							type="range"
							value={passScore}
						/>
						<output className="bc-score" data-bc-score-value="">
							{t("scoreValue", formatScore(passScore))}
						</output>
					</div>
				</div>
				<div className="bc-option-command">
					<label className="bc-label" htmlFor={commandId}>
						{t("benchmarkCommand")}
					</label>
					<div className="bc-command-wrap">
						<Input
							aria-describedby={hintId}
							aria-label={t("benchmarkCommand")}
							className="bc-command"
							data-bc-command=""
							id={commandId}
							onChange={(event) => setCommand(event.target.value)}
							placeholder={t("benchmarkPlaceholder")}
							value={remembered.benchmarkCommand}
						/>
						<span className="bc-hint" id={hintId}>
							{hasMeasured ? t("benchmarkHint") : t("benchmarkHintNoMeasured")}
						</span>
					</div>
				</div>
			</div>
			<div className="bc-foot">
				<span
					className="bc-foot-copy"
					data-bc-foot-copy=""
					data-error={footerError ? "true" : undefined}
					role={footerError ? "alert" : undefined}
				>
					{footerCopy}
				</span>
				<span className="bc-switch-row">
					{/* A non-focusable label only: the role=switch below is the single tab stop and announced control. */}
					<span aria-hidden="true" className="bc-switch-label" data-bc-switch-label="" onClick={toggleArm}>
						{t("arm")}
					</span>
					<button
						aria-checked={armed}
						aria-label={t("arm")}
						className="bc-switch"
						data-bc-enabled={armed ? "true" : "false"}
						data-bc-switch=""
						onClick={toggleArm}
						role="switch"
						type="button"
					>
						<span aria-hidden="true" className="bc-switch-knob" />
					</button>
				</span>
			</div>
			{isPhone ? null : (
				<div aria-hidden="true" className="bc-keys">
					{t("keys")}
				</div>
			)}
		</>
	);
}

/**
 * One judge's row: a picker-style two-line row at every width — a number badge and the picked model's short name
 * (packing suffix in muted text) on line 1, or "Choose a model" when empty; the provider in muted text then the
 * chips (`[current]` first when the judge is the chat model, then context, then `[free]`) on line 2, chevron at
 * the trailing edge — whose trigger opens the shared model list as a nested popover anchored to the row. Picking
 * fills the row and closes the nested popover, focus back on the row. The row's tooltip and aria-label carry
 * the model's full name.
 */
function JudgeRow({
	at,
	aspect,
	judge,
	rows,
	chatModel,
	invalid,
	duplicate,
	onPick,
	onAspect,
	onThinking,
	registerRef,
}: {
	readonly at: number;
	readonly aspect: AspectId;
	readonly judge: RememberedJudge;
	readonly rows: readonly ProviderRows[];
	readonly chatModel: ModelChoice | null;
	readonly invalid: boolean;
	readonly duplicate: boolean;
	readonly onPick: (provider: string, providerLabel: string, info: ModelInfo) => void;
	readonly onAspect: (aspect: AspectId) => void;
	readonly onThinking: (level: ThinkingLevel) => void;
	readonly registerRef: (at: number, element: HTMLButtonElement | null) => void;
}) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const name = judge === null ? undefined : splitModelName(judge.modelName);
	const info =
		judge === null
			? undefined
			: rows.find((row) => row.provider === judge.provider)?.models.find((each) => each.model === judge.model);
	const context = info === undefined ? "" : contextTag(info.contextWindow);
	const free = info !== undefined && info.cost.input === 0 && info.cost.output === 0;
	const current =
		judge !== null && chatModel !== null && chatModel.provider === judge.provider && chatModel.model === judge.model;
	return (
		<div className="bc-judge-block">
			<Popover.Root modal="trap-focus" popup={popup}>
				<Popover.Trigger
					aria-haspopup="dialog"
					aria-label={
						judge === null ? t("judgeEmptyLabel", at + 1) : t("judgePickedLabel", at + 1, judge.modelName, aspect)
					}
					className="bc-judge-button"
					data-bc-judge={at + 1}
					data-duplicate={duplicate ? "true" : undefined}
					data-invalid={invalid ? "true" : undefined}
					ref={(element: HTMLButtonElement | null) => registerRef(at, element)}
					render={<button title={judge === null ? undefined : judge.modelName} type="button" />}
				>
					<span aria-hidden="true" className="bc-judge-badge">
						{at + 1}
					</span>
					{judge === null ? (
						<span className="bc-judge-placeholder">{t("chooseModel")}</span>
					) : (
						<span className="bc-judge-name">
							{name?.main}
							{name?.suffix ? (
								<>
									{" "}
									<span className="bc-suffix">{name.suffix}</span>
								</>
							) : null}
						</span>
					)}
					{judge === null ? null : (
						<span className="bc-judge-meta">
							<span className="bc-judge-provider">{judge.providerName}</span>
							<span className="bc-aspect-tag">{t("aspect", aspect)}</span>
							<span className="bc-judge-chips">
								{current ? <span className="bc-current">{t("current")}</span> : null}
								{context === "" ? null : <span className="bc-tag">{context}</span>}
								{free ? <span className="bc-tag">{t("free")}</span> : null}
							</span>
						</span>
					)}
					<ExpandMoreIcon className="bc-judge-caret" />
				</Popover.Trigger>
				<Popover.Portal>
					<Popover.Positioner align="start" side="right" sideOffset={8}>
						<Popover.Popup
							aria-label={t("changeModel", at + 1)}
							className="bc-model-panel"
							data-bc-model-panel={at + 1}
						>
							<ModelList
								chatModel={chatModel}
								judge={judge}
								judgeNumber={at + 1}
								onPick={(provider, providerLabel, info) => {
									onPick(provider, providerLabel, info);
									popup.onOpenChange(false);
								}}
								onThinking={onThinking}
								rows={rows}
							/>
						</Popover.Popup>
					</Popover.Positioner>
				</Popover.Portal>
			</Popover.Root>
			{/* The composer controls row prevents mousedown on anything that is not an input/textarea/contenteditable to keep
			    the caret there; native selects need that mousedown to open, so keep this one's inside the panel. */}
			<label className="bc-aspect-row" onMouseDown={(event) => event.stopPropagation()}>
				<span className="bc-aspect-label">{t("aspectFor", at + 1)}</span>
				<select
					aria-label={t("aspectFor", at + 1)}
					className="bc-aspect-select"
					data-bc-aspect={at + 1}
					onChange={(event) => onAspect(event.target.value as AspectId)}
					value={aspect}
				>
					{ASPECT_IDS.map((id) => (
						<option key={id} value={id}>
							{t("aspect", id)}
						</option>
					))}
				</select>
			</label>
		</div>
	);
}

type Chip = ComposerChip & { readonly type?: string; readonly subject?: unknown };

function isCouncil(segment: ComposerValue<ComposerChip>[number]): segment is Chip {
	return typeof segment !== "string" && (segment as Chip).type === CouncilMention.name;
}

/** The council chip in the composer's message (`undefined`: not armed). */
function useArmedChip(): Chip | undefined {
	return ElanorComposer.useValue<ComposerChip, Chip | undefined>((value) => value.find(isCouncil));
}

/**
 * Backspace next to a council chip reverts it to text: Pi's composer sets `chipDeletion: "revert"` for mention
 * chips, so the chip becomes `@<label>` (the plugin cannot change that setting). This drops that text again, so
 * Backspace takes the chip whole. While a chip is present its label is remembered; once the chip is gone and the
 * value still carries `@<label>`, that text — and the one space arming put after it — is removed. A chip taken out
 * by the × or by Send leaves no such text, and a settings change replaces the chip in one insert, so neither case
 * ever reaches the removal. Called by `CouncilChip`, which is always mounted in the composer's controls.
 */
export function useDropRevertedChip(): void {
	const actions = ElanorComposer.useActions<ComposerChip>();
	const armedChip = useArmedChip();
	const label = useRef<string | null>(null);
	useEffect(() => {
		if (armedChip !== undefined) {
			label.current = armedChip.label;
			return;
		}
		const remembered = label.current;
		label.current = null;
		if (remembered === null) return;
		const value = actions.getValue();
		const needle = `@${remembered}`;
		// The reverted text's range, chips counting as one character: the string segment holding it, then its place
		// in that segment. The space arming put after the chip follows the text, so take that too. Deleting only
		// this range leaves the caret where the chip was, not at the end of the message.
		let offset = 0;
		for (const segment of value) {
			if (typeof segment !== "string") {
				offset += 1;
				continue;
			}
			const at = segment.indexOf(needle);
			if (at === -1) {
				offset += segment.length;
				continue;
			}
			const start = offset + at;
			const end = start + needle.length + (segment[at + needle.length] === " " ? 1 : 0);
			actions.insert("", { at: { start, end } });
			return;
		}
	}, [actions, armedChip]);
}

/** A message's length as Elanor's editor counts it: a chip stands for one character. */
function lengthOf(value: ComposerValue<ComposerChip>): number {
	return value.reduce((total, segment) => total + (typeof segment === "string" ? segment.length : 1), 0);
}

/** `value` without its council chip and the space arming put after it. */
function withoutCouncil(value: ComposerValue<ComposerChip>): ComposerValue<ComposerChip> {
	const at = value.findIndex(isCouncil);
	if (at === -1) return value;
	const rest = value.slice(at + 1);
	const next = rest[0];
	if (typeof next === "string") rest[0] = next.replace(/^ /, "");
	return [...value.slice(0, at), ...rest].filter((segment) => segment !== "");
}
