import { describe, expect, it } from "vitest";

import { clipPlainBlurb } from "./clipPlainBlurb";

const ORCL =
  "Oracle Corporation is like a digital powerhouse for businesses worldwide. " +
  "Imagine a company needing a super-efficient digital office suite that handles everything from managing finances (like a super-smart accountant) and human resources (like a highly organized HR department) to supply chains (like a logistics expert). " +
  "Oracle provides these 'digital office suites' through its cloud applications, such as Fusion ERP and HCM. " +
  "Beyond that, Oracle is also a major provider of the powerful computing 'muscle' and secure digital data centers.";

describe("clipPlainBlurb", () => {
  it("returns short text unchanged", () => {
    expect(clipPlainBlurb("One short line.")).toBe("One short line.");
  });

  it("keeps more than the short opener for long analogy blurbs", () => {
    const out = clipPlainBlurb(ORCL, 520);
    expect(out.startsWith("Oracle Corporation is like a digital powerhouse")).toBe(true);
    expect(out).toContain("digital office suite");
    expect(out).toContain("Fusion ERP");
    expect(out.length).toBeGreaterThan(200);
    expect(out.length).toBeLessThanOrEqual(560);
  });

  it("extends past maxChars when only a short opener fits", () => {
    // 280 lands mid–sentence 2; without soft extend we'd keep only the hook.
    const out = clipPlainBlurb(ORCL, 280);
    expect(out).toContain("digital office suite");
    expect(out).not.toBe("Oracle Corporation is like a digital powerhouse for businesses worldwide.");
  });

  it("falls back to a word cut with ellipsis when no sentence fits", () => {
    const out = clipPlainBlurb("abcdefghij ".repeat(30), 80);
    expect(out.endsWith("…")).toBe(true);
  });
});
