import api from './client';

export const payrollApi = {
    getSummary: (params: { refId?: number; userId?: number; month?: string } = {}) =>
        api.get('/payroll/summary', { params }).then(r => r.data?.data),

    getAllSalaries: (params: { month?: string } = {}) =>
        api.get('/payroll/all-salaries', { params }).then(r => r.data?.data),

    getSalaryBreakdown: (params: { month?: string; refId?: number; userId?: number }) =>
        api.get('/payroll/salary-breakdown', { params }).then(r => r.data?.data),

    getSettings: (params: { refId?: number; userId?: number } = {}) =>
        api.get('/payroll/settings', { params }).then(r => r.data?.data),

    updateSettings: (id: number, data: any) =>
        api.put(`/payroll/settings/${id}`, data).then(r => r.data?.data),

    processMonthly: (data: { month: string; refId?: number; userId?: number }) =>
        api.post('/payroll/process-monthly', data).then(r => r.data?.data),

    markPaid: (entryIds: number[]) =>
        api.post('/payroll/mark-paid', { entryIds }).then(r => r.data?.data),

    getAdvances: (params: { status?: string; refId?: number; userId?: number } = {}) =>
        api.get('/payroll/advances', { params }).then(r => r.data?.data),

    requestAdvance: (data: { amount: number; reason: string; date?: string }) =>
        api.post('/payroll/advance/request', data).then(r => r.data?.data),

    approveAdvance: (id: number, status: 'APPROVED' | 'REJECTED') =>
        api.put(`/payroll/advance/${id}/status`, { status }).then(r => r.data?.data),

    // Templates
    getTemplates: () =>
        api.get('/payroll/templates').then(r => r.data?.data),
    
    createTemplate: (data: any) =>
        api.post('/payroll/templates', data).then(r => r.data?.data),

    updateTemplate: (id: number, data: any) =>
        api.put(`/payroll/templates/${id}`, data).then(r => r.data?.data),

    deleteTemplate: (id: number) =>
        api.delete(`/payroll/templates/${id}`).then(r => r.data),

    applyTemplate: (data: { templateId: number; refId?: number; userId?: number }) =>
        api.post('/payroll/templates/apply', data).then(r => r.data?.data),

    paySalary: (data: { month: string; refId?: number; userId?: number }) =>
        api.post('/payroll/pay-salary', data).then(r => r.data),

    downloadPaysheet: (params: { month: string; refId?: number; userId?: number }) =>
        api.get('/payroll/download-paysheet', { params, responseType: 'blob' }).then(r => r.data),

    getCommissionStatus: (params?: { refId?: number }) =>
        api.get('/payroll/commission-status', { params }).then(r => r.data?.data),

    recalculateAll: () =>
        api.get('/payroll/recalculate-all').then(r => r.data),
};
