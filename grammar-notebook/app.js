"use strict";

const content = document.querySelector("#content");
const statusLine = document.querySelector("#status");
const search = document.querySelector("#search");
const tabs = [...document.querySelectorAll("[data-view]")];
let library = null;
let view = "notes";
let loadError = false;
let updated = 0;
const appVersion = document.querySelector('meta[name="app-version"]')?.content;
const filters = document.querySelector("#filters");
const collectionFilter = document.querySelector("#collection-filter");
const collection = document.querySelector("#collection");

const node = (tag, value) => {
  const element = document.createElement(tag);
  if (value) element.textContent = value;
  return element;
};

function inline(element, text) {
  // The original PDF is a local file. Keep its page citation in the app.
  const clean = text.replace(/\[(.*?)\]\(<[^>]+>\)/g, (_, label) => (
    label === "原书 PDF" ? "" : label
  ));
  const tokens = clean.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`)/);
  for (const token of tokens) {
    const match = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (match) {
      const [, label, href] = match;
      if (/^https:\/\//i.test(href) || /^manual-dative-(?:chart\.png|photo\.jpg)$/.test(href)) {
        const link = node("a", label);
        link.href = href;
        link.target = "_blank";
        link.rel = "noopener";
        element.append(link);
      } else {
        element.append(document.createTextNode(label));
      }
    } else if (token.startsWith("**") && token.endsWith("**")) {
      element.append(node("strong", token.slice(2, -2)));
    } else if (token.startsWith("`") && token.endsWith("`")) {
      element.append(node("code", token.slice(1, -1)));
    } else {
      element.append(document.createTextNode(token));
    }
  }
}

function markdownTable(lines) {
  const cells = line => line.trim().slice(1, -1).split("|").map(cell => cell.trim());
  const frame = node("div");
  frame.className = "table-scroll";
  frame.tabIndex = 0;
  frame.setAttribute("role", "region");
  frame.setAttribute("aria-label", "复习表格，可横向滚动");
  const table = node("table");
  const thead = node("thead");
  const tr = node("tr");
  for (const value of cells(lines[0])) {
    const th = node("th");
    th.scope = "col";
    inline(th, value);
    tr.append(th);
  }
  thead.append(tr);
  const tbody = node("tbody");
  for (const line of lines.slice(2)) {
    const row = node("tr");
    for (const value of cells(line)) {
      const td = node("td");
      inline(td, value);
      row.append(td);
    }
    tbody.append(row);
  }
  table.append(thead, tbody);
  frame.append(table);
  return frame;
}

function blocks(parent, markdown) {
  for (const block of markdown.trim().split(/\n\s*\n/)) {
    if (!block.trim()) continue;
    const lines = block.split("\n");
    const heading = block.match(/^### (.+)$/);
    if (lines.length >= 2 && lines.every(line => /^\|.*\|$/.test(line.trim()))
      && /^\|[ :|-]+\|$/.test(lines[1].trim())) {
      parent.append(markdownTable(lines));
    } else if (heading) {
      parent.append(node("h3", heading[1]));
    } else if (lines.every(line => /^- /.test(line))) {
      const list = node("ul");
      for (const line of lines) {
        const item = node("li");
        inline(item, line.slice(2));
        list.append(item);
      }
      parent.append(list);
    } else {
      const paragraph = node("p");
      inline(paragraph, block);
      parent.append(paragraph);
      const illustrations = block.matchAll(/\[([^\]]+)\]\((manual-dative-(?:chart\.png|photo\.jpg))\)/g);
      for (const [, label, href] of illustrations) {
        const picture = node("img");
        picture.src = href;
        picture.alt = label;
        picture.loading = "lazy";
        const original = node("a");
        original.href = href;
        original.target = "_blank";
        original.rel = "noopener";
        original.append(picture);
        const figure = node("figure");
        figure.className = "handbook-image";
        figure.append(original);
        parent.append(figure);
      }
    }
  }
}

function noteCard(entry) {
  const card = node("article");
  const topic = node("div", entry.topic);
  topic.className = "topic";
  card.append(topic, node("h2", entry.question));
  const selfTest = entry.content.match(/^\*\*自测\*\*\s*(.*?)(?=\n\s*<details>|(?![\s\S]))/ms);
  const answer = entry.content.match(/<details>\s*<summary>.*?<\/summary>\s*([\s\S]*?)<\/details>/i);

  if (view === "quiz" && selfTest) {
    blocks(card, selfTest[1]);
    if (answer) {
      const details = node("details");
      details.append(node("summary", "查看答案"));
      blocks(details, answer[1]);
      card.append(details);
    }
  }

  const explanation = node("details");
  explanation.append(node("summary", view === "quiz" ? "查看讲解和出处" : "展开笔记"));
  if (view === "notes" && entry.collection !== "handbook") explanation.open = true;
  blocks(explanation, selfTest ? entry.content.slice(0, selfTest.index) : entry.content);
  if (view === "notes" && selfTest) {
    blocks(explanation, "**自测**　" + selfTest[1]);
    if (answer) {
      const answerPanel = node("details");
      answerPanel.append(node("summary", "查看答案"));
      blocks(answerPanel, answer[1]);
      explanation.append(answerPanel);
    }
  }
  card.append(explanation);
  return card;
}

function searchText(text) {
  return text.toLocaleLowerCase().normalize("NFD").replace(/\u0301/g, "").normalize("NFC");
}

function syncRoute() {
  const route = location.hash.slice(1);
  if (route === "quiz" && document.querySelector("#word-roots-link")) {
    location.replace("word-roots.html");
    return;
  }
  view = route.startsWith("chapter-") ? "chapters" : route === "quiz" ? "quiz" :
    route === "chapters" ? "chapters" : "notes";
  if (route === "handbook") collection.value = "handbook";
  if (route === "notes" && collection.value === "handbook") collection.value = "";
  for (const tab of tabs) tab.setAttribute("aria-pressed", String(tab.dataset.view === view));
}

function readingLink(label, href) {
  const link = node("a", label);
  link.className = "reader-link";
  link.href = href;
  return link;
}

function sectionLabel(section) {
  const separator = /^\d+$/.test(section.number) ? ". " : " ";
  return section.number + separator + section.title;
}

function sectionRoute(chapter, index) {
  return `#chapter-${chapter}/section-${index + 1}`;
}

