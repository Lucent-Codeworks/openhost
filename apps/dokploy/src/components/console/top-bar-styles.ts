export const topBarButton =
	"flex h-7 items-center gap-1.5 rounded-md px-2 text-sm text-topbar-foreground/90 outline-none hover:bg-white/10 hover:text-topbar-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-white/10";

// Ghost buttons hover to the muted surface colour, which reads as a light
// patch on the dark bar, so the top bar overrides every hover state.
export const topBarIconButton =
	"size-8 text-topbar-foreground/90 hover:bg-white/10 hover:text-topbar-foreground aria-expanded:bg-white/10 aria-expanded:text-topbar-foreground dark:hover:bg-white/10";
