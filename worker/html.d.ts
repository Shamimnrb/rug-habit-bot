// Lets TypeScript know that importing an .html file gives its text (Wrangler bundles it that way).
declare module '*.html' {
  const text: string;
  export default text;
}

// A .webp picture comes in as its raw bytes.
declare module '*.webp' {
  const bytes: ArrayBuffer;
  export default bytes;
}
