import { installEngines } from '../src/install';

try {
  for (const line of await installEngines()) console.log(line);
} catch (error) {
  console.error(`Engine installation failed: ${(error as Error).message}`);
  process.exitCode = 1;
}
