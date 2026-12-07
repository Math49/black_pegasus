-- CreateEnum
CREATE TYPE "ModeBooster" AS ENUM ('NORMAL', 'LEGENDAIRE');

-- CreateEnum
CREATE TYPE "IntensiteRarete" AS ENUM ('SOBRE', 'BRILLANT', 'SPECTACULAIRE');

-- CreateEnum
CREATE TYPE "StatutDemandeBooster" AS ENUM ('NOUVELLE', 'VALIDEE', 'REFUSEE');

-- CreateEnum
CREATE TYPE "StatutCodeBooster" AS ENUM ('A_OUVRIR', 'OUVERT', 'ANNULE');

-- AlterTable
ALTER TABLE "Carte" ADD COLUMN     "rareteId" TEXT;

-- AlterTable
ALTER TABLE "Mouvement" ADD COLUMN     "demandeBoosterId" TEXT;

-- CreateTable
CREATE TABLE "Rarete" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "couleur" TEXT NOT NULL,
    "intensite" "IntensiteRarete" NOT NULL DEFAULT 'SOBRE',
    "ordre" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Rarete_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TypeBooster" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "prix" INTEGER NOT NULL,
    "mode" "ModeBooster" NOT NULL,
    "couleur" TEXT NOT NULL,
    "illustration" TEXT,
    "quantiteMaxParDemande" INTEGER NOT NULL DEFAULT 5,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "supprimeLe" TIMESTAMP(3),

    CONSTRAINT "TypeBooster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChanceBooster" (
    "typeBoosterId" TEXT NOT NULL,
    "rareteId" TEXT NOT NULL,
    "poids" INTEGER NOT NULL,

    CONSTRAINT "ChanceBooster_pkey" PRIMARY KEY ("typeBoosterId","rareteId")
);

-- CreateTable
CREATE TABLE "DemandeBooster" (
    "id" TEXT NOT NULL,
    "numero" TEXT,
    "typeBoosterId" TEXT NOT NULL,
    "typeNom" TEXT NOT NULL,
    "mode" "ModeBooster" NOT NULL,
    "prixUnitaire" INTEGER NOT NULL,
    "quantite" INTEGER NOT NULL,
    "montant" INTEGER NOT NULL,
    "prenom" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "telephone" TEXT NOT NULL,
    "statut" "StatutDemandeBooster" NOT NULL DEFAULT 'NOUVELLE',
    "motifRefus" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL,
    "traiteeLe" TIMESTAMP(3),
    "traiteeParId" TEXT,

    CONSTRAINT "DemandeBooster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CodeBooster" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "demandeId" TEXT NOT NULL,
    "mode" "ModeBooster" NOT NULL,
    "statut" "StatutCodeBooster" NOT NULL DEFAULT 'A_OUVRIR',
    "ouvertLe" TIMESTAMP(3),
    "carteId" TEXT,
    "carteNom" TEXT,
    "rareteNom" TEXT,
    "intensite" "IntensiteRarete",
    "remiseLe" TIMESTAMP(3),
    "remiseParId" TEXT,
    "annuleLe" TIMESTAMP(3),
    "annuleParId" TEXT,

    CONSTRAINT "CodeBooster_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Rarete_nom_key" ON "Rarete"("nom");

-- CreateIndex
CREATE UNIQUE INDEX "DemandeBooster_numero_key" ON "DemandeBooster"("numero");

-- CreateIndex
CREATE INDEX "DemandeBooster_statut_creeLe_idx" ON "DemandeBooster"("statut", "creeLe");

-- CreateIndex
CREATE UNIQUE INDEX "CodeBooster_code_key" ON "CodeBooster"("code");

-- CreateIndex
CREATE INDEX "CodeBooster_demandeId_idx" ON "CodeBooster"("demandeId");

-- CreateIndex
CREATE INDEX "CodeBooster_statut_mode_idx" ON "CodeBooster"("statut", "mode");

-- CreateIndex
CREATE INDEX "CodeBooster_statut_ouvertLe_idx" ON "CodeBooster"("statut", "ouvertLe");

-- CreateIndex
CREATE INDEX "Mouvement_demandeBoosterId_idx" ON "Mouvement"("demandeBoosterId");

-- AddForeignKey
ALTER TABLE "Mouvement" ADD CONSTRAINT "Mouvement_demandeBoosterId_fkey" FOREIGN KEY ("demandeBoosterId") REFERENCES "DemandeBooster"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Carte" ADD CONSTRAINT "Carte_rareteId_fkey" FOREIGN KEY ("rareteId") REFERENCES "Rarete"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChanceBooster" ADD CONSTRAINT "ChanceBooster_typeBoosterId_fkey" FOREIGN KEY ("typeBoosterId") REFERENCES "TypeBooster"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChanceBooster" ADD CONSTRAINT "ChanceBooster_rareteId_fkey" FOREIGN KEY ("rareteId") REFERENCES "Rarete"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemandeBooster" ADD CONSTRAINT "DemandeBooster_typeBoosterId_fkey" FOREIGN KEY ("typeBoosterId") REFERENCES "TypeBooster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemandeBooster" ADD CONSTRAINT "DemandeBooster_traiteeParId_fkey" FOREIGN KEY ("traiteeParId") REFERENCES "Compte"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodeBooster" ADD CONSTRAINT "CodeBooster_demandeId_fkey" FOREIGN KEY ("demandeId") REFERENCES "DemandeBooster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodeBooster" ADD CONSTRAINT "CodeBooster_carteId_fkey" FOREIGN KEY ("carteId") REFERENCES "Carte"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodeBooster" ADD CONSTRAINT "CodeBooster_remiseParId_fkey" FOREIGN KEY ("remiseParId") REFERENCES "Compte"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodeBooster" ADD CONSTRAINT "CodeBooster_annuleParId_fkey" FOREIGN KEY ("annuleParId") REFERENCES "Compte"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Catégorie système de la recette des boosters (CONCEPTION-BOOSTERS D5), en fin de liste.
INSERT INTO "CategorieMouvement" ("id", "nom", "sens", "filiale", "justificatifObligatoire", "systeme", "ordre")
SELECT 'VENTE_BOOSTERS', 'Vente de boosters', 'ENTREE', 'BPC', false, true,
       COALESCE(MAX("ordre"), 0) + 1 FROM "CategorieMouvement"
ON CONFLICT ("id") DO NOTHING;

-- Garde-fous en base : montants et chances cohérents.
ALTER TABLE "TypeBooster" ADD CONSTRAINT "TypeBooster_prix_positif" CHECK ("prix" > 0);
ALTER TABLE "TypeBooster" ADD CONSTRAINT "TypeBooster_quantite_max" CHECK ("quantiteMaxParDemande" BETWEEN 1 AND 50);
ALTER TABLE "ChanceBooster" ADD CONSTRAINT "ChanceBooster_poids" CHECK ("poids" BETWEEN 0 AND 10000);
ALTER TABLE "DemandeBooster" ADD CONSTRAINT "DemandeBooster_quantite" CHECK ("quantite" >= 1);
