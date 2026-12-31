import { useMutation, useQueryClient } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { orpc } from '@/lib/orpc/client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

import { Field, fmt, NativeSelect } from '@/features/movilidad/manager/ui';
import { zNumeroContrato } from '@/features/movilidad/schema';
import type { Outputs } from '@/server/router';

export type Contrato = Outputs['movilidad']['contratosPagina']['items'][number];

type Row = {
  persona: Contrato;
  numero: string;
  denominacion: string;
  dependenciaId: string;
  desde: string;
  hasta: string;
};

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();

/** What the server found wrong, by person */
const problemsOf = (error: unknown) =>
  (
    error as {
      data?: { problems?: { personaId: string; message: string }[] };
    }
  ).data?.problems ?? [];

/**
 * The next contract of the marked people, one line each: number, dates, post
 * and dependency (these two, as in the previous one). All or none are saved
 */
export const FormContratos = (props: {
  personas: Contrato[];
  dependencias: { id: string; nombre: string }[];
  onClose: () => void;
  onSaved: () => void;
}) => {
  const { t } = useTranslation(['movilidad']);
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<Row[]>(() =>
    props.personas.map((persona) => ({
      persona,
      numero: '',
      denominacion: persona.denominacion,
      dependenciaId: persona.dependencia.id,
      desde: '',
      hasta: '',
    }))
  );
  const [todos, setTodos] = useState({ desde: '', hasta: '' });
  const [problems, setProblems] = useState<
    { personaId: string; message: string }[]
  >([]);

  const change = (personaId: string, patch: Partial<Row>) => {
    setRows((current) =>
      current.map((row) =>
        row.persona.id === personaId ? { ...row, ...patch } : row
      )
    );
    setProblems((current) =>
      current.filter((item) => item.personaId !== personaId)
    );
  };

  const guardar = useMutation(
    orpc.movilidad.crearContratos.mutationOptions({
      onSuccess: async ({ creados }) => {
        await queryClient.invalidateQueries({ queryKey: orpc.movilidad.key() });
        toast.success(t('movilidad:contratos.form.saved', { count: creados }));
        props.onSaved();
      },
      onError: (error) => {
        setProblems(problemsOf(error));
        toast.error(error.message || t('movilidad:contratos.form.error'));
      },
    })
  );

  const validNumber = (value: string) =>
    zNumeroContrato().safeParse(value).success;
  const valid =
    !!rows.length &&
    rows.every(
      (row) =>
        validNumber(row.numero) &&
        !!row.denominacion.trim() &&
        !!row.dependenciaId &&
        !!row.desde &&
        row.hasta >= row.desde
    );

  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t('movilidad:contratos.form.title')}</DialogTitle>
          <DialogDescription>
            {t('movilidad:contratos.form.help')}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="-mx-1 flex max-h-[65vh] flex-col gap-4 overflow-y-auto px-1">
          {rows.length > 1 && (
            <div className="flex flex-wrap items-end gap-3 rounded-md border bg-muted/50 p-3">
              <span className="text-sm font-medium">
                {t('movilidad:contratos.form.all')}
              </span>
              <Field label={t('movilidad:contratos.form.from')}>
                <Input
                  type="date"
                  size="sm"
                  className="w-40"
                  value={todos.desde}
                  onChange={(event) =>
                    setTodos({ ...todos, desde: event.target.value })
                  }
                />
              </Field>
              <Field label={t('movilidad:contratos.form.to')}>
                <Input
                  type="date"
                  size="sm"
                  className="w-40"
                  value={todos.hasta}
                  onChange={(event) =>
                    setTodos({ ...todos, hasta: event.target.value })
                  }
                />
              </Field>
              <Button
                size="sm"
                variant="secondary"
                disabled={!todos.desde && !todos.hasta}
                onClick={() => {
                  setProblems([]);
                  setRows((current) =>
                    current.map((row) => ({
                      ...row,
                      desde: todos.desde || row.desde,
                      hasta: todos.hasta || row.hasta,
                    }))
                  );
                }}
              >
                {t('movilidad:contratos.form.apply')}
              </Button>
            </div>
          )}
          {rows.map((row) => {
            const { persona } = row;
            const mine = problems.filter(
              (item) => item.personaId === persona.id
            );
            return (
              <fieldset
                key={persona.id}
                className="flex flex-col gap-3 rounded-md border p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="font-medium">{persona.nombre}</span>
                    <span className="text-xs text-muted-foreground">
                      {t('movilidad:contratos.form.previous', {
                        number: persona.numero ?? persona.codigo,
                        date: fmt(persona.hasta),
                      })}
                    </span>
                  </div>
                  {rows.length > 1 && (
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label={t('movilidad:contratos.form.remove', {
                        name: persona.nombre,
                      })}
                      onClick={() =>
                        setRows((current) =>
                          current.filter((item) => item !== row)
                        )
                      }
                    >
                      <XIcon />
                    </Button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field
                    label={t('movilidad:contratos.form.number')}
                    help={
                      row.numero && !validNumber(row.numero)
                        ? t('movilidad:contratos.form.numberFormat')
                        : undefined
                    }
                  >
                    <Input
                      size="sm"
                      placeholder="011/2027"
                      value={row.numero}
                      onChange={(event) =>
                        change(persona.id, { numero: event.target.value })
                      }
                    />
                  </Field>
                  <Field label={t('movilidad:contratos.form.from')}>
                    <Input
                      type="date"
                      size="sm"
                      value={row.desde}
                      onChange={(event) =>
                        change(persona.id, { desde: event.target.value })
                      }
                    />
                  </Field>
                  <Field label={t('movilidad:contratos.form.to')}>
                    <Input
                      type="date"
                      size="sm"
                      value={row.hasta}
                      onChange={(event) =>
                        change(persona.id, { hasta: event.target.value })
                      }
                    />
                  </Field>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label={t('movilidad:contratos.form.post')}
                    help={
                      plain(row.denominacion) !== plain(persona.denominacion)
                        ? t('movilidad:contratos.form.otherPost')
                        : undefined
                    }
                  >
                    <Input
                      size="sm"
                      value={row.denominacion}
                      onChange={(event) =>
                        change(persona.id, { denominacion: event.target.value })
                      }
                    />
                  </Field>
                  <Field label={t('movilidad:common.dependency')}>
                    <NativeSelect
                      value={row.dependenciaId}
                      onChange={(event) =>
                        change(persona.id, {
                          dependenciaId: event.target.value,
                        })
                      }
                    >
                      {props.dependencias.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.nombre}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                </div>
                {mine.map((item) => (
                  <p
                    key={item.message}
                    role="alert"
                    className="text-sm text-negative-600"
                  >
                    {item.message}
                  </p>
                ))}
              </fieldset>
            );
          })}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={props.onClose}>
            {t('movilidad:common.cancel')}
          </Button>
          <Button
            disabled={!valid}
            loading={guardar.isPending}
            onClick={() =>
              guardar.mutate({
                contratos: rows.map(({ persona, ...row }) => ({
                  personaId: persona.id,
                  ...row,
                })),
              })
            }
          >
            {t('movilidad:contratos.form.save', { count: rows.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
