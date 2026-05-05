
import React, { useEffect, useMemo, useState } from "react";

type Startup = { id: string; name: string };
type ImageAttachment = { id: string; name: string; dataUrl: string };
type Comment = { id: number; author: string; time: string; body: string };
type HubItem = {
  id: number;
  startupId: string;
  type: string;
  title: string;
  body: string[];
  author: string;
  time: string;
  status: string;
  replies: Comment[];
  images: ImageAttachment[];
};

const STORAGE_KEYS = {
  startups: "founder-hub-startups-v3",
  items: "founder-hub-items-v3",
  startup: "founder-hub-startup-v3",
  tab: "founder-hub-tab-v3",
  selected: "founder-hub-selected-v3",
};

const itemTypes = ["Update", "Action", "Decision", "Blocker", "Idea"];
const tabs = ["All", "Updates", "Actions", "Decisions", "Blockers", "Ideas"];

function nowLabel() {
  return new Date().toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function uid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "id-" + Date.now() + "-" + Math.random().toString(16).slice(2);
}

function normal(value: unknown) {
  return String(value || "").toLowerCase().trim();
}

function bodyText(item: { body: string[] | string }) {
  return Array.isArray(item.body) ? item.body.join(" ") : String(item.body || "");
}

function paragraphsFromText(value: string) {
  return String(value || "").split("\n").map((line) => line.trim()).filter(Boolean);
}

function singularTab(tab: string) {
  if (tab === "Updates") return "Update";
  if (tab === "Actions") return "Action";
  if (tab === "Decisions") return "Decision";
  if (tab === "Blockers") return "Blocker";
  if (tab === "Ideas") return "Idea";
  return "All";
}

function itemMatchesTab(item: { type: string }, activeTab: string) {
  return activeTab === "All" ? true : item.type === singularTab(activeTab);
}

function filterItems(items: HubItem[], startupId: string | null, activeTab: string, search: string) {
  if (!startupId) return [];
  return items
    .filter((item) => item.startupId === startupId)
    .filter((item) => itemMatchesTab(item, activeTab))
    .filter((item) => normal(item.type + " " + item.title + " " + bodyText(item) + " " + item.status).includes(normal(search)));
}

function createItem(options: { activeStartupId: string; selectedType: string; title: string; body: string; images: ImageAttachment[] }): HubItem {
  const paragraphs = paragraphsFromText(options.body);
  const firstLine = options.title.trim() || paragraphs[0] || "Untitled";
  return {
    id: Date.now(),
    startupId: options.activeStartupId,
    type: options.selectedType,
    title: firstLine.length > 92 ? firstLine.slice(0, 92) + "..." : firstLine,
    body: paragraphs.length ? paragraphs : ["No details."],
    author: "You",
    time: nowLabel(),
    status: options.selectedType === "Blocker" ? "Blocked" : "Open",
    replies: [],
    images: options.images,
  };
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    window.alert("Storage is full or unavailable. Try using smaller images.");
  }
}

function fileToDataUrl(file: File): Promise<ImageAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => resolve({ id: uid(), name: file.name, dataUrl: String(reader.result || "") });
    reader.readAsDataURL(file);
  });
}

async function readImageFiles(files: FileList | null): Promise<ImageAttachment[]> {
  if (!files) return [];
  const imageFiles = Array.from(files).filter((file) => file.type.startsWith("image/"));
  return Promise.all(imageFiles.map(fileToDataUrl));
}

function runSanityTests() {
  const testItems: HubItem[] = [{ id: 1, startupId: "a", type: "Idea", title: "New market", body: ["One", "Two"], author: "You", time: "Now", status: "Open", replies: [], images: [] }];
  console.assert(filterItems(testItems, "a", "Ideas", "market").length === 1, "Expected Ideas tab search to work");
  console.assert(filterItems(testItems, "a", "Notes", "market").length === 0, "Expected old Notes tab to be gone");
  console.assert(paragraphsFromText("one\n\ntwo").length === 2, "Expected paragraph splitting to preserve multi-paragraph text");
  const created = createItem({ activeStartupId: "a", selectedType: "Blocker", title: "", body: "Need login\nSecond paragraph", images: [{ id: "img", name: "test.png", dataUrl: "data:image/png;base64,test" }] });
  console.assert(created.status === "Blocked", "Expected blocker status");
  console.assert(created.body.length === 2, "Expected paragraphs saved");
  console.assert(created.images.length === 1, "Expected image saved");
}
runSanityTests();

