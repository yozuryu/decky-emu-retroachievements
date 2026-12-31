import type { Update } from "./backend";

/** The connection that Decky's own interface uses. Its store starts an update in the same way. */
declare const DeckyBackend: { call(route: string, ...args: unknown[]): Promise<void> };

const UPDATE = 2; // Decky's InstallType.UPDATE

/** Makes Decky ask the player whether to install it. If they agree, Decky replaces and restarts the plugin. */
export const installUpdate = async ({ address, name, version, hash }: Update) =>
  DeckyBackend.call("utilities/install_plugin", address, name, version, hash, UPDATE);
