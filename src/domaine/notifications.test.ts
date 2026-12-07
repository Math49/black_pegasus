import { describe, expect, it } from "vitest";
import {
  depuisHeureServeur,
  formaterDateLongue,
  formaterHeure,
  formaterJourCourt,
  salutation,
} from "./dates";
import { formaterDuree, notificationsPanel } from "./notifications";
import { decisionConnexion, LIBELLES_ROLE } from "./permissions";

const PARIS = "Europe/Paris";
const h = (t: string) => depuisHeureServeur(t, PARIS);

describe("notifications de Formation", () => {
  it.each([0, 1, 2])("signale %i demandes sans coordonnées personnelles", (nombre) => {
    const resultat = notificationsPanel({
      contratsEnCours: [],
      semainePrecedenteOuverte: null,
      depensesSansJustificatif: [],
      maintenant: h("2026-10-24T21:40"),
      fuseau: PARIS,
      demandesFormationNouvelles: nombre,
    });
    expect(resultat).toEqual(
      nombre === 0
        ? []
        : [
            {
              cle: "formation",
              type: "formation",
              message: `${nombre} demande${nombre > 1 ? "s" : ""} de formation`,
              href: "/admin/formation/demandes",
            },
          ],
    );
  });
});

describe("notificationsPanel", () => {
  it("enchères à conclure et offres récentes (R-5)", () => {
    const n = notificationsPanel({
      contratsEnCours: [],
      semainePrecedenteOuverte: null,
      depensesSansJustificatif: [],
      maintenant: h("2026-10-24T21:40"),
      fuseau: PARIS,
      encheresAConclure: [{ id: "e1", carte: "Licorne" }],
      offresRecentes: 3,
    });
    expect(n).toEqual([
      {
        cle: "enchere:e1",
        type: "enchere",
        message: "Enchère terminée sur Licorne : à conclure",
        href: "/admin/cards/encheres/e1",
      },
      {
        cle: "offres",
        type: "enchere",
        message: "3 nouvelles offres d’enchère (24 h)",
        href: "/admin/cards",
      },
    ]);
    expect(
      notificationsPanel({
        contratsEnCours: [],
        semainePrecedenteOuverte: null,
        depensesSansJustificatif: [],
        maintenant: h("2026-10-24T21:40"),
        fuseau: PARIS,
        offresRecentes: 1,
      })[0].message,
    ).toBe("1 nouvelle offre d’enchère (24 h)");
  });

  it("boosters : demandes à traiter et cartes à remettre", () => {
    const base = {
      contratsEnCours: [],
      semainePrecedenteOuverte: null,
      depensesSansJustificatif: [],
      maintenant: h("2026-10-24T21:40"),
      fuseau: PARIS,
    };
    expect(notificationsPanel({ ...base, demandesBoosters: 2, boostersARemettre: 1 })).toEqual([
      {
        cle: "boosters",
        type: "booster",
        message: "2 demandes de boosters à traiter",
        href: "/admin/cards/boosters",
      },
      {
        cle: "boosters-remise",
        type: "booster",
        message: "1 carte de booster à remettre",
        href: "/admin/cards/boosters/ouvertures",
      },
    ]);
    expect(
      notificationsPanel({ ...base, demandesBoosters: 1, boostersARemettre: 3 }).map(
        (n) => n.message,
      ),
    ).toEqual(["1 demande de boosters à traiter", "3 cartes de booster à remettre"]);
  });

  const contrats = [
    { numero: "CTR-2026-0038", clientNom: "Kenji Mori", finPrevue: h("2026-10-24T22:00") },
    { numero: "CTR-2026-0041", clientNom: "Marisol Vega", finPrevue: h("2026-10-24T20:30") },
    { numero: "CTR-2026-0039", clientNom: "Chen Wu", finPrevue: h("2026-10-24T21:00") },
  ];

  it("retards triés, semaine précédente ouverte, dépenses sans justificatif", () => {
    expect(
      notificationsPanel({
        contratsEnCours: contrats,
        semainePrecedenteOuverte: 42,
        depensesSansJustificatif: ["OP-43-021", "OP-43-027"],
        maintenant: h("2026-10-24T21:40"),
        fuseau: PARIS,
      }),
    ).toEqual([
      {
        cle: "retard:CTR-2026-0041",
        type: "retard",
        message: "CTR-2026-0041 · Marisol Vega : retard de 1 h 10",
        href: "/admin/contrats",
      },
      {
        cle: "retard:CTR-2026-0039",
        type: "retard",
        message: "CTR-2026-0039 · Chen Wu : retard de 40 min",
        href: "/admin/contrats",
      },
      {
        cle: "semaine",
        type: "semaine",
        message: "La semaine 42 n’est pas encore clôturée",
        href: "/admin/comptabilite",
      },
      {
        cle: "justificatifs",
        type: "justificatif",
        message: "2 dépenses sans justificatif (OP-43-021, OP-43-027)",
        href: "/admin/solde",
      },
    ]);
  });

  it("une seule dépense, rien d'autre", () => {
    const n = notificationsPanel({
      contratsEnCours: [],
      semainePrecedenteOuverte: null,
      depensesSansJustificatif: ["OP-43-021"],
      maintenant: h("2026-10-24T21:40"),
      fuseau: PARIS,
    });
    expect(n.map((x) => x.message)).toEqual(["OP-43-021 : dépense sans justificatif"]);
  });

  it("aucune notification", () => {
    expect(
      notificationsPanel({
        contratsEnCours: contrats,
        semainePrecedenteOuverte: null,
        depensesSansJustificatif: [],
        maintenant: h("2026-10-24T20:00"),
        fuseau: PARIS,
      }),
    ).toEqual([]);
  });

  it("durées", () => {
    expect(formaterDuree(0)).toBe("0 min");
    expect(formaterDuree(40)).toBe("40 min");
    expect(formaterDuree(60)).toBe("1 h");
    expect(formaterDuree(70)).toBe("1 h 10");
    expect(formaterDuree(605)).toBe("10 h 05");
  });
});

describe("dates du panel", () => {
  it("formats", () => {
    expect(formaterDateLongue(h("2026-10-24T21:40"), PARIS)).toBe("samedi 24 octobre 2026 · 21:40");
    expect(formaterJourCourt(h("2026-10-25T00:00"), PARIS)).toBe("dimanche 25/10");
    expect(formaterHeure(h("2026-10-25T08:05"), PARIS)).toBe("08:05");
  });

  it("salutation", () => {
    expect(salutation(h("2026-10-24T21:40"), PARIS)).toBe("Bonsoir");
    expect(salutation(h("2026-10-24T04:59"), PARIS)).toBe("Bonsoir");
    expect(salutation(h("2026-10-24T05:00"), PARIS)).toBe("Bonjour");
    expect(salutation(h("2026-10-24T17:59"), PARIS)).toBe("Bonjour");
  });
});

describe("connexion", () => {
  it("décision selon le compte (HANDOFF § 7.10)", () => {
    expect(decisionConnexion(null)).toBe("inconnu");
    expect(decisionConnexion({ actif: false })).toBe("inactif");
    expect(decisionConnexion({ actif: true })).toBe("autorise");
  });

  it("libellés des rôles", () => {
    expect(LIBELLES_ROLE.ADMIN).toBe("Administrateur");
    expect(LIBELLES_ROLE.GESTIONNAIRE).toBe("Gestionnaire");
  });
});
