'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
    LayoutDashboard, LogOut,
    ChevronLeft, ChevronRight, Menu, X, Bell,
    Users, FolderTree, Package, Warehouse, ShoppingCart, ClipboardList, BarChart3, PackageOpen,
    UserPlus, MapPin, FileText, Truck, Settings, UserRound, Banknote, History, Wallet, Building2,
    CreditCard, Receipt
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { useAuthStore } from '@/store';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import pkg from '../../../package.json';
import { COMPANY } from '@/lib/company';
import { AppLogo } from '@/components/brand/app-logo';

const NAV_GROUPS: { label: string; items: { href: string; label: string; icon: React.ElementType; exact?: boolean; permission?: string }[] }[] = [
    { label: 'Overview', items: [{ href: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true }] },
    {
        label: 'Distribution',
        items: [
            { href: '/admin/customers', label: 'Customer Registration', icon: UserPlus, exact: false },
            { href: '/admin/refs', label: 'Ref Registration', icon: UserRound, exact: false },
            { href: '/admin/routes', label: 'Routes', icon: MapPin, exact: false },
            { href: '/admin/sales-orders', label: 'Sales Invoices', icon: FileText, exact: false },
        ],
    },
    { label: 'User Management', items: [{ href: '/admin/users', label: 'Users', icon: Users, exact: false, permission: 'users' }] },
    {
        label: 'Product Catalog',
        items: [
            { href: '/admin/categories', label: 'Categories', icon: FolderTree, exact: false, permission: 'categories' },
            { href: '/admin/products', label: 'Products', icon: Package, exact: false, permission: 'products' },
        ],
    },
    {
        label: 'Inventory',
        items: [
            { href: '/admin/warehouses', label: 'Warehouses', icon: Warehouse, exact: false, permission: 'warehouses' },
            { href: '/admin/suppliers', label: 'Suppliers', icon: Truck, exact: false, permission: 'purchase_orders' },
            { href: '/admin/purchase-orders', label: 'Purchase Orders', icon: ShoppingCart, exact: false, permission: 'purchase_orders' },
            { href: '/admin/grn', label: 'GRN', icon: ClipboardList, exact: false, permission: 'grn' },
            { href: '/admin/stock', label: 'Stock Ledger', icon: BarChart3, exact: false, permission: 'stock' },
            { href: '/admin/stock-view', label: 'Stock View', icon: PackageOpen, exact: false, permission: 'stock' },
        ],
    },
    {
        label: 'Finance',
        items: [
            { href: '/admin/payments', label: 'Payment Collections', icon: CreditCard, exact: false },
            { href: '/admin/payroll', label: 'Payroll & Salaries', icon: Wallet, exact: false },
            { href: '/admin/expenses', label: 'Expenses', icon: Banknote, exact: true, permission: 'expenses' },
            { href: '/admin/expenses/categories', label: 'Expense Categories', icon: FolderTree, exact: false, permission: 'expenses' },
            { href: '/admin/reports/ledger', label: 'Financial Ledger', icon: History, exact: false },
        ],
    },
    {
        label: 'Reports',
        items: [
            // { href: '/admin/reports/outstanding', label: 'Outstanding Report', icon: FileText, exact: false },
            { href: '/admin/cement-summary', label: 'Outstanding', icon: Building2, exact: false },
        ]
    },
    { label: 'Settings', items: [{ href: '/admin/settings', label: 'Settings', icon: Settings, exact: true }] },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getInitials(name: string) {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
}

// ─── Nav Item ─────────────────────────────────────────────────────────────────

function NavItem({
    href, label, icon: Icon, exact = false, collapsed, onClick,
}: {
    href: string; label: string; icon: React.ElementType;
    exact?: boolean; collapsed: boolean; onClick?: () => void;
}) {
    const pathname = usePathname();
    const isActive = exact ? pathname === href : (pathname === href || pathname.startsWith(href + '/'));

    return (
        <Link href={href} onClick={onClick}>
            <motion.div
                whileHover={{ x: collapsed ? 0 : 2 }}
                whileTap={{ scale: 0.98 }}
                className={cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 group relative',
                    isActive
                        ? 'bg-primary text-primary-foreground shadow-[0_0_16px_rgba(123,97,255,0.4)]'
                        : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-foreground'
                )}
            >
                <Icon className={cn('flex-shrink-0', collapsed ? 'w-5 h-5' : 'w-4.5 h-4.5')} style={{ width: 18, height: 18 }} />
                {!collapsed && <span className="truncate">{label}</span>}

                {/* Tooltip when collapsed */}
                {collapsed && (
                    <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-popover text-popover-foreground text-xs rounded-lg
                          opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap z-50
                          shadow-lg transition-opacity duration-150 border border-border">
                        {label}
                    </div>
                )}

                {/* Active indicator */}
                {isActive && !collapsed && (
                    <motion.div
                        layoutId="activeIndicator"
                        className="absolute right-2 w-1.5 h-1.5 rounded-full bg-primary-foreground/70"
                    />
                )}
            </motion.div>
        </Link>
    );
}

