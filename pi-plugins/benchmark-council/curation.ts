// The model curator's curation (`soufiane.model-curator.curation`, that plugin's personal preference) and what the
// dropdown shows of the models under it: favorites in a group of their own at the top, hidden models left out, the
// rest grouped by provider — the same list the curated model picker (soufiane.model-curator) shows. Pure but for the
// preference declaration; tested in test/curation.test.ts.

import { arr, map, obj, type Preference, str } from "@earendil-works/pi-roam/v1";
import type { ModelInfo, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { matchesQuery } from "./models.ts";

/** One provider's curation: the model ids hidden from its lists and the ids pinned as favorites. */
export type ProviderCuration = { hidden: string[]; favorites: string[] };

/** A person's curation, by provider id. A missing entry hides nothing and favorites nothing. */
export type CurationValue = { [provider: string]: ProviderCuration };

/**
 * The model curator's preference, read as that plugin declares it (its key, version and schema: per provider id, the
 * hidden model ids and the favorites). Where that plugin is off (no declaration registered) the value read is its
 * default, `{}`: nothing hidden, nothing a favorite.
 */
export const ModelCuration: Preference<CurationValue> = {
	name: "soufiane.model-curator.curation",
	version: 1,
	schema: map(obj({ hidden: arr(str()), favorites: arr(str()) })),
	default: {},
};

/** Whether `model` is hidden for `provider` in `curation`. */
export function isHidden(curation: CurationValue, provider: string, model: string): boolean {
	return curation[provider]?.hidden.includes(model) ?? false;
}

/** Whether `model` is a favorite for `provider` in `curation`. */
export function isFavorite(curation: CurationValue, provider: string, model: string): boolean {
	return curation[provider]?.favorites.includes(model) ?? false;
}

/**
 * Favorites `model` for `provider`, or unfavorites it: one new curation, favoriting unhiding it as the curator's
 * picker does. An entry left empty goes, as the curator keeps it.
 */
export function toggleFavorite(curation: CurationValue, provider: string, model: string): CurationValue {
	const entry = curation[provider] ?? { hidden: [], favorites: [] };
	const favorite = entry.favorites.includes(model);
	const favorites = favorite ? entry.favorites.filter((id) => id !== model) : [...entry.favorites, model];
	const hidden = favorite ? entry.hidden : entry.hidden.filter((id) => id !== model);
	const next: CurationValue = { ...curation };
	if (hidden.length === 0 && favorites.length === 0) delete next[provider];
	else next[provider] = { hidden, favorites };
	return next;
}

/** One model the judge picker lists: its provider's id and name as people know it there, and the model itself. */
export type ListedModel = {
	readonly provider: string;
	readonly providerLabel: string;
	readonly info: ModelInfo;
};

/** What the judge picker lists of the models: favorites first, then the providers' groups. */
export type Listed = {
	/** Favorites not hidden, in rows order, then each row's models order. */
	readonly favorites: readonly ListedModel[];
	/** Provider groups: hidden models left out, and favorites too (they are listed under Favorites instead). */
	readonly groups: readonly ProviderRows[];
};

/**
 * What `rows` lists under `curation`: a hidden model never, a favorite under Favorites alone, the rest under its
 * provider. With a `query` typed, only models whose name, id or provider match it, and a provider left with none
 * drops out.
 */
export function listed(rows: readonly ProviderRows[], curation: CurationValue, query: string): Listed {
	const matches = (info: ModelInfo, providerLabel: string): boolean =>
		query.trim() === "" || matchesQuery(info, providerLabel, query);
	const favorites: ListedModel[] = [];
	const groups: ProviderRows[] = [];
	for (const row of rows) {
		const kept: ModelInfo[] = [];
		for (const info of row.models) {
			if (isHidden(curation, row.provider, info.model)) continue;
			if (isFavorite(curation, row.provider, info.model)) {
				if (matches(info, row.name)) favorites.push({ provider: row.provider, providerLabel: row.name, info });
			} else if (matches(info, row.name)) {
				kept.push(info);
			}
		}
		if (kept.length > 0) groups.push({ ...row, models: kept });
	}
	return { favorites, groups };
}
