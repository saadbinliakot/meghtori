import { ZodType } from 'zod';

/** Parse input against a zod schema or throw a 400 VALIDATION_ERROR. */
export function parseOrThrow<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const message = result.error.issues
      .map(issue => `${issue.path.join('.') || 'input'}: ${issue.message}`)
      .join('; ');
    throw Object.assign(new Error(message), { status: 400, code: 'VALIDATION_ERROR' });
  }
  return result.data;
}
