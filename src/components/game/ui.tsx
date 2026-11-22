import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { COIN_IMAGE } from "@/lib/game/catalog";
import type { Hue } from "@/lib/game/types";

/** Glossy 3D object, re-tinted with the grayscale + colour-blend trick. */
export function TintedObject({
  src,
  tint,
  className,
  alt = "",
  natural = false,
}: {
  src: string;
  tint?: string | undefined;
  className?: string | undefined;
  alt?: string | undefined;
  natural?: boolean | undefined;
}) {
  if (natural) return <img src={src} alt={alt} className={cn("object-contain", className)} draggable={false} />;
  return (
    <span
      className={cn("tint-obj", className)}
      style={{ "--mask": `url(${src})`, ...(tint ? { "--tint": tint } : {}) } as CSSProperties}
    >
      <img src={src} alt={alt} draggable={false} />
    </span>
  );
}

export function Coin({ className }: { className?: string | undefined }) {
  return <img src={COIN_IMAGE} alt="TALON" className={cn("inline-block size-5 object-contain", className)} draggable={false} />;
}

const HUE_CLASS: Record<Hue, string> = {
  lemon: "hue-lemon",
  peach: "hue-peach",
  sage: "hue-sage",
  rose: "hue-rose",
};

export function Panel({ hue, className, children }: { hue: Hue; className?: string; children: ReactNode }) {
  return <section className={cn("panel", HUE_CLASS[hue], className)}>{children}</section>;
}

export function GlassCard({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cn("glass rounded-3xl p-4", onClick && "press cursor-pointer", className)}>
      {children}
    </div>
  );
}

/** Cream stats strip with the curved notch along its top edge. */
export function NotchStrip({ items, className }: { items: { label: string; value: ReactNode }[]; className?: string }) {
  return (
    <div className={cn("relative -mt-7 px-1", className)}>
      <svg viewBox="0 0 400 28" preserveAspectRatio="none" className="block h-7 w-full fill-cream" aria-hidden>
        <path d="M0 28 L0 18 Q0 8 12 8 L150 8 Q166 8 172 2 Q176 0 186 0 L214 0 Q224 0 228 2 Q234 8 250 8 L388 8 Q400 8 400 18 L400 28 Z" />
      </svg>
      <div className="grid grid-cols-4 gap-1 rounded-b-3xl bg-cream px-3 pb-4 pt-1 shadow-soft">
        {items.map((it) => (
          <div key={it.label} className="min-w-0 text-center">
            <div className="num truncate text-[17px] font-extrabold tracking-tight">{it.value}</div>
            <div className="eyebrow mt-0.5 truncate text-[9px]">{it.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Progress({ value, className, tone = "ink" }: { value: number; className?: string; tone?: "ink" | "success" | "lemon" }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-ink/8", className)}>
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-700",
          tone === "ink" && "bg-ink",
          tone === "success" && "bg-success",
          tone === "lemon" && "bg-lemon-deep",
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function SectionTitle({ title, action, className }: { title: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-3 mt-7 flex items-end justify-between px-1", className)}>
      <h2 className="text-[22px] font-extrabold tracking-[-0.04em]">{title}</h2>
      {action}
    </div>
  );
}

export function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full bg-ink/6 px-2.5 py-1 text-[11px] font-bold", className)}>
      {children}
    </span>
  );
}

export function PageHeader({ eyebrow, title, sub }: { eyebrow: string; title: ReactNode; sub?: string }) {
  return (
    <header className="animate-rise px-1 pb-4 pt-2">
      <div className="eyebrow">{eyebrow}</div>
      <h1 className="display mt-1.5 text-[44px]">{title}</h1>
      {sub && <p className="mt-2 max-w-[30ch] text-[15px] font-medium text-muted-foreground">{sub}</p>}
    </header>
  );
}
