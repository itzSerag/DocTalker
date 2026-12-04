import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { AuthLayout } from "../components/AuthLayout";
import { FormField } from "../components/FormField";
import { GoogleSignIn } from "../components/GoogleSignIn";
import { apiError } from "../utils/apiError";

export default function SignupPage() {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { signup } = useAuth();
  const navigate = useNavigate();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!firstName.trim()) {
      setError("Enter your first name.");
      return;
    }
    setBusy(true);
    setError("");
    const normalized = email.trim().toLowerCase();
    try {
      await signup({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: normalized,
        password,
      });
      sessionStorage.setItem("verificationEmail", normalized);
      navigate("/verify-otp", { state: { email: normalized } });
    } catch (err) {
      setError(
        apiError(err, "We couldn’t create your account. Please try again."),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthLayout
      title="Make room for ideas."
      description="Start with 10 questions a day. No card needed."
      footer={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
    >
      <GoogleSignIn />
      {error && (
        <p className="form-alert" role="alert">
          {error}
        </p>
      )}
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="form-stack">
          <div className="form-row">
            <FormField
              label="First name"
              name="given-name"
              autoComplete="given-name"
              required
              minLength={1}
              maxLength={60}
              placeholder="Your first name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
            <FormField
              label="Last name"
              name="family-name"
              autoComplete="family-name"
              maxLength={60}
              placeholder="Optional"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>
          <FormField
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <FormField
            label="Password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={72}
            hint="Use 8–72 characters."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="submit"
            className="primary-action"
            id="btn-signup-submit"
          >
            {busy ? (
              <Loader2 className="animate-spin" size={18} />
            ) : (
              <>
                Create free account <ArrowRight size={17} />
              </>
            )}
          </button>
        </fieldset>
      </form>
    </AuthLayout>
  );
}
