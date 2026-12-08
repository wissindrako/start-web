import { cn } from '@/lib/tailwind/utils';

/** Plain table pieces, styled like the DataList (border, rows, hover) */

export const Table = ({
  className,
  ...props
}: React.TableHTMLAttributes<HTMLTableElement>) => (
  <div className="relative w-full overflow-x-auto rounded-sm border bg-white dark:bg-neutral-900">
    {/* eslint-disable-next-line sonarjs/table-header -- the header comes in the children */}
    <table
      className={cn('w-full caption-bottom border-collapse text-sm', className)}
      {...props}
    />
  </div>
);

export const TableHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) => (
  <thead
    className={cn('bg-neutral-50 dark:bg-white/5 [&_tr]:border-b', className)}
    {...props}
  />
);

export const TableBody = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) => (
  <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />
);

export const TableRow = ({
  className,
  withHover,
  ...props
}: React.HTMLAttributes<HTMLTableRowElement> & { withHover?: boolean }) => (
  <tr
    className={cn(
      'relative border-b transition-colors',
      withHover && 'hover:bg-neutral-50 dark:hover:bg-white/5',
      className
    )}
    {...props}
  />
);

export const TableHead = ({
  className,
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement>) => (
  <th
    className={cn(
      'h-9 px-3 text-left align-middle text-xs font-medium whitespace-nowrap text-muted-foreground',
      className
    )}
    {...props}
  />
);

export const TableCell = ({
  className,
  ...props
}: React.TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className={cn('px-3 py-2 align-middle', className)} {...props} />
);
