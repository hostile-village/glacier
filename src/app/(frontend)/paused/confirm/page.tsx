import Link from 'next/link'

export default function PauseConfirmationPage() {
  return (
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#0b1f2a] via-[#102c3b] to-[#0a1a24] px-6 py-12 text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_transparent_55%)]" />

      <section className="relative z-10 w-full max-w-sm rounded-[28px] border border-white/15 bg-white/10 p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl">
        <span className="inline-block rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-cyan-200">
          App Pauser
        </span>

        <h1 className="mt-5 font-[Manrope] text-xl font-extrabold leading-snug tracking-tight text-white">
          Proceeding will stun {'<penguin name>'}. Continue?
        </h1>

        <div className="mt-6 flex aspect-video w-full items-center justify-center rounded-2xl bg-black px-4 text-sm font-semibold text-white/80">
          {'<image of said penguin>'}
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3">
          <Link
            href="/paused/penalty"
            className="rounded-2xl bg-cyan-400 px-5 py-3.5 font-[Manrope] text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-cyan-300 active:scale-[0.98]"
          >
            YES
          </Link>
          <Link
            href="/"
            className="rounded-2xl border border-white/25 bg-white/10 px-5 py-3.5 font-[Manrope] text-sm font-extrabold text-white transition hover:bg-white/20 active:scale-[0.98]"
          >
            NO
          </Link>
        </div>
      </section>
    </main>
  )
}
