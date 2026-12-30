/**
 * Content type detection utilities for TransPal
 * Automatically detects whether content should be processed as markdown or plain text
 */

export type ContentType = "text" | "markdown";

/**
 * Detects if content contains markdown syntax that would benefit from full markdown processing
 * @param text - The text content to analyze
 * @returns 'markdown' if markdown syntax is detected, 'text' otherwise
 */
export function detectContentType(text: string): ContentType {
  if (!text || typeof text !== "string") {
    return "text";
  }

  // Markdown patterns to look for
  const markdownPatterns = [
    /^#{1,6}\s/m, // Headers (# ## ### etc.)
    /^\s*[-*+]\s/m, // Unordered lists
    /^\s*\d+\.\s/m, // Ordered lists
    /```[\s\S]*?```/, // Code blocks
    /`[^`\n]+`/, // Inline code (but not just single backticks)
    /\[.*?\]\(.*?\)/, // Links [text](url)
    /^\s*\|.*\|/m, // Tables
    /^\s*>/m, // Blockquotes
    /^\s*---+\s*$/m, // Horizontal rules
    /\*\*.*?\*\*/, // Bold text (but only if it's more complex than simple formatting)
    /__.*?__/, // Bold text (alternative syntax)
    /\n\s*\n/, // Multiple line breaks (paragraph separation)
  ];

  // Check for markdown indicators
  const hasMarkdownSyntax = markdownPatterns.some((pattern) =>
    pattern.test(text),
  );

  // Additional heuristics for complex content
  if (!hasMarkdownSyntax) {
    // Check for multiple formatting elements that suggest structured content
    const boldCount = (text.match(/\*\*.*?\*\*/g) || []).length;
    const italicCount = (text.match(/\*.*?\*/g) || []).length;
    const codeCount = (text.match(/`.*?`/g) || []).length;
    const lineBreakCount = (text.match(/\n/g) || []).length;

    // If there are multiple formatting elements or many line breaks, treat as markdown
    if (boldCount + italicCount + codeCount >= 3 || lineBreakCount >= 5) {
      return "markdown";
    }
  }

  return hasMarkdownSyntax ? "markdown" : "text";
}
