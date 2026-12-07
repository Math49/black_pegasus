import Image from "next/image";
import type { IntensiteRarete } from "@/domaine/boosters";
import { ImageProtegee } from "../ImageProtegee";

/**
 * Face de la carte gagnée : photo filigranée (protégée) ou visuel par défaut. L'intensité de
 * la rareté règle le halo (D6) sans jamais nommer la rareté.
 */
export function CarteRevelee({
  nom,
  photoUrl,
  intensite,
}: {
  nom: string;
  photoUrl: string | null;
  intensite: IntensiteRarete;
}) {
  return (
    <div className="bp-carte-revelee" data-intensite={intensite}>
      <div className="bp-carte-revelee__face">
        {photoUrl ? (
          <ImageProtegee>
            <Image
              src={photoUrl}
              alt={`Carte ${nom}`}
              fill
              draggable={false}
              sizes="320px"
              className="object-cover"
            />
          </ImageProtegee>
        ) : (
          <span
            className="absolute inset-0 flex items-center justify-center"
            style={{
              background:
                "radial-gradient(70% 55% at 50% 35%, var(--bp-or-35), transparent 70%), var(--bp-surface)",
            }}
          >
            <Image
              src="/images/logos/bp-cards.webp"
              alt=""
              width={160}
              height={160}
              className="w-1/2 opacity-90"
            />
          </span>
        )}
        <span className="bp-carte-revelee__reflet" aria-hidden="true" />
      </div>
    </div>
  );
}
