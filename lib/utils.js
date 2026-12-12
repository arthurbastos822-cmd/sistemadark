import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Utility para combinar classes Tailwind com precedência correta. */
export function cn(...inputs) {
  return twMerge(clsx(inputs))
}
