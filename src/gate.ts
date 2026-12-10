// Limits how fast tests can be started. Addresses are never stored: each is scrambled with a key that only
// exists while the site is running, counted for a day at most, and dropped.

export interface Gate { (client: string, now: number): Promise<boolean> }

/** `each` and `all` are for a minute. `daily` is the most from one network in a day, so nobody can fill the car park alone. */
export function gate({ each = 20, all = 300, every = 60_000, daily = 200 } = {}): Gate {
  let salt = new Uint8Array(32), counts = new Map<string, number>(), since = -Infinity, total = 0, today = new Map<string, number>(), dawn = -Infinity;
  return async (client, now) => {
    if (now - dawn >= 24 * 3600_000) { today = new Map(); dawn = now; salt = crypto.getRandomValues(new Uint8Array(32)); since = -Infinity; }
    if (now - since >= every) { counts = new Map(); total = 0; since = now; }
    const digest = await crypto.subtle.digest("SHA-256", new Uint8Array([...salt, ...new TextEncoder().encode(network(client))]));
    const key = [...new Uint8Array(digest).slice(0, 9)].join("."), n = (counts.get(key) ?? 0) + 1, sofar = today.get(key) ?? 0;
    if (n > each || total >= all || sofar >= daily) return false;
    counts.set(key, n); today.set(key, sofar + 1); total++;
    return true;
  };
}

/** Who's asking. Normally the address the connection came from. Behind a host's proxy that's the proxy, so name the header
 *  the proxy fills in. Where a header holds a list, the last entry is the one the nearest proxy wrote; the rest can be made up. */
export const clientFrom = (headers: Headers, connection: string, trusted = "") => (trusted && headers.get(trusted)?.split(",").pop()?.trim()) || connection;

/** One home or server usually has a whole /64 of IPv6 addresses, so all of those count as one visitor. */
export function network(address: string): string {
  const a = address.toLowerCase().replace(/^\[|\]$/g, "").replace(/%.*$/, ""), mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a);
  if (mapped) return mapped[1]!;
  if (!a.includes(":")) return a;
  const [left = "", right] = a.split("::"), l = left ? left.split(":") : [], r = right ? right.split(":") : [];
  const all = right === undefined ? l : [...l, ...Array<string>(Math.max(0, 8 - l.length - r.length)).fill("0"), ...r];
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}
