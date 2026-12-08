import { ProductCategory } from '@/types';

export const CUSTOM_NOTE_MAX_LENGTH = 300;

export interface CustomNoteDefaults {
  title: string;
  prompt: string;
  placeholder: string;
}

export interface ParsedCustomNoteConfig {
  enabled: boolean;
  title: string;
  prompt: string;
  placeholder: string;
  /** Custom title explicitly saved by admin (empty string when using category default). */
  customTitle: string;
  /** Custom prompt explicitly saved by admin (empty string when using category default). */
  customPrompt: string;
}

export interface CustomNotePreset {
  id: string;
  label: string;
  title: string;
  prompt: string;
  categories?: ProductCategory[];
}

const CATEGORY_DEFAULTS: Record<string, CustomNoteDefaults> = {
  churi: {
    title: 'Custom Instructions / Wrist Note',
    prompt: 'Need a custom size (e.g. 2-5, 58mm wrist) or specific color mix? Enter your instructions below.',
    placeholder: 'E.g., 2 bangles in 2-4 and 2 bangles in 2-6, or 58mm wrist measurement...',
  },
  jewelry: {
    title: 'Custom Instructions / Styling Note',
    prompt: 'Need chain length adjustment, gift packaging note, or special order instructions? Enter them below.',
    placeholder: 'E.g., Include gift note, chain extender preference, or special color request...',
  },
  bags: {
    title: 'Custom Instructions / Order Note',
    prompt: 'Add any special packaging, strap, color preference, or order instructions below.',
    placeholder: 'E.g., Gift wrap requested, preferred strap style, or delivery note...',
  },
  earrings: {
    title: 'Custom Instructions / Order Note',
    prompt: 'Add any special packaging, finish preference, or customization request below.',
    placeholder: 'E.g., Extra rubber stoppers, gift box request, or special styling note...',
  },
  more: {
    title: 'Custom Instructions / Personalization',
    prompt: 'Add your custom text, personalization details, or special instructions for this item below.',
    placeholder: 'E.g., Custom name/message, color preference, gift wrap, or special instructions...',
  },
  umbrellas: {
    title: 'Custom Instructions / Personalization',
    prompt: 'Add your preferred color note, gift message, or special instructions for this item below.',
    placeholder: 'E.g., Gift wrapping request, preferred shade, or special instructions...',
  },
};

const FALLBACK_DEFAULTS: CustomNoteDefaults = {
  title: 'Custom Instructions / Order Note',
  prompt: 'Have a special customization request, measurement, or note for this item? Enter it below.',
  placeholder: 'E.g., Custom sizing, personalization text, color mix, or special packaging note...',
};

export const CUSTOM_NOTE_PRESETS: CustomNotePreset[] = [
  {
    id: 'personalization',
    label: 'Personalization / Custom Text',
    title: 'Custom Instructions / Personalization',
    prompt: 'Enter custom name, message, or personalization details you would like on this item.',
  },
  {
    id: 'bangle-wrist',
    label: 'Bangle Wrist / Size Mix',
    title: 'Custom Instructions / Wrist Note',
    prompt: 'Custom wrist measurement (mm), size breakdown, or specific color mix instructions...',
  },
  {
    id: 'gift-packaging',
    label: 'Gift Note & Special Packaging',
    title: 'Gift Note / Packaging Instructions',
    prompt: 'Add a personalized gift card message or special packaging request for this piece.',
  },
  {
    id: 'jewelry-fit',
    label: 'Jewelry Fit & Chain Length',
    title: 'Custom Instructions / Fit Note',
    prompt: 'Share necklace length, ring/bracelet fit, or special styling instructions below.',
  },
  {
    id: 'general-note',
    label: 'General Special Instructions',
    title: 'Custom Instructions / Special Request',
    prompt: 'Share any special color preference, customization, or order note for this product.',
  },
];

export function getCategoryCustomNoteDefaults(category?: string | null): CustomNoteDefaults {
  if (!category) return FALLBACK_DEFAULTS;
  const key = category.toLowerCase().trim();
  return CATEGORY_DEFAULTS[key] || FALLBACK_DEFAULTS;
}

/**
 * Safely parses `product.customNotePrompt` (supports both legacy plain text strings
 * and structured JSON `{ title?: string, prompt?: string }` envelopes without requiring DB migrations).
 */
export function parseCustomNoteConfig(product?: {
  category?: string | null;
  hasCustomNote?: boolean | null;
  customNotePrompt?: string | null;
} | null): ParsedCustomNoteConfig {
  const defaults = getCategoryCustomNoteDefaults(product?.category);
  const enabled = Boolean(product?.hasCustomNote);
  const raw = typeof product?.customNotePrompt === 'string' ? product.customNotePrompt.trim() : '';

  let customTitle = '';
  let customPrompt = '';

  if (raw) {
    if (raw.startsWith('{') && raw.endsWith('}')) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          if (typeof parsed.title === 'string') {
            customTitle = parsed.title.trim();
          }
          if (typeof parsed.prompt === 'string') {
            customPrompt = parsed.prompt.trim();
          }
        } else {
          customPrompt = raw;
        }
      } catch {
        customPrompt = raw;
      }
    } else {
      customPrompt = raw;
    }
  }

  return {
    enabled,
    title: customTitle || defaults.title,
    prompt: customPrompt || defaults.prompt,
    placeholder: customPrompt || defaults.placeholder,
    customTitle,
    customPrompt,
  };
}

/**
 * Serializes title + prompt into `customNotePrompt` column.
 * Stores plain text when no custom title is set (or when title matches category default)
 * for clean backwards compatibility and human-readable DB records.
 */
export function serializeCustomNoteConfig(input: {
  title?: string | null;
  prompt?: string | null;
  category?: string | null;
}): string | null {
  const defaults = getCategoryCustomNoteDefaults(input.category);
  const cleanTitle = (input.title || '').trim();
  const cleanPrompt = (input.prompt || '').trim();

  const hasBespokeTitle =
    cleanTitle.length > 0 && cleanTitle.toLowerCase() !== defaults.title.toLowerCase();

  if (hasBespokeTitle) {
    return JSON.stringify({
      title: cleanTitle,
      prompt: cleanPrompt,
    });
  }

  return cleanPrompt || null;
}

export function sanitizeCustomNoteValue(value?: string | null): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().slice(0, CUSTOM_NOTE_MAX_LENGTH);
  return trimmed.length > 0 ? trimmed : undefined;
}
