import { Suspense } from "react";
import { nomCompte } from "@/domaine/comptes";
import type { Modele, TypeMessageDiscord } from "@/domaine/discord";
import { peut } from "@/domaine/permissions";
import { exigerPermission } from "@/lib/garde";
import { lireEcranAnnonces } from "@/services/discordAnnonces";
import { lireParametresDiscord } from "@/services/discordReglages";
import { lireParametresSite } from "@/services/site";
import { urlPhoto } from "@/services/stockage";
import { EnTetePanel } from "@/composants/admin/EnTetePanel";
import { ChargementPanel } from "@/composants/admin/ChargementPanel";
import { AnnoncesDiscord } from "@/composants/admin/discord/AnnoncesDiscord";
import { OngletsDiscord } from "@/composants/admin/discord/OngletsDiscord";

export const metadata = { title: "Annonces Discord" };

async function Contenu() {
  const compte = await exigerPermission("discord.consulter");
  const [e, p, site] = await Promise.all([
    lireEcranAnnonces(),
    lireParametresDiscord(),
    lireParametresSite(),
  ]);
  const iso = (d: Date | null) => d?.toISOString() ?? null;
  return (
    <>
      <EnTetePanel
        titre="Annonces Discord"
        fil={[{ libelle: "Discord" }, { libelle: "Annonces" }]}
      />
      <OngletsDiscord actif="annonces" role={compte.role} />
      <AnnoncesDiscord
        actif={e.actif}
        peutEnvoyer={peut(compte.role, "discord.annoncer")}
        testPossible={!!p.serveurStaffId && !!p.salonTestId}
        abonnes={e.abonnes}
        modeles={
          Object.fromEntries(e.modeles.map(({ type, ...m }) => [type, m])) as Partial<
            Record<TypeMessageDiscord, Modele>
          >
        }
        cartes={e.cartes.map((c) => ({
          id: c.id,
          nom: c.nom,
          prix: c.prix,
          stock: c.stock,
          avecPhoto: c.photo !== null,
          categorie: c.categorie.nom,
          annonceeLe: iso(c.annonceeLe),
        }))}
        boosters={e.boosters.map((b) => ({ ...b, annonceLe: iso(b.annonceLe) }))}
        annonces={e.annonces.map((a) => ({
          id: a.id,
          genre: a.genre,
          statut: a.statut,
          titre: a.titre,
          texte: a.texte,
          image: a.image,
          imageUrl: a.image ? urlPhoto(a.image) : null,
          lien: a.lien ?? "",
          libelleBouton: a.libelleBouton ?? "",
          carteIds: a.carteIds,
          typeBoosterIds: a.typeBoosterIds,
          creeLe: a.creeLe.toISOString(),
          creePar: nomCompte(a.creePar),
          envoyeeLe: iso(a.envoyeeLe),
          envoyeePar: a.envoyeePar ? nomCompte(a.envoyeePar) : null,
          envois: a.envois,
        }))}
        nomBot={p.botNom ?? "Black Pégasus"}
        fuseau={site.fuseauServeur}
        baseUrl={process.env.AUTH_URL ?? ""}
      />
    </>
  );
}

export default function PageAnnoncesDiscord() {
  return (
    <Suspense fallback={<ChargementPanel />}>
      <Contenu />
    </Suspense>
  );
}
