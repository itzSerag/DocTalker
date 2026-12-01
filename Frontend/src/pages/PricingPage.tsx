import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { PricingCards } from "../components/PricingCards";

export default function PricingPage() {
  const [params] = useSearchParams();
  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
        >
          <ArrowLeft size={16} /> Back to home
        </Link>
        <header className="mx-auto mb-12 mt-12 max-w-xl text-center">
          <p className="text-xs uppercase tracking-widest text-brand-300">
            Simple plans. More understanding.
          </p>
          <h1 className="mt-4 text-3xl sm:text-5xl">
            Make room for your next idea.
          </h1>
          <p className="mt-4 text-base text-slate-400">
            Start free. Choose more questions and uploads when you need them.
          </p>
        </header>
        {params.get("payment") === "cancelled" && (
          <p
            role="status"
            className="mb-6 rounded-xl border border-white/10 p-4 text-sm"
          >
            Checkout was cancelled. You can choose a plan whenever you’re ready.
          </p>
        )}
        <PricingCards />
      </div>
    </main>
  );
}
