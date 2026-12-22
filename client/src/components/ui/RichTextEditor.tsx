import React, { useEffect, useRef } from 'react';
import { Bold, Italic, List, ListOrdered, CheckSquare, Heading2 } from 'lucide-react';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  onPasteImage?: (files: File[]) => void;
}

export function RichTextEditor({ value, onChange, placeholder, onPasteImage }: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value || '';
    }
  }, [value]);

  const exec = (cmd: string, val?: string) => {
    document.execCommand(cmd, false, val);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const insertChecklist = () => {
    exec('insertHTML', '<div>☐ </div>');
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (!onPasteImage) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      onPasteImage(imageFiles);
    }
  };

  return (
    <div
      className="rounded-lg border overflow-hidden"
      style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-bg)' }}
    >
      <div
        className="flex flex-wrap items-center gap-1 border-b px-2 py-1.5"
        style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}
      >
        <button
          type="button"
          onClick={() => exec('bold')}
          title="Bold"
          className="rounded p-1.5 hover:bg-white/10"
          style={{ color: 'var(--tv-muted)' }}
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec('italic')}
          title="Italic"
          className="rounded p-1.5 hover:bg-white/10"
          style={{ color: 'var(--tv-muted)' }}
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec('formatBlock', '<h3>')}
          title="Heading"
          className="rounded p-1.5 hover:bg-white/10"
          style={{ color: 'var(--tv-muted)' }}
        >
          <Heading2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec('insertUnorderedList')}
          title="Bullet List"
          className="rounded p-1.5 hover:bg-white/10"
          style={{ color: 'var(--tv-muted)' }}
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec('insertOrderedList')}
          title="Numbered List"
          className="rounded p-1.5 hover:bg-white/10"
          style={{ color: 'var(--tv-muted)' }}
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={insertChecklist}
          title="Checklist item"
          className="rounded p-1.5 hover:bg-white/10"
          style={{ color: 'var(--tv-muted)' }}
        >
          <CheckSquare className="h-3.5 w-3.5" />
        </button>
      </div>
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder || 'Write your notes (supports English, Malayalam & Unicode)...'}
        onInput={() => {
          if (editorRef.current) onChange(editorRef.current.innerHTML);
        }}
        onPaste={handlePaste}
        className="tv-rich-editor min-h-[90px] max-h-[260px] overflow-y-auto px-3 py-2.5 text-sm leading-relaxed focus:outline-none"
        style={{ color: 'var(--tv-text)' }}
      />
    </div>
  );
}
