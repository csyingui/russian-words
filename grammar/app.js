"use strict";

const content = document.querySelector("#content");
const statusLine = document.querySelector("#status");
const search = document.querySelector("#search");
const tabs = [...document.querySelectorAll("[data-view]")];
let library = null;
let view = "notes";
let loadError = false;
let updated = 0;

const node = (tag, value) => {
  const element = document.createElement(tag);
  if (value) element.textContent = value;
  return element;
};

function inline(element, text) {
  // The original PDF is a local file. Keep its page citation in the app.
  const clean = text.replace(/\[(.*?)\]\(<[^>]+>\)/g, (_, label) => (
    label === "原书 PDF" ? "" : label
  )).replace(/\[(.*?)\]\([^)]+\)/g, "$1");
  const tokens = clean.split(/(\*\*[^*]+\*\*|`[^`]+`)/);
  for (const token of tokens) {
    if (token.startsWith("**") && token.endsWith("**")) {
      element.append(node("strong", token.slice(2, -2)));
    } else if (token.startsWith("`") && token.endsWith("`")) {
      element.append(node("code", token.slice(1, -1)));
    } else {
      element.append(document.createTextNode(token));
    }
  }
}

function blocks(parent, markdown) {
  for (const block of markdown.trim().split(/\n\s*\n/)) {
    if (!block.trim()) continue;
    const lines = block.split("\n");
    if (lines.every(line => /^- /.test(line))) {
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
  if (view === "notes") explanation.open = true;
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

function render() {
  content.replaceChildren();
  search.placeholder = view === "chapters" ? "搜章节或页码" : "搜问题、知识点或俄语词";
  if (!library) {
    statusLine.textContent = loadError ? "暂时连不上笔记库，请检查网络后点更新。" : "正在读取笔记…";
    return;
  }
  const query = searchText(search.value.trim());
  if (view === "chapters") {
    const chapters = library.chapters.filter(chapter => searchText(
      [chapter.part, chapter.name, chapter.printed, chapter.pdf].join(" ")
    ).includes(query));
    statusLine.textContent = chapters.length ? `${chapters.length} 章 · PDF 页码比印刷页码大 17` : "没有匹配的章节";
    for (const part of new Set(chapters.map(chapter => chapter.part))) {
      const group = node("article");
      group.append(node("h2", part));
      const list = node("ul");
      list.className = "chapters";
      for (const chapter of chapters.filter(item => item.part === part)) {
        const row = node("li");
        row.append(node("span", chapter.name), node("span", `印刷 ${chapter.printed} 页 · PDF ${chapter.pdf} 页`));
        list.append(row);
      }
      group.append(list);
      content.append(group);
    }
    return;
  }
  const quiz = view === "quiz";
  const entries = library.entries.filter(entry =>
    (!quiz || /^\*\*自测\*\*/m.test(entry.content)) &&
    searchText([entry.topic, entry.question, entry.content].join("\n")).includes(query)
  );
  statusLine.textContent = entries.length ? `${entries.length} 条${quiz ? "自测" : "笔记"}` : (query ? "没有匹配的笔记" : (quiz ? "还没有自测题" : "还没有复习笔记"));
  if (loadError) statusLine.textContent += " · 暂时连不上复习站，正在显示上次读取的内容";
  for (const entry of entries) content.append(noteCard(entry));
}

async function refresh() {
  const button = document.querySelector("#refresh");
  if (button.disabled) return;
  button.disabled = true;
  try {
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
  }
}

for (const tab of tabs) {
  tab.addEventListener("click", () => {
    view = tab.dataset.view;
    search.value = "";
    for (const button of tabs) button.setAttribute("aria-pressed", String(button === tab));
    render();
  });
}

const refreshIfStale = () => {
  if (document.visibilityState === "visible" && Date.now() - updated > 10000) refresh();
};

document.querySelector("#filters").addEventListener("submit", event => event.preventDefault());
document.querySelector("#refresh").addEventListener("click", refresh);
search.addEventListener("input", render);
document.addEventListener("visibilitychange", refreshIfStale);
window.addEventListener("pageshow", refreshIfStale);
refresh();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
