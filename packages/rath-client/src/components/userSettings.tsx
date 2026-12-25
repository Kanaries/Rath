import React from 'react';
import { observer } from 'mobx-react-lite';
import intl from 'react-intl-universal';

import { SUPPORT_LANG } from '../locales';
import { useGlobalStore } from '../store';
import { RathIcon } from './icons';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useAppearance, type Appearance } from '../appearance';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from './ui/sidebar';

const langOptions: Array<{ key: string; text: string }> = SUPPORT_LANG.map((lang) => ({
    key: lang.value,
    text: lang.name,
}));

const ICON_BUTTON_CLASS = 'h-8 w-8 justify-center';

const UserSettings: React.FC = () => {
    const { langStore } = useGlobalStore();
    const { appearance, resolvedAppearance, setAppearance } = useAppearance();
    const { state, isMobile, openMobile, toggleSidebar } = useSidebar();
    const navOpen = isMobile ? openMobile : state !== 'collapsed';
    const navToggleLabel = intl.get(navOpen ? 'menu.collapse' : 'menu.expandNav');
    const appearanceLabel = `${intl.get('menu.appearance')}: ${intl.get(`menu.${appearance}`)}`;
    const languageLabel = intl.get('menu.language');

    return (
        <SidebarMenu className="w-auto flex-row gap-0.5 group-data-[collapsible=icon]:flex-col">
            <SidebarMenuItem>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <SidebarMenuButton
                            type="button"
                            className={ICON_BUTTON_CLASS}
                            tooltip={appearanceLabel}
                            title={appearanceLabel}
                            aria-label={appearanceLabel}
                        >
                            {resolvedAppearance === 'dark' ? <Moon /> : <Sun />}
                        </SidebarMenuButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="min-w-40" side={state === 'collapsed' ? 'right' : 'top'} align="start">
                        <DropdownMenuRadioGroup value={appearance} onValueChange={(value) => setAppearance(value as Appearance)}>
                            <DropdownMenuRadioItem className="gap-2 py-2 pr-3 text-sm" value="light">
                                <Sun className="h-4 w-4 shrink-0" aria-hidden />
                                <span>{intl.get('menu.light')}</span>
                            </DropdownMenuRadioItem>
                            <DropdownMenuRadioItem className="gap-2 py-2 pr-3 text-sm" value="dark">
                                <Moon className="h-4 w-4 shrink-0" aria-hidden />
                                <span>{intl.get('menu.dark')}</span>
                            </DropdownMenuRadioItem>
                            <DropdownMenuRadioItem className="gap-2 py-2 pr-3 text-sm" value="system">
                                <Monitor className="h-4 w-4 shrink-0" aria-hidden />
                                <span>{intl.get('menu.system')}</span>
                            </DropdownMenuRadioItem>
                        </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarMenuItem>
            <SidebarMenuItem>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <SidebarMenuButton
                            type="button"
                            className={ICON_BUTTON_CLASS}
                            tooltip={languageLabel}
                            title={languageLabel}
                            aria-label={languageLabel}
                        >
                            <RathIcon name="LocaleLanguage" />
                        </SidebarMenuButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent side={state === 'collapsed' ? 'right' : 'top'} align="start">
                        {langOptions.map((item) => (
                            <DropdownMenuItem
                                key={item.key}
                                onSelect={() => {
                                    langStore.changeLocalesAndReload(item.key);
                                }}
                            >
                                {item.text}
                            </DropdownMenuItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarMenuItem>
            <SidebarMenuItem>
                <SidebarMenuButton
                    type="button"
                    className={ICON_BUTTON_CLASS}
                    tooltip={navToggleLabel}
                    title={navToggleLabel}
                    aria-label={navToggleLabel}
                    onClick={toggleSidebar}
                >
                    <RathIcon name={state === 'collapsed' ? 'DecreaseIndentMirrored' : 'DecreaseIndent'} />
                </SidebarMenuButton>
            </SidebarMenuItem>
        </SidebarMenu>
    );
};

export default observer(UserSettings);
