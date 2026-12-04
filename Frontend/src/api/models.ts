export type ModelType = "gemini-text" | "gemini-hydrogen";
export const MODELS = [
  {
    id: "gemini-text" as const,
    label: "Gemini 3.8 Flash",
    description: "Fast answers, summaries, and everyday reading",
  },
  {
    id: "gemini-hydrogen" as const,
    label: "Gemini Hydrogen",
    description: "Another perspective on your sources",
  },
];
