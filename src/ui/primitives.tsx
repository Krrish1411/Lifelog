import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, type LucideIcon } from "lucide-react";
import { useEscapeLayer } from "../utils/motion";
import { useBodyScrollLock } from "../utils/scrollLock";
import { cn } from "../components/ui";

/* ------------------------------------------------------------------ */
/* 1. Surface                                                         */
/* ------------------------------------------------------------------ */
interface SurfaceProps extends HTMLAttributes<HTMLElement> {
  as?: "div" | "section" | "article";
  padding?: "none" | "sm" | "md" | "lg";
  children: ReactNode;
}

const SURFACE_PAD: Record<NonNullable<SurfaceProps["padding"]>, string> = {
  none: "",
  sm: "p-3",
  md: "p-4 sm:p-5",
  lg: "p-5 sm:p-6",
};

export const Surface = forwardRef<HTMLElement, SurfaceProps>(
  ({ as = "div", padding = "md", className, style, onPointerMove, children, ...rest }, ref) => {
    const Comp = as as any;

    const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === "mouse") {
        const el = e.currentTarget;
        const rect = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        el.style.setProperty("--my", `${e.clientY - rect.top}px`);
      }
      onPointerMove?.(e);
    };

    return (
      <Comp
        ref={ref}
        onPointerMove={handlePointerMove}
        className={cn("ll-surface min-w-0", SURFACE_PAD[padding], className)}
        style={{
          contain: "layout paint style",
          ...style,
        }}
        {...rest}
      >
        {children}
      </Comp>
    );
  }
);
Surface.displayName = "Surface";

