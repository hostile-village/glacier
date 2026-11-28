import Link from 'next/link'

export default function OnboardingQuestionsPage() {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,#eefbfc,#dceff3_45%,#f8fbfb)] px-5 py-8 text-[#102d3b] sm:py-12">
      <section className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col rounded-[30px] border border-white/80 bg-white/90 p-7 shadow-[0_24px_70px_rgba(26,91,109,.16)] backdrop-blur-xl sm:p-9">
        <div className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-cyan-300 to-cyan-600 text-xl font-extrabold text-white">
          G
        </div>
        <div className="mt-10">
          <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-cyan-700">
            Welcome to Glacier
          </p>
          <h1 className="mt-3 font-[Manrope] text-3xl font-extrabold leading-tight tracking-[-.045em]">
            USER BEHAVIOUR &amp; PRODUCTIVITY ASSESSMENT
          </h1>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            A few questions will help us tailor your focus experience.
          </p>
        </div>
        <Link
          className="mt-auto rounded-xl bg-[#123f50] px-4 py-3.5 text-center text-xs font-extrabold text-white transition hover:bg-[#0d3341]"
          href="/onboarding-questions-cont"
        >
          Continue
        </Link>
      </section>
    </main>
  )
}
