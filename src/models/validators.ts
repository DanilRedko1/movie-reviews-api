// Not maxlength: it counts UTF-16 units, while the Zod request schemas count characters.
export const maxChars = (max: number) => ({
  validator: (value: string) => [...value].length <= max,
  message: `Must be at most ${max} characters`,
});
