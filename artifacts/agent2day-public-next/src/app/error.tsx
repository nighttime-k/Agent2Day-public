"use client";

import { useEffect } from "react";

import { ERROR_ROBOTS_CONTENT } from "../lib/seo/error-robots";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Public page render failed", { digest: error.digest ?? "unavailable" });
  }, [error]);

  return (
    <section className="status-page" role="alert">
      <meta name="robots" content={ERROR_ROBOTS_CONTENT} />
      <p className="eyebrow">Service error</p>
      <h1>เกิดข้อผิดพลาดในการแสดงผล</h1>
      <p>ระบบไม่เปิดเผยรายละเอียดภายใน คุณสามารถลองโหลดอีกครั้งได้</p>
      <button className="retry-button" type="button" onClick={reset}>ลองอีกครั้ง</button>
    </section>
  );
}
