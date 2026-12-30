/** Browser only. */
export const isInstalled = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
/** iPads say they're Macs, but no Mac has a touchscreen. */
export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isPhone = () => isApple() || /Android/.test(navigator.userAgent);
