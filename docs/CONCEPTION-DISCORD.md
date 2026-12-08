# Conception — Bot Discord de Black Pégasus

> Statut : **validé le 08/12/2026**. Complète `docs/CONCEPTION.md`, `docs/CONCEPTION-FILIALES.md` et `docs/CONCEPTION-BOOSTERS.md`. Plan d'exécution en fin de document (phases D-1 à D-5).

## 1. Principe

Le bot Discord **Black Pégasus** a deux usages :

1. **Serveur staff** (le Discord de Black Pégasus) : il publie les événements à traiter (demandes de boosters, ouvertures, demandes de licence) dans des salons réglés depuis le panel.
2. **Serveurs abonnés** : n'importe quel serveur peut ajouter le bot avec le bouton « S'abonner » du site. Ses administrateurs choisissent, **dans Discord**, quels messages recevoir et dans quels salons. Pour ne plus rien recevoir, ils désactivent les messages ou expulsent le bot.

Le bot ne s'adresse jamais aux personnes en message privé.

Décisions prises :

| N° | Sujet | Décision |
|---|---|---|
| D1 | Architecture | **Service `bot` séparé** dans le compose (même image, autre commande), connecté en permanence à Discord (discord.js). L'app et le bot communiquent **uniquement par la base** (§ 4). |
| D2 | Application Discord | La **même application** que la connexion au panel (`AUTH_DISCORD_ID`), avec le bot activé et « Public Bot » coché. |
| D3 | Abonnement | Le bouton « S'abonner » du site est le **lien d'invitation du bot**. Tout serveur peut l'ajouter. |
| D4 | Configuration d'un serveur | **Dans Discord uniquement**, avec la commande `/configurer`. Elle est réservée par défaut aux membres qui ont « Gérer le serveur », et chaque serveur peut ajuster ce droit dans ses réglages d'intégrations. |
| D5 | Granularité | Pour chaque type de message : activé ou non, **un salon** (le même salon peut servir à plusieurs types), **un rôle à mentionner** facultatif. Le bot n'envoie jamais `@everyone` ni `@here`. |
| D6 | Accueil | À son arrivée, le bot poste un message d'accueil qui invite à taper `/configurer`, dans le salon système du serveur s'il y a le droit d'écrire ; sinon il ne poste rien. |
| D7 | Serveur staff | Identifiant et salons réglés dans le panel. Les messages staff ne sont **jamais** proposés ni envoyés à un autre serveur. |
| D8 | Ouvertures de boosters | **Staff uniquement**, avec la carte gagnée et sa rareté. |
| D9 | Licences | Toutes les demandes de contact de la Formation, avec le permis visé quand il y en a un. |
| D10 | Annonces | **Manuelles**, depuis un écran « Annonces » du panel : on coche les cartes, les boosters ou les cartes revenues en stock, ou on rédige une promotion, puis aperçu et envoi. |
| D11 | Enchères | Trois messages **automatiques** : ouverture, nouvelle offre (montant et fin prévue, **sans le nom de l'enchérisseur**), fin (meilleure offre, ou aucune offre). |
| D12 | Textes | Un **modèle global** par type de message, réglé dans le panel. Chaque serveur choisit **quoi** et **où**, pas le texte. |
| D13 | Suivi des messages staff | Le bot **modifie** son message quand la demande est traitée : « Validée par X », « Refusée », « Carte remise », « Traitée ». |
| D14 | Blocage | Un administrateur peut bloquer un serveur : le bot le quitte et en repart aussitôt s'il y est de nouveau ajouté. |
| D15 | Anomalies | Si un salon est supprimé ou qu'une permission manque, l'abonnement se met **en pause** et l'anomalie s'affiche dans le panel et au prochain `/configurer`. |
| D16 | Paramètres du bot | Le nom et l'avatar se règlent sur le portail développeur Discord. Le panel règle l'activation générale, le statut affiché, le serveur staff et les modèles. |
| D17 | Droits | Réglages : administrateur. Annonces : brouillon par administrateurs et gestionnaires, **envoi par l'administrateur**. Serveurs : consultation par l'équipe, blocage par l'administrateur. |

## 2. Types de messages

| Type | Destinataires | Déclenchement | Variables (en plus de `{site}`) |
|---|---|---|---|
| `DEMANDE_BOOSTER` | Staff | Demande reçue sur le site | `{prenom}` `{nom}` `{telephone}` `{booster}` `{quantite}` `{montant}` `{lien_panel}` |
| `OUVERTURE_BOOSTER` | Staff | Code ouvert sur le site | `{numero}` `{prenom}` `{nom}` `{booster}` `{carte}` `{rarete}` `{lien_panel}` |
| `DEMANDE_LICENCE` | Staff | Demande de contact Formation | `{nom_rp}` `{telephone}` `{permis}` `{domaine}` `{message}` `{lien_panel}` |
| `NOUVELLES_CARTES` | Abonnés | Annonce manuelle | `{carte}` `{categorie}` `{prix}` `{stock}` `{lien}` |
| `RETOUR_STOCK` | Abonnés | Annonce manuelle | `{carte}` `{categorie}` `{prix}` `{stock}` `{lien}` |
| `NOUVEAUX_BOOSTERS` | Abonnés | Annonce manuelle | `{booster}` `{description}` `{prix}` `{lien}` |
| `PROMOTION` | Abonnés | Annonce manuelle | `{titre}` `{texte}` rédigés dans l'annonce (image et bouton propres à l'annonce ; le modèle fixe la mise en forme, la couleur et le pied) |
| `ENCHERE_OUVERTE` | Abonnés | Ouverture d'une enchère | `{carte}` `{montant_depart}` `{pas}` `{fin}` `{lien}` |
| `ENCHERE_OFFRE` | Abonnés | Offre déposée | `{carte}` `{montant}` `{fin}` `{lien}` |
| `ENCHERE_TERMINEE` | Abonnés | Fin prévue atteinte | `{carte}` `{montant}` (« aucune offre » sinon) `{lien}` |

