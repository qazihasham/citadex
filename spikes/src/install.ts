import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { run } from './proc';
import { loadConfig } from './config';
import { queryDriverCudaVersion } from './cuda';
import { downloadFile, sha256File } from './download';
import { ENGINES, EngineError, pickCudaVariant } from './engines';
import { readLock, verifyInstalled, writeLock, type LockEntry } from './lockfile';

/** Returns the expected executable path relative to an extracted engine folder. */
export function findExecutable(root: string, exeName: string): string | null {
  for (const entry of readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(root, entry.name);
    if (entry.isFile() && entry.name.toLowerCase() === exeName.toLowerCase()) return relative(root, path);
    if (entry.isDirectory()) {
      const nested = findExecutable(path, exeName);
      if (nested !== null) return join(entry.name, nested);
    }
  }
  return null;
}

async function extractArchive(zipPath: string, destination: string): Promise<void> {
  const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
  const command = `Expand-Archive -LiteralPath ${quote(resolve(zipPath))} -DestinationPath ${quote(resolve(destination))} -Force`;
  const result = await run('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command], {
    timeoutMs: 10 * 60_000,
  });
  if (result.timedOut || result.code !== 0) {
    const reason = result.timedOut ? 'timed out' : `exited with code ${result.code}`;
    throw new Error(`could not extract ${zipPath}: PowerShell ${reason}: ${(result.stderr || result.stdout).trim()}`);
  }
}

async function runEngineHelp(executable: string, engineDir: string, cudartDir: string): Promise<void> {
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [dirname(executable), cudartDir, engineDir, env[pathKey]].filter(Boolean).join(';');
  for (const argument of ['--help', '--version']) {
    const result = await run(executable, [argument], { cwd: engineDir, timeoutMs: 60_000, env });
    if (!result.timedOut && result.code === 0) return;
  }
  throw new Error(`${executable} failed with both --help and --version`);
}

/** Downloads, verifies, extracts and smoke checks each pinned engine. */
export async function installEngines(configPath?: string): Promise<string[]> {
  const config = loadConfig(configPath);
  const driverCuda = await queryDriverCudaVersion();
  const lock = readLock();
  const output: string[] = [];

  for (const spec of ENGINES) {
    const tag = spec.tag;
    if (tag === undefined) throw new EngineError(`${spec.name} has no pinned release tag`);
    if (pickCudaVariant([spec.pinned.cuda], driverCuda) === null) {
      throw new EngineError(`${spec.name} CUDA ${spec.pinned.cuda} build is not supported by driver CUDA ${driverCuda}`);
    }

    const installDir = join(spec.name, tag);
    const existing = lock.engines[spec.name];
    const matchesPins = existing !== undefined &&
      existing.tag === tag &&
      existing.installDir === installDir &&
      existing.cuda.chosen === spec.pinned.cuda &&
      existing.exe.toLowerCase().endsWith(spec.exeName.toLowerCase()) &&
      [spec.pinned.main, spec.pinned.cudart].every((pinned) =>
        existing.assets.some((asset) =>
          asset.name === pinned.name &&
          asset.sha256 === pinned.sha256 &&
          asset.url === `https://github.com/${spec.repo}/releases/download/${tag}/${pinned.name}`,
        ),
      );
    const verified = matchesPins ? await verifyInstalled(existing, config.runtimesDir) : { ok: false as const, error: 'not pinned' };
    let skipped = verified.ok;
    let entry: LockEntry;

    if (skipped) {
      entry = existing!;
    } else {
      const engineDir = join(config.runtimesDir, installDir);
      const cudartFolder = 'cudart-runtime';
      const cudartDir = join(engineDir, cudartFolder);
      const pinnedAssets = [spec.pinned.main, spec.pinned.cudart];
      const downloaded = [];
      for (const asset of pinnedAssets) {
        const url = `https://github.com/${spec.repo}/releases/download/${tag}/${asset.name}`;
        const target = join(engineDir, asset.name);
        const alreadyValid = existsSync(target) && (await sha256File(target)) === asset.sha256;
        if (!alreadyValid && existsSync(target)) rmSync(target, { force: true });
        const result = alreadyValid ? null : await downloadFile(url, target, { expectedSha256: asset.sha256 });
        downloaded.push({
          name: asset.name,
          url,
          size: result?.bytes ?? statSync(target).size,
          sha256: asset.sha256,
          sha256Source: 'github-digest' as const,
        });
        await extractArchive(target, asset === spec.pinned.main ? engineDir : cudartDir);
      }

      const executableRel = findExecutable(engineDir, spec.exeName);
      if (executableRel === null) {
        throw new Error(`${spec.name} archive extraction did not produce expected executable ${spec.exeName}`);
      }
      entry = {
        repo: spec.repo,
        tag,
        releaseUrl: `https://github.com/${spec.repo}/releases/tag/${tag}`,
        cuda: { chosen: spec.pinned.cuda, driverReports: driverCuda },
        assets: downloaded,
        installDir,
        exe: join(installDir, executableRel),
        dllDirs: [join(installDir, cudartFolder)],
        installedAt: new Date().toISOString(),
      };
      lock.engines[spec.name] = entry;
      writeLock(lock);
    }

    const exePath = join(config.runtimesDir, entry.exe);
    const cudartDir = join(config.runtimesDir, entry.dllDirs[0]);
    await runEngineHelp(exePath, join(config.runtimesDir, entry.installDir), cudartDir);
    output.push(`${spec.name}: ${skipped ? 'already installed and verified' : 'installed and verified'}; ${spec.exeName} --help/--version passed`);
  }
  return output;
}
