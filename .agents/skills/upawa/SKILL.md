---
name: upawa
description: Relie les demandes de production vidéo Upawa à TickTick et Wave. Use when the user pastes a client email or request (captation live, session, spectacle, album, vidéoclip, promo, teaser, location d'équipement, opérateur caméra) and wants a soumission/estimate, or when they ask to turn a production request into TickTick tasks and a Wave estimate. Orchestrates the ticktick and wave-invoicing skills: parse the request, classify it, create the TickTick template, and — except for Upawa Sessions, which get TickTick only — create a Wave estimate in DRAFT and stop before approving/sending.
---

# Upawa — demandes de production vidéo

Skill d'orchestration. Il ne duplique pas les mécaniques des deux skills
sous-jacents : charger aussi **ticktick** (CLI, dates, templates) avant
tout, et **wave-invoicing** (Wave, prix, taxes, produits) pour les
Projets et Locations. **Les Sessions Upawa Sessions ne font jamais
l'objet d'un estimate : TickTick seulement.** Ce skill décide *quoi*
extraire, *dans quelle liste*, *à quel prix de départ* (hors Sessions),
et *s'arrête avant* toute approbation/envoi.

Business par défaut : **Les Productions Upawa** (`7735258f-6f93-429a-b869-e9436fb12ecd`), CAD.

## Déclencheurs

- Un courriel/message de client demandant une captation, une session, une
  prestation, une soumission, une location ou un OP.
- « Fais une soumission pour… », « Transforme ça en tâches », « Crée un
  estimate pour… » à partir d'une demande de production.
- Un besoin d'équipement ou d'opérateur ponctuel.

Ne jamais traiter les exemples donnés comme des cas réels : les exemples
servent à apprendre le format, pas à créer des tâches ou des soumissions.

## Étape 1 — Extraire

Parser le message et extraire, sans inventer :

| Champ | Exemples de signaux |
|---|---|
| Client | Nom de la personne, de l'artiste, de l'organisation (ex. LABE, Bravo Musique) |
| Contact | Nom, courriel, téléphone, rôle |
| Projet / événement | Spectacle, album, artiste, lieu (ex. Club Soda) |
| Date(s) de tournage | « le 13 mars », « la semaine du 11 janvier, 5 jours », « 25 février » |
| Date de sortie / diffusion | Si mentionnée |
| Livrables | Chanson complète, teaser 30 s, montage de N chansons, REEL, promo par artiste, captation complète |
| Caméras / opérateurs | « 2 cams », « 3 opérateurs » |
| Audio | « son de la board », « sonorisation indépendante », Zoom d'ambiance |
| Autres prestations | Coloration, mixage, installation, drone |
| Contraintes | « ultra simple », esthétique punk/DIY, références (ex. un travail passé) |
| Incertitude | « si tu es dispo », « on verra », « standby », date non confirmée |

- Les dates françaises relatives (« prochain », « semaine du… », sans année)
  sont ambiguës : inférer l'année depuis la date du message, puis le dire
  explicitement dans le récapitulatif. En cas de doute, demander.
- Ne pas transformer une incertitude en certitude : « si dispo » = standby,
  pas une date ferme.

## Étape 2 — Classifier

| Type | Signal | Liste TickTick | Wave |
|---|---|---|---|
| Session Upawa Sessions (artiste, pour le canal YouTube) | Session en direct avec un artiste, publication prévue | `📀Sessions` (`63652ca71046d103094e5993`) | **Aucun estimate** — TickTick seulement |
| Projet de production | Spectacle, album, vidéoclip, événement, promo, captation pour un tiers | `🎬Projets` (`60fb2c3a42119192b9b789f7`) | Estimate `DRAFT` (produit `Production`) |
| Location d'équipement | Location seule, sans tournage de production | `🎥Locations` (`60c8f3407c03111160e7d8fc`) | Estimate `DRAFT` (produit `Location`) |

En cas de doute Sessions vs Projets, demander plutôt que deviner. Une
captation « pour la promo » d'un tiers n'est pas automatiquement une Session.

## Étape 3 — Décider : créer ou demander d'abord

**Créer directement** quand tout est clair : date de tournage connue ou
explicitement absente, livrables explicites, classification évidente.
- **Session** : créer seulement les tâches TickTick, aucun appel Wave.
- **Projet / Location** : créer les tâches TickTick **et** l'estimate
  `DRAFT`, avec client identifiable et prix calculable avec la formule de
  départ (voir ci-dessous).

**Demander d'abord** quand :
- (Projet / Location) le client n'est pas trouvé dans Wave (ne jamais
  deviner un `internalId`) ;
- la date de tournage est relative/ambiguë ou le statut standby est incertain ;
- la classification est ambiguë ;
- aucun ancrage de prix ne correspond (plusieurs jours, plusieurs équipes,
  demi-journées par artiste, production complexe) ;
- le message demande quelque chose hors périmètre (drone, installation,
  prestation non vue dans les factures).

Dans le doute, une seule question ciblée, puis créer.

## Étape 4 — TickTick

Suivre les templates du skill **ticktick** (parent d'abord, puis sous-tâches
dans l'ordre, `--project` requis, dates en `--all-day` à minuit local
`America/Toronto` via `to_utc`).

- **Sessions** : titre parent = nom de l'artiste, ` - <titre de chanson>`
  si donné. **Jamais de date dans le titre.** **Pas d'estimate Wave pour
  une Session : TickTick seulement.** Sous-tâches : `Tournage`,
  `Mix`, `Montage`, `Publier sur YouTube`. Date de tournage sur la sous-tâche
  `Tournage` ; date de sortie sur `Publier sur YouTube` ; préfixe `🟡 `
  devant `Tournage` quand c'est du standby.
