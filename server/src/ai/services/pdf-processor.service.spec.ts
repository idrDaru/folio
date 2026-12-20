import { describe, expect, it, jest } from '@jest/globals';
import { Prisma } from '../../generated/prisma/client';
import { PdfProcessorService } from './pdf-processor.service';
import type { ExtractionService } from './extraction.service';
import type { ChunkingService } from './chunking.service';
import type { IEmbeddingService } from '../interfaces/embedding-service.interface';
import type { PrismaService } from '../../prisma/prisma.service';
import type { Chunk } from '../interfaces/chunking-service.interface';

jest.mock('./extraction.service', () => ({ ExtractionService: class {} }));
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));

const datasetId = '11111111-1111-4111-8111-111111111111';
const text = "Customer's note'); DROP TABLE anything; --\n第二页";
const chunks: Chunk[] = [
  { id: 1, page: 2, text: 'Later page' },
  { id: 2, page: 1, text },
];

function setup(
  vectors = [
    [0.1, -0.2],
    [0.3, 0.4],
  ],
  inputChunks = chunks,
) {
  const execute = jest
    .fn<(query: Prisma.Sql) => Promise<number>>()
    .mockResolvedValue(inputChunks.length);
  const embed = jest
    .fn<IEmbeddingService['embedContent']>()
    .mockResolvedValue({ vector: vectors });
  const service = new PdfProcessorService(
    {
      extract: jest
        .fn<ExtractionService['extract']>()
        .mockResolvedValue({ pages: [{ num: 1, text }] } as Awaited<
          ReturnType<ExtractionService['extract']>
        >),
    } as unknown as ExtractionService,
    {
      chunk: jest
        .fn<ChunkingService['chunk']>()
        .mockReturnValue([...inputChunks]),
    },
    { embedContent: embed },
    { $executeRaw: execute } as unknown as PrismaService,
  );
  return { service, execute, embed };
}

describe('PDF chunk SQL insertion', () => {
  it('inserts ordered chunks with bound values, generated IDs, and schema column names', async () => {
    const { service, execute, embed } = setup();
    await service.processPdf({
      src: 'https://storage.test/document.pdf',
      datasetId,
    });
    expect(embed).toHaveBeenCalledWith({ input: [text, 'Later page'] });
    expect(execute).toHaveBeenCalledTimes(1);
    const [strings, ...parameters] = execute.mock.calls[0] as unknown as [
      TemplateStringsArray,
      ...unknown[],
    ];
    const query = Prisma.sql(strings, ...parameters);
    expect(query.text).toContain('INSERT INTO public."DatasetChunk"');
    for (const column of [
      'id',
      'updatedAt',
      'chunkIndex',
      'datasetId',
      'text',
      'embedding',
    ])
      expect(query.text).toContain(`"${column}"`);
    expect(query.text).not.toMatch(/BEGIN|COMMIT/);
    expect(query.text).not.toContain(text);
    expect(query.text).not.toContain(datasetId);
    expect(query.text).toContain('::uuid');
    expect(query.text).toContain('::vector');
    expect(query.text).not.toContain('"tokenCount"');
    expect(query.values).toHaveLength(10);
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    expect(query.values[0]).toMatch(uuid);
    expect(query.values[5]).toMatch(uuid);
    expect(query.values[0]).not.toBe(query.values[5]);
    expect(query.values.slice(1, 5)).toEqual([
      0,
      datasetId,
      text,
      '[0.1,-0.2]',
    ]);
    expect(query.values.slice(6)).toEqual([
      1,
      datasetId,
      'Later page',
      '[0.3,0.4]',
    ]);
  });

  it('does not issue an empty INSERT or embedding request when there are no chunks', async () => {
    const { service, execute, embed } = setup([], []);
    await service.processPdf({
      src: 'https://storage.test/document.pdf',
      datasetId,
    });
    expect(execute).not.toHaveBeenCalled();
    expect(embed).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'missing embeddings', vectors: [[0.1, 0.2]] },
    { name: 'empty vectors', vectors: [[], []] },
    { name: 'inconsistent dimensions', vectors: [[0.1, 0.2], [0.3]] },
    {
      name: 'non-finite values',
      vectors: [
        [0.1, NaN],
        [0.3, Infinity],
      ],
    },
  ])('rejects $name before writing any rows', async ({ vectors }) => {
    const { service, execute } = setup(vectors);
    await expect(
      service.processPdf({
        src: 'https://storage.test/document.pdf',
        datasetId,
      }),
    ).rejects.toThrow(/embedding/i);
    expect(execute).not.toHaveBeenCalled();
  });

  it('propagates database insertion failures', async () => {
    const { service, execute } = setup();
    execute.mockRejectedValueOnce(new Error('Database unavailable'));
    await expect(
      service.processPdf({
        src: 'https://storage.test/document.pdf',
        datasetId,
      }),
    ).rejects.toThrow('Database unavailable');
  });
});
