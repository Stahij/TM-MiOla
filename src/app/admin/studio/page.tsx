"use client";

import "./studio.css";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

type Asset = {
  id: string;
  name: string;
  originalFileName: string;
  originalMimeType: string;
  sizeBytes: number;
  sourceWidth: number;
  sourceHeight: number;
  status: "ORIGINAL_UPLOADED" | "MASK_SAVED" | "READY";
  hasMask?: boolean;
  hasPreview?: boolean;
  createdAt: string;
  updatedAt: string;
};
type BrushMode = "keep" | "erase";
type BackgroundPreset = { id: string; label: string; value: string };

const backgrounds: BackgroundPreset[] = [
  { id: "linen", label: "Лён", value: "#e8dfd1" },
  { id: "paper", label: "Бумага", value: "#f5eee4" },
  { id: "milk", label: "Молочный", value: "#faf8f2" },
  { id: "blush", label: "Пудровый", value: "#f5dfe4" },
  { id: "lavender", label: "Лаванда", value: "#e8e3f4" },
  { id: "sage", label: "Шалфей", value: "#dfe6d8" },
];
const statusLabels: Record<Asset["status"], string> = {
  ORIGINAL_UPLOADED: "Исходник",
  MASK_SAVED: "Маска сохранена",
  READY: "Превью готово",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " КБ";
  return (bytes / (1024 * 1024)).toFixed(1) + " МБ";
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error("Браузер не смог сформировать PNG."));
    }, "image/png");
  });
}

