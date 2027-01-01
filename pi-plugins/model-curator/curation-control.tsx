// The person's model curation on the page: the preference's row (how many favorites and hidden models) opening a sheet
// of every provider's models, each with a favorite star and a hide eye. The list itself (`CurationList`) takes its rows
// and its change as props, so a component test drives it without a model provider.

import { Text } from "@earendil-works/elanor-react";
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import type { ModelInfo, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import {
	ErrorLine,
	NeurologyIcon,
	RowSheet,
	SearchField,
	useAction,
	useMessages,
	useWorkspace,
	ValueRow,
	VisibilityIcon,
	VisibilityOffIcon,
} from "@earendil-works/pi-roam/v1/web";
import type { PreferenceControlProps } from "@earendil-works/pi-roam/v1/web/preferences";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useState } from "react";
import {
	type Curation,
	hideModels,
	isFavorite,
	isHidden,
	matchesQuery,
	showModels,
	toggleFavorite,
	toggleHidden,
} from "./curation.ts";
import { messages } from "./messages.ts";
import { CurationPref, type CurationValue } from "./preference.ts";

/** The preference's row: its counts, opening the curation sheet. */
export function CurationControl({ label, description }: PreferenceControlProps) {
	const { t } = useMessages(messages);
	const [curation] = usePreference(CurationPref);
	const [open, setOpen] = useState(false);
	const favorites = total(curation, "favorites");
	const hidden = total(curation, "hidden");
	const value = favorites + hidden === 0 ? t("curateEmpty") : t("curateCounts", favorites, hidden);
	return (
		<>
			<ValueRow
				data={{ "data-mc-curate": "" }}
				description={description}
				label={label}
				onChoose={() => setOpen(true)}
				value={value}
			/>
			{open ? (
				<RowSheet
					Icon={NeurologyIcon}
					data={{ "data-mc-curation-sheet": "" }}
					line={t("curationLine")}
					onClose={() => setOpen(false)}
					title={t("curationTitle")}
				>
					{() => <CurationSheet />}
				</RowSheet>
			) : null}
		</>
	);
}

/** How many models of `list` the person curated, across every provider. */
function total(curation: Curation, list: "hidden" | "favorites"): number {
	let count = 0;
	for (const entry of Object.values(curation)) count += entry[list].length;
	return count;
}

/** The sheet's body: every model provider's models the person may use at Pi, and the preference's setter. */
function CurationSheet() {
	const { t } = useMessages(messages);
	const held = useWorkspace(PI_WORKSPACE, ["info"]);
	const workspace = held.kind === "ready" ? held.held.data.info.workspace : undefined;
	const offered = useSessionModels(workspace, "new");
	const [curation, set] = usePreference(CurationPref);
	const action = useAction();
	const change = (next: Curation) => action.run((ctx) => set(next as unknown as CurationValue, ctx));
	if (offered.kind === "loading") return <Text>{t("loadingModels")}</Text>;
	if (offered.kind !== "ready") return <Text>{t("modelsUnavailable")}</Text>;
	return (
		<>
			<CurationList curation={curation} onChange={change} rows={offered.rows} />
			<ErrorLine text={action.error} />
		</>
	);
}

/** What `CurationList` takes: the providers' rows, the person's curation, and where a change goes (none: read only). */
export type CurationListProps = {
	readonly rows: readonly ProviderRows[];
	readonly curation: Curation;
	readonly onChange?: (next: Curation) => void;
};

/** Every provider's models, searchable, each row with its favorite star and its hide eye; "Hide all" hides a whole
 * provider at once (or, at the top, every model), so the ones kept are picked out afterwards with the eye and the star. */
