import { useEffect, useCallback } from 'react';

const DEFAULT_MAX_HEIGHT = 140;

export function useAutoResizeTextarea(
  textareaRef,
  value,
  maxHeight = DEFAULT_MAX_HEIGHT
) {
  const resize = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;

    el.style.height = 'auto';
    const contentHeight = el.scrollHeight;

    el.style.height = `${Math.min(contentHeight, maxHeight)}px`;
    el.style.overflowY = contentHeight > maxHeight ? 'auto' : 'hidden';
  }, [textareaRef, maxHeight]);

  useEffect(() => {
    resize();
  }, [value, resize]);

  return { resize };
}
