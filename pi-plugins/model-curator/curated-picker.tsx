// The model picker, curated: the token `ModelPicker` of the providers plugin, replaced by this one. It takes the same
// props and draws the same controls with Elanor's searchable dropdown, over the person's curation: favorites come first
// in a "Favorites" group of their own, hidden models are left out, and the rest are grouped by provider. The search
// reads the same rows (`matchesQuery`), favorites included. `CuratedModelPicker` reads the preference;
// `CuratedPickerView` takes the curation as a prop, so a component test drives it without a preference.

import { Dropdown, SearchableDropdown, Skeleton } from "@earendil-works/elanor-react";
import { type ModelChoice, THINKING_LEVELS, type ThinkingLevel } from "@earendil-works/pi-roam/v1/harness";
import type { ModelInfo, ProviderId, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { useMessages, usePopup, ValueRow } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import type { ModelPickerHandle, ModelPickerProps, ModelPickerVariant } from "@earendil-works/pi-roam/v1/web/providers";
import { memo, type Ref, useImperativeHandle, useMemo, useState } from "react";
import { type Curation, curateRows, favoriteModels, matchesQuery } from "./curation.ts";
import { messages } from "./messages.ts";
import { CurationPref } from "./preference.ts";

/** The level a model picked starts with when the choice had none. */
export const DEFAULT_LEVEL: ThinkingLevel = "medium";

/** One model the picker lists: its provider's thing id and names, the model, and whether it is a favorite. */
export type Listed = {
	readonly key: string;
	readonly provider: ProviderId;
	readonly providerLabel: string;
	readonly info: ModelInfo;
	readonly favorite: boolean;
};

/** What `listOf` answers: every listed model (favorites first), the favorites, and the provider groups left. */
export type CuratedList = {
	readonly all: readonly Listed[];
	readonly favorites: readonly Listed[];
	readonly groups: readonly ProviderRows[];
};

/** The listed models of `rows` under `curation`: favorites lifted out, hidden dropped, the rest grouped by provider. */
export function listOf(rows: readonly ProviderRows[], curation: Curation): CuratedList {
	const favorites = favoriteModels(rows, curation).map(
		({ provider, providerLabel, model }): Listed => ({
			key: `${provider}\n${model.model}`,
			provider: provider as ProviderId,
			providerLabel,
			info: model,
			favorite: true,
		}),
	);
	const groups = curateRows(rows, curation);
	const all: Listed[] = [
		...favorites,
		...groups.flatMap((row) =>
			row.models.map(
				(info): Listed => ({
					key: `${row.provider}\n${info.model}`,
					provider: row.provider,
					providerLabel: row.name,
					info,
					favorite: false,
				}),
			),
		),
	];
	return { all, favorites, groups };
}

/** The model `choice` names among `models`, with its provider's name as people know it (`undefined`: not offered). */
export function offeredModel(
	models: readonly ProviderRows[] | undefined,
	choice: ModelChoice,
): { readonly providerLabel: string; readonly model: ModelInfo } | undefined {
	const row = models?.find(({ provider }) => provider === choice.provider);
	const model = row?.models.find((info) => info.model === choice.model);
	return row === undefined || model === undefined ? undefined : { providerLabel: row.name, model };
}

/** Whether a choice has a thinking level to show: its model reasons, or is not offered. */
function levelsShown(chosen: { readonly model: ModelInfo } | undefined): boolean {
	return chosen === undefined || chosen.model.reasoning;
}

/** The levels `chosen` runs at; every one for a model not offered. */
function offeredLevels(chosen: { readonly model: ModelInfo } | undefined): readonly ThinkingLevel[] {
	return chosen === undefined ? THINKING_LEVELS : chosen.model.thinkingLevels;
}

/** The level a choice of `level` runs at on `chosen`: `level` where it offers it, else the next higher, else its highest. */
function levelRunAt(level: ThinkingLevel, chosen: { readonly model: ModelInfo } | undefined): ThinkingLevel {
	const levels = offeredLevels(chosen);
	const asked = THINKING_LEVELS.indexOf(level);
	return levels.find((each) => THINKING_LEVELS.indexOf(each) >= asked) ?? levels.at(-1) ?? "off";
}

/** The picker behind the `ModelPicker` token: the props' models, curated by the person's preference. */
export function CuratedModelPicker(props: ModelPickerProps) {
	const [curation] = usePreference(CurationPref);
	return <CuratedPickerView {...props} curation={curation} />;
}

/** What `CuratedPickerView` takes: the token's props, and the curation to apply. */
export type CuratedPickerViewProps = ModelPickerProps & { readonly curation: Curation };

/** The picker over `models`, curated by `curation`. */
export function CuratedPickerView({
	models,
	value,
	onChange,
	onNone,
	returnFocus,
	variant = "field",
	ref,
	curation,
}: CuratedPickerViewProps) {
	const { t } = useMessages(messages);
	if (models === undefined) return <Skeleton className="mc-read">{t("model")}</Skeleton>;
	const chosen = value === null ? undefined : offeredModel(models, value);
	const none = onChange === undefined ? t("noModel") : t("chooseModel");
	if (variant === "rows") {
		if (onChange === undefined)
			return (
				<>
					<ValueRow label={t("model")} value={<ModelLabel chosen={chosen} none={none} value={value} />} />
					{value !== null && levelsShown(chosen) ? (
						<ValueRow label={t("thinking")} value={levelRunAt(value.thinking, chosen)} />
					) : null}
				</>
			);
		return (
			<>
				<ValueRow
					control={
						<PickModel
							curation={curation}
							models={models}
							onChange={onChange}
							onNone={onNone}
							returnFocus={returnFocus}
							value={value}
							variant="rows"
						/>
					}
					label={t("model")}
				/>
				{value !== null && levelsShown(chosen) ? (
					<ValueRow
						control={
							<PickLevel
								chosen={chosen}
								onChange={onChange}
								returnFocus={returnFocus}
								value={value}
								variant="rows"
							/>
						}
						label={t("thinking")}
					/>
				) : null}
			</>
		);
	}
	if (onChange === undefined) {
		return (
			<span className="mc-read" data-mc-picker="read">
				<ModelLabel chosen={chosen} none={none} value={value} />
				{value !== null && levelsShown(chosen) ? (
					<span className="mc-provider"> · {levelRunAt(value.thinking, chosen)}</span>
				) : null}
			</span>
		);
	}
	return (
		<div className={`mc-picker mc-${variant}`} data-mc-picker="pick">
			<PickModel
				curation={curation}
				handle={ref}
				models={models}
				onChange={onChange}
				onNone={onNone}
				returnFocus={returnFocus}
				value={value}
				variant={variant}
			/>
			{value !== null && levelsShown(chosen) ? (
				<PickLevel chosen={chosen} onChange={onChange} returnFocus={returnFocus} value={value} variant={variant} />
			) : null}
		</div>
	);
}

/** A chosen model's name and provider, the placeholder while none is chosen, or the id of a model not offered. */
function ModelLabel({
	value,
	chosen,
	none,
}: {
	readonly value: ModelChoice | null;
	readonly chosen: { readonly providerLabel: string; readonly model: ModelInfo } | undefined;
	readonly none: string;
}) {
	if (value === null) return <span className="mc-model-name">{none}</span>;
	if (chosen === undefined) return <span className="mc-model-name">{value.model}</span>;
	return (
		<span className="mc-model-label">
			<span className="mc-model-name">{chosen.model.name}</span>
			<span className="mc-provider">({chosen.providerLabel})</span>
		</span>
	);
}

/** Elanor's trigger variant and density: a form's field, or a toolbar's (or a row's) compact ghost. */
function look(variant: ModelPickerVariant) {
	return variant === "field"
		? ({ variant: "default", density: "default" } as const)
		: ({ variant: "ghost", density: "compact" } as const);
}

/** Two listed models are the same choice: one provider's one model. */
function sameModel(item: Listed, other: Listed): boolean {
	return item.provider === other.provider && item.info.model === other.info.model;
}

/** A listed model's text, for the list's accessible names. */
function nameOf(item: Listed): string {
	return item.info.name;
}

/** The model's trigger and its searchable list. */
function PickModel({
	models,
	value,
	onChange,
	onNone,
	returnFocus,
	variant,
	handle,
	curation,
}: {
	readonly models: readonly ProviderRows[];
	readonly value: ModelChoice | null;
	readonly onChange: (choice: ModelChoice) => void;
	readonly onNone: (() => void) | undefined;
	readonly returnFocus: (() => void) | undefined;
	readonly variant: ModelPickerVariant;
	readonly handle?: Ref<ModelPickerHandle> | undefined;
	readonly curation: Curation;
}) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const [query, setQuery] = useState("");
	const listed = useMemo(() => listOf(models, curation), [models, curation]);
	// The items as Base UI takes them: a new array only when the listed models change (a new one on every render
	// makes the list's own sync run again and again).
	const items = useMemo(() => [...listed.all], [listed]);
	const found = useMemo(
		() =>
			query.trim() === "" ? undefined : items.filter((item) => matchesQuery(item.info, item.providerLabel, query)),
		[items, query],
	);
	const selected = useMemo(
		() =>
			value === null
				? null
				: (listed.all.find((each) => each.provider === value.provider && each.info.model === value.model) ?? null),
		[listed, value],
	);
	useImperativeHandle(
		handle,
		() => ({
			open: () => popup.onOpenChange(true),
		}),
		[popup],
	);
	const choose = (next: Listed | null) => {
		if (next === null) return;
		const same = value !== null && value.provider === next.provider && value.model === next.info.model;
		if (!same)
			onChange({
				provider: next.provider,
				model: next.info.model,
				thinking: value?.thinking ?? DEFAULT_LEVEL,
			});
		popup.onOpenChange(false);
	};
	const offered = listed.all.length > 0;
	return (
		<SearchableDropdown.Root
			autoHighlight
			filteredItems={found ?? items}
			isItemEqualToValue={sameModel}
			items={items}
			itemToStringLabel={nameOf}
			onInputValueChange={setQuery}
			onOpenChange={(open, details) => {
				popup.onOpenChange(open, details);
				if (!open) {
					setQuery("");
					returnFocus?.();
				}
			}}
			onValueChange={choose}
			open={popup.open}
			value={selected}
		>
			<SearchableDropdown.Trigger
				{...look(variant)}
				aria-label={t("model")}
				className={`mc-trigger mc-${variant}`}
				data-mc-trigger="model"
			>
				{value === null ? (
					<span className="mc-model-name">{t("chooseModel")}</span>
				) : (
					<span className="mc-model-name">{offeredModel(models, value)?.model.name ?? value.model}</span>
				)}
				{variant === "ghost" ? null : <SearchableDropdown.Icon />}
			</SearchableDropdown.Trigger>
			<SearchableDropdown.Portal>
				<SearchableDropdown.Positioner>
					<SearchableDropdown.Popup aria-label={t("chooseModel")} data-mc-models="">
						<SearchableDropdown.InputGroup>
							<SearchableDropdown.Input aria-label={t("search")} data-mc-search="" placeholder={t("search")} />
						</SearchableDropdown.InputGroup>
						{onNone === undefined ? null : (
							<button
								className="mc-no-model"
								data-mc-no-model=""
								onClick={() => {
									if (value !== null) onNone();
									popup.onOpenChange(false);
								}}
								type="button"
							>
								{t("noModelRow")}
							</button>
						)}
						{offered ? null : <span className="mc-read">{t("noModels")}</span>}
						{offered ? (
							<>
								<SearchableDropdown.Empty>{t("noneFound")}</SearchableDropdown.Empty>

								<SearchableDropdown.List aria-label={t("modelsTitle")}>
									{found !== undefined
										? found.map((item) => <ModelRow item={item} key={item.key} />)
										: [
												listed.favorites.length === 0 ? null : (
													<SearchableDropdown.Group data-mc-group="favorites" key="favorites">
														<SearchableDropdown.GroupLabel>
															{t("favorites")}
														</SearchableDropdown.GroupLabel>
														{listed.favorites.map((item) => (
															<ModelRow item={item} key={item.key} />
														))}
													</SearchableDropdown.Group>
												),
												...listed.groups.map((row) => (
													<SearchableDropdown.Group data-mc-group={row.provider} key={row.provider}>
														<SearchableDropdown.GroupLabel>{row.name}</SearchableDropdown.GroupLabel>
														{row.models.map((info) => (
															<ModelRow
																item={{
																	key: `${row.provider}\n${info.model}`,
																	provider: row.provider,
																	providerLabel: row.name,
																	info,
																	favorite: false,
																}}
																key={`${row.provider}\n${info.model}`}
															/>
														))}
													</SearchableDropdown.Group>
												)),
											]}
								</SearchableDropdown.List>
							</>
						) : null}
					</SearchableDropdown.Popup>
				</SearchableDropdown.Positioner>
			</SearchableDropdown.Portal>
		</SearchableDropdown.Root>
	);
}

