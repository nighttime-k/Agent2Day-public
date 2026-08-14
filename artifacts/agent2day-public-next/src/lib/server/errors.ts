export type PublicDataErrorCategory =
  | "not_found"
  | "wrong_content_type"
  | "unavailable"
  | "invalid_response"
  | "timeout"
  | "configuration";

export class PublicDataError extends Error {
  constructor(
    public readonly category: PublicDataErrorCategory,
    message: string,
    public readonly operation: string,
    public readonly status?: number,
    options?: ErrorOptions,
    public readonly canonicalPath?: string,
  ) {
    super(message, options);
    this.name = "PublicDataError";
  }
}

export function classifyPublicDataError(error: unknown): PublicDataErrorCategory {
  if (error instanceof PublicDataError) return error.category;
  if (error instanceof Error && error.name === "SiteConfigurationError") return "configuration";
  return "unavailable";
}

export function publicErrorMessage(category: PublicDataErrorCategory): string {
  switch (category) {
    case "not_found":
      return "ไม่พบเนื้อหาที่ต้องการ";
    case "wrong_content_type":
      return "เนื้อหานี้อยู่ในเส้นทางอื่น";
    case "timeout":
      return "ระบบต้นทางใช้เวลาตอบสนองนานเกินไป";
    case "invalid_response":
      return "ข้อมูลจากระบบต้นทางไม่อยู่ในรูปแบบที่รองรับ";
    case "configuration":
      return "การตั้งค่าบริการสาธารณะไม่สมบูรณ์";
    default:
      return "ยังไม่สามารถโหลดข้อมูลล่าสุดได้";
  }
}
