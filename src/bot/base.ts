import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { urlBase } from "@/lib/urlBase";

// Base de données du service bot : son propre client (le bot ne charge pas les modules
// « server-only » de l'application Next).

export type Base = PrismaClient;

export const creerBase = (): Base =>
  new PrismaClient({ adapter: new PrismaPg({ connectionString: urlBase() }) });
