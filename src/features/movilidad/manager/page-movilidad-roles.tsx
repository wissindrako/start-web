import { ORPCError } from '@orpc/client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

type Criterio = { denominacion: string; dependenciaCodigo: string };
const vacio: Criterio = { denominacion: '', dependenciaCodigo: '' };

/**
 * Roles by post: which post (name and/or dependency) gives each role. A role
 * moves to another post by closing its rule and opening a new one; nothing is
 * deleted, so the history shows who had which role when.
 */
export const PageMovilidadRoles = () => {
  const { t } = useTranslation(['movilidad']);
  const queryClient = useQueryClient();
  const [todas, setTodas] = useState(false);
  const fecha = hoyIso();
  const lista = useQuery(
    orpc.reglaRol.listar.queryOptions({ input: { fecha, todas } })
  );
  const opciones = useQuery(orpc.reglaRol.opciones.queryOptions());
  const [moviendo, setMoviendo] = useState<string | null>(null);
  const onError = (error: Error) =>
    toast.error(
      error instanceof ORPCError && error.message
        ? error.message
        : t('movilidad:roles.error')
    );
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: orpc.reglaRol.key() });

  const cerrar = useMutation(
    orpc.reglaRol.cerrar.mutationOptions({
      onSuccess: async () => {
        setMoviendo(null);
        await refresh();
        toast.success(t('movilidad:roles.closed'));
      },
      onError,
    })
  );

  return (
    <PageLayout>
      <PageLayoutTopBar>
        <PageLayoutTopBarTitle>
          {t('movilidad:roles.title')}
        </PageLayoutTopBarTitle>
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={todas}
            onChange={(event) => setTodas(event.target.checked)}
          />
          {t('movilidad:roles.showAll')}
        </label>
      </PageLayoutTopBar>
      <PageLayoutContent containerClassName="py-4">
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {t('movilidad:roles.help')}
          </p>
          <WithPermissions permissions={[{ role: ['update'] }]}>
            <NuevaRegla
              opciones={opciones.data}
              onSaved={refresh}
              onError={onError}
            />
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
                {lista.data?.map((r) => (
                  <li key={r.id} className="flex flex-col gap-2 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{r.rol.nombre}</span>←
                      <span>
                        {[
                          r.denominacion,
                          r.dependenciaCodigo &&
                            t('movilidad:roles.inDependency', {
                              codigo: r.dependenciaCodigo,
                            }),
                        ]
                          .filter(Boolean)
                          .join(' · ') || t('movilidad:roles.everyone')}
                      </span>
                      <span className="text-muted-foreground">
                        <Periodo
                          desde={r.vigenteDesde}
                          hasta={r.vigenteHasta}
                        />
                        {' · '}
                        {t('movilidad:roles.people', { count: r.personas })}
                        {r.observaciones ? ` · ${r.observaciones}` : ''}
                        {r.registradoPor ? ` · ${r.registradoPor}` : ''}
                      </span>
                      <Badge variant={r.vigente ? 'default' : 'secondary'}>
                        {r.vigente
                          ? t('movilidad:roles.active')
                          : t('movilidad:roles.finished')}
                      </Badge>
                      {r.vigente && !r.vigenteHasta && (
                        <WithPermissions permissions={[{ role: ['update'] }]}>
                          <div className="ms-auto flex gap-1">
                            <Button
                              size="xs"
                              variant="secondary"
                              onClick={() =>
                                setMoviendo(moviendo === r.id ? null : r.id)
                              }
                            >
                              {t('movilidad:roles.move')}
                            </Button>
                            <Button
                              size="xs"
                              variant="secondary"
                              loading={
                                cerrar.isPending &&
                                cerrar.variables?.id === r.id &&
                                !cerrar.variables?.a
                              }
                              onClick={() =>
                                cerrar.mutate({ id: r.id, hasta: fecha })
                              }
                            >
                              {t('movilidad:roles.close')}
                            </Button>
                          </div>
                        </WithPermissions>
                      )}
                    </div>
                    {moviendo === r.id && (
                      <MoverRegla
                        opciones={opciones.data}
                        loading={cerrar.isPending}
                        onMove={(a, observaciones) =>
                          cerrar.mutate({
                            id: r.id,
                            hasta: fecha,
                            observaciones,
                            a,
                          })
                        }
                      />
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

type Opciones = {
  roles: { id: string; nombre: string; sistema: string | null }[];
  denominaciones: string[];
  dependencias: { codigo: string; nombre: string }[];
};

/** Post name and/or dependency the rule asks for */
const CriterioFields = (props: {
  opciones?: Opciones;
  value: Criterio;
  onChange: (value: Criterio) => void;
}) => {
  const { t } = useTranslation(['movilidad']);
  return (
    <>
      <Field
        label={t('movilidad:roles.post')}
        help={t('movilidad:roles.postHelp')}
      >
        <NativeSelect
          value={props.value.denominacion}
          onChange={(e) =>
            props.onChange({ ...props.value, denominacion: e.target.value })
          }
        >
          <option value="">{t('movilidad:roles.anyPost')}</option>
          {props.opciones?.denominaciones.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t('movilidad:roles.dependency')}>
        <NativeSelect
          value={props.value.dependenciaCodigo}
          onChange={(e) =>
            props.onChange({
              ...props.value,
              dependenciaCodigo: e.target.value,
            })
          }
        >
          <option value="">{t('movilidad:roles.anyDependency')}</option>
          {props.opciones?.dependencias.map((d) => (
            <option key={d.codigo} value={d.codigo}>
              {d.codigo} · {d.nombre}
            </option>
          ))}
        </NativeSelect>
      </Field>
    </>
  );
};

const MoverRegla = (props: {
  opciones?: Opciones;
  loading: boolean;
  onMove: (a: Criterio, observaciones: string | null) => void;
}) => {
  const { t } = useTranslation(['movilidad']);
  const [a, setA] = useState(vacio);
  const [observaciones, setObservaciones] = useState('');
  return (
    <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
      <p className="text-xs text-muted-foreground sm:col-span-2">
        {t('movilidad:roles.moveHelp')}
      </p>
      <CriterioFields opciones={props.opciones} value={a} onChange={setA} />
      <Field label={t('movilidad:roles.notes')}>
        <Input
          size="sm"
          value={observaciones}
          onChange={(e) => setObservaciones(e.target.value)}
        />
      </Field>
      <div className="flex items-end">
        <Button
          size="sm"
          disabled={!a.denominacion && !a.dependenciaCodigo}
          loading={props.loading}
          onClick={() => props.onMove(a, observaciones || null)}
        >
          {t('movilidad:roles.move')}
        </Button>
      </div>
    </div>
  );
};

const NuevaRegla = (props: {
  opciones?: Opciones;
  onSaved: () => Promise<unknown>;
  onError: (error: Error) => void;
}) => {
  const { t } = useTranslation(['movilidad']);
  const [roleId, setRoleId] = useState('');
  const [criterio, setCriterio] = useState(vacio);
  const [desde, setDesde] = useState(hoyIso);
  const [observaciones, setObservaciones] = useState('');
  const crear = useMutation(
    orpc.reglaRol.crear.mutationOptions({
      onSuccess: async () => {
        await props.onSaved();
        toast.success(t('movilidad:roles.created'));
        setRoleId('');
        setCriterio(vacio);
        setObservaciones('');
      },
      onError: props.onError,
    })
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('movilidad:roles.new')}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <Field label={t('movilidad:roles.role')}>
          <NativeSelect
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
          >
            <option value="">{t('movilidad:roles.chooseRole')}</option>
            {props.opciones?.roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre}
                {r.sistema ? ` (${r.sistema})` : ''}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t('movilidad:common.from')}>
          <Input
            type="date"
            size="sm"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </Field>
        <CriterioFields
          opciones={props.opciones}
          value={criterio}
          onChange={setCriterio}
        />
        <Field label={t('movilidad:roles.notes')}>
          <Input
            size="sm"
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
          />
        </Field>
        <div className="flex items-end">
          <Button
            disabled={!roleId || !desde}
            loading={crear.isPending}
            onClick={() =>
              crear.mutate({
                roleId,
                criterio,
                desde,
                observaciones: observaciones || null,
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
