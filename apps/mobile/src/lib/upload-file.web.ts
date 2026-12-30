export const uploadFile = async (uri: string): Promise<Blob> =>
  new globalThis.File([await (await fetch(uri)).blob()], 'photo.jpg', { type: 'image/jpeg' });
