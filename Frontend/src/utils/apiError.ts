export function apiError(error: unknown, fallback: string) {
  const details = error as {
    response?: { data?: { message?: string } };
    code?: string;
    message?: string;
  };
  return (
    details.response?.data?.message ||
    (details.code === "ERR_NETWORK"
      ? "We couldn’t reach the server. Please check your connection and try again."
      : fallback)
  );
}
