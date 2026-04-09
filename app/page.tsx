import { HoopSection } from "@/components/HoopSection";
import { FitSection } from "@/components/FitSection";

export default function Home() {
  return (
    <div className="cyber-grid-bg min-h-screen">
      <div className="cyber-page-enter mx-auto flex min-h-screen max-w-5xl flex-col px-6 pb-8 pt-10 md:px-12 md:pt-14">
        <header className="border-b border-[#333] pb-10">
          <p className="font-display text-xs uppercase tracking-[0.4em] text-[#333]">
            Personal
          </p>
          <h1 className="font-display mt-3 text-4xl font-semibold uppercase tracking-[0.08em] text-white md:text-5xl md:tracking-[0.06em]">
            Clean Fit 看板
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-white/45">
            数据保存在本机浏览器，仅作个人记录。
          </p>
        </header>

        <main className="grid flex-1 gap-8 py-10 md:grid-cols-2 md:gap-10 md:py-12">
          <HoopSection />
          <FitSection />
        </main>

        <footer className="mt-auto border-t border-[#333] pt-8 text-center">
          <p className="text-[10px] leading-relaxed tracking-wide text-[#555] md:text-[11px]">
            {"// CUK_HOOP.v1 // CLEAN FIT ONLY // STAY FOCUSED."}
          </p>
        </footer>
      </div>
    </div>
  );
}
