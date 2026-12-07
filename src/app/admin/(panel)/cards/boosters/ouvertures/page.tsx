import { Suspense } from "react";
import { exigerPermission } from "@/lib/garde";
import { nomCompte } from "@/domaine/comptes";
import { formaterDateLongue } from "@/domaine/dates";
import { lireOuvertures } from "@/services/boosters";
import { lireParametresSite } from "@/services/site";
import { EnTetePanel } from "@/composants/admin/EnTetePanel";
import { ChargementPanel } from "@/composants/admin/ChargementPanel";
import { OngletsBoosters } from "@/composants/admin/boosters/OngletsBoosters";
import { OuverturesBoosters } from "@/composants/admin/boosters/OuverturesBoosters";
import { GlassCard } from "@/composants/ui/GlassCard";
import { Seg } from "@/composants/ui/Seg";

export const metadata = { title: "Boosters ouverts" };

async function Contenu({
  searchParams,
}: {
  searchParams: PageProps<"/admin/cards/boosters/ouvertures">["searchParams"];
}) {
  const compte = await exigerPermission("booster.traiter");
  const remises = (await searchParams).filtre === "remises";
  const [{ codes, aRemettre, remises: nbRemises }, p] = await Promise.all([
    lireOuvertures(!remises),
    lireParametresSite(),
  ]);
  return (
    <>
      <EnTetePanel
        titre="Boosters ouverts"
        fil={[{ libelle: "Cards" }, { libelle: "Boosters" }, { libelle: "Ouvertures" }]}
      />
      <OngletsBoosters actif="ouvertures" role={compte.role} />
      <GlassCard variante="admin" className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Seg
            libelle="Remise des cartes"
            valeur={remises ? "remises" : "aRemettre"}
            options={[
              {
                valeur: "aRemettre",
                libelle: "À remettre",
                compteur: aRemettre,
                href: "/admin/cards/boosters/ouvertures",
              },
              {
                valeur: "remises",
                libelle: "Remises",
                compteur: nbRemises,
                href: "/admin/cards/boosters/ouvertures?filtre=remises",
              },
            ]}
          />
          <p className="m-0 text-sm text-texte-doux">
            La rareté est interne : ne la communiquez pas au client.
          </p>
        </div>
        <OuverturesBoosters
          ouvertures={codes.map((c) => ({
            id: c.id,
            code: c.code,
            ouvertLe: formaterDateLongue(c.ouvertLe!, p.fuseauServeur),
            numero: c.demande.numero,
            client: `${c.demande.prenom} ${c.demande.nom}`,
            telephone: c.demande.telephone,
            typeNom: c.demande.typeNom,
            carteNom: c.carteNom ?? "",
            rareteNom: c.rareteNom ?? "",
            rareteCouleur: c.carte?.rarete?.couleur ?? null,
            remise: c.remiseLe
              ? `Remise ${formaterDateLongue(c.remiseLe, p.fuseauServeur)}${c.remisePar ? ` par ${nomCompte(c.remisePar)}` : ""}`
              : null,
          }))}
        />
      </GlassCard>
    </>
  );
}

export default function PageOuverturesBoosters({
  searchParams,
}: PageProps<"/admin/cards/boosters/ouvertures">) {
  return (
    <Suspense fallback={<ChargementPanel />}>
      <Contenu searchParams={searchParams} />
    </Suspense>
  );
}