// ─── Sidebar Content ──────────────────────────────────────────────────────────

function SidebarContent({
    collapsed, onNavClick,
}: {
    collapsed: boolean; onNavClick?: () => void;
}) {
    const router = useRouter();
    const { user, logout } = useAuthStore();
    const permissions = user?.permissions ?? [];
    const roleName = user?.role?.name;
    // Show all nav items if no permissions (legacy users) or if super_admin/admin (full access)
    const hasFullAccess = permissions.length === 0 || roleName === 'super_admin' || roleName === 'admin';
    const can = (resource: string, action: string) =>
        hasFullAccess || permissions.some((p) => p.resource === resource && p.action === action);
    const navGroups = useMemo(() => {
        return NAV_GROUPS.map((group) => ({
            ...group,
            items: group.items.filter((item) => !item.permission || can(item.permission, 'read')),
        })).filter((group) => group.items.length > 0);
    }, [permissions, roleName]);

    const handleLogout = async () => {
        await logout();
        toast.success('Logged out successfully');
        router.push('/login');
    };

    return (
        <div className="flex flex-col h-full">
            {/* Logo */}
            <div className={cn(
                'flex items-center gap-3 px-4 py-5 border-b border-sidebar-border',
                collapsed ? 'justify-center' : ''
            )}>
                <AppLogo size="md" collapsed={collapsed} />
                {!collapsed && (
                    <div>
                        <div className="flex items-center gap-2">
                            <p className="text-sidebar-foreground font-bold text-xs leading-tight bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/70">{COMPANY.shortLabel}</p>
                            <span className="px-1.5 py-0.5 rounded-md bg-primary/10 text-primary text-[9px] font-bold tracking-wider">v{pkg.version}</span>
                        </div>
                        <p className="text-primary text-[10px] font-bold uppercase tracking-widest mt-0.5">{COMPANY.tagline}</p>
                    </div>
                )}
            </div>

            {/* Nav */}
            <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
                {navGroups.map(group => (
                    <div key={group.label}>
                        {!collapsed && (
                            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground px-3 mb-2">
                                {group.label}
                            </p>
                        )}
                        {collapsed && <div className="h-px bg-sidebar-border mb-2 mx-1" />}
                        <div className="space-y-0.5">
                            {group.items.map(item => (
                                <NavItem
                                    key={item.href}
                                    {...item}
                                    collapsed={collapsed}
                                    onClick={onNavClick}
                                />
                            ))}
                        </div>
                    </div>
                ))}
            </nav>

            {/* User Profile Footer */}
            <div className="border-t border-sidebar-border p-3 space-y-1">
                {!collapsed && (
                    <div className="flex items-center justify-end px-2">
                        <ThemeToggle />
                    </div>
                )}
                <div className={cn(
                    'flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-sidebar-accent transition-all cursor-pointer group',
                    collapsed ? 'justify-center' : ''
                )}>
                    <Avatar className="w-8 h-8 flex-shrink-0">
                        <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">
                            {user?.firstName ? getInitials(user.firstName + ' ' + (user.lastName || '')) : 'A'}
                        </AvatarFallback>
                    </Avatar>
                    {!collapsed && (
                        <div className="flex-1 min-w-0">
                            <p className="text-sidebar-foreground text-sm font-semibold truncate">
                                {user?.firstName} {user?.lastName}
                            </p>
                            <p className="text-muted-foreground text-[10px] truncate capitalize">
                                {user?.role?.name?.replace('_', ' ') || 'Admin'}
                            </p>
                        </div>
                    )}
                    {!collapsed && (
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={handleLogout}
                            className="w-7 h-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10 flex-shrink-0"
                            title="Logout"
                        >
                            <LogOut className="w-3.5 h-3.5" />
                        </Button>
                    )}
                </div>
                {collapsed && (
                    <div className="flex flex-col items-center gap-1">
                        <ThemeToggle />
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={handleLogout}
                            className="w-full h-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            title="Logout"
                        >
                            <LogOut className="w-4 h-4" />
                        </Button>
                    </div>
                )}
            </div>
        </div>
    );
}

