import { cn } from "@/lib/utils"

export function FieldGroup({ className, ...props }) {
  return <div className={cn("flex flex-col gap-4", className)} {...props} />
}
export function Field({ className, ...props }) {
  return <div role="group" className={cn("flex flex-col gap-1.5", className)} {...props} />
}
export function FieldLabel({ className, ...props }) {
  return <span className={cn("text-xs font-medium text-foreground", className)} {...props} />
}
export function FieldDescription({ className, ...props }) {
  return <p className={cn("text-xs text-muted-foreground", className)} {...props} />
}
export function FieldError({ className, children, ...props }) {
  if (!children) return null
  return (
    <p role="alert" className={cn("text-xs font-medium text-destructive", className)} {...props}>
      {children}
    </p>
  )
}
