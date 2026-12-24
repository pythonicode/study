import type { Metadata } from "next";
import { Playground } from "./Playground";

export const metadata: Metadata = {
  title: "Playground",
  description:
    "Compare treadmill and forest threshold, follow one athlete, and explore the anonymised study tables.",
};

export default function PlaygroundPage() {
  return (
    <main className="page playground">
      <h1>Playground</h1>
      <p className="lede">
        Compare treadmill and forest threshold, follow one athlete, and open the tables behind the study.
      </p>
      <Playground />
    </main>
  );
}
