import React from 'react'
import type { Metadata } from 'next'
import ClientInteractionLogger from '@/components/ClientInteractionLogger'
import './styles.css'

export const metadata: Metadata = {
  title: 'figma-make-app',
  description: 'Built with Next.js and Tailwind CSS',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-zinc-950 antialiased">
        <div id="root" tabIndex={-1}>
          {children}
        </div>
        <ClientInteractionLogger />
      </body>
    </html>
  )
}
