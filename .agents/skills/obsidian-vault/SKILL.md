---
name: obsidian-vault
description: Soufiane's Obsidian vault (Filmmaking & life vault, French, Johnny-Decimal structure, Obsidian Bases). Use when creating, editing, moving, or organising notes in the vault at ~/Library/Mobile Documents/iCloud~md~obsidian/Documents/vault, or when asked about projects, recipes, journal, equipment inventory, music/lyrics, or references.
---

# Obsidian Vault — Soufiane's conventions

Vault root: `/Users/soufiane/Library/Mobile Documents/iCloud~md~obsidian/Documents/vault`

French-speaking filmmaker / video producer (upawa / Les productions upawa), also a musician. Note content is written in **French** (often with English technical terms). Write new notes in French unless the source material is English.

## Folder map (Johnny-Decimal)

| Folder | Purpose |
|---|---|
| `00_Inbox/` | Capture only. Everything lands here first, then gets triaged. |
| `10_Projets/` | Active + finished projects (client work: souldia, nuance, umr, sara-dufour…). Sub-folder per project once it has >2 notes. |
| `20_Creation/` | Creative output: `music/` (song sketches, lyrics, mixing). |
| `30_References/` | Evergreen knowledge: `code/`, `machines/` (unraid, docker, macOS, linux), `production/`, `studio/`. Indexed by `references.md`. |
| `40_Vie/` | Life: `journal/` (dated + theme notes), `recettes/`, `soin/`, `maison/`, `voyage/`. |
| `50_Admin/` | `inventaire/` (equipment DB), `comptabilité/`. |
| `_files/` | Loose attachments (screenshots, images). |
| `homepage.md` | Dashboard at root; links to hub notes and embeds Bases. |

Hub notes (`projets.md`, `journal.md`, `Lyrics.md`, `inventaire.md`, `references.md`, `music.md`, `recette.md`…) carry `status: hub` or just embed their `.base` table and list theme links.

## Database layer: Obsidian Bases (not Dataview)

The vault uses **native Obsidian Bases** (`.base` YAML files) as the query layer. Dataview is installed but essentially unused — do not add Dataview queries.

Pattern: a hub note embeds `![[xxx.base]]`; the base filters by folder + `type` property and groups/sorts. Bases with `newItemFolder`/`newItemTemplate` let the **+** button create templated notes.

Existing bases: `10_Projets/projets-actifs-termines.base` (views: "Actifs & terminés", "Actifs" limit 5 — embedded by `projets.md` and `homepage.md`), `00_Inbox/inbox.base` (untriaged notes), `40_Vie/journal/journal.base`, `40_Vie/recettes/recettes.base`, `50_Admin/inventaire/inventaire.base`, `20_Creation/music/lyrics.base`.

When adding a new collection of similar notes, follow this pattern: create a `.base` filtered on folder + type, a hub note that embeds it, and a `_template-*.md` if the type has structured properties.

## Frontmatter conventions

Properties actually in use (YAML frontmatter, first lines of the file):

- `type:` — machine type for Bases: `equipment`, `lyrics`, `recette`, `journal`, `hub`. Set it when a note belongs to a Base-driven collection.
- `status:` — projects only. Vocabulary: `actif`, `done`, `archive`, `hub` (normalised 2026-12; `cancelled`/`termine` are gone). Set `archive` + add the link to `projets-archives.md` when closing out old work.
- `category:` — free text, French or English depending on collection. Equipment categories: Éclairage, Câble, Objectif, Caméra, Audio, Power, Stockage, Diffusion, Supports & Rig Components, Trépied & Stabilisateur, Moniteur, Informatique, Bag, Misc. Recipes: Plats & soupes, Pains & pizzas, Snacks & boissons, Doux.
- `rating:` — recipes, emoji stars: `⭐️⭐️⭐️⭐️` (1–5).
- Equipment only: `qty:` (int), `price:` (decimal), `purchase-date:` (`YYYY-MM-DD`), `serial:` (quoted string).

Templates live next to their folder: `40_Vie/_template-journal.md`, `40_Vie/_template-recette.md`, `50_Admin/_template-equipement.md`. Copy the template's frontmatter when creating notes of that type by hand.

## Note structure

<!-- TODO: general note structure — add more conventions here as needed. -->

