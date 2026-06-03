'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, useEffect, useMemo } from 'react';
import { 
    Users, 
    Settings, 
    FileText, 
    CheckCircle2, 
    AlertCircle, 
    Plus, 
    Search,
    ChevronRight,
    DollarSign,
    RefreshCw,
    Trash2,
    Copy,
    Receipt
} from 'lucide-react';
import { formatAmount } from '@/lib/format-amount';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { 
    Table, 
    TableBody, 
    TableCell, 
    TableHead, 
    TableHeader, 
    TableRow 
} from '@/components/ui/table';
import { 
    Dialog, 
    DialogContent, 
    DialogHeader, 
    DialogTitle, 
    DialogFooter 
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { payrollApi, refsApi, usersApi } from '@/lib/api';
import { toast } from 'sonner';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, paginateClient, type PageSizeOption } from '@/lib/pagination';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PdfViewerDialog } from '@/components/PdfViewerDialog';

export default function AdminPayrollPage() {
    const queryClient = useQueryClient();
    const [search, setSearch] = useState('');
    const [employeePage, setEmployeePage] = useState(1);
    const [employeePageSize, setEmployeePageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
    const [selectedEntity, setSelectedEntity] = useState<any>(null);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [processMonth, setProcessMonth] = useState(new Date().toISOString().substring(0, 7));
    const [isTemplateDialogOpen, setIsTemplateDialogOpen] = useState(false);
    const [editingTemplate, setEditingTemplate] = useState<any>(null);
    const [tempAllowances, setTempAllowances] = useState<any[]>([]);
    const [tempDeductions, setTempDeductions] = useState<any[]>([]);
    const [breakdownTarget, setBreakdownTarget] = useState<any>(null);
    const [previewPdf, setPreviewPdf] = useState<{ open: boolean; blob: Blob | null; fileName: string; title: string }>({
        open: false,
        blob: null,
        fileName: '',
        title: ''
    });

    // Fetch all Refs
    const { data: refsData } = useQuery({
        queryKey: ['admin-refs'],
        queryFn: () => refsApi.list({ limit: 100 })
    });

    // Fetch all Users (for Labours/etc)
    const { data: usersData } = useQuery({
        queryKey: ['admin-users'],
        queryFn: () => usersApi.list({ limit: 100 })
    });

    // Fetch salary totals for all employees
    const { data: allSalaries = [], isLoading: salariesLoading } = useQuery({
        queryKey: ['all-salaries', processMonth],
        queryFn: () => payrollApi.getAllSalaries({ month: processMonth })
    });

    const filteredSalaries = useMemo(
        () => allSalaries.filter((s: any) => s.name.toLowerCase().includes(search.toLowerCase())),
        [allSalaries, search],
    );
    const paginatedSalaries = useMemo(
        () => paginateClient(filteredSalaries, employeePage, employeePageSize),
        [filteredSalaries, employeePage, employeePageSize],
    );

    const { data: settingsData, isLoading: isLoadingSettings, error: settingsError } = useQuery({
        queryKey: ['payroll-settings', selectedEntity?.id, selectedEntity?.type],
        queryFn: () => payrollApi.getSettings(
            selectedEntity?.type === 'ref' ? { refId: selectedEntity.id } : { userId: selectedEntity.id }
        ),
        enabled: !!selectedEntity
    });

    // Sync temp state when settings load
    useEffect(() => {
        if (settingsData) {
            setTempAllowances(settingsData.allowances || []);
            setTempDeductions(settingsData.deductions || []);
        }
    }, [settingsData]);

    const updateSettingsMutation = useMutation({
        mutationFn: (data: any) => payrollApi.updateSettings(settingsData.id, data),
        onSuccess: () => {
            toast.success('Settings updated');
            setIsSettingsOpen(false);
            queryClient.invalidateQueries({ queryKey: ['payroll-settings'] });
        }
    });

    const { data: templatesData } = useQuery({
        queryKey: ['payroll-templates'],
        queryFn: () => payrollApi.getTemplates()
    });

    const applyTemplateMutation = useMutation({
        mutationFn: (templateId: number) => payrollApi.applyTemplate({
            templateId,
            refId: selectedEntity?.type === 'ref' ? selectedEntity.id : undefined,
            userId: selectedEntity?.type === 'user' ? selectedEntity.id : undefined
        }),
        onSuccess: () => {
            toast.success('Template applied successfully');
            queryClient.invalidateQueries({ queryKey: ['payroll-settings'] });
        }
    });

    const createTemplateMutation = useMutation({
        mutationFn: (data: any) => payrollApi.createTemplate(data),
        onSuccess: () => {
            toast.success('Template created');
            setIsTemplateDialogOpen(false);
            queryClient.invalidateQueries({ queryKey: ['payroll-templates'] });
        }
    });

    const updateTemplateMutation = useMutation({
        mutationFn: ({ id, data }: { id: number, data: any }) => payrollApi.updateTemplate(id, data),
        onSuccess: () => {
            toast.success('Template updated');
            setIsTemplateDialogOpen(false);
            setEditingTemplate(null);
            queryClient.invalidateQueries({ queryKey: ['payroll-templates'] });
        }
    });

    const deleteTemplateMutation = useMutation({
        mutationFn: (id: number) => payrollApi.deleteTemplate(id),
        onSuccess: () => {
            toast.success('Template deleted');
            queryClient.invalidateQueries({ queryKey: ['payroll-templates'] });
        }
    });

    const processMutation = useMutation({
        mutationFn: () => payrollApi.processMonthly({ month: processMonth }),
        onSuccess: () => {
            toast.success('Monthly payroll processed for all employees');
            queryClient.invalidateQueries({ queryKey: ['payroll-summary'] });
        }
    });

    const recalculateCommissionsMutation = useMutation({
        mutationFn: () => payrollApi.recalculateAll(),
        onSuccess: () => {
            toast.success('Commissions recalculated for all agents');
            queryClient.invalidateQueries({ queryKey: ['all-salaries'] });
            queryClient.invalidateQueries({ queryKey: ['salary-breakdown'] });
        },
        onError: (e: any) => toast.error(e?.response?.data?.message || 'Recalculation failed'),
    });

    const allEmployees = [
        ...(refsData?.items || []).map((r: any) => ({ 
            ...r, 
            type: 'ref',
            displayDesignation: r.payrollSettings?.designation
        })),
        ...(usersData?.items || []).filter((u: any) => !u.refId).map((u: any) => ({ 
            ...u, 
            type: 'user',
            displayDesignation: u.payrollSettings?.designation || u.designation
        }))
    ].filter(e => e.name.toLowerCase().includes(search.toLowerCase()));

    const handleSaveSettings = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        const data = {
            baseSalary: Number(formData.get('baseSalary')),
            orderCommissionRate: Number(formData.get('orderCommissionRate')),
            collectionCommissionRate: Number(formData.get('collectionCommissionRate')),
            collectionThreshold: Number(formData.get('collectionThreshold')),
            designation: formData.get('designation'),
            allowances: tempAllowances,
            deductions: tempDeductions
        };
        updateSettingsMutation.mutate(data);
    };

    return (
        <div className="p-8 space-y-8 max-w-7xl mx-auto">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-4xl font-black tracking-tight">Payroll Management</h1>
                    <p className="text-muted-foreground mt-1 font-medium">Configure salaries, commissions and process payments.</p>
                </div>
                <div className="flex items-center gap-4">
                    <Input 
                        type="month" 
                        value={processMonth} 
                        onChange={(e) => setProcessMonth(e.target.value)}
                        className="w-40 font-bold"
                    />
                    <Button onClick={() => processMutation.mutate()} disabled={processMutation.isPending} className="bg-primary hover:bg-primary/90 font-bold">
                        <RefreshCw className={`mr-2 h-4 w-4 ${processMutation.isPending ? 'animate-spin' : ''}`} />
                        Process Monthly Payroll
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => recalculateCommissionsMutation.mutate()}
                        disabled={recalculateCommissionsMutation.isPending}
                        className="font-bold"
                    >
                        <RefreshCw className={`mr-2 h-4 w-4 ${recalculateCommissionsMutation.isPending ? 'animate-spin' : ''}`} />
                        Recalc Commissions
                    </Button>
                </div>
            </div>

            <Tabs defaultValue="employees" className="space-y-6">
                <TabsList className="bg-muted/50 p-1 rounded-xl">
                    <TabsTrigger value="employees" className="rounded-lg font-bold">Employees</TabsTrigger>
                    <TabsTrigger value="advances" className="rounded-lg font-bold">Advance Requests</TabsTrigger>
                    <TabsTrigger value="templates" className="rounded-lg font-bold">Salary Templates</TabsTrigger>
                </TabsList>

                <TabsContent value="employees">
                    <Card className="border-white/5 bg-white/5 backdrop-blur-xl overflow-hidden">
                        <div className="p-4 border-b border-white/5 flex items-center gap-4">
                            <Search className="h-4 w-4 text-muted-foreground" />
                            <Input 
                                placeholder="Search by name..." 
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setEmployeePage(1);
                                }}
                                className="bg-transparent border-none focus-visible:ring-0 text-lg font-medium"
                            />
                        </div>
                        <Table>
                            <TableHeader>
                                <TableRow className="hover:bg-transparent border-white/5">
                                    <TableHead className="font-bold text-muted-foreground/60">NAME</TableHead>
                                    <TableHead className="font-bold text-muted-foreground/60">TYPE</TableHead>
                                    <TableHead className="font-bold text-muted-foreground/60 text-right">BASE SALARY</TableHead>
                                    <TableHead className="font-bold text-muted-foreground/60 text-right">ALLOWANCES</TableHead>
                                    <TableHead className="font-bold text-muted-foreground/60 text-right">DEDUCTIONS</TableHead>
                                    <TableHead className="font-bold text-muted-foreground/60 text-right">COMMISSIONS</TableHead>
                                    <TableHead className="font-bold text-muted-foreground/60 text-right">PENDING COLL.</TableHead>
                                    <TableHead className="font-bold text-muted-foreground/60 text-right">ADVANCES</TableHead>
                                    <TableHead className="font-bold text-muted-foreground/60 text-right">TOTAL PAYABLE</TableHead>
                                    <TableHead className="font-bold text-muted-foreground/60 text-center">STATUS</TableHead>
                                    <TableHead className="text-right font-bold text-muted-foreground/60">ACTIONS</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {salariesLoading ? (
                                    <TableRow><TableCell colSpan={10} className="py-10 text-center"><RefreshCw className="h-5 w-5 animate-spin mx-auto text-primary/40" /></TableCell></TableRow>
                                ) : filteredSalaries.length === 0 ? (
                                    <TableRow><TableCell colSpan={10} className="py-10 text-center text-muted-foreground font-medium">No employees found</TableCell></TableRow>
                                ) : (
                                    paginatedSalaries.items
                                        .map((emp: any) => (
                                            <TableRow key={`${emp.entityType}-${emp.entityId}`} className="hover:bg-white/5 border-white/5 group">
                                                <TableCell className="font-bold py-4">
                                                    <div>
                                                        <p>{emp.name}</p>
                                                        {emp.designation && <p className="text-[10px] text-muted-foreground font-medium">{emp.designation}</p>}
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <span className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${emp.entityType === 'ref' ? 'bg-blue-500/10 text-blue-500' : 'bg-purple-500/10 text-purple-500'}`}>
                                                        {emp.entityType === 'ref' ? 'Agent' : 'Staff'}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="text-right font-bold tabular-nums">
                                                    {emp.baseSalary > 0 ? formatAmount(emp.baseSalary) : <span className="text-muted-foreground/40">—</span>}
                                                </TableCell>
                                                <TableCell className="text-right text-emerald-500 font-bold tabular-nums">
                                                    {emp.allowancesTotal > 0 ? `+${formatAmount(emp.allowancesTotal)}` : <span className="text-muted-foreground/40">—</span>}
                                                </TableCell>
                                                <TableCell className="text-right text-rose-500 font-bold tabular-nums">
                                                    {emp.deductionsTotal > 0 ? `−${formatAmount(emp.deductionsTotal)}` : <span className="text-muted-foreground/40">—</span>}
                                                </TableCell>
                                                <TableCell className="text-right text-blue-500 font-bold tabular-nums">
                                                    {(emp.orderComm + emp.collComm) > 0 
                                                        ? `+${formatAmount(emp.orderComm + emp.collComm)}` 
                                                        : <span className="text-muted-foreground/40">—</span>}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {emp.entityType === 'ref' && emp.collectionProgress ? (
                                                        <span className="text-[10px] font-bold text-amber-600">
                                                            {Number(emp.collectionProgress.pendingCommissionAmount || 0) > 0
                                                                ? formatAmount(emp.collectionProgress.pendingCommissionAmount)
                                                                : formatAmount(emp.collectionProgress.amountNeededForNextCommission || 0)}
                                                        </span>
                                                    ) : (
                                                        <span className="text-muted-foreground/40">—</span>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right text-orange-500 font-bold tabular-nums">
                                                    {emp.advances !== 0 
                                                        ? `${emp.advances < 0 ? '−' : ''}${formatAmount(Math.abs(emp.advances))}` 
                                                        : <span className="text-muted-foreground/40">—</span>}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    <span className="font-black text-lg text-foreground">
                                                        {formatAmount(emp.totalPayable)}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    {emp.isProcessed 
                                                        ? <span className="px-2 py-1 rounded-full text-[10px] font-black bg-emerald-500/10 text-emerald-500">PROCESSED</span>
                                                        : <span className="px-2 py-1 rounded-full text-[10px] font-black bg-amber-500/10 text-amber-500">PENDING</span>
                                                    }
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <Button 
                                                            variant="ghost" size="sm"
                                                            onClick={() => setBreakdownTarget(emp)}
                                                            className="hover:bg-blue-500/10 hover:text-blue-500 rounded-xl text-xs font-bold"
                                                        >
                                                            <FileText className="h-3.5 w-3.5 mr-1" /> Breakdown
                                                        </Button>
                                                        <Button 
                                                            variant="ghost" size="sm"
                                                            onClick={() => { 
                                                                const entity = emp.entityType === 'ref'
                                                                    ? (refsData?.items || []).find((r: any) => r.id === emp.entityId)
                                                                    : (usersData?.items || []).find((u: any) => u.id === emp.entityId);
                                                                if (entity) { setSelectedEntity({ ...entity, type: emp.entityType }); setIsSettingsOpen(true); }
                                                            }}
                                                            className="hover:bg-primary/10 hover:text-primary rounded-xl text-xs font-bold"
                                                        >
                                                            <Settings className="h-3.5 w-3.5 mr-1" /> Configure
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))
                                )}
                            </TableBody>
                        </Table>
                        <TablePagination
                            page={employeePage}
                            pageSize={employeePageSize}
                            totalItems={filteredSalaries.length}
                            onPageChange={setEmployeePage}
                            onPageSizeChange={(s) => {
                                setEmployeePageSize(s);
                                setEmployeePage(1);
                            }}
                            className="px-4 pb-4"
                        />
                    </Card>
                    {/* Salary Breakdown Modal */}
                    <SalaryBreakdownModal 
                        target={breakdownTarget} 
                        month={processMonth}
                        onClose={() => setBreakdownTarget(null)}
                        onPreview={setPreviewPdf}
                    />
                </TabsContent>

                <TabsContent value="advances">
                    <AdvancesTab />
                </TabsContent>
                <TabsContent value="templates">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <Card className="p-6 border-dashed border-white/10 bg-transparent flex flex-col items-center justify-center text-center space-y-4">
                            <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
                                <Plus className="h-6 w-6 text-primary" />
                            </div>
                            <div>
                                <h3 className="font-bold">New Template</h3>
                                <p className="text-xs text-muted-foreground">Create a reusable salary structure</p>
                            </div>
                            <Button size="sm" className="rounded-xl font-bold" onClick={() => {
                                setEditingTemplate(null);
                                setIsTemplateDialogOpen(true);
                            }}>Add Template</Button>
                        </Card>

                        {(templatesData || []).map((tpl: any) => (
                            <Card key={tpl.id} className="p-6 border-white/5 bg-white/5 backdrop-blur-xl space-y-4 relative group">
                                <div className="flex items-center justify-between">
                                    <h3 className="font-bold text-lg">{tpl.name}</h3>
                                    <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="h-8 w-8 text-primary hover:bg-primary/10"
                                            onClick={() => {
                                                setEditingTemplate(tpl);
                                                setIsTemplateDialogOpen(true);
                                            }}
                                        >
                                            <Settings className="h-4 w-4" />
                                        </Button>
                                        <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="h-8 w-8 text-rose-500 hover:bg-rose-500/10"
                                            onClick={() => { if(confirm('Delete template?')) deleteTemplateMutation.mutate(tpl.id); }}
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    <span>Salary</span>
                                    <span className="text-foreground text-right tabular-nums">{formatAmount(tpl.baseSalary)}</span>
                                    <span>Order Comm.</span>
                                    <span className="text-foreground text-right tabular-nums">{formatAmount(tpl.orderCommissionRate)}</span>
                                    <span>Coll. Comm.</span>
                                    <span className="text-foreground text-right tabular-nums">{formatAmount(tpl.collectionCommissionRate)}</span>
                                    <span>Threshold</span>
                                    <span className="text-foreground text-right tabular-nums">{formatAmount(tpl.collectionThreshold)}</span>
                                </div>
                                {tpl.allowances?.length > 0 && (
                                    <div className="pt-2 border-t border-white/5">
                                        <p className="text-[8px] font-black uppercase text-muted-foreground mb-1">Allowances</p>
                                        <div className="flex flex-wrap gap-1">
                                            {tpl.allowances.map((a: any, i: number) => (
                                                <span key={i} className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 text-[8px] font-bold">
                                                    {a.label}: {a.amount}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </Card>
                        ))}
                    </div>
                </TabsContent>
            </Tabs>
            <PdfViewerDialog
                open={previewPdf.open}
                onOpenChange={(open) => setPreviewPdf(prev => ({ ...prev, open }))}
                pdfBlob={previewPdf.blob}
                fileName={previewPdf.fileName}
                title={previewPdf.title}
            />

            {/* Settings Dialog */}
            <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
                <DialogContent className="sm:max-w-[500px] border-white/10 bg-card/95 backdrop-blur-2xl">
                    <DialogHeader>
                        <DialogTitle className="text-2xl font-black">Payroll Settings: {selectedEntity?.name}</DialogTitle>
                        <p className="text-xs text-muted-foreground font-medium">Update salary, commission rates and thresholds for this employee.</p>
                    </DialogHeader>
                    
                    {templatesData && templatesData.length > 0 && (
                        <div className="px-6 py-3 border-y border-white/5 bg-white/5 space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black uppercase tracking-widest text-primary">Quick Template Assignment</span>
                                {applyTemplateMutation.isPending && <RefreshCw className="h-3 w-3 animate-spin text-primary" />}
                            </div>
                            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                                {templatesData.map((tpl: any) => (
                                    <Button 
                                        key={tpl.id} 
                                        type="button"
                                        variant="outline" 
                                        size="sm" 
                                        className="h-8 px-4 text-[10px] rounded-xl font-black uppercase border-primary/20 hover:bg-primary hover:text-primary-foreground transition-all flex-shrink-0"
                                        onClick={() => applyTemplateMutation.mutate(tpl.id)}
                                        disabled={applyTemplateMutation.isPending}
                                    >
                                        Apply {tpl.name}
                                    </Button>
                                ))}
                            </div>
                        </div>
                    )}
                    {isLoadingSettings ? (
                        <div className="py-12 flex flex-col items-center gap-3 animate-pulse">
                            <RefreshCw className="h-8 w-8 animate-spin text-primary/40" />
                            <p className="text-sm font-bold text-muted-foreground/60">Fetching settings...</p>
                        </div>
                    ) : settingsError ? (
                        <div className="py-12 text-center space-y-4">
                            <AlertCircle className="h-12 w-12 mx-auto text-red-500/40" />
                            <p className="text-sm font-bold text-red-500/60">Failed to load settings</p>
                            <Button variant="outline" size="sm" onClick={() => queryClient.invalidateQueries({ queryKey: ['payroll-settings'] })}>Try Again</Button>
                        </div>
                    ) : settingsData ? (
                        <form key={`${settingsData.id}-${settingsData.updatedAt}`} onSubmit={handleSaveSettings} className="space-y-6 py-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="font-bold text-muted-foreground">Designation</Label>
                                    <Input name="designation" defaultValue={settingsData.designation} className="rounded-xl" />
                                </div>
                                <div className="space-y-2">
                                    <Label className="font-bold text-muted-foreground">Base Salary</Label>
                                    <Input name="baseSalary" type="number" defaultValue={settingsData.baseSalary} className="rounded-xl" />
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="font-bold text-muted-foreground">Order Comm. Rate (Rs)</Label>
                                    <Input name="orderCommissionRate" type="number" step="0.01" defaultValue={settingsData.orderCommissionRate} className="rounded-xl" />
                                </div>
                                <div className="space-y-2">
                                    <Label className="font-bold text-muted-foreground">Coll. Comm. Rate (Rs)</Label>
                                    <Input name="collectionCommissionRate" type="number" step="0.01" defaultValue={settingsData.collectionCommissionRate} className="rounded-xl" />
                                </div>
                            </div>
 
                            <div className="space-y-2">
                                <Label className="font-bold text-muted-foreground">Collection Threshold (Rs)</Label>
                                <Input name="collectionThreshold" type="number" defaultValue={settingsData.collectionThreshold} className="rounded-xl" />
                            </div>

                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <Label className="font-bold text-muted-foreground">Custom Allowances</Label>
                                    <Button type="button" variant="outline" size="sm" onClick={() => setTempAllowances([...tempAllowances, { label: '', amount: 0 }])}>
                                        <Plus className="h-4 w-4 mr-1" /> Add
                                    </Button>
                                </div>
                                {tempAllowances.map((a, i) => (
                                    <div key={i} className="flex gap-2">
                                        <Input placeholder="Label" value={a.label} onChange={e => {
                                            const next = [...tempAllowances];
                                            next[i].label = e.target.value;
                                            setTempAllowances(next);
                                        }} className="rounded-lg h-8" />
                                        <Input type="number" placeholder="Amount" value={a.amount} onChange={e => {
                                            const next = [...tempAllowances];
                                            next[i].amount = Number(e.target.value);
                                            setTempAllowances(next);
                                        }} className="rounded-lg h-8" />
                                        <Button type="button" variant="ghost" size="icon" onClick={() => setTempAllowances(tempAllowances.filter((_, idx) => idx !== i))}>
                                            <Trash2 className="h-4 w-4 text-rose-500" />
                                        </Button>
                                    </div>
                                ))}
                            </div>

                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <Label className="font-bold text-muted-foreground">Custom Deductions</Label>
                                    <Button type="button" variant="outline" size="sm" onClick={() => setTempDeductions([...tempDeductions, { label: '', amount: 0 }])}>
                                        <Plus className="h-4 w-4 mr-1" /> Add
                                    </Button>
                                </div>
                                {tempDeductions.map((d, i) => (
                                    <div key={i} className="flex gap-2">
                                        <Input placeholder="Label" value={d.label} onChange={e => {
                                            const next = [...tempDeductions];
                                            next[i].label = e.target.value;
                                            setTempDeductions(next);
                                        }} className="rounded-lg h-8" />
                                        <Input type="number" placeholder="Amount" value={d.amount} onChange={e => {
                                            const next = [...tempDeductions];
                                            next[i].amount = Number(e.target.value);
                                            setTempDeductions(next);
                                        }} className="rounded-lg h-8" />
                                        <Button type="button" variant="ghost" size="icon" onClick={() => setTempDeductions(tempDeductions.filter((_, idx) => idx !== i))}>
                                            <Trash2 className="h-4 w-4 text-rose-500" />
                                        </Button>
                                    </div>
                                ))}
                            </div>
 
                            <div className="pt-4 flex gap-3">
                                <Button type="button" variant="ghost" onClick={() => setIsSettingsOpen(false)} className="flex-1 rounded-xl font-bold">Cancel</Button>
                                <Button type="submit" disabled={updateSettingsMutation.isPending} className="flex-1 rounded-xl font-bold bg-primary hover:bg-primary/90">
                                    {updateSettingsMutation.isPending ? 'Saving...' : 'Save Settings'}
                                </Button>
                            </div>
                        </form>
                    ) : (
                        <div className="py-12 text-center text-muted-foreground">No settings found.</div>
                    )}
                </DialogContent>
            </Dialog>

            {/* Template Management Dialog */}
            <TemplateDialog 
                open={isTemplateDialogOpen} 
                onOpenChange={setIsTemplateDialogOpen}
                template={editingTemplate}
                onSave={(data: any) => {
                    if (editingTemplate) {
                        updateTemplateMutation.mutate({ id: editingTemplate.id, data });
                    } else {
                        createTemplateMutation.mutate(data);
                    }
                }}
            />
        </div>
    );
}

function AdvancesTab() {
    const queryClient = useQueryClient();
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);

    const { data: advances = [], isLoading } = useQuery({
        queryKey: ['payroll-advances'],
        queryFn: () => payrollApi.getAdvances(),
        refetchInterval: 30000
    });

    const approveMutation = useMutation({
        mutationFn: ({ id, status }: { id: number; status: 'APPROVED' | 'REJECTED' }) =>
            payrollApi.approveAdvance(id, status),
        onSuccess: (_, vars) => {
            toast.success(vars.status === 'APPROVED' ? 'Advance approved' : 'Advance rejected');
            queryClient.invalidateQueries({ queryKey: ['payroll-advances'] });
        },
        onError: (err: any) => toast.error(err.message || 'Action failed')
    });

    const paginatedAdvances = useMemo(
        () => paginateClient(advances, page, pageSize),
        [advances, page, pageSize],
    );

    const statusBadge = (status: string) => {
        const styles: Record<string, string> = {
            PENDING:  'bg-amber-500/10 text-amber-500',
            APPROVED: 'bg-emerald-500/10 text-emerald-500',
            REJECTED: 'bg-rose-500/10 text-rose-500',
            DEDUCTED: 'bg-blue-500/10 text-blue-500',
        };
        return (
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${styles[status] || 'bg-muted text-muted-foreground'}`}>
                {status}
            </span>
        );
    };

    if (isLoading) {
        return (
            <Card className="border-white/5 bg-white/5 backdrop-blur-xl p-12 flex items-center justify-center gap-3 text-muted-foreground">
                <RefreshCw className="h-5 w-5 animate-spin" />
                <span className="font-bold">Loading advance requests...</span>
            </Card>
        );
    }

    return (
        <Card className="border-white/5 bg-white/5 backdrop-blur-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between">
                <div>
                    <h3 className="font-black text-lg">Advance Requests</h3>
                    <p className="text-xs text-muted-foreground font-medium mt-0.5">
                        {advances.filter((a: any) => a.status === 'PENDING').length} pending approval
                    </p>
                </div>
                <Button variant="outline" size="sm" className="rounded-xl font-bold"
                    onClick={() => queryClient.invalidateQueries({ queryKey: ['payroll-advances'] })}>
                    <RefreshCw className="h-4 w-4 mr-2" /> Refresh
                </Button>
            </div>
            <Table>
                <TableHeader>
                    <TableRow className="hover:bg-transparent border-white/5">
                        <TableHead className="font-bold text-muted-foreground/60">DATE</TableHead>
                        <TableHead className="font-bold text-muted-foreground/60">EMPLOYEE</TableHead>
                        <TableHead className="font-bold text-muted-foreground/60">AMOUNT</TableHead>
                        <TableHead className="font-bold text-muted-foreground/60">REASON</TableHead>
                        <TableHead className="font-bold text-muted-foreground/60">STATUS</TableHead>
                        <TableHead className="text-right font-bold text-muted-foreground/60">ACTIONS</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {advances.length === 0 ? (
                        <TableRow className="border-white/5">
                            <TableCell colSpan={6} className="py-14 text-center text-muted-foreground">
                                <div className="flex flex-col items-center gap-2">
                                    <AlertCircle className="h-8 w-8 opacity-20" />
                                    <p className="font-bold">No advance requests found</p>
                                    <p className="text-xs">Requests submitted by agents will appear here.</p>
                                </div>
                            </TableCell>
                        </TableRow>
                    ) : (
                        paginatedAdvances.items.map((adv: any) => {
                            const employeeName = adv.ref?.name || adv.user?.name || `User #${adv.userId}`;
                            const isPending = adv.status === 'PENDING';
                            const isBusy = approveMutation.isPending && approveMutation.variables?.id === adv.id;
                            return (
                                <TableRow key={adv.id} className="hover:bg-white/5 border-white/5">
                                    <TableCell className="text-muted-foreground font-medium text-sm">
                                        {new Date(adv.date || adv.createdAt).toLocaleDateString()}
                                    </TableCell>
                                    <TableCell className="font-bold">{employeeName}</TableCell>
                                    <TableCell className="font-black text-foreground">
                                        {formatAmount(adv.amount)}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground font-medium text-sm max-w-[200px] truncate">
                                        {adv.reason || '-'}
                                    </TableCell>
                                    <TableCell>{statusBadge(adv.status)}</TableCell>
                                    <TableCell className="text-right">
                                        {isPending ? (
                                            <div className="flex items-center justify-end gap-2">
                                                <Button
                                                    size="sm"
                                                    disabled={isBusy}
                                                    className="h-8 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs"
                                                    onClick={() => approveMutation.mutate({ id: adv.id, status: 'APPROVED' })}
                                                >
                                                    <CheckCircle2 className="h-3 w-3 mr-1" /> Approve
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={isBusy}
                                                    className="h-8 px-3 rounded-xl border-rose-500/30 text-rose-500 hover:bg-rose-500/10 font-bold text-xs"
                                                    onClick={() => approveMutation.mutate({ id: adv.id, status: 'REJECTED' })}
                                                >
                                                    Reject
                                                </Button>
                                            </div>
                                        ) : (
                                            <span className="text-xs text-muted-foreground font-medium">—</span>
                                        )}
                                    </TableCell>
                                </TableRow>
                            );
                        })
                    )}
                </TableBody>
            </Table>
            <TablePagination
                page={page}
                pageSize={pageSize}
                totalItems={advances.length}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                }}
                className="px-6 pb-4"
            />
        </Card>
    );
}

