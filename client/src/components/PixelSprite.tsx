interface SpriteSpec {
  rows: string[];
  palette: Record<string, string>;
}

interface PixelSpriteProps {
  name: keyof typeof SPRITES;
  scale?: number;
  className?: string;
}

const SPRITES = {
  ferry: {
    rows: [
      '.......OO.......',
      '.......OO.......',
      '.....WWWWWW.....',
      '....WWYWWYWW....',
      '...WWWWWWWWWW...',
      '..WWYYYYYYYYWW..',
      '.PPPPPPPPPPPPPP.',
      '..PPPPPPPPPPPP..',
    ],
    palette: {
      O: '#FF9F43',
      W: '#E9ECF8',
      Y: '#FFD93D',
      P: '#FF4D8D',
    },
  },
  turtle: {
    rows: [
      '....GGGGGG....',
      '..GGGGGGGGGG..',
      '.GGDGGGDGGDGG.',
      'GGGGGGGGGGGGGG',
      '..TT......TT..',
      '.TTT..GGGGTT..',
      '......GGKG....',
    ],
    palette: {
      G: '#5CE07A',
      D: '#1F9E54',
      T: '#2DE2C8',
      K: '#0B1026',
    },
  },
  whale: {
    rows: [
      '......BBBB......',
      '....BBBBBBBB....',
      '..BBBBBBBBBBBB..',
      '.BBKBBBBBBBBBBBB',
      'BBBBBBBBBBBBBBBB',
      '.LLLLLLLLLL..BBB',
      '...LLLLLL.......',
    ],
    palette: {
      B: '#4DA3FF',
      L: '#DCEBFF',
      K: '#0B1026',
    },
  },
  lighthouse: {
    rows: [
      '..YYYY..',
      '..YYYY..',
      '.KKKKKK.',
      '..RRRR..',
      '..WWWW..',
      '..RRRR..',
      '..WWWW..',
      '.RRRRRR.',
      '.WWWWWW.',
    ],
    palette: {
      Y: '#FFD93D',
      K: '#0B1026',
      R: '#FF4D8D',
      W: '#F4F1FF',
    },
  },
  sailboat: {
    rows: [
      '....W....',
      '...WWW...',
      '..WWWWW..',
      '.WWWWWWW.',
      '....K....',
      '.PPPPPPP.',
      '..PPPPP..',
    ],
    palette: {
      W: '#F4F1FF',
      K: '#0B1026',
      P: '#FF4D8D',
    },
  },
  palmIsland: {
    rows: [
      '.GG..GG.',
      'GGGGGGGG',
      '..G..G..',
      '...OO...',
      '...OO...',
      '.YYYYYY.',
    ],
    palette: {
      G: '#5CE07A',
      O: '#FF9F43',
      Y: '#FFD93D',
    },
  },
  cloud: {
    rows: [
      '....WWWWWW....',
      '..WWWWWWWWWW..',
      '.WWWWWWWWWWWW.',
      'LLLLLLLLLLLLLL',
    ],
    palette: {
      W: '#DCE3FF',
      L: '#A9B0E6',
    },
  },
  moon: {
    rows: [
      '...YYYY..',
      '..YYYY...',
      '.YYYY....',
      '.YYYY....',
      '..YYYY...',
      '...YYYY..',
    ],
    palette: {
      Y: '#FFF2A6',
    },
  },
} satisfies Record<string, SpriteSpec>;

/** Renders an ASCII pixel grid as crisp SVG rects. */
export function PixelSprite({ name, scale = 4, className = '' }: PixelSpriteProps) {
  const { rows, palette }: SpriteSpec = SPRITES[name];
  const height = rows.length;
  const width = rows[0]?.length ?? 0;

  return (
    <svg
      width={width * scale}
      height={height * scale}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
      className={`pixel-sprite inline-block select-none ${className}`}
      aria-hidden="true"
    >
      {rows.map((row, y) =>
        row.split('').map((ch, x) => {
          const fill = palette[ch];
          if (!fill) return null;
          return <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fill} />;
        })
      )}
    </svg>
  );
}
