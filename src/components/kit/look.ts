/** Shared button and link styles. Kept apart from ui.tsx so server pages can use them too. */
export const BUTTON = {
  main: "inline-flex min-h-[46px] items-center justify-center rounded-lg bg-pine px-5 text-[15px] font-semibold text-white hover:bg-ink disabled:opacity-60",
  brass: "inline-flex min-h-[46px] items-center justify-center rounded-lg bg-pine px-5 text-[15px] font-semibold text-white hover:bg-ink disabled:opacity-60",
  plain: "inline-flex min-h-[46px] items-center justify-center rounded-lg border border-pine/40 bg-white px-5 text-[15px] font-semibold text-pine hover:border-pine disabled:opacity-60",
};
export const LINK = "font-semibold text-pine underline underline-offset-4";
