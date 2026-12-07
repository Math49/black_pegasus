import Image from "next/image";
import type { CSSProperties } from "react";
import { jetonCouleur, type ModeBooster } from "@/domaine/boosters";
import { cx } from "@/lib/classes";

/**
 * Sachet de booster : le visuel importé du type, en pleine page, avec reflet. Sans visuel
 * (types anciens), sachet généré : feuille métallisée à la couleur du type, logo Cards et nom.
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
  if (illustrationUrl)
    return (
      <div
        aria-hidden="true"
        className={cx(
          "bp-sachet bp-sachet--image",
          mode === "LEGENDAIRE" && "bp-sachet--legendaire",
          className,
        )}
        style={{ "--sachet": jetonCouleur(couleur), ...style } as CSSProperties}
      >
        <Image
          src={illustrationUrl}
          alt=""
          fill
          sizes={compact ? "96px" : "(max-width: 640px) 62vw, 280px"}
          className="object-cover"
          draggable={false}
          unoptimized={illustrationUrl.startsWith("blob:")}
        />
        <span className="bp-sachet__reflet" />
      </div>
    );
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
          <Image
            src="/images/logos/bp-cards.webp"
            alt=""
            fill
            sizes="160px"
            className="object-contain p-3"
          />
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
