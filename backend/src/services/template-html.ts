import { load } from "cheerio";

const tags = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s", "del", "strike", "span",
  "a", "ol", "ul", "li", "h1", "h2", "h3", "h4", "h5", "h6",
  "blockquote", "pre", "code", "hr",
]);
const fonts = /^(Arial|Georgia|Verdana|Times New Roman|Courier New)$/i;
const fontSizes = /^(12|14|16|18|20|24|32)px$/;
const alignments = /^(left|center|right|justify)$/;

export function sanitizeTemplateHtml(value: unknown) {
  if (typeof value !== "string" || value.length > 500_000) return null;

  const $ = load(value, {}, false);
  $("*").each((_, node) => {
    const element = $(node);
    const tag = element.prop("tagName")?.toLowerCase();
    if (!tag) return;
    if (!tags.has(tag)) {
      element.remove();
      return;
    }

    const attributes = element.attr() ?? {};
    const { href, style, start, "data-indent": indent } = attributes;
    for (const attribute of Object.keys(attributes)) element.removeAttr(attribute);

    if (tag === "a" && href && /^[^\s\u0000-\u001f]+$/.test(href)) {
      const url = URL.parse(href);
      if (url && ["http:", "https:", "mailto:"].includes(url.protocol)) {
        element.attr("href", url.href);
      }
    }
    if (tag === "ol" && start && /^-?\d{1,9}$/.test(start)) element.attr("start", start);

    const styles = new Map(
      (style ?? "").split(";").map((declaration) => {
        const [property, value] = declaration.split(":");
        return [property.trim().toLowerCase(), value?.trim() ?? ""];
      }),
    );
    const allowedStyles: string[] = [];
    if (tag === "p" || /^h[1-6]$/.test(tag)) {
      const alignment = styles.get("text-align");
      if (alignment && alignments.test(alignment)) allowedStyles.push(`text-align: ${alignment}`);
      if (indent && /^[1-4]$/.test(indent)) {
        element.attr("data-indent", indent);
        allowedStyles.push(`margin-inline-start: ${indent}rem`);
      }
    }
    if (tag === "span") {
      const family = styles.get("font-family");
      const size = styles.get("font-size");
      if (family && fonts.test(family)) allowedStyles.push(`font-family: ${family}`);
      if (size && fontSizes.test(size)) allowedStyles.push(`font-size: ${size}`);
    }
    if (allowedStyles.length) element.attr("style", allowedStyles.join("; "));
  });
  return $.html();
}

export function renderTemplateEmail(
  template: { body: string; bodyHtml?: string },
  renderText: (source: string) => string,
) {
  const plainText = renderText(template.body);
  const $ = load(template.bodyHtml || "", {}, false);
  if (!template.bodyHtml?.trim()) {
    const paragraph = $("<p>").text(plainText);
    return { plainText, html: (paragraph.html() ?? "").replace(/\r\n?|\n/g, "<br>") };
  }

  $.root().add($("*")).contents().each((_, node) => {
    if (node.type === "text") node.data = renderText(node.data);
  });
  // Empty editor paragraphs need content to occupy a line in email clients.
  $("p:empty").append("<br>");
  $("p").each((_, node) => {
    const paragraph = $(node);
    const style = paragraph.attr("style");
    paragraph.attr("style", style ? `margin: 0; ${style}` : "margin: 0");
  });
  const html = ($.html() ?? "").replace(/\r\n?|\n/g, "<br>");
  return { plainText, html: `<div style="white-space: pre-wrap">${html}</div>` };
}
