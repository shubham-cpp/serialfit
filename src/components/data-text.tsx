import type { ReactNode } from 'react';

/**
 * What must stay on one line: a part number, a serial, and a size with its unit. The browser would
 * otherwise break them at the hyphen or before "mm".
 */
const UNBROKEN =
  /(SF-[A-Z]+-\d+|\b[A-Z]{2,5}-\d{4,}|\d[\d./-]*(?: x \d[\d./]*)* (?:mm|micron|bar|Nm|kW|Ah|mA|lm|dB|°C|cc\/rev|V|A|m)\b)/;

type DataTextProps = {
  children: string;
  /** Puts a link in place of one part number in the text. */
  link?: Readonly<{ partNumber: string; element: ReactNode }> | null;
};

/** Text from the catalogue or about it, where numbers and names never break inside. */
export function DataText({ children, link = null }: DataTextProps) {
  // With one group in the pattern, every second piece is a match.
  return children.split(UNBROKEN).map((piece, index) =>
    index % 2 === 0 ? (
      piece
    ) : (
      // oxlint-disable-next-line react/no-array-index-key -- the pieces of a text have no other identity
      <span key={index} className="whitespace-nowrap tabular-nums">
        {link?.partNumber === piece ? link.element : piece}
      </span>
    ),
  );
}
