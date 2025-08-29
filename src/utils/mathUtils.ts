// src/utils/mathUtils.ts

export const validateLaTeX = (content: string): string => {
  if (!content) return content;

  let cleaned = content;
  
  // Fix common LaTeX issues
  const fixes: Array<{regex: RegExp, replacement: string | ((match: string) => string)}> = [
    // Fix double-escaped backslashes (common from AI responses)
    { regex: /\\\\\\\\/g, replacement: '\\\\' },
    
    // Fix improper command escaping
    { regex: /\\\\([a-zA-Z]+)/g, replacement: '\\\\$1' },
    
    // Fix parentheses and brackets
    { regex: /\\\(/g, replacement: '(' },
    { regex: /\\\)/g, replacement: ')' },
    { regex: /\\\[/g, replacement: '[' },
    { regex: /\\\]/g, replacement: ']' },
    { regex: /\\\{/g, replacement: '{' },
    { regex: /\\\}/g, replacement: '}' },
    
    // Fix spaces after backslashes
    { regex: /\\\s+/g, replacement: ' ' },
    
    // Remove unwanted characters
    { regex: /[^\x00-\x7F]/g, replacement: '' }, // Remove non-ASCII characters
    { regex: /\u200B/g, replacement: '' }, // Remove zero-width spaces
    
    // Ensure proper LaTeX wrapping
    { 
      regex: /(\$\$[^$]+\$\$)/g, 
      replacement: (match: string) => {
        // Ensure display math is properly formatted
        return match.replace(/\s+/g, ' ').trim();
      }
    },
    { 
      regex: /(\$[^$]+\$)/g, 
      replacement: (match: string) => {
        // Ensure inline math is properly formatted
        return match.replace(/\s+/g, ' ').trim();
      }
    },
    
    // Trim whitespace
    { regex: /^\s+|\s+$/g, replacement: '' },
  ];

  fixes.forEach(({ regex, replacement }) => {
    if (typeof replacement === 'string') {
      cleaned = cleaned.replace(regex, replacement);
    } else {
      cleaned = cleaned.replace(regex, replacement);
    }
  });

  return cleaned;
};

// Additional LaTeX helper functions
export const extractLaTeXFromText = (text: string): string[] => {
  const inlineMatches = text.match(/\$[^$]+\$/g) || [];
  const displayMatches = text.match(/\$\$[^$]+\$\$/g) || [];
  return [...inlineMatches, ...displayMatches];
};

export const isLaTeXValid = (expression: string): boolean => {
  try {
    // Simple validation - check if it has proper wrapping and basic structure
    const isInline = expression.startsWith('$') && expression.endsWith('$');
    const isDisplay = expression.startsWith('$$') && expression.endsWith('$$');
    
    if (!isInline && !isDisplay) return false;
    
    // Check for basic LaTeX structure
    const content = isInline ? expression.slice(1, -1) : expression.slice(2, -2);
    return content.length > 0 && !content.includes('\\textcolor') && !content.includes('\\color');
  } catch {
    return false;
  }
};

// Function to check if content contains LaTeX
export const containsLaTeX = (content: string): boolean => {
  return /\$[^$]+\$|\$\$[^$]+\$\$/.test(content);
};

// Function to fix common LaTeX errors in AI responses
export const fixCommonLaTeXErrors = (content: string): string => {
  if (!content) return content;

  return content
    // Fix unescaped special characters
    .replace(/([^\\])([&%$#_{}])/g, '$1\\$2')
    // Fix fractions without braces
    .replace(/\\frac\s*([^{][^}\s]*)\s*([^{][^}\s]*)/g, '\\\\frac{$1}{$2}')
    // Fix roots without braces
    .replace(/\\sqrt\s*([^{][^}\s]*)/g, '\\\\sqrt{$1}')
    // Fix exponents without braces
    .replace(/(\w)\^(\d+)/g, '$1^{$2}')
    // Fix subscripts without braces
    .replace(/(\w)_(\d+)/g, '$1_{$2}')
    // Ensure proper spacing around operators
    .replace(/([+\-*/=])(\w)/g, '$1 $2')
    .replace(/(\w)([+\-*/=])/g, '$1 $2');
};

// Function to safely render LaTeX content
export const safeLaTeXRender = (content: string): string => {
  try {
    const cleaned = validateLaTeX(content);
    const fixed = fixCommonLaTeXErrors(cleaned);
    return fixed;
  } catch (error) {
    console.warn('LaTeX rendering failed, returning original content:', error);
    return content;
  }
};

// Function to extract plain text from LaTeX for speech
export const latexToSpeechText = (latexContent: string): string => {
  return latexContent
    // Remove LaTeX commands
    .replace(/\\[a-zA-Z]+\{([^}]*)\}/g, '$1')
    // Remove math delimiters
    .replace(/\$|\$\$/g, '')
    // Replace common LaTeX symbols with words
    .replace(/\\times/g, 'times')
    .replace(/\\div/g, 'divided by')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1 over $2')
    .replace(/\\sqrt\{([^}]*)\}/g, 'square root of $1')
    .replace(/\^\{([^}]*)\}/g, 'to the power of $1')
    .replace(/_\{([^}]*)\}/g, 'sub $1')
    // Remove extra spaces
    .replace(/\s+/g, ' ')
    .trim();
};

// Function to validate if content is primarily LaTeX
export const isPrimarilyLaTeX = (content: string): boolean => {
  const latexMatches = content.match(/\$[^$]+\$|\$\$[^$]+\$\$/g) || [];
  const latexLength = latexMatches.join('').length;
  const totalLength = content.length;
  
  return totalLength > 0 && latexLength / totalLength > 0.3;
};

export default {
  validateLaTeX,
  extractLaTeXFromText,
  isLaTeXValid,
  containsLaTeX,
  fixCommonLaTeXErrors,
  safeLaTeXRender,
  latexToSpeechText,
  isPrimarilyLaTeX
};