const openChapterDirectories = new Set();

function originalSectionLink(chapter, section, index) {
  const link = readingLink("读电子书", sectionRoute(chapter, index) + "/original");
  link.classList.add("original-link");
  link.setAttribute("aria-label", `读电子书：${sectionLabel(section)}`);
  return link;
}

function chapterContents(chapter, reading, query = "") {
  const details = node("details");
  details.className = "section-directory";
  details.append(node("summary", "本章小目录"));
  details.open = Boolean(query) || openChapterDirectories.has(chapter);
  details.addEventListener("toggle", () => {
    if (query || !details.isConnected) return;
    if (details.open) openChapterDirectories.add(chapter);
    else openChapterDirectories.delete(chapter);
  });
  const list = node("ol");
  let previous = null;
  let sublist = null;
  reading.sections.forEach((section, index) => {
    const label = sectionLabel(section);
    const isNested = /^\d+\.\d+$/.test(section.number);
    const item = node("li");
    const link = readingLink(label, sectionRoute(chapter, index));
    const page = node("span", `第 ${section.printed} 页`);
    page.className = "source-page";
    const row = node("div");
    row.className = "section-directory-row";
    row.append(link, page);
    if (section.original) row.append(originalSectionLink(chapter, section, index));
    item.append(row);
    if (query && searchText(label).includes(query)) link.classList.add("matched-section");
    if (isNested && previous) {
      if (!sublist) {
        sublist = node("ol");
        previous.append(sublist);
      }
      sublist.append(item);
    } else {
      list.append(item);
      previous = item;
      sublist = null;
    }
  });
  details.append(list);
  return details;
}

