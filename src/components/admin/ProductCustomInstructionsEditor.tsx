'use client';

import React, { useId } from 'react';
import { PenLine, Eye, EyeOff, RotateCcw, Sparkles } from 'lucide-react';
import { ProductCategory } from '@/types';
import {
  CUSTOM_NOTE_PRESETS,
  getCategoryCustomNoteDefaults,
} from '@/lib/customInstructions';

interface ProductCustomInstructionsEditorProps {
  category: ProductCategory;
  hasCustomNote: boolean;
  onHasCustomNoteChange: (val: boolean) => void;
  customNoteTitle: string;
  onCustomNoteTitleChange: (val: string) => void;
  customNotePrompt: string;
  onCustomNotePromptChange: (val: string) => void;
}

export default function ProductCustomInstructionsEditor({
  category,
  hasCustomNote,
  onHasCustomNoteChange,
  customNoteTitle,
  onCustomNoteTitleChange,
  customNotePrompt,
  onCustomNotePromptChange,
}: ProductCustomInstructionsEditorProps) {
  const toggleId = useId();
  const titleInputId = useId();
  const promptInputId = useId();

  const categoryDefaults = getCategoryCustomNoteDefaults(category);
  const effectiveTitle = customNoteTitle.trim() || categoryDefaults.title;
  const effectivePrompt = customNotePrompt.trim() || categoryDefaults.prompt;

  const handleResetDefaults = () => {
    onCustomNoteTitleChange('');
    onCustomNotePromptChange('');
  };

  return (
    <div
      className={`rounded-xs border p-5 sm:p-6 space-y-4 transition-all ${
        hasCustomNote
          ? 'bg-[#181613] border-gold/50 shadow-lg'
          : 'bg-[#141414] border-white/10'
      }`}
    >
      {/* Header + Master Show/Hide Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="flex items-start gap-2.5">
          <div
            className={`w-8 h-8 rounded-xs border flex items-center justify-center shrink-0 mt-0.5 ${
              hasCustomNote
                ? 'bg-gold/15 border-gold/40 text-gold'
                : 'bg-white/5 border-white/10 text-paper/40'
            }`}
          >
            <PenLine className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-white tracking-wide">
                Custom Instructions Box (Product Page &amp; Cart)
              </h3>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-xs uppercase tracking-wider font-semibold inline-flex items-center gap-1 ${
                  hasCustomNote
                    ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-600/40'
                    : 'bg-white/5 text-paper/50 border border-white/10'
                }`}
              >
                {hasCustomNote ? (
                  <>
                    <Eye className="w-2.5 h-2.5" />
                    <span>Shown on PDP &amp; Cart</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-2.5 h-2.5" />
                    <span>Hidden</span>
                  </>
                )}
              </span>
            </div>
            <p className="text-[11px] text-paper/60 mt-0.5 leading-relaxed">
              Let customers add custom measurements, personalization text, color mix, or special instructions on this product page, cart drawer, and checkout.
            </p>
          </div>
        </div>

        {/* Accessible Show / Hide Toggle */}
        <label
          htmlFor={toggleId}
          className={`inline-flex items-center gap-2.5 px-3 py-2 rounded-xs border cursor-pointer select-none shrink-0 transition-colors ${
            hasCustomNote
              ? 'bg-gold/15 border-gold/50 text-gold'
              : 'bg-[#1C1C1C] border-white/15 text-paper/70 hover:border-white/30'
          }`}
        >
          <input
            id={toggleId}
            type="checkbox"
            checked={hasCustomNote}
            onChange={(e) => onHasCustomNoteChange(e.target.checked)}
            {...({ switch: '' } as any)}
            className="h-4 w-4 accent-[#C6A96E] rounded-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-gold focus-visible:outline-offset-2"
          />
          <span className="text-xs font-semibold">
            {hasCustomNote ? 'Show Field' : 'Hidden'}
          </span>
        </label>
      </div>

      {hasCustomNote ? (
        <div className="space-y-4">
          {/* Quick Presets */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] uppercase tracking-widest text-paper/60 font-semibold flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-gold" />
                <span>Quick Presets</span>
              </span>
              {(customNoteTitle.trim() || customNotePrompt.trim()) && (
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="text-[11px] text-gold/80 hover:text-gold underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset to {category} default</span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOM_NOTE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onCustomNoteTitleChange(preset.title);
                    onCustomNotePromptChange(preset.prompt);
                  }}
                  className="px-2.5 py-1 rounded-xs bg-[#1C1C1C] hover:bg-gold/15 border border-white/10 hover:border-gold/40 text-[11px] text-paper/80 hover:text-gold transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Fields Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label
                htmlFor={titleInputId}
                className="block text-[10px] uppercase tracking-widest text-paper/70 font-semibold"
              >
                Box Heading / Label (Optional)
              </label>
              <input
                id={titleInputId}
                type="text"
                value={customNoteTitle}
                onChange={(e) => onCustomNoteTitleChange(e.target.value)}
                placeholder={categoryDefaults.title}
                className="w-full bg-[#1C1C1C] border border-white/20 focus:border-gold rounded-xs px-3 py-2 text-xs text-paper placeholder-paper/35 focus:outline-none transition-colors"
              />
              <span className="text-[10px] text-paper/45 block">
                Leave blank to use default: &ldquo;{categoryDefaults.title}&rdquo;
              </span>
            </div>

            <div className="space-y-1">
              <label
                htmlFor={promptInputId}
                className="block text-[10px] uppercase tracking-widest text-paper/70 font-semibold"
              >
                Helper Prompt &amp; Placeholder (Optional)
              </label>
              <input
                id={promptInputId}
                type="text"
                value={customNotePrompt}
                onChange={(e) => onCustomNotePromptChange(e.target.value)}
                placeholder={categoryDefaults.prompt}
                className="w-full bg-[#1C1C1C] border border-white/20 focus:border-gold rounded-xs px-3 py-2 text-xs text-paper placeholder-paper/35 focus:outline-none transition-colors"
              />
              <span className="text-[10px] text-paper/45 block">
                Shown above and inside the text box on Product Page &amp; Cart.
              </span>
            </div>
          </div>

          {/* Live Storefront Preview */}
          <div className="space-y-1.5 pt-1">
            <span className="text-[10px] uppercase tracking-widest text-paper/50 font-semibold block">
              Live Storefront Preview
            </span>
            <div className="p-3.5 rounded-xs bg-[#F7F3EC] border border-[#D4AF37]/50 text-[#1C1917] space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#1C1917]">
                  <PenLine className="w-3.5 h-3.5 text-[#9A742B]" />
                  <span>{effectiveTitle}</span>
                </div>
                <span className="text-[10px] text-[#78716C] uppercase tracking-wider font-mono">
                  Optional
                </span>
              </div>
              <p className="text-[11px] text-[#78716C] leading-snug">
                {effectivePrompt}
              </p>
              <div className="w-full bg-[#FCFBF8] border border-[#E5DFD5] rounded-[3px] px-2.5 py-2 text-[11px] text-[#A8A29E] italic">
                {customNotePrompt.trim() || categoryDefaults.placeholder}
              </div>
              <div className="text-right text-[10px] text-[#A8A29E] font-mono">
                0 / 300
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="text-xs text-paper/50 bg-[#181818] border border-white/5 rounded-xs p-3 flex items-center justify-between gap-3">
          <span>
            Custom instructions are currently <strong className="text-paper/80">hidden</strong> for this piece on both the Product Page and Cart.
          </span>
          <button
            type="button"
            onClick={() => onHasCustomNoteChange(true)}
            className="px-2.5 py-1 bg-gold/15 hover:bg-gold hover:text-ink text-gold border border-gold/40 rounded-xs text-[11px] font-semibold shrink-0 transition-colors cursor-pointer"
          >
            Enable Now
          </button>
        </div>
      )}
    </div>
  );
}
