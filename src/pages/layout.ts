import { img } from "../art/img";
import { html, raw, type Html } from "../html";
import type { Errand, Piece } from "../town";

/** `script`: one more script from /public, for the few pages that do something. */
export interface Frame { title: string; body: Html; css: string; description?: string; image?: string; noindex?: boolean; bodyClass?: string; script?: string }

export const page = (f: Frame) => html`<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${f.title}</title>
<meta name="color-scheme" content="light dark">${f.description && html`<meta name="description" content="${f.description}"><meta property="og:description" content="${f.description}">`}
<meta property="og:title" content="${f.title}"><meta property="og:type" content="website">${f.image && html`<meta property="og:image" content="${f.image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">`}
${f.noindex && raw('<meta name="robots" content="noindex">')}
<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="/base.css"><link rel="stylesheet" href="/${f.css}.css"><script src="/copy.js" defer></script>${f.script && html`<script src="/${f.script}.js" defer></script>`}</head>
<body class="${f.bodyClass ?? f.css}"><a class="skip" href="#main">Skip to the page</a>${f.body}</body></html>`.text;

export const foot = html`<footer class="foot"><p>A joke test in a made-up town. Nothing to do with the DVSA or any real driving test, or any real prawn.</p><p><a href="/">Start again</a> <a href="/about">About the hazards</a> <a href="/source">Source code</a></p></footer>`;
/** Only on pages a driver isn't sent round: the front page, results and the table itself. A driver mid-test has no reason to see who else drove. */
export const footLeague = html`<footer class="foot"><p>A joke test in a made-up town. Nothing to do with the DVSA or any real driving test, or any real prawn.</p><p><a href="/">Start again</a> <a href="/about">About the hazards</a> <a href="/league">League table</a> <a href="/source">Source code</a></p></footer>`;

/** The slip as written, with anything the passenger has changed crossed out and written again. */
export const written = (text: Piece[]) => text.map((p) => (typeof p === "string" ? p : html`<s><span class="vh">(crossed out: </span>${p.was}<span class="vh">)</span></s> <ins>${p.now}</ins>`));

/** On every page in town as well. Anybody might be sent straight to one. */
const joke = html`<footer class="joke"><p>Part of a joke driving test in a made-up town. Nothing here is real, for sale or cancellable. <a href="/about">About the hazards</a></p></footer>`;

/** Around every page in town: the way back to the car, and what the slip says about this place. */
export const inTown = (car: string, errand: Errand, body: Html, more?: { links: Html; news: Html[] }) => html`<nav class="dash" aria-label="Your test"><a href="${car}">${img("car")}Back to the car</a>${more?.links}<details><summary>Your ${errand.also ? "errands" : "errand"} here</summary><p>${written(errand.text)}</p>${errand.also && html`<p>${errand.also}</p>`}${more && more.news.length > 0 && html`<p>Said since you set off:</p>${more.news}`}</details></nav><main id="main" class="site">${body}</main>${joke}`;