function beginnerGuide() {
  const details = node("details");
  details.className = "reader-guide";
  details.append(node("summary", "第一次学俄语，先懂这几个词"));
  const definitions = node("ul");
  for (const definition of [
    "词形是词在句子里的具体样子。книга（书）和 книгу（作为动作对象的「书」）是同一个词的不同词形。",
    "格说明词在句子里和其他词是什么关系。第一格也叫主格，常用来表示谁或什么在做事。",
    "性是名词的语法类别，有阳性、阴性和中性。数区分单数和复数。修饰语常跟名词一起变。",
    "变格是名词等随句法关系变化，变位是动词随人称等变化。重音符号如 вода́ 上的尖号标出要重读的音节，日常俄语通常不写。",
  ]) definitions.append(node("li", definition));
  details.append(definitions);
  return details;
}

function renderReader(number) {
  const chapter = library.chapters[number - 1];
  const reading = library.reading?.[number];
  if (!chapter || !reading) return false;
  filters.hidden = true;
  statusLine.textContent = `原书印刷第 ${chapter.printed} 页 / PDF 第 ${chapter.pdf} 页起 · ${reading.sections.length} 个目录条目`;
  const article = node("article");
  article.className = "reader";
  const heading = node("h2", chapter.name);
  heading.tabIndex = -1;
  article.append(readingLink("返回目录", "#chapters"), heading);
  if (number === 1) article.append(beginnerGuide());
  article.append(chapterContents(number, reading));
  reading.sections.forEach((section, index) => {
    const block = node("section");
    const isNested = /^\d+\.\d+$/.test(section.number);
    block.id = `reader-section-${index + 1}`;
    block.className = isNested ? "reader-subsection" : "reader-section";
    const title = node(isNested ? "h4" : "h3", sectionLabel(section));
    title.tabIndex = -1;
    const source = node("p", `原书第 ${section.printed} 页 · PDF 第 ${section.printed + 17} 页`);
    source.className = "source-page";
    const example = node("figure");
    example.className = "reader-example";
    const russian = node("p", section.example);
    russian.lang = "ru";
    const caption = node("figcaption", section.annotation);
    example.append(russian, caption);
    if (section.original) source.append(originalSectionLink(number, section, index));
    block.append(title, source, ...section.explanation.split(" • ").map(text => node("p", text)), example);
    article.append(block);
  });
  const navigation = node("div");
  navigation.className = "chapter-navigation";
  if (number > 1) navigation.append(readingLink("上一章", `#chapter-${number - 1}`));
  if (number < library.chapters.length) navigation.append(readingLink("下一章", `#chapter-${number + 1}`));
  article.append(navigation);
  content.append(article);
  return true;
}

function pageRangeLabel(first, last) {
  return first === last ? `第 ${first} 页` : `第 ${first}–${last} 页`;
}

const ebookChapters = new Map();
const ebookFontSizes = [1, 1.12, 1.25, 1.4, 1.55];
let ebookFontIndex = 1;
let ebookTheme = "paper";
let stopReadingProgress = null;

function ebookPreference(key, value) {
  try {
    if (value !== undefined) localStorage.setItem(key, String(value));
    else return localStorage.getItem(key);
  } catch {
    // These preferences are optional when browser storage is disabled.
  }
  return null;
}

const preferredSize = ebookPreference("ebook-font-size");
if (preferredSize !== null && ebookFontSizes[preferredSize]) ebookFontIndex = Number(preferredSize);
if (ebookPreference("ebook-theme") === "night") ebookTheme = "night";

function loadEbookChapter(chapter) {
  if (!ebookChapters.has(chapter)) {
    const id = String(chapter).padStart(2, "0");
    const query = appVersion ? `?v=${encodeURIComponent(appVersion)}` : "";
    const request = fetch(`ebook/chapter-${id}.json${query}`).then(response => {
      if (!response.ok) throw new Error("Ebook chapter unavailable");
      return response.json();
    }).catch(error => {
      ebookChapters.delete(chapter);
      throw error;
    });
    ebookChapters.set(chapter, request);
  }
  return ebookChapters.get(chapter);
}

