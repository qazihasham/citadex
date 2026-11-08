import { describe, it, expect, vi } from 'vitest';
import {
  ENGINES,
  pickCudaVariant,
  selectAssets,
  fetchReleaseByTag,
  fetchNewestRelease,
  EngineError,
  type GithubRelease,
} from '../src/engines';

// Asset names recorded from the GitHub API on 2026-11-08 (see CIT-6 recon).
const LLAMA_B12192_ASSETS = [
  'llama-b12192-bin-ubuntu-cuda-13.5-x64.tar.gz',
  'cudart-llama-b12192-bin-ubuntu-cuda-13.5-x64.tar.gz',
  'llama-b12192-bin-win-cpu-x64.zip',
  'llama-b12192-bin-win-vulkan-x64.zip',
  'llama-b12192-bin-win-sycl-x64.zip',
  'llama-b12192-bin-win-openvino-2026.4.1-x64.zip',
  'llama-b12192-bin-win-cuda-12.4-x64.zip',
  'llama-b12192-bin-win-cuda-13.5-x64.zip',
  'cudart-llama-bin-win-cuda-12.4-x64.zip',
  'cudart-llama-bin-win-cuda-13.5-x64.zip',
  'cudart-llama-bin-win-cuda-13.5-arm64.zip',
  'llama-b12192-ui.tar.gz',
  'llama-b12192-xcframework.zip',
];

const AUDIO_V094_ASSETS = [
  'audio-v0.9.4-bin-macos-arm64-metal.tar.gz',
  'audio-v0.9.4-bin-ubuntu-x64-cuda12.8-colab.tar.gz',
  'audio-v0.9.4-bin-windows-x64-cpu.zip',
  'audio-v0.9.4-bin-windows-x64-cpu-portable.zip',
  'audio-v0.9.4-bin-windows-x64-vulkan.zip',
  'audio-v0.9.4-bin-windows-x64-vulkan-portable.zip',
  'audio-v0.9.4-bin-windows-x64-cuda12.4.zip',
  'audio-v0.9.4-bin-windows-x64-cuda13.3.zip',
  'audio-v0.9.4-bin-windows-x64-rocm10.0.0-test.zip',
  'audio-v0.9.4-cudart-windows-x64-cuda12.4.zip',
  'audio-v0.9.4-cudart-windows-x64-cuda13.3.zip',
  'audio-v0.9.4-lib-windows-x64-cuda13.3.zip',
  'audio-v0.9.4-server-config-examples.zip',
];

const SD_MASTER_ASSETS = [
  'sd-master-9234ad8-bin-Darwin-macOS-26.7.2-arm64.zip',
  'sd-master-9234ad8-bin-Linux-Ubuntu-24.04-x86_64-rocm-10.1.0.zip',
  'sd-master-9234ad8-bin-Linux-Ubuntu-26.04-x86_64-vulkan.zip',
  'sd-master-9234ad8-bin-win-cpu-x64.zip',
  'sd-master-9234ad8-bin-win-cuda12-x64.zip',
  'sd-master-9234ad8-bin-win-rocm-10.1.0-x64.zip',
  'sd-master-9234ad8-bin-win-vulkan-x64.zip',
  'cudart-sd-bin-win-cu12-x64.zip',
];

function release(tag: string, names: string[], publishedAt: string, extra: Partial<GithubRelease> = {}): GithubRelease {
  return {
    tag,
    prerelease: false,
    draft: false,
    publishedAt,
    url: `https://github.com/x/y/releases/tag/${tag}`,
    assets: names.map((name) => ({
      name,
      url: `https://github.com/x/y/releases/download/${tag}/${name}`,
      size: 1000,
      digest: `sha256:${'a'.repeat(64)}`,
    })),
    ...extra,
  };
}

const LLAMA = release('b12192', LLAMA_B12192_ASSETS, '2026-11-07T21:28:25Z', { prerelease: true });
const AUDIO = release('v0.9.4', AUDIO_V094_ASSETS, '2026-11-05T06:09:01Z');
const SD = release('master-1056-9234ad8', SD_MASTER_ASSETS, '2026-11-07T17:28:53Z');

