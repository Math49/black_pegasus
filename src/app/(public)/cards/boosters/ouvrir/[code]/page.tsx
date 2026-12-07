import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { normaliserCode } from "@/domaine/boosters";
import { lireCodePublic } from "@/services/boosters";
import { lireFiliale } from "@/services/site";
import { urlPhoto } from "@/services/stockage";
import { Wrap } from "@/composants/site/Mise";
import { OuvertureBooster } from "@/composants/site/boosters/OuvertureBooster";

// Le code est dans l'adresse : la page n'est jamais indexée.
export const metadata: Metadata = {
  title: "Ouverture d’un booster",
  robots: { index: false, follow: false },
};

async function Ouverture({
  params,
}: {
  params: PageProps<"/cards/boosters/ouvrir/[code]">["params"];
}) {
  const f = await lireFiliale("BPC");
  if (!f.visible) notFound();
  const code = normaliserCode(decodeURIComponent((await params).code));
  const etat = code ? await lireCodePublic(code) : null;
  return (
    <div data-filiale="cards">
      <Wrap
        as="section"
        aria-labelledby="titre-ouverture"
        className="flex flex-col items-center gap-10 py-16"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="libelle text-or-texte">Ouverture de booster</span>
          <h1 id="titre-ouverture" className="m-0 titre text-[clamp(34px,5vw,56px)] font-semibold">
            {etat ? etat.typeNom : "Code invalide"}
          </h1>
        </div>
        {etat ? (
          <OuvertureBooster
            code={etat.code}
            typeNom={etat.typeNom}
            mode={etat.mode}
            couleur={etat.couleur}
            illustrationUrl={etat.illustration ? urlPhoto(etat.illustration) : null}
            resultatInitial={
              etat.resultat
                ? {
                    carteNom: etat.resultat.carteNom,
                    photoUrl: etat.resultat.photoUrl,
                    intensite: etat.resultat.intensite,
                  }
                : null
            }
          />
        ) : (
          <div className="flex flex-col items-center gap-4 text-center">
            <p className="m-0 max-w-[460px] text-texte-doux">
              Ce code n’est pas valide. Vérifiez la saisie, ou contactez la boutique.
            </p>
            <Link href="/cards/boosters" className="bp-nav-lien">
              Retour aux boosters
            </Link>
          </div>
        )}
      </Wrap>
    </div>
  );
}

export default function PageOuverture({ params }: PageProps<"/cards/boosters/ouvrir/[code]">) {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <Ouverture params={params} />
    </Suspense>
  );
}