Points de détail :
- **Mise à jour des messages staff (D13)** : la validation ou le refus d'une demande de booster, la remise d'une carte et le traitement d'une demande de contact modifient le message d'origine sans en poster un nouveau.
- **Fin d'enchère** : le bot repère toutes les minutes les enchères ouvertes dont la fin prévue est dépassée, en tenant compte des prolongations, et marque chaque enchère annoncée (`finAnnonceeLe`) pour ne jamais l'annoncer deux fois. Le message de fin ne dit pas « adjugée » : la conclusion reste un geste du panel et peut échouer (gagnant défaillant).
- **Annonce de plusieurs cartes** : un message contient au plus 10 cartes (une fiche Discord par carte, avec sa photo filigranée). Au-delà, l'annonce se découpe en plusieurs messages.
- **Images** : la photo d'une carte passe par la route publique filigranée existante (`/api/cartes/[id]/photo`), le visuel d'un booster et l'image d'une promotion par `/api/fichiers/…`. Discord les télécharge depuis l'adresse publique du site (`AUTH_URL`).
- **Bouton-lien** « Voir sur le site » ou « Ouvrir dans le panel » : c'est un simple lien, sans interaction.

## 3. Données

```text
ParametresDiscord   (1 ligne) actif, statutBot (texte affiché), serveurStaffId,
                    staff: { DEMANDE_BOOSTER | OUVERTURE_BOOSTER | DEMANDE_LICENCE :
                             { actif, salonId, roleId? } },
                    salonTestId (aperçus envoyés depuis le panel),
                    botVuLe (battement de cœur du bot)
ModeleMessage       type (clé), titre, texte, couleur (jeton), pied, libelleBouton,
                    avecImage, modifieLe, modifieParId
ServeurDiscord      guildId (clé), nom, icone, membres (approximatif), ajouteLe,
                    retireLe (bot expulsé ou parti), bloque, bloqueLe, bloqueParId
AbonnementServeur   guildId + type (clé), salonId, roleId?, actif, pause (motif d'anomalie),
                    modifieLe, modifieParDiscordId
EvenementDiscord    id, type, cible (« DemandeBooster:… »), donnees (variables figées),
                    annonceId?, maj (bool : modifie un message existant), creeLe, distribueLe
EnvoiDiscord        id, evenementId, guildId, salonId, statut (EN_ATTENTE | ENVOYE | ECHEC | ABANDONNE),
                    tentatives, prochainEssai, messageId, erreur, envoyeLe
Annonce             id, genre (CARTES | RETOUR_STOCK | BOOSTERS | PROMOTION),
                    statut (BROUILLON | ENVOYEE), titre, texte, image, lien, libelleBouton,
                    carteIds / typeBoosterIds, creeLe, creeParId, envoyeeLe, envoyeeParId
Carte               + annonceeLe (filtre « jamais annoncées »)
TypeBooster         + annonceLe
Enchere             + finAnnonceeLe
```

