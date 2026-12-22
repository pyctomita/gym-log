// 記録ファイルの読み書き(ブラウザとNodeの両方で使う)
(function (root) {
  const HEADER = [
    "---",
    "author: gym-log",
    "type: lifelog",
    "---",
    "# ジム記録",
    "",
    "自作のジム記録アプリが自動で書き込みます。手で直してもかまいません。",
    "",
    "| 日付 | 時刻 | 種目 | 重量kg | 回数 |",
    "| --- | --- | --- | ---: | ---: |",
  ].join("\n") + "\n";

  function rowText(s) {
    const clean = (v) => String(v).replace(/\|/g, "/").trim();
    return `| [[${s.date}]] | ${s.time} | ${clean(s.ex)} | ${s.w} | ${s.r} |`;
  }

  function parse(md) {
    const out = [];
    for (const line of (md || "").split(/\r?\n/)) {
      const m = line.match(/^\|\s*\[\[(\d{4}-\d{2}-\d{2})\]\]\s*\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|\s*$/);
      if (!m) continue;
      out.push({ date: m[1], time: m[2].trim(), ex: m[3].trim(), w: Number(m[4]), r: Number(m[5]) });
    }
    return out;
  }

  // ops: {type:"add", set} / {type:"del", set}
  function apply(md, ops) {
    let text = md && md.trim() ? md.replace(/\r\n/g, "\n") : HEADER;
    if (!text.endsWith("\n")) text += "\n";
    for (const op of ops) {
      const row = rowText(op.set);
      if (op.type === "add") {
        text += row + "\n";
      } else if (op.type === "del") {
        const lines = text.split("\n");
        for (let i = lines.length - 1; i >= 0; i--) {
          if (lines[i].trim() === row) { lines.splice(i, 1); break; }
        }
        text = lines.join("\n");
      }
    }
    return text;
  }

  // 種目ごとに、指定日より前の最後の日のセットを返す
  function lastSession(sets, ex, beforeDate) {
    const past = sets.filter((s) => s.ex === ex && s.date < beforeDate);
    if (!past.length) return null;
    const d = past.map((s) => s.date).sort().pop();
    return { date: d, sets: past.filter((s) => s.date === d) };
  }

  const api = { HEADER, rowText, parse, apply, lastSession };
  if (typeof module !== "undefined") module.exports = api; else root.GymCore = api;
})(this);