function TypeBadge({ type }: { type: string }) {
  const colorMap: Record<string, { background: string; color: string }> = {
    Update: { background: "#eef4ff", color: "#155eef" },
    Action: { background: "#f0fdf4", color: "#15803d" },
    Decision: { background: "#f5f3ff", color: "#6d28d9" },
    Blocker: { background: "#fef2f2", color: "#b91c1c" },
    Idea: { background: "#fff7ed", color: "#c2410c" },
  };
  const style = colorMap[type] || colorMap.Idea;
  return <span style={{ display: "inline-flex", width: "fit-content", borderRadius: 999, padding: "5px 10px", background: style.background, color: style.color, fontSize: 11, fontWeight: 800, letterSpacing: 0.9, textTransform: "uppercase" }}>{type}</span>;
}

function StartupSwitcher(props: { startups: Startup[]; activeStartupId: string | null; onChange: (id: string) => void; onAdd: () => void }) {
  return (
    <div role="tablist" aria-label="Companies" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: 6, borderRadius: 999, background: "#f8fafc", border: "1px solid #e2e8f0", boxShadow: "0 8px 28px rgba(15,23,42,.05)", maxWidth: "100%", overflowX: "auto" }}>
      {props.startups.map((startup) => {
        const active = props.activeStartupId === startup.id;
        return (
          <button key={startup.id} onClick={() => props.onChange(startup.id)} style={{ border: 0, background: active ? "#fff" : "transparent", color: active ? "#0f172a" : "#64748b", borderRadius: 999, padding: "10px 16px", fontSize: 14, fontWeight: active ? 760 : 650, cursor: "pointer", boxShadow: active ? "0 6px 18px rgba(15,23,42,.08)" : "none", transition: "all 160ms ease", whiteSpace: "nowrap" }}>
            {startup.name}
          </button>
        );
      })}
      <button onClick={props.onAdd} aria-label="Add startup" style={{ border: "1px solid #e2e8f0", background: "#fff", color: "#475569", borderRadius: 999, width: 36, height: 36, cursor: "pointer", fontSize: 18, flex: "0 0 auto" }}>+</button>
    </div>
  );
}

function ImageGrid({ images, onRemove }: { images: ImageAttachment[]; onRemove?: (id: string) => void }) {
  if (!images.length) return null;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 12 }}>
      {images.map((image) => (
        <div key={image.id} style={{ position: "relative", border: "1px solid #e2e8f0", borderRadius: 16, overflow: "hidden", background: "#f8fafc" }}>
          <img src={image.dataUrl} alt={image.name} style={{ width: "100%", height: 140, objectFit: "cover", display: "block" }} />
          {onRemove ? <button onClick={() => onRemove(image.id)} style={{ position: "absolute", top: 8, right: 8, width: 28, height: 28, borderRadius: 999, border: "1px solid rgba(15,23,42,.12)", background: "rgba(255,255,255,.92)", color: "#0f172a", cursor: "pointer", fontWeight: 800 }}>×</button> : null}
        </div>
      ))}
    </div>
  );
}