- **Secrets** dans l'environnement : `DISCORD_BOT_TOKEN` (existant) et `AUTH_DISCORD_ID` (identifiant de l'application, qui sert au lien d'invitation). Rien de secret en base.
- **Modèles par défaut** créés par `db:init-prod` s'ils n'existent pas. Leurs textes sont à valider et se corrigent dans le panel.
- **Purge** : les `EvenementDiscord` et `EnvoiDiscord` de plus de 90 jours sont supprimés par le bot. Ce ne sont pas des pièces comptables, et le journal d'audit garde la trace des annonces envoyées.
- **Couleurs** : jetons de la palette (table `COULEURS` du domaine boosters), convertis en entier pour Discord.

## 4. File d'envoi (outbox)

1. Le service métier insère un `EvenementDiscord` **dans la même transaction** que l'action : demande reçue, code ouvert, offre déposée, annonce envoyée… Si la transaction échoue, rien ne part. Si Discord est indisponible, le site fonctionne normalement.
2. Le bot interroge la file toutes les 2 secondes, verrouille les lignes avec `FOR UPDATE SKIP LOCKED` et **distribue** chaque événement :
   - un type staff produit un envoi vers le salon staff du type, si le type est actif ;
   - un type abonnés produit un envoi par serveur abonné à ce type, actif, hors pause, non bloqué et non retiré ;
   - une mise à jour (D13) retrouve l'`EnvoiDiscord` d'origine par la cible et modifie son message.
3. Chaque envoi construit le message à partir du **modèle en vigueur** et des variables figées, puis respecte les limites de débit (file de discord.js). En cas d'échec temporaire (erreur réseau, limite de débit, panne Discord), il réessaie avec un délai croissant jusqu'à 5 tentatives.
4. En cas d'échec définitif (salon inconnu, accès refusé, permission manquante), l'envoi est **abandonné** et l'abonnement passe en **pause** avec le motif (D15).
5. Si `ParametresDiscord.actif` est faux, **aucun événement n'est mis en file** : rien ne part à la réactivation, ce qui évite d'envoyer d'un coup des messages périmés. Les brouillons d'annonce se préparent, mais leur envoi attend l'activation.

## 5. Règles du domaine (`src/domaine/discord.ts`, fonctions pures testées)

- Liste des types, de leurs destinataires (staff ou abonnés) et de leurs **variables autorisées**. Un modèle qui contient une variable inconnue est refusé à l'enregistrement.
- **Rendu d'un modèle** : remplacement des variables. Les valeurs saisies par le public (noms, messages) sont **neutralisées** : échappement du markdown, et suppression des mentions et des liens masqués.
- Montants avec `formaterDollars`, dates dans `Parametres.fuseauServeur`.
- Contrôle des **limites Discord** : titre ≤ 256, texte ≤ 4 096, pied ≤ 2 048, total ≤ 6 000 caractères, 10 fiches par message ; les valeurs trop longues sont coupées avec « … ».
- Découpage d'une annonce de cartes en messages de 10 cartes au plus.
- Classement d'une erreur Discord (code API) en temporaire ou définitive.
- **Mentions autorisées** : uniquement le rôle réglé pour cet abonnement (`allowed_mentions.roles`), rien d'autre.

## 6. Le bot (`src/bot/`)

