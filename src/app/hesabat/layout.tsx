import type { Metadata } from 'next'
import './hesabat.css'

export const metadata: Metadata = {
  title: 'الحسابات — بن العمدة',
  robots: { index: false, follow: false },
}

export default function HesabatRoot({ children }: { children: React.ReactNode }) {
  return children
}
