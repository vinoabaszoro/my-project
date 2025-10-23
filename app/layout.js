import './globals.css'

export const metadata = {
  title: 'Pemilihan OSIS',
  description: 'Demo Tailwind',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