- **Démarrage** : connexion avec l'intention `Guilds` seule (aucune intention privilégiée), enregistrement des commandes globales, statut affiché lu dans `ParametresDiscord`, puis un **battement de cœur** toutes les 30 secondes (`botVuLe`). Le panel affiche « Bot en ligne » ou « hors ligne depuis … ».
- **Arrivée sur un serveur** : s'il est bloqué, le bot le quitte aussitôt. Sinon il crée ou met à jour `ServeurDiscord` et poste l'accueil (D6).
- **Départ** (expulsion ou serveur supprimé) : `retireLe` est renseigné et les abonnements sont ignorés. Ils sont conservés, ce qui permet de retrouver la configuration si le serveur réinvite le bot.
- **`/configurer`** (réservé à « Gérer le serveur », réponse visible du seul auteur) :
  - affiche la liste des types abonnés (§ 2) avec leur état (activé, salon, rôle, pause) ;
  - un menu permet de choisir un type, puis un menu de salons textuels ou d'annonces, un menu de rôles facultatif et un bouton Activer / Désactiver ;
  - avant d'enregistrer, le bot **vérifie ses droits** dans le salon choisi (voir le salon, envoyer des messages, intégrer des liens) et refuse avec une explication s'il en manque ;
  - sur le serveur staff, la commande ne propose pas les types staff, qui se règlent dans le panel.
