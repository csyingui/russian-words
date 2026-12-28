// Run with: node --test tests/numerals.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = name => fs.readFileSync(path.join(__dirname, "..", name), "utf8");
const html = read("index.html");
const data = JSON.parse(html.match(/window\.DICT = (\{[\s\S]*?\n\});/)[1]);
const legacyKeys = data.words.map(w => [w.w, w.pos, w.cn]);
const window = {};
for (const file of ["word-audio/index-v2.js", "word-structure.js", "numerals.js"]) {
  vm.runInNewContext(read(file), { window }, { filename: file });
}
assert.equal(window.WORD_STRUCTURE.activate(data), true);
const api = window.RU_NUMERALS.install(data);
const byNumber = (n, kind) => api.entries.find(w => w.numeral.n === n && w.numeral.kind === kind);
const card = (n, column = 0) => byNumber(n, "cardinal").numeral.columns[column].forms;
const ord = (n, column = 0) => byNumber(n, "ordinal").numeral.columns[column].forms;
const find = q => [...api.lookup(q).words].map(w => w.cn);

test("existing IDs, review keys, audio and textbook units stay aligned", () => {
  assert.equal(data.words.length, legacyKeys.length + 63);
  assert.equal(data.stats.words, data.words.length);
  assert.deepEqual(data.words.slice(0, legacyKeys.length).map(w => [w.w, w.pos, w.cn]), legacyKeys);
  assert.ok(byNumber(8, "ordinal").units.includes("15"));
  assert.equal(data.words[140], byNumber(8, "ordinal"));
  assert.equal(api.entries.filter(w => window.WORD_AUDIO[data.words.indexOf(w)]).length, 17);
  for (const unit of data.units) {
    const words = data.words.filter(w => (w.units || [w.unit]).includes(unit.id));
    assert.equal(words.length, unit.count, unit.id);
    if (unit.id === api.unit) assert.equal(words.filter(w => w.numeral).length, 80);
    if (["A1","A2","A5"].includes(unit.id)) assert.ok(words.every(w => !w.numeral));
  }
  assert.match(read("dictionary-sw.js"), /"numerals\.js"/);
  assert.ok(html.indexOf("WORD_STRUCTURE?.activate(D)") < html.indexOf("RU_NUMERALS?.install(D)"));
});

test("40 pairs, six cases per column, all forms searchable with and without accents", () => {
  assert.equal(new Set(api.entries.map(w => w.stress)).size, 80);
  for (let n = 1; n <= 40; n++) {
    const ar = byNumber(n, "cardinal"), or = byNumber(n, "ordinal");
    assert.deepEqual(find(String(n)), [ar.cn, or.cn]);
    assert.deepEqual(find("第" + n), [or.cn]);
    assert.deepEqual(find(or.cn), [or.cn]);
    assert.equal(or.numeral.columns.length, 4);
    assert.equal(ar.numeral.columns.length, [1,21,31].includes(n) ? 4 : [2,22,32].includes(n) ? 2 : 1);
    for (const word of [ar, or]) {
      assert.equal(word.stress, word.numeral.columns[0].forms[0]);
      for (const {forms} of word.numeral.columns) {
        assert.equal(forms.length, 6);
        for (const form of forms.flat()) {
          for (const piece of form.split(" ")) {
            assert.match(piece, /^[а-яё\u0301]+$/);
            const count = (piece.match(/[аеёиоуыэюя]/g) || []).length;
            assert.equal((piece.match(/[ё\u0301]/g) || []).length, count > 1 || piece.includes("ё") ? 1 : 0, piece);
          }
          assert.ok(api.lookup(form).words.has(word), form);
          assert.ok(api.lookup(api.fold(form)).words.has(word), form);
        }
      }
    }
  }
});

test("genitives and tricky forms", () => {
  assert.equal(card(1, 3)[1], "одни́х");
  assert.equal(card(2, 1)[0], "две");
  assert.equal(card(2, 1)[1], "двух");
  assert.equal(card(4)[4], "четырьмя́");
  assert.equal(card(11)[1], "оди́ннадцати");
  assert.equal(card(14)[1], "четы́рнадцати");
  assert.equal(card(19)[4], "девятна́дцатью");
  assert.equal(card(21, 1)[1], "двадцати́ одно́й");
  assert.equal(card(21)[3][1], "два́дцать одного́");
  assert.equal(card(22, 1)[3], "два́дцать две");
  assert.equal(card(23)[1], "двадцати́ трёх");
  assert.equal(card(34)[3], "три́дцать четы́ре");
  assert.deepEqual([...card(38)[4]], ["тридцатью́ восьмью́", "тридцатью́ восемью́"]);
  assert.deepEqual([...card(40)], ["со́рок", "сорока́", "сорока́", "со́рок", "сорока́", "сорока́"]);
  assert.equal(ord(3, 1)[3], "тре́тью");
  assert.equal(ord(7)[1], "седьмо́го");
  assert.equal(ord(12)[1], "двена́дцатого");
  assert.equal(ord(20)[1], "двадца́того");
  assert.equal(ord(23)[1], "два́дцать тре́тьего");
  assert.equal(ord(32, 1)[3], "три́дцать втору́ю");
  assert.equal(ord(33, 3)[4], "три́дцать тре́тьими");
  assert.equal(ord(40, 2)[5], "сороково́м");
  assert.equal(ord(40, 3)[1], "сороковы́х");
  assert.equal(byNumber(1, "ordinal").numeral.examples[2][1], "12:30");
});

test("type aliases, case labels and exact matches", () => {
  for (const q of ["数量数词", "顺序数词", "序数词", "基数词"]) assert.equal(find(q).length, 40);
  assert.equal(find("第二格").length, 80);
  assert.equal(api.lookup("第二格").caseIndex, 1);
  assert.deepEqual(find("基数词 23 二格"), ["二十三"]);
  assert.deepEqual(find("第23 第二格"), ["第二十三"]);
  assert.deepEqual(find("двадцати трех"), ["二十三"]);
  assert.deepEqual(find("двадцать третьего"), ["第二十三"]);
  assert.deepEqual(find("сорока"), ["四十"]);
  assert.deepEqual(find("第41"), []);
});
