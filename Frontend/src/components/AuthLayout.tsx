import type { ReactNode } from "react";
import { ArrowUpRight, FileText, Quote } from "lucide-react";
import { Link } from "react-router-dom";
import { Brand } from "./Brand";

export function AuthLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="auth-layout">
      <aside className="auth-story">
        <Brand />
        <div className="auth-story-content">
          <span className="eyebrow">A little clarity goes a long way</span>
          <h2>
            Your reading.
            <br />
            With a second
            <br />
            <em>pair of eyes.</em>
          </h2>
          <p>
            Bring a report, a lecture, or a page of notes. Find the part that
            matters, and keep the source close.
          </p>
          <div className="auth-source-card">
            <div>
              <FileText size={18} />
              <span>Research notes.pdf</span>
              <span>12 pages</span>
            </div>
            <p>“What should I take away from this?”</p>
            <section>
              <Quote size={17} />
              <p>A clear answer, with the original passage a click away.</p>
            </section>
            <span className="sample-label">
              An example of how DocTalker works
            </span>
          </div>
        </div>
        <span className="auth-story-footer">
          Built for curious minds and busy days.
        </span>
      </aside>
      <main className="auth-main">
        <Link to="/" className="auth-home-link">
          Back to home <ArrowUpRight size={14} />
        </Link>
        <div className="auth-form-container">
          <div className="auth-mobile-brand">
            <Brand />
          </div>
          <header>
            <h1>{title}</h1>
            <p>{description}</p>
          </header>
          {children}
          {footer && <footer className="auth-footer">{footer}</footer>}
        </div>
        <p className="auth-bottom-note">
          Your sources. Your questions. A clearer picture.
        </p>
      </main>
    </div>
  );
}
