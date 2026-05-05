import type { Metadata } from 'next'
import { Cinzel, Noto_Serif_JP } from 'next/font/google'
import './globals.css'
 
const cinzel = Cinzel({
  subsets: ['latin'],
  variable: '--font-cinzel',
  weight: ['400', '700', '900'],
})
 
const notoSerifJP = Noto_Serif_JP({
  subsets: ['latin'],
  variable: '--font-noto',
  weight: ['400', '700'],
})
 
export const metadata: Metadata = {
  title: '忍者 Ninja Parkour — Rescue Princess Hime',
  description: 'A body-controlled ninja parkour game',
}
 
export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${cinzel.variable} ${notoSerifJP.variable}`}>
      <body>{children}</body>
    </html>
  )
}