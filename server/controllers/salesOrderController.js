const salesOrderService = require('../services/salesOrderService');
const stockLedgerService = require('../services/stockLedgerService');

async function list(req, res) {
    try {
        const { page, limit, status, loadingCode, invoiceNo, warehouseId, routeId, customerId, refId, paymentType, search, dateFrom, dateTo } = req.query;
        const data = await salesOrderService.listSalesOrders({ page, limit, status, loadingCode, invoiceNo, warehouseId, routeId, customerId, refId, paymentType, search, dateFrom, dateTo });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Sales orders list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list sales orders' });
    }
}

async function getById(req, res) {
    try {
        const order = await salesOrderService.getSalesOrderById(req.params.id);
        if (!order) return res.status(404).json({ success: false, message: 'Sales order not found' });
        return res.json({ success: true, data: order });
    } catch (e) {
        console.error('Sales order get error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get sales order' });
    }
}

async function updateDetails(req, res) {
    try {
        const { invoiceNo, doNumber } = req.body;
        if (invoiceNo === undefined && doNumber === undefined) {
            return res.status(400).json({ success: false, message: 'invoiceNo or doNumber is required' });
        }
        const order = await salesOrderService.updateOrderDetails(req.params.id, { invoiceNo, doNumber });
        if (!order) return res.status(404).json({ success: false, message: 'Sales order not found' });
        return res.json({ success: true, data: order });
    } catch (e) {
        console.error('Sales order update error:', e);
        const status = e.message?.includes('already in use') || e.message?.includes('required') ? 400 : 500;
        return res.status(status).json({ success: false, message: e.message || 'Failed to update sales order' });
    }
}

async function initiate(req, res) {
    try {
        const { customerId, routeId, refId, warehouseId } = req.body;
        const resolvedRefId = refId ?? req.user?.refId ?? req.user?.ref?.id ?? null;

        // If ref user is placing order, try to fetch their assigned warehouse
        let resolvedWarehouseId = warehouseId;
        if (resolvedRefId && !resolvedWarehouseId) {
            try {
                const { Ref } = require('../models');
                const refUser = await Ref.findByPk(resolvedRefId);
                if (refUser?.warehouseId) {
                    resolvedWarehouseId = refUser.warehouseId;
                }
            } catch (e) {
                // Warehouse lookup failed, but don't block order creation
                console.warn('Could not fetch ref warehouse:', e.message);
            }
        }

        // warehouse is now optional - can be null
        const order = await salesOrderService.initiateSalesOrder({ warehouseId: resolvedWarehouseId || null, customerId: customerId || null, routeId: routeId || null, refId: resolvedRefId });
        return res.status(201).json({ success: true, data: order });
    } catch (e) {
        console.error('Sales order initiate error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to initiate sales order' });
    }
}

async function addLine(req, res) {
    try {
        const orderId = req.params.id;
        const { productId, quantity, unitPrice } = req.body;
        if (!productId || quantity == null) return res.status(400).json({ success: false, message: 'productId and quantity are required' });
        const line = await salesOrderService.addLine(orderId, { productId, quantity, unitPrice: unitPrice ?? 0 });
        if (!line) return res.status(404).json({ success: false, message: 'Order not found' });
        return res.status(201).json({ success: true, data: line });
    } catch (e) {
        console.error('Sales order add line error:', e);
        const status = e.message && (e.message.includes('Insufficient') || e.message.includes('Quantity')) ? 400 : 500;
        return res.status(status).json({ success: false, message: e.message || 'Failed to add line' });
    }
}

async function removeLine(req, res) {
    try {
        const { id: orderId, lineId } = req.params;
        const result = await salesOrderService.removeLine(orderId, lineId);
        if (!result) return res.status(404).json({ success: false, message: 'Order or line not found' });
        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('Sales order remove line error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to remove line' });
    }
}

async function updateLine(req, res) {
    try {
        const { id: orderId, lineId } = req.params;
        const { quantity, unitPrice } = req.body;
        if (quantity == null) return res.status(400).json({ success: false, message: 'quantity is required' });
        const line = await salesOrderService.updateLine(orderId, lineId, { quantity, unitPrice: unitPrice ?? 0 });
        if (!line) return res.status(404).json({ success: false, message: 'Order or line not found' });
        return res.json({ success: true, data: line });
    } catch (e) {
        console.error('Sales order update line error:', e);
        const status = e.message && (e.message.includes('Insufficient') || e.message.includes('Quantity') || e.message.includes('PENDING')) ? 400 : 500;
        return res.status(status).json({ success: false, message: e.message || 'Failed to update line' });
    }
}

async function confirm(req, res) {
    try {
        const { paymentType, chequeNumber, chequeDate, bank, paidAmount, remainingAsCredit } = req.body || {};
        const order = await salesOrderService.confirmOrder(req.params.id, { 
            paymentType, 
            chequeNumber, 
            chequeDate,
            bank,
            paidAmount,
            remainingAsCredit 
        });
        if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
        return res.json({ success: true, data: order });
    } catch (e) {
        console.error('Sales order confirm error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to confirm order' });
    }
}

