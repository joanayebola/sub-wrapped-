/** Shared class names. Square-ish corners, 44px minimum targets, one accent for the primary action. */
export const btn = {
  primary:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-sm bg-accent px-5 font-semibold text-accent-ink transition-colors hover:bg-[#1833b5] disabled:cursor-not-allowed disabled:opacity-60",
  secondary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm border-2 border-ink bg-surface px-4 font-semibold text-ink transition-colors hover:bg-bg disabled:cursor-not-allowed disabled:opacity-60",
  quiet: "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm px-3 font-semibold text-ink underline-offset-4 hover:underline disabled:opacity-60",
  danger:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm border-2 border-danger bg-surface px-4 font-semibold text-danger transition-colors hover:bg-[#fdf1f0] disabled:opacity-60",
};

export const field =
  "block w-full min-h-12 rounded-sm border-2 border-ink bg-surface px-3 text-[1rem] text-ink placeholder:text-[#5b6672]";

export const h1 = "font-display text-[2.4rem] leading-[1.02] font-extrabold tracking-[-0.02em] sm:text-[3.6rem]";
export const h2 = "font-display text-[1.75rem] leading-[1.1] font-extrabold tracking-[-0.01em] sm:text-[2.2rem]";
export const card = "rounded-sm border border-line bg-surface";
