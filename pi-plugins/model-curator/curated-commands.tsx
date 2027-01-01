// The model commands (the command menu's "Change model…" and "Thinking level…"), curated: the token `ModelCommands` of
// the providers plugin, replaced by this one. It handles the same commands (their ids the providers plugin declared) in
// the holder's command scope: "Change model…" opens a page of the curated models (favorites first, hidden left out),
// "Thinking level…" the providers plugin's own `ThinkingChoices`. `CuratedModelCommands` reads the preference;
// `CuratedChoices` takes the curation as a prop, so a component test drives it without a preference.

import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import type { ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { CheckIcon, type Command, type CommandResult, useCommand, useComponent } from "@earendil-works/pi-roam/v1/web";
import { CommandGroup, CommandItem, useCommandMenuQuery } from "@earendil-works/pi-roam/v1/web/commands";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ModelCommandsProps, ThinkingChoices } from "@earendil-works/pi-roam/v1/web/providers";
import { useMemo } from "react";
import { DEFAULT_LEVEL, type Listed, listOf } from "./curated-picker.tsx";
import { type Curation, matchesQuery } from "./curation.ts";
import { messages } from "./messages.ts";
import { CurationPref } from "./preference.ts";

/** The providers plugin's Change model… command: its id, as the command menu knows it. */
const CHANGE_MODEL: Command = { id: "pi.providers.change-model", title: messages.message("chooseModel") };
/** The providers plugin's Thinking level… command: its id, as the command menu knows it. */
const THINKING_LEVEL: Command = { id: "pi.providers.thinking-level", title: messages.message("thinkingLevel") };

/** The commands behind the `ModelCommands` token: the provider's, over the person's curation. */
export function CuratedModelCommands({ models, value, onChange }: ModelCommandsProps) {
	const [curation] = usePreference(CurationPref);
	return <CuratedCommandsView curation={curation} models={models} onChange={onChange} value={value} />;
}

/** What `CuratedCommandsView` takes: the token's props, and the curation to apply. */
export type CuratedCommandsViewProps = ModelCommandsProps & { readonly curation: Curation };

/** The handlers of a holder's choice, as the providers plugin's `ModelCommands` registers them. */
export function CuratedCommandsView({ models, value, onChange, curation }: CuratedCommandsViewProps) {
	const Thinking = useComponent(ThinkingChoices);
	useCommand(CHANGE_MODEL, () => ({
		page: <CuratedChoices curation={curation} models={models ?? []} onPick={onChange} value={value} />,
	}));
	useCommand(
		THINKING_LEVEL,
		Thinking === undefined
			? undefined
			: () => ({
					page: <Thinking models={models} onPick={onChange} value={value} />,
				}),
	);
	return null;
}

/** What `CuratedChoices` takes: the providers' rows, the choice to check, the curation, and what a pick does. */
export type CuratedChoicesProps = {
	readonly models: readonly ProviderRows[];
	readonly value: ModelChoice | null;
	readonly onPick: (choice: ModelChoice) => CommandResult;
	readonly curation: Curation;
};

/** The models as a command menu page's choices: Favorites, then the providers, ranked by the query while searching. */
export function CuratedChoices({ models, value, onPick, curation }: CuratedChoicesProps) {
	const query = useCommandMenuQuery();
	const listed = useMemo(() => listOf(models, curation), [models, curation]);
	const found = useMemo(
		() =>
			query.trim() === ""
				? undefined
				: listed.all.filter((item) => matchesQuery(item.info, item.providerLabel, query)),
		[listed, query],
	);
	const item = (each: Listed, hint?: string) => {
		const chosen = value !== null && value.provider === each.provider && value.model === each.info.model;
		return (
			<CommandItem
				hint={hint}
				icon={chosen ? CheckIcon : undefined}
				key={each.key}
				onPick={() => {
					if (chosen) return;
					return onPick({
						provider: each.provider,
						model: each.info.model,
						thinking: value?.thinking ?? DEFAULT_LEVEL,
					});
				}}
				title={each.info.name}
			/>
		);
	};
	if (found !== undefined)
		return (
			<CommandGroup title={messages.message(found.length === 0 ? "noneFound" : "modelsTitle")}>
				{found.map((each) => item(each, each.providerLabel))}
			</CommandGroup>
		);
	if (listed.all.length === 0) return <CommandGroup title={messages.message("noModels")}>{null}</CommandGroup>;
	return (
		<>
			{listed.favorites.length === 0 ? null : (
				<CommandGroup title={messages.message("favorites")}>
					{listed.favorites.map((each) => item(each, each.providerLabel))}
				</CommandGroup>
			)}
			{listed.groups.map((row) => (
				<CommandGroup key={row.provider} title={messages.message("providerText", row.name)}>
					{row.models.map((info) =>
						item({
							key: `${row.provider}\n${info.model}`,
							provider: row.provider,
							providerLabel: row.name,
							info,
							favorite: false,
						}),
					)}
				</CommandGroup>
			))}
		</>
	);
}
