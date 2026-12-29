import { useEffect, useState } from 'react';
import type { MediaKind } from './types';

function computeMedia(width: number): MediaKind {
  if (width >= 1280) return 'desktop';
  if (width >= 768) return 'tablet';
  return 'mobile';
}

export function usePosMedia(): MediaKind {
  const [media, setMedia] = useState<MediaKind>(() =>
    typeof window === 'undefined' ? 'desktop' : computeMedia(window.innerWidth)
  );

  useEffect(() => {
    const handle = () => setMedia(computeMedia(window.innerWidth));
    handle();
    window.addEventListener('resize', handle);
    return () => window.removeEventListener('resize', handle);
  }, []);

  return media;
}
