// Pre-paint scripts the shell inlines in <head>. They live outside the "use client" toggles on
// purpose: a string exported from a client file reaches a server component as a client reference,
// and the inlined script became a throwing stub, so neither setting was restored before paint.

/** Remembered on this device. The shell sets html[data-calm] before first paint from this key. */
export const CALM_KEY = "dmtool:calm";

/** Pre-paint script: restores calm mode so nothing animates on the first frame. */
export const CALM_RESTORE = `try{if(localStorage.getItem("${CALM_KEY}")==="1")document.documentElement.dataset.calm="1"}catch(e){}`;

/** Remembered on this device: "icons" when the laptop rail is collapsed. */
export const RAIL_KEY = "dmtool:rail";
/** Fired on window when a page folds or unfolds the rail for itself (the character sheet). */
export const RAIL_EVENT = "dmtool:rail";

/** Pre-paint script: restores the collapsed rail so the layout doesn't jump. */
export const RAIL_RESTORE = `try{if(localStorage.getItem("${RAIL_KEY}")==="icons")document.documentElement.dataset.rail="icons"}catch(e){}`;

/** Pre-paint script: the gold rule under the page title draws itself once per visit, on the first page only. */
export const INK_ONCE = `try{if(!sessionStorage.getItem("dmtool:ink")){sessionStorage.setItem("dmtool:ink","1");document.documentElement.dataset.ink="1";setTimeout(function(){delete document.documentElement.dataset.ink},2500)}}catch(e){}`;
