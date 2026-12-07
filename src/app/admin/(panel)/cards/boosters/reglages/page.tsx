import { Suspense } from "react";
import { exigerPermission } from "@/lib/garde";
import { lireReglagesBoosters } from "@/services/boosters";
import { urlPhoto } from "@/services/stockage";
import { EnTetePanel } from "@/composants/admin/EnTetePanel";
import { ChargementPanel } from "@/composants/admin/ChargementPanel";
import { OngletsBoosters } from "@/composants/admin/boosters/OngletsBoosters";
import { ReglagesBoosters } from "@/composants/admin/boosters/ReglagesBoosters";

export const metadata = { title: "Réglages des boosters" };

async function Contenu() {
  const compte = await exigerPermission("booster.regler");
  const { raretes, types, cartes, eligibles, reserves } = await lireReglagesBoosters();
  return (
    <>
      <EnTetePanel
        titre="Réglages des boosters"
        fil={[{ libelle: "Cards" }, { libelle: "Boosters" }, { libelle: "Réglages" }]}
      />
      <OngletsBoosters actif="reglages" role={compte.role} />
      <ReglagesBoosters
        raretes={raretes.map((r) => ({
          id: r.id,
          nom: r.nom,
          couleur: r.couleur,
          intensite: r.intensite,
          cartes: r._count.cartes,
          utiliseeParUnType: r._count.chances > 0,
        }))}
        types={types.map((t) => ({
          id: t.id,
          nom: t.nom,
          description: t.description,
          prix: t.prix,
          mode: t.mode,
          couleur: t.couleur,
          illustrationUrl: t.illustration ? urlPhoto(t.illustration) : null,
          quantiteMaxParDemande: t.quantiteMaxParDemande,
          visible: t.visible,
          chances: t.chances
            .map((c) => ({ rareteId: c.rareteId, poids: c.poids }))
            .sort(
              (a, b) =>
                raretes.findIndex((r) => r.id === a.rareteId) -
                raretes.findIndex((r) => r.id === b.rareteId),
            ),
          disponibilite: t.disponibilite,
        }))}
        cartes={cartes.map((c) => ({
          id: c.id,
          nom: c.nom,
          categorieNom: c.categorieNom,
          rareteId: c.rareteId,
          rareteNom: c.rareteNom,
          stock: c.stock,
          visible: c.visible,
        }))}
        eligibles={eligibles}
        reserves={reserves}
      />
    </>
  );
}

export default function PageReglagesBoosters() {
  return (
    <Suspense fallback={<ChargementPanel />}>
      <Contenu />
    </Suspense>
  );
}
