"use client";

import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import type { ComponentProps } from "react";
import { SachetBooster } from "@/composants/boosters/SachetBooster";
import { cx } from "@/lib/classes";

/**
 * Sachet en 3D CSS : il s'incline vers la souris et son reflet suit le pointeur. Les
 * animations réduites le laissent immobile (règle [data-anime] de la feuille de style).
 */
export function SachetInteractif({
  intensite = 14,
  className,
  ...sachet
}: ComponentProps<typeof SachetBooster> & { intensite?: number }) {
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);
  const ressort = { stiffness: 160, damping: 18 };
  const rotateX = useSpring(useTransform(y, [0, 1], [intensite, -intensite]), ressort);
  const rotateY = useSpring(useTransform(x, [0, 1], [-intensite, intensite]), ressort);
  const refletX = useTransform(x, (v) => `${v * 100}%`);
  const refletY = useTransform(y, (v) => `${v * 100}%`);
  return (
    <motion.div
      data-anime=""
      className={cx("bp-sachet-3d", className)}
      style={{ rotateX, rotateY, transformPerspective: 900 }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left) / r.width);
        y.set((e.clientY - r.top) / r.height);
      }}
      onPointerLeave={() => {
        x.set(0.5);
        y.set(0.5);
      }}
    >
      <motion.div
        className="h-full"
        style={{ "--reflet-x": refletX, "--reflet-y": refletY } as never}
      >
        <SachetBooster {...sachet} />
      </motion.div>
    </motion.div>
  );
}
