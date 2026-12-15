import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant =
  | "primary"
  | "mark"
  | "secondary"
  | "ghost"
  | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary:
    "border-line-strong bg-ink text-canvas shadow-control hover:bg-ink/90 hover:-translate-x-px hover:-translate-y-px",
  mark: "border-line-strong bg-riso-butter text-riso-ink font-bold shadow-control hover:bg-riso-coral hover:text-riso-ink hover:-translate-x-px hover:-translate-y-px",
  secondary:
    "border-line-strong bg-surface text-ink shadow-control hover:bg-riso-butter hover:text-riso-ink hover:-translate-x-px hover:-translate-y-px",
  ghost:
    "border-transparent bg-transparent text-muted hover:border-line-strong/30 hover:bg-surface-2 hover:text-ink",
  danger:
    "border-line-strong bg-riso-coral text-riso-ink font-semibold shadow-control hover:bg-riso-coral/90 hover:-translate-x-px hover:-translate-y-px",
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: "h-8 px-3.5 text-xs",
  md: "h-9 px-4 text-sm",
  lg: "h-11 px-5 text-sm",
  icon: "size-9",
};

export function buttonStyles({
  variant = "secondary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(
    "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border-2 font-semibold transition-[color,background-color,border-color,box-shadow,transform] duration-[150ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:translate-x-px active:translate-y-px motion-reduce:transition-none motion-reduce:transform-none motion-reduce:hover:translate-x-0 motion-reduce:hover:translate-y-0 motion-reduce:active:translate-x-0 motion-reduce:active:translate-y-0",
    "tap-control",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
    "disabled:pointer-events-none disabled:opacity-50",
    VARIANT_CLASS[variant],
    SIZE_CLASS[size],
    className,
  );
}

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      type={type}
      className={buttonStyles({ variant, size, className })}
      {...props}
    />
  );
}

export function ButtonLink({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <Link className={buttonStyles({ variant, size, className })} {...props} />
  );
}

export function IconButton({
  label,
  variant = "secondary",
  className,
  children,
  ...props
}: Omit<ComponentProps<"button">, "aria-label" | "title"> & {
  label: string;
  variant?: ButtonVariant;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={buttonStyles({
        variant,
        size: "icon",
        className: cn("tap", className),
      })}
      {...props}
    >
      {children}
    </button>
  );
}
