-- CreateEnum
CREATE TYPE "TypeMessageDiscord" AS ENUM ('DEMANDE_BOOSTER', 'OUVERTURE_BOOSTER', 'DEMANDE_LICENCE', 'NOUVELLES_CARTES', 'RETOUR_STOCK', 'NOUVEAUX_BOOSTERS', 'PROMOTION', 'ENCHERE_OUVERTE', 'ENCHERE_OFFRE', 'ENCHERE_TERMINEE');

-- CreateEnum
CREATE TYPE "StatutEnvoiDiscord" AS ENUM ('EN_ATTENTE', 'ECHEC', 'ENVOYE', 'ABANDONNE');

-- CreateEnum
CREATE TYPE "GenreAnnonce" AS ENUM ('CARTES', 'RETOUR_STOCK', 'BOOSTERS', 'PROMOTION');

-- CreateEnum
CREATE TYPE "StatutAnnonce" AS ENUM ('BROUILLON', 'ENVOYEE');

-- AlterTable
ALTER TABLE "Carte" ADD COLUMN     "annonceeLe" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Enchere" ADD COLUMN     "finAnnonceeLe" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "TypeBooster" ADD COLUMN     "annonceLe" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ParametresDiscord" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "actif" BOOLEAN NOT NULL DEFAULT false,
    "statutBot" TEXT NOT NULL DEFAULT '',
    "serveurStaffId" TEXT,
    "staff" JSONB NOT NULL DEFAULT '{}',
    "salonTestId" TEXT,
    "botVuLe" TIMESTAMP(3),
    "botNom" TEXT,
    "botAvatar" TEXT,

    CONSTRAINT "ParametresDiscord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModeleMessage" (
    "type" "TypeMessageDiscord" NOT NULL,
    "titre" TEXT NOT NULL,
    "texte" TEXT NOT NULL,
    "couleur" TEXT NOT NULL,
    "pied" TEXT NOT NULL DEFAULT '',
    "libelleBouton" TEXT NOT NULL DEFAULT '',
    "avecImage" BOOLEAN NOT NULL DEFAULT true,
    "modifieLe" TIMESTAMP(3) NOT NULL,
    "modifieParId" TEXT,

    CONSTRAINT "ModeleMessage_pkey" PRIMARY KEY ("type")
);

-- CreateTable
CREATE TABLE "ServeurDiscord" (
    "guildId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "icone" TEXT,
    "membres" INTEGER NOT NULL DEFAULT 0,
    "ajouteLe" TIMESTAMP(3) NOT NULL,
    "retireLe" TIMESTAMP(3),
    "bloque" BOOLEAN NOT NULL DEFAULT false,
    "bloqueLe" TIMESTAMP(3),
    "bloqueParId" TEXT,

    CONSTRAINT "ServeurDiscord_pkey" PRIMARY KEY ("guildId")
);

-- CreateTable
CREATE TABLE "AbonnementServeur" (
    "guildId" TEXT NOT NULL,
    "type" "TypeMessageDiscord" NOT NULL,
    "salonId" TEXT NOT NULL,
    "roleId" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "pause" TEXT,
    "modifieLe" TIMESTAMP(3) NOT NULL,
    "modifieParDiscordId" TEXT,

    CONSTRAINT "AbonnementServeur_pkey" PRIMARY KEY ("guildId","type")
);

-- CreateTable
CREATE TABLE "EvenementDiscord" (
    "id" TEXT NOT NULL,
    "type" "TypeMessageDiscord" NOT NULL,
    "cible" TEXT NOT NULL,
    "donnees" JSONB NOT NULL,
    "maj" BOOLEAN NOT NULL DEFAULT false,
    "annonceId" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "distribueLe" TIMESTAMP(3),

    CONSTRAINT "EvenementDiscord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnvoiDiscord" (
    "id" TEXT NOT NULL,
    "evenementId" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "salonId" TEXT NOT NULL,
    "roleId" TEXT,
    "statut" "StatutEnvoiDiscord" NOT NULL DEFAULT 'EN_ATTENTE',
    "tentatives" INTEGER NOT NULL DEFAULT 0,
    "prochainEssai" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "messageId" TEXT,
    "erreur" TEXT,
    "envoyeLe" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EnvoiDiscord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Annonce" (
    "id" TEXT NOT NULL,
    "genre" "GenreAnnonce" NOT NULL,
    "statut" "StatutAnnonce" NOT NULL DEFAULT 'BROUILLON',
    "titre" TEXT NOT NULL DEFAULT '',
    "texte" TEXT NOT NULL DEFAULT '',
    "image" TEXT,
    "lien" TEXT,
    "libelleBouton" TEXT,
    "carteIds" JSONB NOT NULL DEFAULT '[]',
    "typeBoosterIds" JSONB NOT NULL DEFAULT '[]',
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creeParId" TEXT NOT NULL,
    "modifieLe" TIMESTAMP(3) NOT NULL,
    "envoyeeLe" TIMESTAMP(3),
    "envoyeeParId" TEXT,

    CONSTRAINT "Annonce_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AbonnementServeur_type_actif_idx" ON "AbonnementServeur"("type", "actif");

-- CreateIndex
CREATE INDEX "EvenementDiscord_distribueLe_creeLe_idx" ON "EvenementDiscord"("distribueLe", "creeLe");

-- CreateIndex
CREATE INDEX "EvenementDiscord_cible_idx" ON "EvenementDiscord"("cible");

-- CreateIndex
CREATE INDEX "EnvoiDiscord_statut_prochainEssai_idx" ON "EnvoiDiscord"("statut", "prochainEssai");

-- CreateIndex
CREATE INDEX "EnvoiDiscord_evenementId_idx" ON "EnvoiDiscord"("evenementId");

-- CreateIndex
CREATE INDEX "Annonce_statut_creeLe_idx" ON "Annonce"("statut", "creeLe");

-- AddForeignKey
ALTER TABLE "ModeleMessage" ADD CONSTRAINT "ModeleMessage_modifieParId_fkey" FOREIGN KEY ("modifieParId") REFERENCES "Compte"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServeurDiscord" ADD CONSTRAINT "ServeurDiscord_bloqueParId_fkey" FOREIGN KEY ("bloqueParId") REFERENCES "Compte"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbonnementServeur" ADD CONSTRAINT "AbonnementServeur_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "ServeurDiscord"("guildId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvenementDiscord" ADD CONSTRAINT "EvenementDiscord_annonceId_fkey" FOREIGN KEY ("annonceId") REFERENCES "Annonce"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnvoiDiscord" ADD CONSTRAINT "EnvoiDiscord_evenementId_fkey" FOREIGN KEY ("evenementId") REFERENCES "EvenementDiscord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Annonce" ADD CONSTRAINT "Annonce_creeParId_fkey" FOREIGN KEY ("creeParId") REFERENCES "Compte"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Annonce" ADD CONSTRAINT "Annonce_envoyeeParId_fkey" FOREIGN KEY ("envoyeeParId") REFERENCES "Compte"("id") ON DELETE SET NULL ON UPDATE CASCADE;
