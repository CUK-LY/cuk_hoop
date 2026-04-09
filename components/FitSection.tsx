"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Save, UploadCloud } from "lucide-react";

export function FitSection() {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const displaySrc = localPreview ?? imageUrl;
  const proxySrc = imageUrl
    ? `/api/fit-image?rev=${encodeURIComponent(imageUrl)}`
    : null;

  const convertHeicToJpeg = useCallback(async (file: File): Promise<File> => {
    const lowerName = file.name.toLowerCase();
    const isHeic =
      file.type === "image/heic" ||
      file.type === "image/heif" ||
      lowerName.endsWith(".heic") ||
      lowerName.endsWith(".heif");
    if (!isHeic) return file;

    try {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;

      // Prefer createImageBitmap for better HEIC decode support.
      if (typeof createImageBitmap === "function") {
        const bitmap = await createImageBitmap(file);
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        ctx.drawImage(bitmap, 0, 0);
      } else {
        const img = new Image();
        img.decoding = "async";
        const objectUrl = URL.createObjectURL(file);
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Image decode failed"));
          img.src = objectUrl;
        });
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(objectUrl);
      }

      const jpegBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => {
            if (!b) reject(new Error("toBlob failed"));
            else resolve(b);
          },
          "image/jpeg",
          0.92
        );
      });

      const newName = lowerName.replace(/\.heic$/i, ".jpeg").replace(/\.heif$/i, ".jpeg");
      return new File([jpegBlob], newName, { type: "image/jpeg" });
    } catch {
      // If conversion fails, fall back to original file.
      return file;
    }
  }, []);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch("/api/fit", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load fit image");
      const data = (await res.json()) as { url?: unknown };
      const url = typeof data.url === "string" ? data.url : null;
      setImageUrl(url);
    } catch {
      setError("加载失败");
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!alive) return;
      await load();
    })();

    const timer = window.setInterval(() => {
      void load();
    }, 30_000);

    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [load]);

  const uploadFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file || !file.type.startsWith("image/")) return;
      if (isUploading) return;

      setIsUploading(true);
      setError(null);
      try {
        const uploadFileForServer = await convertHeicToJpeg(file);

        // 先展示本地预览，便于你确认“上传这一步”是否触发了。
        const local = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error("读取图片失败"));
          reader.onload = () =>
            resolve(typeof reader.result === "string" ? reader.result : "");
          reader.readAsDataURL(file);
        });
        if (local) setLocalPreview(local);

        const formData = new FormData();
        formData.append("file", uploadFileForServer);

        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
          cache: "no-store",
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          const detail =
            data && typeof data.error === "string"
              ? data.error
              : `HTTP ${res.status}`;
          // Upload 失败必须在 Console 打出具体原因
          console.error("Upload failed:", { status: res.status, data });
          throw new Error(detail);
        }
        // 上传成功后以云端为准，避免 SDK 返回值差异或缓存导致显示旧图。
        await load();
        setLocalPreview(null);
      } catch (e) {
        const message = e instanceof Error ? e.message : "上传失败";
        console.error("Upload error:", e);
        setError(`上传失败：${message}`);
      } finally {
        setIsUploading(false);
      }
    },
    [isUploading, load, convertHeicToJpeg]
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    void uploadFile(file);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    void uploadFile(file);
  };

  const handleReplaceClick = () => {
    inputRef.current?.click();
  };

  const handleDownload = async () => {
    if (!imageUrl) return;
    try {
      const res = await fetch("/api/fit-image", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch image");
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = "cleanfit-fit.jpg";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      setError("保存失败");
    }
  };

  return (
    <section className="flex flex-col rounded-2xl border border-[#333] bg-[#050505]/80 p-6 backdrop-blur-md md:p-8">
      <div className="mb-6 flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#333] bg-white/[0.04]">
          <ImagePlus
            className="h-5 w-5 text-[#FF6B00]"
            strokeWidth={1.75}
            aria-hidden
          />
        </span>
        <div>
          <h2 className="font-display text-xl font-semibold uppercase tracking-[0.12em] text-white">
            Fit
          </h2>
          <p className="text-sm text-white/40">今日穿搭</p>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={handleChange}
      />

      <div
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="group relative mb-6 flex min-h-[220px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#FF6B00]/85 bg-black/30 transition hover:border-[#FF6B00] hover:bg-black/40"
      >
        {displaySrc ? (
          <img
            src={localPreview ? localPreview : proxySrc ?? displaySrc}
            alt="今日穿搭"
            className="max-h-[320px] w-full object-contain"
            onError={(e) => {
              // Upload 成功但图片无法展示时，通常是 URL 参数/访问权限导致。
              // 这里直接把失败信息打到 Console，方便你定位。
              const src = (e.currentTarget as HTMLImageElement | null)?.src ?? displaySrc;
              console.error("Image load failed", src);
              setError("图片加载失败");
            }}
          />
        ) : (
          <div className="flex flex-col items-center gap-4 px-6 py-14 text-center">
            <span className="relative flex h-16 w-16 items-center justify-center rounded-full border border-[#333] bg-white/[0.04] shadow-[0_0_24px_rgba(255,107,0,0.12)]">
              <UploadCloud
                className="h-8 w-8 text-[#FF6B00]"
                strokeWidth={1.15}
                aria-hidden
              />
            </span>
            <div>
              <p className="text-sm font-medium tracking-wide text-white/55">
                {isUploading ? "上传中..." : "点击或拖拽上传照片"}
              </p>
              <p className="mt-1.5 text-xs text-[#333]">支持常见图片格式</p>
            </div>
          </div>
        )}

        {isUploading && displaySrc ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black/25 backdrop-blur-[2px]">
            <p className="text-xs tracking-wide text-white/60">上传中...</p>
          </div>
        ) : null}
      </div>

      {imageUrl ? (
        <div className="mt-auto flex flex-wrap gap-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleReplaceClick();
            }}
            disabled={isUploading}
            className="glass-btn inline-flex min-h-[48px] min-w-[180px] flex-1 items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-medium tracking-wide text-white/90 disabled:pointer-events-none disabled:opacity-30"
          >
            <ImagePlus className="h-4 w-4" strokeWidth={2} />
            更换（覆盖）
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleDownload();
            }}
            disabled={isUploading}
            className="glass-btn inline-flex min-h-[48px] min-w-[120px] items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-medium tracking-wide text-white/90 disabled:pointer-events-none disabled:opacity-30"
          >
            <Save className="h-4 w-4" strokeWidth={2} />
            保存到设备
          </button>
        </div>
      ) : null}

      {error ? (
        <p className="mt-3 text-center text-xs text-[#333]">{error}</p>
      ) : null}
    </section>
  );
}
