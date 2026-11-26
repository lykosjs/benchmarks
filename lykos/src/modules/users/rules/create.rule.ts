import type { ValidationSchema } from 'riser-bob';

export const CreateUserRule = {
  /*
   * name: ["required", "string", "minLength:3", "maxLength:50"],
   *  email: ["required", "email"],
   *  password: ["required", "string", "minLength:8", "maxLength:40"],
   */
} satisfies ValidationSchema;
