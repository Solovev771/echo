import { chefAromas, chefMixes } from "@/data/chef-mixes";

export function ChefsBoard() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        {chefMixes.map((mix) => (
          <article
            key={mix.id}
            className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85"
          >
            <div className="border-b border-white/8 px-4 py-3.5">
              <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{mix.element}</p>
              <h2 className="mt-1 text-xl font-semibold tracking-[0.08em] uppercase">{mix.name}</h2>
              <p className="mt-1.5 text-sm italic text-[var(--aura-white)]/85">{mix.keys}</p>
              <p className="mt-2 text-sm leading-relaxed text-[var(--aura-muted)]">{mix.story}</p>
            </div>
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2 px-4 py-2 text-[10px] tracking-[0.16em] text-[var(--aura-muted)] uppercase">
              <span>Техн.</span>
              <span>Гостю</span>
              <span className="text-right">%</span>
            </div>
            <ul>
              {mix.recipe.map((part, i) => (
                <li
                  key={`${mix.id}-${part.tech}`}
                  className={`grid grid-cols-[1fr_1fr_auto] gap-2 px-4 py-2.5 text-sm ${
                    i > 0 ? "border-t border-white/6" : ""
                  }`}
                >
                  <span className="text-[var(--aura-white)]/80">{part.tech}</span>
                  <span>{part.guest}</span>
                  <span className="min-w-10 text-right font-semibold tabular-nums text-[#f0a65a]">
                    {part.percent}%
                  </span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
        <div className="border-b border-white/8 px-4 py-3.5">
          <h2 className="font-semibold">Почему так назвали</h2>
          <p className="mt-1 text-sm text-[var(--aura-muted)]">
            Гостевое имя и что стоит на станции. Чтобы не путаться, когда собираете чашу.
          </p>
        </div>
        <ul>
          {chefAromas.map((aroma, i) => (
            <li
              key={aroma.guest}
              className={`px-4 py-3.5 ${i > 0 ? "border-t border-white/6" : ""}`}
            >
              <p className="text-sm font-medium">
                «{aroma.guest}»{" "}
                <span className="font-normal text-[var(--aura-muted)]">— {aroma.tech.toLowerCase()}.</span>
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--aura-muted)]">{aroma.why}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
