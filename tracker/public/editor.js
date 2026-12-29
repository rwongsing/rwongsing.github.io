const $ = (selector) => document.querySelector(selector);
const form = $("#edit");
const dialog = $("dialog");
const field = (name) => form.elements.namedItem(name);
let board;

function button(label, action, style = "") {
  const el = document.createElement("button");
  el.type = "button";
  el.textContent = label;
  el.className = style;
  el.onclick = action;
  return el;
}
function section(title, kind) {
  const box = document.createElement("section");
  const header = document.createElement("header");
  const heading = document.createElement("h2");
  heading.textContent = title;
  header.append(
    heading,
    button("+ " + kind, () => edit(kind), kind === "Quest" ? "primary" : ""),
  );
  box.append(header);
  $("#board").append(box);
  return box;
}
function questName(q) {
  return q.year ? q.title + " · " + q.year : q.title;
}

function render() {
  $("#board").replaceChildren();
  const quests = section("My quests", "Quest");
  const categories = section("Categories", "Category");
  for (const category of board.categories) {
    categories.append(
      button(category, () => edit("Category", category), "chip"),
    );
    const group = board.quests.filter((q) => q.category === category);
    if (!group.length) continue;
    const title = document.createElement("h3");
    title.textContent = category;
    quests.append(title);
    for (const q of group) {
      const row = button(questName(q), () => edit("Quest", q), "row");
      const info = document.createElement("small");
      info.textContent = [q.private ? "Private" : "", q.status]
        .filter(Boolean)
        .join(" · ");
      row.append(info);
      if (!q.items?.length && !q.progress) {
        quests.append(row);
        continue;
      }
      const questRow = document.createElement("div");
      questRow.className = "quest-row";
      const count = q.progress ?? {
        completed: q.items.filter((i) => i.done).length,
        total: q.items.length,
      };
      const shortcut = button(
        count.completed + "/" + count.total,
        () => {
          if (q.items?.length) return edit("Checklist", q);
          edit("Quest", q);
          $("#batch").scrollIntoView({ block: "center" });
          $("#batch").focus({ preventScroll: true });
        },
        "shortcut",
      );
      shortcut.setAttribute(
        "aria-label",
        "Checklist for " + questName(q) + ", " + shortcut.textContent,
      );
      questRow.append(row, shortcut);
      quests.append(questRow);
    }
  }
  const profiles = section("Activity profiles", "Profile");
  for (const p of board.profiles)
    profiles.append(
      button(p.name + " · " + p.handle, () => edit("Profile", p), "row"),
    );
}

