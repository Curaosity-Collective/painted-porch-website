import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf-8");

const SPEAKING_PAGES = [
  "src/pages/pps/Speaking.tsx",
  "src/pages/pps/speaking/SpeakerDetailPage.tsx",
  "src/pages/pps/SpeakingWorkshopTopics.tsx",
];

describe("speaking pricing transparency", () => {
  it.each(SPEAKING_PAGES)("%s shows the approved speaking and workshop floors", (path) => {
    expect(read(path)).toContain("Speaking from $5,900. Workshops from $6,400.");
  });

  it("the contact page names 1:1 coaching at $5,900 without changing advisory", () => {
    expect(read("src/pages/pps/PPSContact.tsx")).toContain(
      "Workshops start at $6,400; speaking and 1:1 coaching start at $5,900; advisory starts at $5,000.",
    );
  });
});
