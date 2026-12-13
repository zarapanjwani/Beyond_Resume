import { useCallback, useEffect, useState } from 'react';

/** Browser full screen. Some browsers (for example iPhone Safari) do not offer it. The interview still works there. */
export const fullscreenSupported = () => typeof document !== 'undefined' && document.fullscreenEnabled === true;
export const isFullscreen = () => typeof document !== 'undefined' && document.fullscreenElement !== null;

/** Must be called straight from a click. */
export function enterFullscreen(): Promise<boolean> {
  if (!fullscreenSupported()) return Promise.resolve(false);
  return document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => true, () => false);
}

export function leaveFullscreen(): Promise<void> {
  if (!isFullscreen()) return Promise.resolve();
  return document.exitFullscreen().catch(() => undefined);
}

export function useFullscreen() {
  const [active, setActive] = useState(isFullscreen());
  useEffect(() => {
    const on = () => setActive(isFullscreen());
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const enter = useCallback(() => enterFullscreen(), []);
  return { supported: fullscreenSupported(), active, enter };
}
