import { Suspense } from "react";
import { notFound } from "next/navigation";
import { lireBoostersPublics } from "@/services/boosters";
import { lireFiliale } from "@/services/site";
import { urlPhoto } from "@/services/stockage";
import { Wrap } from "@/composants/site/Mise";
import { EnTeteSection } from "@/composants/site/Vitrine";
import { SaisieCode } from "@/composants/site/boosters/SaisieCode";
import { AbonnementDiscord } from "@/composants/site/AbonnementDiscord";
import { VitrineBoosters } from "@/composants/site/boosters/VitrineBoosters";

export async function generateMetadata() {
  const f = await lireFiliale("BPC");
  return {
    title: `Boosters · ${f.nom}`,
    description: "Boosters de cartes à collectionner : achetez, recevez votre code, ouvrez.",
  };
}

async function Boosters() {
  const f = await lireFiliale("BPC");
  if (!f.visible) notFound();
  const boosters = await lireBoostersPublics();
  return (
    <div data-filiale="cards">
      <Wrap as="section" aria-labelledby="titre-boosters" className="flex flex-col gap-12 py-16">
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,420px)] items-end gap-10 max-lg:grid-cols-1">
          <EnTeteSection id="titre-boosters" surtitre="Black Pégasus Cards" titre="Boosters">
            <p className="m-0 max-w-[640px] text-lg leading-relaxed text-texte-doux">
              Choisissez un booster et envoyez votre demande. Après le paiement en jeu, l’équipe
              vous remet un code par booster : vous l’ouvrez ici, et la carte gagnée vous est remise
              en boutique.
            </p>
          </EnTeteSection>
          <SaisieCode />
        </div>
        <VitrineBoosters
          boosters={boosters.map((b) => ({
            id: b.id,
            nom: b.nom,
            description: b.description,
            prix: b.prix,
            mode: b.mode,
            couleur: b.couleur,
            illustrationUrl: b.illustration ? urlPhoto(b.illustration) : null,
            quantiteMax: b.quantiteMax,
          }))}
        />
        <AbonnementDiscord variante="encart" />
      </Wrap>
    </div>
  );
}

export default function PageBoosters() {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <Boosters />
    </Suspense>
  );
}
