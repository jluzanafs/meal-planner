// The state the login form gets back from its Server Action (F1.AC6, AC11).
// Kept in its own module with no server-only imports, so the client form can
// import the constant and the type. Never holds the password.

export type LoginFieldName = "email" | "password";

export type LoginFormState = {
  status: "idle" | "error";
  // Set when the problem belongs to one blank field; absent for a form-level error.
  field?: LoginFieldName;
  message?: string;
};

export const INITIAL_LOGIN_STATE: LoginFormState = { status: "idle" };