export function CurationList({ rows, curation, onChange }: CurationListProps) {
	const { t } = useMessages(messages);
	const [query, setQuery] = useState("");
	if (rows.every((row) => row.models.length === 0)) return <Text>{t("noModels")}</Text>;
	const shown = rows
		.map((row) => ({ row, models: row.models.filter((info) => matchesQuery(info, row.name, query)) }))
		.filter(({ models }) => models.length > 0);
	// Every model the sheet lists: all of them hidden, or not.
	const every = rows.flatMap((row) => row.models.map((info) => ({ provider: row.provider, model: info.model })));
	const allHidden = every.length > 0 && every.every(({ provider, model }) => isHidden(curation, provider, model));
	return (
		<div className="mc-sheet" data-mc-curation-list="">
			<SearchField
				autoFocus={false}
				clearLabel={t("search")}
				data={{ "data-mc-curation-search": "" }}
				onChange={setQuery}
				placeholder={t("search")}
				value={query}
			/>
			{every.length === 0 || onChange === undefined ? null : (
				<div className="mc-all">
					<button
						aria-label={allHidden ? t("showAllModels") : t("hideAllModels")}
						className="mc-link"
						data-mc-hide-all-models=""
						onClick={() => onChange(allHidden ? showAll(curation, rows) : hideAll(curation, rows))}
						type="button"
					>
						{allHidden ? t("showAllModels") : t("hideAllModels")}
					</button>
				</div>
			)}
			{shown.length === 0 ? <Text>{t("noneFound")}</Text> : null}
			{shown.map(({ row, models }) => {
				const ids = models.map((info) => info.model);
				const hidden = ids.length > 0 && ids.every((id) => isHidden(curation, row.provider, id));
				return (
					<section className="mc-group" data-mc-provider-row={row.provider} key={row.provider}>
						<div className="mc-group-head">
							<h4 className="mc-group-title">{row.name}</h4>
							<button
								aria-label={hidden ? t("showAllOf", row.name) : t("hideAllOf", row.name)}
								className="mc-link"
								data-mc-hide-all={row.provider}
								disabled={onChange === undefined}
								onClick={() =>
									onChange?.(
										hidden
											? showModels(curation, row.provider, ids)
											: hideModels(curation, row.provider, ids),
									)
								}
								type="button"
							>
								{hidden ? t("showAll") : t("hideAll")}
							</button>
						</div>
						<ul className="mc-list">
							{models.map((info) => (
								<CurationRow
									curation={curation}
									info={info}
									key={info.model}
									onChange={onChange}
									provider={row.provider}
								/>
							))}
						</ul>
					</section>
				);
			})}
		</div>
	);
}

/** `curation` with every model of `rows` hidden (their favorites among them leave favorites too). */
function hideAll(curation: Curation, rows: readonly ProviderRows[]): Curation {
	let next = curation;
	for (const row of rows)
		next = hideModels(
			next,
			row.provider,
			row.models.map((info) => info.model),
		);
	return next;
}

/** `curation` with every model of `rows` shown again (favorites stay). */
function showAll(curation: Curation, rows: readonly ProviderRows[]): Curation {
	let next = curation;
	for (const row of rows)
		next = showModels(
			next,
			row.provider,
			row.models.map((info) => info.model),
		);
	return next;
}

/** One model's row in the curation list: its name and id, a star (favorite) and an eye (hide). */
function CurationRow({
	provider,
	info,
	curation,
	onChange,
}: {
	readonly provider: string;
	readonly info: ModelInfo;
	readonly curation: Curation;
	readonly onChange?: (next: Curation) => void;
}) {
	const { t } = useMessages(messages);
	const hidden = isHidden(curation, provider, info.model);
	const favorite = isFavorite(curation, provider, info.model);
	return (
		<li className="mc-row" data-mc-hidden={hidden ? "true" : undefined} data-mc-model={info.model}>
			<span className="mc-name" title={info.model}>
				{info.name}
			</span>
			<span className="mc-id">{info.model}</span>
			<button
				aria-label={favorite ? t("unfavorite", info.name) : t("favorite", info.name)}
				aria-pressed={favorite}
				className="mc-icon"
				data-mc-favorite=""
				disabled={onChange === undefined}
				onClick={() => onChange?.(toggleFavorite(curation, provider, info.model))}
				type="button"
			>
				<span aria-hidden="true" className={favorite ? "mc-star-on" : "mc-star-off"}>
					{favorite ? "★" : "☆"}
				</span>
			</button>
			<button
				aria-label={hidden ? t("unhide", info.name) : t("hide", info.name)}
				aria-pressed={hidden}
				className="mc-icon"
				data-mc-hide=""
				disabled={onChange === undefined}
				onClick={() => onChange?.(toggleHidden(curation, provider, info.model))}
				type="button"
			>
				{hidden ? <VisibilityOffIcon /> : <VisibilityIcon />}
			</button>
		</li>
	);
}
