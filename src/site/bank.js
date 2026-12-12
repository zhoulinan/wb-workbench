// 词库浏览纯函数层：node 与浏览器共用，供下载页渲染与单元测试。
// 数据源：public/data/vocab_banks/人教版PEP（小学）/pep.json（只读引用，不修改）。
// 结构：学段 → 年级 → 册次 → 单元（三层 vocab_banks 结构在本项目收窄为「册次 → 单元」两级）。

/** 册次全称 → 简称（三上/三下/四上/四下/五上/五下）。 */
export const BOOK_SHORT = {
  '三年级上册': '三上',
  '三年级下册': '三下',
  '四年级上册': '四上',
  '四年级下册': '四下',
  '五年级上册': '五上',
  '五年级下册': '五下',
};

/** 年级排序键（保证 三年级 → 四年级 → 五年级）。 */
const GRADE_ORDER = ['三年级', '四年级', '五年级'];
/** 册次排序键（上册在前）。 */
const TERM_ORDER = ['上册', '下册'];

export function bookShort(bookName) {
  return BOOK_SHORT[bookName] || bookName;
}

/**
 * 列出全部册次（按年级、册序排序），每册带其单元。
 * @returns {Array<{grade, book, short, units: Array<{name, words}>}>}
 */
export function listBooks(bank) {
  const grades = bank?.grades || {};
  return GRADE_ORDER.filter(g => grades[g]).flatMap(g =>
    Object.entries(grades[g]?.books || {})
      .filter(([, b]) => b && Array.isArray(b.units))
      .sort(([, a], [, b]) => TERM_ORDER.indexOf(a.term) - TERM_ORDER.indexOf(b.term))
      .map(([book, b]) => ({
        grade: g,
        book,
        short: bookShort(book),
        units: b.units.map(u => ({ name: u.name || '', words: u.words || [] })),
      }))
  );
}

/** 页头统计：册次数 / 单元总数 / 词表总条数。 */
export function statsOf(bank) {
  const books = listBooks(bank);
  const units = books.reduce((n, b) => n + b.units.length, 0);
  const words = books.reduce((n, b) => n + b.units.reduce((m, u) => m + u.words.length, 0), 0);
  return { books: books.length, units, words };
}
