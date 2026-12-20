import type { Metadata } from "next";
import { Playground } from "./Playground";

export const metadata: Metadata = {
  title: "Playground",
  description:
    "Browse the anonymised study tables and survey in the browser, compare columns, and download the parquet files.",
};

export default function PlaygroundPage() {
  return (
    <main className="page playground">
      <h1>Playground</h1>
      <p className="lede">
        The anonymised study tables, including the athlete survey.
      </p>
      <Playground />
    </main>
  );
}
