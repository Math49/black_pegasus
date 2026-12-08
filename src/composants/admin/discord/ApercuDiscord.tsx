"use client";

import { jetonCouleur } from "@/domaine/boosters";
import { segmentsApercu, type MessageDiscord } from "@/domaine/discord";
import { Icon } from "@/composants/ui/Icon";
import { cx } from "@/lib/classes";

/** Texte Discord rendu en segments (gras, italique, dates) ; les retours à la ligne sont gardés. */
function TexteDiscord({
  texte,
  fuseau,
  className,
}: {
  texte: string;
  fuseau: string;
  className?: string;
}) {
  return (
    <p className={cx("m-0 break-words whitespace-pre-wrap", className)}>
      {segmentsApercu(texte, fuseau).map((s, i) =>
        s.gras ? (
          <strong key={i}>{s.texte}</strong>
        ) : s.italique ? (
          <em key={i}>{s.texte}</em>
        ) : s.date ? (
          <span key={i} className="rounded-[4px] bg-[var(--bp-voile-8)] px-1">
            {s.texte}
          </span>
        ) : (
          <span key={i}>{s.texte}</span>
        ),
      )}
    </p>
  );
}

/**
 * Aperçu d'un message tel que Discord l'affichera : nom du bot, contenu, fiches (bord coloré,
 * titre, texte, image, pied) et boutons-liens. Approximation fidèle, sans reprise de l'interface
 * Discord.
 */
export function ApercuDiscord({
  message,
  couleur,
  nomBot,
  fuseau,
}: {
  message: MessageDiscord;
  couleur: string;
  nomBot: string;
  fuseau: string;
}) {
  return (
    <figure
      aria-label="Aperçu du message Discord"
      className="m-0 flex gap-3 rounded-controle border border-[var(--bp-trait-8)] bg-[var(--bp-voile-4)] p-4"
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--bp-voile-8)]"
      >
        <Icon nom="discussion" taille={18} className="text-argent-1" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="flex items-center gap-2 text-sm">
          <strong className="text-texte">{nomBot}</strong>
          <span className="bp-tag">Bot</span>
        </span>
        {message.content && (
          <TexteDiscord
            texte={message.content.replace(/<@&\d+>/g, "@rôle")}
            fuseau={fuseau}
            className="text-sm text-texte-doux"
          />
        )}
        {message.embeds.map((f, i) => (
          <div
            key={i}
            className="flex max-w-[520px] flex-col gap-2 rounded-[6px] border-l-4 bg-[var(--bp-voile-8)] p-3"
            style={{ borderLeftColor: jetonCouleur(couleur) }}
          >
            <TexteDiscord
              texte={f.title}
              fuseau={fuseau}
              className="text-sm font-semibold text-texte"
            />
            {f.description && (
              <TexteDiscord
                texte={f.description}
                fuseau={fuseau}
                className="text-[13px] text-texte-doux"
              />
            )}
            {f.fields?.map((c) => (
              <div key={c.name} className="flex flex-col gap-0.5 text-[13px]">
                <strong className="text-texte">{c.name}</strong>
                <TexteDiscord texte={c.value} fuseau={fuseau} className="text-texte-doux" />
              </div>
            ))}
            {f.image && (
              // Aperçu : image distante ou du site, dimensions inconnues.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={f.image.url}
                alt=""
                className="max-h-48 w-auto self-start rounded-[4px] object-contain"
              />
            )}
            {f.footer && <span className="text-xs text-texte-attenue">{f.footer.text}</span>}
          </div>
        ))}
        {message.components
          .flatMap((r) => r.components)
          .map((b) => (
            <span
              key={b.label}
              className="inline-flex w-fit items-center gap-2 rounded-[4px] bg-[var(--bp-voile-8)] px-3 py-1.5 text-[13px] text-texte"
            >
              {b.label}
              <Icon nom="siteExterne" taille={13} />
            </span>
          ))}
      </div>
    </figure>
  );
}
