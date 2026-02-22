import hljs from "highlight.js";

export function highlightCode(code: string, language?: string): string {
  try {
    if (language && hljs.getLanguage(language)) {
      return hljs.highlight(code, { language }).value;
    }
    return hljs.highlightAuto(code).value;
  } catch (err) {
    return hljs.highlightAuto(code).value;
  }
}

export default hljs;
