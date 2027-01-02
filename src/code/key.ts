/** A short name for something that is compiled. Different as soon as anything that goes into it is. */
export async function keyOf(source: unknown): Promise<string> {
  const text = JSON.stringify(source);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const hex = [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `/program/${hex}`;
}
