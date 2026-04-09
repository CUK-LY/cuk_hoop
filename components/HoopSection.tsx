"use client";

import { useCallback, useEffect, useState } from "react";
import { CircleDot, Minus, Plus } from "lucide-react";

const BALLS_PER_SET = 100;

export function HoopSection() {
  const [balls, setBalls] = useState<number | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/hoop", { cache: "no-store" });
        if (!res.ok) throw new Error("Failed to load hoop stats");
        const data = (await res.json()) as { count?: unknown };
        const count = typeof data.count === "number" ? data.count : Number(data.count);
        if (!Number.isFinite(count)) return;
        if (alive) setBalls(count);
      } catch {
        // Keep `null` so we don't visually pretend the count is 0.
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const sets = balls === null ? 0 : Math.floor(balls / BALLS_PER_SET);
  const totalBalls = balls ?? 0;

  const updateBy = useCallback(
    async (deltaBalls: number) => {
      if (balls === null) return;
      if (isMutating) return;

      const prev = balls;
      const optimistic = Math.max(0, prev + deltaBalls);
      setBalls(optimistic);
      setIsMutating(true);

      try {
        const res = await fetch("/api/hoop", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ add: deltaBalls }),
        });
        if (!res.ok) throw new Error("Failed to update hoop stats");
        const data = (await res.json()) as { count?: unknown };
        const next = typeof data.count === "number" ? data.count : Number(data.count);
        if (Number.isFinite(next)) setBalls(next);
      } catch {
        setBalls(prev); // Roll back optimistic update on failure.
      } finally {
        setIsMutating(false);
      }
    },
    [balls, isMutating]
  );

  const addSet = () => updateBy(BALLS_PER_SET);
  const removeSet = () => {
    if (balls === null || balls <= 0) return;
    updateBy(-BALLS_PER_SET);
  };

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-[#333] bg-[#050505]/80 p-6 backdrop-blur-md md:p-8">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#333] bg-white/[0.04]">
          <CircleDot
            className="h-5 w-5 text-[#FF6B00]"
            strokeWidth={1.75}
            aria-hidden
          />
        </span>
        <div>
          <h2 className="font-display text-xl font-semibold uppercase tracking-[0.12em] text-white">
            Hoop
          </h2>
          <p className="text-sm text-white/40">投篮 · 每组 {BALLS_PER_SET} 球</p>
        </div>
      </div>

      <div className="relative flex min-h-[220px] flex-col items-center justify-center py-2 md:min-h-[280px]">
        <p className="mb-2 font-display text-[10px] uppercase tracking-[0.35em] text-[#333]">
          今日组数
        </p>
        <p
          className="neon-hoop-number tabular-nums select-none text-[clamp(5.5rem,22vw,11rem)]"
          aria-live="polite"
        >
          {balls === null ? "—" : sets}
        </p>
        <p className="mt-4 text-sm text-white/45">
          累计{" "}
          <span className="text-white/70">{balls === null ? "—" : totalBalls}</span>{" "}
          球
        </p>
      </div>

      <div className="mt-2 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={addSet}
          disabled={balls === null || isMutating}
          className="glass-btn inline-flex min-h-[48px] min-w-[140px] flex-1 items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-medium tracking-wide text-white/90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          打卡一组
        </button>
        <button
          type="button"
          onClick={removeSet}
          disabled={balls === null || sets === 0 || isMutating}
          className="glass-btn-icon inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white/55 disabled:pointer-events-none disabled:opacity-25"
          aria-label="减少一组"
        >
          <Minus className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>
    </section>
  );
}
