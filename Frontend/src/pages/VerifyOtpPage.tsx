import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { AuthLayout } from "../components/AuthLayout";
import { FormField } from "../components/FormField";
import { apiError } from "../utils/apiError";

export default function VerifyOtpPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { verifyOtp, resendOtp, user } = useAuth();
  const email =
    (location.state as { email?: string })?.email ||
    user?.email ||
    sessionStorage.getItem("verificationEmail") ||
    "";
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);
  if (!email) return <Navigate to="/login" replace />;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || resending) return;
    setBusy(true);
    setError("");
    try {
      await verifyOtp(otp, email);
      sessionStorage.removeItem("verificationEmail");
      navigate("/app", { replace: true });
    } catch (err) {
      setError(
        apiError(err, "We couldn’t verify this code. Please try again."),
      );
    } finally {
      setBusy(false);
    }
  };
  const resend = async () => {
    if (cooldown || resending || busy) return;
    setResending(true);
    setError("");
    setNotice("");
    try {
      await resendOtp(email);
      setCooldown(60);
      setNotice("A new code has been sent. Check your inbox and spam folder.");
    } catch (err) {
      setError(apiError(err, "We couldn’t resend the code. Please try again."));
    } finally {
      setResending(false);
    }
  };
  return (
    <AuthLayout
      title="Check your inbox."
      description={`Enter the 6-digit verification code sent to ${email}.`}
      footer={<Link to="/login">Use a different account</Link>}
    >
      {error && (
        <p role="alert" className="form-alert">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="form-notice">
          {notice}
        </p>
      )}
      <form onSubmit={submit}>
        <fieldset disabled={busy || resending} className="form-stack">
          <FormField
            label="Verification code"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            minLength={6}
            maxLength={6}
            required
            autoFocus
            placeholder="000000"
            value={otp}
            onChange={(e) =>
              setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
            }
            hint="You can paste the complete code here."
          />
          <button type="submit" className="primary-action">
            {busy ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              "Verify email"
            )}
          </button>
        </fieldset>
      </form>
      <button
        type="button"
        className="text-action resend-action"
        disabled={!!cooldown || resending || busy}
        onClick={() => void resend()}
      >
        {resending
          ? "Sending…"
          : cooldown
            ? `Resend code in ${cooldown}s`
            : "Didn’t get a code? Resend it"}
      </button>
    </AuthLayout>
  );
}
