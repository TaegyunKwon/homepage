import localFont from 'next/font/local'
import type { Metadata } from 'next'
import Performance from '../components/Performance'
import '../styles/globals.css'

const cormorant = localFont({
  src: [
    { path: './fonts/cormorant-garamond-latin-300-normal.woff2', weight: '300', style: 'normal' },
    { path: './fonts/cormorant-garamond-latin-300-italic.woff2', weight: '300', style: 'italic' },
  ],
  variable: '--display',
  display: 'swap',
});

const geist = localFont({ src: './fonts/GeistVF.woff', variable: '--font-geist-sans', display: 'swap' })
const geistMono = localFont({ src: './fonts/GeistMonoVF.woff', variable: '--font-geist-mono', display: 'swap' })

export const metadata: Metadata = {
  title: "Taegyun Kwon — Music, Technology & Art",
  description: "I believe music is something we can understand. I’m Taegyun Kwon, a music AI researcher, amateur pianist, and CEO of SORI.",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body id="top" className={`${geist.variable} ${geistMono.variable} ${cormorant.variable}`}>
        <Performance>{children}</Performance>
      </body>
    </html>
  );
}
