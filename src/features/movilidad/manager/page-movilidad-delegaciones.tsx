import { ORPCError } from '@orpc/client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { orpc } from '@/lib/orpc/client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

import { WithPermissions } from '@/features/auth/with-permission';
import {
  Estado,
  Field,
  hoyIso,
  NativeSelect,
  Periodo,
} from '@/features/movilidad/manager/ui';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';

/** Who covers whose authority and for how long (vacations, trips…) */
export const PageMovilidadDelegaciones = () => {
  const { t } = useTranslation(['movilidad']);
  const queryClient = useQueryClient();
  const [todas, setTodas] = useState(false);
  const fecha = hoyIso();
  const lista = useQuery(
    orpc.movilidad.delegaciones.queryOptions({ input: { fecha, todas } })
  );
  const onError = (error: Error) =>
    toast.error(
      error instanceof ORPCError && error.message
        ? error.message
        : t('movilidad:delegaciones.error')
    );
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: orpc.movilidad.key() });

  const cerrar = useMutation(
    orpc.movilidad.cerrarDelegacion.mutationOptions({
      onSuccess: async () => {
        await refresh();
        toast.success(t('movilidad:delegaciones.ended'));
      },
      onError,
    })
  );

  return (
    <PageLayout>
      <PageLayoutTopBar>
        <PageLayoutTopBarTitle>
          {t('movilidad:delegaciones.title')}
        </PageLayoutTopBarTitle>
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={todas}
            onChange={(event) => setTodas(event.target.checked)}
          />
          {t('movilidad:delegaciones.showAll')}
        </label>
      </PageLayoutTopBar>
      <PageLayoutContent containerClassName="py-4">
        <div className="flex flex-col gap-4">
          <WithPermissions permissions={[{ movilidad: ['update'] }]}>
            <NuevaDelegacion onSaved={refresh} onError={onError} />
          </WithPermissions>
          <Card>
            <CardContent className="pt-4">
              <Estado loading={lista.isPending} error={lista.isError} />
              {lista.data?.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  {t('movilidad:common.empty')}
                </p>
              )}
              <ul className="flex flex-col divide-y text-sm">
                {lista.data?.map((d) => (
                  <li
                    key={d.id}
                    className="flex flex-wrap items-center gap-2 py-2"
                  >
                    <Link
                      to="/manager/movilidad/personal/$id"
                      params={{ id: d.delegante.id }}
                      className="font-medium underline"
                    >
                      {d.delegante.nombre}
                    </Link>
                    →
                    <Link
                      to="/manager/movilidad/personal/$id"
                      params={{ id: d.delegado.id }}
                      className="underline"
                    >
                      {d.delegado.nombre}
                    </Link>
                    <span className="text-muted-foreground">
                      <Periodo desde={d.desde} hasta={d.hasta} />
                      {d.motivo ? ` · ${d.motivo}` : ''}
                      {d.documento ? ` · ${d.documento}` : ''}
                    </span>
                    <Badge variant={d.vigente ? 'default' : 'secondary'}>
                      {d.vigente
                        ? t('movilidad:delegaciones.active')
                        : t('movilidad:delegaciones.finished')}
                    </Badge>
                    {d.vigente && (
                      <WithPermissions
                        permissions={[{ movilidad: ['update'] }]}
                      >
                        <Button
                          size="xs"
                          variant="secondary"
                          className="ms-auto"
                          loading={
                            cerrar.isPending && cerrar.variables?.id === d.id
                          }
                          onClick={() =>
                            cerrar.mutate({ id: d.id, hasta: fecha })
                          }
                        >
                          {t('movilidad:delegaciones.end')}
                        </Button>
                      </WithPermissions>
                    )}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </PageLayoutContent>
    </PageLayout>
  );
};

const NuevaDelegacion = (props: {
  onSaved: () => Promise<unknown>;
  onError: (error: Error) => void;
}) => {
  const { t } = useTranslation(['movilidad']);
  const personas = useQuery(
    orpc.movilidad.personas.queryOptions({ input: { soloVigentes: true } })
  );
  const [delegante, setDelegante] = useState('');
  const [delegado, setDelegado] = useState('');
  const [desde, setDesde] = useState(hoyIso);
  const [hasta, setHasta] = useState('');
  const [motivo, setMotivo] = useState('');
  const [documento, setDocumento] = useState('');
  const crear = useMutation(
    orpc.movilidad.crearDelegacion.mutationOptions({
      onSuccess: async () => {
        await props.onSaved();
        toast.success(t('movilidad:delegaciones.created'));
        setDelegante('');
        setDelegado('');
        setHasta('');
        setMotivo('');
        setDocumento('');
      },
      onError: props.onError,
    })
  );
  const selectPersona = (value: string, onChange: (value: string) => void) => (
    <NativeSelect
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{t('movilidad:delegaciones.choosePerson')}</option>
      {personas.data?.map((p) => (
        <option key={p.id} value={p.id}>
          {p.nombre}
          {p.asignaciones[0]
            ? ` · ${p.asignaciones[0].puesto.denominacion}`
            : ''}
        </option>
      ))}
    </NativeSelect>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('movilidad:delegaciones.new')}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <Field label={t('movilidad:delegaciones.delegator')}>
          {selectPersona(delegante, setDelegante)}
        </Field>
        <Field label={t('movilidad:delegaciones.delegate')}>
          {selectPersona(delegado, setDelegado)}
        </Field>
        <Field label={t('movilidad:common.from')}>
          <Input
            type="date"
            size="sm"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </Field>
        <Field label={t('movilidad:common.to')}>
          <Input
            type="date"
            size="sm"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </Field>
        <Field label={t('movilidad:delegaciones.reason')}>
          <Input
            size="sm"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
        </Field>
        <Field label={t('movilidad:delegaciones.document')}>
          <Input
            size="sm"
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
          />
        </Field>
        <div className="sm:col-span-2">
          <Button
            disabled={!delegante || !delegado || !desde}
            loading={crear.isPending}
            onClick={() =>
              crear.mutate({
                delegantePersonaId: delegante,
                delegadoPersonaId: delegado,
                desde,
                hasta: hasta || null,
                motivo: motivo || null,
                documento: documento || null,
              })
            }
          >
            {t('movilidad:common.save')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
