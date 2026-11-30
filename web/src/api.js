/** Failures carry a code; the screen turns it into text in her language. */
export class ApiError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

export async function postJson(url, data) {
  let response;
  let body;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    body = await response.json();
  } catch {
    throw new ApiError('server_unreachable');
  }
  if (!response.ok) throw new ApiError(body.error?.code ?? 'server_error');
  return body;
}