function TemplateDialog({ open, onOpenChange, template, onSave }: any) {
    const [allowances, setAllowances] = useState<any[]>([]);
    const [deductions, setDeductions] = useState<any[]>([]);

    // Sync state when template changes
    useEffect(() => {
        if (template) {
            setAllowances(template.allowances || []);
            setDeductions(template.deductions || []);
        } else {
            setAllowances([]);
            setDeductions([]);
        }
    }, [template]);

    const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        const data = {
            name: formData.get('name'),
            designation: formData.get('designation'),
            baseSalary: Number(formData.get('baseSalary')),
            orderCommissionRate: Number(formData.get('orderCommissionRate')),
            collectionCommissionRate: Number(formData.get('collectionCommissionRate')),
            collectionThreshold: Number(formData.get('collectionThreshold')),
            allowances,
            deductions
        };
        onSave(data);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="text-2xl font-black">{template ? 'Edit Template' : 'New Salary Template'}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-6 py-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label className="font-bold">Template Name</Label>
                            <Input name="name" defaultValue={template?.name} placeholder="e.g. Senior Agent" required />
                        </div>
                        <div className="space-y-2">
                            <Label className="font-bold">Designation</Label>
                            <Input name="designation" defaultValue={template?.designation} placeholder="e.g. Sales Representative" />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label className="font-bold">Base Salary (LKR)</Label>
                            <Input name="baseSalary" type="number" defaultValue={template?.baseSalary || 0} />
                        </div>
                        <div className="space-y-2">
                            <Label className="font-bold">Order Comm. Rate (Rs)</Label>
                            <Input name="orderCommissionRate" type="number" step="0.01" defaultValue={template?.orderCommissionRate || 2} />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label className="font-bold">Coll. Comm. Rate (Rs)</Label>
                            <Input name="collectionCommissionRate" type="number" step="0.01" defaultValue={template?.collectionCommissionRate || 100} />
                        </div>
                        <div className="space-y-2">
                            <Label className="font-bold">Threshold (LKR)</Label>
                            <Input name="collectionThreshold" type="number" defaultValue={template?.collectionThreshold || 100000} />
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <Label className="font-bold">Allowances</Label>
                            <Button type="button" variant="outline" size="sm" onClick={() => setAllowances([...allowances, { label: '', amount: 0 }])}>
                                <Plus className="h-4 w-4 mr-1" /> Add
                            </Button>
                        </div>
                        <div className="space-y-2">
                            {allowances.map((a, i) => (
                                <div key={i} className="flex gap-2">
                                    <Input placeholder="Label" value={a.label} onChange={e => {
                                        const next = [...allowances];
                                        next[i].label = e.target.value;
                                        setAllowances(next);
                                    }} />
                                    <Input type="number" placeholder="Amount" value={a.amount} onChange={e => {
                                        const next = [...allowances];
                                        next[i].amount = Number(e.target.value);
                                        setAllowances(next);
                                    }} />
                                    <Button type="button" variant="ghost" size="icon" onClick={() => setAllowances(allowances.filter((_, idx) => idx !== i))}>
                                        <Trash2 className="h-4 w-4 text-rose-500" />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <Label className="font-bold">Deductions</Label>
                            <Button type="button" variant="outline" size="sm" onClick={() => setDeductions([...deductions, { label: '', amount: 0 }])}>
                                <Plus className="h-4 w-4 mr-1" /> Add
                            </Button>
                        </div>
                        <div className="space-y-2">
                            {deductions.map((d, i) => (
                                <div key={i} className="flex gap-2">
                                    <Input placeholder="Label" value={d.label} onChange={e => {
                                        const next = [...deductions];
                                        next[i].label = e.target.value;
                                        setDeductions(next);
                                    }} />
                                    <Input type="number" placeholder="Amount" value={d.amount} onChange={e => {
                                        const next = [...deductions];
                                        next[i].amount = Number(e.target.value);
                                        setDeductions(next);
                                    }} />
                                    <Button type="button" variant="ghost" size="icon" onClick={() => setDeductions(deductions.filter((_, idx) => idx !== i))}>
                                        <Trash2 className="h-4 w-4 text-rose-500" />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </div>

                    <DialogFooter>
                        <Button type="submit" className="w-full font-bold">Save Template</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function SalaryBreakdownModal({ 
    target, 
    month, 
    onClose,
    onPreview
}: { 
    target: any; 
    month: string; 
    onClose: () => void;
    onPreview: (data: { open: boolean, blob: Blob, fileName: string, title: string }) => void;
}) {
    const queryClient = useQueryClient();

    const { data: breakdown, isLoading, refetch } = useQuery({
        queryKey: ['salary-breakdown', target?.entityType, target?.entityId, month],
        queryFn: () => payrollApi.getSalaryBreakdown(
            target?.entityType === 'ref'
                ? { refId: target.entityId, month }
                : { userId: target.entityId, month }
        ),
        enabled: !!target
    });

    const payMutation = useMutation({
        mutationFn: () => payrollApi.paySalary(
            target?.entityType === 'ref'
                ? { month, refId: target.entityId }
                : { month, userId: target.entityId }
        ),
        onSuccess: () => {
            toast.success(`Salary paid to ${target?.name}`);
            refetch();
            queryClient.invalidateQueries({ queryKey: ['all-salaries'] });
        },
        onError: (e: any) => toast.error(e?.response?.data?.message || 'Payment failed')
    });

    const fmt = (n: number) => formatAmount(n);

    const typeLabels: Record<string, string> = {
        BASE_SALARY: 'Base Salary',
        ALLOWANCE: 'Allowance',
        DEDUCTION: 'Deduction',
        ORDER_COMMISSION: 'Order Commission',
        COLLECTION_COMMISSION: 'Collection Commission',
        ADVANCE: 'Advance Deduction',
    };

    const totals = breakdown?.totals;
    const entries = breakdown?.entries ?? [];
    const settings = breakdown?.settings;
    const collectionProgress = breakdown?.collectionProgress;
    const allPaid = entries.length > 0 && entries.every((e: any) => e.status === 'PAID');
    const hasGranted = entries.some((e: any) => e.status === 'GRANTED');

    return (
        <Dialog open={!!target} onOpenChange={() => onClose()}>
            <DialogContent className="max-w-xl rounded-2xl p-0 overflow-hidden shadow-xl">
                {/* Header */}
                <div className="px-6 py-5 border-b border-border/50">
                    <div className="flex items-start justify-between">
                        <div>
                            <DialogTitle className="text-lg font-black">{target?.name}</DialogTitle>
                            <p className="text-xs text-muted-foreground font-medium mt-0.5">
                                Salary Breakdown &middot; {month}
                                &nbsp;
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-muted text-muted-foreground">
                                    {target?.entityType === 'ref' ? 'Agent' : 'Staff'}
                                </span>
                            </p>
                        </div>
                        {allPaid && (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-muted text-muted-foreground">
                                PAID
                            </span>
                        )}
                    </div>
                </div>

                <div className="px-6 py-5 space-y-5 max-h-[65vh] overflow-y-auto">
                    {isLoading ? (
                        <div className="flex justify-center py-10">
                            <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
                        </div>
                    ) : (
                        <>
                            {/* Rate config strip */}
                            {settings && (
                                <div className="grid grid-cols-3 gap-2 text-center">
                                    {[
                                        { label: 'Base', value: fmt(settings.baseSalary) },
                                        { label: 'Order rate', value: `${formatAmount(settings.orderCommissionRate)}/unit` },
                                        { label: 'Coll. rate', value: `${formatAmount(settings.collectionCommissionRate)} / ${formatAmount(settings.collectionThreshold)}` },
                                    ].map(item => (
                                        <div key={item.label} className="rounded-xl border border-border/50 bg-muted/20 px-3 py-2">
                                            <p className="text-[9px] font-black uppercase text-muted-foreground">{item.label}</p>
                                            <p className="text-xs font-black mt-0.5 truncate">{item.value}</p>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {target?.entityType === 'ref' && collectionProgress && (
                                <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-4 space-y-3">
                                    <p className="text-[10px] font-black uppercase tracking-wider text-amber-600">Collection Commission Progress</p>
                                    <div className="grid grid-cols-2 gap-3 text-xs">
                                        <div>
                                            <p className="text-muted-foreground">Total collected (cashed)</p>
                                            <p className="font-bold tabular-nums">{formatAmount(collectionProgress.totalCashed || 0)}</p>
                                        </div>
                                        <div>
                                            <p className="text-muted-foreground">Commission granted</p>
                                            <p className="font-bold text-emerald-600 tabular-nums">{formatAmount(collectionProgress.totalCommissionGranted || 0)}</p>
                                        </div>
                                        <div>
                                            <p className="text-muted-foreground">Volume already counted</p>
                                            <p className="font-bold tabular-nums">{formatAmount(collectionProgress.totalCollectionProcessed || 0)}</p>
                                        </div>
                                        <div>
                                            <p className="text-muted-foreground">Need for next block</p>
                                            <p className="font-bold text-amber-600 tabular-nums">{formatAmount(collectionProgress.amountNeededForNextCommission || 0)}</p>
                                        </div>
                                    </div>
                                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                                        <div
                                            className="h-full bg-amber-500 transition-all"
                                            style={{ width: `${collectionProgress.progressPercent || 0}%` }}
                                        />
                                    </div>
                                    <p className="text-[11px] text-muted-foreground">{collectionProgress.summary}</p>
                                </div>
                            )}

                            {/* Entries */}
                            <div className="rounded-xl border border-border/50 overflow-hidden">
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="border-b border-border/50 bg-muted/20">
                                            <th className="px-4 py-2.5 text-left font-black uppercase text-muted-foreground tracking-wider text-[9px]">Entry</th>
                                            <th className="px-4 py-2.5 text-left font-black uppercase text-muted-foreground tracking-wider text-[9px]">Note</th>
                                            <th className="px-4 py-2.5 text-right font-black uppercase text-muted-foreground tracking-wider text-[9px]">Amount</th>
                                            <th className="px-4 py-2.5 text-center font-black uppercase text-muted-foreground tracking-wider text-[9px]">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border/30">
                                        {entries.length === 0 ? (
                                            <tr>
                                                <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                                                    No entries processed for this month yet.
                                                </td>
                                            </tr>
                                        ) : entries.map((entry: any, i: number) => (
                                            <tr key={i} className="hover:bg-muted/10">
                                                <td className="px-4 py-3 font-semibold text-foreground">
                                                    {typeLabels[entry.type] || entry.type}
                                                </td>
                                                <td className="px-4 py-3 text-muted-foreground">{entry.notes || '—'}</td>
                                                <td className={`px-4 py-3 text-right font-bold tabular-nums ${Number(entry.amount) < 0 ? 'text-muted-foreground' : 'text-foreground'}`}>
                                                    {Number(entry.amount) < 0
                                                        ? `−${fmt(Math.abs(Number(entry.amount)))}`
                                                        : fmt(Number(entry.amount))}
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                                                        entry.status === 'PAID' ? 'bg-muted text-muted-foreground' : 'bg-muted/40 text-foreground'
                                                    }`}>
                                                        {entry.status}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* Totals */}
                            {totals && (
                                <div className="rounded-xl border border-border/50 bg-muted/10 px-4 py-4 space-y-2 text-sm">
                                    {[
                                        { label: 'Base Salary', value: totals.baseSalary, show: true },
                                        { label: '+ Allowances', value: totals.allowances, show: totals.allowances > 0 },
                                        { label: '− Deductions', value: -totals.deductions, show: totals.deductions > 0 },
                                        { label: '+ Order Commissions', value: totals.orderComm, show: totals.orderComm > 0 },
                                        { label: '+ Collection Commissions', value: totals.collComm, show: totals.collComm > 0 },
                                        { label: '− Advance Deductions', value: -totals.advances, show: totals.advances > 0 },
                                    ].filter(r => r.show).map(row => (
                                        <div key={row.label} className="flex justify-between text-muted-foreground">
                                            <span>{row.label}</span>
                                            <span className="font-semibold tabular-nums text-foreground">
                                                {row.value < 0 ? `−${fmt(Math.abs(row.value))}` : fmt(row.value)}
                                            </span>
                                        </div>
                                    ))}
                                    <div className="border-t border-border/50 pt-3 flex justify-between items-center">
                                        <span className="font-black text-sm">Net Payable</span>
                                        <span className="font-black text-xl tabular-nums">{fmt(totals.net)}</span>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-border/50 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <Button variant="ghost" onClick={onClose} className="rounded-xl font-bold text-sm">
                            Close
                        </Button>
                        {!isLoading && entries.length > 0 && (
                            <Button 
                                variant="outline" size="sm" className="rounded-xl font-bold text-sm h-10 px-4 border-primary/20 hover:bg-primary/5"
                                onClick={async () => {
                                    try {
                                        const params = target?.entityType === 'ref' 
                                            ? { refId: target.entityId, month } 
                                            : { userId: target.entityId, month };
                                        const blob = await payrollApi.downloadPaysheet(params);
                                        onPreview({
                                            open: true,
                                            blob,
                                            fileName: `Payslip-${target?.name}-${month}.pdf`,
                                            title: `Payslip: ${target?.name} (${month})`
                                        });
                                    } catch (e) {
                                        toast.error('Failed to load paysheet preview');
                                    }
                                }}
                            >
                                <Receipt className="mr-2 h-4 w-4" />
                                Preview PDF
                            </Button>
                        )}
                    </div>
                    {!isLoading && hasGranted && (
                        <Button
                            onClick={() => payMutation.mutate()}
                            disabled={payMutation.isPending}
                            className="rounded-xl font-bold text-sm h-10 px-6 bg-foreground text-background hover:bg-foreground/90"
                        >
                            {payMutation.isPending
                                ? <><RefreshCw className="h-4 w-4 mr-2 animate-spin" /> Processing...</>
                                : <><CheckCircle2 className="h-4 w-4 mr-2" /> Pay {target?.name}</>
                            }
                        </Button>
                    )}
                    {!isLoading && allPaid && (
                        <span className="text-xs text-muted-foreground font-medium">
                            All entries already paid
                        </span>
                    )}
                </div>

            </DialogContent>
        </Dialog>
    );
}


