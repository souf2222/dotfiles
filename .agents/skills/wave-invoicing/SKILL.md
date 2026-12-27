---
name: wave-invoicing
description: Créer, modifier ou envoyer des factures et des soumissions (estimates) Wave pour Les Productions Upawa — factures de production, location d'équipement, opérateur caméra (OP) et soumissions de captation live. Use when the user asks to invoice, bill, create an estimate/soumission, or send a facture in Wave (invoice, facturer, estimate, soumission, client, production, location, caméra).
---

# Facturation Upawa (Wave)

Workspace par défaut : **Les Productions Upawa** (`7735258f-6f93-429a-b869-e9436fb12ecd`), devise **CAD**. Ne pas utiliser les autres business (TELUS, Upawa Audio) sauf demande explicite.

Règles générales, observées sur les 30 dernières factures :

- Résoudre le client avec `wave_list_customers` (search par nom) et utiliser son `internalId` entier. Ne jamais deviner un id.
- Toujours appliquer les deux taxes sur chaque ligne : **TPS** (`1280496207`, 5 %) et **TVQ** (`1280496806`, 9,975 %). Total attendu = sous-total × 1,14975. Vérifier après création avec `wave_get_invoice`.
- Laisser les champs de présentation par défaut (label `Facture`, colonnes Product / Quantity / Price / Amount, footer et memo vides, `po_so_number` vide, pas de remise) sauf indication contraire. Les réglages du workspace donnent 30 jours de paiement par défaut.
- Créer en `status: "draft"` d'abord, présenter le récapitulatif, et n'approuver (`wave_approve_invoice`) ni envoyer (`wave_send_invoice`) qu'après confirmation de l'utilisateur. Ne jamais envoyer sans accord explicite.

## Produits utilisés

| Produit | `productId` | Compte de revenu (`incomeAccountId`) | Usage |
| --- | --- | --- | --- |
| Production | `4911542` | Services (`123056334`) | Prestations de production |
| Location | `60785216` | Location (`698414608`) | Location d'équipement |
| OP | `16376732` | Services (`123056334`) | Opérateur caméra |

## Valeurs déjà résolues (ne pas relister par défaut)

Utiliser ces valeurs connues avant d'appeler `wave_list_customers`, `wave_list_products` ou `wave_list_sales_taxes`. Relister seulement si un appel échoue, si le client/produit/taxe est nouveau, ou si l'utilisateur demande une vérification.

| Valeur | Identifiant |
| --- | --- |
| Business Les Productions Upawa | `7735258f-6f93-429a-b869-e9436fb12ecd` |
| TPS | `1280496207`, 5 % |
| TVQ | `1280496806`, 9,975 % |
| Taxes sur une ligne | `taxIds: [1280496207, 1280496806]` |
| Production (estimate) | `productId: 4911542`, `incomeAccountClassicId: "123056334"` |

### Produits les plus utilisés (50 dernières factures, tri `-invoice_date`)

| Produit | `productId` | Compte de revenu | Lignes | Factures |
| --- | --- | --- | --- | --- |
| Production | `4911542` | Services (`123056334`) | 13 | 13 |
| Location | `60785216` | Location (`698414608`) | 7 | 6 |
| OP | `16376732` | Services (`123056334`) | 1 | 1 |
| Depense | `14732735` | Services (`123056334`) | 1 | 1 |

## Prix approximatif (formule de départ)

Quand le prix n'est pas donné dans la demande, ne pas bloquer : calculer un prix de départ avec la formule ci-dessous, créer la soumission en `DRAFT`, la présenter comme **approximatif / à valider**, et laisser l'utilisateur le modifier. Ne jamais approuver ni envoyer avant sa confirmation.

Formule déduite des 100 dernières factures (tri `-invoice_date`, business Les Productions Upawa), **52 factures Mobilité exclues** (produit `Mobilité`, `131762555`), 48 restantes. Les prix sont des sous-totaux avant taxes (TPS 5 % + TVQ 9,975 % : total = sous-total × 1,14975). Ce n'est pas une régression : les descriptions ne précisent pas toujours le nombre de caméras, d'opérateurs ou la durée, et plusieurs forfaits sont des prix ronds. Les ancrages sont donc des plages, pas des tarifs exacts.

| Élément | Plage observée | Point de départ |
| --- | --- | --- |
| Base tournage, 1 journée, 1 caméra (tournage seul, dévissage ou coloration simple) | 900–1000 observés (factures 674 : 900 ; 721, 639 : 1000), base imposée 1100 | 1100 |
| Base post-production, 1 journée (sans tournage) | base imposée 1100 par jour de post-production | 1100 |
| Coloration | 500–1000 (selon le nombre de vidéos et la durée) | 750 |
| Caméra additionnelle (au-delà de la 1re, opérateur inclus si nécessaire) | +500 à +750 (facture 636 : 4 caméras, 1 journée, montage 3 chansons = 3600 ; facture 638 : 6 caméras, 3 opérateurs, 1 journée = 5200) | +600 |
| Montage, chanson complète ou vidéo longue | +250 à +350 (facture 650, post-production : 4 chansons + coloration = 1269,84 ; facture 611 : 5 montages = 2200) | +300 |
| Montage, REEL | +100 à +125 (factures 730 et 722 : 7 REEL = 750) | +110 |
| Spectacle / captation, forfait par spectacle | 600 (facture 712 : 6 spectacles à 600, quantité 6) | 600 |
| Live session / tournage ponctuel sans montage | 300–700 (factures 657 : 300, 656 : 400, 655 : 700) | 400 |
| Post-production sans tournage, tarif à l'unité (montage) | 300–440 par montage (factures 664 : 1600, 650 : 1269,84, 611 : 2200) | 350 |
| Location, caméra par jour | 75–125 (factures 729 : 125, 736 : 100, 640 : 125 × 3) | 100 |
| OP (opérateur caméra) | 350 (facture 736) | 350 |
| Dépense (produit `Depense`, ligne séparée, jamais dans Production) | 250–300, médiane 270 (6 lignes) | 250 |

