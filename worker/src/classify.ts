import { KEYWORDS } from './keywords';
import type { Category } from './types';

const ASCII_ONLY = /^[\x20-\x7E]+$/;

const ASCII_PATTERNS: Record<string, RegExp> = {};
function matches(text: string, keyword: string): boolean {
  if (ASCII_ONLY.test(keyword)) {
    let re = ASCII_PATTERNS[keyword];
    if (!re) {
      const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      re = new RegExp(`(^|[^A-Za-z0-9])${escaped}([^A-Za-z0-9]|$)`, 'i');
      ASCII_PATTERNS[keyword] = re;
    }
    return re.test(text);
  }
  return text.includes(keyword);
}

const PRIORITY: Array<Exclude<Category, 'general'>> = ['embodied', 'auto', 'ai', 'tech'];

/** 根据标题 + 摘要给出单一分类；都未命中则为 general */
export function classify(text: string): Category {
  if (!text) return 'general';
  for (const category of PRIORITY) {
    for (const kw of KEYWORDS[category]) {
      if (matches(text, kw)) return category;
    }
  }
  return 'general';
}

/** 返回所有命中的分类（供后续多标签使用） */
export function classifyAll(text: string): Exclude<Category, 'general'>[] {
  if (!text) return [];
  return PRIORITY.filter((category) => KEYWORDS[category].some((kw) => matches(text, kw)));
}