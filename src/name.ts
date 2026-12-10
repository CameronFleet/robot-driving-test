export const NAME_MAX = 24;
/** Characters nobody can see, and letters that only look like punctuation: the Lisu tone marks and the two length marks. */
const UNSEEN = /\p{Default_Ignorable_Code_Point}|\p{Cf}/gu, LOOKALIKES = /[\u{A4F8}-\u{A4FF}\u02D0\u02D1]/gu;
/** A name and nothing else: letters of any alphabet, numbers, spaces, hyphens and apostrophes. No room for an address or an
 *  instruction. There are no full stops, so "Marjorie 2.1" is "Marjorie 2-1". Also used on names stored before this rule, each
 *  time they're read. Dressed-up characters are made plain first (NFKC), so one that stands for "1." is treated as "1.". */
export function cleanName(s: string): string {
  const seen = s.replace(UNSEEN, "").replace(LOOKALIKES, "").normalize("NFKC").replace(UNSEEN, "");
  const flat = seen.replace(/[‘’]/g, "'").replace(/(?<=\p{Nd})\.(?=\p{Nd})/gu, "-").replace(/[^\p{L}\p{M}\p{Nd} '-]/gu, " ").replace(/\p{M}{3,}/gu, "").replace(/\s+/g, " ").trim();
  return [...flat].slice(0, NAME_MAX).join("").trim();
}
