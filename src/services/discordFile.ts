import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { DonneesEvenement, TypeMessageDiscord } from "@/domaine/discord";
import type { Tx } from "@/lib/transaction";

// File d'envoi Discord (CONCEPTION-DISCORD § 4) : l'événement est écrit dans la transaction
// de l'action ; le service bot le distribue ensuite. Bot désactivé : rien n'est mis en file.

export async function botActif(tx: Pick<Tx, "parametresDiscord">) {
  const p = await tx.parametresDiscord.findUnique({ where: { id: 1 }, select: { actif: true } });
  return p?.actif ?? false;
}

export async function publierEvenementTx(
  tx: Tx,
  e: {
    type: TypeMessageDiscord;
    cible: string;
    donnees: DonneesEvenement;
    maj?: boolean;
    annonceId?: string;
  },
) {
  if (!(await botActif(tx))) return null;
  return tx.evenementDiscord.create({
    data: {
      type: e.type,
      cible: e.cible,
      donnees: e.donnees as Prisma.InputJsonValue,
      maj: e.maj ?? false,
      annonceId: e.annonceId,
    },
  });
}

/** Mise à jour du message staff d'origine (D13). */
export const suivreEvenementTx = (tx: Tx, type: TypeMessageDiscord, cible: string, suivi: string) =>
  publierEvenementTx(tx, { type, cible, donnees: { elements: [], suivi }, maj: true });