export default function AdminStudioPage() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [configured, setConfigured] = useState(false);
  const [activeAsset, setActiveAsset] = useState<Asset | null>(null);
  const [localFile, setLocalFile] = useState<File | null>(null);
  const [localUrl, setLocalUrl] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceWidth, setSourceWidth] = useState(0);
  const [sourceHeight, setSourceHeight] = useState(0);
  const [brushMode, setBrushMode] = useState<BrushMode>("keep");
  const [brushSize, setBrushSize] = useState(36);
  const [background, setBackground] = useState(backgrounds[0]);
  const [maskRevision, setMaskRevision] = useState(0);
  const [imageReady, setImageReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const baseCanvasRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeAssetRef = useRef<Asset | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/studio/assets", { cache: "no-store" });
      if (response.status === 401) {
        window.location.assign("/admin");
        return;
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Не удалось загрузить фотостудию.");
      setAssets(data.assets ?? []);
      setConfigured(Boolean(data.configured));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Ошибка загрузки.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadAssets(); }, [loadAssets]);
  useEffect(() => { activeAssetRef.current = activeAsset; }, [activeAsset]);

  useEffect(() => {
    if (!sourceUrl) {
      setImageReady(false);
      setSourceWidth(0);
      setSourceHeight(0);
      return;
    }

    let cancelled = false;
    setImageReady(false);
    setError("");
    const image = new Image();
    image.onload = async () => {
      if (cancelled) return;
      const naturalWidth = image.naturalWidth;
      const naturalHeight = image.naturalHeight;
      if (!naturalWidth || !naturalHeight || naturalWidth * naturalHeight > 40_000_000) {
        setError("Изображение слишком большое для редактора. Максимум — 40 мегапикселей.");
        return;
      }
      const scale = Math.min(1, 2800 / Math.max(naturalWidth, naturalHeight));
      const width = Math.max(1, Math.round(naturalWidth * scale));
      const height = Math.max(1, Math.round(naturalHeight * scale));
      const base = baseCanvasRef.current;
      const mask = maskCanvasRef.current;
      const preview = previewCanvasRef.current;
      if (!base || !mask || !preview) return;

      for (const canvas of [base, mask, preview]) {
        canvas.width = width;
        canvas.height = height;
      }
      const baseContext = base.getContext("2d", { willReadFrequently: true });
      const maskContext = mask.getContext("2d", { willReadFrequently: true });
      if (!baseContext || !maskContext) {
        setError("Браузер не смог создать рабочую область изображения.");
        return;
      }
      baseContext.clearRect(0, 0, width, height);
      baseContext.drawImage(image, 0, 0, width, height);
      maskContext.clearRect(0, 0, width, height);
      setSourceWidth(naturalWidth);
      setSourceHeight(naturalHeight);

      const currentAsset = activeAssetRef.current;
      if (currentAsset?.hasMask) {
        const savedMask = new Image();
        savedMask.onload = () => {
          if (cancelled) return;
          maskContext.clearRect(0, 0, width, height);
          maskContext.drawImage(savedMask, 0, 0, width, height);
          setMaskRevision(value => value + 1);
          setImageReady(true);
        };
        savedMask.onerror = () => {
          setImageReady(true);
          setError("Исходник загружен, но сохранённую маску открыть не удалось.");
        };
        savedMask.src = `/api/admin/studio/assets/${currentAsset.id}/mask`;
      } else {
        setMaskRevision(value => value + 1);
        setImageReady(true);
      }
    };
    image.onerror = () => {
      if (!cancelled) setError("Не удалось открыть изображение.");
    };
    image.src = sourceUrl;
    return () => { cancelled = true; image.src = ""; };
  }, [sourceUrl]);

  useEffect(() => {
    if (!imageReady) return;
    const base = baseCanvasRef.current;
    const mask = maskCanvasRef.current;
    const preview = previewCanvasRef.current;
    if (!base || !mask || !preview || !base.width || !base.height) return;
    const previewContext = preview.getContext("2d");
    if (!previewContext) return;

    const foreground = document.createElement("canvas");
    foreground.width = base.width;
    foreground.height = base.height;
    const foregroundContext = foreground.getContext("2d");
    if (!foregroundContext) return;
    foregroundContext.drawImage(base, 0, 0);
    foregroundContext.globalCompositeOperation = "destination-in";
    foregroundContext.drawImage(mask, 0, 0);
    foregroundContext.globalCompositeOperation = "source-over";

    previewContext.clearRect(0, 0, preview.width, preview.height);
    previewContext.fillStyle = background.value;
    previewContext.fillRect(0, 0, preview.width, preview.height);
    previewContext.drawImage(foreground, 0, 0);
  }, [imageReady, background, maskRevision]);

  function handleFile(file: File | undefined) {
    if (!file) return;
    setError("");
    setNotice("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Поддерживаются JPEG, PNG и WebP.");
      return;
    }
    if (file.size < 1 || file.size > 15 * 1024 * 1024) {
      setError("Размер исходного файла должен быть не более 15 МБ.");
      return;
    }
    if (localUrl) URL.revokeObjectURL(localUrl);
    const nextUrl = URL.createObjectURL(file);
    setLocalFile(file);
    setLocalUrl(nextUrl);
    setSourceUrl(nextUrl);
    setActiveAsset(null);
    setBrushMode("keep");
  }

  function selectAsset(asset: Asset) {
    if (localUrl) URL.revokeObjectURL(localUrl);
    setLocalUrl("");
    setLocalFile(null);
    setActiveAsset(asset);
    setSourceUrl(`/api/admin/studio/assets/${asset.id}/original`);
    setBrushMode("keep");
    setError("");
    setNotice("");
  }

  async function uploadOriginal() {
    if (!localFile) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const bitmap = await createImageBitmap(localFile);
      const width = bitmap.width;
      const height = bitmap.height;
      bitmap.close();
      const form = new FormData();
      form.set("file", localFile);
      form.set("name", localFile.name.replace(/\.[^.]+$/, ""));
      form.set("width", String(width));
      form.set("height", String(height));
      const response = await fetch("/api/admin/studio/assets", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Не удалось сохранить оригинал.");
      setActiveAsset(data.asset);
      setAssets(current => [data.asset, ...current.filter(item => item.id !== data.asset.id)]);
      setLocalFile(null);
      setNotice("Оригинал сохранён отдельно. Рабочая маска не затрагивает исходный файл.");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Ошибка загрузки.");
    } finally {
      setBusy(false);
    }
  }

  function canvasPoint(event: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = maskCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function paint(event: ReactPointerEvent<HTMLCanvasElement>, start: boolean) {
    const canvas = maskCanvasRef.current;
    const context = canvas?.getContext("2d");
    const point = canvasPoint(event);
    if (!canvas || !context || !point) return;
    if (start) {
      drawingRef.current = true;
      lastPointRef.current = point;
      canvas.setPointerCapture(event.pointerId);
    } else if (!drawingRef.current || !lastPointRef.current) {
      return;
    }
    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";
    context.lineWidth = brushSize * (canvas.width / canvas.getBoundingClientRect().width);
    context.globalCompositeOperation = brushMode === "keep" ? "source-over" : "destination-out";
    context.strokeStyle = "#ffffff";
    context.beginPath();
    context.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    context.restore();
    lastPointRef.current = point;
    setMaskRevision(value => value + 1);
  }

  function endPaint(event: ReactPointerEvent<HTMLCanvasElement>) {
    drawingRef.current = false;
    lastPointRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function resetMask() {
    const canvas = maskCanvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    setMaskRevision(value => value + 1);
    setNotice("Рабочая маска очищена. Исходник не изменён.");
  }

  async function saveResult() {
    if (!activeAsset) {
      setError("Сначала сохраните оригинал в хранилище.");
      return;
    }
    const mask = maskCanvasRef.current;
    const preview = previewCanvasRef.current;
    const maskContext = mask?.getContext("2d", { willReadFrequently: true });
    if (!mask || !preview || !maskContext) return;
    const pixels = maskContext.getImageData(0, 0, mask.width, mask.height).data;
    let selectedPixels = 0;
    for (let index = 3; index < pixels.length; index += 4) {
      if (pixels[index] > 16) selectedPixels += 1;
    }
    if (selectedPixels < 24) {
      setError("Сначала выделите изделие кистью «Сохранить».");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const [maskBlob, previewBlob] = await Promise.all([canvasBlob(mask), canvasBlob(preview)]);
      const form = new FormData();
      form.set("mask", maskBlob, "mask.png");
      form.set("preview", previewBlob, "preview.png");
      const response = await fetch(`/api/admin/studio/assets/${activeAsset.id}`, {
        method: "PATCH",
        body: form,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Не удалось сохранить результат.");
      setActiveAsset(data.asset);
      setAssets(current => current.map(item => item.id === data.asset.id ? data.asset : item));
      setNotice("Маска и превью сохранены отдельно от оригинала.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Ошибка сохранения.");
    } finally {
      setBusy(false);
    }
  }

  const activeSourceName = activeAsset?.originalFileName ?? localFile?.name ?? "";
  const canvasRatio = sourceWidth && sourceHeight ? `${sourceWidth} / ${sourceHeight}` : "4 / 3";

  return (
    <main className="admin-page studio-page">
      <header className="admin-top">
        <Link className="admin-brand" href="/admin">ТМ MiOla · Админ</Link>
        <span className="admin-user">AI Studio · Фотостудия изделий</span>
        <Link className="admin-logout" href="/admin">Назад в админку</Link>
      </header>

      <div className="studio-shell">
        <div className="studio-heading">
          <div>
            <p className="eyebrow">Рабочая среда изображений</p>
            <h1>AI Studio</h1>
            <p>Сохраняем исходник отдельно, выделяем изделие и собираем новый фон отдельным слоем.</p>
          </div>
          <span className={configured ? "studio-storage-state ready" : "studio-storage-state"}>
            {configured ? "R2 подключён" : "Хранилище не подключено"}
          </span>
        </div>

        {!configured && (
          <section className="studio-storage-warning" role="status">
            <strong>Подключите приватное хранилище фотографий</strong>
            <p>В Cloudflare включите R2, создайте приватный bucket <code>tm-miola-ai-studio</code> и R2 API Token с Object Read & Write только для него. Затем добавьте в Render переменные <code>R2_ACCOUNT_ID</code>, <code>R2_ACCESS_KEY_ID</code>, <code>R2_SECRET_ACCESS_KEY</code> и <code>R2_BUCKET_NAME</code>.</p>
            <p>Пока R2 не настроен, редактор позволяет попробовать кистевую маску в текущем сеансе браузера, но не загружает и не сохраняет фотографии на сервер.</p>
          </section>
        )}

        <div className="studio-layout">
          <aside className="studio-library">
            <div className="studio-library-head">
              <div><span className="studio-kicker">Библиотека</span><h2>Фотографии</h2></div>
              <span>{assets.length}</span>
            </div>
            <label className="studio-upload">
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => handleFile(event.target.files?.[0])}/>
              <span>＋</span>
              <strong>Открыть фото</strong>
              <small>JPEG, PNG или WebP · до 15 МБ</small>
            </label>
            {assets.length === 0 ? (
              <p className="studio-library-empty">Сохранённые исходники появятся здесь после подключения R2.</p>
            ) : (
              <div className="studio-asset-list">
                {assets.map(asset => (
                  <button type="button" className={activeAsset?.id === asset.id ? "studio-asset active" : "studio-asset"} key={asset.id} onClick={() => selectAsset(asset)}>
                    <span className="studio-asset-thumb"><img src={`/api/admin/studio/assets/${asset.id}/original`} alt="" loading="lazy"/></span>
                    <span className="studio-asset-copy"><strong>{asset.name}</strong><small>{statusLabels[asset.status]} · {formatBytes(asset.sizeBytes)}</small></span>
                  </button>
                ))}
              </div>
            )}
          </aside>

          <section className="studio-workspace">
            <div className="studio-workspace-top">
              <div><span className="studio-kicker">Редактор</span><h2>{(activeAsset?.name ?? activeSourceName) || "Выберите фотографию"}</h2></div>
              {activeAsset && <span className="studio-original-badge">Оригинал сохранён</span>}
            </div>

            {error && <p className="admin-error studio-notice" role="alert">{error}</p>}
            {notice && <p className="admin-success studio-notice" role="status">{notice}</p>}

            {!sourceUrl ? (
              <div className="studio-empty-stage">
                <span>✧</span>
                <h3>Начните с фотографии изделия</h3>
                <p>Откройте файл, чтобы начать выделение. Исходное изображение не будет перерисовано или заменено.</p>
              </div>
            ) : (
              <>
                <div className="studio-editor-grid">
                  <section className="studio-canvas-panel">
                    <div className="studio-panel-heading"><h3>Исходник и маска</h3><span>Кисть по контуру изделия</span></div>
                    <div className="studio-canvas-wrap" style={{ aspectRatio: canvasRatio }}>
                      <canvas ref={baseCanvasRef} className="studio-canvas-base"/>
                      <canvas
                        ref={maskCanvasRef}
                        className="studio-canvas-mask"
                        onPointerDown={event => paint(event, true)}
                        onPointerMove={event => paint(event, false)}
                        onPointerUp={endPaint}
                        onPointerCancel={endPaint}
                        onLostPointerCapture={() => { drawingRef.current = false; lastPointRef.current = null; }}
                        aria-label="Область ручного выделения изделия"
                      />
                      {!imageReady && <span className="studio-canvas-loading">Открываем изображение…</span>}
                    </div>
                    <div className="studio-tools">
                      <div className="studio-tool-row">
                        <button type="button" className={brushMode === "keep" ? "studio-tool active" : "studio-tool"} onClick={() => setBrushMode("keep")}>Сохранить</button>
                        <button type="button" className={brushMode === "erase" ? "studio-tool active" : "studio-tool"} onClick={() => setBrushMode("erase")}>Ластик</button>
                        <button type="button" className="studio-tool quiet" onClick={resetMask}>Очистить маску</button>
                      </div>
                      <label className="studio-brush-size">Размер кисти <strong>{brushSize} px</strong>
                        <input type="range" min="8" max="120" step="2" value={brushSize} onChange={event => setBrushSize(Number(event.target.value))}/>
                      </label>
                    </div>
                  </section>

                  <section className="studio-canvas-panel">
                    <div className="studio-panel-heading"><h3>Предпросмотр</h3><span>Отдельный фон</span></div>
                    <div className="studio-preview-wrap" style={{ aspectRatio: canvasRatio }}>
                      <canvas ref={previewCanvasRef} className="studio-preview-canvas"/>
                    </div>
                    <div className="studio-backgrounds">
                      <span>Фон</span>
                      <div>{backgrounds.map(preset => <button type="button" key={preset.id} title={preset.label} aria-label={preset.label} aria-pressed={background.id === preset.id} className={background.id === preset.id ? "studio-background active" : "studio-background"} style={{ background: preset.value }} onClick={() => setBackground(preset)}/>)}</div>
                      <strong>{background.label}</strong>
                    </div>
                  </section>
                </div>

                <div className="studio-save-bar">
                  <div>
                    <strong>{activeAsset ? "Исходник уже в библиотеке" : "Фото пока открыто локально"}</strong>
                    <small>{sourceWidth} × {sourceHeight} px · рабочее превью до 2800 px по длинной стороне</small>
                  </div>
                  {!activeAsset ? (
                    <button type="button" disabled={!configured || !localFile || busy || !imageReady} onClick={() => void uploadOriginal()}>
                      {busy ? "Сохраняем исходник…" : "Сохранить оригинал"}
                    </button>
                  ) : (
                    <button type="button" disabled={busy || !imageReady} onClick={() => void saveResult()}>
                      {busy ? "Сохраняем маску…" : "Сохранить маску и превью"}
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        </div>

        <section className="studio-process-note">
          <h2>Порядок обработки</h2>
          <ol>
            <li><strong>Оригинал</strong><span>Не изменяется и хранится отдельным объектом.</span></li>
            <li><strong>Маска</strong><span>Слой прозрачности, который можно исправлять кистью и ластиком.</span></li>
            <li><strong>Фон и превью</strong><span>Формируются отдельно; сохранение результата не заменяет исходник.</span></li>
          </ol>
          <p>Автоматическую сегментацию локальной ML-моделью подключим следующим этапом. Сейчас выделение выполняется вручную, без передачи фотографии внешнему AI API.</p>
        </section>
      </div>
      <div className="studio-hidden-image" aria-hidden="true">{/* Image data is loaded into the canvases through an in-memory Image instance. */}</div>
      {loading && <div className="studio-loading-cover">Подготавливаем фотостудию…</div>}
    </main>
  );
}
