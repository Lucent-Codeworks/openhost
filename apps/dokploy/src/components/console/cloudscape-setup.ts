import "@cloudscape-design/global-styles/index.css";
import { applyTheme, type Theme } from "@cloudscape-design/components/theming";
import {
	applyDensity,
	applyMode,
	Density,
	Mode,
} from "@cloudscape-design/global-styles";
import { useTheme } from "next-themes";
import { useEffect } from "react";

const accent = { light: "#0a66c2", dark: "#5aa9ff" };
const accentHover = { light: "#084f96", dark: "#7dbcff" };
const accentActive = { light: "#063e75", dark: "#a3d0ff" };

// openhost's own accent instead of Cloudscape's default blue, so the console
// doesn't read as an AWS product.
const theme: Theme = {
	tokens: {
		colorBackgroundButtonPrimaryDefault: accent,
		colorBackgroundButtonPrimaryHover: accentHover,
		colorBackgroundButtonPrimaryActive: accentActive,
		colorBorderButtonNormalDefault: accent,
		colorBorderButtonNormalHover: accentHover,
		colorBorderButtonNormalActive: accentActive,
		colorTextButtonNormalDefault: accent,
		colorTextButtonNormalHover: accentHover,
		colorTextButtonNormalActive: accentActive,
		colorTextLinkDefault: accent,
		colorTextLinkHover: accentHover,
		colorTextAccent: accent,
		colorBorderItemFocused: accent,
		colorBorderItemSelected: accent,
		colorBackgroundControlChecked: accent,
	},
};

let themeApplied = false;

/** Applies the openhost theme, compact density and the current colour mode. */
export const useCloudscapeSetup = () => {
	const { resolvedTheme } = useTheme();

	useEffect(() => {
		if (themeApplied) return;
		themeApplied = true;
		applyTheme({ theme });
		applyDensity(Density.Compact);
	}, []);

	useEffect(() => {
		applyMode(resolvedTheme === "dark" ? Mode.Dark : Mode.Light);
	}, [resolvedTheme]);
};
