import * as Clipboard from 'expo-clipboard';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { Alert } from 'react-native';
import { showActionSheet } from './actionSheet';
import { Refusal } from '../core/failure';
import { JPEG_QUALITY, base64Of, fitsServer, resizeTo } from '../reader/topicImage';
import { haptic } from './haptics';
import { Button } from './kit';

export type PickedImage = { base64: string; mediaType: 'image/jpeg' };

const TOO_BIG = new Refusal("This image is too large to send. Take a closer photo of just the page, or crop the screenshot.");

/**
 * Shrinks a photo or screenshot on the phone to a JPEG the server takes, and returns its base64 text.
 * A size not known (0) shrinks it by width (`resizeTo`). Read a photo (ReadPhoto.tsx) uses it too.
 */
export async function shrunk(uri: string, width: number, height: number): Promise<PickedImage> {
  const context = ImageManipulator.manipulate(uri);
  const size = resizeTo(width, height);
  if (size) context.resize(size);
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY, base64: true });
  if (!saved.base64 || !fitsServer(saved.base64)) throw TOO_BIG;
  return { base64: saved.base64, mediaType: 'image/jpeg' };
}

/** A photo taken or chosen, as a file on the phone with its size; null when cancelled. Read a photo uses it too. */
export async function pickImage(source: 'camera' | 'library'): Promise<{ uri: string; width: number; height: number } | null> {
  if (source === 'camera') {
    const allowed = await ImagePicker.requestCameraPermissionsAsync();
    if (!allowed.granted) throw new Refusal("Franki can't use the camera. Turn it on for Franki in the Settings app, or choose a photo from your library.");
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: 'images', quality: 0.9 };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? undefined : result.assets?.[0];
  return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : null;
}

async function fromPicker(source: 'camera' | 'library'): Promise<PickedImage | null> {
  const picked = await pickImage(source);
  return picked ? shrunk(picked.uri, picked.width, picked.height) : null;
}

/** A copied image (a screenshot, a picture from a web page), or null when the clipboard holds none. */
async function fromClipboard(): Promise<PickedImage | null> {
  const image = await Clipboard.getImageAsync({ format: 'jpeg', jpegQuality: JPEG_QUALITY });
  if (!image) return null;
  const base64 = base64Of(image.data);
  if (!fitsServer(base64)) throw TOO_BIG;
  return { base64, mediaType: 'image/jpeg' };
}

/**
 * New topic's "From an image" button: an action sheet to take a photo, choose one from the library
 * (screenshots are there too) or paste a copied image. It hands back the image shrunk to a JPEG and
 * nothing else; what Claude makes of it is the screen's. A refusal or failure is thrown for the screen to show.
 */
export function TopicImagePicker({ label, onPicked, onFailed, busy }: {
  label: string;
  onPicked: (image: PickedImage) => void;
  onFailed: (e: unknown) => void;
  /** Claude is reading the image. */
  busy: boolean;
}) {
  // From the pick until the image is shrunk and handed over.
  const [getting, setGetting] = useState(false);
  const run = async (get: () => Promise<PickedImage | null>, none?: string) => {
    setGetting(true);
    try {
      const image = await get();
      if (image) onPicked(image);
      else if (none) Alert.alert('No image to paste', none);
    } catch (e) {
      onFailed(e);
    } finally {
      setGetting(false);
    }
  };
  const open = async () => {
    haptic.tap();
    const canPaste = await Clipboard.hasImageAsync().catch(() => false);
    const options = ['Take photo', 'Choose from library', ...(canPaste ? ['Paste image'] : []), 'Cancel'];
    showActionSheet({ options, cancelButtonIndex: options.length - 1 }, (i) => {
      if (options[i] === 'Take photo') run(() => fromPicker('camera'));
      if (options[i] === 'Choose from library') run(() => fromPicker('library'));
      if (options[i] === 'Paste image') run(fromClipboard, "Copy a photo or screenshot first, then paste it here.");
    });
  };
  return <Button size="small" variant="secondary" icon="photo" label={label} busy={busy || getting} busyLabel="Reading the image" onPress={open} />;
}
