const { GRN, GRNLineItem, StockTransaction, StockTransactionDetail, WarehouseStock, Product, Warehouse, StockLedger } = require('../models');
const { getNextSequence } = require('../utils/sequence');
const { recordGrnSupplierPayable } = require('./lanwaSupplierService');

async function listGRNs({ page = 1, limit = 20, status } = {}) {
    const where = {};
    if (status) where.status = status;
    const offset = (page - 1) * limit;
    const { count, rows } = await GRN.findAndCountAll({
        where,
        limit,
        offset,
        include: [
            { model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] },
        ],
        order: [['id', 'DESC']],
    });
    return { items: rows, total: count, page, limit, totalPages: Math.ceil(count / limit) };
}

async function getGRNById(id) {
    return GRN.findByPk(id, {
        include: [
            { model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] },
            { model: GRNLineItem, as: 'lineItems', include: [{ model: Product, as: 'product', attributes: ['id', 'code', 'name', 'mrp', 'costing', 'selling'] }] },
        ],
    });
}

async function createGRN(data) {
    const grnNumber = await getNextSequence('grn_number', 'GRN-');
    const grn = await GRN.create({
        grnNumber,
        purchaseOrderId: data.purchaseOrderId || null,
        warehouseId: data.warehouseId,
        status: 'Pending',
        grnDate: data.grnDate || new Date().toISOString().slice(0, 10),
    });
    if (data.lineItems && data.lineItems.length) {
        await replaceGRNLines(grn.id, data.lineItems);
    }
    return getGRNById(grn.id);
}

async function updateGRNLines(grnId, lineUpdates) {
    const grn = await GRN.findByPk(grnId);
    if (!grn) return null;
    if (grn.status !== 'Pending') throw new Error('Only Pending GRN lines can be updated');
    for (const upd of lineUpdates) {
        const line = await GRNLineItem.findByPk(upd.id);
        if (line && line.grnId === parseInt(grnId, 10)) {
            if (upd.receivedQuantity !== undefined) line.receivedQuantity = parseDecimal(upd.receivedQuantity);
            if (upd.unitPrice !== undefined) line.unitPrice = parseDecimal(upd.unitPrice);
            if (upd.costing !== undefined) {
                line.costing = parseDecimal(upd.costing);
                line.unitPrice = parseDecimal(upd.costing);
            }
            if (upd.mrp !== undefined) line.mrp = parseDecimal(upd.mrp);
            if (upd.selling !== undefined) line.selling = parseDecimal(upd.selling);
            await line.save();
        }
    }
    return getGRNById(grnId);
}

async function replaceGRNLines(grnId, lineItems) {
    const grn = await GRN.findByPk(grnId);
    if (!grn) return null;
    if (grn.status !== 'Pending') throw new Error('Can only replace lines on a Pending GRN');
    await GRNLineItem.destroy({ where: { grnId } });
    for (const line of lineItems || []) {
        if (!line.productId) continue;
        const product = await Product.findByPk(line.productId, { attributes: ['costing', 'mrp', 'selling'] });
        const costing = line.costing !== undefined && line.costing !== null
            ? parseDecimal(line.costing)
            : (product ? parseDecimal(product.costing) : 0);
        const mrp = line.mrp !== undefined && line.mrp !== null ? parseDecimal(line.mrp) : (product ? parseDecimal(product.mrp) : null);
        const selling = line.selling !== undefined && line.selling !== null ? parseDecimal(line.selling) : (product ? parseDecimal(product.selling) : null);
        const unitPrice = costing;
        await GRNLineItem.create({
            grnId,
            productId: line.productId,
            orderedQuantity: parseDecimal(line.orderedQuantity ?? 0),
            receivedQuantity: parseDecimal(line.receivedQuantity ?? line.orderedQuantity ?? 0),
            unitPrice,
            mrp: mrp != null ? mrp : null,
            costing: costing != null ? costing : null,
            selling: selling != null ? selling : null,
        });
    }
    return getGRNById(grnId);
}

