import { useEffect, useRef } from "react";

interface ScriptAdEmbedProps {
  adCode: string;
  width?: number;
  height?: number;
  className?: string;
  executionContext?: "document" | "iframe";
}

export function ScriptAdEmbed({
  adCode,
  width,
  height,
  className = "",
  executionContext = "iframe",
}: ScriptAdEmbedProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const isAdSense = adCode.includes("adsbygoogle");
  const shouldRunInDocument = isAdSense || executionContext === "document";

  useEffect(() => {
    if (shouldRunInDocument) {
      const container = containerRef.current;
      if (!container) return;

      container.innerHTML = "";

      const template = document.createElement("template");
      template.innerHTML = adCode;

      for (const node of Array.from(template.content.childNodes)) {
        if (node instanceof HTMLScriptElement) {
          const script = document.createElement("script");

          for (const attr of Array.from(node.attributes)) {
            script.setAttribute(attr.name, attr.value);
          }

          script.text = node.textContent ?? "";
          container.appendChild(script);
          continue;
        }

        container.appendChild(node);
      }
    } else {
      const iframe = iframeRef.current;
      if (!iframe) return;

      try {
        const doc = iframe.contentDocument || iframe.contentWindow?.document;
        if (!doc) return;

        doc.open();
        doc.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <style>
                body {
                  margin: 0;
                  padding: 0;
                  overflow: hidden;
                  display: flex;
                  justify-content: center;
                  align-items: center;
                  background: transparent;
                }
              </style>
            </head>
            <body>
              ${adCode}
            </body>
          </html>
        `);
        doc.close();
      } catch (error) {
        console.error("Failed to inject ad script into iframe:", error);
      }
    }

    return () => {
      if (shouldRunInDocument && containerRef.current) {
        containerRef.current.innerHTML = "";
      }
    };
  }, [adCode, shouldRunInDocument]);

  if (!shouldRunInDocument) {
    return (
      <iframe
        ref={iframeRef}
        className={className}
        style={{
          border: "none",
          width: width ? `${width}px` : "100%",
          maxWidth: "100%",
          height: height ? `${height}px` : "100%",
          overflow: "hidden",
        }}
        title="Advertisement"
        scrolling="no"
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className={`w-full max-w-full overflow-x-hidden ${className}`}
      style={{ contain: "inline-size" }}
    />
  );
}
