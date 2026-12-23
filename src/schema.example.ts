/**
 * Boundary validation, once.
 *
 * Every value that comes from outside the program - a form field, a fetch
 * response, localStorage, a URL parameter, a webhook body - is parsed here
 * before the rest of the code sees it. Inside the program the type is trusted;
 * at the edge it is not.
 *
 * Copy this shape, do not import this file.
 */
import { z } from "zod";

export const EntrySchema = z.object({
  id: z.string().uuid(),
  /** Money is an integer in minor units (piastres/cents). Never a float. */
  amountMinor: z.number().int(),
  note: z.string().trim().max(500).default(""),
  occurredAt: z.coerce.date(),
  kind: z.enum(["income", "expense", "transfer"]),
});

export type Entry = z.infer<typeof EntrySchema>;

export const EntriesResponseSchema = z.object({
  items: z.array(EntrySchema),
  nextCursor: z.string().nullable(),
});

/** Returns a typed value or throws with a readable list of what was wrong. */
export function parseEntries(raw: unknown) {
  const result = EntriesResponseSchema.safeParse(raw);
  if (!result.success) {
    const detail = result.error.issues
      .map((issue) => `${issue.path.join(".") || "<root>"}: ${issue.message}`)
      .join("; ");
    throw new Error(`unexpected response shape - ${detail}`);
  }
  return result.data;
}
