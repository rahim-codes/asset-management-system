const toDataUrl = async (uri: string) => {
  const reader = new FileReader();
  reader.readAsDataURL(await (await fetch(uri)).blob());
  await new Promise((resolve) => reader.addEventListener('load', resolve));
  return reader.result as string;
};

/** Only to look at the screens in a browser during development. The web app is apps/web. */
export const disk = {
  read: async (name: string): Promise<string | null> => localStorage.getItem(name),
  write: async (name: string, text: string): Promise<void> => localStorage.setItem(name, text),
  keepCopy: async (uri: string, name: string): Promise<void> =>
    localStorage.setItem(name, await toDataUrl(uri)),
  uriOf: (name: string): string => localStorage.getItem(name) ?? '',
  remove: async (name: string): Promise<void> => localStorage.removeItem(name),
};
