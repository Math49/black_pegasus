"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { IntensiteRarete } from "@/domaine/boosters";

// Scène WebGL de l'ouverture d'un booster (CONCEPTION-BOOSTERS D9) : sachet qui flotte et
// suit le pointeur, déchirure, carte qui sort et se retourne avec un reflet holographique,
// particules et halo selon l'intensité de la rareté (D6). Couleurs lues sur les jetons CSS.

import type { CouleursScene, PhaseScene } from "./couleursScene";

const INTENSITES: Record<IntensiteRarete, { particules: number; holo: number; halo: number }> = {
  SOBRE: { particules: 70, holo: 0.12, halo: 0.35 },
  BRILLANT: { particules: 240, holo: 0.28, halo: 0.6 },
  SPECTACULAIRE: { particules: 650, holo: 0.5, halo: 1 },
};

/** Pseudo-hasard déterministe dans [0, 1[ (rendu pur et reproductible). */
const alea = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const LARGEUR_SACHET = 1.6;
const HAUTEUR_SACHET = 2.56;
/** Visuel importé (portrait 2:3) : sachet à ses proportions, languette = haut de l'image. */
const HAUTEUR_VISUEL = LARGEUR_SACHET * 1.5;
const HAUTEUR_LANGUETTE = 0.26;
const LARGEUR_CARTE = 1.5;
const HAUTEUR_CARTE = (LARGEUR_CARTE * 88) / 63;

const melange = (a: string, b: string, t: number) =>
  `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

function chargerImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Face avant du sachet : le visuel importé, sinon feuille métallisée, logo et nom. */
async function textureSachet(c: CouleursScene, nom: string, illustration: string | null) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 1024;
  const g = canvas.getContext("2d")!;
  const visuel = illustration ? await chargerImage(illustration).catch(() => null) : null;
  if (visuel) {
    g.drawImage(visuel, 0, 0, 640, 1024);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }
  const degrade = g.createLinearGradient(0, 0, 640, 1024);
  degrade.addColorStop(0, melange(c.sachet, c.blanc, 0.35));
  degrade.addColorStop(0.2, c.sachet);
  degrade.addColorStop(0.5, melange(c.sachet, c.noir, 0.55));
  degrade.addColorStop(0.68, melange(c.sachet, c.blanc, 0.18));
  degrade.addColorStop(1, melange(c.sachet, c.noir, 0.65));
  g.fillStyle = degrade;
  g.fillRect(0, 0, 640, 1024);
  // Feuille froissée
  g.globalAlpha = 0.08;
  g.strokeStyle = c.blanc;
  for (let i = 0; i < 90; i++) {
    g.beginPath();
    g.moveTo(Math.random() * 640, 0);
    g.lineTo(Math.random() * 640, 1024);
    g.stroke();
  }
  g.globalAlpha = 1;
  // Sertissages haut et bas
  for (const y of [0, 1024 - 70]) {
    for (let x = 0; x < 640; x += 12) {
      g.fillStyle = x % 24 ? melange(c.sachet, c.noir, 0.45) : melange(c.sachet, c.blanc, 0.3);
      g.fillRect(x, y, 6, 70);
    }
  }
  // Médaillon
  const logo = await chargerImage("/images/logos/bp-cards.webp").catch(() => null);
  g.save();
  g.beginPath();
  g.arc(320, 430, 190, 0, Math.PI * 2);
  g.fillStyle = melange(c.noir, c.sachet, 0.15);
  g.fill();
  g.lineWidth = 14;
  g.strokeStyle = melange(c.sachet, c.noir, 0.4);
  g.stroke();
  g.clip();
  if (logo) {
    g.drawImage(logo, 170, 280, 300, 300);
  }
  g.restore();
  // Nom
  g.fillStyle = c.blanc;
  g.textAlign = "center";
  g.shadowColor = c.noir;
  g.shadowBlur = 18;
  let taille = 78;
  g.font = `800 ${taille}px ${c.police}`;
  while (g.measureText(nom).width > 540 && taille > 36) {
    taille -= 4;
    g.font = `800 ${taille}px ${c.police}`;
  }
  g.fillText(nom, 320, 760);
  g.shadowBlur = 0;
  g.font = `700 26px ${c.police}`;
  g.fillText("BLACK PÉGASUS CARDS", 320, 160);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Dos de carte et visuel par défaut : fond sombre, logo. */
async function textureDos(c: CouleursScene) {
  const canvas = document.createElement("canvas");
  canvas.width = 630;
  canvas.height = 880;
  const g = canvas.getContext("2d")!;
  const degrade = g.createRadialGradient(315, 360, 40, 315, 440, 520);
  degrade.addColorStop(0, melange(c.surface, c.accent, 0.35));
  degrade.addColorStop(1, c.surface);
  g.fillStyle = degrade;
  g.fillRect(0, 0, 630, 880);
  g.lineWidth = 10;
  g.strokeStyle = melange(c.accent, c.noir, 0.3);
  g.strokeRect(22, 22, 586, 836);
  const logo = await chargerImage("/images/logos/bp-cards.webp").catch(() => null);
  if (logo) g.drawImage(logo, 165, 290, 300, 300);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Halo doux (dégradé radial) pour l'arrière de la carte. */
function textureHalo(couleur: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d")!;
  const d = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  d.addColorStop(0, couleur);
  d.addColorStop(1, "transparent");
  g.fillStyle = d;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

/** Reflet holographique : bandes irisées qui glissent avec l'inclinaison et le temps. */
const vertexHolo = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormale;
  varying vec3 vVue;
  void main() {
    vUv = uv;
    vec4 monde = modelMatrix * vec4(position, 1.0);
    vNormale = normalize(mat3(modelMatrix) * normal);
    vVue = normalize(cameraPosition - monde.xyz);
    gl_Position = projectionMatrix * viewMatrix * monde;
  }
`;
const fragmentHolo = /* glsl */ `
  uniform float uTemps;
  uniform float uForce;
  uniform vec2 uPointeur;
  varying vec2 vUv;
  varying vec3 vNormale;
  varying vec3 vVue;
  vec3 arcEnCiel(float t) {
    return 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + t));
  }
  void main() {
    float angle = dot(vNormale, vVue);
    float bande = vUv.x * 1.4 + vUv.y * 0.9 + uPointeur.x * 0.6 - uPointeur.y * 0.4 + uTemps * 0.08;
    vec3 couleur = arcEnCiel(bande + (1.0 - angle) * 1.5);
    float eclat = pow(max(0.0, 1.0 - abs(fract(bande * 2.0) - 0.5) * 2.0), 6.0);
    float alpha = uForce * (0.35 + 0.65 * eclat) * (0.6 + 0.4 * (1.0 - angle));
    gl_FragColor = vec4(couleur, alpha);
  }
`;