async function submit(req, res) {
    try {
        const { paymentType, chequeNumber, chequeDate, bank } = req.body || {};
        const order = await salesOrderService.submitOrder(req.params.id, { 
            paymentType, 
            chequeNumber, 
            chequeDate,
            bank
        });
        if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
        return res.json({ success: true, data: order });
    } catch (e) {
        console.error('Sales order submit error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to submit order' });
    }
}

async function revoke(req, res) {
    try {
        const order = await salesOrderService.revokeOrder(req.params.id);
        if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
        return res.json({ success: true, data: order });
    } catch (e) {
        console.error('Sales order revoke error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to revoke order' });
    }
}

async function deleteOrder(req, res) {
    try {
        const result = await salesOrderService.deleteOrder(req.params.id);
        if (!result) return res.status(404).json({ success: false, message: 'Order not found' });
        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('Sales order delete error:', e);
        const status = e.message && e.message.includes('PENDING') ? 400 : 500;
        return res.status(status).json({ success: false, message: e.message || 'Failed to delete order' });
    }
}

async function settleCredit(req, res) {
    try {
        const order = await salesOrderService.settleCreditPayment(req.params.id, req.body || {});
        if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
        return res.json({ success: true, data: order });
    } catch (e) {
        console.error('Sales order settle error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to settle credit' });
    }
}

async function updateChequeStatus(req, res) {
    try {
        const { status } = req.body || {};
        const order = await salesOrderService.updateChequeStatus(req.params.id, status);
        if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
        return res.json({ success: true, data: order });
    } catch (e) {
        console.error('Cheque status update error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to update cheque status' });
    }
}

async function availability(req, res) {
    try {
        const warehouseId = req.query.warehouseId;
        const productId = req.query.productId;
        const productIds = req.query.productIds;
        if (!warehouseId) return res.status(400).json({ success: false, message: 'warehouseId is required' });
        if (productIds) {
            const ids = String(productIds).split(',').map(function(s) { return parseInt(s, 10); }).filter(Boolean);
            const map = await stockLedgerService.getAvailableBatch(warehouseId, ids);
            return res.json({ success: true, data: map });
        }
        if (productId) {
            const available = await stockLedgerService.getAvailable(warehouseId, productId);
            return res.json({ success: true, data: { productId: Number(productId), available } });
        }
        return res.status(400).json({ success: false, message: 'productId or productIds is required' });
    } catch (e) {
        console.error('Availability error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get availability' });
    }
}

async function generateLoadingBatch(req, res) {
    try {
        const { orderIds } = req.body;
        if (!Array.isArray(orderIds) || orderIds.length === 0) {
            return res.status(400).json({ success: false, message: 'orderIds array is required' });
        }
        const result = await salesOrderService.generateLoadingBatch(orderIds.map(Number));
        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('Generate loading batch error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to generate loading batch' });
    }
}

async function stats(req, res) {
    try {
        const { status, loadingCode, invoiceNo, warehouseId, routeId, customerId, refId, paymentType, search, dateFrom, dateTo } = req.query;
        const data = await salesOrderService.getSalesOrderStats({ status, loadingCode, invoiceNo, warehouseId, routeId, customerId, refId, paymentType, search, dateFrom, dateTo });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Sales orders stats error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get stats' });
    }
}

async function topCustomers(req, res) {
    try {
        const { dateFrom, dateTo, limit, status } = req.query;
        const data = await salesOrderService.getTopCustomersByOrders({
            dateFrom: dateFrom ? String(dateFrom) : undefined,
            dateTo: dateTo ? String(dateTo) : undefined,
            limit: limit ? Number(limit) : 5,
            status: status ? String(status) : 'CONFIRMED',
        });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Top customers error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get top customers' });
    }
}

async function settleBulk(req, res) {
    try {
        const { customerId, amount, paymentType, payments, chequeNumber, chequeDate, bank, orderIds } = req.body;
        if (!customerId) {
            return res.status(400).json({ success: false, message: 'customerId is required' });
        }
        if (!Array.isArray(payments) || payments.length === 0) {
            if (amount == null || !paymentType) {
                return res.status(400).json({ success: false, message: 'payments array or amount + paymentType is required' });
            }
        }

        const userRefId = req.user?.refId ?? req.user?.ref?.id ?? null;
        if (userRefId) {
            const { Customer } = require('../models');
            const customer = await Customer.findByPk(customerId);
            if (!customer) {
                return res.status(404).json({ success: false, message: 'Customer not found' });
            }
            if (Number(customer.refId) !== Number(userRefId)) {
                return res.status(403).json({ success: false, message: 'You can only collect payments for your assigned customers' });
            }
        }

        const result = await salesOrderService.settleBulk({
            customerId, amount, paymentType, payments, chequeNumber, chequeDate, bank, orderIds,
        });
        return res.json({ success: true, data: result });
    } catch (e) {
        console.error('Bulk settle error:', e);
        return res.status(400).json({ success: false, message: e.message || 'Failed to settle bulk' });
    }
}

module.exports = { list, stats, topCustomers, getById, updateDetails, initiate, addLine, removeLine, updateLine, confirm, submit, revoke, deleteOrder, settleCredit, settleBulk, updateChequeStatus, availability, generateLoadingBatch };
