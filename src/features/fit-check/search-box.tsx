import { SearchIcon } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { Input } from '@/components/ui/input';
import { MAX_SEARCH_LENGTH } from './search';

export const SEARCH_DELAY_MS = 250;

type SearchBoxProps = {
  /** The search in the URL. */
  value: string;
  onSearch: (text: string) => void;
};

/**
 * The text search. The field owns what is typed; the URL gets it after a pause. A newer search
 * aborts the request of the one before it (the query passes its signal to fetch).
 */
export function SearchBox({ value, onSearch }: SearchBoxProps) {
  const [text, setText] = useState(value);
  // The URL value this field knows about: the one it sent, or the last one it took over.
  const [known, setKnown] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    // Someone else changed the URL (Back, "Clear filters"): show it. Our own value coming back
    // must not touch the field, because the visitor may have typed on.
    if (value !== known) {
      setKnown(value);
      setText(value);
    }
  }

  const send = useEffectEvent((next: string) => {
    setKnown(next);
    onSearch(next);
  });
  useEffect(() => {
    const next = text.trim();
    if (next === value) return;
    const timer = setTimeout(() => {
      send(next);
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [text, value]);

  return (
    <div className="relative">
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        aria-label="Search parts"
        placeholder="Part number or name"
        className="pl-8"
        maxLength={MAX_SEARCH_LENGTH}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
      />
    </div>
  );
}
