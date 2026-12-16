import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { HfFileSystem } from '@zukhruf/fs/hugging-face';

// The part of the HuggingFace datasets library (version 5.1.0) that the port
// uses: the rows of a Dataset and its rename_column, and the files of a
// dataset repository, a folder on disk or a dataset repository of the
// HuggingFace Hub at a commit.

// A value of a row: what Dataset.to_list gives in Python.
export type DatasetValue =
  | null
  | boolean
  | number
  | string
  | Uint8Array
  | readonly DatasetValue[]
  | { readonly [key: string]: DatasetValue };

export type DatasetRow = Readonly<Record<string, DatasetValue>>;

// One split: its column names (the features of Python) and its rows.
export type Dataset = {
  readonly columnNames: readonly string[];
  readonly rows: readonly DatasetRow[];
};

// Where the files of the HuggingFace Hub come from and where they stay: the
// options of @huggingface/hub, whose cache folder has the layout of
// huggingface_hub's (getHFHubCachePath gives the one of HF_HUB_CACHE or
// HF_HOME).
export type HubOptions = {
  // The origin of the Hub, as the HF_ENDPOINT variable of huggingface_hub.
  readonly hubUrl?: string;
  readonly cacheDir: string;
};

// The files of a dataset: a folder on disk or a repository of the Hub.
export type DatasetRepository = {
  read(path: string): Promise<Uint8Array>;
};

// load_dataset reads a path that is a folder on disk in place
// (datasets/load.py:1061, os.path.isdir): no revision, no cache.
export function datasetRepository(
  options: HubOptions & { readonly path: string; readonly revision: string },
): DatasetRepository {
  return statSync(options.path, { throwIfNoEntry: false })?.isDirectory() ===
    true
    ? new FolderRepository(options.path)
    : new HubRepository(options);
}

class FolderRepository implements DatasetRepository {
  readonly #path: string;

  constructor(path: string) {
    this.#path = path;
  }

  async read(path: string): Promise<Uint8Array> {
    return readFileSync(join(this.#path, path));
  }
}

// A dataset repository of the Hub at a 40-character commit. Its files come
// through HfFileSystem, which keeps them in the cache folder, so a file read
// once is read again with no request.
class HubRepository implements DatasetRepository {
  readonly #files: HfFileSystem;

  constructor(
    options: HubOptions & { readonly path: string; readonly revision: string },
  ) {
    this.#files = new HfFileSystem({
      ...(options.hubUrl === undefined ? {} : { hubUrl: options.hubUrl }),
      repo: { type: 'dataset', name: options.path },
      revision: options.revision,
      cacheDir: options.cacheDir,
    });
  }

  async read(path: string): Promise<Uint8Array> {
    await using file = await this.#files.open(path);
    return await file.readFile();
  }
}

function columnsRepr(columns: readonly string[]): string {
  return `[${columns.map((name) => `'${name}'`).join(', ')}]`;
}

// Dataset.rename_column (datasets/arrow_dataset.py): a copy of the dataset
// with the column renamed in place.
export function renameColumn(
  dataset: Dataset,
  originalColumnName: string,
  newColumnName: string,
): Dataset {
  const columns = dataset.columnNames;
  if (!columns.includes(originalColumnName))
    throw new Error(
      `Original column name ${originalColumnName} not in the dataset. Current columns in the dataset: ${columnsRepr(columns)}`,
    );
  if (columns.includes(newColumnName))
    throw new Error(
      `New column name ${newColumnName} already in the dataset. Please choose a column name which is not already in the dataset. Current columns in the dataset: ${columnsRepr(columns)}`,
    );
  if (newColumnName === '') throw new Error('New column name is empty.');
  const rename = (name: string) =>
    name === originalColumnName ? newColumnName : name;
  return {
    columnNames: columns.map(rename),
    rows: dataset.rows.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([name, value]) => [rename(name), value]),
      ),
    ),
  };
}
