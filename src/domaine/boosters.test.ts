import { randomInt } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  ALPHABET_CODE,
  carteEligible,
  disponibilite,
  estCouleur,
  formaterCode,
  genererCode,
  jetonCouleur,
  montantDemande,
  motifVenteBoosters,
  normaliserCode,
  poidsEnPourcent,
  pourcentEnPoids,
  quantiteMaxDemande,
  schemaDemandeBooster,
  tirerCarte,
  verifierChances,
  verifierQuantite,
  verifierReserveBoosters,
  type CarteBooster,
} from "./boosters";
import { cleCompteurBoosters, numeroDemandeBooster } from "./numerotation";
import { pieceAbregee } from "./comptabilite";
import { estCategorieSysteme } from "./categories";
import { filialeImposee } from "./filiales";
import { peut } from "./permissions";

const carte = (p: Partial<CarteBooster> & { id: string }): CarteBooster => ({
  nom: p.id,
  stock: 1,
  visible: true,
  supprimee: false,
  rareteId: "commune",
  enEnchere: false,
  ...p,
});

describe("chances", () => {
  it("pourcentage saisi ↔ points de base", () => {
    expect(pourcentEnPoids("12,5")).toBe(1250);
    expect(pourcentEnPoids("0.25")).toBe(25);
    expect(pourcentEnPoids("100")).toBe(10_000);
    expect(pourcentEnPoids(" 7 ")).toBe(700);
    for (const invalide of ["", "abc", "100.01", "101", "1,234", "-5"])
      expect(pourcentEnPoids(invalide), invalide).toBeNull();
    expect(poidsEnPourcent(1250)).toBe("12,5 %");
    expect(poidsEnPourcent(10_000)).toBe("100 %");
    expect(poidsEnPourcent(33)).toBe("0,33 %");
  });

  it("total exactement 100 %, poids entiers, rareté unique", () => {
    expect(() =>
      verifierChances([
        { rareteId: "a", poids: 7000 },
        { rareteId: "b", poids: 3000 },
      ]),
    ).not.toThrow();
    expect(() => verifierChances([{ rareteId: "a", poids: 9999 }])).toThrow("99,99 %");
    expect(() =>
      verifierChances([
        { rareteId: "a", poids: 5000 },
        { rareteId: "a", poids: 5000 },
      ]),
    ).toThrow("deux fois");
    expect(() => verifierChances([{ rareteId: "a", poids: 10_000.5 }])).toThrow("invalide");
    expect(() =>
      verifierChances([
        { rareteId: "a", poids: -1 },
        { rareteId: "b", poids: 10_001 },
      ]),
    ).toThrow("invalide");
  });
});

