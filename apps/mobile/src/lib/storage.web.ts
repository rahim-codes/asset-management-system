/** Only to look at the screens in a browser during development. The web app is apps/web. */
export const storage = {
  get: async (key: string): Promise<string | null> => sessionStorage.getItem(key),
  set: async (key: string, value: string): Promise<void> => sessionStorage.setItem(key, value),
  remove: async (key: string): Promise<void> => sessionStorage.removeItem(key),
};
