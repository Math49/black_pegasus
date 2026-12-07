"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { actionOuvrirBooster } from "@/app/(public)/cards/boosters/actions";
import type { IntensiteRarete, ModeBooster } from "@/domaine/boosters";
import { SachetBooster } from "@/composants/boosters/SachetBooster";
import { Button } from "@/composants/ui/Button";
import { Icon } from "@/composants/ui/Icon";
import { cx } from "@/lib/classes";
import { CarteRevelee } from "./CarteRevelee";

export type Resultat = {
  carteNom: string;
  photoUrl: string | null;
  intensite: IntensiteRarete;
};

/**
 * Ouverture d'un booster (version CSS) : le sachet scellé attend une action explicite, se
 * déchire, puis la carte se retourne. Le tirage a lieu côté serveur à ce moment-là.
 */
export function OuvertureBooster({
  code,
  typeNom,
  mode,
  couleur,
  illustrationUrl,
  resultatInitial,
}: {
  code: string;
  typeNom: string;
  mode: ModeBooster;
  couleur: string;
  illustrationUrl: string | null;
  /** Code déjà ouvert : la carte gagnée s'affiche directement. */
  resultatInitial: Resultat | null;
}) {
  const [resultat, setResultat] = useState<Resultat | null>(resultatInitial);
  const [phase, setPhase] = useState<"scelle" | "dechirure" | "revele">(
    resultatInitial ? "revele" : "scelle",
  );
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  const ouvrir = () =>
    demarrer(async () => {
      setErreur(null);
      setPhase("dechirure");
      const r = await actionOuvrirBooster(code);
      if (!r.ok) {
        setErreur(r.erreur);
        setPhase("scelle");
        return;
      }
      setResultat(r.donnees);
      // Laisse jouer la déchirure avant le retournement de la carte.
      window.setTimeout(() => setPhase("revele"), 900);
    });

  return (
    <div className="flex flex-col items-center gap-8">
      <div className={cx("bp-ouverture", `bp-ouverture--${phase}`)}>
        {phase !== "revele" && (
          <div className="bp-ouverture__sachet">
            <SachetBooster
              nom={typeNom}
              couleur={couleur}
              mode={mode}
              illustrationUrl={illustrationUrl}
            />
          </div>
        )}
        {phase === "revele" && resultat && (
          <div className="bp-ouverture__carte">
            <CarteRevelee
              nom={resultat.carteNom}
              photoUrl={resultat.photoUrl}
              intensite={resultat.intensite}
            />
          </div>
        )}
      </div>

      <div aria-live="polite" className="flex min-h-24 flex-col items-center gap-4 text-center">
        {phase === "revele" && resultat ? (
          <>
            <span className="libelle text-or-texte">Votre carte</span>
            <h2 className="m-0 titre text-[clamp(28px,4vw,44px)] leading-tight font-semibold">
              {resultat.carteNom}
            </h2>
            <p className="m-0 max-w-[460px] text-texte-doux">
              Présentez ce code à la boutique Black Pégasus Cards pour recevoir votre carte en jeu.
            </p>
            <Link href="/cards/boosters" className="bp-nav-lien">
              Retour aux boosters
            </Link>
          </>
        ) : (
          <>
            <Button
              taille="site"
              icone="cadeau"
              onClick={ouvrir}
              disabled={enCours || phase === "dechirure"}
            >
              Déchirer le booster
            </Button>
            {erreur && (
              <p role="alert" className="bp-erreur m-0">
                <Icon nom="alerte" taille={18} />
                {erreur}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
