import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Brand } from "../components/Brand";
import { PricingCards } from "../components/PricingCards";

export default function PricingPage() {
  const [params] = useSearchParams();
  return (
    <div className="marketing-page pricing-page">
      <header className="site-header">
        <Brand />
        <Link className="inline-link" to="/">
          <ArrowLeft size={15} /> Back to home
        </Link>
      </header>
      <main className="pricing-main">
        <header>
          <span className="eyebrow">Start small. Read a little further.</span>
          <h1>
            A plan for your
            <br />
            <em>next good question.</em>
          </h1>
          <p>
            Try 10 questions a day for free. Make more room when your reading
            grows.
          </p>
        </header>
        {params.get("payment") === "cancelled" && (
          <p role="status" className="form-notice">
            Checkout was cancelled. You can choose a plan whenever you’re ready.
          </p>
        )}
        <PricingCards />
        <Link className="inline-link" to="/app">
          Back to your workspace <ArrowLeft size={14} />
        </Link>
      </main>
    </div>
  );
}
