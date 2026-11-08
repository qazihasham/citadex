import { describe, it, expect } from 'vitest';
import { parseCudaVersion, queryDriverCudaVersion, CudaVersionError } from '../src/cuda';

// Recorded on this machine (RTX 4070, driver 595.79) by running plain `nvidia-smi`.
// Only the header lines matter; the first table line carries the CUDA version.
const RECORDED_BANNER = [
  'Sun Nov  8 02:33:46 2026       ',
  '+-----------------------------------------------------------------------------------------+',
  '| NVIDIA-SMI 595.79                 Driver Version: 595.79         CUDA Version: 13.2     |',
  '+-----------------------------------------+------------------------+----------------------+',
  '| GPU  Name                             TDP/W     Persistence-M | Bus-Id        Disp.A |',
  '|   0  NVIDIA GeForce RTX 4070           200W                  On | 00000000:06:00.0  On |',
  '',
].join('\r\n');

describe('parseCudaVersion', () => {
  it('parses the CUDA version the driver reports from the recorded banner', () => {
    expect(parseCudaVersion(RECORDED_BANNER)).toBe('13.2');
  });

  it('throws on output without a CUDA Version field', () => {
    expect(() => parseCudaVersion('NVIDIA-SMI 535.104   Driver Version: 535.104\r\n')).toThrow(
      CudaVersionError,
    );
    expect(() => parseCudaVersion('')).toThrow(CudaVersionError);
  });
});

describe('queryDriverCudaVersion', () => {
  it('rejects with a clear error when nvidia-smi is missing', async () => {
    await expect(queryDriverCudaVersion('cit6-definitely-missing-exe')).rejects.toThrow(
      CudaVersionError,
    );
    await expect(queryDriverCudaVersion('cit6-definitely-missing-exe')).rejects.toThrow(
      /cit6-definitely-missing-exe/,
    );
  });
});
