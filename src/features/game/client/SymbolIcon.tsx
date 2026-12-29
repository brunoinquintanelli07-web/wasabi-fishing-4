import { SYMBOLS, type SlotSymbol } from "../casino";
import { SYMBOL_ART } from "../symbols";

/** A symbol of the reels, as it is painted on them. */
export function SymbolIcon({ symbol }: { symbol: SlotSymbol }) {
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={SYMBOLS[symbol].name}>
      {SYMBOL_ART[symbol].map(({ d, fill }) => <path key={d} d={d} fill={fill} fillRule="evenodd" />)}
    </svg>
  );
}
