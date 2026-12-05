// Lets TypeScript know that importing an .html file gives its text (Wrangler bundles it that way).
declare module '*.html' {
  const text: string;
  export default text;
}