function appendEbookText(element, text) {
  const parts = text.normalize("NFC").split("〔待校〕");
  parts.forEach((part, index) => {
    if (index) {
      const mark = node("span", "〔待校〕");
      mark.className = "ebook-uncertain";
      element.append(mark);
    }
    for (const token of part.split(/([а-яёА-ЯЁ\u0301]+)/u)) {
      const lookup = library.wordIndex?.[searchText(token)];
      if (!lookup) {
        element.append(document.createTextNode(token));
        continue;
      }
      const link = node("a",token);
      link.href = "word-roots.html?q="+encodeURIComponent(lookup)+"#view=dict";
      link.className = "book-word";
      link.lang = "ru";
      element.append(link);
    }
  });
}

function ebookTable(data) {
  const wrapper = node("div");
  wrapper.className = "ebook-table";
  const table = node("table");
  const stacked = data.columns?.length >= 3;
  if (stacked) {
    wrapper.classList.add("ebook-table-labelled");
    table.setAttribute("role", "table");
  }
  if (data.columns) {
    const head = node("thead");
    const row = node("tr");
    if (stacked) {
      head.setAttribute("role", "rowgroup");
      row.setAttribute("role", "row");
    }
    for (const column of data.columns) {
      const cell = node("th", column);
      cell.scope = "col";
      if (stacked) cell.setAttribute("role", "columnheader");
      row.append(cell);
    }
    head.append(row);
    table.append(head);
  }
  const body = node("tbody");
  if (stacked) body.setAttribute("role", "rowgroup");
  for (const cells of data.rows) {
    const row = node("tr");
    if (stacked) row.setAttribute("role", "row");
    cells.forEach((text, index) => {
      const isHeading = Boolean(data.columns && index === 0);
      const cell = node(isHeading ? "th" : "td");
      if (isHeading) cell.scope = "row";
      if (stacked) {
        cell.setAttribute("role", isHeading ? "rowheader" : "cell");
        if (!isHeading && data.columns[index] && text) {
          const label = node("span", data.columns[index]);
          label.className = "ebook-cell-label";
          label.setAttribute("aria-hidden", "true");
          cell.append(label);
        }
        if (!text) cell.className = "ebook-cell-empty";
      }
      appendEbookText(cell, text);
      row.append(cell);
    });
    body.append(row);
  }
  table.append(body);
  wrapper.append(table);
  return wrapper;
}

function ebookFontControls(body) {
  const controls = node("div");
  controls.className = "ebook-font-controls";
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "阅读设置");
  const smaller = node("button", "A−");
  const larger = node("button", "A＋");
  const theme = node("button");
  smaller.type = larger.type = theme.type = "button";
  smaller.setAttribute("aria-label", "缩小字号");
  larger.setAttribute("aria-label", "放大字号");
  function update() {
    body.style.setProperty("--ebook-size", `${ebookFontSizes[ebookFontIndex]}rem`);
    document.body.dataset.ebookTheme = ebookTheme;
    smaller.disabled = ebookFontIndex === 0;
    larger.disabled = ebookFontIndex === ebookFontSizes.length - 1;
    theme.textContent = ebookTheme === "paper" ? "夜间" : "纸色";
    theme.setAttribute("aria-label", ebookTheme === "paper" ? "切换到夜间模式" : "切换到纸色模式");
  }
  for (const [button, step] of [[smaller, -1], [larger, 1]]) {
    button.addEventListener("click", () => {
      ebookFontIndex += step;
      update();
      ebookPreference("ebook-font-size", ebookFontIndex);
    });
  }
  theme.addEventListener("click", () => {
    ebookTheme = ebookTheme === "paper" ? "night" : "paper";
    update();
    ebookPreference("ebook-theme", ebookTheme);
  });
  controls.append(smaller, larger, theme);
  update();
  return controls;
}

