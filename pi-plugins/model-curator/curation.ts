// Pure curation logic for hiding models and pinning favorites in the model picker.
/** One provider's curation: the model ids hidden from its list and the ids pinned as favorites. */
export type ProviderCuration = { readonly hidden: readonly string[]; readonly favorites: readonly string[] };

/** A person's curation, by provider id. A missing entry means nothing is hidden and nothing is favorite. */
export type Curation = Readonly<Record<string, ProviderCuration>>;

export const EMPTY_CURATION: Curation = {};

/** Whether the model is hidden for its provider. */
export function isHidden(curation: Curation, provider: string, model: string): boolean {
	return curation[provider]?.hidden.includes(model) ?? false;
}

/** Whether the model is pinned as a favorite for its provider. */
export function isFavorite(curation: Curation, provider: string, model: string): boolean {
	return curation[provider]?.favorites.includes(model) ?? false;
}

/** Hide the model, or unhide it if it is already hidden; hiding also unfavorites it. */
export function toggleHidden(curation: Curation, provider: string, model: string): Curation {
	const entry = curation[provider] ?? { hidden: [], favorites: [] };
	const hidden = entry.hidden.includes(model) ? entry.hidden.filter((id) => id !== model) : [...entry.hidden, model];
	const favorites = entry.hidden.includes(model) ? entry.favorites : entry.favorites.filter((id) => id !== model);
	return withEntry(curation, provider, { hidden, favorites });
}

/** Favorite the model, or unfavorite it if it is already a favorite; favoriting also unhides it. */
export function toggleFavorite(curation: Curation, provider: string, model: string): Curation {
	const entry = curation[provider] ?? { hidden: [], favorites: [] };
	const favorites = entry.favorites.includes(model)
		? entry.favorites.filter((id) => id !== model)
		: [...entry.favorites, model];
	const hidden = entry.favorites.includes(model) ? entry.hidden : entry.hidden.filter((id) => id !== model);
	return withEntry(curation, provider, { hidden, favorites });
}

/** Hide every one of `models` for the provider; each also leaves its favorites. One curation, as `toggleHidden` makes. */
export function hideModels(curation: Curation, provider: string, models: readonly string[]): Curation {
	if (models.length === 0) return curation;
	const entry = curation[provider] ?? { hidden: [], favorites: [] };
	const ids = new Set(models);
	const hidden = [...entry.hidden, ...models.filter((id) => !entry.hidden.includes(id))];
	const favorites = entry.favorites.filter((id) => !ids.has(id));
	return withEntry(curation, provider, { hidden, favorites });
}

/** Show every one of `models` for the provider again (its favorites stay as they are). One curation, as `toggleHidden` makes. */
export function showModels(curation: Curation, provider: string, models: readonly string[]): Curation {
	if (models.length === 0) return curation;
	const entry = curation[provider];
	if (entry === undefined) return curation;
	const ids = new Set(models);
	const hidden = entry.hidden.filter((id) => !ids.has(id));
	return withEntry(curation, provider, { hidden, favorites: entry.favorites });
}

/** Replace (or drop, when both lists are empty) one provider's entry, without mutating the input. */
function withEntry(curation: Curation, provider: string, entry: ProviderCuration): Curation {
	if (entry.hidden.length === 0 && entry.favorites.length === 0) {
		const next: Record<string, ProviderCuration> = { ...curation };
		delete next[provider];
		return next;
	}
	return { ...curation, [provider]: entry };
}

/** How many models are hidden and favorited for a provider. */
export type CuratedCounts = { readonly hidden: number; readonly favorites: number };

/** The hidden/favorite counts for a provider (0 and 0 when it has no entry). */
export function countsOf(curation: Curation, provider: string): CuratedCounts {
	const entry = curation[provider];
	return { hidden: entry?.hidden.length ?? 0, favorites: entry?.favorites.length ?? 0 };
}

/** What curation needs of one model: its id (as the provider's rows name it) and its shown name. */
export type ModelLike = { readonly model: string; readonly name: string };

/** What curation needs of one model provider's row (structural typing: a richer row passes). */
export type ProviderRowLike<M extends ModelLike = ModelLike> = {
	readonly provider: string;
	readonly name: string;
	readonly providerName: string;
	readonly models: readonly M[];
};

/** One favorite as the picker lists it under "Favorites": its provider's labels and the model itself. */
export type FavoriteLike<M extends ModelLike = ModelLike> = {
	readonly provider: string;
	readonly providerLabel: string;
	readonly providerName: string;
	readonly model: M;
};

/** The provider rows to show in the provider groups: hidden models dropped, and favorites dropped too (they are listed under Favorites instead). */
export function curateRows<R extends ProviderRowLike>(rows: readonly R[], curation: Curation): R[] {
	const result: R[] = [];
	for (const row of rows) {
		const kept = row.models.filter(
			(m) => !isHidden(curation, row.provider, m.model) && !isFavorite(curation, row.provider, m.model),
		);
		if (kept.length === 0) continue;
		result.push(kept.length === row.models.length ? row : { ...row, models: kept });
	}
	return result;
}

/** Every favorite (that is not hidden), across all providers: in rows order, then each row's models order. */
export function favoriteModels<R extends ProviderRowLike>(
	rows: readonly R[],
	curation: Curation,
): FavoriteLike<R["models"][number]>[] {
	const result: FavoriteLike<R["models"][number]>[] = [];
	for (const row of rows) {
		for (const model of row.models) {
			if (isFavorite(curation, row.provider, model.model) && !isHidden(curation, row.provider, model.model)) {
				result.push({ provider: row.provider, providerLabel: row.name, providerName: row.providerName, model });
			}
		}
	}
	return result;
}

/** Fold text for searching: lowercase, strip accents, and keep only a-z and 0-9. */
function fold(text: string): string {
	return text
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9]/g, "");
}

/** Whether every character of word appears in order inside text. */
function isSubsequence(word: string, text: string): boolean {
	let index = 0;
	for (const char of text) {
		if (char === word[index]) index += 1;
		if (index === word.length) return true;
	}
	return index === word.length;
}

/** The picker's search: does the model match the typed query? */
export function matchesQuery(info: ModelLike, providerLabel: string, query: string): boolean {
	const texts = [fold(info.name), fold(info.model), fold(providerLabel)];
	const words = query
		.split(/[\s/]+/)
		.map(fold)
		.filter((word) => word.length > 0);
	return words.every((word) => texts.some((text) => text.includes(word) || isSubsequence(word, text)));
}
