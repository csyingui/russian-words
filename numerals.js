// Loaded after the textbook's positional audio and word-structure indexes.
(() => {
  "use strict";
  const unit = "A6";
  const kinds = { cardinal: "数量数词", ordinal: "顺序数词" };
  const genders = ["阳性", "阴性", "中性", "复数"];
  const plain = s => s.replace(/\u0301/g, "");
  const fold = s => plain(s).toLowerCase().replace(/ё/g, "е").trim().replace(/\s+/g, " ");
  const digit = "零一二三四五六七八九";
  const chinese = n => n < 10 ? digit[n] :
    (n < 20 ? "" : digit[Math.floor(n / 10)]) + "十" + (n % 10 ? digit[n % 10] : "");

  // Six positions per column. A pair in IV is [inanimate, animate].
  // A pair in V contains two accepted instrumental forms.
  const simple = (nom, gen, inst) => [[nom, gen, gen, nom, inst, gen]];
  const cardinal = {
    1: [
      ["оди́н", "одного́", "одному́", ["оди́н", "одного́"], "одни́м", "одно́м"],
      ["одна́", "одно́й", "одно́й", "одну́", ["одно́й", "одно́ю"], "одно́й"],
      ["одно́", "одного́", "одному́", "одно́", "одни́м", "одно́м"],
      ["одни́", "одни́х", "одни́м", ["одни́", "одни́х"], "одни́ми", "одни́х"]
    ],
    2: ["два", "две"].map(n => [n, "двух", "двум", [n, "двух"], "двумя́", "двух"]),
    3: [["три", "трёх", "трём", ["три", "трёх"], "тремя́", "трёх"]],
    4: [["четы́ре", "четырёх", "четырём", ["четы́ре", "четырёх"], "четырьмя́", "четырёх"]],
    5: simple("пять", "пяти́", "пятью́"),
    6: simple("шесть", "шести́", "шестью́"),
    7: simple("семь", "семи́", "семью́"),
    8: simple("во́семь", "восьми́", ["восьмью́", "восемью́"]),
    9: simple("де́вять", "девяти́", "девятью́"),
    10: simple("де́сять", "десяти́", "десятью́"),
    20: simple("два́дцать", "двадцати́", "двадцатью́"),
    30: simple("три́дцать", "тридцати́", "тридцатью́"),
    40: simple("со́рок", "сорока́", "сорока́")
  };
  ["оди́ннадцать", "двена́дцать", "трина́дцать", "четы́рнадцать", "пятна́дцать",
    "шестна́дцать", "семна́дцать", "восемна́дцать", "девятна́дцать"].forEach((word, i) => {
    cardinal[11 + i] = simple(word, word.slice(0, -1) + "и", word + "ю");
  });

  const ordinal = {
    3: [
      ["тре́тий", "тре́тьего", "тре́тьему", ["тре́тий", "тре́тьего"], "тре́тьим", "тре́тьем"],
      ["тре́тья", "тре́тьей", "тре́тьей", "тре́тью", ["тре́тьей", "тре́тьею"], "тре́тьей"],
      ["тре́тье", "тре́тьего", "тре́тьему", "тре́тье", "тре́тьим", "тре́тьем"],
      ["тре́тьи", "тре́тьих", "тре́тьим", ["тре́тьи", "тре́тьих"], "тре́тьими", "тре́тьих"]
    ]
  };
  function regularOrdinal(lemma) {
    const endStress = lemma.endsWith("о́й");
    const stem = lemma.slice(0, endStress ? -3 : -2);
    const form = ending => stem + (endStress ? ending : plain(ending));
    const gen = form("о́го"), dat = form("о́му"), inst = form("ы́м"), prep = form("о́м");
    const fem = form("о́й"), neut = form("о́е"), pl = form("ы́е"), plGen = form("ы́х");
    return [
      [lemma, gen, dat, [lemma, gen], inst, prep],
      [form("а́я"), fem, fem, form("у́ю"), [fem, form("о́ю")], fem],
      [neut, gen, dat, neut, inst, prep],
      [pl, plGen, inst, [pl, plGen], form("ы́ми"), plGen]
    ];
  }
  ["пе́рвый", "второ́й", null, "четвёртый", "пя́тый", "шесто́й", "седьмо́й",
    "восьмо́й", "девя́тый", "деся́тый"].forEach((word, i) => {
    if (word) ordinal[1 + i] = regularOrdinal(word);
  });
  for (let n = 11; n <= 19; n++) {
    ordinal[n] = regularOrdinal(cardinal[n][0][0].slice(0, -1) + "ый");
  }
  ordinal[20] = regularOrdinal("двадца́тый");
  ordinal[30] = regularOrdinal("тридца́тый");
  ordinal[40] = regularOrdinal("сороково́й");

  function formsFor(n, kind) {
    const base = kind === "ordinal" ? ordinal : cardinal;
    if (base[n]) return base[n];
    const ones = n % 10;
    const tens = cardinal[n - ones][0];
    return base[ones].map(column => column.map((value, i) => {
      // Compound ordinals change only the final word. For 22–24 and
      // 32–34, even animate accusatives use the nominative (Грамота №295320).
      if (kind === "cardinal" && i === 3 && ones >= 2 && ones <= 4) value = column[0];
      const prefix = tens[kind === "ordinal" ? 0 : i] + " ";
      return Array.isArray(value) ? value.map(v => prefix + v) : prefix + value;
    }));
  }

  function examples(n, kind, columns) {
    const m = columns[0].forms;
    if (kind === "ordinal") {
      const samples = [[m[0] + " уро́к", "第 " + n + " 课"], ["по́сле " + m[1] + " уро́ка", "第 " + n + " 课后"]];
      if (n <= 12) samples.push(["полови́на " + m[1], (n === 1 ? 12 : n - 1) + ":30"]);
      return samples;
    }
    const last = n >= 11 && n <= 19 ? n : n % 10;
    const f = (columns[1] || columns[0]).forms;
    const noun = last === 1 ? "мину́та" : last >= 2 && last <= 4 ? "мину́ты" : "мину́т";
    return [[f[0] + " " + noun, n + " 分钟"], ["о́коло " + f[1] + (last === 1 ? " мину́ты" : " мину́т"), "约 " + n + " 分钟"]];
  }

  function tip(n, kind) {
    const compound = n > 20 && n % 10;
    if (kind === "ordinal") return [
      compound ? "复合顺序数词只变最后一个词。" : "顺序数词的性、数、格与名词一致。",
      n % 10 === 3 && n !== 13 ? "注意 тре́тий 变格时的软音符号。" : "",
      n <= 12 ? "报半点时用下一小时的顺序数词阳性二格。" : ""
    ].join("");
    if (n === 40) return "一格、四格用 со́рок，其余四个格都用 сорока́。";
    if (n >= 11 && n <= 19) return "11–19 变格时重音不动。一格计数时，后面的名词用复数二格。";
    const last = n % 10;
    const rule = last === 1 ? "оди́н 与名词的性、数、格一致。复数形式可搭配只用复数的名词，如 су́тки。"
      : last >= 2 && last <= 4 ? "一格计数时，后面的名词用单数二格。"
      : "一格计数时，后面的名词用复数二格。";
    return (compound ? "复合数量数词的十位和个位都变格。" : "") + rule +
      (compound && last >= 2 && last <= 4 ? "这组复合数词即使指人，四格也与一格相同。" : "");
  }

  function install(D) {
    const old = new Map(D.words.filter(w => ["数词", "序数词"].includes(w.pos)).map(w => [plain(w.w), w]));
    const entries = [];
    for (let n = 1; n <= 40; n++) {
      for (const kind of Object.keys(kinds)) {
        const forms = formsFor(n, kind);
        const labels = forms.length === 4 ? genders : forms.length === 2 ? ["阳性 / 中性", "阴性"] : [""];
        const columns = forms.map((forms, i) => ({ label: labels[i], forms }));
        const lemma = forms[0][0], spelling = plain(lemma);
        // Never reorder or rename a legacy entry: recordings use the index,
        // and review progress and stars use [w, pos, cn].
        let word = old.get(spelling);
        if (!word) {
          word = { w: spelling, stress: lemma, pos: kinds[kind],
            cn: (kind === "ordinal" ? "第" : "") + chinese(n), unit, parts: [] };
          D.words.push(word);
        } else if (word.unit === "A5") {
          word.unit = unit;
        } else {
          word.units = [word.unit, unit];
        }
        word.numeral = { n, kind, label: kinds[kind], columns,
          examples: examples(n, kind, columns), tip: tip(n, kind) };
        entries.push(word);
      }
    }
    const other = D.units.find(u => u.id === "A5");
    other.title = "词汇总表 · 代词 / 前置词 / 连词";
    other.count = D.words.filter(w => (w.units || [w.unit]).includes(other.id)).length;
    D.units.splice(D.units.findIndex(u => u.id === "A2") + 1, 0, { id: unit, title: "词汇总表 · 数词", count: entries.length });
    D.stats.words = D.words.length;

    const index = entries.map(word => {
      const { n, kind, columns, examples } = word.numeral;
      const forms = columns.flatMap(c => c.forms.flat()).map(fold);
      const text = [...forms, ...examples.map(([ru]) => fold(ru)), ...(word.ext?.usage || []).map(fold),
        ...(word.ext?.root || []).map(fold)];
      return { word, n, kind, forms, text };
    });
    function lookup(query) {
      let q = fold(query);
      const type = /顺序数词|序数词/.test(q) ? "ordinal" : /数量数词|基数词/.test(q) ? "cardinal" : "";
      q = q.replace(/顺序数词|序数词|数量数词|基数词|数词|变格/g, "").trim();
      const cases = ["主格", "属格", "与格", "宾格", "工具格", "前置格"];
      let caseIndex = -1;
      q = q.replace(/第?([一二三四五六1-6])格|主格|属格|与格|宾格|工具格|前置格/, (s, num) => {
        caseIndex = num ? (Number(num) || digit.indexOf(num)) - 1 : cases.indexOf(s);
        return "";
      }).trim();
      const ordinalOnly = q.startsWith("第");
      if (ordinalOnly) q = q.slice(1).trim();
      const numeric = /^(?:\d+|[一二三四五六七八九十]+)$/.test(q);
      const exact = q && index.some(item => item.forms.includes(q));
      const hits = index.filter(({ n, kind, forms, text }) => {
        if (type && type !== kind || ordinalOnly && kind !== "ordinal") return false;
        if (!q) return true;
        if (numeric) return n === Number(q) || chinese(n) === q;
        return exact ? forms.includes(q) : text.some(t => t.includes(q));
      });
      return { words: new Set(hits.map(hit => hit.word)), caseIndex, form: exact ? q : "",
        prefer: !!(numeric || type || exact || query.includes("数词")) };
    }
    return { unit, kinds, entries, lookup, fold };
  }
  window.RU_NUMERALS = { install };
})();
