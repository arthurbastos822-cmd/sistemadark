import { cn } from "@/lib/utils"
import { I } from "@/components/Icons"

const variants = {
  default: { box: "bg-card text-foreground border-border", icon: I.alertCircle, iconClass: "text-muted-foreground" },
  info: { box: "bg-primary/10 text-foreground border-primary/30", icon: I.alertCircle, iconClass: "text-primary" },
  success: { box: "bg-success/10 text-foreground border-success/30", icon: I.checkCircle, iconClass: "text-success" },
  warning: { box: "bg-warning/10 text-foreground border-warning/30", icon: I.alertTriangle, iconClass: "text-warning" },
  destructive: { box: "bg-destructive/10 text-foreground border-destructive/40", icon: I.alertCircle, iconClass: "text-destructive" },
}

export function Alert({ className, variant = "default", title, icon, children, action, ...props }) {
  const cfg = variants[variant] || variants.default
  const Icon = icon || cfg.icon
  return (
    <div
      role="alert"
      className={cn("relative flex w-full gap-3 rounded-lg border p-3 text-sm", cfg.box, className)}
      {...props}
    >
      {Icon ? <Icon className={cn("mt-0.5 size-4 shrink-0", cfg.iconClass)} aria-hidden="true" /> : null}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {title ? <p className="text-sm font-medium leading-tight">{title}</p> : null}
        {children ? <div className="text-xs leading-relaxed text-muted-foreground">{children}</div> : null}
      </div>
      {action ? <div className="shrink-0 self-center">{action}</div> : null}
    </div>
  )
}

export function AlertTitle({ className, ...props }) {
  return <p className={cn("text-sm font-medium leading-tight", className)} {...props} />
}
export function AlertDescription({ className, ...props }) {
  return <div className={cn("text-xs leading-relaxed text-muted-foreground", className)} {...props} />
}
