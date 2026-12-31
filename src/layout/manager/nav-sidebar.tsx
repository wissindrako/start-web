import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  BriefcaseIcon,
  FileClockIcon,
  FileSpreadsheetIcon,
  HandshakeIcon,
  IdCardIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  NetworkIcon,
  PanelLeftIcon,
  ServerIcon,
  SettingsIcon,
  ShieldIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react';
import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { orpc } from '@/lib/orpc/client';
import { fileUrl } from '@/lib/storage';

import { Logo } from '@/components/brand/logo';
import { IconBookOpen } from '@/components/icons/generated';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';

import { WithPermissions } from '@/features/auth/with-permission';
import { NavUser } from '@/layout/manager/nav-user';

export const NavSidebar = (props: { children?: ReactNode }) => {
  const { t } = useTranslation(['layout']);
  const systemConfigQuery = useQuery(orpc.systemConfig.get.queryOptions());
  const systemName = systemConfigQuery.data?.systemName;
  const logoUrl = systemConfigQuery.data?.logoUrl;

  let brandLogo: ReactNode;
  if (logoUrl) {
    brandLogo = (
      <img
        src={fileUrl(logoUrl)}
        alt={systemName ?? 'Logo'}
        className="h-8 w-auto object-contain group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:object-cover"
      />
    );
  } else if (systemName) {
    brandLogo = (
      <span className="truncate text-base font-semibold">{systemName}</span>
    );
  } else {
    brandLogo = <Logo className="w-24 group-data-[collapsible=icon]:w-18" />;
  }

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
          <div className="flex items-center">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  className="h-auto"
                  render={
                    <Link to="/manager">
                      <span>{brandLogo}</span>
                    </Link>
                  }
                />
              </SidebarMenuItem>
            </SidebarMenu>
            <SidebarTrigger
              className="group-data-[collapsible=icon]:hidden"
              icon={
                <>
                  <XIcon className="md:hidden" />
                  <PanelLeftIcon className="hidden md:block rtl:rotate-180" />
                </>
              }
            />
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>{t('layout:nav.application')}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <Link to="/manager/dashboard">
                    {({ isActive }) => (
                      <SidebarMenuButton
                        isActive={isActive}
                        render={
                          <span>
                            <LayoutDashboardIcon />
                            <span>{t('layout:nav.dashboard')}</span>
                          </span>
                        }
                      />
                    )}
                  </Link>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <Link to="/manager/books">
                    {({ isActive }) => (
                      <SidebarMenuButton
                        isActive={isActive}
                        render={
                          <span>
                            <IconBookOpen />
                            <span>{t('layout:nav.books')}</span>
                          </span>
                        }
                      />
                    )}
                  </Link>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          <WithPermissions permissions={[{ organizacion: ['read'] }]}>
            <SidebarGroup>
              <SidebarGroupLabel>
                {t('layout:nav.organizacion')}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <Link to="/manager/organizacion/estructura">
                      {({ isActive }) => (
                        <SidebarMenuButton
                          isActive={isActive}
                          render={
                            <span>
                              <NetworkIcon />
                              <span>{t('layout:nav.estructuraOrganica')}</span>
                            </span>
                          }
                        />
                      )}
                    </Link>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </WithPermissions>
          <WithPermissions
            permissions={[{ persona: ['read'] }, { movilidad: ['read'] }]}
          >
            <SidebarGroup>
              <SidebarGroupLabel>{t('layout:nav.movilidad')}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <WithPermissions permissions={[{ persona: ['read'] }]}>
                    <SidebarMenuItem>
                      <Link to="/manager/movilidad/personal">
                        {({ isActive }) => (
                          <SidebarMenuButton
                            isActive={isActive}
                            render={
                              <span>
                                <IdCardIcon />
                                <span>{t('layout:nav.movilidadPersonal')}</span>
                              </span>
                            }
                          />
                        )}
                      </Link>
                    </SidebarMenuItem>
                  </WithPermissions>
                  <WithPermissions permissions={[{ movilidad: ['read'] }]}>
                    <SidebarMenuItem>
                      <Link to="/manager/movilidad/puestos">
                        {({ isActive }) => (
                          <SidebarMenuButton
                            isActive={isActive}
                            render={
                              <span>
                                <BriefcaseIcon />
                                <span>{t('layout:nav.movilidadPuestos')}</span>
                              </span>
                            }
                          />
                        )}
                      </Link>
                    </SidebarMenuItem>
                  </WithPermissions>
                  <WithPermissions permissions={[{ movilidad: ['read'] }]}>
                    <SidebarMenuItem>
                      <Link to="/manager/movilidad/contratos">
                        {({ isActive }) => (
                          <SidebarMenuButton
                            isActive={isActive}
                            render={
                              <span>
                                <FileClockIcon />
                                <span>
                                  {t('layout:nav.movilidadContratos')}
                                </span>
                              </span>
                            }
                          />
                        )}
                      </Link>
                    </SidebarMenuItem>
                  </WithPermissions>
                  <WithPermissions permissions={[{ movilidad: ['read'] }]}>
                    <SidebarMenuItem>
                      <Link to="/manager/movilidad/delegaciones">
                        {({ isActive }) => (
                          <SidebarMenuButton
                            isActive={isActive}
                            render={
                              <span>
                                <HandshakeIcon />
                                <span>
                                  {t('layout:nav.movilidadDelegaciones')}
                                </span>
                              </span>
                            }
                          />
                        )}
                      </Link>
                    </SidebarMenuItem>
                  </WithPermissions>
                  <WithPermissions permissions={[{ role: ['read'] }]}>
                    <SidebarMenuItem>
                      <Link to="/manager/movilidad/roles">
                        {({ isActive }) => (
                          <SidebarMenuButton
                            isActive={isActive}
                            render={
                              <span>
                                <KeyRoundIcon />
                                <span>{t('layout:nav.movilidadRoles')}</span>
                              </span>
                            }
                          />
                        )}
                      </Link>
                    </SidebarMenuItem>
                  </WithPermissions>
                  <WithPermissions
                    permissions={[
                      {
                        persona: ['update'],
                        organizacion: ['update'],
                        movilidad: ['update'],
                      },
                    ]}
                  >
                    <SidebarMenuItem>
                      <Link to="/manager/movilidad/importar">
                        {({ isActive }) => (
                          <SidebarMenuButton
                            isActive={isActive}
                            render={
                              <span>
                                <FileSpreadsheetIcon />
                                <span>{t('layout:nav.movilidadImportar')}</span>
                              </span>
                            }
                          />
                        )}
                      </Link>
                    </SidebarMenuItem>
                  </WithPermissions>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </WithPermissions>
          <WithPermissions
            permissions={[
              {
                user: ['list'],
              },
            ]}
          >
            <SidebarGroup>
              <SidebarGroupLabel>
                {t('layout:nav.configuration')}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <Link to="/manager/users">
                      {({ isActive }) => (
                        <SidebarMenuButton
                          isActive={isActive}
                          render={
                            <span>
                              <UsersIcon />
                              <span>{t('layout:nav.users')}</span>
                            </span>
                          }
                        />
                      )}
                    </Link>
                  </SidebarMenuItem>
                  <WithPermissions permissions={[{ role: ['read'] }]}>
                    <SidebarMenuItem>
                      <Link to="/manager/roles">
                        {({ isActive }) => (
                          <SidebarMenuButton
                            isActive={isActive}
                            render={
                              <span>
                                <ShieldIcon />
                                <span>{t('layout:nav.roles')}</span>
                              </span>
                            }
                          />
                        )}
                      </Link>
                    </SidebarMenuItem>
                  </WithPermissions>
                  <WithPermissions permissions={[{ externalSystem: ['read'] }]}>
                    <SidebarMenuItem>
                      <Link to="/manager/external-systems">
                        {({ isActive }) => (
                          <SidebarMenuButton
                            isActive={isActive}
                            render={
                              <span>
                                <ServerIcon />
                                <span>{t('layout:nav.externalSystems')}</span>
                              </span>
                            }
                          />
                        )}
                      </Link>
                    </SidebarMenuItem>
                  </WithPermissions>
                  <WithPermissions permissions={[{ systemConfig: ['update'] }]}>
                    <SidebarMenuItem>
                      <Link to="/manager/settings">
                        {({ isActive }) => (
                          <SidebarMenuButton
                            isActive={isActive}
                            render={
                              <span>
                                <SettingsIcon />
                                <span>{t('layout:nav.settings')}</span>
                              </span>
                            }
                          />
                        )}
                      </Link>
                    </SidebarMenuItem>
                  </WithPermissions>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </WithPermissions>
        </SidebarContent>
        <SidebarFooter>
          <NavUser />
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>{props.children}</SidebarInset>
    </SidebarProvider>
  );
};
