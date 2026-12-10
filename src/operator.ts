// Who's responsible for a public copy of the site. None of this can be made up, so it's empty until somebody fills it in,
// in the settings and not in the code. The About page shows the gaps, and the site won't start in public while there are any.

export interface Operator { who: string; contact: string; host: string; basis: string }
export const GAPS: Record<keyof Operator, [setting: string, means: string]> = {
  who: ["RUN_BY", "who runs the site"], contact: ["CONTACT", "how to reach them"], host: ["HOSTED_BY", "which company hosts it, where, and what it logs"], basis: ["LEGAL_BASIS", "the legal basis for keeping names and results"],
};
type Env = Record<string, string | undefined>;
export const operatorFrom = (env: Env): Operator => Object.fromEntries(Object.entries(GAPS).map(([k, [setting]]) => [k, (env[setting] ?? "").trim()])) as unknown as Operator;
/** The public address: https, a host, and nothing after it. Empty if it isn't that. */
export function originFrom(env: Env): string {
  const said = (env["ORIGIN"] ?? "").trim();
  // new URL() would take "https:///about" to mean a site called "about".
  if (!/^https:\/\/[^/?#\\]/i.test(said)) return "";
  try { const u = new URL(said); return u.protocol === "https:" && /[a-z0-9]/.test(u.hostname) ? u.origin : ""; } catch { return ""; }
}
/** What's stopping this from going public. Nothing matters on somebody's own computer. */
export function missing(env: Env): string[] {
  if (env["NODE_ENV"] !== "production" && !env["ORIGIN"]) return [];
  const o = operatorFrom(env);
  return [...(originFrom(env) ? [] : ["ORIGIN: the site's public https address"]), ...(Object.keys(GAPS) as (keyof Operator)[]).filter((k) => !o[k]).map((k) => `${GAPS[k][0]}: ${GAPS[k][1]}`)];
}
