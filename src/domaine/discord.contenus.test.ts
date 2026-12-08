import { describe, expect, it } from "vitest";
import { modelesDiscordInitiaux } from "../../prisma/contenus";
import { TYPES, schemaModele, verifierModele } from "./discord";

describe("modèles Discord de départ", () => {
  it("couvrent chaque type et respectent ses variables", () => {
    expect(modelesDiscordInitiaux.map((m) => m.type).sort()).toEqual([...TYPES].sort());
    for (const { type, ...m } of modelesDiscordInitiaux) {
      expect(schemaModele.safeParse(m).success, type).toBe(true);
      expect(() => verifierModele(type, m)).not.toThrow();
    }
  });
});