- **`/statut`** : rappelle ce que reçoit le serveur. Même réservation que `/configurer`.
- **Tâches** : distribution et envoi de la file (§ 4), fins d'enchères (§ 2), purge quotidienne (§ 3).
- Toute action de configuration est journalisée (`JournalAudit`, sans compte : identifiant Discord de l'auteur dans les détails).

## 7. Panel

Nouvelle section **Discord**, visible par l'équipe :

- **Discord › Réglages** (administrateur) :
  - activation générale, statut affiché, état du bot ;
  - **serveur staff** : identifiant du serveur, puis pour chaque type staff un interrupteur, un salon et un rôle facultatif. Les salons et rôles se choisissent dans des listes lues par l'API Discord quand c'est possible, sinon on saisit les identifiants ;
  - salon de test ;
  - **modèles** : un onglet par type, avec la liste des variables cliquables, un **aperçu** fidèle au rendu Discord et un bouton « Envoyer dans le salon de test ».
- **Discord › Annonces** :
  - nouvelle annonce : nouvelles cartes (liste filtrée sur « jamais annoncées », cases à cocher), retours en stock, nouveaux boosters (même principe) ou promotion (titre, texte, image importée, bouton-lien facultatif) ;
  - aperçu, envoi de test, puis **« Envoyer à N serveurs »** avec confirmation (administrateur) ;
  - historique : date, auteur, contenu, serveurs atteints, échecs.
- **Discord › Serveurs** : liste (icône, nom, membres, date d'arrivée, abonnements et pauses), filtre présents / partis / bloqués, bouton **Bloquer / Débloquer** (administrateur, avec confirmation).
- **Permissions** : `discord.consulter` (équipe), `discord.regler` (ADMIN), `discord.rediger` (équipe), `discord.annoncer` (ADMIN), `discord.bloquer` (ADMIN). Le FISC n'a pas accès à la section.

## 8. Site public

- Bouton **« S'abonner »** (« Ajouter le bot à votre Discord ») dans le pied de page du site, plus un encart sur les pages Catalogue et Boosters de Cards. Il ouvre le lien d'invitation Discord (`scope=bot applications.commands`, permissions minimales : voir les salons, envoyer des messages, intégrer des liens, joindre des fichiers).
- Un court texte explique la suite : choisir un serveur, puis taper `/configurer`.
- Le bouton est masqué si le bot est désactivé dans les réglages.

## 9. Sécurité et intégrité

- Les écritures du panel suivent la règle commune : action serveur → `exigerRole` → Zod → transaction → journal.
- Les messages staff contiennent les noms et téléphones en jeu des clients. Ils ne partent que vers le serveur staff dont l'identifiant est réglé dans le panel, et le bot vérifie ce serveur **à chaque envoi**.
- Le public ne peut rien déclencher d'autre que les messages prévus. Ses saisies sont neutralisées (§ 5) et il ne peut faire mentionner personne.
- Le nom des enchérisseurs n'est jamais diffusé. La rareté n'est diffusée qu'au staff (règle D3 des boosters).
- Le jeton du bot n'est lu que par le service `bot` et par l'aperçu existant des profils.
- Le bot n'a besoin d'aucune intention privilégiée et ne lit aucun message des serveurs.

## 10. Déploiement

- **Service `bot`** dans `docker-compose.yml` : même image `ghcr.io/math49/black_pegasus`, commande `npm run --silent bot` (`tsx src/bot/index.ts`). Il dépend de `app` en bonne santé (les migrations sont passées) et a son propre healthcheck (battement de cœur récent).
- Développement : `npm run bot`, avec une application Discord de test et un serveur de test (variables dans `.env`).
- Portail développeur à régler : activer le bot, cocher « Public Bot », aucune intention privilégiée, ajouter le lien d'invitation. À documenter dans `docs/DEPLOIEMENT.md`.

## 11. Plan d'exécution

Méthode de `docs/PLAN-FILIALES.md` § 1 : domaine testé d'abord, migration, services, écrans, e2e, captures, puis lint / tests / build au vert et un commit `phase D-n : …`.

| Phase | Contenu | Critères de fin |
|---|---|---|
| **D-1** Domaine et données | Modèles et migration (§ 3) ; `src/domaine/discord.ts` (types, variables, rendu, neutralisation, limites, découpage, classement des erreurs, mentions) ; permissions ; modèles par défaut dans `db:init-prod`. | Couverture du domaine ≥ 95 % ; migration sans effet sur l'existant. |
| **D-2** Événements dans l'app | `publierEvenementTx` ; branchement dans les services : demandes et ouvertures de boosters, validation, refus et remise, demandes et traitement Formation, ouverture d'enchère et offres. Écran **Discord › Réglages** (paramètres, serveur staff, modèles, aperçu). | Tests : chaque action crée son événement dans la même transaction, et rien si elle échoue ; aperçu conforme. |
| **D-3** Service bot | `src/bot/` : connexion, statut, battement de cœur, arrivée et départ, blocage, accueil, `/configurer`, `/statut`, distribution et envoi, nouvelles tentatives, pauses, modifications de messages, fins d'enchères, purge ; service compose et script. | Tests de la file avec un faux client Discord (distribution, échecs temporaires et définitifs, verrou à deux instances) ; essai réel sur un serveur de test. |
| **D-4** Annonces, serveurs et site | Écrans **Annonces** (cartes, retours en stock, boosters, promotions, test, envoi, historique) et **Serveurs** (liste, blocage) ; bouton « S'abonner » et encarts. | e2e : brouillon → envoi → événements → envois ; blocage ; bouton masqué bot désactivé ; axe. |
| **D-5** Finitions | Documentation de déploiement (portail Discord, compose), captures, essai de bout en bout en production sur le serveur staff, bilan « reste à valider ». | Suite complète au vert ; déploiement documenté. |

## 12. Reste à valider par le client

- Textes des modèles par défaut et couleurs.
- Identifiant du serveur staff, salons et rôles de chaque type staff.
- Texte du statut affiché par le bot.
- Texte et emplacement du bouton « S'abonner » sur le site.

## 13. Bilan de réalisation (D-1 à D-5)

Réalisé et testé localement : domaine pur (`src/domaine/discord.ts`, `discordFile.ts`), migration, modèles par défaut créés par `db:init-prod`, événements publiés dans les transactions métier, écrans **Réglages**, **Annonces** et **Serveurs**, service `bot` (commandes, file, pauses, mises à jour, fins d'enchères, purge), bouton « S'abonner » et encarts, documentation de déploiement (`docs/DEPLOIEMENT.md` § Bot Discord).

Tests : domaine et permissions (Vitest), file d'envoi avec un faux Discord sur la base de développement (`npm run test:bot`), e2e `tests/e2e/discord.spec.ts` (bouton masqué ou visible, brouillon → envoi → événement, blocage et déblocage, axe).

Écart avec la version initiale de ce document : un bot désactivé ne met rien en file (§ 4, point 5), plutôt que d'accumuler des événements à envoyer ou ignorer à la réactivation.

Reste à faire hors développement :
- **Essai réel** sur un serveur Discord de test puis sur le serveur staff : accueil, `/configurer`, `/statut`, messages staff et leur suivi, annonce, enchère (ouverture, offre, fin), pause après suppression d'un salon, blocage. Le client Discord n'a été simulé que dans les tests.
- Régler le portail développeur et `DISCORD_BOT_TOKEN` en production (`docs/DEPLOIEMENT.md`).
- Captures des écrans Discord du panel une fois les vrais réglages saisis.
