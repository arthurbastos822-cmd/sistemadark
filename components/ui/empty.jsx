import { cn } from "@/lib/utils"

export function Empty({ 
  className, 
  children,
  icon,
  title,
  description,
  action,
  ...props 
}) {
  if (icon || title || description || action) {
    return (
      <div
        className={cn("flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border/70 p-6 text-center", className)}
        {...props}
      >
        {icon && <EmptyMedia variant="icon">{icon}</EmptyMedia>}
        {title && <EmptyTitle>{title}</EmptyTitle>}
        {description && <EmptyDescription>{description}</EmptyDescription>}
        {action && <EmptyContent>{action}</EmptyContent>}
        {children}
      </div>
    )
  }
  return (
    <div
      className={cn("flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border/70 p-6 text-center", className)}
      {...props}
    >
      {children}
    </div>
  )
}

export function EmptyHeader({ className, ...props }) {
  return <div className={cn("flex flex-col items-center gap-1", className)} {...props} />
}

export function EmptyMedia({ className, variant = "default", children, ...props }) {
  return (
    <div
      className={cn(
        "flex size-10 items-center justify-center rounded-full [&>svg]:size-5",
        variant === "icon" ? "bg-transparent" : "bg-muted text-muted-foreground",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export function EmptyTitle({ className, ...props }) {
  return <p className={cn("text-sm font-medium text-foreground", className)} {...props} />
}

export function EmptyDescription({ className, ...props }) {
  return <p className={cn("max-w-[46ch] text-xs leading-relaxed text-muted-foreground", className)} {...props} />
}

export function EmptyContent({ className, ...props }) {
  return <div className={cn("flex flex-wrap items-center justify-center gap-2", className)} {...props} />
}
