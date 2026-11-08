import { describe, expect, it } from 'vitest';
import { buildDiskSpdArgs, parseDiskSpdXml } from '../src/disk';

describe('buildDiskSpdArgs', () => {
  it('requests an unbuffered sequential read report for the supplied file', () => {
    expect(buildDiskSpdArgs('C:\\models\\gemma.gguf')).toEqual([
      '-b1M', '-d15', '-W2', '-o8', '-t1', '-s', '-w0', '-Sh', '-Rxml',
      'C:\\models\\gemma.gguf',
    ]);
  });
});

describe('parseDiskSpdXml', () => {
  it('sums thread target read bytes and computes throughput from test duration', () => {
    const sample = `<?xml version="1.0"?>
<Profile><Target><Path>D:\\profile.gguf</Path></Target></Profile>
<Results><TimeSpan><TestTimeSeconds>3.01</TestTimeSeconds></TimeSpan>
  <Thread><Id>0</Id><Target><Path>D:\\one.gguf</Path><BytesCount>330301440</BytesCount><FileSize>8589934592</FileSize><IOCount>315</IOCount><ReadBytes>330301440</ReadBytes><ReadCount>315</ReadCount><WriteBytes>0</WriteBytes></Target></Thread>
  <Thread><Id>1</Id><Target><Path>D:\\two.gguf</Path><BytesCount>330301440</BytesCount><FileSize>8589934592</FileSize><IOCount>315</IOCount><ReadBytes>330301440</ReadBytes><ReadCount>315</ReadCount><WriteBytes>0</WriteBytes></Target></Thread>
</Results>`;

    expect(parseDiskSpdXml(sample)).toEqual({
      bytesRead: 660_602_880,
      throughputMiBPerSecond: 660_602_880 / 3.01 / 1_048_576,
      throughputMBPerSecond: 660_602_880 / 3.01 / 1_000_000,
    });
  });

  it('rejects reports without read bytes or a positive test duration', () => {
    expect(() => parseDiskSpdXml('<Results><TimeSpan><TestTimeSeconds>3</TestTimeSeconds></TimeSpan></Results>'))
      .toThrow(/read bytes|throughput/i);
    expect(() => parseDiskSpdXml('<Results><TimeSpan><TestTimeSeconds>0</TestTimeSeconds></TimeSpan><Thread><Target><ReadBytes>1</ReadBytes></Target></Thread></Results>'))
      .toThrow(/read bytes|throughput/i);
  });
});
