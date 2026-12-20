import { useState } from 'react';
import { CATEGORY_IMAGES } from '../data/catalog';
import { CatalogItem } from '../types';

interface ProductArtworkProps {
  item: CatalogItem;
  preferPhoto?: boolean;
  className?: string;
}

/**
 * Renders crisp studio photography for featured category anchor items,
 * and bespoke architectural line-art swatches for secondary catalog items.
 * Always falls back gracefully if any image fails to load.
 */
export function ProductArtwork({
  item,
  preferPhoto = false,
  className = 'aspect-[4/3] w-full',
}: ProductArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showPhoto = (preferPhoto || item.featuredPhoto) && !imgFailed;

  if (showPhoto) {
    return (
      <div
        className={`relative overflow-hidden bg-mist ${className}`}
        style={{ backgroundColor: item.swatchHex }}
      >
        <img
          src={CATEGORY_IMAGES[item.category]}
          alt={`${item.name} — ${item.category}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden flex flex-col justify-between p-4 select-none ${className}`}
      style={{ backgroundColor: item.swatchHex }}
      aria-label={item.name}
    >
      <div className="flex items-center justify-between text-[11px] font-mono text-ink-subtle tracking-tight">
        <span>{item.sku}</span>
        <span>{item.tier}</span>
      </div>

      <div className="flex-1 flex items-center justify-center py-2">
        <CatalogMotif iconKey={item.iconKey} stroke={item.accentHex} />
      </div>

      <div className="flex items-center justify-between text-[11px] text-ink-muted">
        <span className="truncate max-w-[75%]">{item.brand}</span>
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
          style={{ backgroundColor: item.accentHex }}
          aria-hidden="true"
        />
      </div>
    </div>
  );
}

function CatalogMotif({
  iconKey,
  stroke,
}: {
  iconKey: CatalogItem['iconKey'];
  stroke: string;
}) {
  const common = {
    viewBox: '0 0 80 80',
    fill: 'none',
    stroke,
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: 'w-16 h-16 transition-transform duration-300 ease-out group-hover:scale-105',
  };

  switch (iconKey) {
    case 'plate':
      return (
        <svg {...common}>
          <circle cx="40" cy="40" r="28" />
          <circle cx="40" cy="40" r="19" strokeOpacity="0.55" />
          <circle cx="40" cy="40" r="2" fill={stroke} stroke="none" />
        </svg>
      );
    case 'napkin':
      return (
        <svg {...common}>
          <path d="M22 20h36v40H22z" />
          <path d="M22 30h36" strokeOpacity="0.45" />
          <path d="M32 20v40" strokeOpacity="0.35" strokeDasharray="3 3" />
        </svg>
      );
    case 'cutlery':
      return (
        <svg {...common}>
          <path d="M28 16v18c0 4 3 6 3 6v24" />
          <path d="M24 16v14M32 16v14" />
          <path d="M52 16v48" />
          <path d="M52 16c-5 4-6 12-6 20h6" />
        </svg>
      );
    case 'glass':
      return (
        <svg {...common}>
          <path d="M22 22h36c0 14-8 22-18 22s-18-8-18-22z" />
          <path d="M40 44v20M28 64h24" />
          <path d="M30 22v14M40 22v16M50 22v14" strokeOpacity="0.35" />
        </svg>
      );
    case 'candle':
      return (
        <svg {...common}>
          <rect x="26" y="34" width="6" height="28" rx="1" />
          <rect x="48" y="28" width="6" height="34" rx="1" />
          <path d="M20 62h18M42 62h18" />
          <path d="M29 22c2.5 3.5 3 6 0 8-3-2-2.5-4.5 0-8z" fill={stroke} fillOpacity="0.18" />
          <path d="M51 16c2.5 3.5 3 6 0 8-3-2-2.5-4.5 0-8z" fill={stroke} fillOpacity="0.18" />
        </svg>
      );
    case 'vase':
      return (
        <svg {...common}>
          <path d="M34 26h12l4 10v24H30V36l4-10z" />
          <path d="M36 38v18M40 38v18M44 38v18" strokeOpacity="0.4" />
          <path d="M40 26V14M40 20c-6-2-8-6-8-6M40 18c6-1 8-5 8-5" />
        </svg>
      );
    case 'garland':
      return (
        <svg {...common}>
          <path d="M14 48c16-12 36-12 52-18" />
          <ellipse cx="26" cy="34" rx="6" ry="3.5" transform="rotate(-25 26 34)" />
          <ellipse cx="38" cy="46" rx="6" ry="3.5" transform="rotate(20 38 46)" />
          <ellipse cx="48" cy="30" rx="6" ry="3.5" transform="rotate(-20 48 30)" />
          <ellipse cx="58" cy="41" rx="5.5" ry="3" transform="rotate(15 58 41)" />
        </svg>
      );
    case 'lantern':
      return (
        <svg {...common}>
          <path d="M12 28c18 14 38 14 56 0" />
          <circle cx="24" cy="44" r="5" />
          <path d="M24 34v5" />
          <circle cx="40" cy="49" r="5" />
          <path d="M40 39v5" />
          <circle cx="56" cy="44" r="5" />
          <path d="M56 34v5" />
        </svg>
      );
    case 'runner':
      return (
        <svg {...common}>
          <path d="M16 26h48v28H16z" />
          <path d="M26 26v28M54 26v28" strokeOpacity="0.4" />
          <path d="M16 40h48" strokeOpacity="0.25" strokeDasharray="3 3" />
        </svg>
      );
    case 'board':
    case 'platter':
      return (
        <svg {...common}>
          <rect x="16" y="24" width="48" height="32" rx="4" />
          <circle cx="30" cy="36" r="6" />
          <circle cx="48" cy="40" r="7" strokeOpacity="0.6" />
          <circle cx="32" cy="49" r="2.5" fill={stroke} stroke="none" fillOpacity="0.5" />
        </svg>
      );
    case 'olives':
      return (
        <svg {...common}>
          <ellipse cx="40" cy="48" rx="22" ry="11" />
          <ellipse cx="32" cy="38" rx="6" ry="4.5" transform="rotate(-20 32 38)" />
          <ellipse cx="44" cy="36" rx="6" ry="4.5" transform="rotate(15 44 36)" />
          <ellipse cx="40" cy="44" rx="5.5" ry="4" />
        </svg>
      );
    case 'dip':
      return (
        <svg {...common}>
          <path d="M18 38c0 14 10 22 22 22s22-8 22-22H18z" />
          <path d="M24 34c4-6 10-4 14 0s12 2 18-2" strokeOpacity="0.6" />
          <path d="M46 22l12 16" />
        </svg>
      );
    case 'tacos':
      return (
        <svg {...common}>
          <path d="M18 52c0-16 10-26 22-26s22 10 22 26H18z" />
          <path d="M26 42c4-4 8-4 12 0s8 4 14-1" strokeOpacity="0.6" />
        </svg>
      );
    case 'bread':
      return (
        <svg {...common}>
          <path d="M16 50c0-14 11-22 24-22s24 8 24 22H16z" />
          <path d="M30 34l6 8M42 32l6 8M52 38l4 5" strokeOpacity="0.55" />
        </svg>
      );
    case 'cake':
      return (
        <svg {...common}>
          <rect x="20" y="34" width="40" height="22" rx="2" />
          <path d="M20 44h40" strokeOpacity="0.45" />
          <path d="M14 56h52" />
          <circle cx="40" cy="27" r="4" />
        </svg>
      );
    case 'fruit':
      return (
        <svg {...common}>
          <circle cx="40" cy="42" r="20" />
          <path d="M40 22v40M20 42h40M26 28l28 28M54 28L26 56" strokeOpacity="0.3" />
        </svg>
      );
    case 'spritz':
    case 'wine':
      return (
        <svg {...common}>
          <path d="M35 14h10v12l7 12v26H28V38l7-12V14z" />
          <path d="M35 20h10" strokeOpacity="0.5" />
          <path d="M28 46h24" strokeOpacity="0.4" />
        </svg>
      );
    case 'tonic':
      return (
        <svg {...common}>
          <rect x="28" y="20" width="24" height="44" rx="4" />
          <path d="M28 32h24M28 52h24" strokeOpacity="0.4" />
          <circle cx="38" cy="41" r="1.5" fill={stroke} stroke="none" />
          <circle cx="44" cy="44" r="1.2" fill={stroke} stroke="none" />
          <circle cx="40" cy="37" r="1" fill={stroke} stroke="none" />
        </svg>
      );
    case 'tea':
    case 'coffee':
      return (
        <svg {...common}>
          <path d="M26 24h24v32a6 6 0 0 1-6 6H32a6 6 0 0 1-6-6V24z" />
          <path d="M50 30h6a5 5 0 0 1 0 10h-6" />
          <path d="M26 36h24" strokeOpacity="0.4" />
        </svg>
      );
    case 'ice':
      return (
        <svg {...common}>
          <circle cx="36" cy="44" r="16" />
          <path d="M46 26c8-2 14 2 14 8" />
          <path d="M40 30l-4 14l10-10" strokeOpacity="0.5" />
        </svg>
      );
    case 'blocks':
      return (
        <svg {...common}>
          <rect x="24" y="48" width="32" height="8" rx="1" />
          <rect x="24" y="38" width="14" height="8" rx="1" />
          <rect x="42" y="38" width="14" height="8" rx="1" />
          <rect x="28" y="28" width="24" height="8" rx="1" />
        </svg>
      );
    case 'boules':
      return (
        <svg {...common}>
          <circle cx="30" cy="46" r="11" />
          <circle cx="52" cy="40" r="11" />
          <circle cx="44" cy="58" r="4" fill={stroke} fillOpacity="0.3" />
          <path d="M22 43h16M44 37h16" strokeOpacity="0.4" />
        </svg>
      );
    case 'cards':
      return (
        <svg {...common}>
          <rect x="22" y="22" width="28" height="38" rx="3" transform="rotate(-6 36 41)" />
          <rect
            x="30"
            y="22"
            width="28"
            height="38"
            rx="3"
            fill={stroke}
            fillOpacity="0.06"
          />
          <path d="M38 35h12M38 41h8" strokeOpacity="0.6" />
        </svg>
      );
    case 'pouch':
      return (
        <svg {...common}>
          <path d="M28 24l12 6 12-6-3 10 7 24H24l7-24-3-10z" />
          <path d="M31 34h18" strokeOpacity="0.55" />
          <path d="M40 34c4 4 6 6 8 7M40 34c-4 4-6 6-8 7" strokeOpacity="0.5" />
        </svg>
      );
    case 'miniCandle':
    default:
      return (
        <svg {...common}>
          <rect x="24" y="34" width="32" height="26" rx="3" />
          <path d="M24 41h32" strokeOpacity="0.35" />
          <path d="M40 19c3 4 3 7 0 9-3-2-3-5 0-9z" fill={stroke} fillOpacity="0.2" />
        </svg>
      );
  }
}