function ItemCard(props: { item: HubItem; active: boolean; onClick: () => void; onDelete: () => void }) {
  const item = props.item;
  const replyCount = item.replies.length;
  const replyLabel = replyCount === 0 ? "No comments" : replyCount === 1 ? "1 comment" : `${replyCount} comments`;
  const imageLabel = item.images?.length ? ` · ${item.images.length} image${item.images.length === 1 ? "" : "s"}` : "";
  return (
    <button onClick={props.onClick} style={{ width: "100%", textAlign: "left", padding: 20, borderRadius: 18, border: props.active ? "1px solid #cbd5e1" : "1px solid #edf0f5", background: props.active ? "#fbfdff" : "white", cursor: "pointer", boxShadow: props.active ? "0 14px 34px rgba(15,23,42,.06)" : "0 1px 0 rgba(15,23,42,.02)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "start" }}>
        <TypeBadge type={item.type} />
        <span onClick={(event) => { event.stopPropagation(); props.onDelete(); }} role="button" title="Delete item" style={{ color: "#94a3b8", border: "1px solid #edf0f5", borderRadius: 999, width: 28, height: 28, display: "inline-flex", justifyContent: "center", alignItems: "center", fontSize: 16 }}>×</span>
      </div>
      <h3 style={{ margin: "14px 0 9px", fontSize: 16, lineHeight: 1.35, letterSpacing: -0.2 }}>{item.title}</h3>
      <p style={{ margin: 0, color: "#64748b", fontSize: 14, lineHeight: 1.55, maxHeight: 44, overflow: "hidden" }}>{bodyText(item)}</p>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16, color: "#64748b", fontSize: 13 }}>
        <span>{item.time}</span><span>{replyLabel}{imageLabel}</span>
      </div>
    </button>
  );
}

function EmptyDetail({ hasStartup }: { hasStartup: boolean }) {
  return <div style={{ height: "100%", minHeight: 560, display: "flex", alignItems: "center", justifyContent: "center", color: "#64748b", fontSize: 16, textAlign: "center", padding: 32 }}>{hasStartup ? "Select an item to view details." : "Create your first startup to begin."}</div>;
}

