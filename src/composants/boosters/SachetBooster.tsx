import Image from "next/image";
import type { CSSProperties } from "react";
import { jetonCouleur, type ModeBooster } from "@/domaine/boosters";
import { cx } from "@/lib/classes";

/**
 * Sachet de booster généré (CONCEPTION-BOOSTERS D7) : feuille métallisée à la couleur du type,
 * bords sertis, logo Cards, nom et illustration facultative. Uniquement des jetons de couleur.
 * Purement visuel : l'inclinaison et les reflets animés sont ajoutés par l'appelant.
 */
export function SachetBooster({
  nom,
  couleur,
  mode,
  illustrationUrl,
  compact = false,
  className,
  style,
}: {
  nom: string;
  couleur: string;
  mode: ModeBooster;
  illustrationUrl?: string | null;
  /** Vignette (liste du panel) : textes réduits. */
  compact?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      aria-hidden="true"
      className={cx(
        "bp-sachet",
        mode === "LEGENDAIRE" && "bp-sachet--legendaire",
        compact && "bp-sachet--compact",
        className,
      )}
      style={{ "--sachet": jetonCouleur(couleur), ...style } as CSSProperties}
    >
      <span className="bp-sachet__sertissage bp-sachet__sertissage--haut" />
      <span className="bp-sachet__corps">
        <span className="bp-sachet__entete">
          <Image
            src="/images/logos/bp-cards.webp"
            alt=""
            width={44}
            height={44}
            className="size-9 object-contain"
          />
          <span className="bp-sachet__marque">Black Pégasus Cards</span>
        </span>
        <span className="bp-sachet__medaillon">
          {illustrationUrl ? (
            <Image
              src={illustrationUrl}
              alt=""
              fill
              sizes="160px"
              className="rounded-full object-cover"
              draggable={false}
            />
          ) : (
            <Image
              src="/images/logos/bp-cards.webp"
              alt=""
              fill
              sizes="160px"
              className="object-contain p-3"
            />
          )}
        </span>
        <span className="bp-sachet__nom">{nom}</span>
        <span className="bp-sachet__mention">
          {mode === "LEGENDAIRE" ? "Édition légendaire" : "1 carte à collectionner"}
        </span>
      </span>
      <span className="bp-sachet__sertissage bp-sachet__sertissage--bas" />
      <span className="bp-sachet__froisse" />
      <span className="bp-sachet__reflet" />
    </div>
  );
}
