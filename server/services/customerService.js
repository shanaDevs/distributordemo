const { Op } = require('sequelize');
const { Customer, Route, Ref } = require('../models');

async function listCustomers(params = {}) {
    const { page = 1, limit = 10, search, routeId, refId } = params;
    const where = {};
    if (routeId) where.routeId = Number(routeId);
    if (refId) where.refId = Number(refId);
    if (search && search.trim()) {
        const term = `%${search.trim()}%`;
        where[Op.or] = [
            { name: { [Op.like]: term } },
            { nic: { [Op.like]: term } },
            { mobile: { [Op.like]: term } }
        ];
    }
    const { count, rows } = await Customer.findAndCountAll({
        where,
        limit: Math.max(1, Number(limit) || 10),
        offset: ((Number(page) || 1) - 1) * (Number(limit) || 10),
        order: [['name', 'ASC']],
        include: [
            { model: Route, as: 'route', attributes: ['id', 'name'] },
            { model: Ref, as: 'ref', attributes: ['id', 'name', 'mobile'] },
        ]
    });

    const { SalesOrder, SalesOrderLine } = require('../models');
    
    // Fetch all active credit orders for the found customers
    const customerIds = rows.map(r => r.id);
    const outstandingOrders = customerIds.length ? await SalesOrder.findAll({
        where: {
            customerId: { [Op.in]: customerIds },
            status: 'CONFIRMED',
            [Op.or]: [
                { creditAmount: { [Op.gt]: 0 } },
                { chequeStatus: { [Op.in]: ['PENDING', 'RETURNED'] } },
                { paymentType: 'CREDIT', creditAmount: null }
            ]
        },
        include: [{ model: SalesOrderLine, as: 'lines' }]
    }) : [];

    const items = rows.map(row => {
        const plain = row.get({ plain: true });
        let outstanding = 0;
        let oldestOrderDate = null;
        
        const cOrders = outstandingOrders.filter(o => o.customerId === plain.id);
        cOrders.forEach(o => {
            let orderOutstanding = 0;
            
            if (o.chequeStatus === 'PENDING' || o.chequeStatus === 'RETURNED') {
                // For pending or returned cheques, the amount is still outstanding.
                // Since confirmOrder sets paidAmount = total for cheques, we use the calculated total.
                const total = o.lines ? o.lines.reduce((s, l) => s + (Number(l.quantity) * Number(l.unitPrice || 0)), 0) : 0;
                orderOutstanding = total;
            } else if (o.creditAmount != null) {
                // Regular credit or partial payment
                orderOutstanding = Number(o.creditAmount);
            } else if (o.paymentType === 'CREDIT' || o.paymentType === 'PARTIAL') {
                // Fallback for credit orders with null creditAmount
                const total = o.lines ? o.lines.reduce((s, l) => s + (Number(l.quantity) * Number(l.unitPrice || 0)), 0) : 0;
                orderOutstanding = total - Number(o.paidAmount || 0);
            }

            outstanding += orderOutstanding;

            if (orderOutstanding > 0) {
                if (!oldestOrderDate || new Date(o.createdAt) < new Date(oldestOrderDate)) {
                    oldestOrderDate = o.createdAt;
                }
            }
        });
        
        plain.outstandingBalance = outstanding;
        plain.oldestOutstandingDate = oldestOrderDate;
        return plain;
    });

    const totalPages = Math.ceil(count / (Number(limit) || 10)) || 1;
    return { items, total: count, totalPages };
}

async function getCustomerById(id) {
    return Customer.findByPk(id, {
        include: [
            { model: Route, as: 'route', attributes: ['id', 'name'] },
            { model: Ref, as: 'ref', attributes: ['id', 'name', 'mobile'] },
        ]
    });
}

async function createCustomer(data) {
    const customer = await Customer.create({
        name: data.name,
        nic: data.nic,
        mobile: data.mobile,
        address: data.address || null,
        routeId: data.routeId != null ? Number(data.routeId) : null,
        refId: data.refId != null ? Number(data.refId) : null,
    });
    return getCustomerById(customer.id);
}

async function updateCustomer(id, data) {
    const customer = await Customer.findByPk(id);
    if (!customer) return null;
    await customer.update({
        name: data.name !== undefined ? data.name : customer.name,
        nic: data.nic !== undefined ? data.nic : customer.nic,
        mobile: data.mobile !== undefined ? data.mobile : customer.mobile,
        address: data.address !== undefined ? data.address : customer.address,
        routeId: data.routeId !== undefined ? (data.routeId != null ? Number(data.routeId) : null) : customer.routeId,
        refId: data.refId !== undefined ? (data.refId != null ? Number(data.refId) : null) : customer.refId,
    });
    return getCustomerById(id);
}

async function deleteCustomer(id) {
    const customer = await Customer.findByPk(id);
    if (!customer) return null;
    await customer.destroy();
    return customer;
}

async function getCustomerLedger(customerId) {
    const { FinancialLedger } = require('../models');
    
    return FinancialLedger.findAll({
        where: { customerId },
        order: [['date', 'ASC'], ['id', 'ASC']]
    });
}

async function importCustomers(customers) {
    const results = {
        total: customers.length,
        created: 0,
        skipped: 0,
        errors: []
    };

    for (let c of customers) {
        try {
            if (!c.name || !c.name.trim()) {
                results.skipped++;
                continue;
            }

            // Simple deduplication by name
            const exists = await Customer.findOne({
                where: { name: c.name.trim() }
            });

            if (exists) {
                results.skipped++;
                continue;
            }

            await Customer.create({
                name: c.name.trim(),
                address: c.address || null,
                mobile: c.mobile || null,
                nic: c.nic || null,
                routeId: c.routeId || null,
                refId: c.refId || null
            });
            results.created++;
        } catch (e) {
            results.errors.push(`Error creating ${c.name}: ${e.message}`);
        }
    }
    return results;
}

module.exports = {
    listCustomers,
    getCustomerById,
    createCustomer,
    updateCustomer,
    deleteCustomer,
    getCustomerLedger,
    importCustomers
};
