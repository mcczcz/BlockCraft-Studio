// Avoid serializing database parameters, model prompts and upstream responses.
export function logFailure(operation: string, error: unknown) {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  if (!(cause instanceof Error)) {
    console.error("[mc-studio/api]", operation);
    return;
  }
  console.error("[mc-studio/api]", operation, {
    type: cause.name,
    code: "code" in cause && typeof cause.code === "string" ? cause.code : undefined,
    location: cause.stack?.split("\n").find((line) => line.startsWith("    at "))?.trim(),
  });
}
