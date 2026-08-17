/** Remove HTML tags and decode entities. Used where no *_plain field exists. */
export function stripHtml(input: string): string {
  if (!input) return '';
  const doc = new DOMParser().parseFromString(input, 'text/html');
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}