// The canvas as it was before each prompt, so any prompt can be rewound.
// Kept in IndexedDB: snapshots are far too big for localStorage.

import { createStore, del, get, keys, set } from "idb-keyval";

import type { OrderedExcalidrawElement } from "@excalidraw/element/types";
import type { BinaryFileData } from "@excalidraw/excalidraw/types";

export type Checkpoint = {
  elements: OrderedExcalidrawElement[];
  /** images on the canvas then: the editor drops unused ones on reload */
  files: BinaryFileData[];
};

/** also covers browsers where IndexedDB is unavailable, until a reload */
const memory = new Map<string, Checkpoint>();

let store: ReturnType<typeof createStore> | undefined;
const db = () =>
  (store ??= createStore("excalidraw-agent-checkpoints", "checkpoints"));

const keyOf = (chatId: string, messageId: number) => `${chatId}:${messageId}`;

export const saveCheckpoint = async (
  chatId: string,
  messageId: number,
  checkpoint: Checkpoint,
) => {
  const key = keyOf(chatId, messageId);
  memory.set(key, checkpoint);
  try {
    await set(key, checkpoint, db());
  } catch (error) {
    console.warn("Couldn't save the checkpoint", error);
  }
};

export const loadCheckpoint = async (
  chatId: string,
  messageId: number,
): Promise<Checkpoint | undefined> => {
  const key = keyOf(chatId, messageId);
  try {
    return memory.get(key) ?? (await get<Checkpoint>(key, db()));
  } catch {
    return undefined;
  }
};

export const deleteCheckpoints = async (chatIds: string[]) => {
  if (!chatIds.length) {
    return;
  }
  const gone = (key: string) => chatIds.includes(key.split(":")[0]);
  for (const key of memory.keys()) {
    if (gone(key)) {
      memory.delete(key);
    }
  }
  try {
    const stored = await keys<string>(db());
    await Promise.all(stored.filter(gone).map((key) => del(key, db())));
  } catch {}
};