type Textures = {
  sachet: THREE.Texture;
  dos: THREE.Texture;
  face: THREE.Texture;
  halo: THREE.Texture;
};

/** Découpe du visuel : bas pour le corps du sachet, haut pour la languette. */
function decouper(texture: THREE.Texture) {
  const part = HAUTEUR_LANGUETTE / HAUTEUR_VISUEL;
  const corps = texture.clone();
  corps.repeat.set(1, 1 - part);
  corps.needsUpdate = true;
  const languette = texture.clone();
  languette.repeat.set(1, part);
  languette.offset.set(0, 1 - part);
  languette.needsUpdate = true;
  return { corps, languette };
}

function Contenu({
  phase,
  textures,
  visuel,
  couleurs,
  intensite,
  onDechirer,
  onRevele,
}: {
  phase: PhaseScene;
  textures: Textures;
  /** Le sachet est un visuel importé : la languette en est le haut. */
  visuel: boolean;
  couleurs: CouleursScene;
  intensite: IntensiteRarete;
  onDechirer: () => void;
  onRevele: () => void;
}) {
  const { pointer } = useThree();
  const sachet = useRef<THREE.Group>(null);
  const bande = useRef<THREE.Mesh>(null);
  const carte = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Mesh>(null);
  const particules = useRef<THREE.Points>(null);
  const lumiere = useRef<THREE.PointLight>(null);
  const debutPhase = useRef({ phase, t: 0 });
  const revele = useRef(false);
  const reglage = INTENSITES[intensite];

  const holo = useRef<THREE.ShaderMaterial>(null);

  const decoupe = useMemo(
    () => (visuel ? decouper(textures.sachet) : null),
    [visuel, textures.sachet],
  );
  // Géométrie : le visuel garde ses proportions, la languette prolonge le corps vers le haut.
  const hauteurCorps = decoupe ? HAUTEUR_VISUEL - HAUTEUR_LANGUETTE : HAUTEUR_SACHET - 0.2;
  const yCorps = decoupe ? -HAUTEUR_LANGUETTE / 2 : 0;
  const yBande = decoupe ? HAUTEUR_VISUEL / 2 - HAUTEUR_LANGUETTE / 2 : HAUTEUR_SACHET / 2 - 0.1;
  const zBande = decoupe ? 0 : 0.035;

  // Particules : directions pseudo-aléatoires déterministes (rendu pur), rejouées à la
  // révélation.
  const { positions, vitesses } = useMemo(() => {
    const n = reglage.particules;
    const v = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const theta = alea(i * 3) * Math.PI * 2;
      const phi = Math.acos(2 * alea(i * 3 + 1) - 1);
      const vitesse = 1.2 + alea(i * 3 + 2) * 2.6;
      v[i * 3] = Math.sin(phi) * Math.cos(theta) * vitesse;
      v[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * vitesse + 0.6;
      v[i * 3 + 2] = Math.cos(phi) * vitesse * 0.5;
    }
    return { positions: new Float32Array(n * 3), vitesses: v };
  }, [reglage.particules]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    // « revele » prolonge la déchirure (même chronologie) : seule l'entrée en déchirure, ou le
    // retour au sachet scellé après une erreur, relance le chronomètre.
    const etape = phase === "revele" ? "dechirure" : phase;
    if (debutPhase.current.phase !== etape) debutPhase.current = { phase: etape, t };
    const ecoule = t - debutPhase.current.t;
    const h = holo.current;
    if (h) {
      h.uniforms.uTemps.value = t;
      h.uniforms.uPointeur.value.set(pointer.x, pointer.y);
    }
    lumiere.current?.position.set(pointer.x * 3, pointer.y * 3, 3);

    const s = sachet.current;
    const c = carte.current;
    if (!s || !c) return;

    if (phase === "scelle" || phase === "attente") {
      s.visible = true;
      c.visible = false;
      const secousse = phase === "attente" ? Math.sin(t * 38) * 0.035 : 0;
      s.position.set(0, Math.sin(t * 1.4) * 0.08, 0);
      s.rotation.set(
        -pointer.y * 0.25 + Math.sin(t * 0.9) * 0.03,
        pointer.x * 0.4 + Math.sin(t * 0.6) * 0.12,
        secousse,
      );
      if (bande.current) {
        bande.current.position.set(0, yBande, zBande);
        bande.current.rotation.set(0, 0, 0);
      }
      return;
    }

    if (phase === "dechirure" || phase === "revele") {
      // 0 → 0,5 s : la languette se décolle par la gauche en pivotant sur son coin droit ;
      // 0,5 → 1,2 s : elle s'arrache vers la droite (reste dans le cadre l'essentiel du
      // mouvement) ; 0,8 → 1,6 s : le sachet descend et s'efface.
      const p1 = Math.min(1, ecoule / 0.5);
      const pArrache = Math.min(1, Math.max(0, (ecoule - 0.5) / 0.7));
      const p2 = Math.min(1, Math.max(0, (ecoule - 0.8) / 0.8));
      if (bande.current) {
        const decolle = 1 - Math.pow(1 - p1, 2);
        const vol = pArrache * pArrache;
        const angle = 0.2 * decolle + 1.1 * vol;
        const demi = LARGEUR_SACHET / 2;
        const pivotX = demi + vol * 2.6;
        const pivotY = yBande + vol * 0.15;
        // Le coin droit reste accroché, le bord gauche se soulève.
        bande.current.position.set(
          pivotX - Math.cos(angle) * demi,
          pivotY + Math.sin(angle) * demi,
          zBande + 0.05 * decolle + vol * 0.6,
        );
        bande.current.rotation.set(0.25 * decolle + vol * 0.6, 0, -angle);
      }
      // Le sachet tressaille pendant la déchirure.
      const tressaille = p1 < 1 ? Math.sin(ecoule * 60) * 0.012 * (1 - p1) : 0;
      s.position.set(0, -p2 * 3, -p2 * 0.5);
      s.rotation.set(0, 0, tressaille);
      s.visible = p2 < 1;
      // 0,9 → 2,1 s : la carte monte puis se retourne.
      const p3 = Math.min(1, Math.max(0, (ecoule - 0.9) / 1.2));
      const doux = 1 - Math.pow(1 - p3, 3);
      c.visible = p3 > 0;
      // La carte sort de derrière le sachet, puis passe devant.
      c.position.set(0, -0.6 + doux * 0.6 + Math.sin(t * 1.2) * 0.04 * doux, -0.15 + 0.55 * doux);
      c.rotation.set(-pointer.y * 0.2 * doux, Math.PI * (1 - doux) + pointer.x * 0.3 * doux, 0);
      c.scale.setScalar(0.6 + 0.4 * doux);
      if (h) h.uniforms.uForce.value = reglage.holo * doux;
      if (halo.current) {
        const m = halo.current.material as THREE.MeshBasicMaterial;
        m.opacity = reglage.halo * doux * (0.85 + Math.sin(t * 2) * 0.15);
        halo.current.scale.setScalar(1 + doux * 0.15 + Math.sin(t * 1.6) * 0.03);
      }
      // Explosion de particules au retournement.
      const pts = particules.current;
      if (pts) {
        const tp = Math.max(0, ecoule - 1.6);
        pts.visible = tp > 0 && tp < 3;
        const pos = pts.geometry.getAttribute("position") as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++)
          pos.setXYZ(
            i,
            vitesses[i * 3] * tp,
            vitesses[i * 3 + 1] * tp - 0.9 * tp * tp,
            vitesses[i * 3 + 2] * tp,
          );
        pos.needsUpdate = true;
        (pts.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - tp / 3);
      }
      if (p3 >= 1 && !revele.current) {
        revele.current = true;
        onRevele();
      }
    }
  });

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[2, 3, 4]} intensity={1.4} />
      <pointLight ref={lumiere} position={[0, 0, 3]} intensity={6} color={couleurs.blanc} />

      <group
        ref={sachet}
        onClick={phase === "scelle" ? onDechirer : undefined}
        onPointerOver={() => phase === "scelle" && (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <mesh position-y={yCorps}>
          <boxGeometry args={[LARGEUR_SACHET, hauteurCorps, 0.06]} />
          <meshStandardMaterial
            attach="material-0"
            color={couleurs.sachet}
            metalness={0.7}
            roughness={0.35}
          />
          <meshStandardMaterial
            attach="material-1"
            color={couleurs.sachet}
            metalness={0.7}
            roughness={0.35}
          />
          <meshStandardMaterial
            attach="material-2"
            color={couleurs.sachet}
            metalness={0.7}
            roughness={0.35}
          />
          <meshStandardMaterial
            attach="material-3"
            color={couleurs.sachet}
            metalness={0.7}
            roughness={0.35}
          />
          <meshStandardMaterial
            attach="material-4"
            map={decoupe?.corps ?? textures.sachet}
            metalness={0.55}
            roughness={0.3}
          />
          <meshStandardMaterial
            attach="material-5"
            color={melange(couleurs.sachet, couleurs.noir, 0.5)}
            metalness={0.6}
            roughness={0.4}
          />
        </mesh>
        {decoupe ? (
          <mesh ref={bande}>
            <boxGeometry args={[LARGEUR_SACHET, HAUTEUR_LANGUETTE, 0.06]} />
            {[0, 1, 2, 3, 5].map((i) => (
              <meshStandardMaterial
                key={i}
                attach={`material-${i}`}
                color={couleurs.sachet}
                metalness={0.7}
                roughness={0.35}
              />
            ))}
            <meshStandardMaterial
              attach="material-4"
              map={decoupe.languette}
              metalness={0.55}
              roughness={0.3}
            />
          </mesh>
        ) : (
          <mesh ref={bande}>
            <boxGeometry args={[LARGEUR_SACHET, 0.2, 0.07]} />
            <meshStandardMaterial
              color={melange(couleurs.sachet, couleurs.blanc, 0.2)}
              metalness={0.8}
              roughness={0.3}
            />
          </mesh>
        )}
      </group>

      <group ref={carte} visible={false}>
        <mesh ref={halo} position={[0, 0, -0.2]}>
          {/* Halo contenu dans la scène : il s'éteint avant les bords du canvas. */}
          <planeGeometry args={[LARGEUR_CARTE * 1.9, HAUTEUR_CARTE * 1.45]} />
          <meshBasicMaterial
            map={textures.halo}
            transparent
            opacity={0}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
        <mesh>
          <planeGeometry args={[LARGEUR_CARTE, HAUTEUR_CARTE]} />
          <meshStandardMaterial map={textures.face} metalness={0.15} roughness={0.45} />
        </mesh>
        <mesh position={[0, 0, 0.002]}>
          <planeGeometry args={[LARGEUR_CARTE, HAUTEUR_CARTE]} />
          <shaderMaterial
            ref={holo}
            args={[
              {
                vertexShader: vertexHolo,
                fragmentShader: fragmentHolo,
                uniforms: {
                  uTemps: { value: 0 },
                  uForce: { value: 0 },
                  uPointeur: { value: new THREE.Vector2() },
                },
                transparent: true,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
              },
            ]}
          />
        </mesh>
        <mesh rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[LARGEUR_CARTE, HAUTEUR_CARTE]} />
          <meshStandardMaterial map={textures.dos} metalness={0.3} roughness={0.5} />
        </mesh>
      </group>

      <points ref={particules} visible={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          size={0.05}
          color={intensite === "SPECTACULAIRE" ? couleurs.or : couleurs.accent}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </>
  );
}

