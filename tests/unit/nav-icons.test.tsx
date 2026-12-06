import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NavIcon } from "@/features/shell/nav-icons";
import { navItems } from "@/features/shell/nav";

const items = navItems("w", "c");
const markup = (key: Parameters<typeof NavIcon>[0]["area"]) => renderToStaticMarkup(<NavIcon area={key} />);

describe("sidebar icons", () => {
  it("draws an icon for every area in the nav", () => {
    expect(items.length).toBe(12);
    for (const i of items) expect(markup(i.key)).toMatch(/<(path|circle) /);
  });

  it("gives every area its own icon", () => {
    const inner = items.map((i) => markup(i.key).replace(/data-icon="[^"]+"/, ""));
    expect(new Set(inner).size).toBe(items.length);
  });

  it("no longer draws Settings as the toothless sun", () => {
    expect(markup("settings")).not.toContain("M12 3v2.5M12 18.5V21");
  });
});
