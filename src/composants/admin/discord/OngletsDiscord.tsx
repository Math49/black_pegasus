import { peut } from "@/domaine/permissions";
import type { Role } from "@/domaine/types";
import { GlassCard } from "@/composants/ui/GlassCard";
import { Seg } from "@/composants/ui/Seg";

export type OngletDiscord = "annonces" | "serveurs" | "reglages";

/** Onglets de la section Discord du panel ; « Réglages » est réservé aux administrateurs. */
export function OngletsDiscord({ actif, role }: { actif: OngletDiscord; role: Role }) {
  const onglets = [
    { valeur: "annonces", libelle: "Annonces", href: "/admin/discord" },
    { valeur: "serveurs", libelle: "Serveurs", href: "/admin/discord/serveurs" },
    ...(peut(role, "discord.regler")
      ? [{ valeur: "reglages", libelle: "Réglages", href: "/admin/discord/reglages" }]
      : []),
  ];
  return (
    <GlassCard variante="admin" className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Seg libelle="Sections Discord" valeur={actif} options={onglets} />
    </GlassCard>
  );
}
