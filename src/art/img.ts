// Drawings are separate files, so the pages stay short for anyone reading the HTML.
import { html, raw } from "../html";
/** A drawing's address says nothing about what's in it, so it can't give away which pickle is the posh one. */
export function artAt(name: string) { let h = 2166136261; for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619); return `/art/${(h >>> 0).toString(36).padStart(7, "0")}.svg`; }
export const img = (name: string, cls = "", alt = "") => html`<img src="${artAt(name)}" alt="${alt}"${cls && raw(` class="${cls}"`)}>`;
/** One of the league's and the dashcam's marks (src/art/marks.ts), in night inks when the page is dark. Decorative unless it has `alt`. */
export const mark = (name: string, cls = "mark", alt = "", day = false) => {
  const one = html`<img src="${artAt(`mark-${name}`)}" alt="${alt}" class="${cls}" width="32" height="32">`;
  return day ? one : html`<picture><source srcset="${artAt(`mark-${name}-night`)}" media="(prefers-color-scheme: dark)">${one}</picture>`;
};