/**
 * Canvas de la scène. `photoUrl` : face de la carte (version filigranée) une fois le tirage
 * connu ; null pour le visuel par défaut.
 */
export default function SceneOuverture({
  phase,
  couleurs,
  typeNom,
  illustrationUrl,
  photoUrl,
  intensite,
  onDechirer,
  onRevele,
}: {
  phase: PhaseScene;
  couleurs: CouleursScene;
  typeNom: string;
  illustrationUrl: string | null;
  photoUrl: string | null;
  intensite: IntensiteRarete;
  onDechirer: () => void;
  onRevele: () => void;
}) {
  // Visuel importé : tranches et bande à déchirer en noir métallisé, assorties au cadre.
  const teintes = useMemo(
    () =>
      illustrationUrl
        ? { ...couleurs, sachet: melange(couleurs.noir, couleurs.blanc, 0.05) }
        : couleurs,
    [couleurs, illustrationUrl],
  );
  const [base, setBase] = useState<Omit<Textures, "face"> | null>(null);
  const [face, setFace] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let annule = false;
    (async () => {
      await document.fonts?.ready;
      const [sachet, dos] = await Promise.all([
        textureSachet(couleurs, typeNom, illustrationUrl),
        textureDos(couleurs),
      ]);
      const halo = textureHalo(intensite === "SPECTACULAIRE" ? couleurs.or : couleurs.accent);
      if (!annule) setBase({ sachet, dos, halo });
    })();
    return () => {
      annule = true;
    };
  }, [couleurs, typeNom, illustrationUrl, intensite]);

  useEffect(() => {
    if (!photoUrl) return;
    let annule = false;
    new THREE.TextureLoader().load(photoUrl, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      if (!annule) setFace(t);
    });
    return () => {
      annule = true;
    };
  }, [photoUrl]);

  if (!base) return null;
  return (
    <Canvas
      aria-hidden="true"
      dpr={[1, 2]}
      camera={{ position: [0, 0, 4.9], fov: 35 }}
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: false }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Contenu
        phase={phase}
        textures={{ ...base, face: face ?? base.dos }}
        visuel={!!illustrationUrl}
        couleurs={teintes}
        intensite={intensite}
        onDechirer={onDechirer}
        onRevele={onRevele}
      />
    </Canvas>
  );
}