describe('engine specs', () => {
  it('covers the three engines with the right repos and pins', () => {
    expect(ENGINES.map((e) => e.name)).toEqual(['llama.cpp', 'audio.cpp', 'stable-diffusion.cpp']);
    const llama = ENGINES[0];
    expect(llama.repo).toBe('ggml-org/llama.cpp');
    expect(llama.tag).toBe('b12192');
    expect(llama.exeName).toBe('llama-server.exe');
    expect(llama.pinned).toEqual({
      cuda: '12.4',
      main: { name: 'llama-b12192-bin-win-cuda-12.4-x64.zip', sha256: 'eee3b2516db422259100644e20776106c89cc44910e2cb19b32d8a37ef114693' },
      cudart: { name: 'cudart-llama-bin-win-cuda-12.4-x64.zip', sha256: '8c79a9b226de4b3cacfd1f83d24f962d0773be79f1e7b75c6af4ded7e32ae1d6' },
    });
    const audio = ENGINES[1];
    expect(audio.repo).toBe('0xShug0/audio.cpp');
    expect(audio.tag).toBe('v0.9.4');
    expect(audio.exeName).toBe('audiocpp_cli.exe');
    expect(audio.pinned.main.sha256).toBe('e85d829e121a424a960d9ad293536b7ada74ea845b1c12fcf2991ec09a224d1e');
    expect(audio.pinned.cudart.sha256).toBe('efb58667b95bcb32e89ddf87811664e6ffdced3fe7015ddcc077599ed5f44bb2');
    const sd = ENGINES[2];
    expect(sd.repo).toBe('leejet/stable-diffusion.cpp');
    expect(sd.tag).toBe('master-1056-9234ad8');
    expect(sd.exeName).toBe('sd-cli.exe');
    expect(sd.pinned.main.sha256).toBe('150edbf5295eb229683f0f5d2ee657aaa90d4ae96c73816329bb5075eeed5171');
    expect(sd.pinned.cudart.sha256).toBe('fe20366827d357c00797eebb58244dddab7fd9a348d70090c3871004c320f38d');
  });
});

describe('pickCudaVariant', () => {
  it('rejects CUDA minors newer than the driver and chooses 12.4 for 13.2', () => {
    expect(pickCudaVariant(['12.4', '13.1', '13.5'], '13.2')).toBe('13.1');
  });

  it('rejects CUDA 12.4 when the driver reports only CUDA 12.0', () => {
    expect(pickCudaVariant(['12.4', '13.5'], '12.0')).toBeNull();
  });

  it('uses the only available variant when there is just one (sd.cpp ships cuda12 only)', () => {
    expect(pickCudaVariant(['12'], '13.2')).toBe('12');
  });

  it('returns null when no variant is new enough for the driver', () => {
    expect(pickCudaVariant(['13.5'], '11.8')).toBeNull();
  });
});

describe('selectAssets', () => {
  it('selects the pinned CUDA 12.4 llama.cpp pair on a CUDA 13.2 driver', () => {
    const selected = selectAssets(LLAMA, ENGINES[0], '13.2');

    expect(selected.cuda).toBe('12.4');
    expect(selected.main.name).toBe('llama-b12192-bin-win-cuda-12.4-x64.zip');
    expect(selected.cudart?.name).toBe('cudart-llama-bin-win-cuda-12.4-x64.zip');
  });

  it('selects the CUDA 12.4 audio.cpp pair on a CUDA 13.2 driver', () => {
    const selected = selectAssets(AUDIO, ENGINES[1], '13.2');

    expect(selected.cuda).toBe('12.4');
    expect(selected.main.name).toBe('audio-v0.9.4-bin-windows-x64-cuda12.4.zip');
    expect(selected.cudart?.name).toBe('audio-v0.9.4-cudart-windows-x64-cuda12.4.zip');
  });

  it('selects the only CUDA build for stable-diffusion.cpp and pairs its cudart', () => {
    const selected = selectAssets(SD, ENGINES[2], '13.2');

    expect(selected.cuda).toBe('12');
    expect(selected.main.name).toBe('sd-master-9234ad8-bin-win-cuda12-x64.zip');
    expect(selected.cudart?.name).toBe('cudart-sd-bin-win-cu12-x64.zip');
  });

  it('throws a clear error when the release has no matching CUDA build', () => {
    const cpuOnly = release('v1', ['llama-v1-bin-win-cpu-x64.zip', 'llama-v1-bin-win-vulkan-x64.zip'], '2026-11-07T00:00:00Z');
    expect(() => selectAssets(cpuOnly, ENGINES[0], '13.2')).toThrow(EngineError);
    expect(() => selectAssets(cpuOnly, ENGINES[0], '13.2')).toThrow(/no Windows x64 CUDA/i);
  });
});

