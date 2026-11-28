import Link from 'next/link'
import { FindFriendsForm } from '@/components/FindFriendsForm'
import { DUMMY_FRIENDS } from '@/lib/local-profile'

const avatarColors: Record<string, string> = {
  violet: 'from-violet-400 to-indigo-600',
  blue: 'from-cyan-400 to-blue-600',
  coral: 'from-orange-300 to-rose-500',
  green: 'from-emerald-300 to-teal-600',
  gold: 'from-amber-300 to-orange-500',
}

export default function FriendListPage() {
  return (
    <main className="min-h-screen bg-[var(--scene-deep-water)] px-6 py-10 text-[var(--ink)] sm:px-10">
      <section className="mx-auto grid w-full max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
        <div>
          <Link
            href="/"
            className="mb-7 inline-flex rounded-lg bg-sky-100 px-3 py-2 text-xs font-extrabold text-sky-800 transition-colors hover:bg-sky-200"
          >
            Back to profile
          </Link>
          <div className="rounded-[28px] border border-[var(--line)] bg-[var(--card)] p-6 shadow-[0_9px_28px_rgba(34,100,117,.07)] sm:p-8">
            <span className="eyebrow">Your community</span>
            <h1 className="mt-1 font-[Manrope] text-3xl font-extrabold tracking-[-.04em]">
              Your Friends
            </h1>

            <ul className="mt-7 grid gap-3">
              {DUMMY_FRIENDS.map((friend) => (
                <li
                  className="flex items-center gap-4 rounded-2xl border border-[var(--line)] bg-white/60 p-3.5"
                  key={friend.id}
                >
                  <span
                    className={`grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${avatarColors[friend.avatarColor] ?? avatarColors.violet} font-[Manrope] text-sm font-extrabold text-white shadow-sm`}
                  >
                    {friend.name
                      .split(' ')
                      .map((part) => part[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <strong className="block truncate text-sm">{friend.name}</strong>
                    <span className="mt-1 block text-xs text-[var(--muted)]">
                      @{friend.username}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <FindFriendsForm />
      </section>
    </main>
  )
}
