// Styled handouts (T-09.03.02). Pure markup, shared by the editor, the TV and print.

export type HandoutStyle = "letter" | "wanted" | "newspaper" | "journal" | "image";
export type HandoutContent = { title: string; style: HandoutStyle; body: string; image?: string | null };

export const STYLES: { key: HandoutStyle; label: string }[] = [
  { key: "letter", label: "Parchment letter" },
  { key: "wanted", label: "Wanted poster" },
  { key: "newspaper", label: "Broadsheet" },
  { key: "journal", label: "Journal page" },
  { key: "image", label: "Plain image" },
];

const paras = (body: string) =>
  body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

/** A handout at a fixed 3:4 page. Always light (paper), whatever the app theme. */
export function HandoutView({ h, className = "" }: { h: HandoutContent; className?: string }) {
  const img = h.image ? (
    // eslint-disable-next-line @next/next/no-img-element -- signed Storage URLs
    <img src={h.image} alt="" className={h.style === "wanted" ? "mx-auto my-3 aspect-square w-2/3 border-4 border-[#3b2a1a] object-cover grayscale-[40%] sepia-[50%]" : "my-3 max-h-[45%] w-full object-contain"} />
  ) : null;

  if (h.style === "image")
    return (
      <article aria-label={`Handout ${h.title}`} className={`flex aspect-[3/4] flex-col items-center justify-center bg-black p-4 ${className}`}>
        {h.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed Storage URLs
          <img src={h.image} alt={h.title} className="max-h-full max-w-full object-contain" />
        ) : (
          <p className="text-white/60">{h.title}</p>
        )}
      </article>
    );

  const page = {
    letter: "bg-[radial-gradient(circle_at_30%_20%,#f6ead0,#e4cf9f_70%,#cdb27a)] font-serif text-[#3b2a1a] italic",
    wanted: "bg-[#e9d9b4] font-serif text-[#2a1d10] text-center border-[10px] border-double border-[#5a4026]",
    newspaper: "bg-[#efece3] font-serif text-[#1e1e1e]",
    journal: "bg-[repeating-linear-gradient(#fbf7ea,#fbf7ea_27px,#cfd8e8_28px)] text-[#26324a] [font-family:'Segoe_Print','Bradley_Hand',cursive]",
  }[h.style];

  return (
    <article aria-label={`Handout ${h.title}`} className={`flex aspect-[3/4] flex-col overflow-hidden p-[7%] shadow-lg ${page} ${className}`} style={{ colorScheme: "light" }}>
      {h.style === "wanted" && <p className="text-[clamp(1.6rem,7cqw,3.2rem)] leading-none font-black tracking-[0.2em] not-italic">WANTED</p>}
      {h.style === "newspaper" && (
        <header className="mb-2 border-b-4 border-double border-[#1e1e1e] pb-1 text-center">
          <p className="text-[0.65em] tracking-[0.3em] uppercase">The Duskport Crier</p>
        </header>
      )}
      <h2 className={h.style === "wanted" ? "text-2xl font-bold uppercase not-italic" : h.style === "newspaper" ? "text-2xl leading-tight font-black uppercase" : "mb-2 text-xl font-semibold"}>{h.title}</h2>
      {img}
      <div className={`flex flex-col gap-2 text-[0.95em] leading-relaxed ${h.style === "newspaper" ? "columns-2 gap-4 [&>p]:mb-2 block text-justify" : ""}`}>
        {paras(h.body).map((p, i) => (
          <p key={i} className="whitespace-pre-line">
            {p}
          </p>
        ))}
      </div>
    </article>
  );
}
