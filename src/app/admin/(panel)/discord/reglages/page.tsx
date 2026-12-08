import { Suspense } from "react";
import { exigerPermission } from "@/lib/garde";
import { prisma } from "@/lib/prisma";
import { lireReglagesDiscord, lireSalonsEtRoles } from "@/services/discordReglages";
import { EnTetePanel } from "@/composants/admin/EnTetePanel";
import { ChargementPanel } from "@/composants/admin/ChargementPanel";
import { OngletsDiscord } from "@/composants/admin/discord/OngletsDiscord";
import { ReglagesDiscord } from "@/composants/admin/discord/ReglagesDiscord";

export const metadata = { title: "Réglages Discord" };

async function Contenu() {
  const compte = await exigerPermission("discord.regler");
  const [r, groupe] = await Promise.all([
    lireReglagesDiscord(),
    prisma.parametres.findUnique({ where: { id: 1 }, select: { fuseauServeur: true } }),
  ]);
  const listes = await lireSalonsEtRoles(r.parametres.serveurStaffId);
  return (
    <>
      <EnTetePanel
        titre="Réglages Discord"
        fil={[{ libelle: "Discord" }, { libelle: "Réglages" }]}
      />
      <OngletsDiscord actif="reglages" role={compte.role} />
      <ReglagesDiscord
        parametres={r.parametres}
        etat={{ ...r.etat, vuLe: r.etat.vuLe?.toISOString() ?? null }}
        file={r.file}
        modeles={r.modeles}
        salons={listes?.salons ?? null}
        roles={listes?.roles ?? null}
        fuseau={groupe?.fuseauServeur ?? "Europe/Paris"}
        baseUrl={process.env.AUTH_URL ?? ""}
      />
    </>
  );
}

export default function PageReglagesDiscord() {
  return (
    <Suspense fallback={<ChargementPanel />}>
      <Contenu />
    </Suspense>
  );
}
