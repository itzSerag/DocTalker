import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Loader2, ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { paymentApi } from "../api/paymentApi";

const PLANS = [
  {
    name: "Free",
    id: "free",
    price: 0,
    duration: "No payment needed",
    features: [
      "10 questions per day",
      "5 file uploads per day",
      "PDF documents",
      "Web, YouTube, and image OCR",
    ],
  },
  {
    name: "Gold",
    id: "Gold",
    price: 29,
    duration: "31 days of access",
    features: [
      "200 questions per day",
      "30 file uploads per day",
      "PDF, DOCX, and TXT documents",
      "Web, YouTube, and image OCR",
    ],
  },
  {
    name: "Premium",
    id: "Premium",
    price: 49,
    duration: "90 days of access",
    features: [
      "500 questions per day",
      "50 file uploads per day",
      "All supported document formats",
      "Web, YouTube, and image OCR",
    ],
  },
] as const;

export function PricingCards() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const subscribe = async (id: "Gold" | "Premium") => {
    if (pending) return;
    if (!isAuthenticated) {
      navigate("/login", {
        state: { from: "/pricing", message: "Sign in to choose a plan." },
      });
      return;
    }
    setPending(id);
    setError("");
    try {
      const response = await paymentApi.createCheckoutSession(id);
      if (!response.url)
        throw new Error("Checkout is unavailable. Please try again.");
      window.location.assign(response.url);
    } catch (err) {
      const details = err as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      setError(
        details.response?.data?.message ||
          details.message ||
          "Could not open checkout.",
      );
    } finally {
      setPending(null);
    }
  };
  return (
    <>
      {error && (
        <p role="alert" className="form-alert">
          {error}
        </p>
      )}
      <div className="pricing-grid">
        {PLANS.map((plan) => {
          const current = user?.subscription === plan.id;
          const unavailable =
            current ||
            user?.subscription === "admin" ||
            (user?.subscription === "Premium" && plan.id === "Gold");
          return (
            <article
              key={plan.id}
              className={`plan-card ${plan.id === "Gold" ? "featured-plan" : ""}`}
            >
              <span className="eyebrow">
                {plan.id === "Gold"
                  ? "For your everyday reading"
                  : plan.id === "free"
                    ? "A place to start"
                    : "For a growing library"}
              </span>
              <h3>{plan.name}</h3>
              <p className="plan-price">${plan.price}</p>
              <p className="plan-duration">{plan.duration}</p>
              <ul>
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <Check size={15} />
                    {feature}
                  </li>
                ))}
              </ul>
              <button
                disabled={!!pending || unavailable}
                onClick={() =>
                  plan.id === "free"
                    ? navigate(isAuthenticated ? "/app" : "/signup")
                    : void subscribe(plan.id)
                }
                className={
                  plan.id === "Gold" ? "primary-action" : "plan-secondary"
                }
              >
                {pending === plan.id ? (
                  <Loader2 className="animate-spin" size={16} />
                ) : null}
                {current
                  ? "Your current plan"
                  : unavailable
                    ? "Included in your plan"
                    : plan.id === "free"
                      ? "Start free"
                      : `Choose ${plan.name}`}
                {!unavailable && !pending && <ArrowRight size={15} />}
              </button>
            </article>
          );
        })}
      </div>
      <p className="plans-note">
        Paid plans are a one-time payment for the access period shown. All plans
        support Gemini Flash and Hydrogen. Other models are coming soon.
      </p>
      <p className="plans-note">
        Up to 50 MB per file · Up to 20 files per upload · Questions reset daily
      </p>
    </>
  );
}
