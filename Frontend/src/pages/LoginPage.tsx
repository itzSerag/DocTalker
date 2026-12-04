import { useState, type FormEvent } from "react";
import {
  Link,
  useNavigate,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { Loader2, ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { AuthLayout } from "../components/AuthLayout";
import { FormField } from "../components/FormField";
import { GoogleSignIn } from "../components/GoogleSignIn";
import { apiError } from "../utils/apiError";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const state = location.state as {
    from?: string | { pathname?: string };
    message?: string;
  } | null;
  const path =
    typeof state?.from === "string" ? state.from : state?.from?.pathname;
  const destination =
    path?.startsWith("/") && !path.startsWith("//") ? path : "/app";
  const oauthError = params.get("authError");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await login({ email: email.trim().toLowerCase(), password });
      navigate(destination, { replace: true });
    } catch (err) {
      const details = err as {
        response?: { data?: { needsVerification?: boolean; email?: string } };
      };
      if (details.response?.data?.needsVerification) {
        localStorage.removeItem("token");
        navigate("/verify-otp", {
          state: { email: details.response.data.email || email.trim() },
        });
      } else
        setError(
          apiError(
            err,
            "We couldn’t sign you in. Please check your email and password.",
          ),
        );
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthLayout
      title="Welcome back."
      description="Pick up where your curiosity left off."
      footer={
        <>
          New here? <Link to="/signup">Create a free account</Link>
        </>
      }
    >
      <GoogleSignIn />
      {(error || oauthError) && (
        <p className="form-alert" role="alert">
          {error ||
            (oauthError === "unavailable"
              ? "Google sign-in isn’t configured yet. Please use email for now."
              : "Google sign-in didn’t finish. Please try again or use email.")}
        </p>
      )}
      {state?.message && !error && (
        <p className="form-notice" role="status">
          {state.message}
        </p>
      )}
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="form-stack">
          <FormField
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <FormField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Link to="/forgot-password" className="forgot-link">
            Forgot password?
          </Link>
          <button
            className="primary-action"
            type="submit"
            id="btn-login-submit"
          >
            {busy ? (
              <Loader2 className="animate-spin" size={18} />
            ) : (
              <>
                Sign in <ArrowRight size={17} />
              </>
            )}
          </button>
        </fieldset>
      </form>
    </AuthLayout>
  );
}
