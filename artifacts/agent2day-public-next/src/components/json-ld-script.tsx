import { serializeJsonLd } from "../lib/seo/json-ld";

export function JsonLdScript({ value }: { value: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(value) }}
    />
  );
}