function addItem({ name, done, date, checkedAt }, quick = false) {
  const row = document.createElement("div");
  row.className = "item";
  const check = document.createElement("input");
  check.type = "checkbox";
  check.checked = done;
  check.setAttribute("aria-label", "Completed " + name);
  const itemDate = document.createElement("input");
  itemDate.type = "date";
  itemDate.value = date ?? "";
  itemDate.setAttribute("aria-label", "Date for " + name);
  if (checkedAt) check.dataset.checkedAt = checkedAt;
  check.onchange = () => {
    if (check.checked) {
      const now = new Date();
      check.dataset.checkedAt = now.toISOString();
      if (!itemDate.value) {
        const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
        itemDate.value = local.toISOString().slice(0, 10);
        itemDate.dataset.filled = "yes";
      }
    } else {
      delete check.dataset.checkedAt;
      if (itemDate.dataset.filled) itemDate.value = "";
    }
  };
  itemDate.oninput = () => delete itemDate.dataset.filled;
  if (quick) {
    const label = document.createElement("label");
    label.className = "check";
    label.append(check, name);
    row.append(label, itemDate);
  } else {
    const input = document.createElement("input");
    input.value = name;
    input.required = true;
    input.setAttribute("aria-label", "Item name");
    const remove = button("×", () => {
      row.remove();
      updateCount();
    });
    remove.setAttribute("aria-label", "Remove " + name);
    row.append(check, input, itemDate, remove);
  }
  $("#items").append(row);
}
function lines(value) {
  return value
    .split("\n")
    .map((v) => v.trim())
    .filter(Boolean);
}
function addBatch() {
  for (const name of lines($("#batch").value)) addItem({ name, done: false });
  $("#batch").value = "";
  updateCount();
}
function itemState(row) {
  const check = row.querySelector('input[type="checkbox"]');
  return {
    done: check.checked,
    checkedAt: check.dataset.checkedAt,
    date: row.querySelector('input[type="date"]').value || undefined,
  };
}
function checklist() {
  return Array.from($("#items").children, (row) => ({
    name: row.children[1].value.trim(),
    ...itemState(row),
  }));
}
function updateCount() {
  const mode = field("mode").value;
  $("#counts").hidden = mode === "none";
  $("#caption").hidden = mode === "none";
  for (const key of ["completed", "total"]) {
    field(key).disabled = mode !== "manual";
    field(key).required = mode === "manual";
  }
  if (mode === "auto") {
    const items = checklist();
    field("completed").value = items.filter((i) => i.done).length;
    field("total").value = items.length;
  }
}
function setupQuest(q) {
  for (const category of board.categories)
    field("category").add(new Option(category, category));
  field("category").value = q.category ?? board.categories[0];
  field("year").value = q.year ?? "";
  field("date").value = q.date ?? "";
  field("title").value = q.title ?? "";
  field("description").value = q.description ?? "";
  field("private").checked = !!q.private;
  field("status").value = q.status ?? "Inspired";
  field("mode").value = q.automatic ? "auto" : q.progress ? "manual" : "none";
  field("completed").value = q.progress?.completed ?? 0;
  field("total").value = q.progress?.total ?? "";
  field("caption").value = q.progress?.label ?? "";
  for (const item of q.items ?? []) addItem(item);
  $("#add").onclick = addBatch;
  $("#items").onchange = updateCount;
  field("mode").onchange = updateCount;
  updateCount();
  for (const other of board.quests) {
    if (other.id === q.id) continue;
    const label = document.createElement("label");
    label.className = "check";
    const check = document.createElement("input");
    check.type = "checkbox";
    check.value = other.id;
    check.checked = q.links?.includes(other.id) ?? false;
    label.append(check, questName(other) + (other.private ? " (private)" : ""));
    $("#links").append(label);
  }
}
function readQuest(q) {
  addBatch();
  const mode = field("mode").value;
  const items = checklist();
  if (mode === "auto" && !items.length)
    throw Error("Add an item to count progress automatically.");
  return {
    id: q.id ?? crypto.randomUUID(),
    year: field("year").valueAsNumber || undefined,
    date: field("date").value || undefined,
    title: field("title").value.trim(),
    description: field("description").value.trim(),
    private: field("private").checked,
    status: field("status").value,
    category: field("category").value,
    items,
    automatic: mode === "auto",
    progress:
      mode === "none"
        ? undefined
        : {
            completed: field("completed").valueAsNumber,
            total: field("total").valueAsNumber,
            label: field("caption").value.trim(),
          },
    links: Array.from(
      document.querySelectorAll("#links input:checked"),
      (el) => el.value,
    ),
  };
}
function nextYearDraft(quest) {
  return {
    title: quest.title,
    category: quest.category,
    description: quest.description,
    year: quest.year + 1,
    status: "Inspired",
    private: true,
    items: quest.items?.map(({ name }) => ({ name, done: false })),
    automatic: quest.automatic,
    progress: quest.progress && { ...quest.progress, completed: 0 },
  };
}

