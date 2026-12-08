import { lireLienAbonnement } from "@/services/discordReglages";
import { cx } from "@/lib/classes";
import { Button } from "../ui/Button";

const EXPLICATION =
  "Ajoutez notre bot à votre serveur Discord, puis tapez /configurer pour choisir les annonces à recevoir et le salon.";

/** Bouton « S'abonner » : lien d'invitation du bot. Rien si le bot est désactivé. */
export async function AbonnementDiscord({
  variante,
  className,
}: {
  variante: "pied" | "encart";
  className?: string;
}) {
  const lien = await lireLienAbonnement();
  if (!lien) return null;
  const bouton = (
    <Button
      href={lien}
      target="_blank"
      rel="noopener noreferrer"
      variante={variante === "encart" ? "or" : "verre"}
      taille="site-petit"
      iconeFin="siteExterne"
    >
      S’abonner sur Discord
    </Button>
  );
  if (variante === "pied") {
    return (
      <div className={cx("flex min-w-0 flex-col items-start gap-3", className)}>
        <h2 className="m-0 mb-2 libelle text-texte-doux">Annonces Discord</h2>
        <p className="m-0 text-sm leading-relaxed text-texte-doux">{EXPLICATION}</p>
        {bouton}
      </div>
    );
  }
  return (
    <aside
      aria-labelledby="titre-abonnement"
      className={cx("glass-site flex flex-wrap items-center justify-between gap-5 p-5", className)}
    >
      <div className="flex max-w-[640px] flex-col gap-1">
        <h2 id="titre-abonnement" className="m-0 titre text-lg font-semibold">
          Nouvelles cartes, boosters et enchères sur votre Discord
        </h2>
        <p className="m-0 text-sm leading-relaxed text-texte-doux">{EXPLICATION}</p>
      </div>
      {bouton}
    </aside>
  );
}
