export class EngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineError';
  }
}

export interface GithubAsset {
  name: string;
  url: string;
  size: number;
  /** GitHub asset digest, for example `sha256:...`, or null when not published. */
  digest: string | null;
}

export interface GithubRelease {
  tag: string;
  prerelease: boolean;
  draft: boolean;
  publishedAt: string;
  url: string;
  assets: GithubAsset[];
}

export interface EngineSpec {
  /** Engine name, used as the install folder name under `runtimesDir`. */
  name: string;
  repo: string;
  /** Exact tag to install; omit to take the newest release at the time of the run. */
  tag?: string;
  /** Matches the main Windows x64 CUDA zip; capture 1 is its CUDA version. */
  mainAsset: RegExp;
  /** Matches the cudart zip carrying the same CUDA version; capture 1 matches the main capture. */
  cudartAsset: RegExp;
  /** The engine executable the smoke tests run. */
  exeName: string;
  /** Exact assets and published SHA-256 values selected for CIT-6. */
  pinned: { cuda: string; main: { name: string; sha256: string }; cudart: { name: string; sha256: string } };
}

export const ENGINES: EngineSpec[] = [
  {
    name: 'llama.cpp',
    repo: 'ggml-org/llama.cpp',
    tag: 'b12192',
    mainAsset: /^llama-b\d+-bin-win-cuda-(\d+\.\d+)-x64\.zip$/,
    cudartAsset: /^cudart-llama-bin-win-cuda-(\d+\.\d+)-x64\.zip$/,
    exeName: 'llama-server.exe',
    pinned: {
      cuda: '12.4',
      main: { name: 'llama-b12192-bin-win-cuda-12.4-x64.zip', sha256: 'eee3b2516db422259100644e20776106c89cc44910e2cb19b32d8a37ef114693' },
      cudart: { name: 'cudart-llama-bin-win-cuda-12.4-x64.zip', sha256: '8c79a9b226de4b3cacfd1f83d24f962d0773be79f1e7b75c6af4ded7e32ae1d6' },
    },
  },
  {
    name: 'audio.cpp',
    repo: '0xShug0/audio.cpp',
    tag: 'v0.9.4',
    mainAsset: /^audio-v[\d.]+-bin-windows-x64-cuda(\d+\.\d+)\.zip$/,
    cudartAsset: /^audio-v[\d.]+-cudart-windows-x64-cuda(\d+\.\d+)\.zip$/,
    exeName: 'audiocpp_cli.exe',
    pinned: {
      cuda: '12.4',
      main: { name: 'audio-v0.9.4-bin-windows-x64-cuda12.4.zip', sha256: 'e85d829e121a424a960d9ad293536b7ada74ea845b1c12fcf2991ec09a224d1e' },
      cudart: { name: 'audio-v0.9.4-cudart-windows-x64-cuda12.4.zip', sha256: 'efb58667b95bcb32e89ddf87811664e6ffdced3fe7015ddcc077599ed5f44bb2' },
    },
  },
  {
    name: 'stable-diffusion.cpp',
    repo: 'leejet/stable-diffusion.cpp',
    tag: 'master-1056-9234ad8',
    mainAsset: /^sd-master-[0-9a-f]+-bin-win-cuda(\d+)-x64\.zip$/,
    cudartAsset: /^cudart-sd-bin-win-cu(\d+)-x64\.zip$/,
    exeName: 'sd-cli.exe',
    pinned: {
      cuda: '12',
      main: { name: 'sd-master-9234ad8-bin-win-cuda12-x64.zip', sha256: '150edbf5295eb229683f0f5d2ee657aaa90d4ae96c73816329bb5075eeed5171' },
      cudart: { name: 'cudart-sd-bin-win-cu12-x64.zip', sha256: 'fe20366827d357c00797eebb58244dddab7fd9a348d70090c3871004c320f38d' },
    },
  },
];

/**
 * Chooses the CUDA variant to install from the variants a release offers.
 * The rule from CIT-6: prefer the newest CUDA major the driver supports
 * supported by the `nvidia-smi` banner, comparing major and minor. Returns
 * null when no available variant is supported by the driver.
 */
export function pickCudaVariant(available: string[], driverCuda: string): string | null {
  const driverMajor = Number.parseInt(driverCuda.split('.')[0], 10);
  const driverMinor = Number.parseInt(driverCuda.split('.')[1] ?? '0', 10);
  const usable = available
    .map((version) => {
      const [major, minor] = version.split('.').map((part) => Number.parseInt(part, 10));
      return { version, major, minor: Number.isNaN(minor) ? -1 : minor };
    })
    .filter((variant) => variant.major < driverMajor || (variant.major === driverMajor && variant.minor <= driverMinor))
    .sort((a, b) => b.major - a.major || b.minor - a.minor);
  return usable[0]?.version ?? null;
}

