import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Markdown } from "@/lib/markdown";
import { tidyLinks } from "@/features/review/format";

describe("Markdown links", () => {
  const text = "1. Open [**Plan tonight**](/sample/s/4#step=blocks) or [PR 9](https://github.com/x/y/pull/9).";
  it("makes the word a link when links are on", () => {
    const html = renderToStaticMarkup(<Markdown text={text} links />);
    expect(html).toContain('href="/sample/s/4?step=blocks"');
    expect(html).toContain("<strong>Plan tonight</strong></a>");
    expect(html).toContain('href="https://github.com/x/y/pull/9" target="_blank"');
  });
  it("links the app's root, as review text writes it", () => {
    const html = renderToStaticMarkup(<Markdown text={tidyLinks("Open [Home](https://dm-tool-three.vercel.app).")} links />);
    expect(html).toContain('href="/">Home</a>');
  });
  it("leaves the text as written without links", () => {
    expect(renderToStaticMarkup(<Markdown text={text} />)).not.toContain("<a ");
  });
});
