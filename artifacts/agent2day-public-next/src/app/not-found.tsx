import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "ไม่พบหน้า",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <section className="status-page">
      <p className="eyebrow">404</p>
      <h1>ไม่พบหน้าที่ต้องการ</h1>
      <p>เนื้อหานี้อาจถูกย้าย หรือ URL ไม่ถูกต้อง</p>
      <a className="text-link" href="/">กลับหน้าหลัก</a>
    </section>
  );
}
