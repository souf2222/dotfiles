# Model curator

Curate the model picker of Pi Roam: **hide** the models you don't want to see from any provider, and **pin favorites** to
the top of the list.

- **Preferences → Models → Model curation** (your own preferences): a sheet listing every model provider's models,
  searchable, each row with a star (favorite) and an eye (hide). **Hide all** beside a provider's name hides all its
  models at once (and **Hide all models** at the top hides every model), so you can then pick out the ones you like
  with the eye and the star; the button reads **Show all** once they are all hidden. Saved at once, per person.
- **The model picker** (`ModelPicker` of the providers plugin, replaced): a **Favorites** group comes first (each
  favorite naming its provider), hidden models are left out, the rest stay grouped by provider. The search reads the
  same rows, favorites included.
- **Change model…** in the command menu (`ModelCommands`, replaced): the same curated list.

Everything is a personal preference of yours (`soufiane.model-curator.curation`), stored by the preferences plugin; it
applies wherever you pick a model, on every device. Hiding or favoriting a model changes only your own pickers: the
provider's own Settings still lists all its models, and a session's agents keep the models their providers offer.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```

`npm run check` runs TypeScript, Biome and `pi-roam plugin check`. `npm test` runs the curation logic's tests
(`test/curation.test.ts`).
