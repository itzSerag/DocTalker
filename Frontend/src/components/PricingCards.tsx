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
      "50 questions per day",
      "5 file uploads per day",
      "PDF documents",
      "Web and YouTube sources",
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
        <p
          role="alert"
          className="mb-5 rounded-xl bg-red-500/10 p-3 text-sm text-red-200"
        >
          {error}
        </p>
      )}
      <div className="grid gap-5 md:grid-cols-3">
        {PLANS.map((plan) => {
          const current = user?.subscription === plan.id;
          const unavailable =
            current ||
            user?.subscription === "admin" ||
            (user?.subscription === "Premium" && plan.id === "Gold");
          return (
            <article
              key={plan.id}
              className={`flex flex-col rounded-2xl border p-6 ${plan.id === "Gold" ? "border-brand-400/50 bg-brand-500/10" : "border-white/10 bg-surface-0"}`}
            >
              <p className="text-xs uppercase tracking-widest text-brand-300">
                {plan.id === "Gold"
                  ? "For everyday research"
                  : plan.id === "free"
                    ? "Start exploring"
                    : "Room to do more"}
              </p>
              <h3 className="mt-4 text-xl">{plan.name}</h3>
              <p className="mt-5 text-4xl font-semibold text-white">
                ${plan.price}
              </p>
              <p className="mt-2 text-sm text-slate-400">{plan.duration}</p>
              <ul className="my-7 flex-1 space-y-3 text-sm text-slate-300">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-2">
                    <Check size={16} className="shrink-0 text-brand-300" />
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
                className={`btn btn-md w-full ${plan.id === "Gold" ? "btn-primary" : "btn-secondary"}`}
              >
                {pending === plan.id ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : null}
                {current
                  ? "Current plan"
                  : unavailable
                    ? "Included in your plan"
                    : plan.id === "free"
                      ? "Start free"
                      : `Choose ${plan.name}`}
                {!unavailable && !pending && <ArrowRight size={14} />}
              </button>
            </article>
          );
        })}
      </div>
      <p className="mt-5 text-center text-xs text-slate-400">
        One-time payment for paid plans. Up to 50 MB per file, with 20 files per
        upload.
      </p>
    </>
  );
}