function trackBookProgress(routeKey, progress) {
  const storageKey = "ebook-place:" + routeKey;
  const saved = Number(ebookPreference(storageKey));
  let current = 0;
  let timer;
  let frame;
  function paint() {
    frame = undefined;
    const available = document.documentElement.scrollHeight - window.innerHeight;
    current = Math.max(0, window.scrollY);
    const percent = available > 0 ? Math.min(100, Math.round(current * 100 / available)) : 0;
    progress.style.setProperty("--ebook-progress", percent + "%");
    progress.setAttribute("aria-valuenow", String(percent));
    clearTimeout(timer);
    timer = setTimeout(save, 200);
  }
  function save() {
    ebookPreference(storageKey, Math.round(current));
  }
  function handleScroll() {
    if (frame === undefined) frame = requestAnimationFrame(paint);
  }
  if (saved > 0) window.scrollTo({top: saved, behavior: "instant"});
  paint();
  window.addEventListener("scroll", handleScroll, {passive: true});
  window.addEventListener("resize", handleScroll);
  window.addEventListener("pagehide", save);
  return () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    save();
    window.removeEventListener("scroll", handleScroll);
    window.removeEventListener("resize", handleScroll);
    window.removeEventListener("pagehide", save);
  };
}

function bookTurnLink(direction, chapterNumber, index) {
  const chapters = library.reading;
  const chapter = chapters[chapterNumber];
  let targetChapter = chapterNumber;
  let targetIndex = index + direction;
  if (!chapter.sections[targetIndex]) {
    targetChapter += direction;
    if (!chapters[targetChapter]) return null;
    targetIndex = direction < 0 ? chapters[targetChapter].sections.length - 1 : 0;
  }
  const section = chapters[targetChapter].sections[targetIndex];
  if (!section?.original) return null;
  const link = readingLink(direction < 0 ? "上一节" : "下一节", sectionRoute(targetChapter, targetIndex) + "/original");
  const label = node("span", section.title);
  label.className = "ebook-turn-title";
  link.append(label);
  return link;
}