function edit(kind, original, draft) {
  $("#error").textContent = "";
  $("#heading").textContent =
    (original ? "Edit " : "New ") + kind.toLowerCase();
  $("#fields").replaceChildren(
    $("#" + kind.toLowerCase()).content.cloneNode(true),
  );
  if (kind === "Checklist") {
    $("#heading").textContent = questName(original);
    for (const item of original.items) addItem(item, true);
    const count = $("#quick-count");
    const refresh = () => {
      const done = $("#items").querySelectorAll("input:checked").length;
      count.textContent = done + " of " + original.items.length + " checked";
    };
    $("#items").onchange = refresh;
    refresh();
  }
  if (kind === "Quest") {
    setupQuest(original ?? draft ?? {});
    if (original?.year && original.year < 9999) {
      const readSaved = readQuest(original);
      const start = $("#next-year");
      start.hidden = false;
      start.textContent = "Start " + (original.year + 1) + " as a private draft";
      start.onclick = () => {
        const copy = nextYearDraft(original);
        if (form.querySelector(":invalid") || $("#batch").value.trim() ||
            JSON.stringify(readQuest(original)) !== JSON.stringify(readSaved)) {
          $("#error").textContent = "Save your changes before starting another year.";
          return;
        }
        if (board.quests.some(q => q.year === copy.year && q.title === copy.title)) {
          $("#error").textContent = "This quest already exists for " + copy.year + ".";
          return;
        }
        edit("Quest", undefined, copy);
      };
    }
  }
  if (kind === "Category") field("category").value = original ?? "";
  if (kind === "Profile" && original)
    for (const key of ["name", "handle", "url"])
      field(key).value = original[key];
  dialog.showModal();
  dialog.scrollTop = 0;
  const remove = $("#delete-quest");
  if (remove && original) {
    remove.hidden = false;
    remove.onclick = () => {
      if (
        !confirm(
          `Permanently delete “${questName(original)}” and its checklist? Links to this quest will also be removed.`,
        )
      )
        return;
      persist((next) => {
        next.quests = next.quests.filter((q) => q.id !== original.id);
        for (const q of next.quests) {
          if (q.links) q.links = q.links.filter((id) => id !== original.id);
        }
      }, "Quest deleted");
    };
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    persist((next) => {
      if (kind === "Checklist") {
        const quest = next.quests.find((q) => q.id === original.id);
        Array.from($("#items").children).forEach((row, index) => {
          Object.assign(quest.items[index], itemState(row));
        });
      } else if (kind === "Category") {
        const name = field("category").value.trim();
        if (name !== original && next.categories.includes(name))
          throw Error("That category already exists.");
        if (original) {
          next.categories[next.categories.indexOf(original)] = name;
          for (const q of next.quests)
            if (q.category === original) q.category = name;
        } else next.categories.push(name);
      } else {
        const collection = kind === "Quest" ? "quests" : "profiles";
        const value =
          kind === "Quest"
            ? readQuest(original ?? {})
            : Object.fromEntries(new FormData(form));
        if (original)
          next[collection][board[collection].indexOf(original)] = value;
        else next[collection].push(value);
      }
    }, "Saved");
  };
}

async function persist(change, message) {
  const save = $("footer button");
  const remove = $("#delete-quest");
  if (save.disabled) return;
  save.disabled = true;
  if (remove) remove.disabled = true;
  dialog.oncancel = (e) => e.preventDefault();
  $("#cancel").disabled = true;
  try {
    const next = structuredClone(board);
    change(next);
    const response = await fetch("/api/editor", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-Editor": "tracker" },
      body: JSON.stringify(next),
    });
    if (!response.ok) throw Error(await response.text());
    board = await response.json();
    render();
    dialog.close();
    $("#notice").textContent =
      message + " · " + new Date().toLocaleTimeString();
  } catch (error) {
    $("#error").textContent = error.message;
  } finally {
    save.disabled = false;
    if (remove) remove.disabled = false;
    $("#cancel").disabled = false;
    dialog.oncancel = null;
  }
}
$("#cancel").onclick = () => dialog.close();
try {
  const response = await fetch("/api/editor");
  if (!response.ok) throw Error("Reload to sign in as owner.");
  board = await response.json();
  render();
  $("#notice").textContent = "Save to publish · Private quests stay hidden";
} catch (error) {
  $("#notice").textContent = error.message;
}
