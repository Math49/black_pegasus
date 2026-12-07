// Types et lecture des couleurs de la scène d'ouverture : module léger, sans three.js, pour
// que la bibliothèque 3D ne soit chargée qu'avec la scène elle-même.

export type PhaseScene = "scelle" | "attente" | "dechirure" | "revele";

export type CouleursScene = {
  sachet: string;
  accent: string;
  or: string;
  noir: string;
  blanc: string;
  surface: string;
  police: string;
};

/** Lit la couleur calculée d'un jeton CSS dans le contexte donné (section de filiale). */
export function lireCouleurs(contexte: HTMLElement, jetonSachet: string): CouleursScene {
  const sonde = document.createElement("span");
  contexte.appendChild(sonde);
  const lire = (valeur: string) => {
    sonde.style.color = valeur;
    return getComputedStyle(sonde).color;
  };
  const couleurs = {
    sachet: lire(jetonSachet),
    accent: lire("var(--bp-accent)"),
    or: lire("var(--bp-or-charte)"),
    noir: lire("var(--bp-black)"),
    blanc: lire("var(--bp-blanc)"),
    surface: lire("var(--bp-surface)"),
    police: getComputedStyle(contexte).getPropertyValue("--bp-font-display").trim() || "sans-serif",
  };
  sonde.remove();
  return couleurs;
}
