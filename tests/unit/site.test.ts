import { describe, expect, it } from "vitest";
import { pageTitle } from "@/lib/site";

describe("pageTitle", () => {
  it("returns the site name alone", () => {
    expect(pageTitle()).toBe("DM Tool");
  });
  it("prefixes a section", () => {
    expect(pageTitle("Worlds")).toBe("Worlds · DM Tool");
  });
});