async function revokeGRN(grnId) {
    const grn = await GRN.findByPk(grnId);
    if (!grn) return null;
    if (grn.status !== 'Pending') throw new Error('Can only revoke a Pending GRN');
    await grn.destroy();
    return { id: grn.id };
}

async function syncProductPricesFromLines(lines, transaction) {
    for (const line of lines) {
        if (!line.productId) continue;
        const costing = parseDecimal(line.costing ?? line.unitPrice);
        const mrp = line.mrp != null ? parseDecimal(line.mrp) : null;
        const selling = line.selling != null ? parseDecimal(line.selling) : null;
        const updates = {};
        if (costing > 0) updates.costing = costing;
        if (mrp != null && mrp > 0) updates.mrp = mrp;
        if (selling != null && selling > 0) updates.selling = selling;
        if (Object.keys(updates).length > 0) {
            await Product.update(updates, { where: { id: line.productId }, transaction });
        }
    }
}

async function completeGRN(grnId, lineItems) {
    const grn = await GRN.findByPk(grnId, {
        include: [{ model: GRNLineItem, as: 'lineItems', include: [{ model: Product, as: 'product' }] }],
    });
    if (!grn) return null;
    if (grn.status !== 'Pending') throw new Error('GRN is not Pending');

    if (lineItems && lineItems.length > 0) {
        await replaceGRNLines(grnId, lineItems);
    }

    const lines = await GRNLineItem.findAll({
        where: { grnId },
        include: [{ model: Product, as: 'product', attributes: ['id', 'code', 'name', 'mrp', 'costing', 'selling'] }],
    });

    if (!lines || lines.length === 0) {
        throw new Error('Cannot complete a GRN with no line items');
    }

    const t = await require('../config/database').sequelize.transaction();
    try {
        await syncProductPricesFromLines(lines, t);

        const st = await StockTransaction.create({
            warehouseId: grn.warehouseId,
            referenceType: 'grn',
            referenceId: grn.id,
            transactionDate: new Date(),
        }, { transaction: t });

        for (const line of lines) {
            const unitCost = parseDecimal(line.costing ?? line.unitPrice);
            await StockTransactionDetail.create({
                stockTransactionId: st.id,
                productId: line.productId,
                quantity: line.receivedQuantity,
                unitCost,
            }, { transaction: t });

            const [ws] = await WarehouseStock.findOrCreate({
                where: { warehouseId: grn.warehouseId, productId: line.productId },
                defaults: { warehouseId: grn.warehouseId, productId: line.productId, quantity: 0 },
                transaction: t,
            });
            await ws.increment('quantity', { by: parseFloat(line.receivedQuantity), transaction: t });

            const qty = parseFloat(line.receivedQuantity) || 0;
            if (qty > 0) {
                await StockLedger.create({
                    warehouseId: grn.warehouseId,
                    productId: line.productId,
                    type: 'IN',
                    quantity: qty,
                    referenceType: 'GRN',
                    referenceId: grn.id,
                }, { transaction: t });
            }
        }

        const payable = await recordGrnSupplierPayable({ grn, lines, transaction: t });

        await grn.update({ status: 'Completed' }, { transaction: t });
        await t.commit();

        const result = await getGRNById(grnId);
        result.setDataValue('supplierPayable', payable);
        return result;
    } catch (e) {
        await t.rollback();
        throw e;
    }
}

async function getSummary() {
    const [pending, completed] = await Promise.all([
        GRN.count({ where: { status: 'Pending' } }),
        GRN.count({ where: { status: 'Completed' } }),
    ]);
    return { pendingGRNs: pending, completedGRNs: completed };
}

function parseDecimal(v) {
    if (v === undefined || v === null) return 0;
    const n = parseFloat(v);
    return Number.isNaN(n) ? 0 : n;
}

module.exports = {
    listGRNs,
    getGRNById,
    createGRN,
    updateGRNLines,
    replaceGRNLines,
    revokeGRN,
    completeGRN,
    getSummary,
};
