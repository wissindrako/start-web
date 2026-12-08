import { ORPCError } from '@orpc/client';
import { z } from 'zod';

import { pageArgs, zPage, zPageInput, zSortInput } from '@/lib/pagination';

import type { BookSortKey } from '@/features/book/schema';
import { bookSortKeys, zBook, zFormFieldsBook } from '@/features/book/schema';
import { Prisma } from '@/server/db/generated/client';
import { protectedProcedure } from '@/server/orpc';

const tags = ['books'];

export default {
  getAll: protectedProcedure({
    permission: {
      book: ['read'],
    },
  })
    .route({
      method: 'GET',
      path: '/books',
      tags,
    })
    .input(
      z
        .object({
          cursor: z.string().optional(),
          limit: z.coerce.number().int().min(1).max(100).prefault(20),
          searchTerm: z.string().trim().optional().prefault(''),
        })
        .prefault({})
    )
    .output(
      z.object({
        items: z.array(zBook()),
        nextCursor: z.string().optional(),
        total: z.number(),
      })
    )
    .handler(async ({ context, input }) => {
      context.logger.info('Getting books from database');

      const where = {
        OR: [
          {
            title: {
              contains: input.searchTerm,
              mode: 'insensitive' as const,
            },
          },
          {
            author: {
              contains: input.searchTerm,
              mode: 'insensitive' as const,
            },
          },
        ],
      } satisfies Prisma.BookWhereInput;

      const [total, items] = await Promise.all([
        context.db.book.count({
          where,
        }),
        context.db.book.findMany({
          // Get an extra item at the end which we'll use as next cursor
          take: input.limit + 1,
          cursor: input.cursor ? { id: input.cursor } : undefined,
          orderBy: {
            title: 'asc',
          },
          where,
          include: { genre: true },
        }),
      ]);

      let nextCursor: typeof input.cursor | undefined = undefined;
      if (items.length > input.limit) {
        const nextItem = items.pop();
        nextCursor = nextItem?.id;
      }

      return {
        items,
        nextCursor,
        total,
      };
    }),

  // The same books, a numbered page at a time (the books screen)
  getPage: protectedProcedure({
    permission: {
      book: ['read'],
    },
  })
    .route({
      method: 'GET',
      path: '/books/page',
      tags,
    })
    .input(
      zPageInput()
        .extend(zSortInput(bookSortKeys).shape)
        .extend({
          searchTerm: z.string().trim().optional().prefault(''),
        })
        .prefault({})
    )
    .output(zPage(zBook()))
    .handler(async ({ context, input }) => {
      const where: Prisma.BookWhereInput = input.searchTerm
        ? {
            OR: [
              {
                title: {
                  contains: input.searchTerm,
                  mode: 'insensitive',
                },
              },
              {
                author: {
                  contains: input.searchTerm,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {};
      const dir = input.sortDesc ? 'desc' : 'asc';
      const sortOrder: Record<
        BookSortKey,
        Prisma.BookOrderByWithRelationInput
      > = {
        title: { title: dir },
        author: { author: dir },
      };

      const [total, items] = await Promise.all([
        context.db.book.count({ where }),
        context.db.book.findMany({
          where,
          include: { genre: true },
          // Stable: the title and the id break ties, so pages never repeat a row
          orderBy: [
            ...(input.sortBy ? [sortOrder[input.sortBy]] : []),
            { title: 'asc' },
            { id: 'asc' },
          ],
          ...pageArgs(input),
        }),
      ]);
      return { items, total, page: input.page, pageSize: input.pageSize };
    }),

  getById: protectedProcedure({
    permission: {
      book: ['read'],
    },
  })
    .route({
      method: 'GET',
      path: '/books/{id}',
      tags,
    })
    .input(
      z.object({
        id: z.string(),
      })
    )
    .output(zBook())
    .handler(async ({ context, input }) => {
      context.logger.info('Getting book');
      const book = await context.db.book.findUnique({
        where: { id: input.id },
        include: { genre: true },
      });

      if (!book) {
        context.logger.warn('Unable to find book with the provided input');
        throw new ORPCError('NOT_FOUND');
      }

      return book;
    }),

  create: protectedProcedure({
    permission: {
      book: ['create'],
    },
  })
    .route({
      method: 'POST',
      path: '/books',
      tags,
    })
    .input(zFormFieldsBook())
    .output(zBook())
    .handler(async ({ context, input }) => {
      context.logger.info('Create book');
      return await context.db.book.create({
        data: {
          title: input.title,
          author: input.author,
          genreId: input.genreId ?? undefined,
          publisher: input.publisher,
          coverId: input.coverId,
        },
      });
    }),

  updateById: protectedProcedure({
    permission: {
      book: ['update'],
    },
  })
    .route({
      method: 'POST',
      path: '/books/{id}',
      tags,
    })
    .input(zFormFieldsBook().extend({ id: z.string() }))
    .output(zBook())
    .handler(async ({ context, input }) => {
      context.logger.info('Update book');
      return await context.db.book.update({
        where: { id: input.id },
        data: {
          title: input.title,
          author: input.author,
          genreId: input.genreId,
          publisher: input.publisher ?? null,
          coverId: input.coverId ?? null,
        },
      });
    }),

  deleteById: protectedProcedure({
    permission: {
      book: ['delete'],
    },
  })
    .route({
      method: 'DELETE',
      path: '/books/{id}',
      tags,
    })
    .input(
      zBook().pick({
        id: true,
      })
    )
    .output(z.void())
    .handler(async ({ context, input }) => {
      context.logger.info('Delete book');
      await context.db.book.delete({
        where: { id: input.id },
      });
    }),
};
