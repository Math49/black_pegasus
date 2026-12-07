# Conception — Boosters de Black Pégasus Cards

> Statut : **validé le 07/12/2026, livré (B-1 à B-6) le 07/12/2026**. Complète `docs/CONCEPTION-FILIALES.md` (§ 6, Cards) et `docs/REFONTE-ADMIN.md` (§ 3 à 5). Plan d'exécution en fin de document (phases B-1 à B-6).

## 1. Principe

Un client achète des **boosters** sur le site public, l'équipe valide sa demande après paiement en jeu, un **code par booster** lui est remis, et le client ouvre son booster sur le site avec ce code. L'ouverture tire **une carte** au sort selon des chances par **rareté**. Le panel montre le résultat pour remettre la bonne carte en jeu.

Décisions prises :

| N° | Sujet | Décision |
|---|---|---|
| D1 | Types de booster | Deux modes : **normal** (carte **en stock**) et **légendaire** (carte **épuisée**, stock 0 ; la boutique fournit l'exemplaire en plus, le stock ne bouge pas). Les types sont paramétrables (nom, prix, mode, chances…). |
| D2 | Contenu | **Une seule carte** par booster. |
| D3 | Rareté | Paramétrable (nom, ordre, couleur interne, intensité d'effet), attribuée à chaque carte. **Jamais affichée sur le site public**, ni les pourcentages. |
| D4 | Moment du tirage | **À l'ouverture**. Pour le booster normal, chaque code validé **réserve** un exemplaire : l'ouverture ne peut jamais tomber à court. |
| D5 | Comptabilité | Recette inscrite **à la validation** de la demande (le client a payé en jeu). Refus : rien. Annulation d'un code non ouvert : contre-passation de sa part. |
| D6 | Mise en scène | L'animation peut **trahir la rareté sans la nommer** : chaque rareté a une intensité d'effet (sobre, brillant, spectaculaire). |
| D7 | Visuel | **Image importée** par l'administrateur (portrait 2:3, obligatoire à la création d'un type) : c'est le sachet dans la vitrine, le panel et la scène 3D. Plus de choix de couleur ; les types sans image gardent le sachet généré (révision du 08/12/2026). |
| D8 | Validité d'un code | **Sans limite** jusqu'à l'ouverture ; un administrateur peut l'annuler. |
| D9 | 3D | **Mixte** : liste des boosters en CSS 3D + Motion ; page d'ouverture en WebGL (React Three Fiber), chargée seulement sur cette page. |
| D10 | Cartes masquées | **Exclues** de tous les boosters. |
| D11 | Quantité par demande | Réglable par type de booster, **5 par défaut**. |
| D12 | Réglages | Raretés, types et chances réservés aux **administrateurs** ; demandes et remises : administrateurs et gestionnaires. |
| D13 | Validation | Une demande se valide **en entier** (pas de validation partielle). |

## 2. Données

```text
Rarete            nom, ordre, couleur (jeton de la palette), intensite (SOBRE | BRILLANT | SPECTACULAIRE)
Carte             + rareteId (facultatif : une carte sans rareté n'entre dans aucun booster)
TypeBooster       nom, description publique, prix, mode (NORMAL | LEGENDAIRE), couleur (jeton),
                  illustration (clé de stockage, facultative), quantiteMaxParDemande (5 par défaut), ordre, visible,
                  supprimeLe (suppression logique)
ChanceBooster     typeBoosterId, rareteId, poids (points de base : 10 000 = 100 %)
DemandeBooster    numero BPB-AAAA-NNNN (à la validation), typeBoosterId, prenom, nom, telephone,
                  quantite, prixUnitaire figé, montant, statut (NOUVELLE | VALIDEE | REFUSEE),
                  motifRefus, creeLe, traiteeLe, traiteeParId, mouvements (recette, contre-passations)
CodeBooster       code (unique), demandeId, statut (A_OUVRIR | OUVERT | ANNULE),
                  ouvertLe, carteId + carteNom + rareteNom (instantanés), remiseLe, remiseParId
```

- **Catégorie de mouvement système** « Vente de boosters » (`VENTE_BOOSTERS`, entrée, filiale Cards), à côté de « Vente de cartes ».
- **Numérotation** : `BPB-2026-0001` (compteur `BPB-2026`) ; `pieceAbregee` reconnaît `BPB`.
- **Code** : 12 caractères tirés au hasard cryptographique dans un alphabet sans caractères ambigus (pas de 0/O, 1/I/L), affiché `XXXX-XXXX-XXXX` (environ 60 bits : impossible à deviner). Saisie insensible à la casse et aux tirets.

## 3. Règles de tirage (domaine pur, testé)

1. **Cartes éligibles** d'un booster :
   - normal : cartes visibles, non supprimées, **hors enchère ouverte**, avec une rareté, **stock > 0** ;
   - légendaire : cartes visibles, non supprimées, avec une rareté, **stock = 0**.
2. **Choix de la rareté** au hasard pondéré par les poids du type. Les raretés **sans carte éligible** sont retirées et les poids restants **renormalisés** (une rareté vide ne fait jamais échouer l'ouverture).
3. **Choix de la carte** au hasard uniforme parmi les cartes éligibles de cette rareté.
4. Normal : le stock de la carte tirée baisse de 1 (journalisé). Légendaire : stock inchangé.
5. Le hasard vient de `crypto.randomInt` ; la fonction de tirage reçoit le générateur en paramètre pour les tests. Le journal garde le tirage (booster, rareté, carte, poids appliqués).

**Disponibilité d'un booster normal** : `exemplaires éligibles des raretés du type (chance > 0) − codes normaux non ouverts des types qui partagent au moins une de ces raretés`. Un type limité aux raretés « Rare » n'est donc pas bloqué par les codes d'un type « Commune » seul. À 0, le booster s'affiche « Épuisé » et ne se commande plus ; la validation d'une demande refuse au-delà. **Garde-fou** : une vente classique ou une enchère, une correction de stock, une carte masquée ou une rareté retirée qui laisserait, pour un type, moins d'exemplaires que de codes concurrents est refusée (message clair). Toutes ces écritures prennent le même verrou transactionnel que la validation et l'ouverture.

**Légendaire** : achetable tant qu'au moins une carte éligible existe. Si plus aucune carte n'est éligible au moment de l'ouverture (stock remis entre-temps), l'ouverture est refusée avec « Contactez la boutique » et le code reste utilisable.

Somme des poids d'un type = 100 % exactement (contrôle à l'enregistrement) ; deux décimales au plus.

## 4. Site public (`/cards/boosters`, `data-filiale="cards"`)

- **Navigation Cards** : Catalogue · Boosters (· Enchères selon l'existant).
- **Liste des boosters** (inspiration Kyara) : grille de sachets métallisés en 3D CSS (perspective, inclinaison vers le pointeur, reflet qui suit la souris, texture froissée, léger flottement), prix, « Épuisé » pour un normal sans disponibilité. Un panneau latéral (ou une modale sur mobile) présente le booster choisi : description, prix, formulaire.
  - **Formulaire** : prénom, nom, téléphone en jeu (format `000-0000`, règle commune existante), quantité (1 à la limite du type et de la disponibilité). Piège anti-robot et limite de 5 demandes par 10 minutes et par adresse. Confirmation : « Demande transmise : l'équipe vous contacte en jeu pour le paiement, puis vous remet vos codes. »
  - **Aucune rareté ni pourcentage** affichés.
- **« J'ai un code »** : champ bien visible en haut de la page. Le code est vérifié par une action serveur (10 essais par 10 minutes et par adresse), puis le client arrive sur la page d'ouverture `/cards/boosters/ouvrir/[code]`.
- **Page d'ouverture** :
  - le sachet scellé en 3D (WebGL) attend une action explicite (« Déchirer le booster » : bouton, ou glisser sur la bande de déchirure). L'**ouverture n'a lieu qu'à cette action** (jamais au simple affichage ni au préchargement de la page) ;
  - mise en scène : le sachet se déchire, la carte sort face cachée, se retourne avec un reflet holographique ; l'intensité (lumière, particules, durée) suit l'intensité de la rareté (D6) ;
  - la carte gagnée s'affiche en photo filigranée (protection existante), avec son nom et « Présentez ce code à la boutique pour recevoir votre carte » ;
  - revenir sur un code déjà ouvert affiche la carte gagnée, sans nouvelle ouverture ; un code annulé ou inconnu affiche un message neutre ;
  - **animations réduites** (ou WebGL indisponible) : version CSS simple, la carte apparaît en fondu.

## 5. Panel (groupe « Cards »)

- **Boosters › Réglages** (administrateur) :
  - **raretés** : ajout, ordre par glisser-déposer, couleur interne, intensité d'effet ; suppression si aucune carte ni aucun type ne l'utilise ;
  - **types de booster** : nom, description, prix, mode, couleur du sachet, illustration, quantité max par demande, visibilité, ordre ; **tableau des chances** par rareté (somme 100 %) avec, pour chaque rareté, le nombre de cartes éligibles et un avertissement si elle est vide ; aperçu du sachet.
- **Rareté des cartes** : champ « Rareté » dans le panneau d'une carte, filtre par rareté dans l'écran Cartes, et attribution groupée (sélection de plusieurs cartes, puis choix d'une rareté).
- **Boosters › Demandes** (administrateurs et gestionnaires) : onglets Nouvelles / Validées / Refusées ; **Valider** (contrôle de disponibilité, numéro BPB, recette au registre, génération des codes affichés avec un bouton « Copier ») ; **Refuser** (motif facultatif) ; sur une demande validée, **annuler un code non ouvert** (administrateur, contre-passation d'un booster).
- **Boosters › Ouvertures** : codes ouverts (date, client, type, **carte gagnée et sa rareté**), filtre « À remettre / Remises », bouton **« Carte remise »** (journalisé).
- **Cloche** : nouvelles demandes ; ouvertures à remettre.
- **Permissions** : `booster.regler` (ADMIN), `booster.traiter` (ADMIN, GESTIONNAIRE), `booster.annulerCode` (ADMIN). Le FISC voit les recettes au registre, pas les noms des clients.

## 6. Bibliothèques proposées

| Paquet | Usage | Remarque |
|---|---|---|
| `three` | Moteur WebGL | MIT ; chargé seulement sur la page d'ouverture (`next/dynamic`, sans rendu serveur). |
| `@react-three/fiber` | Three.js en composants React | MIT ; compatible React 19. |
| `@react-three/drei` | Aides : environnement lumineux, texte, `Float`, textures | MIT ; import ciblé. |
| `@react-three/postprocessing` (+ `postprocessing`) | Halo lumineux (bloom) pour les raretés « spectaculaires » | MIT ; facultatif, désactivé sur mobile modeste. |
| `motion` | Déjà présent : sachets de la liste, transitions | — |

Le reflet holographique est un **shader maison** (dégradé irisé piloté par l'angle de vue) : pas de reprise de bibliothèques de cartes holographiques sous licence GPL. Pas de son par défaut.

## 7. Sécurité et intégrité

- Montant toujours recalculé côté serveur (prix figé × quantité) ; écritures : action serveur → `exigerRole` (panel) → Zod → transaction → journal.
- **Ouverture atomique** : `UPDATE … WHERE statut = 'A_OUVRIR'` dans la transaction, verrou `FOR UPDATE` sur les cartes concernées. Deux ouvertures simultanées du même code : une seule passe.
- Les demandes publiques ne stockent ni adresse IP ni rien d'autre que prénom, nom et téléphone ; le journal public ne recopie pas ces données.

## 8. Plan d'exécution

Méthode de `docs/PLAN-FILIALES.md` § 1 : domaine testé d'abord, migration, services, écrans, seed, e2e, captures, puis lint / tests / build au vert et un commit `phase B-n : …`.

| Phase | Contenu | Critères de fin |
|---|---|---|
| **B-1** Domaine et données | Modèles et migration (raretés, rareté des cartes, types, chances, demandes, codes, catégorie `VENTE_BOOSTERS`, compteur `BPB`) ; `src/domaine/boosters.ts` : validation des chances, éligibilité, disponibilité, renormalisation, tirage avec générateur injecté, format et normalisation des codes ; permissions. | Couverture du domaine ≥ 95 % ; test statistique du tirage (100 000 tirages, écart < 1 point) ; migration sans effet sur les données existantes. |
| **B-2** Réglages | Écran Réglages (raretés, types, chances, aperçu du sachet) ; rareté dans le panneau d'une carte, filtre et attribution groupée. | Somme des chances contrôlée ; avertissement « rareté vide » ; axe. |
| **B-3** Demandes et codes | Formulaire public (version simple), boîte des demandes, validation (codes, recette BPB au registre), refus, annulation d'un code, garde-fou des ventes, cloche. | e2e : demande → validation → codes et registre ; disponibilité respectée ; refus ; annulation contre-passée. |
| **B-4** Ouverture | Action d'ouverture atomique, tirage, stock, écran Ouvertures (carte à remettre, « Carte remise ») ; page d'ouverture fonctionnelle en CSS. | e2e : deux ouvertures simultanées du même code → une seule ; booster normal sur le dernier exemplaire ; légendaire ne touche pas au stock ; code déjà ouvert → résultat affiché. |
| **B-5** Expérience 3D | Liste en sachets CSS 3D + Motion ; scène d'ouverture React Three Fiber (déchirure, carte holographique, particules, intensité par rareté), chargement différé, repli CSS ; essais mobile. | 60 images/s visées sur ordinateur, repli fluide sur mobile ; animations réduites respectées ; captures et vidéo courte à valider. |
| **B-6** Finitions | Seed de démonstration (raretés, deux types), responsive, axe, documentation de déploiement, bilan « reste à valider ». | Suite complète au vert ; déploiement documenté. |

## 9. Livré et reste à valider

Livré : réglages (raretés, types, chances, aperçu), rareté des cartes (panneau, filtre, attribution groupée), demandes publiques et boîte des demandes, codes et recette `BPB` au registre, annulation contre-passée, ouverture atomique et idempotente, écran Ouvertures et remise journalisée, vitrine CSS 3D, scène WebGL (three + React Three Fiber, chargée à la demande, repli CSS et animations réduites), seed de démonstration (trois raretés, « Éclat » et « Couronne »), e2e (réglages, demandes, ouverture, 3D, axe, mobile).

Reste à valider par le client :
- noms, couleurs et pourcentages des raretés et des types réels (à saisir en production, rien n'est créé automatiquement) ;
- prix et quantité maximale par demande de chaque type ;
- rendu de la scène d'ouverture sur les machines des joueurs (mobile et ordinateurs modestes) ;
- textes publics de la page Boosters (présentation, message « Contactez la boutique »).