function renderOriginalChapter(chapterNumber, sectionNumber) {
  const index = sectionNumber - 1;
  const chapter = library.reading?.[chapterNumber];
  const section = chapter?.sections[index];
  if (!section?.original) return false;
  const { first, last } = section.original;
  const chapterInfo = library.chapters[chapterNumber - 1];
  const offset = chapterInfo.pdf - chapterInfo.printed;
  document.body.classList.add("book-mode");
  filters.hidden = true;

  const article = node("article");
  article.className = "reader reader-original ebook-reader";
  ebookPreference("ru:reading", JSON.stringify({hash:sectionRoute(chapterNumber,index)+"/original",title:sectionLabel(section)}));
  const heading = node("h2", sectionLabel(section));
  heading.tabIndex = -1;
  const meta = node("p", `${chapterInfo.name} · 原书${pageRangeLabel(first - offset, last - offset)}`);
  meta.className = "ebook-meta";
  const body = node("div");
  body.className = "ebook-body";
  const toolbar = node("div");
  toolbar.className = "ebook-toolbar";
  const back = readingLink("返回小节", sectionRoute(chapterNumber, index));
  toolbar.append(back, ebookFontControls(body));
  const progress = node("div");
  progress.className = "ebook-progress";
  progress.setAttribute("role", "progressbar");
  progress.setAttribute("aria-label", "本节阅读进度");
  progress.setAttribute("aria-valuemin", "0");
  progress.setAttribute("aria-valuemax", "100");
  progress.setAttribute("aria-valuenow", "0");
  toolbar.append(progress);
  const notice = node("p");
  notice.className = "ebook-edition";
  const loading = node("p", "正在打开电子书…");
  loading.setAttribute("role", "status");
  body.append(loading);
  article.append(toolbar, meta, heading, notice, body);
  content.append(article);

  loadEbookChapter(chapterNumber).then(sections => {
    if (!article.isConnected) return;
    const entry = sections[index];
    if (!entry?.blocks?.length) throw new Error("Ebook section unavailable");
    if (!entry.reviewed) {
      notice.textContent = entry.recognized
        ? "正文已重新识别和排版，俄语词形与重音仍待逐节校对。"
        : "文字识别稿 · 俄语词形、重音和表格待逐节校对。";
    }
    body.replaceChildren();
    for (const [kind, payload] of entry.blocks) {
      if (kind === "table") {
        body.append(ebookTable(payload));
        continue;
      }
      if (kind === "list") {
        const list = node("ol");
        for (const item of payload) list.append(node("li", item));
        body.append(list);
        continue;
      }
      // Source page markers are retained in the data for citation. The prose
      // flows continuously while reading, including across scanned page breaks.
      if (kind === "page") continue;
      const block = node(kind === "h" ? "h3" : "p");
      appendEbookText(block, payload);
      if (kind === "example") {
        block.className = "ebook-example";
        block.lang = "ru";
      }
      body.append(block);
    }
    const navigation = node("div");
    navigation.className = "ebook-turns";
    for (const direction of [-1, 1]) {
      const turn = bookTurnLink(direction, chapterNumber, index);
      if (turn) navigation.append(turn);
    }
    if (navigation.children.length) article.append(navigation);
    stopReadingProgress = trackBookProgress(`${chapterNumber}/${sectionNumber}`, progress);
  }).catch(() => {
    if (!article.isConnected) return;
    const retry = node("button", "重新读取");
    retry.type = "button";
    retry.addEventListener("click", render);
    body.replaceChildren(node("p", "电子书暂时加载失败。"), retry);
  });
  return true;
}

