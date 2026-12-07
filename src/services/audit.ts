import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/lib/transaction";

// Journal d'activité (CONCEPTION § 9.2) : chaque écriture du panel y laisse une ligne,
// dans la même transaction que l'écriture elle-même.

export async function journaliser(
  tx: Tx,
  entree: {
    compteId: string | null;
    action: string;
    cible: string;
    details?: Prisma.InputJsonValue;
  },
) {
  await tx.journalAudit.create({ data: entree });
}

/** Libellés lisibles des actions du journal. */
export const LIBELLES_ACTIONS: Record<string, string> = {
  "formation.domaine": "Domaine de permis enregistré",
  "formation.domaine.supprimer": "Domaine de permis supprimé",
  "formation.permis": "Permis enregistré",
  "formation.permis.supprimer": "Permis supprimé",
  "formation.demande": "Demande de formation reçue",
  "formation.demande.traiter": "Demande de formation traitée",
  "cards.categorie": "Catégorie de cartes enregistrée",
  "cards.categorie.supprimer": "Catégorie de cartes supprimée",
  "booster.rarete": "Rareté enregistrée",
  "booster.rarete.supprimer": "Rareté supprimée",
  "booster.rarete.ordre": "Raretés réordonnées",
  "booster.rarete.cartes": "Rareté attribuée à des cartes",
  "booster.type": "Type de booster enregistré",
  "booster.type.supprimer": "Type de booster retiré",
  "booster.type.ordre": "Types de booster réordonnés",
  "booster.demande": "Demande de boosters reçue",
  "booster.valider": "Demande de boosters validée",
  "booster.refuser": "Demande de boosters refusée",
  "booster.code.annuler": "Code de booster annulé",
  "booster.ouvrir": "Booster ouvert",
  "booster.remise": "Carte de booster remise",
  "cards.carte": "Carte enregistrée",
  "cards.carte.supprimer": "Carte retirée du catalogue",
  "cards.stock": "Stock de carte corrigé",
  "cards.ordre": "Ordre du catalogue modifié",
  "cards.deplacer": "Carte changée de catégorie",
  "vente.creer": "Vente de cartes saisie",
  "vente.annuler": "Vente de cartes annulée",
  "enchere.ouvrir": "Enchère ouverte",
  "enchere.offre": "Offre reçue sur une enchère",
  "enchere.conclure": "Enchère conclue",
  "enchere.suivant": "Gagnant défaillant : enchérisseur suivant",
  "enchere.ecarter": "Offre d’enchère écartée",
  "enchere.annuler": "Enchère annulée",
  "enchere.relancer": "Enchère relancée",
  "compte.ajouter": "Compte ajouté",
  "compte.role": "Rôle modifié",
  "compte.nom": "Nom RP modifié",
  "compte.activer": "Compte réactivé",
  "compte.desactiver": "Compte désactivé",
  "vehicule.creer": "Véhicule créé",
  "vehicule.modifier": "Véhicule modifié",
  "vehicule.afficher": "Véhicule affiché sur le site",
  "vehicule.masquer": "Véhicule masqué du site",
  "vehicule.supprimer": "Véhicule supprimé",
  "contrat.creer": "Contrat créé",
  "contrat.cloturer": "Contrat clôturé",
  "contrat.annuler": "Contrat annulé",
  "mouvement.creer": "Mouvement saisi",
  "mouvement.modifier": "Mouvement corrigé",
  "mouvement.contrePasser": "Mouvement contre-passé",
  "semaine.cloturer": "Semaine clôturée",
  "categorieMouvement.creer": "Catégorie de mouvement créée",
  "categorieMouvement.modifier": "Catégorie de mouvement modifiée",
  "categorieMouvement.archiver": "Catégorie de mouvement archivée",
  "categorieMouvement.restaurer": "Catégorie de mouvement restaurée",
  "categorieMouvement.supprimer": "Catégorie de mouvement supprimée",
  "parametres.impot": "Taux d’impôt modifié",
  "parametres.agence": "Groupe modifié",
  "parametres.filiale": "Filiale modifiée",
  "parametres.textesGroupe": "Accueil du groupe modifié",
  "parametres.textes": "Textes du site modifiés",
  "parametres.reglement": "Règlement modifié",
  "parametres.regles": "Règles de location modifiées",
  "parametres.photoAccueil": "Photo de l’accueil modifiée",
  "parametres.categorie.ajouter": "Catégorie ajoutée",
  "parametres.categorie.renommer": "Catégorie renommée",
  "parametres.categorie.ordre": "Ordre des catégories modifié",
  "parametres.categorie.supprimer": "Catégorie supprimée",
};
