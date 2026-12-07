"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { actionOuvrirBooster } from "@/app/(public)/cards/boosters/actions";
import { jetonCouleur, type IntensiteRarete, type ModeBooster } from "@/domaine/boosters";
import { SachetBooster } from "@/composants/boosters/SachetBooster";
import { Button } from "@/composants/ui/Button";
import { Icon } from "@/composants/ui/Icon";
import { cx } from "@/lib/classes";
import { CarteRevelee } from "./CarteRevelee";
import { lireCouleurs, type CouleursScene, type PhaseScene } from "./couleursScene";

// Scène WebGL chargée seulement ici, jamais rendue côté serveur.
const SceneOuverture = dynamic(() => import("./SceneOuverture"), { ssr: false });

export type Resultat = {
  carteNom: string;
  photoUrl: string | null;
  intensite: IntensiteRarete;
};

/** WebGL disponible et animations non réduites : la scène 3D est jouée. */
function scene3DPossible() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Ouverture d'un booster : le sachet scellé attend une action explicite (bouton, ou clic sur
 * le sachet en 3D) ; le tirage a lieu côté serveur à ce moment-là. Repli CSS si la 3D n'est
 * pas possible ou si le code est déjà ouvert.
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
  resultatInitial: Resultat | null;
}) {
  const conteneur = useRef<HTMLDivElement>(null);
  const [resultat, setResultat] = useState<Resultat | null>(resultatInitial);
  const [phase, setPhase] = useState<PhaseScene>(resultatInitial ? "revele" : "scelle");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  // null : pas encore déterminé (rendu serveur), puis 3D ou CSS.
  const [couleurs3D, setCouleurs3D] = useState<CouleursScene | null | false>(null);
  // Fin de la mise en scène : le texte de la carte s'affiche.
  const [texteVisible, setTexteVisible] = useState(Boolean(resultatInitial));

  // Choix 3D ou CSS fait une seule fois, après l'hydratation (le serveur ne connaît ni WebGL
  // ni les préférences) : l'ouverture rafraîchit la page, le code arrive alors « ouvert », et
  // la mise en scène en cours ne doit pas changer de version.
  const decision = useRef({ couleur, dejaOuvert: Boolean(resultatInitial) });
  useEffect(() => {
    const { couleur: jeton, dejaOuvert } = decision.current;
    setCouleurs3D(
      !dejaOuvert && conteneur.current && scene3DPossible()
        ? lireCouleurs(conteneur.current, jetonCouleur(jeton))
        : false,
    );
  }, []);

  const en3D = Boolean(couleurs3D);

  const ouvrir = () =>
    demarrer(async () => {
      if (phase !== "scelle") return;
      setErreur(null);
      setPhase("attente");
      const r = await actionOuvrirBooster(code);
      if (!r.ok) {
        setErreur(r.erreur);
        setPhase("scelle");
        return;
      }
      setResultat(r.donnees);
      setPhase("dechirure");
      // Version CSS : la carte se retourne après la déchirure.
      if (!en3D)
        window.setTimeout(() => {
          setPhase("revele");
          setTexteVisible(true);
        }, 900);
    });

  return (
    <div ref={conteneur} className="flex w-full flex-col items-center gap-8">
      {en3D && couleurs3D ? (
        <div className="bp-scene-ouverture">
          <SceneOuverture
            phase={phase}
            couleurs={couleurs3D}
            typeNom={typeNom}
            illustrationUrl={illustrationUrl}
            photoUrl={resultat?.photoUrl ?? null}
            intensite={resultat?.intensite ?? "SOBRE"}
            onDechirer={ouvrir}
            onRevele={() => {
              setPhase("revele");
              setTexteVisible(true);
            }}
          />
        </div>
      ) : (
        <div
          className={cx("bp-ouverture", `bp-ouverture--${phase === "attente" ? "scelle" : phase}`)}
        >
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
      )}

      <div aria-live="polite" className="flex min-h-24 flex-col items-center gap-4 text-center">
        {texteVisible && resultat ? (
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
        ) : phase === "scelle" || phase === "attente" ? (
          <>
            <Button
              taille="site"
              icone="cadeau"
              onClick={ouvrir}
              disabled={enCours || phase === "attente"}
            >
              Déchirer le booster
            </Button>
            {en3D && (
              <span className="text-sm text-texte-doux">ou touchez le sachet pour l’ouvrir</span>
            )}
            {erreur && (
              <p role="alert" className="bp-erreur m-0">
                <Icon nom="alerte" taille={18} />
                {erreur}
              </p>
            )}
          </>
        ) : (
          <span className="text-sm text-texte-doux">Ouverture en cours…</span>
        )}
      </div>
    </div>
  );
}
