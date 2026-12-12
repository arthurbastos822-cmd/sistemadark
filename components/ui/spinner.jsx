import { I } from "@/components/Icons"
import { cn } from "@/lib/utils"

const sizes = { sm: "size-3.5", md: "size-4", lg: "size-6" }

export function Spinner({ className, size = "md", label = "Carregando", ...props }) {
  return (
    <span role="status" aria-label={label} className={cn("inline-flex shrink-0 items-center justify-center", className)}>
      <I.loader className={cn("animate-spin text-muted-foreground", sizes[size])} aria-hidden="true" />
    </span>
  )
}
