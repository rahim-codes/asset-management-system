import { useEffect } from 'react';

/** Browsers suggest the page title as the name of the PDF file. */
export function usePrintName(name: string) {
  useEffect(() => {
    const before = document.title;
    const rename = () => (document.title = name);
    const restore = () => (document.title = before);
    window.addEventListener('beforeprint', rename);
    window.addEventListener('afterprint', restore);
    return () => {
      window.removeEventListener('beforeprint', rename);
      window.removeEventListener('afterprint', restore);
    };
  }, [name]);
}
