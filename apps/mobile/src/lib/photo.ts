import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

const MAX_SIDE = 1600;

/**
 * Makes a phone photo small enough to send on a slow connection. Saving it again also drops hidden
 * data, such as the place where it was taken.
 */
async function shrink({ uri, width, height }: ImagePicker.ImagePickerAsset): Promise<string> {
  const work = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_SIDE) {
    work.resize(width > height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const image = await work.renderAsync();
  return (await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG })).uri;
}

/** Address of the small photo on this phone. Null when the user took none. */
export async function pickPhoto(source: 'camera' | 'library'): Promise<string | null> {
  if (source === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) throw new Error('The camera is not allowed.');
  }
  const pick =
    source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  const { assets } = await pick({ mediaTypes: ['images'] });
  return assets?.[0] ? shrink(assets[0]) : null;
}
