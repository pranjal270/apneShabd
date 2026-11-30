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
    throw new Error('Server tak connect nahi ho paya. Retry karein.');
  }
  if (!response.ok) throw new Error(body.error?.message ?? 'Kuch gadbad ho gayi.');
  return body;
}