describe('fetchReleaseByTag / fetchNewestRelease', () => {
  const jsonResponse = (status: number, body: unknown) =>
    ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

  it('fetches a release by its exact tag and maps the fields', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        tag_name: 'v0.9.4',
        html_url: 'https://github.com/0xShug0/audio.cpp/releases/tag/v0.9.4',
        prerelease: false,
        draft: false,
        published_at: '2026-11-05T06:09:01Z',
        assets: [
          {
            name: 'audio-v0.9.4-bin-windows-x64-cuda13.3.zip',
            browser_download_url: 'https://example.com/audio.zip',
            size: 279188412,
            digest: 'sha256:' + 'b'.repeat(64),
          },
        ],
      }),
    );

    const fetched = await fetchReleaseByTag('0xShug0/audio.cpp', 'v0.9.4', fetchImpl);

    expect(fetchImpl).toHaveBeenCalledWith(
      'https://api.github.com/repos/0xShug0/audio.cpp/releases/tags/v0.9.4',
      expect.objectContaining({ headers: expect.objectContaining({ 'User-Agent': 'citadex-spikes' }) }),
    );
    expect(fetched.tag).toBe('v0.9.4');
    expect(fetched.assets[0]).toEqual({
      name: 'audio-v0.9.4-bin-windows-x64-cuda13.3.zip',
      url: 'https://example.com/audio.zip',
      size: 279188412,
      digest: 'sha256:' + 'b'.repeat(64),
    });
  });

  it('fails clearly on a 404 tag', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(404, { message: 'Not Found' }));
    await expect(fetchReleaseByTag('0xShug0/audio.cpp', 'v9.9.9', fetchImpl)).rejects.toThrow(EngineError);
    await expect(fetchReleaseByTag('0xShug0/audio.cpp', 'v9.9.9', fetchImpl)).rejects.toThrow(/v9.9.9/);
  });

  it('picks the newest release that actually has usable assets', async () => {
    // Newest llama.cpp "release" (v0.9.0) carries no Windows CUDA zip; the
    // usable newest is the b12192 prerelease, recorded on 2026-11-08.
    const rawAsset = (name: string) => ({
      name,
      browser_download_url: `https://example.com/${name}`,
      size: 1000,
      digest: 'sha256:' + 'a'.repeat(64),
    });
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(200, [
        {
          tag_name: 'v0.9.0',
          html_url: 'u',
          prerelease: false,
          draft: false,
          published_at: '2026-11-04T13:08:06Z',
          assets: [rawAsset('nightly-tag.txt')],
        },
        {
          tag_name: 'b12192',
          html_url: 'u',
          prerelease: true,
          draft: false,
          published_at: '2026-11-07T21:28:25Z',
          assets: LLAMA_B12192_ASSETS.map(rawAsset),
        },
        {
          tag_name: 'b12191',
          html_url: 'u',
          prerelease: true,
          draft: false,
          published_at: '2026-11-07T21:11:11Z',
          assets: LLAMA_B12192_ASSETS.map(rawAsset),
        },
      ]),
    );

    const newest = await fetchNewestRelease('ggml-org/llama.cpp', ENGINES[0], '13.2', fetchImpl);

    expect(newest.tag).toBe('b12192');
  });
});
