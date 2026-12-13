import { useEffect } from 'react';
import { APP_NAME } from '@/content/strings';

/** `exact` sets the title as given, for pages that carry their own full title. */
export function useDocumentTitle(title?: string, exact = false) {
  useEffect(() => { document.title = title ? (exact ? title : `${title} | ${APP_NAME}`) : APP_NAME; }, [title, exact]);
}
