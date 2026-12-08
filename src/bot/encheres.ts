import { valeursEnchere } from "@/domaine/discord";
import { finEnchereAAnnoncer } from "@/domaine/discordFile";
import { meilleureOffre } from "@/domaine/encheres";
import type { Base } from "./base";

// Fin des enchères (CONCEPTION-DISCORD § 2) : le bot repère les enchères ouvertes dont la fin
// prévue est passée et publie « Enchère terminée » une seule fois (finAnnonceeLe).

export async function annoncerFinsEncheres(base: Base, maintenant = new Date()): Promise<number> {
  const echues = await base.enchere.findMany({
    where: { statut: "OUVERTE", finAnnonceeLe: null, finPrevue: { lte: maintenant } },
    select: { id: true },
    take: 50,
  });
  let annoncees = 0;
  for (const { id } of echues) {
    annoncees += await base.$transaction(async (tx) => {
      // Verrou : une offre tardive repousse la fin ; on relit l'enchère verrouillée.
      await tx.$queryRaw`SELECT id FROM "Enchere" WHERE id = ${id} FOR UPDATE`;
      const e = await tx.enchere.findUnique({
        where: { id },
        include: { carte: true, offres: true },
      });
      if (!e || e.statut !== "OUVERTE" || e.finAnnonceeLe || e.finPrevue > maintenant) return 0;
      await tx.enchere.update({ where: { id }, data: { finAnnonceeLe: maintenant } });
      const p = await tx.parametresDiscord.findUnique({ where: { id: 1 } });
      if (!p?.actif || !finEnchereAAnnoncer(e.finPrevue, maintenant) || !e.carte.visible) return 0;
      const meilleure = meilleureOffre(e.offres);
      await tx.evenementDiscord.create({
        data: {
          type: "ENCHERE_TERMINEE",
          cible: `Enchere:${id}`,
          donnees: {
            elements: [
              valeursEnchere({
                id,
                carteId: e.carteId,
                carteNom: e.carte.nom,
                avecPhoto: e.carte.photo !== null,
                montant: meilleure?.montant ?? null,
              }),
            ],
          },
        },
      });
      return 1;
    });
  }
  return annoncees;
}
