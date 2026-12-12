// The state the register form gets back from its Server Action (F1.AC2, AC3,
// AC11). Kept in its own module with no server-only imports, so the client
// form can import the constant and the type. Never holds the password.

export type RegisterFieldName = "email" | "password" | "householdName";

export type RegisterFormState = {
  status: "idle" | "error";
  // Set when the problem belongs to one field; absent for a form-level error.
  field?: RegisterFieldName;
  message?: string;
};

export const INITIAL_REGISTER_STATE: RegisterFormState = { status: "idle" };