describe("éligibilité et disponibilité", () => {
  it("normal : en stock, visible, avec rareté, hors enchère ; légendaire : épuisée", () => {
    expect(carteEligible(carte({ id: "a" }), "NORMAL")).toBe(true);
    expect(carteEligible(carte({ id: "a", stock: 0 }), "NORMAL")).toBe(false);
    expect(carteEligible(carte({ id: "a", enEnchere: true }), "NORMAL")).toBe(false);
    expect(carteEligible(carte({ id: "a", visible: false }), "NORMAL")).toBe(false);
    expect(carteEligible(carte({ id: "a", supprimee: true }), "NORMAL")).toBe(false);
    expect(carteEligible(carte({ id: "a", rareteId: null }), "NORMAL")).toBe(false);
    expect(carteEligible(carte({ id: "a", stock: 0 }), "LEGENDAIRE")).toBe(true);
    expect(carteEligible(carte({ id: "a", stock: 2 }), "LEGENDAIRE")).toBe(false);
    expect(carteEligible(carte({ id: "a", stock: 0, visible: false }), "LEGENDAIRE")).toBe(false);
  });

  it("normal : exemplaires éligibles moins codes réservés", () => {
    const cartes = [
      carte({ id: "a", stock: 3 }),
      carte({ id: "b", stock: 2 }),
      carte({ id: "c", stock: 4, visible: false }),
    ];
    expect(disponibilite("NORMAL", cartes, 0)).toEqual({ achetable: true, restant: 5 });
    expect(disponibilite("NORMAL", cartes, 4)).toEqual({ achetable: true, restant: 1 });
    expect(disponibilite("NORMAL", cartes, 5)).toEqual({ achetable: false, restant: 0 });
    expect(disponibilite("NORMAL", cartes, 9)).toEqual({ achetable: false, restant: 0 });
  });

  it("légendaire : achetable tant qu'une carte épuisée est éligible", () => {
    expect(disponibilite("LEGENDAIRE", [carte({ id: "a", stock: 0 })], 3)).toEqual({
      achetable: true,
      restant: null,
    });
    expect(disponibilite("LEGENDAIRE", [carte({ id: "a", stock: 1 })], 0).achetable).toBe(false);
  });

  it("quantité maximale d'une demande", () => {
    expect(quantiteMaxDemande(5, { achetable: true, restant: 2 })).toBe(2);
    expect(quantiteMaxDemande(5, { achetable: true, restant: 40 })).toBe(5);
    expect(quantiteMaxDemande(5, { achetable: true, restant: null })).toBe(5);
    expect(quantiteMaxDemande(5, { achetable: false, restant: 0 })).toBe(0);
    expect(() => verifierQuantite(1, 0)).toThrow("épuisé");
    expect(() => verifierQuantite(3, 2)).toThrow("2 boosters au maximum");
    expect(() => verifierQuantite(2, 1)).toThrow("1 booster au maximum");
    expect(() => verifierQuantite(2, 2)).not.toThrow();
  });

  it("garde-fou des ventes : le stock éligible couvre les codes réservés", () => {
    expect(() => verifierReserveBoosters(3, 3)).not.toThrow();
    expect(() => verifierReserveBoosters(2, 3)).toThrow("3 boosters non ouverts");
    expect(() => verifierReserveBoosters(0, 1)).toThrow("1 booster non ouvert");
  });
});

describe("tirage", () => {
  const chances = [
    { rareteId: "commune", poids: 7000 },
    { rareteId: "rare", poids: 2500 },
    { rareteId: "mythique", poids: 500 },
  ];
  const cartes = [
    carte({ id: "c1" }),
    carte({ id: "c2" }),
    carte({ id: "r1", rareteId: "rare" }),
    carte({ id: "m1", rareteId: "mythique" }),
  ];

  it("hasard déterministe : rareté par cumul des poids, puis carte", () => {
    const suite =
      (...v: number[]) =>
      () =>
        v.shift()!;
    expect(tirerCarte("NORMAL", chances, cartes, suite(0, 1)).carte.id).toBe("c2");
    expect(tirerCarte("NORMAL", chances, cartes, suite(6999, 0)).carte.id).toBe("c1");
    expect(tirerCarte("NORMAL", chances, cartes, suite(7000, 0)).carte.id).toBe("r1");
    expect(tirerCarte("NORMAL", chances, cartes, suite(9999, 0)).carte.id).toBe("m1");
  });

  it("une rareté sans carte éligible est retirée, les autres renormalisées", () => {
    const sansMythique = cartes.filter((c) => c.id !== "m1");
    const maxDemandes: number[] = [];
    const r = tirerCarte("NORMAL", chances, sansMythique, (max) => {
      maxDemandes.push(max);
      return max - 1;
    });
    expect(maxDemandes[0]).toBe(9500);
    expect(r.rareteId).toBe("rare");
    expect(r.poidsAppliques.map((p) => p.rareteId)).toEqual(["commune", "rare"]);
  });

  it("légendaire : seulement les cartes épuisées ; aucune → refus", () => {
    const melange = [carte({ id: "dispo" }), carte({ id: "epuisee", stock: 0 })];
    expect(tirerCarte("LEGENDAIRE", chances, melange, () => 0).carte.id).toBe("epuisee");
    expect(() => tirerCarte("LEGENDAIRE", chances, [carte({ id: "x" })], () => 0)).toThrow(
      "contactez la boutique",
    );
    expect(() =>
      tirerCarte("NORMAL", [{ rareteId: "rare", poids: 10_000 }], [carte({ id: "x" })], () => 0),
    ).toThrow("Aucune carte");
  });

  it("répartition conforme aux chances sur 100 000 tirages (écart < 1 point)", () => {
    const n = 100_000;
    const compte: Record<string, number> = { commune: 0, rare: 0, mythique: 0 };
    for (let i = 0; i < n; i++) compte[tirerCarte("NORMAL", chances, cartes, randomInt).rareteId]++;
    expect(Math.abs((compte.commune / n) * 100 - 70)).toBeLessThan(1);
    expect(Math.abs((compte.rare / n) * 100 - 25)).toBeLessThan(1);
    expect(Math.abs((compte.mythique / n) * 100 - 5)).toBeLessThan(1);
  });
});