/** A model's row in the list: the star of a favorite, its name, its provider's name, the check. */
const ModelRow = memo(function ModelRow({ item }: { readonly item: Listed }) {
	return (
		<SearchableDropdown.Item className="mc-option" data-mc-model={item.info.model} value={item}>
			{item.favorite ? (
				<span aria-hidden="true" className="mc-star-on" data-mc-fav-mark="">
					★
				</span>
			) : null}
			<span className="mc-model-name">{item.info.name}</span>
			<span className="mc-provider">{item.providerLabel}</span>
			<SearchableDropdown.ItemIndicator data-mc-check="" />
		</SearchableDropdown.Item>
	);
});

/** The thinking level's trigger and list: the levels the chosen model runs at, the one the choice runs at checked. */
function PickLevel({
	chosen,
	value,
	onChange,
	returnFocus,
	variant,
}: {
	readonly chosen: { readonly model: ModelInfo } | undefined;
	readonly value: ModelChoice;
	readonly onChange: (choice: ModelChoice) => void;
	readonly returnFocus: (() => void) | undefined;
	readonly variant: ModelPickerVariant;
}) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const shown = levelRunAt(value.thinking, chosen);
	return (
		<Dropdown.Root
			onOpenChange={(open, details) => {
				popup.onOpenChange(open, details);
				if (!open) returnFocus?.();
			}}
			onValueChange={(next) => {
				if (next === null || next === shown) return;
				onChange({ ...value, thinking: next as ThinkingLevel });
			}}
			open={popup.open}
			value={shown}
		>
			<Dropdown.Trigger
				{...look(variant)}
				aria-label={t("thinkingLevel")}
				className={`mc-trigger mc-${variant}`}
				data-mc-trigger="thinking"
			>
				<span>{shown}</span>
				{variant === "ghost" ? null : <Dropdown.Icon />}
			</Dropdown.Trigger>
			<Dropdown.Portal>
				<Dropdown.Positioner>
					<Dropdown.Popup data-mc-levels="">
						<Dropdown.List>
							{offeredLevels(chosen).map((level) => (
								<Dropdown.Item data-mc-level={level} key={level} value={level}>
									<Dropdown.ItemText>{level}</Dropdown.ItemText>
									<Dropdown.ItemIndicator />
								</Dropdown.Item>
							))}
						</Dropdown.List>
					</Dropdown.Popup>
				</Dropdown.Positioner>
			</Dropdown.Portal>
		</Dropdown.Root>
	);
}