// ─── Mobile Top Bar ───────────────────────────────────────────────────────────

function MobileTopBar({ onMenuOpen }: { onMenuOpen: () => void }) {
    const { user } = useAuthStore();
    return (
        <header className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-card border-b border-border h-14 flex items-center px-4 gap-3 shadow-sm">
            <Button
                variant="ghost"
                size="icon"
                onClick={onMenuOpen}
                className="text-foreground hover:bg-accent"
            >
                <Menu className="w-5 h-5" />
            </Button>
            <div className="flex items-center gap-3 flex-1">
                <AppLogo size="sm" />
                <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-foreground leading-tight">{COMPANY.shortLabel}</span>
                        <span className="px-1.5 py-0.5 rounded-md bg-primary/10 text-primary text-[9px] font-bold tracking-wider">v{pkg.version}</span>
                    </div>
                    <span className="text-[10px] font-bold text-primary uppercase">{COMPANY.tagline}</span>
                </div>
            </div>
            <div className="flex items-center gap-1">
                <ThemeToggle />
                <Button variant="ghost" size="icon" className="text-muted-foreground hover:bg-accent relative">
                    <Bell className="w-4 h-4" />
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-destructive rounded-full" />
                </Button>
                <Avatar className="w-7 h-7">
                    <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">
                        {user?.firstName ? getInitials(user.firstName) : 'A'}
                    </AvatarFallback>
                </Avatar>
            </div>
        </header>
    );
}

// ─── Main Export ──────────────────────────────────────────────────────────────

export function AdminSidebar() {
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);

    const sidebarWidth = collapsed ? 'w-[68px]' : 'w-64';

    return (
        <>
            {/* Mobile Top Bar */}
            <MobileTopBar onMenuOpen={() => setMobileOpen(true)} />

            {/* Mobile Drawer Overlay */}
            <AnimatePresence>
                {mobileOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
                            onClick={() => setMobileOpen(false)}
                        />
                        <motion.div
                            initial={{ x: -280 }}
                            animate={{ x: 0 }}
                            exit={{ x: -280 }}
                            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                            className="lg:hidden fixed left-0 top-0 bottom-0 z-50 w-64 bg-sidebar border-r border-sidebar-border shadow-2xl"
                        >
                            <div className="absolute top-3 right-3">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => setMobileOpen(false)}
                                    className="text-muted-foreground hover:bg-sidebar-accent hover:text-foreground w-8 h-8"
                                >
                                    <X className="w-4 h-4" />
                                </Button>
                            </div>
                            <SidebarContent collapsed={false} onNavClick={() => setMobileOpen(false)} />
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            {/* Desktop Sidebar */}
            <motion.aside
                animate={{ width: collapsed ? 68 : 256 }}
                transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                className={cn(
                    'hidden lg:flex flex-col fixed left-0 top-0 bottom-0 z-40 bg-sidebar border-r border-sidebar-border shadow-xl overflow-hidden',
                    sidebarWidth
                )}
            >
                <SidebarContent collapsed={collapsed} />

                {/* Collapse Toggle */}
                <motion.button
                    onClick={() => setCollapsed(v => !v)}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="absolute -right-3 top-20 w-6 h-6 rounded-full bg-muted border border-border
                     flex items-center justify-center text-muted-foreground hover:bg-primary hover:text-primary-foreground
                     hover:border-primary transition-all shadow-md z-10"
                    title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                >
                    {collapsed
                        ? <ChevronRight className="w-3 h-3" />
                        : <ChevronLeft className="w-3 h-3" />
                    }
                </motion.button>
            </motion.aside>

            {/* Spacer so content doesn't go under sidebar */}
            <motion.div
                animate={{ width: collapsed ? 68 : 256 }}
                transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                className="hidden lg:block flex-shrink-0"
            />
        </>
    );
}
