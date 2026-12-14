import { useEffect, useRef } from 'react';
import { paintSprite, sprites, type SpriteId } from '../scenes/pixels';

export function Portrait({ id }: { id: SpriteId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) paintSprite(ctx, id);
  }, [id]);
  return <canvas className="portrait" aria-hidden="true" ref={ref} width="24" height={sprites[id].length} />;
}