/* ------------------------------------------------------------------ */
/* 2. PageHeader                                                      */
/* ------------------------------------------------------------------ */
export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="min-w-0 space-y-1">
        {eyebrow && (
          <div className="text-[11.5px] font-medium text-[var(--mut)]">{eyebrow}</div>
        )}
        <h1 className="ll-page-title text-[30px] sm:text-[38px] [text-wrap:pretty]">
          {title}
        </h1>
        {subtitle && (
          <p className="text-[13.5px] text-[var(--mut)] max-w-[62ch] leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* 3. PillTabs                                                        */
/* ------------------------------------------------------------------ */
export interface PillTabOption<T extends string = string> {
  id: T;
  label: ReactNode;
  count?: number;
  icon?: LucideIcon;
}

export function PillTabs<T extends string = string>({
  tabs,
  value,
  onChange,
  sticky = false,
  className,
  ariaLabel = "Section tabs",
}: {
  tabs: readonly PillTabOption<T>[];
  value: T;
  onChange: (id: T) => void;
  sticky?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1",
        sticky &&
          "sticky top-[calc(56px+var(--safe-top,0px))] md:top-0 z-20 rounded-[14px] border border-[var(--line)] bg-[var(--surface-solid)] px-2 py-1.5",
        className
      )}
      style={sticky ? { boxShadow: "var(--shadow)" } : undefined}
    >
      {tabs.map((tab) => {
        const active = tab.id === value;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              "ll-btn inline-flex min-h-[38px] items-center gap-1.5 border px-3 py-1.5 text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer active:scale-[0.965]",
              active
                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)] hover:text-[var(--text)] hover:border-[var(--accent)]"
            )}
          >
            {Icon && <Icon size={14} strokeWidth={1.9} />}
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-px font-mono text-[10.5px] font-bold tabular-nums",
                  active
                    ? "bg-[var(--on-accent)]/15 text-[var(--on-accent)]"
                    : "bg-[var(--panel)] text-[var(--mut)]"
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. SlideDrawer                                                     */
/* ------------------------------------------------------------------ */
export function SlideDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  zIndex = 80,
  ghostMode = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  zIndex?: number;
  ghostMode?: boolean;
}) {
  useEscapeLayer(open, onClose, zIndex);
  useBodyScrollLock(open);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: ghostMode ? 0 : 1, transition: { duration: 0.14 } }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
          className={cn(
            "fixed inset-0 flex items-end md:items-stretch justify-end",
            ghostMode && "pointer-events-none"
          )}
          style={{ background: "rgba(9, 10, 14, 0.55)", zIndex }}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, x: 0 }}
            animate={{ opacity: ghostMode ? 0 : 1, y: 0, x: 0, transition: { duration: 0.18, ease: [0.16, 1, 0.3, 1] } }}
            exit={{ opacity: 0, y: 12, transition: { duration: 0.12 } }}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "ll-glass-modal w-full md:w-[360px] max-w-full max-h-[92%] md:max-h-full md:h-full rounded-t-[20px] md:rounded-t-none md:rounded-l-[20px] border-t md:border-t-0 md:border-l border-[var(--line)] bg-[var(--surface-solid)] flex flex-col overflow-hidden",
              ghostMode && "pointer-events-none"
            )}
            style={{
              boxShadow: "var(--shadow)",
              paddingBottom: "var(--safe-bottom)",
            }}
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--line)] md:hidden shrink-0" />
            <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3.5 shrink-0">
              <div className="min-w-0">
                <div className="ll-page-title text-[22px] leading-tight truncate">
                  {title}
                </div>
                {subtitle && (
                  <div className="text-[11.5px] text-[var(--mut)] truncate">{subtitle}</div>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)] hover:text-[var(--text)] cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
            {footer && (
              <div className="border-t border-[var(--line)] bg-[var(--panel2)] px-4 py-3 shrink-0">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ */
/* 5. ActionButton                                                    */
/* ------------------------------------------------------------------ */
export type ActionButtonVariant = "primary" | "secondary" | "ghost" | "danger";

interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ActionButtonVariant;
  size?: "sm" | "md" | "lg";
}

export function ActionButton({
  variant = "secondary",
  size = "md",
  className,
  ...rest
}: ActionButtonProps) {
  const variantCls: Record<ActionButtonVariant, string> = {
    primary:
      "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] hover:brightness-105",
    secondary:
      "border-[var(--line)] bg-[var(--panel2)] text-[var(--text)] hover:border-[var(--accent)]",
    ghost:
      "border-transparent bg-transparent text-[var(--mut)] hover:bg-[var(--panel2)] hover:text-[var(--text)]",
    danger:
      "border-[color-mix(in_oklab,var(--danger)_38%,transparent)] bg-[color-mix(in_oklab,var(--danger)_12%,transparent)] text-[var(--danger)] hover:brightness-105",
  };
  const sizeCls: Record<NonNullable<ActionButtonProps["size"]>, string> = {
    sm: "min-h-[38px] px-3 py-1.5 text-[12px]",
    md: "min-h-[38px] px-3.5 py-2 text-[13px]",
    lg: "min-h-[44px] px-5 py-2.5 text-[14px]",
  };
  return (
    <button
      className={cn(
        "ll-btn inline-flex items-center justify-center gap-1.5 border font-semibold whitespace-nowrap select-none active:scale-[0.965] transition-transform duration-100 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
        variantCls[variant],
        sizeCls[size],
        className
      )}
      {...rest}
    />
  );
}

/* ------------------------------------------------------------------ */
/* 6. EmptyState                                                      */
/* ------------------------------------------------------------------ */
export function EmptyState({
  icon: Icon,
  title,
  description,
  ctaLabel,
  onCta,
  children,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description: string;
  ctaLabel?: string;
  onCta?: () => void;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2.5 py-10 px-4 text-center",
        className
      )}
    >
      {Icon && (
        <div className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)]">
          <Icon size={20} strokeWidth={1.75} />
        </div>
      )}
      <h3 className="ll-page-title text-[24px] leading-tight">
        {title}
      </h3>
      <p className="max-w-[36ch] text-[13px] text-[var(--mut)] leading-relaxed">
        {description}
      </p>
      {ctaLabel && onCta && (
        <ActionButton variant="primary" size="md" onClick={onCta} className="mt-1">
          {ctaLabel}
        </ActionButton>
      )}
      {children}
    </div>
  );
}