export interface SelectedAssets {
  cuda: string;
  main: GithubAsset;
  cudart: GithubAsset | null;
}

/**
 * Selects the main and cudart assets of one release for an engine, applying
 * the CUDA variant rule. Throws `EngineError` when the release has no
 * Windows x64 CUDA build this driver can run.
 */
export function selectAssets(release: GithubRelease, spec: EngineSpec, driverCuda: string): SelectedAssets {
  const variants: { version: string; asset: GithubAsset }[] = [];
  for (const asset of release.assets) {
    const match = spec.mainAsset.exec(asset.name);
    if (match) variants.push({ version: match[1], asset });
  }
  const cuda = pickCudaVariant(variants.map((v) => v.version), driverCuda);
  if (cuda === null) {
    throw new EngineError(
      `release ${release.tag} of ${spec.repo} has no Windows x64 CUDA build the driver (CUDA ${driverCuda}) supports`,
    );
  }
  const main = variants.find((v) => v.version === cuda)!.asset;
  const cudart =
    release.assets.find((asset) => {
      const match = spec.cudartAsset.exec(asset.name);
      return match !== null && match[1] === cuda;
    }) ?? null;
  return { cuda, main, cudart };
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const GITHUB_HEADERS = {
  'User-Agent': 'citadex-spikes',
  Accept: 'application/vnd.github+json',
};

interface RawAsset {
  name: string;
  browser_download_url: string;
  size: number;
  digest?: string | null;
}

interface RawRelease {
  tag_name: string;
  html_url: string;
  prerelease: boolean;
  draft: boolean;
  published_at: string;
  assets: RawAsset[];
}

function mapRelease(raw: RawRelease): GithubRelease {
  return {
    tag: raw.tag_name,
    prerelease: raw.prerelease,
    draft: raw.draft,
    publishedAt: raw.published_at,
    url: raw.html_url,
    assets: raw.assets.map((asset) => ({
      name: asset.name,
      url: asset.browser_download_url,
      size: asset.size,
      digest: asset.digest ?? null,
    })),
  };
}

async function githubJson(url: string, fetchImpl: FetchLike): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImpl(url, { headers: GITHUB_HEADERS });
  } catch (error) {
    throw new EngineError(`could not reach the GitHub API at ${url}: ${(error as Error).message}`);
  }
  if (!response.ok) {
    throw new EngineError(`GitHub API request to ${url} failed with HTTP ${response.status}`);
  }
  return response.json();
}

/** Fetches one release by its exact tag. */
export async function fetchReleaseByTag(
  repo: string,
  tag: string,
  fetchImpl: FetchLike = fetch,
): Promise<GithubRelease> {
  const raw = (await githubJson(
    `https://api.github.com/repos/${repo}/releases/tags/${tag}`,
    fetchImpl,
  )) as RawRelease;
  return mapRelease(raw);
}

/**
 * Finds the newest release (at the time of the run) that offers a usable
 * Windows x64 CUDA build for the engine. Drafts are skipped; prereleases
 * count, because llama.cpp ships its binaries only on prerelease tags.
 */
export async function fetchNewestRelease(
  repo: string,
  spec: EngineSpec,
  driverCuda: string,
  fetchImpl: FetchLike = fetch,
): Promise<GithubRelease> {
  const raw = (await githubJson(
    `https://api.github.com/repos/${repo}/releases?per_page=10`,
    fetchImpl,
  )) as RawRelease[];
  const releases = raw
    .map(mapRelease)
    .filter((release) => !release.draft)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  for (const release of releases) {
    try {
      selectAssets(release, spec, driverCuda);
      return release;
    } catch {
      // No usable assets on this release; try the next older one.
    }
  }
  throw new EngineError(`no release of ${repo} has a Windows x64 CUDA build the driver (CUDA ${driverCuda}) supports`);
}

/** Resolves the release to install: the pinned tag when the spec has one, else the newest. */
export async function resolveRelease(
  spec: EngineSpec,
  driverCuda: string,
  fetchImpl: FetchLike = fetch,
): Promise<GithubRelease> {
  return spec.tag !== undefined
    ? fetchReleaseByTag(spec.repo, spec.tag, fetchImpl)
    : fetchNewestRelease(spec.repo, spec, driverCuda, fetchImpl);
}