function readerRoute() {
  return location.hash.match(/^#chapter-(\d+)(?:\/section-(\d+)(\/original)?)?$/);
}

function focusReaderSection() {
  const route = readerRoute();
  const item = route?.[2];
  if (!item) return false;
  const title = route[3] ? content.querySelector(".reader-original h2") :
    document.getElementById(`reader-section-${item}`)?.querySelector("h3, h4");
  if (!title) return false;
  title.focus({ preventScroll: true });
  if (route[3]) window.scrollTo({top: 0, behavior: "instant"});
  else title.scrollIntoView({ block: "start" });
  return true;
}

function render() {
  if (stopReadingProgress) {
    stopReadingProgress();
    stopReadingProgress = null;
  }
  document.body.classList.remove("book-mode");
  content.replaceChildren();
  filters.hidden = false;
  collectionFilter.hidden = view !== "notes" || !library?.entries.some(entry => entry.collection === "handbook");
  search.placeholder = view === "chapters" ? "搜章节或页码" : "搜问题、知识点或俄语词";
  if (!library) {
    statusLine.textContent = loadError ? "暂时连不上笔记库，请检查网络后点更新。" : "正在读取笔记…";
    return;
  }
  const query = searchText(search.value.trim());
  if (view === "chapters") {
    const route = readerRoute();
    if (route?.[3] && renderOriginalChapter(Number(route[1]), Number(route[2]))) return;
    if (route && renderReader(Number(route[1]))) return;
    const chapters = library.chapters.filter((chapter, index) => {
      const titles = library.reading?.[index + 1]?.sections.map(sectionLabel) ?? [];
      return searchText([chapter.part, chapter.name, chapter.printed, chapter.pdf, ...titles]
        .join(" ")).includes(query);
    });
    const matchedReferences = library.reading && (!query || searchText("主要参考书目 468 485").includes(query));
    statusLine.textContent = chapters.length ? `${chapters.length} 章 · PDF 页码比印刷页码大 17` :
      matchedReferences ? "找到原书参考书目" : "没有匹配的章节";
    for (const part of new Set(chapters.map(chapter => chapter.part))) {
      const group = node("article");
      group.append(node("h2", part));
      const list = node("ul");
      list.className = "chapters";
      for (const chapter of chapters.filter(item => item.part === part)) {
        const row = node("li");
        const number = library.chapters.indexOf(chapter) + 1;
        const title = library.reading?.[number] ? readingLink(chapter.name, `#chapter-${number}`) :
          node("span", chapter.name);
        const rowHeader = node("div");
        rowHeader.className = "chapter-title";
        rowHeader.append(title, node("span", `印刷 ${chapter.printed} 页 · PDF ${chapter.pdf} 页`));
        row.append(rowHeader);
        if (library.reading?.[number]) row.append(chapterContents(number, library.reading[number], query));
        list.append(row);
      }
      group.append(list);
      content.append(group);
    }
    if (matchedReferences) {
      const reference = node("article");
      reference.append(node("h2", "主要参考书目"), node("p", "原书印刷第 468 页 · PDF 第 485 页"));
      content.append(reference);
    }
    return;
  }
  const quiz = view === "quiz";
  const entries = library.entries.filter(entry =>
    (!quiz || /^\*\*自测\*\*/m.test(entry.content)) &&
    (quiz || !collection.value || (entry.collection ?? "questions") === collection.value) &&
    searchText([entry.topic, entry.question, entry.content].join("\n")).includes(query)
  );
  statusLine.textContent = entries.length ? `${entries.length} 条${quiz ? "自测" : "笔记"}` : (query ? "没有匹配的笔记" : (quiz ? "还没有自测题" : "还没有复习笔记"));
  if (loadError) statusLine.textContent += " · 暂时连不上复习站，正在显示上次读取的内容";
  for (const entry of entries) content.append(noteCard(entry));
}

async function checkVersion() {
  if (!appVersion) return false;
  const version = await fetch("version.json", { cache: "no-store" }).then(response =>
    response.ok ? response.json() : null
  ).catch(() => null);
  if (!version?.id || version.id === appVersion) return false;
  const next = new URL(location.href);
  if (next.searchParams.get("v") === version.id) return false;
  next.searchParams.set("v", version.id);
  location.replace(next);
  return true;
}

async function refresh() {
  const button = document.querySelector("#refresh");
  if (button.disabled) return;
  button.disabled = true;
  const wasEmpty = !library;
  try {
    if (await checkVersion()) return;
    const response = await fetch("notes.json", { cache: "no-store" });
    if (!response.ok) throw Error("Notes unavailable");
    library = await response.json();
    loadError = false;
    updated = Date.now();
  } catch {
    loadError = true;
  } finally {
    button.disabled = false;
    render();
    if (wasEmpty) focusReaderSection();
  }
}

for (const tab of tabs) {
  tab.addEventListener("click", () => {
    search.value = "";
    if (location.hash === "#" + tab.dataset.view) render();
    else location.hash = tab.dataset.view;
  });
}

window.addEventListener("hashchange", () => {
  syncRoute();
  render();
  if (view === "chapters") {
    if (focusReaderSection()) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    content.querySelector(".reader h2")?.focus({ preventScroll: true });
  }
});

const refreshIfStale = () => {
  if (document.visibilityState === "visible" && Date.now() - updated > 10000) refresh();
};

document.querySelector("#filters").addEventListener("submit", event => event.preventDefault());
document.querySelector("#refresh").addEventListener("click", refresh);
search.addEventListener("input", render);
collection.addEventListener("change", () => {
  if (collection.value === "handbook") location.hash = "handbook";
  else if (location.hash === "#handbook") location.hash = "notes";
  else render();
});
document.addEventListener("visibilitychange", refreshIfStale);
window.addEventListener("pageshow", refreshIfStale);
window.addEventListener("online", refresh);
if (appVersion) {
  window.setInterval(() => {
    if (document.visibilityState === "visible") checkVersion();
  }, 60000);
}
syncRoute();
refresh();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
