const supplierService = require('../services/supplierService');
const { getLanwaSupplierSummary, recordLanwaPayment } = require('../services/lanwaSupplierService');
const supplierPaymentService = require('../services/supplierPaymentService');

async function list(req, res) {
    try {
        const search = req.query.search ? String(req.query.search).trim() : '';
        const page = req.query.page ? Number(req.query.page) : 1;
        const limit = req.query.limit ? Number(req.query.limit) : 25;
        const data = await supplierService.listSuppliers({ search, page, limit });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Supplier list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list suppliers' });
    }
}

async function getById(req, res) {
    try {
        const s = await supplierService.getSupplierById(req.params.id);
        if (!s) return res.status(404).json({ success: false, message: 'Supplier not found' });
        return res.json({ success: true, data: s });
    } catch (e) {
        console.error('Supplier get error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get supplier' });
    }
}

async function create(req, res) {
    try {
        const { name, contactPerson, phone, email, address, category, defaultTaxInfo, terms } = req.body;
        if (!name || !String(name).trim()) {
            return res.status(400).json({ success: false, message: 'Name is required' });
        }
        const s = await supplierService.createSupplier({
            name: String(name).trim(),
            contactPerson: contactPerson != null ? String(contactPerson).trim() : null,
            phone: phone != null ? String(phone).trim() : null,
            email: email != null ? String(email).trim() : null,
            address: address != null ? String(address).trim() : null,
            category: category != null ? String(category).trim() : null,
            defaultTaxInfo: defaultTaxInfo != null ? String(defaultTaxInfo).trim() : null,
            terms: terms != null ? (typeof terms === 'string' ? terms : String(terms)) : null,
        });
        return res.status(201).json({ success: true, data: s });
    } catch (e) {
        console.error('Supplier create error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to create supplier' });
    }
}

async function update(req, res) {
    try {
        const { name, contactPerson, phone, email, address, category, defaultTaxInfo, terms } = req.body;
        const s = await supplierService.updateSupplier(req.params.id, {
            name: name !== undefined ? String(name).trim() : undefined,
            contactPerson: contactPerson !== undefined ? (contactPerson == null ? null : String(contactPerson).trim()) : undefined,
            phone: phone !== undefined ? (phone == null ? null : String(phone).trim()) : undefined,
            email: email !== undefined ? (email == null ? null : String(email).trim()) : undefined,
            address: address !== undefined ? (address == null ? null : String(address).trim()) : undefined,
            category: category !== undefined ? (category == null ? null : String(category).trim()) : undefined,
            defaultTaxInfo: defaultTaxInfo !== undefined ? (defaultTaxInfo == null ? null : String(defaultTaxInfo).trim()) : undefined,
            terms: terms !== undefined ? (terms == null ? null : (typeof terms === 'string' ? terms : String(terms))) : undefined,
        });
        if (!s) return res.status(404).json({ success: false, message: 'Supplier not found' });
        return res.json({ success: true, data: s });
    } catch (e) {
        console.error('Supplier update error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to update supplier' });
    }
}

async function remove(req, res) {
    try {
        const s = await supplierService.softDeleteSupplier(req.params.id);
        if (!s) return res.status(404).json({ success: false, message: 'Supplier not found' });
        return res.json({ success: true, message: 'Supplier deleted' });
    } catch (e) {
        console.error('Supplier delete error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to delete supplier' });
    }
}

async function getPurchaseOrders(req, res) {
    try {
        const pos = await supplierService.getPurchaseOrdersBySupplierId(req.params.id);
        if (pos === null) return res.status(404).json({ success: false, message: 'Supplier not found' });
        return res.json({ success: true, data: pos });
    } catch (e) {
        console.error('Supplier POs error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list purchase orders' });
    }
}

async function listPayments(req, res) {
    try {
        const data = await supplierPaymentService.listSupplierPayments(req.params.id, {
            page: req.query.page,
            limit: req.query.limit,
        });
        if (!data) return res.status(404).json({ success: false, message: 'Supplier not found' });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Supplier payments list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list payments' });
    }
}

async function createPayment(req, res) {
    try {
        const userId = req.user ? req.user.id : null;
        const { payments } = req.body;
        const data =
            Array.isArray(payments) && payments.length > 0
                ? await supplierPaymentService.recordSupplierPaymentsBulk(req.params.id, {
                      payments,
                      notes: req.body.notes,
                      userId,
                  })
                : await supplierPaymentService.recordSupplierPayment(req.params.id, {
                      ...req.body,
                      userId,
                  });
        if (!data) return res.status(404).json({ success: false, message: 'Supplier not found' });
        return res.status(201).json({ success: true, data });
    } catch (e) {
        console.error('Supplier payment create error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to record payment' });
    }
}

async function updatePayment(req, res) {
    try {
        const data = await supplierPaymentService.updateSupplierPayment(
            req.params.id,
            req.params.paymentId,
            req.body
        );
        if (!data) return res.status(404).json({ success: false, message: 'Payment not found' });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Supplier payment update error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to update payment' });
    }
}

async function lanwaSummary(req, res) {
    try {
        const data = await getLanwaSupplierSummary();
        return res.json({ success: true, data });
    } catch (e) {
        console.error('LANWA supplier summary error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get LANWA summary' });
    }
}

async function lanwaPayment(req, res) {
    try {
        const data = await recordLanwaPayment({
            ...req.body,
            userId: req.user ? req.user.id : null,
        });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('LANWA payment error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to record payment' });
    }
}

module.exports = {
    list,
    getById,
    create,
    update,
    remove,
    getPurchaseOrders,
    listPayments,
    createPayment,
    updatePayment,
    lanwaSummary,
    lanwaPayment,
};
