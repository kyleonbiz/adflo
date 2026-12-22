const THEME_KEY = "adflo.theme";
const UI_SIZE_KEY = "adflo.ui-size";

/**
 * AdFlo is Day only. Runs before first paint (see the root layout): it clears any Night choice saved earlier
 * and makes sure the page is never dark, whatever the device is set to. It also puts the saved display size (see ui-size.ts) on <html>.
 */
export const THEME_INIT_SCRIPT = `try{localStorage.removeItem("${THEME_KEY}")}catch(e){}document.documentElement.classList.remove("dark");try{var z=localStorage.getItem("${UI_SIZE_KEY}");if(z)document.documentElement.setAttribute("data-ui-size",z)}catch(e){}`;
