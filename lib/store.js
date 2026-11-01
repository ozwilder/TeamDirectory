import { mkdir, readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { emptyDirectory, validateDirectory } from './schema.js';

export class ConflictError extends Error {}

export class DirectoryStore {
  #queue = Promise.resolve();
  constructor(file) { this.file = file; }

  async initialize() {
    await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
    try { await this.read(); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await writeFile(this.file, JSON.stringify(emptyDirectory(), null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    }
  }

  async read() {
    return validateDirectory(JSON.parse(await readFile(this.file, 'utf8')));
  }

  update(input) {
    const operation = this.#queue.then(async () => {
      const data = validateDirectory(input);
      const current = await this.read();
      if (data.revision !== current.revision) throw new ConflictError('This directory changed in another tab. Reload the page before saving.');
      data.revision = current.revision + 1;
      data.updatedAt = new Date().toISOString();
      const temporary = `${this.file}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
        await rename(temporary, this.file);
      } catch (error) {
        try { await unlink(temporary); }
        catch (cleanupError) {
          if (cleanupError.code !== 'ENOENT') console.error('Unable to remove an incomplete save:', cleanupError);
        }
        throw error;
      }
      return data;
    });
    // Keep the queue usable after a rejected save; the caller still receives the original rejection.
    this.#queue = operation.catch(() => {});
    return operation;
  }
}
