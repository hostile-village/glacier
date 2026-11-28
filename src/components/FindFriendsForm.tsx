'use client'

import { type FormEvent, useState } from 'react'

export function FindFriendsForm() {
  const [message, setMessage] = useState('')

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    event.currentTarget.reset()
    setMessage('Friends list is static in this prototype.')
  }

  return (
    <aside className="rounded-[28px] border border-[var(--line)] bg-[var(--card)] p-5 shadow-[0_9px_28px_rgba(34,100,117,.07)]">
      <h2 className="font-[Manrope] text-base font-extrabold">Find Friends</h2>
      <form className="mt-4 grid gap-2" onSubmit={submit}>
        <label className="sr-only" htmlFor="friend-username">
          Find username
        </label>
        <input
          autoCapitalize="none"
          autoComplete="off"
          className="w-full rounded-xl border border-[var(--line)] bg-[var(--ice)] px-3 py-2.5 text-sm outline-none placeholder:text-[var(--muted)] focus:border-sky-400"
          id="friend-username"
          name="username"
          placeholder="find username"
          required
        />
        <button
          className="rounded-xl bg-sky-100 px-3 py-2.5 text-xs font-extrabold text-sky-800 transition-colors hover:bg-sky-200"
          type="submit"
        >
          Add friend
        </button>
      </form>
      {message && (
        <p aria-live="polite" className="mt-3 text-xs font-semibold text-[var(--muted)]">
          {message}
        </p>
      )}
    </aside>
  )
}
