import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Local input state for snappy typing; notifies parent only after `delayMs` idle.
 * When `externalValue` is cleared to "", local value resets (e.g. after product select).
 */
export function useLocalDebouncedInput(
  externalValue: string,
  onDebouncedChange: (value: string) => void,
  delayMs = 200
) {
  const [value, setValue] = useState(externalValue);
  const timerRef = useRef<number>();
  const onDebouncedChangeRef = useRef(onDebouncedChange);
  onDebouncedChangeRef.current = onDebouncedChange;

  useEffect(() => {
    if (externalValue === "") {
      setValue("");
    }
  }, [externalValue]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const setInputValue = useCallback(
    (next: string) => {
      setValue(next);
      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        onDebouncedChangeRef.current(next);
      }, delayMs);
    },
    [delayMs]
  );

  /** Flush immediately (Enter / blur / select) so parent has the latest query. */
  const flush = useCallback((next?: string) => {
    const v = next !== undefined ? next : value;
    if (next !== undefined) setValue(next);
    window.clearTimeout(timerRef.current);
    onDebouncedChangeRef.current(v);
  }, [value]);

  return { value, setInputValue, flush } as const;
}
