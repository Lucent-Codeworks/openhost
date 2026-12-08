import { createContext, useContext } from "react";

export type Surface = "classic" | "console";

/**
 * Lets shared primitives (Card, AlertBlock) match the console's look when a
 * classic panel is reused inside a console page, without forking the panel.
 */
export const SurfaceContext = createContext<Surface>("classic");

export const useSurface = () => useContext(SurfaceContext);