export default function FounderHub() {
  const [startups, setStartups] = useState<Startup[]>([]);
  const [activeStartupId, setActiveStartupId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("All");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<HubItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const [composerType, setComposerType] = useState("Update");
  const [composerTitle, setComposerTitle] = useState("");
  const [composerBody, setComposerBody] = useState("");
  const [composerImages, setComposerImages] = useState<ImageAttachment[]>([]);

  const [reply, setReply] = useState("");
  const [editingItem, setEditingItem] = useState(false);
  const [editType, setEditType] = useState("Update");
  const [editBody, setEditBody] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editImages, setEditImages] = useState<ImageAttachment[]>([]);

  useEffect(() => {
    const storedStartups = safeRead<Startup[]>(STORAGE_KEYS.startups, []);
    const storedItems = safeRead<HubItem[]>(STORAGE_KEYS.items, []);
    setStartups(Array.isArray(storedStartups) ? storedStartups : []);
    setItems(Array.isArray(storedItems) ? storedItems.map((item) => ({ ...item, images: item.images || [] })) : []);
    setActiveStartupId(safeRead<string | null>(STORAGE_KEYS.startup, null));
    const storedTab = safeRead<string>(STORAGE_KEYS.tab, "All");
    setActiveTab(storedTab === "Notes" ? "Ideas" : storedTab || "All");
    setSelectedId(safeRead<number | null>(STORAGE_KEYS.selected, null));
  }, []);

  useEffect(() => safeWrite(STORAGE_KEYS.startups, startups), [startups]);
  useEffect(() => safeWrite(STORAGE_KEYS.items, items), [items]);
  useEffect(() => safeWrite(STORAGE_KEYS.startup, activeStartupId), [activeStartupId]);
  useEffect(() => safeWrite(STORAGE_KEYS.tab, activeTab), [activeTab]);
  useEffect(() => safeWrite(STORAGE_KEYS.selected, selectedId), [selectedId]);

  useEffect(() => {
    if (activeStartupId && !startups.find((s) => s.id === activeStartupId)) {
      setActiveStartupId(startups[0]?.id || null);
      setSelectedId(null);
    }
  }, [startups, activeStartupId]);

  const activeStartup = startups.find((startup) => startup.id === activeStartupId) || null;
  const filteredItems = useMemo(() => filterItems(items, activeStartupId, activeTab, search), [items, activeStartupId, activeTab, search]);
  const selectedItem = items.find((item) => item.id === selectedId) || null;
  const counts = useMemo(() => tabs.reduce((acc: Record<string, number>, tab) => { acc[tab] = filterItems(items, activeStartupId, tab, "").length; return acc; }, {}), [items, activeStartupId]);

  function addStartup() {
    const name = window.prompt("Startup name");
    if (!name?.trim()) return;
    const startup = { id: uid(), name: name.trim() };
    setStartups((current) => current.concat(startup));
    setActiveStartupId(startup.id);
    setActiveTab("All");
    setSearch("");
    setSelectedId(null);
  }

  function renameStartup() {
    if (!activeStartup) return;
    const name = window.prompt("Rename startup", activeStartup.name);
    if (!name?.trim()) return;
    setStartups((current) => current.map((startup) => startup.id === activeStartup.id ? { ...startup, name: name.trim() } : startup));
  }

  function deleteStartup() {
    if (!activeStartup) return;
    if (!window.confirm(`Delete "${activeStartup.name}" and all its items? This cannot be undone.`)) return;
    setItems((current) => current.filter((item) => item.startupId !== activeStartup.id));
    setStartups((current) => current.filter((startup) => startup.id !== activeStartup.id));
    setSelectedId(null);
  }

  function changeStartup(startupId: string) {
    setActiveStartupId(startupId);
    setActiveTab("All");
    setSearch("");
    setSelectedId(null);
    setEditingItem(false);
  }

  async function addComposerImages(files: FileList | null) {
    const images = await readImageFiles(files);
    setComposerImages((current) => current.concat(images));
  }

  function submitComposer() {
    if ((!composerBody.trim() && !composerTitle.trim() && composerImages.length === 0) || !activeStartupId) return;
    const nextItem = createItem({ activeStartupId, selectedType: composerType, title: composerTitle, body: composerBody, images: composerImages });
    setItems((current) => [nextItem].concat(current));
    setSelectedId(nextItem.id);
    setComposerTitle("");
    setComposerBody("");
    setComposerType("Update");
    setComposerImages([]);
  }

  function deleteItem(itemId: number) {
    if (!window.confirm("Delete this item?")) return;
    setItems((current) => current.filter((item) => item.id !== itemId));
    if (selectedId === itemId) setSelectedId(null);
  }

  function startEditingItem() {
    if (!selectedItem) return;
    setEditingItem(true);
    setEditType(selectedItem.type);
    setEditTitle(selectedItem.title);
    setEditBody(selectedItem.body.join("\n\n"));
    setEditImages(selectedItem.images || []);
  }

  async function addEditImages(files: FileList | null) {
    const images = await readImageFiles(files);
    setEditImages((current) => current.concat(images));
  }

  function saveItemEdit() {
    if (!selectedItem) return;
    const nextBody = paragraphsFromText(editBody);
    const nextTitle = editTitle.trim() || nextBody[0] || "Untitled";
    setItems((current) => current.map((item) => item.id === selectedItem.id ? { ...item, type: editType, title: nextTitle, body: nextBody.length ? nextBody : ["No details."], images: editImages, status: editType === "Blocker" ? "Blocked" : item.status === "Blocked" ? "Open" : item.status, time: nowLabel() } : item));
    setEditingItem(false);
  }

  function submitReply() {
    if (!selectedItem || !reply.trim()) return;
    const newComment = { id: Date.now(), author: "Comment", time: nowLabel(), body: reply.trim() };
    setItems((current) => current.map((item) => item.id === selectedItem.id ? { ...item, replies: item.replies.concat(newComment) } : item));
    setReply("");
  }

  function deleteComment(commentId: number) {
    if (!selectedItem) return;
    setItems((current) => current.map((item) => item.id === selectedItem.id ? { ...item, replies: item.replies.filter((comment) => comment.id !== commentId) } : item));
  }

  function clearEverything() {
    if (!window.confirm("Delete all startups, items and comments? This cannot be undone.")) return;
    setStartups([]); setItems([]); setActiveStartupId(null); setSelectedId(null); setActiveTab("All"); setSearch(""); setComposerTitle(""); setComposerBody(""); setComposerImages([]); setReply("");
    Object.values(STORAGE_KEYS).forEach((key) => window.localStorage.removeItem(key));
  }

  const styles = {
    page: { minHeight: "100vh", background: "#ffffff", color: "#0f172a", fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" },
    topbar: { minHeight: 76, borderBottom: "1px solid #edf0f5", display: "grid", gridTemplateColumns: "minmax(220px, 1fr) auto", alignItems: "center", padding: "14px 28px", background: "rgba(255,255,255,.92)", position: "sticky" as const, top: 0, zIndex: 10, backdropFilter: "blur(14px)", gap: 12 },
    layout: { display: "grid", gridTemplateColumns: "minmax(390px, 660px) minmax(0, 1fr)", minHeight: "calc(100vh - 76px)" },
    left: { borderRight: "1px solid #edf0f5", display: "grid", gridTemplateRows: "auto auto 1fr auto", minHeight: "calc(100vh - 76px)" },
    detail: { minHeight: "calc(100vh - 76px)", background: "#fff" },
    input: { width: "100%", border: "1px solid #e7ebf1", background: "#fbfcfe", borderRadius: 13, padding: "13px 15px", fontSize: 15, outline: "none", color: "#0f172a" },
    smallButton: { border: "1px solid #e2e8f0", background: "#fff", color: "#475569", borderRadius: 999, padding: "9px 13px", cursor: "pointer", fontSize: 13, fontWeight: 750 },
    dangerButton: { border: "1px solid #fee2e2", background: "#fff", color: "#b91c1c", borderRadius: 999, padding: "9px 13px", cursor: "pointer", fontSize: 13, fontWeight: 750 },
  };

  return (
    <div style={styles.page}>
      <style>{`*{box-sizing:border-box}button,input,textarea,select{font-family:inherit}button{-webkit-tap-highlight-color:transparent}button:hover{transform:translateY(-1px)}.composer::placeholder,.search::placeholder{color:#a8b3c4}@media(max-width:980px){.topbar{grid-template-columns:1fr!important;height:auto!important;padding:16px 18px!important}.top-actions{justify-content:flex-start!important}.layout{grid-template-columns:1fr!important}.detail-pane{min-height:560px!important;border-top:1px solid #edf0f5}}`}</style>

      <header className="topbar" style={styles.topbar}>
        <h1 style={{ margin: 0, fontSize: 20, letterSpacing: -0.35, fontWeight: 800 }}>Founder Hub</h1>
        <div className="top-actions" style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 12, flexWrap: "wrap" }}>
          <StartupSwitcher startups={startups} activeStartupId={activeStartupId} onChange={changeStartup} onAdd={addStartup} />
          {activeStartup ? <><button onClick={renameStartup} style={styles.smallButton}>Rename</button><button onClick={deleteStartup} style={styles.dangerButton}>Delete startup</button></> : null}
          <button onClick={clearEverything} style={styles.dangerButton}>Reset</button>
        </div>
      </header>

      <main className="layout" style={styles.layout}>
        <section style={styles.left}>
          <div style={{ padding: "16px 28px 18px", borderBottom: "1px solid #f1f4f8" }}>
            <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
              {tabs.map((tab) => {
                const active = activeTab === tab;
                return <button key={tab} onClick={() => { setActiveTab(tab); setSelectedId(null); setEditingItem(false); }} style={{ border: 0, background: active ? "#020617" : "transparent", color: active ? "#fff" : "#64748b", borderRadius: 999, padding: active ? "9px 15px" : "9px 5px", fontSize: 14, fontWeight: 760, cursor: "pointer" }}>{tab}{counts[tab] > 0 && tab !== "All" ? <span style={{ marginLeft: 6, opacity: .55 }}>{counts[tab]}</span> : null}</button>;
              })}
            </div>
            <div style={{ marginTop: 14, display: "flex", justifyContent: "space-between", alignItems: "center", color: "#64748b", fontSize: 14 }}>
              <span>{activeStartup ? activeStartup.name : "No startup yet"}</span><span>Saved locally</span>
            </div>
          </div>

          <div style={{ padding: "12px 28px 14px", borderBottom: "1px solid #f1f4f8" }}>
            <input className="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search items..." style={styles.input} disabled={!activeStartup} />
          </div>

          <div style={{ overflowY: "auto", padding: "20px 28px", display: "flex", flexDirection: "column", gap: 14 }}>
            {!activeStartup ? (
              <div style={{ border: "1px dashed #dbe2ea", borderRadius: 18, padding: 22, color: "#64748b", fontSize: 14, lineHeight: 1.6 }}>Start from zero: create your first startup using the <strong>+</strong> button in the top switcher.</div>
            ) : filteredItems.length ? (
              filteredItems.map((item) => <ItemCard key={item.id} item={item} active={selectedId === item.id} onClick={() => { setSelectedId(item.id); setEditingItem(false); }} onDelete={() => deleteItem(item.id)} />)
            ) : (
              <div style={{ border: "1px dashed #dbe2ea", borderRadius: 18, padding: 22, color: "#64748b", fontSize: 14, lineHeight: 1.6 }}>No items here yet. Choose a type below and start writing.</div>
            )}
          </div>

          <div style={{ borderTop: "1px solid #edf0f5", padding: "16px 20px 18px", background: "rgba(255,255,255,.98)", opacity: activeStartup ? 1 : .5 }}>
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <select value={composerType} onChange={(event) => setComposerType(event.target.value)} disabled={!activeStartup} style={{ border: "1px solid #e2e8f0", background: "white", borderRadius: 999, padding: "10px 14px", color: "#0f172a", fontWeight: 750, outline: 0 }}>
                  {itemTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
                <label style={{ border: "1px solid #e2e8f0", background: "white", borderRadius: 999, padding: "10px 14px", color: "#475569", fontWeight: 750, fontSize: 13, cursor: activeStartup ? "pointer" : "default" }}>
                  Add image<input type="file" accept="image/*" multiple disabled={!activeStartup} onChange={(event) => { addComposerImages(event.target.files); event.target.value = ""; }} style={{ display: "none" }} />
                </label>
                <span style={{ color: "#94a3b8", fontSize: 13 }}>Enter creates a paragraph. Press Save to publish.</span>
              </div>
              <input value={composerTitle} onChange={(event) => setComposerTitle(event.target.value)} placeholder={activeStartup ? "Optional title" : "Create a startup first"} disabled={!activeStartup} style={styles.input} />
              <textarea id="composer" className="composer" value={composerBody} onChange={(event) => setComposerBody(event.target.value)} placeholder={activeStartup ? "Write as much detail as needed..." : "Create a startup first"} rows={7} disabled={!activeStartup} style={{ width: "100%", minHeight: 170, maxHeight: 420, resize: "vertical", border: "1px solid #e7ebf1", background: "#fbfcfe", borderRadius: 18, outline: 0, fontSize: 15, lineHeight: 1.65, color: "#0f172a", padding: 16 }} />
              <ImageGrid images={composerImages} onRemove={(id) => setComposerImages((current) => current.filter((image) => image.id !== id))} />
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                <span style={{ color: "#94a3b8", fontSize: 13 }}>Images are saved locally in this browser.</span>
                <button onClick={submitComposer} disabled={!activeStartup || (!composerBody.trim() && !composerTitle.trim() && composerImages.length === 0)} style={{ border: 0, background: activeStartup && (composerBody.trim() || composerTitle.trim() || composerImages.length) ? "#2563eb" : "#eef2f7", color: activeStartup && (composerBody.trim() || composerTitle.trim() || composerImages.length) ? "white" : "#94a3b8", minWidth: 88, height: 42, borderRadius: 999, cursor: activeStartup && (composerBody.trim() || composerTitle.trim() || composerImages.length) ? "pointer" : "default", fontSize: 14, fontWeight: 800 }}>Save</button>
              </div>
            </div>
          </div>
        </section>

        <section className="detail-pane" style={styles.detail}>
          {selectedItem ? (
            <div style={{ maxWidth: 920, margin: "0 auto", padding: "64px 48px" }}>
              {!editingItem ? (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
                    <div style={{ display: "grid", gap: 14 }}>
                      <TypeBadge type={selectedItem.type} />
                      <h2 style={{ margin: 0, fontSize: 38, lineHeight: 1.08, letterSpacing: -1.2 }}>{selectedItem.title}</h2>
                      <div style={{ display: "flex", gap: 14, color: "#64748b", fontSize: 14, flexWrap: "wrap" }}><span>{selectedItem.author}</span><span>·</span><span>{selectedItem.time}</span><span>·</span><span>{selectedItem.status}</span></div>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button onClick={() => { if (!selectedItem) return; setEditingItem(true); setEditType(selectedItem.type); setEditTitle(selectedItem.title); setEditBody(selectedItem.body.join("\n\n")); setEditImages(selectedItem.images || []); }} style={styles.smallButton}>Edit</button><button onClick={() => deleteItem(selectedItem.id)} style={styles.dangerButton}>Delete</button></div>
                  </div>
                  <article style={{ marginTop: 38, color: "#334155", fontSize: 17, lineHeight: 1.85 }}>{selectedItem.body.map((paragraph, index) => <p key={index} style={{ margin: index === 0 ? "0 0 18px" : "18px 0 0" }}>{paragraph}</p>)}</article>
                  <div style={{ marginTop: selectedItem.images?.length ? 30 : 0 }}><ImageGrid images={selectedItem.images || []} /></div>
                </>
              ) : (
                <div style={{ display: "grid", gap: 14 }}>
                  <select value={editType} onChange={(event) => setEditType(event.target.value)} style={{ ...styles.input, maxWidth: 220, fontWeight: 800 }}>{itemTypes.map((type) => <option key={type} value={type}>{type}</option>)}</select>
                  <input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} style={{ ...styles.input, fontSize: 24, fontWeight: 800 }} placeholder="Title" />
                  <textarea value={editBody} onChange={(event) => setEditBody(event.target.value)} style={{ ...styles.input, minHeight: 320, resize: "vertical", lineHeight: 1.7 }} placeholder="Details" />
                  <label style={{ border: "1px solid #e2e8f0", background: "white", borderRadius: 999, padding: "10px 14px", color: "#475569", fontWeight: 750, fontSize: 13, cursor: "pointer", width: "fit-content" }}>Add image<input type="file" accept="image/*" multiple onChange={(event) => { addEditImages(event.target.files); event.target.value = ""; }} style={{ display: "none" }} /></label>
                  <ImageGrid images={editImages} onRemove={(id) => setEditImages((current) => current.filter((image) => image.id !== id))} />
                  <div style={{ display: "flex", gap: 8 }}><button onClick={saveItemEdit} style={{ ...styles.smallButton, background: "#020617", color: "white", borderColor: "#020617" }}>Save</button><button onClick={() => setEditingItem(false)} style={styles.smallButton}>Cancel</button></div>
                </div>
              )}

              <div style={{ height: 1, background: "#edf0f5", margin: "42px 0 28px" }} />
              <div>
                <h3 style={{ margin: "0 0 18px", fontSize: 18, letterSpacing: -0.3 }}>Discussion</h3>
                <div style={{ display: "grid", gap: 12 }}>
                  {selectedItem.replies.length ? selectedItem.replies.map((replyItem) => (
                    <div key={replyItem.id} style={{ border: "1px solid #edf0f5", background: "#fbfcfe", borderRadius: 18, padding: 18 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 8, color: "#64748b", fontSize: 13 }}><strong style={{ color: "#0f172a" }}>{replyItem.author}</strong><div style={{ display: "flex", gap: 10 }}><span>{replyItem.time}</span><button onClick={() => deleteComment(replyItem.id)} style={{ border: 0, background: "transparent", color: "#b91c1c", cursor: "pointer", fontSize: 13 }}>Delete</button></div></div>
                      <p style={{ margin: 0, color: "#334155", lineHeight: 1.7, fontSize: 15 }}>{replyItem.body}</p>
                    </div>
                  )) : <div style={{ border: "1px dashed #dbe2ea", borderRadius: 18, padding: 18, color: "#64748b", fontSize: 14, lineHeight: 1.6 }}>No comments yet.</div>}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 10, marginTop: 16 }}>
                  <input value={reply} onChange={(event) => setReply(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") submitReply(); }} placeholder="Add a comment..." style={styles.input} />
                  <button onClick={submitReply} style={{ border: 0, background: reply.trim() ? "#020617" : "#eef2f7", color: reply.trim() ? "white" : "#94a3b8", borderRadius: 14, padding: "0 18px", fontWeight: 800, cursor: reply.trim() ? "pointer" : "default" }}>Send</button>
                </div>
              </div>
            </div>
          ) : <EmptyDetail hasStartup={Boolean(activeStartup)} />}
        </section>
      </main>
    </div>
  );
}
