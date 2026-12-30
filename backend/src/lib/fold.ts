/**
 * Lower-case for matching, with İ, I and ı all read as "i".
 *
 * toLowerCase() turns "İran" into "i̇ran" (an i plus a combining dot), which
 * matches nothing a user types.
 */
export function foldTurkish(text: string): string {
  return text.replace(/[İIı]/g, "i").toLowerCase();
}
