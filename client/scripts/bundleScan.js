import { SECRET_PATTERNS } from "./secretPatterns.js";

export const scanText = (text, { literals = [] } = {}) => {
  const findings = [];
  for (const [label, pattern] of SECRET_PATTERNS) {
    if (pattern.test(text)) findings.push(label);
  }
  for (const { name, value } of literals) {
    if (value && value.length >= 12 && text.includes(value)) findings.push(`the value of ${name}`);
  }
  return findings;
};
