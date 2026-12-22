(() => {
  const C = window.GymCore;
  const $ = (id) => document.getElementById(id);
  const DEFAULT_EX = ["ベンチプレス", "スクワット", "デッドリフト", "ラットプルダウン", "ショルダープレス", "レッグプレス"];
  const store = {
    get(k, d) { try { const v = localStorage.getItem("gym." + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { localStorage.setItem("gym." + k, JSON.stringify(v)); },
  };
  let cfg = store.get("cfg", { token: "", repo: "", path: "07_dashboards/ジム記録.md", step: 2.5, ex: DEFAULT_EX });
  let cached = store.get("md", "");     // 最後にGitHubから取った内容
  let queue = store.get("queue", []);   // まだ送っていない追加・削除
  let current = store.get("current", cfg.ex[0]);
  let syncing = false;

  const pad = (n) => String(n).padStart(2, "0");
  const nowDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const allSets = () => C.parse(C.apply(cached, queue));
  const fmt = (s) => `${s.w}kg × ${s.r}回`;

  function status(text, cls) { const el = $("sync"); el.textContent = text; el.className = "pill " + (cls || ""); }
  function showStatus() {
    if (!cfg.token || !cfg.repo) return status("設定が必要", "err");
    if (queue.length) return status(`未送信 ${queue.length}件`, "wait");
    status("保存済み", "ok");
  }

  function render() {
    const today = nowDate();
    $("today").textContent = `ジム記録 ${today.slice(5).replace("-", "/")}`;
    const sets = allSets();
    if (!cfg.ex.includes(current)) current = cfg.ex[0];

    const chips = $("chips"); chips.innerHTML = "";
    for (const ex of cfg.ex) {
      const n = sets.filter((s) => s.ex === ex && s.date === today).length;
      const b = document.createElement("button");
      b.className = "chip" + (ex === current ? " on" : "");
      b.textContent = n ? `${ex} ${n}` : ex;
      b.onclick = () => { current = ex; store.set("current", ex); fillInputs(); render(); };
      chips.appendChild(b);
    }
    const addEx = document.createElement("button");
    addEx.textContent = "＋種目";
    addEx.onclick = () => {
      const name = (prompt("追加する種目") || "").replace(/\|/g, "/").trim();
      if (name && !cfg.ex.includes(name)) { cfg.ex.push(name); store.set("cfg", cfg); }
      if (name) { current = name; store.set("current", name); }
      render();
    };
    chips.appendChild(addEx);

    const last = C.lastSession(sets, current, today);
    $("lastLabel").textContent = last ? `前回 ${last.date.slice(5).replace("-", "/")}` : "前回";
    $("last").textContent = last ? last.sets.map(fmt).join("、") : "まだ記録がありません";
    $("last").className = last ? "" : "empty";

    const list = $("todayList"); list.innerHTML = "";
    const todays = sets.filter((s) => s.date === today);
    if (!todays.length) list.innerHTML = '<li class="empty">まだありません</li>';
    for (const s of todays) {
      const li = document.createElement("li");
      const span = document.createElement("span");
      span.textContent = `${s.time}  ${s.ex}  ${fmt(s)}`;
      const del = document.createElement("button");
      del.textContent = "×";
      del.onclick = () => {
        if (!confirm(`${s.ex} ${fmt(s)} を消しますか？`)) return;
        queue.push({ type: "del", set: s }); store.set("queue", queue); render(); sync();
      };
      li.append(span, del); list.appendChild(li);
    }
    showStatus();
  }

  // 入力欄の初期値: 今日の最後のセット → 前回の1セット目 → 空
  function fillInputs() {
    const today = nowDate();
    const sets = allSets().filter((s) => s.ex === current);
    const t = sets.filter((s) => s.date === today).pop();
    const last = C.lastSession(sets, current, today);
    const base = t || (last && last.sets[0]);
    $("w").value = base ? base.w : "";
    $("r").value = base ? base.r : "";
  }

  document.querySelectorAll("[data-step]").forEach((b) => {
    b.onclick = () => {
      const [k, dir] = b.dataset.step.split(":");
      const el = $(k);
      const step = k === "w" ? Number(cfg.step) || 2.5 : 1;
      const v = Math.max(0, (Number(el.value) || 0) + step * Number(dir));
      el.value = Math.round(v * 100) / 100;
    };
  });

  $("add").onclick = () => {
    const w = Number($("w").value), r = Number($("r").value);
    if (!(w >= 0) || $("w").value === "" || !(r > 0)) { alert("重量と回数を入れてください"); return; }
    queue.push({ type: "add", set: { date: nowDate(), time: nowTime(), ex: current, w, r: Math.round(r) } });
    store.set("queue", queue);
    if (navigator.vibrate) navigator.vibrate(30);
    render(); sync();
  };

  // ---- GitHub ----
  const b64enc = (str) => { const by = new TextEncoder().encode(str); let s = ""; for (let i = 0; i < by.length; i += 0x8000) s += String.fromCharCode.apply(null, by.subarray(i, i + 0x8000)); return btoa(s); };
  const b64dec = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
  const API = store.get("api", "https://api.github.com"); // テスト時だけ差し替える
  const url = () => `${API}/repos/${cfg.repo.trim()}/contents/${cfg.path.split("/").map(encodeURIComponent).join("/")}`;
  const headers = () => ({ Authorization: `Bearer ${cfg.token.trim()}`, Accept: "application/vnd.github+json" });

  async function getFile() {
    const res = await fetch(url() + "?ref=main&t=" + Date.now(), { headers: headers(), cache: "no-store" });
    if (res.status === 404) return { md: "", sha: null };
    if (!res.ok) throw new Error(`読み込み失敗 ${res.status}`);
    const j = await res.json();
    return { md: b64dec(j.content), sha: j.sha };
  }

  async function sync() {
    if (syncing || !cfg.token || !cfg.repo) { showStatus(); return; }
    syncing = true; status("送信中…");
    try {
      for (let attempt = 0; ; attempt++) {
        const { md, sha } = await getFile();
        const n = queue.length;
        if (!n) { cached = md; break; }
        const next = C.apply(md, queue.slice(0, n));
        const body = { message: `ジム記録を更新(${n}件)`, content: b64enc(next), branch: "main" };
        if (sha) body.sha = sha;
        const res = await fetch(url(), { method: "PUT", headers: { ...headers(), "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (res.ok) { cached = next; queue = queue.slice(n); break; }
        if ((res.status === 409 || res.status === 422) && attempt < 3) continue; // 同時に更新された → 取り直す
        throw new Error(`保存失敗 ${res.status}`);
      }
      store.set("md", cached); store.set("queue", queue);
      render();
      if (queue.length) { syncing = false; return sync(); }
    } catch (e) {
      status(navigator.onLine ? String(e.message || e) : `未送信 ${queue.length}件`, navigator.onLine ? "err" : "wait");
    } finally { syncing = false; }
  }

  // ---- 設定 ----
  $("openSettings").onclick = () => {
    $("sToken").value = cfg.token; $("sRepo").value = cfg.repo; $("sPath").value = cfg.path;
    $("sStep").value = cfg.step; $("sEx").value = cfg.ex.join("\n");
    $("settings").showModal();
  };
  $("saveSettings").onclick = () => {
    const ex = $("sEx").value.split("\n").map((s) => s.replace(/\|/g, "/").trim()).filter(Boolean);
    const changed = cfg.repo !== $("sRepo").value.trim() || cfg.path !== $("sPath").value.trim();
    cfg = { token: $("sToken").value.trim(), repo: $("sRepo").value.trim(), path: $("sPath").value.trim() || "07_dashboards/ジム記録.md",
            step: Number($("sStep").value) || 2.5, ex: ex.length ? [...new Set(ex)] : DEFAULT_EX };
    store.set("cfg", cfg);
    if (changed) { cached = ""; store.set("md", ""); }
    render(); sync();
  };

  window.addEventListener("online", sync);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { render(); sync(); } });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");

  fillInputs(); render(); sync();
  if (!cfg.token || !cfg.repo) $("openSettings").click();
})();