describe("codes", () => {
  it("12 caractères de l'alphabet sans ambiguïté, affichés par blocs de 4", () => {
    const code = genererCode(randomInt);
    expect(code).toMatch(new RegExp(`^[${ALPHABET_CODE}]{12}$`));
    expect(ALPHABET_CODE).not.toMatch(/[01ILO]/);
    expect(formaterCode("ABCDEFGHJKMN")).toBe("ABCD-EFGH-JKMN");
    expect(genererCode(() => 0)).toBe("AAAAAAAAAAAA");
  });

  it("saisie : casse, espaces et tirets ignorés ; invalide → null", () => {
    expect(normaliserCode("abcd-efgh-jkmn")).toBe("ABCDEFGHJKMN");
    expect(normaliserCode(" ABCD EFGH JKMN ")).toBe("ABCDEFGHJKMN");
    expect(normaliserCode("ABCD-EFGH-JKM")).toBeNull();
    expect(normaliserCode("ABCD-EFGH-JKM0")).toBeNull();
    expect(normaliserCode("")).toBeNull();
  });
});

describe("demandes", () => {
  const valide = {
    typeBoosterId: "t",
    prenom: "Ada",
    nom: "Lovelace",
    telephone: "555-0123",
    quantite: "2",
  };
  it("formulaire public", () => {
    expect(schemaDemandeBooster.parse(valide).quantite).toBe(2);
    for (const champ of [
      { prenom: "A" },
      { nom: "" },
      { telephone: "5550123" },
      { quantite: "0" },
      { quantite: "51" },
      { quantite: "1.5" },
    ])
      expect(
        schemaDemandeBooster.safeParse({ ...valide, ...champ }).success,
        JSON.stringify(champ),
      ).toBe(false);
  });

  it("montant, motif, numérotation et catégorie système", () => {
    expect(montantDemande(250, 3)).toBe(750);
    expect(() => montantDemande(0, 1)).toThrow("Prix");
    expect(() => montantDemande(10, 0)).toThrow("Quantité");
    expect(() => montantDemande(Number.MAX_SAFE_INTEGER, 2)).toThrow("trop élevé");
    expect(
      motifVenteBoosters({ quantite: 2, typeNom: "Éclat", prenom: "Ada", nom: "Lovelace" }),
    ).toBe("Vente de boosters · 2 × Éclat · Ada Lovelace");
    expect(numeroDemandeBooster(2026, 3)).toBe("BPB-2026-0003");
    expect(cleCompteurBoosters(2026)).toBe("BPB-2026");
    expect(pieceAbregee("BPB-2026-0003")).toBe("BPB-0003");
    expect(estCategorieSysteme("VENTE_BOOSTERS")).toBe(true);
    expect(filialeImposee("VENTE_BOOSTERS")).toBe("BPC");
  });

  it("couleurs : jetons uniquement", () => {
    expect(estCouleur("violet")).toBe(true);
    expect(estCouleur("rouge")).toBe(false);
    expect(jetonCouleur("vert")).toBe("var(--bp-filiale-formation)");
    expect(jetonCouleur("inconnue")).toBe("var(--bp-or-charte)");
  });

  it("permissions : réglages administrateur, traitement équipe, FISC exclu", () => {
    expect(peut("ADMIN", "booster.regler")).toBe(true);
    expect(peut("GESTIONNAIRE", "booster.regler")).toBe(false);
    expect(peut("GESTIONNAIRE", "booster.traiter")).toBe(true);
    expect(peut("GESTIONNAIRE", "booster.annulerCode")).toBe(false);
    expect(peut("FISC", "booster.traiter")).toBe(false);
  });
});
