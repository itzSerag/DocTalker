import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/AuthContext";
import { AuthLayout } from "../components/AuthLayout";
import { apiError } from "../utils/apiError";

export default function OAuthCallbackPage() {
  const [error, setError] = useState("");
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const request = useRef<Promise<void> | null>(null);
  useEffect(() => {
    let current = true;
    if (!request.current) {
      const code = new URLSearchParams(window.location.hash.slice(1)).get(
        "code",
      );
      window.history.replaceState(null, "", window.location.pathname);
      request.current = (async () => {
        if (!code) throw new Error("Missing sign-in code");
        const { data } = await apiClient.post<{ token: string }>(
          "/user/auth/google/exchange",
          { code },
        );
        localStorage.setItem("token", data.token);
        await refreshUser();
      })();
    }
    request.current
      .then(() => {
        if (current) navigate("/app", { replace: true });
      })
      .catch((err) => {
        if (current)
          setError(
            apiError(err, "Google sign-in could not finish. Please try again."),
          );
      });
    return () => {
      current = false;
    };
    // The one-use exchange must run once, including in React Strict Mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <AuthLayout
      title={error ? "Let’s try that again." : "Signing you in…"}
      description="Finishing your Google sign-in securely."
    >
      {error ? (
        <>
          <p role="alert" className="form-alert">
            {error}
          </p>
          <Link to="/login" className="primary-action">
            Back to sign in
          </Link>
        </>
      ) : (
        <Loader2 className="animate-spin" aria-label="Signing in" />
      )}
    </AuthLayout>
  );
}
