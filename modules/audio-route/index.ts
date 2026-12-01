import { requireOptionalNativeModule } from 'expo';

/** The system volume (0 to 1) and whether sound would come from the iPhone's own speaker. */
export interface AudioOutput {
  volume: number;
  speaker: boolean;
}

const mod = requireOptionalNativeModule<{
  isBluetoothOutput(): boolean;
  output?(): AudioOutput;
  addListener?(event: 'onOutputChange', listener: (output: AudioOutput) => void): { remove: () => void };
}>('AudioRoute');

/**
 * Whether sound is going to Bluetooth headphones or a Bluetooth speaker now; null when that can't
 * be told (a build made before this module was added).
 */
export function isBluetoothOutput(): boolean | null {
  try {
    return mod ? mod.isBluetoothOutput() : null;
  } catch {
    return null;
  }
}

/** The volume and route now; null when they can't be told (a build made before `output` was added). */
export function audioOutput(): AudioOutput | null {
  try {
    return mod?.output ? mod.output() : null;
  } catch {
    return null;
  }
}

/** Calls `listener` when the volume or the route changes; a no-op in a build without it. */
export function addOutputListener(listener: (output: AudioOutput) => void): { remove: () => void } {
  try {
    return mod?.addListener && mod.output ? mod.addListener('onOutputChange', listener) : { remove: () => undefined };
  } catch {
    return { remove: () => undefined };
  }
}
