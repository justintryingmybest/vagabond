/** Offline app files are a web feature (public/sw.js). The iOS app ships with its files, so there's nothing to do. */
export const offlineShellSupported = () => false;
export async function keepAppOffline(): Promise<boolean> {
  return false;
}
export async function dropAppOffline(): Promise<void> {}
/** Whether the device seems to have a connection. */
export const isOnline = () => true;
