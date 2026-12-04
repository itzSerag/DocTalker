import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  FileText,
  Globe,
  Image,
  Video,
  Plus,
  Check,
  Search,
  Send,
  Menu,
  X,
  ChevronDown,
} from "lucide-react";
import { Brand } from "../components/Brand";

export default function LandingPage() {
  const [menu, setMenu] = useState(false);
  return (
    <div className="marketing-page">
      <header className="site-header">
        <Brand />
        <nav className={menu ? "site-navigation open" : "site-navigation"}>
          <a href="#how-it-works" onClick={() => setMenu(false)}>
            How it works
          </a>
          <a href="#sources" onClick={() => setMenu(false)}>
            Your sources
          </a>
          <Link to="/pricing">Pricing</Link>
        </nav>
        <div className="site-header-actions">
          <Link to="/login">Sign in</Link>
          <Link className="site-button" to="/signup">
            Start for free <ArrowUpRight size={15} />
          </Link>
        </div>
        <button
          className="site-menu-toggle"
          onClick={() => setMenu(!menu)}
          aria-label={menu ? "Close navigation" : "Open navigation"}
          aria-expanded={menu}
        >
          {menu ? <X size={22} /> : <Menu size={22} />}
        </button>
      </header>
      <main>
        <section className="landing-hero">
          <div className="hero-copy">
            <span className="eyebrow">
              <span className="tiny-dot" /> For the things you actually need to
              read
            </span>
            <h1>
              Find the answer.
              <br />
              <em>Keep the context.</em>
            </h1>
            <p>
              Your documents have a lot to say. Ask a question, untangle an
              idea, or find a passage — with the original source right beside
              you.
            </p>
            <div className="hero-actions">
              <Link to="/signup" className="site-button large">
                Try DocTalker free <ArrowRight size={18} />
              </Link>
              <a href="#how-it-works" className="hero-secondary">
                Take a closer look <span>↓</span>
              </a>
            </div>
            <span className="hero-note">
              10 questions a day. No credit card. Just a place to start.
            </span>
          </div>
          <div className="hero-margin-note">
            <span>01 / A clearer way to read</span>
            <p>
              Less time
              <br />
              looking.
              <br />
              <strong>
                More time
                <br />
                thinking.
              </strong>
            </p>
          </div>
        </section>
        <section
          className="product-example"
          aria-label="Example DocTalker workspace"
        >
          <div className="example-topbar">
            <Brand light />
            <span>Workspace preview · illustrative content</span>
            <span className="example-status">
              <span className="tiny-dot" /> Gemini 3.8 Flash
            </span>
          </div>
          <div className="example-workspace">
            <aside className="example-library">
              <span>YOUR SOURCES</span>
              <button disabled>
                <Plus size={14} /> Add source
              </button>
              <div>
                <FileText size={16} />
                <span>The city & its spaces.pdf</span>
              </div>
              <p>
                <Search size={14} /> Search your reading
              </p>
            </aside>
            <article className="example-document">
              <div className="example-document-toolbar">
                <FileText size={15} /> The city & its spaces{" "}
                <small>Page 04</small>
              </div>
              <div className="example-paper">
                <span>FIELD NOTES / URBAN DESIGN</span>
                <h2>
                  A city is more than
                  <br />
                  its buildings.
                </h2>
                <p>
                  The spaces between buildings shape the way people experience a
                  city. A shaded square, a place to sit, or a safe route home
                  can make a neighborhood feel like it belongs to everyone.
                </p>
                <mark>
                  Good public spaces invite people to stay, meet, and take part
                  in everyday life.
                </mark>
                <p>
                  The most useful measure of a place is often the simplest: do
                  people choose to spend time there?
                </p>
                <span className="example-paper-page">04</span>
              </div>
            </article>
            <div className="example-chat">
              <header>
                <span>Conversation</span>
                <span>
                  Gemini Flash <ChevronDown size={12} />
                </span>
              </header>
              <div className="example-question">
                What makes a good public space?
              </div>
              <div className="example-answer">
                <span className="answer-label">DOCTALKER</span>
                <p>
                  A good public space gives people a reason to stay. In these
                  notes, that means shade, places to sit, safe access, and room
                  to connect with others.
                </p>
                <span className="example-citation">
                  <FileText size={12} /> The city & its spaces · p. 4
                </span>
              </div>
              <div className="example-compose">
                Ask a follow-up…
                <Send size={15} />
              </div>
            </div>
          </div>
        </section>
        <section id="how-it-works" className="how-section">
          <div className="section-intro">
            <span className="eyebrow">
              From a stack of reading to a clear idea
            </span>
            <h2>
              Work through it.
              <br />
              <em>Don’t just scroll through it.</em>
            </h2>
          </div>
          <div className="how-grid">
            {[
              {
                n: "01",
                title: "Bring what you’re reading",
                text: "A report, a paper, lecture notes, or an article. Add the source you want to understand.",
              },
              {
                n: "02",
                title: "Ask the useful questions",
                text: "Get the main idea, compare details, or ask about the part that doesn’t quite make sense.",
              },
              {
                n: "03",
                title: "Go back to the evidence",
                text: "Follow source excerpts back to your document. Keep your own judgment in the conversation.",
              },
            ].map((step) => (
              <article key={step.n}>
                <span>{step.n}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="sources-section" id="sources">
          <div>
            <span className="eyebrow">
              Your reading comes in different forms
            </span>
            <h2>
              One quiet workspace.
              <br />
              <em>All your starting points.</em>
            </h2>
            <p>Switch between sources without switching the way you work.</p>
            <Link to="/signup" className="inline-link">
              Bring your first source <ArrowUpRight size={17} />
            </Link>
          </div>
          <div className="source-formats">
            {[
              {
                Icon: FileText,
                title: "Documents",
                text: "PDFs, with more file formats on paid plans",
              },
              {
                Icon: Globe,
                title: "Web articles",
                text: "Public webpages, without the extra tabs",
              },
              {
                Icon: Video,
                title: "YouTube lectures",
                text: "Available transcripts, ready for your questions",
              },
              {
                Icon: Image,
                title: "Notes & images",
                text: "Turn readable handwriting into searchable text",
              },
            ].map(({ Icon, title, text }) => (
              <div key={title}>
                <Icon size={23} strokeWidth={1.4} />
                <span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </span>
                <Check size={16} />
              </div>
            ))}
          </div>
        </section>
        <section className="landing-cta">
          <span className="eyebrow">
            Start with something you’re curious about
          </span>
          <h2>
            A good question
            <br />
            <em>changes the reading.</em>
          </h2>
          <Link to="/signup" className="site-button large">
            Create your free workspace <ArrowRight size={18} />
          </Link>
          <p>10 free questions a day · More models coming soon</p>
        </section>
      </main>
      <footer className="site-footer">
        <Brand />
        <span>Made for a little more understanding.</span>
        <nav>
          <Link to="/pricing">Plans</Link>
          <Link to="/login">Sign in</Link>
          <span>© {new Date().getFullYear()} DocTalker</span>
        </nav>
      </footer>
    </div>
  );
}
