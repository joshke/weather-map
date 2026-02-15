import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import 'leaflet/dist/leaflet.css'
import './globals.css'
import { Providers } from './providers'

export const metadata: Metadata = {
  title: 'Europe Weather Scout',
  description: 'Find warm and sunny destinations across Europe with a full-screen weather map.',
}

type RootLayoutProps = {
  children: ReactNode
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
