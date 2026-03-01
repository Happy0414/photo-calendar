import React, { useEffect, useMemo, useState } from "react";

type DayPhoto = {
  date: string; // YYYY-MM-DD
  dataUrl: string;
  title: string;
  memo: string;
  updatedAt: number;
};

type Store = {
  photosByDate: Record<string, DayPhoto>;
};

const STORAGE_KEY = "album_calendar_v1";

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function toYmd(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function startOfMonth(year: number, monthIndex0: number) {
  return new Date(year, monthIndex0, 1);
}

function daysInMonth(year: number, monthIndex0: number) {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

/**
 * 月カレンダー用の42セル(6週 x 7日)を生成
 * - 先頭は「その月の1日」が属する週の日曜日から
 */
function buildMonthGrid(year: number, monthIndex0: number) {
  const first = startOfMonth(year, monthIndex0);
  const firstDow = first.getDay(); // 0=Sun
  const start = new Date(year, monthIndex0, 1 - firstDow);

  const cells: { date: Date; inMonth: boolean; ymd: string }[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const inMonth = d.getMonth() === monthIndex0;
    cells.push({ date: d, inMonth, ymd: toYmd(d) });
  }
  return cells;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function uid() {
  return `${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

export default function App() {
  // 表示中の年月（monthは0始まり）
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  // 選択中の日付（モーダル表示用）
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // 写真データ
  const [store, setStore] = useState<Store>({ photosByDate: {} });

  // 入力の下書き（モーダル内）
  const [draftTitle, setDraftTitle] = useState("");
  const [draftMemo, setDraftMemo] = useState("");

  // 初回：localStorageから読み込み
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Store;
      if (parsed && typeof parsed === "object" && parsed.photosByDate) {
        setStore(parsed);
      }
    } catch {
      // 破損してたら無視
    }
  }, []);

  // 変更：localStorageへ保存
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // 容量超過など
    }
  }, [store]);

  const grid = useMemo(
    () => buildMonthGrid(cursor.year, cursor.month),
    [cursor.year, cursor.month]
  );

  const monthLabel = useMemo(() => {
    return `${cursor.year}年 ${cursor.month + 1}月`;
  }, [cursor.year, cursor.month]);

  const selectedPhoto = selectedDate ? store.photosByDate[selectedDate] : undefined;

  // 日付を選んだら、既存の値を下書きに反映
  useEffect(() => {
    if (!selectedDate) return;
    const p = store.photosByDate[selectedDate];
    setDraftTitle(p?.title ?? "");
    setDraftMemo(p?.memo ?? "");
  }, [selectedDate, store.photosByDate]);

  const goPrevMonth = () => {
    setCursor((c) => {
      const m = c.month - 1;
      if (m >= 0) return { ...c, month: m };
      return { year: c.year - 1, month: 11 };
    });
  };

  const goNextMonth = () => {
    setCursor((c) => {
      const m = c.month + 1;
      if (m <= 11) return { ...c, month: m };
      return { year: c.year + 1, month: 0 };
    });
  };

  const goToday = () => {
    const now = new Date();
    setCursor({ year: now.getFullYear(), month: now.getMonth() });
  };

  const onPickImage = async (dateYmd: string, file: File) => {
    const dataUrl = await fileToDataUrl(file);
    setStore((prev) => ({
      photosByDate: {
        ...prev.photosByDate,
        [dateYmd]: {
          date: dateYmd,
          dataUrl,
          title: prev.photosByDate[dateYmd]?.title ?? "",
          memo: prev.photosByDate[dateYmd]?.memo ?? "",
          updatedAt: Date.now(),
        },
      },
    }));
  };

  const saveText = () => {
    if (!selectedDate) return;
    const existing = store.photosByDate[selectedDate];
    // 画像が未設定ならテキストだけ保存はしない（好みで変更OK）
    if (!existing?.dataUrl) return;

    setStore((prev) => ({
      photosByDate: {
        ...prev.photosByDate,
        [selectedDate]: {
          ...prev.photosByDate[selectedDate],
          title: draftTitle,
          memo: draftMemo,
          updatedAt: Date.now(),
        },
      },
    }));
  };

  const removePhoto = () => {
    if (!selectedDate) return;
    setStore((prev) => {
      const next = { ...prev.photosByDate };
      delete next[selectedDate];
      return { photosByDate: next };
    });
  };

  return (
    <div style={{ maxWidth: 980, margin: "0 auto", padding: 16, fontFamily: "sans-serif" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <h1 style={{ fontSize: 18, margin: 0 }}>思い出アルバムカレンダー</h1>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
          <button onClick={goPrevMonth}>←</button>
          <div style={{ minWidth: 140, textAlign: "center" }}>{monthLabel}</div>
          <button onClick={goNextMonth}>→</button>
          <button onClick={goToday} style={{ marginLeft: 8 }}>
            今日
          </button>
        </div>
      </header>

      {/* 曜日 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7, 1fr)",
          gap: 6,
          marginBottom: 6,
          fontSize: 12,
          opacity: 0.8,
        }}
      >
        {["日", "月", "火", "水", "木", "金", "土"].map((w) => (
          <div key={w} style={{ textAlign: "center" }}>
            {w}
          </div>
        ))}
      </div>

      {/* カレンダー本体 */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6 }}>
        {grid.map((cell) => {
          const ymd = cell.ymd;
          const photo = store.photosByDate[ymd];
          const day = cell.date.getDate();

          return (
            <button
              key={ymd}
              onClick={() => setSelectedDate(ymd)}
              style={{
                height: 110,
                border: "1px solid #ddd",
                borderRadius: 10,
                padding: 8,
                textAlign: "left",
                background: cell.inMonth ? "#fff" : "#f7f7f7",
                cursor: "pointer",
                overflow: "hidden",
                position: "relative",
              }}
              title={ymd}
            >
              <div style={{ fontSize: 12, opacity: cell.inMonth ? 1 : 0.5 }}>{day}</div>

              {photo?.dataUrl ? (
                <img
                  src={photo.dataUrl}
                  alt={photo.title || ymd}
                  style={{
                    width: "100%",
                    height: 78,
                    objectFit: "cover",
                    borderRadius: 8,
                    marginTop: 6,
                  }}
                />
              ) : (
                <div
                  style={{
                    marginTop: 10,
                    height: 78,
                    borderRadius: 8,
                    border: "1px dashed #ccc",
                    display: "grid",
                    placeItems: "center",
                    fontSize: 12,
                    opacity: 0.7,
                  }}
                >
                  写真なし
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* モーダル */}
      {selectedDate && (
        <div
          onClick={() => setSelectedDate(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.35)",
            display: "grid",
            placeItems: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(900px, 100%)",
              background: "#fff",
              borderRadius: 14,
              padding: 16,
              display: "grid",
              gridTemplateColumns: "360px 1fr",
              gap: 16,
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <strong>{selectedDate}</strong>
                <button style={{ marginLeft: "auto" }} onClick={() => setSelectedDate(null)}>
                  閉じる
                </button>
              </div>

              {/* プレビュー */}
              {selectedPhoto?.dataUrl ? (
                <img
                  src={selectedPhoto.dataUrl}
                  alt={selectedPhoto.title || selectedDate}
                  style={{ width: "100%", height: 240, objectFit: "cover", borderRadius: 12 }}
                />
              ) : (
                <div
                  style={{
                    width: "100%",
                    height: 240,
                    borderRadius: 12,
                    border: "1px dashed #bbb",
                    display: "grid",
                    placeItems: "center",
                    opacity: 0.8,
                  }}
                >
                  まだ写真がありません
                </div>
              )}

              {/* 画像アップロード */}
              <div style={{ marginTop: 10 }}>
                <label style={{ display: "block", fontSize: 12, marginBottom: 6 }}>
                  写真を選ぶ（1日1枚）
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    onPickImage(selectedDate, file).finally(() => {
                      e.currentTarget.value = "";
                    });
                  }}
                />
              </div>

              {/* 削除 */}
              <div style={{ marginTop: 10 }}>
                <button onClick={removePhoto} disabled={!selectedPhoto}>
                  この日の写真を削除
                </button>
              </div>
            </div>

            {/* テキスト */}
            <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
              <div style={{ display: "grid", gap: 6 }}>
                <label style={{ fontSize: 12 }}>タイトル</label>
                <input
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="例：旅行の帰り道"
                  style={{ padding: 8, borderRadius: 10, border: "1px solid #ddd" }}
                />
              </div>

              <div style={{ display: "grid", gap: 6 }}>
                <label style={{ fontSize: 12 }}>メモ</label>
                <textarea
                  value={draftMemo}
                  onChange={(e) => setDraftMemo(e.target.value)}
                  placeholder="一言メモ"
                  rows={8}
                  style={{ padding: 8, borderRadius: 10, border: "1px solid #ddd", resize: "vertical" }}
                />
              </div>

              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button onClick={saveText} disabled={!selectedPhoto?.dataUrl}>
                  タイトル/メモを保存
                </button>
                {!selectedPhoto?.dataUrl && (
                  <span style={{ fontSize: 12, opacity: 0.7 }}>
                    ※ 先に写真を登録すると保存できます
                  </span>
                )}
              </div>

              {selectedPhoto?.updatedAt ? (
                <div style={{ fontSize: 12, opacity: 0.7 }}>
                  更新: {new Date(selectedPhoto.updatedAt).toLocaleString()}
                </div>
              ) : null}

              <hr style={{ border: "none", borderTop: "1px solid #eee", margin: "6px 0" }} />

              <div style={{ fontSize: 12, opacity: 0.8 }}>
                ヒント：この方式はlocalStorage容量に引っかかりやすいので、実用化するなら
                画像縮小（canvas）やクラウド保存にすると安定します。
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}