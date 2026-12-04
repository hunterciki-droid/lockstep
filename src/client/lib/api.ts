// Typed fetch helpers for the game API. Throws ApiRequestError on non-2xx;
// the parsed error body (if any) is attached as `body` for callers that need
// extra fields (e.g. the stored play on a 409 CONFLICT).
export class ApiRequestError extends Error {
  status: number;
  code: string;
  body: unknown;

  constructor(status: number, code: string, message: string, body: unknown) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  // res.json() is typed Promise<any>: the JSON boundary is the one place the
  // wire shape is trusted as T (no casts anywhere else in the codebase).
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const code = isRecord(data) && typeof data['error'] === 'string' ? data['error'] : 'ERROR';
    const message =
      isRecord(data) && typeof data['message'] === 'string'
        ? data['message']
        : `Request failed (${res.status})`;
    throw new ApiRequestError(res.status, code, message, data);
  }
  return data;
}

export async function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, { method: 'GET' });
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method: 'POST' };
  if (body !== undefined) init.body = JSON.stringify(body);
  return request<T>(path, init);
}
