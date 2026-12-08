'use client';

import React, { useState, useId, useEffect, useRef } from 'react';
import { PenLine, Check, X } from 'lucide-react';
import { CartItem } from '@/types';
import {
  parseCustomNoteConfig,
  CUSTOM_NOTE_MAX_LENGTH,
} from '@/lib/customInstructions';

interface CartItemNoteEditorProps {
  item: CartItem;
  onSaveNote: (newNote: string) => void;
  compact?: boolean;
}

export default function CartItemNoteEditor({
  item,
  onSaveNote,
  compact = false,
}: CartItemNoteEditorProps) {
  const config = parseCustomNoteConfig(item.product);
  const existingNote = (item.customNote || '').trim();
  const [isEditing, setIsEditing] = useState(false);
  const [draftNote, setDraftNote] = useState(existingNote);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();
  const hintId = useId();

  useEffect(() => {
    setDraftNote(existingNote);
  }, [existingNote]);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
      const len = textareaRef.current.value.length;
      textareaRef.current.setSelectionRange(len, len);
    }
  }, [isEditing]);

  // If admin hid custom instructions for this product AND there's no existing note, render nothing
  if (!config.enabled && !existingNote) {
    return null;
  }

  const handleSave = () => {
    onSaveNote(draftNote.trim().slice(0, CUSTOM_NOTE_MAX_LENGTH));
    setIsEditing(false);
  };

  const handleCancel = () => {
    setDraftNote(existingNote);
    setIsEditing(false);
  };

  const handleClear = () => {
    setDraftNote('');
    onSaveNote('');
    setIsEditing(false);
  };

  if (isEditing) {
    return (
      <div
        className={`w-full rounded border border-gold/50 bg-sand/50 space-y-1.5 ${
          compact ? 'mt-1.5 p-2' : 'mt-2 p-2.5'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={fieldId}
            className="flex items-center gap-1 text-[11px] font-semibold text-ink"
          >
            <PenLine className="w-3 h-3 text-gold-deep shrink-0" />
            <span className="truncate">{config.title}</span>
          </label>
          <span className="text-[10px] text-text-muted font-mono tabular-nums shrink-0">
            {draftNote.length} / {CUSTOM_NOTE_MAX_LENGTH}
          </span>
        </div>

        <p id={hintId} className="text-[10px] text-text-muted leading-snug">
          {config.prompt}
        </p>

        <textarea
          ref={textareaRef}
          id={fieldId}
          aria-describedby={hintId}
          value={draftNote}
          onChange={(e) => setDraftNote(e.target.value.slice(0, CUSTOM_NOTE_MAX_LENGTH))}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Escape') {
              e.preventDefault();
              handleCancel();
            } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              handleSave();
            }
          }}
          placeholder={config.placeholder}
          rows={2}
          maxLength={CUSTOM_NOTE_MAX_LENGTH}
          enterKeyHint="done"
          className="w-full bg-paper border border-line rounded-[3px] p-1.5 text-xs text-ink placeholder-text-muted/60 focus:border-gold-deep focus:ring-1 focus:ring-gold-deep focus:outline-none [field-sizing:content] min-h-[2.75rem] max-h-[7rem]"
        />

        <div className="flex items-center justify-between gap-2 pt-0.5">
          {existingNote ? (
            <button
              type="button"
              onClick={handleClear}
              className="text-[10px] text-danger/80 hover:text-danger font-medium underline cursor-pointer"
            >
              Remove note
            </button>
          ) : (
            <span className="text-[10px] text-text-muted">Optional</span>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCancel}
              className="px-2 py-1 text-[10px] font-medium text-text-muted hover:text-ink border border-line rounded-[2px] bg-paper transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-2.5 py-1 text-[10px] font-semibold text-ink bg-gold hover:bg-gold-light rounded-[2px] inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Check className="w-3 h-3" />
              <span>Save</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (existingNote) {
    return (
      <div
        className={`w-full bg-sand/60 rounded border border-gold/30 flex items-start justify-between gap-1.5 ${
          compact ? 'mt-1 px-1.5 py-1 text-[10px]' : 'mt-1.5 px-2 py-1.5 text-[11px]'
        } text-ink/85`}
      >
        <div className="flex items-start gap-1 min-w-0 flex-1">
          <PenLine className="w-3 h-3 text-gold-deep shrink-0 mt-0.5" />
          <div className="min-w-0">
            <span className="font-semibold text-gold-deep mr-1">Note:</span>
            <span className="italic break-words">&ldquo;{existingNote}&rdquo;</span>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="text-[10px] font-semibold text-gold-deep hover:text-ink underline px-1 cursor-pointer"
            aria-label={`Edit custom instructions for ${item.product.name}`}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="p-0.5 text-text-muted hover:text-danger transition-colors cursor-pointer"
            title="Remove custom instructions"
            aria-label={`Remove custom instructions for ${item.product.name}`}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  }

  // Enabled by admin, no note yet — show compact add trigger
  return (
    <div className={compact ? 'w-full mt-1' : 'mt-1.5'}>
      <button
        type="button"
        onClick={() => setIsEditing(true)}
        className={`inline-flex items-center gap-1.5 rounded border border-dashed border-gold/60 bg-sand/40 hover:bg-sand/80 text-gold-deep hover:text-ink font-medium transition-colors cursor-pointer ${
          compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
        }`}
      >
        <PenLine className="w-3 h-3 shrink-0" />
        <span>+ Add Custom Instructions</span>
      </button>
    </div>
  );
}
