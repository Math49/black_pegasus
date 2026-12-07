import { Suspense } from "react";
import { exigerPermission } from "@/lib/garde";
import { nomCompte } from "@/domaine/comptes";
import { formaterDateLongue } from "@/domaine/dates";
import { peut } from "@/domaine/permissions";
import { lireDemandesBoosters, type StatutFiltreDemandes } from "@/services/boosters";
import { lireParametresSite } from "@/services/site";
import { EnTetePanel } from "@/composants/admin/EnTetePanel";
import { ChargementPanel } from "@/composants/admin/ChargementPanel";
import { DemandesBoosters } from "@/composants/admin/boosters/DemandesBoosters";
import { OngletsBoosters } from "@/composants/admin/boosters/OngletsBoosters";
import { GlassCard } from "@/composants/ui/GlassCard";
import { Seg } from "@/composants/ui/Seg";

export const metadata = { title: "Demandes de boosters" };

const STATUTS: { valeur: StatutFiltreDemandes; libelle: string; vide: string }[] = [
  { valeur: "NOUVELLE", libelle: "Nouvelles", vide: "Aucune demande en attente." },
  { valeur: "VALIDEE", libelle: "Validées", vide: "Aucune demande validée." },
  { valeur: "REFUSEE", libelle: "Refusées", vide: "Aucune demande refusée." },
];

async function Contenu({
  searchParams,
}: {
  searchParams: PageProps<"/admin/cards/boosters">["searchParams"];
}) {
  const compte = await exigerPermission("booster.traiter");
  const params = await searchParams;
  const statut =
    STATUTS.find((s) => s.valeur === String(params.statut ?? "").toUpperCase()) ?? STATUTS[0];
  const [{ demandes, compteurs }, p] = await Promise.all([
    lireDemandesBoosters(statut.valeur),
    lireParametresSite(),
  ]);
  const quand = (d: Date | null) => (d ? formaterDateLongue(d, p.fuseauServeur) : null);
  return (
    <>
      <EnTetePanel
        titre="Demandes de boosters"
        fil={[{ libelle: "Cards" }, { libelle: "Boosters" }, { libelle: "Demandes" }]}
      />
      <OngletsBoosters actif="demandes" role={compte.role} />
      <GlassCard variante="admin" className="flex flex-wrap items-center gap-3 px-4 py-3">
        <Seg
          libelle="Statut des demandes"
          valeur={statut.valeur}
          options={STATUTS.map((s) => ({
            valeur: s.valeur,
            libelle: s.libelle,
            compteur: compteurs[s.valeur] ?? 0,
            href: `/admin/cards/boosters?statut=${s.valeur.toLowerCase()}`,
          }))}
        />
      </GlassCard>
      <DemandesBoosters
        vide={statut.vide}
        peutAnnuler={peut(compte.role, "booster.annulerCode")}
        demandes={demandes.map((d) => ({
          id: d.id,
          numero: d.numero,
          statut: d.statut,
          creeLe: quand(d.creeLe)!,
          traiteeLe: quand(d.traiteeLe),
          traiteePar: d.traiteePar ? nomCompte(d.traiteePar) : null,
          client: `${d.prenom} ${d.nom}`,
          telephone: d.telephone,
          typeNom: d.typeNom,
          mode: d.mode,
          quantite: d.quantite,
          prixUnitaire: d.prixUnitaire,
          montant: d.montant,
          motifRefus: d.motifRefus,
          codes: d.codes.map((c) => ({
            id: c.id,
            code: c.code,
            statut: c.statut,
            carteNom: c.carteNom,
          })),
          recetteCloturee: d.mouvements.some(
            (m) => m.semaine.statut === "CLOTUREE" && !m.annulePar,
          ),
        }))}
      />
    </>
  );
}

export default function PageDemandesBoosters({ searchParams }: PageProps<"/admin/cards/boosters">) {
  return (
    <Suspense fallback={<ChargementPanel />}>
      <Contenu searchParams={searchParams} />
    </Suspense>
  );
}
