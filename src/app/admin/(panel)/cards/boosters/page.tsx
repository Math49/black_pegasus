import { Suspense } from "react";
import { exigerPermission } from "@/lib/garde";
import { EnTetePanel } from "@/composants/admin/EnTetePanel";
import { ChargementPanel } from "@/composants/admin/ChargementPanel";
import { EcranAVenir } from "@/composants/admin/EcranAVenir";
import { OngletsBoosters } from "@/composants/admin/boosters/OngletsBoosters";

export const metadata = { title: "Boosters" };

async function Contenu() {
  const compte = await exigerPermission("booster.traiter");
  return (
    <>
      <EnTetePanel titre="Boosters" fil={[{ libelle: "Cards" }, { libelle: "Boosters" }]} />
      <OngletsBoosters actif="demandes" role={compte.role} />
      <EcranAVenir phase="B-3" contenu="Demandes de boosters : validation, refus et codes." />
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<ChargementPanel />}>
      <Contenu />
    </Suspense>
  );
}