Règles d'application :

- Coloration : pricer séparément, 500 à 1000 $ (point de départ 750), quand elle est demandée ou incluse explicitement dans la prestation. Ne pas l'ajouter si le client ne l'a pas demandée.
- Mixage audio et son indépendant n'ont pas de ligne séparée dans les factures analysées : ils sont inclus dans les forfaits Production ci-dessus. Ne pas les ajouter comme ligne supplémentaire sauf demande explicite.
- Post-production : utiliser soit le tarif à la journée (base 1100), soit le tarif à l'unité par montage, jamais les deux pour le même travail.
- Un seul produit `Production` par ligne, quantité 1, sauf forfait par spectacle (`quantity` = nombre de spectacles, prix unitaire 600).
- Arrondir le résultat au prix rond (multiple de 50 ou 100) et le présenter avec sa décomposition (base + caméras + montage), pour que l'utilisateur puisse le modifier.
- Si aucun ancrage ne correspond (installation, drone, plusieurs jours avec plusieurs équipes, production complexe comme la facture 663 : 15100 pour 14 épisodes de 15 min), demander le prix avant de créer plutôt que d'extrapoler.

Exemple travaillé (captation live simple) : 1 journée, 2 caméras, montage de 3 chansons, son indépendant inclus, pas de coloration demandée = 1100 + 600 + (3 × 300) = **2600** de sous-total, soit 2989,35 $ taxes incluses.

## Estimates / soumissions

- Créer avec `wave_create_estimate` : la soumission est créée en `DRAFT`.
- Champs d'une ligne : `productId` (entier), `name`, `description`, `unitPrice` (chaîne décimale, ex. `"3000"`), `quantity` (chaîne, défaut `"1"`), `incomeAccountClassicId` (chaîne), `taxIds: [1280496207, 1280496806]`.
- Pour un client francophone, utiliser `title: "Soumission"` et un `subhead` court en français (ex. `ExoShop 25 février 2027`). Laisser `estimateDate`/`dueDate` par défaut (aujourd'hui et +30 jours) sauf date demandée explicitement.
- `description` : courte et à puces, en français, limitée à ce que le client a demandé (prestations, nombre de caméras, durée/set, montage, son indépendant, etc.). Ne pas ajouter d'équipement ou de prestation non mentionnée.
- Après création, vérifier avec `wave_get_estimate` : `status: "DRAFT"`, `lastSentAt: null`, sous-total × 1,14975 = total. Ne pas appeler `wave_approve_estimate` ni partager/envoyer avant la confirmation explicite de l'utilisateur.

## Factures de production / location / OP

- `dueDate` = date de facture + 30 jours (défaut du workspace).
- `subhead` : court nom du projet ou du contexte, en français (ex. `Rick Pagano - Novembre 2026`, `Festivent + SAT`, `PLQ`).
- Une ligne par prestation, le plus souvent quantité 1, prix rond (750, 1000, 2000, 600 × 6…).
- `description` détaillée, en français, format à puces :
  - d'abord les prestations : `- Tournage (2 jours)`, `- Montage`, `- Mixage audio`, `- Coloration`, etc.
  - ligne vide, puis les sections d'équipement : `Caméra:`, `Équipements video:`, `Équipements audio:`, `Éclairage:`, avec des lignes `- Canon EOS C80`, `- Sigma 35mm f/1.4`, `- 2 x SD card 128Go`, etc.
- Une facture peut combiner OP + Location (ex. facture 736 : OP 350 + Location 100, subhead `Défilé Oh lala`).

### Templates de descriptions

Production (détaillé) :

```
- Tournage (<contexte, ex. 2 jours>)
- Montage (<ex. 3 chansons, 4 vidéos, 8 REEL>)
- Mixage audio
- Coloration

Caméra:
- <caméra>
- <enregistreur / moniteur>
- <objectifs>
- <micro>
- <cartes / SSD>
- <trébuchet / pied>

Équipements audio:
- <micro / pied / câble>

Éclairage:
- <luminaire>
- <support>
```

Production (simple / captation live) :

```
- Tournage (<contexte>)
- Montage (<détail>)
- Coloration
```

Location :

```
- <équipement loué>
- <accessoire>
```

OP :

```
Opérateur caméra
```

Depense :

```
Frais de déplacement
```

Retirer une ligne ou une section si la prestation, l'équipement ou l'accessoire n'a pas été demandé / fourni.


## Paiements

Enregistrer avec `wave_record_invoice_payment` : un seul paiement pour le montant total de la facture, méthode `unspecified`, compte **Cash (530)** (`1070082500`). Vérifier le compte avec `wave_list_accounts` avant de l'utiliser.

## Envoi

Adresse d'envoi vérifiée préférée : `facturation@upawa.com` (autres acceptées : `soufiane@upawa.com`, `soufiane+wave@upawa.com`).

## À ne pas inventer

Si le produit ou le client n'est pas dans les tables ci-dessus ni dans la demande, demander avant de créer. Pour le prix, utiliser la formule de départ ci-dessus quand elle s'applique, créer en `DRAFT` et marquer le prix comme approximatif à valider. Ne pas mettre de footer, de memo, de `po_so_number` ou de remise : aucune des 30 dernières factures n'en a.
