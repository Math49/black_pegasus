import { Suspense } from "react";
import { nomCompte } from "@/domaine/comptes";
import type { TypeMessageDiscord } from "@/domaine/discord";
import { peut } from "@/domaine/permissions";
import { exigerPermission } from "@/lib/garde";
import { lireParametresDiscord } from "@/services/discordReglages";
import { lireServeurs, type FiltreServeurs } from "@/services/discordServeurs";
import { EnTetePanel } from "@/composants/admin/EnTetePanel";
import { ChargementPanel } from "@/composants/admin/ChargementPanel";
import { OngletsDiscord } from "@/composants/admin/discord/OngletsDiscord";
import { ServeursDiscord } from "@/composants/admin/discord/ServeursDiscord";
import { GlassCard } from "@/composants/ui/GlassCard";
import { Seg } from "@/composants/ui/Seg";

export const metadata = { title: "Serveurs Discord" };

const FILTRES: { valeur: FiltreServeurs; libelle: string; vide: string }[] = [
  {
    valeur: "presents",
    libelle: "Présents",
    vide: "Le bot n’a encore été ajouté à aucun serveur.",
  },
  { valeur: "partis", libelle: "Partis", vide: "Aucun serveur n’a retiré le bot." },
  { valeur: "bloques", libelle: "Bloqués", vide: "Aucun serveur bloqué." },
];

async function Contenu({
  searchParams,
}: {
  searchParams: PageProps<"/admin/discord/serveurs">["searchParams"];
}) {
  const compte = await exigerPermission("discord.consulter");
  const params = await searchParams;
  const filtre = FILTRES.find((f) => f.valeur === params.filtre) ?? FILTRES[0]!;
  const [{ serveurs, compteurs }, p] = await Promise.all([
    lireServeurs(filtre.valeur),
    lireParametresDiscord(),
  ]);
  const iso = (d: Date | null) => d?.toISOString() ?? null;
  return (
    <>
      <EnTetePanel
        titre="Serveurs Discord"
        fil={[{ libelle: "Discord" }, { libelle: "Serveurs" }]}
      />
      <OngletsDiscord actif="serveurs" role={compte.role} />
      <GlassCard variante="admin" className="flex flex-wrap items-center gap-3 px-4 py-3">
        <Seg
          libelle="Serveurs affichés"
          valeur={filtre.valeur}
          options={FILTRES.map((f) => ({
            valeur: f.valeur,
            libelle: f.libelle,
            compteur: compteurs[f.valeur],
            href: `/admin/discord/serveurs?filtre=${f.valeur}`,
          }))}
        />
      </GlassCard>
      <ServeursDiscord
        vide={filtre.vide}
        peutBloquer={peut(compte.role, "discord.bloquer")}
        serveurs={serveurs.map((s) => ({
          guildId: s.guildId,
          nom: s.nom,
          icone: s.icone,
          membres: s.membres,
          ajouteLe: s.ajouteLe.toISOString(),
          retireLe: iso(s.retireLe),
          bloque: s.bloque,
          bloqueLe: iso(s.bloqueLe),
          bloquePar: s.bloquePar ? nomCompte(s.bloquePar) : null,
          staff: s.guildId === p.serveurStaffId,
          abonnements: s.abonnements.map((a) => ({ ...a, type: a.type as TypeMessageDiscord })),
        }))}
      />
    </>
  );
}

export default function PageServeursDiscord(props: PageProps<"/admin/discord/serveurs">) {
  return (
    <Suspense fallback={<ChargementPanel />}>
      <Contenu searchParams={props.searchParams} />
    </Suspense>
  );
}
