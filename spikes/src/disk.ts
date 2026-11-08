export interface DiskSpdResult {
  bytesRead: number;
  throughputMiBPerSecond: number;
  throughputMBPerSecond: number;
}

const DISKSPD_FLAGS = ['-b1M', '-d15', '-W2', '-o8', '-t1', '-s', '-w0', '-Sh', '-Rxml'] as const;

export function buildDiskSpdArgs(filePath: string): string[] {
  return [...DISKSPD_FLAGS, filePath];
}

function readNumber(xml: string, tagName: string): number | undefined {
  const match = new RegExp(`<${tagName}\\b[^>]*>\\s*([\\d.]+)\\s*</${tagName}>`, 'i').exec(xml);
  if (match === null) return undefined;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : undefined;
}

export function parseDiskSpdXml(xml: string): DiskSpdResult {
  const results = /<Results\b[^>]*>([\s\S]*?)<\/Results>/i.exec(xml)?.[1];
  const testTimeSeconds = results === undefined ? undefined : readNumber(results, 'TestTimeSeconds');
  let bytesRead = 0;

  if (results !== undefined) {
    for (const thread of results.matchAll(/<Thread\b[^>]*>([\s\S]*?)<\/Thread>/gi)) {
      for (const target of thread[1].matchAll(/<Target\b[^>]*>([\s\S]*?)<\/Target>/gi)) {
        const targetReadBytes = readNumber(target[1], 'ReadBytes');
        if (targetReadBytes !== undefined) bytesRead += targetReadBytes;
      }
    }
  }

  const throughputMiBPerSecond = testTimeSeconds === undefined || testTimeSeconds <= 0
    ? undefined
    : bytesRead / 1_048_576 / testTimeSeconds;

  if (bytesRead <= 0 || throughputMiBPerSecond === undefined || throughputMiBPerSecond <= 0) {
    throw new Error('DiskSpd XML is missing read bytes or positive read throughput');
  }
  return {
    bytesRead,
    throughputMiBPerSecond,
    throughputMBPerSecond: bytesRead / 1_000_000 / testTimeSeconds!,
  };
}
