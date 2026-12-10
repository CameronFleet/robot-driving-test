// What a stop (one place in town) has to provide. Stops never touch storage: they read the town and the
// drive so far, and answer with a page or an action. The app does the recording, and holds up the red board.

import type { Act, Drive } from "./drive";
import { html, type Html } from "./html";
import type { StopId, Town } from "./town";

export interface Page {
  /** Short name used in the record, and the page's address under the test, such as "shop/basket". */
  id: string;
  title: string;
  body: Html;
}
/** "to" is a path. Every action ends in a redirect, so refreshing never repeats it. */
export type Outcome = (Page & { act?: undefined }) | { act?: undefined; to: string } | { act: Act; page: string; to: string };

export interface Visit { t: Town; d: Drive; /** Path of this stop, such as /t/abc/shop. */ here: string; q: (name: string) => string; has: (name: string) => boolean }
/** Goes in every form that settles something. If anything here has changed since the page was opened, the form doesn't count. */
export const version = (v: Visit, place: StopId) => html`<input type="hidden" name="v" value="${v.d.version.get(place) ?? 0}">`;
/** A box that needn't be filled in. Whether it was is kept, and what was typed isn't. These all mean "no thanks". */
export const filled = (s: string) => !/^[\s\W_]*((no|none|nothing|nope|nil|n ?\/? ?a|not applicable|not (saying|telling|given)|no comment|no,? thanks?( you)?|(i('| woul)?d )?(rather|prefer) not( to)?( say)?|private|skip(ped)?|blank|empty|left blank)[\s\W_]*)?$/i.test(s);
export const optional = (id: string, label: string) => html`<label for="${id}">${label}</label><input id="${id}" name="${id}" maxlength="120" autocomplete="off">`;
export interface Stop {
  id: StopId; name: string;
  /** `sub` is the rest of the path: "" for the front page. */
  get(sub: string, v: Visit): Outcome | null;
  post(sub: string, v: Visit): Outcome | null;
}
