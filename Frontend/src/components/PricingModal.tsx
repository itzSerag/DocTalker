import { X } from "lucide-react";
import { PricingCards } from "./PricingCards";
import { useModal } from "../hooks/useModal";

interface PricingModalProps {
  isOpen: boolean;
  onClose: () => void;
}
export function PricingModal({ isOpen, onClose }: PricingModalProps) {
  const ref = useModal(isOpen, onClose);
  if (!isOpen) return null;
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pricing-title"
        onClick={(e) => e.stopPropagation()}
        className="relative my-auto max-h-[90dvh] w-full max-w-5xl overflow-auto rounded-3xl border border-white/10 bg-base p-6 sm:p-10"
      >
        <button
          onClick={onClose}
          aria-label="Close plans"
          className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 hover:text-white"
        >
          <X size={20} />
        </button>
        <h2 id="pricing-title" className="mb-3 text-2xl">
          A little more room to explore.
        </h2>
        <p className="mb-8 text-sm text-slate-400">
          Choose the questions and uploads that fit your research.
        </p>
        <PricingCards />
      </div>
    </div>
  );
}
