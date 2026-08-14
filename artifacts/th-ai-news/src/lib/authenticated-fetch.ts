export class AdminApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "AdminApiError";
  }
}

export type AdminTokenProvider = (forceRefresh?: boolean) => Promise<string | null | undefined> | string | null | undefined;

function getAdminApiErrorMessage(status: number): string {
  if (status === 401) return "เซสชันผู้ดูแลหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง";
  if (status === 403) return "บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ";
  return "เรียกใช้งาน API ผู้ดูแลระบบไม่สำเร็จ";
}

export async function authenticatedFetch(
  url: string,
  options: RequestInit | undefined,
  getToken: AdminTokenProvider,
): Promise<Response> {
  const token = await getToken(false);
  if (!token) {
    throw new AdminApiError(getAdminApiErrorMessage(401), 401);
  }

  const fetchWithToken = (idToken: string) => {
    const headers = new Headers(options?.headers);
    headers.set("Authorization", `Bearer ${idToken}`);

    return fetch(url, {
      ...options,
      headers,
    });
  };

  let response = await fetchWithToken(token);

  if (response.status === 401) {
    const refreshedToken = await getToken(true);
    if (refreshedToken) {
      response = await fetchWithToken(refreshedToken);
    }
  }

  if (response.status === 401 || response.status === 403) {
    throw new AdminApiError(getAdminApiErrorMessage(response.status), response.status);
  }

  return response;
}
