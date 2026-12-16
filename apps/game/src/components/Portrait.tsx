import { useEffect, useRef } from 'react';
import { paintSprite, sprites, type SpriteId } from '../scenes/pixels';

export function Portrait({ id, size }: { id: SpriteId; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) paintSprite(ctx, id);
  }, [id]);
  return (
    <canvas
      className="portrait"
      aria-hidden="true"
      ref={ref}
      width="24"
      height={sprites[id].length}
      style={
        size
          ? {
              width: size,
              height: Math.round((size * sprites[id].length) / 24),
              imageRendering: 'pixelated',
            }
          : undefined
      }
    />
  );
}