- One `# H1` title matching the note's subject, then content. Short notes are fine (retinol, via-rail).
- Wikilinks `[[note]]` or `[[note|display]]` everywhere; in tables escape the pipe: `[[projets\|Projets]]`.
- Projects: script drafts use fenced ` ```fountain ` blocks (obsidian-fountain plugin). Session/episode notes (umr) use in/out timecode lists. Needs/checklists use `- [ ]` / `- [x]`.
- Journal: dated files named `YYYY-MM-DD.md`; theme notes named after the subject (`jade.md`, `premier-spectacle.md`), linked from `journal.md` under `## Themes`.

### Recipes

<!-- TODO: recipe structure — add more conventions here as needed. -->

- `## Ingrédients` as a **checkbox list** — one `- [ ] ingredient — quantity` line per ingredient (user preference, added 2026-12; the template `40_Vie/_template-recette.md` encodes this). Then `## Préparation` as numbered steps. Footnotes `[^1]` allowed. Older recipes may use an ingredient table — convert to checkboxes only if asked.
- **Concise steps**: one line per step, bold label + em dash (`1. **Cuisson** — Incisions; 464 °F + récipient d'eau; 22 min.`). No sub-bullets, no extra prose.
- **Temperatures in °F only** — convert °C to °F (e.g. 240 °C → 464 °F); don't show °C alongside.
- Video-sourced recipes (TikTok etc.): add `source: <url>` to frontmatter. If the description only lists ingredients, get the steps from the video's subtitles (`subtitleInfos` webvtt tracks in the page JSON; prefer the French track).

## Filenames

Observed mix (be careful when renaming — see pitfalls): kebab-case (`sara-dufour-dolbeau.md`), snake_case (`souldia_lavoix.md`, `pizza_dough.md`), and occasional spaces/accents. For **new** notes prefer kebab-case, lowercase, no accents, French words. Equipment notes use the full commercial product name as the filename (e.g. `Canon EOS C80 Cinema Camera (RF Lens Mount).md`) — do not rename those; they mirror purchase records and duplicates get ` 2`/` 3` suffixes.

## Rules for agents editing this vault

1. New unsorted capture → `00_Inbox/`. Never edit inside `00_Inbox` notes' meaning; only help triage them out.
2. New project note → `10_Projets/` (sub-folder if the project already has one, e.g. `souldia/`, `umr/`, `nuance/`, `sara-dufour/`). Add `status: actif`.
3. New equipment → `50_Admin/inventaire/` with the full `_template-equipement.md` frontmatter (`type: equipment`, category, qty, price…). One note per physical item; use `qty` for multiples, not duplicate notes.
4. New recipe → `40_Vie/recettes/` with `type: recette`, `category`, `rating`; use the checkbox ingredient format from `_template-recette.md` and the recipe structure above (French unless the source is English, °F, concise steps).
5. New journal entry → `40_Vie/journal/YYYY-MM-DD.md` with `type: journal`.
6. New song lyric → `20_Creation/music/` with `type: lyrics`.
7. Reference/how-to knowledge → the matching `30_References/...` subfolder; add a link in `30_References/references.md` if it's a major topic.
8. Never rename or move a file without grepping for its wikilinks first, and update `homepage.md` / hub notes when adding or removing a hub.
9. Filenames with spaces, parentheses, quotes, and accented characters are common — always quote paths in shell commands.
10. Do not commit or sync anything externally; the vault is private (iCloud-synced, contains financial CSVs, vouchers, serials, a `warez.md`). Never paste vault contents into web tools.

## Pitfalls

- **iCloud + Unicode**: filenames may be stored NFD (decomposed accents). `Évelyne.md` exists but a NFC search for "Évelyne" can miss it. Use glob/find with `-i` or list the directory instead of assuming exact byte matches.
- Some files hit `Resource deadlock avoided` on bulk grep (iCloud evictions); retry or read individual files.
- Project Bases were consolidated (2026-12): only `10_Projets/projets-actifs-termines.base` remains (views: "Actifs & terminés", "Actifs" limit 5); the homepage embeds it. `00_Inbox/inbox.base` + `inbox.md` hub list untriaged notes.
- `projets-archives.md` is a manual link list, not a Base; archived projects are linked there by hand.
- Pre-existing dead links in reference notes (`[[trees]]`, `[[Scripts]]`, `[[Dataview]]`) — leave unless asked.
- Plugins in use: obsidian-fountain, obsidian-smart-typography, copilot, advanced-uri, mermaid-tools, table-editor, dataview (legacy, unused), Bases (core). Financial CSVs live in `50_Admin/comptabilité/_source/`.