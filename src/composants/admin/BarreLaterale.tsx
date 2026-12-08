import Image from "next/image";
import Link from "next/link";
import { deconnexion } from "@/app/admin/actions-session";
import { formaterJourCourt } from "@/domaine/dates";
import { pageAccueilPanel, peut } from "@/domaine/permissions";
import { exigerSession } from "@/lib/garde";
import { lireDonneesPanel } from "@/services/panel";
import { GlassCard } from "../ui/GlassCard";
import { Icon } from "../ui/Icon";
import { NavPanel, type LienPanel } from "./NavPanel";

function Cadre({ accueil, children }: { accueil: string; children: React.ReactNode }) {
  return (
    <GlassCard
      as="aside"
      variante="admin"
      aria-label="Navigation du panel"
      className="flex flex-[1_1_236px] flex-col gap-7 rounded-[24px] px-3 pt-[22px] pb-4 lg:sticky lg:top-5 lg:h-[calc(100dvh-40px)] lg:max-w-[256px] lg:overflow-y-auto"
    >
      <Link href={accueil} className="flex items-center gap-3 px-2 text-texte">
        <Image src="/images/bp-logo.png" alt="" width={42} height={42} className="object-contain" />
        <span className="flex flex-col gap-[3px]">
          <span className="texte-or mot-symbole text-[13px]">BLACK PÉGASUS</span>
          <span className="libelle text-[9.5px] tracking-[0.2em]">Administration</span>
          <span className="sr-only">– Accueil du panel</span>
        </span>
      </Link>
      {children}
    </GlassCard>
  );
}

export async function BarreLaterale() {
  const [compte, d] = await Promise.all([exigerSession(), lireDonneesPanel()]);
  const r = compte.role;
  // Navigation groupée par filiale (docs/REFONTE-ADMIN.md § 1) ; chaque entrée suit les permissions.
  const entrees: (LienPanel & { visible: boolean })[] = [
    {
      groupe: "Groupe",
      href: "/admin",
      libelle: "Tableau de bord",
      icone: "tableauDeBord",
      visible: peut(r, "tableauDeBord.consulter"),
    },
    {
      groupe: "Groupe",
      href: "/admin/solde",
      libelle: "Solde",
      icone: "solde",
      visible: peut(r, "solde.consulter"),
    },
    {
      groupe: "Groupe",
      href: "/admin/comptabilite",
      libelle: "Comptabilité",
      icone: "balance",
      visible: peut(r, "comptabilite.consulter"),
    },
    {
      groupe: "Location",
      href: "/admin/vehicules",
      libelle: "Véhicules",
      icone: "avion",
      compteur: d.vehicules,
      visible: peut(r, "vehicule.consulter"),
    },
    {
      groupe: "Location",
      href: "/admin/contrats",
      libelle: "Contrats",
      icone: "contrat",
      ...(d.retards > 0 && {
        compteur: `${d.retards} retard${d.retards > 1 ? "s" : ""}`,
        compteurAlerte: true,
      }),
      visible: peut(r, "contrat.consulter"),
    },
    {
      groupe: "Formation",
      href: "/admin/formation/permis",
      libelle: "Permis",
      icone: "diplome",
      visible: peut(r, "formation.gerer"),
    },
    {
      groupe: "Formation",
      href: "/admin/formation/demandes",
      libelle: "Demandes",
      icone: "discussion",
      compteur: d.demandesNouvelles || undefined,
      visible: peut(r, "demande.consulter"),
    },
    {
      groupe: "Cards",
      href: "/admin/cards",
      libelle: "Cartes",
      icone: "couches",
      visible: peut(r, "cards.gerer"),
    },
    {
      groupe: "Cards",
      href: "/admin/cards/ventes",
      libelle: "Ventes",
      icone: "etiquette",
      visible: peut(r, "vente.consulter"),
    },
    {
      groupe: "Cards",
      href: "/admin/cards/boosters",
      libelle: "Boosters",
      icone: "cadeau",
      compteur: d.demandesBoosters || undefined,
      visible: peut(r, "booster.traiter"),
    },
    {
      groupe: "Administration",
      href: "/admin/comptes",
      libelle: "Comptes",
      icone: "personnes",
      visible: peut(r, "compte.gerer"),
    },
    {
      groupe: "Administration",
      href: "/admin/discord/reglages",
      libelle: "Discord",
      icone: "discussion",
      visible: peut(r, "discord.regler"),
    },
    {
      groupe: "Administration",
      href: "/admin/parametres",
      libelle: "Paramètres",
      icone: "reglages",
      visible: peut(r, "parametres.gerer"),
    },
  ];
  const liens: LienPanel[] = entrees.filter((e) => e.visible);
  const ouverte = d.semaine.statut === "OUVERTE";

  return (
    <Cadre accueil={pageAccueilPanel(r)}>
      <NavPanel liens={liens} />
      <div className="mt-auto flex flex-col gap-2.5">
        <Link
          href="/admin/comptabilite"
          className="flex items-center gap-3 rounded-[14px] border border-[var(--bp-trait-8)] bg-[var(--bp-voile-4)] p-3.5 text-texte hover:border-[var(--bp-trait-18)]"
        >
          <Icon nom={ouverte ? "cadenasOuvert" : "cadenas"} taille={18} className="text-argent-1" />
          <span className="flex flex-col gap-0.5">
            <span className="text-[13px] font-bold">
              Semaine {d.semaine.numero} · {ouverte ? "ouverte" : "clôturée"}
            </span>
            <span className="text-xs text-texte-attenue">
              {ouverte
                ? `Clôture ${formaterJourCourt(d.semaine.ouvertureCloture, d.fuseau)}`
                : "Registre verrouillé"}
            </span>
          </span>
        </Link>
        <Link href="/" className="bp-nv">
          <Icon nom="siteExterne" taille={18} />
          Voir le site public
        </Link>
        <form action={deconnexion}>
          <button
            type="submit"
            className="bp-nv w-full cursor-pointer border-0 bg-transparent text-left font-[inherit]"
          >
            <Icon nom="deconnexion" taille={18} />
            Déconnexion
          </button>
        </form>
      </div>
    </Cadre>
  );
}

/** Squelette pendant le chargement de la session. */
export function BarreLateraleSquelette() {
  return (
    <Cadre accueil="/admin">
      <span />
    </Cadre>
  );
}
