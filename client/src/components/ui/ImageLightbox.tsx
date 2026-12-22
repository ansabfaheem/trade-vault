import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

export interface LightboxImage {
  id: string;
  url: string;
  downloadUrl: string;
  title?: string;
  category?: string;
  caption?: string;
}

interface ImageLightboxProps {
  images: LightboxImage[];
  initialIndex: number;
  onClose: () => void;
}

export function ImageLightbox({ images, initialIndex, onClose }: ImageLightboxProps) {
  const [index, setIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') setIndex((i) => (i > 0 ? i - 1 : images.length - 1));
      if (e.key === 'ArrowRight') setIndex((i) => (i < images.length - 1 ? i + 1 : 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [images.length, onClose]);

  const current = images[index];
  if (!current) return null;

  return (
    <div className="fixed inset-0 z-[110] flex flex-col bg-black/95 text-white select-none">
      {/* Top toolbar */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="rounded bg-white/10 px-2 py-0.5 text-xs font-medium">
            {index + 1} / {images.length}
          </span>
          {current.category && (
            <span className="rounded bg-[#3B82F6]/20 text-[#3B82F6] px-2 py-0.5 text-xs font-medium">
              {current.category}
            </span>
          )}
          <span className="truncate text-sm font-medium">{current.title || current.caption}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
            className="rounded-lg p-2 hover:bg-white/10"
            title="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="text-xs font-mono-tabular w-12 text-center">{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => setZoom((z) => Math.min(4, z + 0.25))}
            className="rounded-lg p-2 hover:bg-white/10"
            title="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="rounded-lg p-2 hover:bg-white/10"
            title="Reset zoom"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <a
            href={current.downloadUrl}
            download
            className="rounded-lg p-2 hover:bg-white/10"
            title="Download original"
          >
            <Download className="h-4 w-4" />
          </a>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-white/10" title="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Image viewport */}
      <div
        className="relative flex-1 flex items-center justify-center overflow-hidden cursor-grab active:cursor-grabbing"
        onWheel={(e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.15 : -0.15;
          setZoom((z) => Math.min(4, Math.max(0.5, z + delta)));
        }}
        onMouseDown={(e) => {
          setDragging(true);
          setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
        }}
        onMouseMove={(e) => {
          if (!dragging) return;
          setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
        }}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => setDragging(false)}
      >
        <img
          src={current.url}
          alt={current.caption || 'Trade screenshot'}
          draggable={false}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transition: dragging ? 'none' : 'transform 120ms ease-out',
          }}
          className="max-h-[85vh] max-w-[90vw] object-contain"
        />

        {images.length > 1 && (
          <>
            <button
              onClick={() => setIndex((i) => (i > 0 ? i - 1 : images.length - 1))}
              className="absolute left-4 rounded-full bg-black/60 p-3 hover:bg-black/80 border border-white/15"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              onClick={() => setIndex((i) => (i < images.length - 1 ? i + 1 : 0))}
              className="absolute right-4 rounded-full bg-black/60 p-3 hover:bg-black/80 border border-white/15"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {current.caption && (
        <div className="border-t border-white/10 px-6 py-2.5 text-center text-sm text-white/80">
          {current.caption}
        </div>
      )}
    </div>
  );
}
