import { parseModelOption, runGroundingCheck } from '../src/grounding-check';

async function main(): Promise<void> {
  const option = parseModelOption(process.argv.slice(2));
  const models = option === 'all' ? ['gemma', 'qwen'] as const : [option];
  const written = await runGroundingCheck([...models]);
  console.log(JSON.stringify(written, null, 2));
}

main().catch((error) => {
  console.error(`grounding:check failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
