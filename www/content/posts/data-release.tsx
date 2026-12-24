import Link from "next/link";
import type { Post } from "./types";

function Body() {
  return (
    <>
      <p className="lede">
        The anonymised tables are in the playground. Compare treadmill and
        forest threshold, see who holds more forest speed than the treadmill
        predicts, follow one athlete, or download the parquet files. Names
        are not included.
      </p>
      <p>
        <Link href="/playground">Open the playground</Link>
      </p>
    </>
  );
}

export const dataRelease: Post = {
  slug: "data-release",
  kicker: "Note",
  title: "The tables are open",
  date: "2026-12-09",
  summary:
    "Anonymised study tables are in the playground, with the parquet files available to download.",
  byline: ["Anthony Riley"],
  Body,
};