- **Projets** : titre parent = nom du projet. Sous-tâches : `Envoyer la
  soumission`, `Tournage`, `Montage`, `Envoyer la facture`. Date de tournage
  sur `Tournage` ; `🟡 ` quand standby.
- **Locations** : titre parent = `Location <preneur>`, équipement en
  `--content` en puces markdown. Sous-tâches : `Cueillette`, `Retour`,
  `Envoyer la facture`. Dates de cueillette/retour sur leurs sous-tâches ;
  si seulement une plage ou un jour est connu, date sur le parent (premier
  jour de la plage).

Ne jamais cocher/terminer les sous-tâches à la création : elles restent
ouvertes. Mettre le contact, le contexte et les notes esthétiques utiles
dans le `--content` du parent, pas dans l'estimate.

## Étape 5 — Wave : estimate (soumission) — Projets et Locations seulement

**Les Sessions Upawa Sessions sont exclues de cette étape** : pas
`wave_list_customers`, pas d'estimate, même si le message mentionne un prix
ou une soumission, sauf demande explicite de l'utilisateur de faire
exception.

Une demande de « soumission » = un **estimate**, jamais une facture. Suivre
le skill **wave-invoicing** pour la forme exacte de l'appel.

- Résoudre le client avec `wave_list_customers` (recherche par nom) et
  utiliser son `internalId` entier. Si introuvable : demander avant de créer.
- Produit `Production` : `productId: 4911542`,
  `incomeAccountClassicId: "123056334"`, quantité `"1"`, taxes
  `taxIds: [1280496207, 1280496806]` (TPS 5 % + TVQ 9,975 %).
  Total attendu = sous-total × 1,14975.
- `title: "Soumission"`, `subhead` court en français (ex. `ExoShop 25
  février 2027`). Laisser `estimateDate`/`dueDate` par défaut sauf date
  demandée explicitement.
- `description` : courte, à puces, en français, limitée à ce que le client
  a demandé (prestations, nombre de caméras, durée/set, montage, son
  indépendant, etc.). Ne pas ajouter d'équipement ou de prestation non
  mentionnée. Le « son de la board » / son indépendant est inclus dans le
  forfait Production : pas de ligne supplémentaire.
- Créer en `DRAFT`, puis vérifier avec `wave_get_estimate` : `status:
  "DRAFT"`, `lastSentAt: null`, sous-total × 1,14975 = total.

### Prix de départ (formule de wave-invoicing)

Quand le prix n'est pas donné, calculer un prix de départ, créer en
`DRAFT`, le présenter comme **approximatif / à valider**, et laisser
l'utilisateur le modifier. Arrondir au prix rond (multiple de 50 ou 100).

| Élément | Point de départ |
|---|---|
| Base tournage, 1 journée, 1 caméra | 1100 |
| Base post-production, 1 journée (sans tournage) | 1100 |
| Caméra additionnelle (opérateur inclus si nécessaire) | +600 |
| Montage, chanson complète ou vidéo longue | +300 |
| Montage, REEL | +110 |
| Spectacle / captation, forfait par spectacle | 600 (quantité = nombre de spectacles) |
| Coloration | +750 (500–1000 selon le nombre de vidéos/durée) |
| Tournage ponctuel sans montage (Projet) | 400 |

- Coloration : la pricer séparément seulement si demandée ou explicitement
  incluse. Mixage et son indépendant : inclus, pas de ligne séparée.
- Un teaser/promo court : compter une unité de montage (+300) sauf
  indication contraire, et le dire dans le récapitulatif.
- Exemple de décomposition : 1 journée, 2 caméras, montage de 3 chansons,
  son indépendant inclus, pas de coloration = 1100 + 600 + (3 × 300) = 2600
  de sous-total, soit 2989,35 $ taxes incluses.

## Étape 6 — Récapitulatif et arrêt

Après création, présenter :

1. Ce qui a été extrait (client, projet, dates, livrables, standby oui/non).
2. La tâche TickTick créée (liste, titre parent, sous-tâches, dates).
3. **Projet / Location seulement** : l'estimate créé (id, `DRAFT`,
   sous-total, taxes, total CAD) avec la décomposition du prix, marqué
   approximatif si calculé par la formule. Pour une **Session**, ne pas
   mentionner d'estimate : dire explicitement « Session : TickTick
   seulement, pas de soumission ».
4. Les incertitudes restantes (année inférée, teaser compté comme montage…).

**Ne jamais** appeler `wave_approve_estimate` ni partager/envoyer
l'estimate avant la confirmation explicite de l'utilisateur. L'envoi se
fait après son accord, avec son adresse d'envoi habituelle
(`facturation@upawa.com`, voir wave-invoicing).

## À ne pas faire

- Ne pas créer de tâches ou d'estimates pour les exemples d'apprentissage.
- Ne pas créer d'estimate pour une Session Upawa Sessions.
- Ne pas inventer de client, d'équipement, de prestation, de date ou de prix
  hors formule.
- Ne pas mettre de date dans le titre d'une Session, ni de footer, memo,
  `po_so_number` ou remise sur l'estimate.
- Ne pas utiliser d'autres business Wave (TELUS, Upawa Audio) sauf demande
  explicite.
- Ne pas facturer (`wave_create_invoice`) sur une simple demande de
  soumission : l'invoice vient après la prestation, sur demande.
