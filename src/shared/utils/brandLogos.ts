export type BrandLogo = { src: string; alt: string; bg?: string; pad?: number }

const BANK_LOGOS: Record<string, BrandLogo> = {
  'HDFC Demo Bank': { src: '/brand-logos/hdfc.svg', alt: 'HDFC Bank' },
  'SBI Demo Bank': { src: '/brand-logos/sbi.svg', alt: 'SBI' },
  'ICICI Demo Bank': { src: '/brand-logos/icici.svg', alt: 'ICICI Bank' },
  'Axis Demo Bank': { src: '/brand-logos/axis.svg', alt: 'Axis Bank' },
  'Kotak Demo Bank': { src: '/brand-logos/kotak.svg', alt: 'Kotak Mahindra Bank' },
}

const UPI_LOGOS: Record<string, BrandLogo> = {
  google_pay: { src: '/brand-logos/google-pay.svg', alt: 'Google Pay' },
  paytm: { src: '/brand-logos/paytm.svg', alt: 'Paytm' },
  phonepe: { src: '/brand-logos/phonepe.svg', alt: 'PhonePe' },
  bhim: { src: '/brand-logos/bhim.svg', alt: 'BHIM' },
}

export function getBankLogo(name: string): BrandLogo | null {
  return BANK_LOGOS[name] || null
}

export function getUpiLogo(id: string): BrandLogo | null {
  return UPI_LOGOS[id] || null
}
