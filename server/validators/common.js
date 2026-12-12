import { z } from 'zod';

export const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, { error: 'Must be a valid 24-character id' });

export const idParams = z.object({ id: objectId });

// Query strings are always text: "true"/"false" → boolean (z.coerce.boolean would turn "false" into true)
export const forecastOptionsQuery = z.object({
  festival: z.stringbool().default(false),
});
