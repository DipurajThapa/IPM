/** Shared styles of the public pages. One width, one button shape, one section rhythm. */
const BUTTON_BASE = "inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-lg px-6 text-[15px] font-semibold transition duration-200 hover:shadow-raised active:scale-[0.97] [&_svg]:transition-transform [&:hover_svg]:-rotate-12 [&_svg]:h-[18px] [&_svg]:w-[18px]";
export const BTN = `${BUTTON_BASE} bg-pine text-white hover:bg-ink`;
export const BTN_LINE = `${BUTTON_BASE} border border-pine/40 bg-white text-pine hover:border-pine`;
export const BTN_LIGHT = `${BUTTON_BASE} bg-white text-pine`;
export const WRAP = "mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-16 xl:px-6";
export const SECTION = `${WRAP} py-16 lg:py-24`;
