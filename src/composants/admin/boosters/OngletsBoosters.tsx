import { peut } from "@/domaine/permissions";
import type { Role } from "@/domaine/types";
import { GlassCard } from "@/composants/ui/GlassCard";
import { Seg } from "@/composants/ui/Seg";

export type OngletBoosters = "demandes" | "ouvertures" | "reglages";

/** Onglets de la section Boosters du panel ; « Réglages » est réservé aux administrateurs. */
export function OngletsBoosters({ actif, role }: { actif: OngletBoosters; role: Role }) {
  const onglets = [
    { valeur: "demandes", libelle: "Demandes", href: "/admin/cards/boosters" },
    { valeur: "ouvertures", libelle: "Ouvertures", href: "/admin/cards/boosters/ouvertures" },
    ...(peut(role, "booster.regler")
      ? [{ valeur: "reglages", libelle: "Réglages", href: "/admin/cards/boosters/reglages" }]
      : []),
  ];
  return (
    <GlassCard variante="admin" className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Seg libelle="Sections des boosters" valeur={actif} options={onglets} />
    </GlassCard>
  );
}
