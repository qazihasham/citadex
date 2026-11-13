import { join } from 'node:path';
import { loadConfig } from '../src/config';
import { downloadFile } from '../src/download';

const revision = '3b1f5a9dc3abb32238b053aeb3d823c30afdacbd';
const vaeRevision = 'e7b7dc27f91deacad38e78976d1f2b499d76a294';
const assets = [
  {
    repo: 'leejet/FLUX.2-klein-4B-GGUF', revision,
    source: 'flux-2-klein-4b-Q8_0.gguf',
    destination: ['image', 'flux2-klein-4b', 'flux-2-klein-4b-Q8_0.gguf'],
    bytes: 4_300_629_440,
    sha256: '0bba6951258ec8f92d51114a8fa13e66828297bfff58a738f52729b3ef66fa28',
  },
  {
    repo: 'black-forest-labs/FLUX.2-klein-4B', revision: vaeRevision,
    source: 'vae/diffusion_pytorch_model.safetensors',
    destination: ['image', 'flux2-vae', 'diffusion_pytorch_model.safetensors'],
    bytes: 168_120_878,
    sha256: 'ca70d2202afe6415bdbcb8793ba8cd99fd159cfe6192381504d6c4d3036e0f04',
  },
];

async function main(): Promise<void> {
  const config = loadConfig();
  for (const asset of assets) {
    const url = `https://huggingface.co/${asset.repo}/resolve/${asset.revision}/${asset.source}`;
    const destination = join(config.modelsDir, ...asset.destination);
    const result = await downloadFile(url, destination, { expectedSha256: asset.sha256 });
    if (result.bytes !== asset.bytes) throw new Error(`size mismatch for ${destination}: ${result.bytes}`);
    console.log(JSON.stringify({ path: destination, ...result }));
  }
}

main().catch((error) => {
  console.error(`download:flux2 failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
