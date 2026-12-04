import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Loader2, ArrowRight } from "lucide-react";
import { authApi } from "../api/authApi";
import { AuthLayout } from "../components/AuthLayout";
import { FormField } from "../components/FormField";
import { apiError } from "../utils/apiError";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [stage, setStage] = useState<"email" | "reset" | "done">("email");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (stage === "email") {
        await authApi.forgotPassword(email.trim().toLowerCase());
        setStage("reset");
      } else {
        await authApi.setNewPassword({
          email: email.trim().toLowerCase(),
          otp,
          newPassword: password,
        });
        setStage("done");
      }
    } catch (err) {
      setError(
        apiError(err, "We couldn’t complete the reset. Please try again."),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthLayout
      title={
        stage === "done"
          ? "You’re all set."
          : stage === "reset"
            ? "Choose a new password."
            : "Let’s get you back in."
      }
      description={
        stage === "done"
          ? "Your password has been updated. Use it the next time you sign in."
          : stage === "reset"
            ? `If an account exists for ${email}, a 6-digit code has been sent to it.`
            : "Enter your email and we’ll send a password reset code."
      }
      footer={<Link to="/login">Back to sign in</Link>}
    >
      {error && (
        <p className="form-alert" role="alert">
          {error}
        </p>
      )}
      {stage === "done" ? (
        <Link className="primary-action" to="/login">
          Go to sign in <ArrowRight size={17} />
        </Link>
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={busy} className="form-stack">
            <FormField
              label="Email address"
              type="email"
              name="email"
              autoComplete="email"
              required
              readOnly={stage === "reset"}
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {stage === "reset" && (
              <>
                <FormField
                  label="Verification code"
                  name="code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  minLength={6}
                  required
                  placeholder="6-digit code"
                  value={otp}
                  onChange={(e) =>
                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                />
                <FormField
                  label="New password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={72}
                  hint="Use 8–72 characters."
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </>
            )}
            <button className="primary-action" type="submit">
              {busy ? (
                <Loader2 className="animate-spin" size={18} />
              ) : stage === "email" ? (
                "Send reset code"
              ) : (
                "Update password"
              )}
            </button>
            {stage === "reset" && (
              <button
                type="button"
                className="text-action"
                onClick={() => {
                  setStage("email");
                  setOtp("");
                  setError("");
                }}
              >
                Use a different email or request a new code
              </button>
            )}
          </fieldset>
        </form>
      )}
    </AuthLayout>
  );
}
