import { Link } from "react-router-dom";
import { Files } from "lucide-react";

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link
      to="/"
      className={`brand-lockup ${light ? "brand-light" : ""}`}
      aria-label="DocTalker home"
    >
      <span className="brand-symbol">
        <Files size={20} strokeWidth={1.8} />
      </span>
      <span>
        DocTalker<span className="brand-dot">.</span>
      </span>
    </Link>
  );
}
