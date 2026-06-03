const { Op } = require('sequelize');
const { PurchaseOrder, PurchaseOrderLineItem, GRN, GRNLineItem, Product, Warehouse, Supplier } = require('../models');
const { getNextSequence } = require('../utils/sequence');
const COMPANY = require('../config/company');
const { ensureCementGradeProducts, getGradeQuantities } = require('./cementGradeProducts');
const { buildLanwaPOPrintHtml } = require('./poPrintService');
const { ensureLanwaSupplier } = require('./lanwaSupplierService');

const PO_INCLUDE = [
    { model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] },
    { model: Supplier, as: 'supplier', attributes: ['id', 'name'] },
    {
        model: PurchaseOrderLineItem,
        as: 'lineItems',
        include: [{ model: Product, as: 'product', attributes: ['id', 'code', 'name', 'mrp', 'costing', 'selling'] }],
    },
];

async function getDefaultWarehouseId() {
    const wh = await Warehouse.findOne({ order: [['id', 'ASC']] });
    if (!wh) throw new Error('No warehouse found. Please create a warehouse first.');
    return wh.id;
}

function parseDecimal(v) {
    if (v === undefined || v === null) return 0;
    const n = parseFloat(v);
    return Number.isNaN(n) ? 0 : n;
}

function mapFormToPOFields(data) {
    return {
        supplierId: data.supplierId || null,
        warehouseId: data.warehouseId,
        orderDate: data.orderDate || new Date().toISOString().slice(0, 10),
        distributorName: data.distributorName || COMPANY.name,
        distributorCode: data.distributorCode || null,
        shipToCode: data.shipToCode || null,
        salesOrderRef: data.salesOrderRef || null,
        paymentMode: data.paymentMode || null,
        paymentChequeNo: data.paymentChequeNo || null,
        paymentBank: data.paymentBank || null,
        paymentBranch: data.paymentBranch || null,
        supplyMode: data.supplyMode || null,
        supplyWarehouse: data.supplyWarehouse || null,
        qtyOpc: parseDecimal(data.qtyOpc),
        qtyPcc: parseDecimal(data.qtyPcc),
        qtyPsc: parseDecimal(data.qtyPsc),
        driverName: data.driverName || null,
        driverLicenceNo: data.driverLicenceNo || null,
        vehiclePlateNumber: data.vehiclePlateNumber || null,
        truckNo: data.truckNo || null,
        gateTokenNo: data.gateTokenNo || null,
        gateDateTime: data.gateDateTime ? new Date(data.gateDateTime) : new Date(),
    };
}

async function syncGradeLineItems(poId, po) {
    const grades = await ensureCementGradeProducts();
    const qtyMap = getGradeQuantities(po);

    await PurchaseOrderLineItem.destroy({ where: { purchaseOrderId: poId } });

    for (const [code, product] of Object.entries(grades)) {
        const qty = qtyMap[code];
        if (qty <= 0) continue;
        const unitPrice = parseDecimal(product.costing);
        await PurchaseOrderLineItem.create({
            purchaseOrderId: poId,
            productId: product.id,
            orderedQuantity: qty,
            unitPrice,
        });
    }
}

async function listPOs({ page = 1, limit = 20, status } = {}) {
    const where = {};
    if (status) where.status = status;
    const offset = (page - 1) * limit;
    const { count, rows } = await PurchaseOrder.findAndCountAll({
        where,
        limit,
        offset,
        include: [
            { model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] },
            { model: Supplier, as: 'supplier', attributes: ['id', 'name'] },
        ],
        order: [['id', 'DESC']],
    });
    return { items: rows, total: count, page, limit, totalPages: Math.ceil(count / limit) };
}

async function getPOById(id) {
    return PurchaseOrder.findByPk(id, { include: PO_INCLUDE });
}

async function createPO(data) {
    const warehouseId = data.warehouseId || (await getDefaultWarehouseId());
    const lanwaSupplier = await ensureLanwaSupplier();
    const orderNumber = await getNextSequence('po_number', 'PO-');
    const fields = mapFormToPOFields({ ...data, warehouseId });

    const po = await PurchaseOrder.create({
        orderNumber,
        status: 'Pending',
        supplierId: data.supplierId || lanwaSupplier.id,
        ...fields,
    });

    await syncGradeLineItems(po.id, po);
    return getPOById(po.id);
}

async function updatePO(id, data) {
    const po = await PurchaseOrder.findByPk(id);
    if (!po) return null;
    if (po.status !== 'Pending') throw new Error('Can only edit a Pending purchase order');
    if (po.isGrnCreated) throw new Error('Cannot edit a purchase order that has been converted to GRN');

    const warehouseId = data.warehouseId || po.warehouseId;
    const fields = mapFormToPOFields({ ...data, warehouseId });
    await po.update(fields);
    await syncGradeLineItems(po.id, po);
    return getPOById(po.id);
}

async function updatePOStatus(id, status) {
    const po = await PurchaseOrder.findByPk(id);
    if (!po) return null;
    if (po.status !== 'Pending') return null;
    await po.update({ status });
    return getPOById(id);
}

async function convertToGRN(poId) {
    const po = await PurchaseOrder.findByPk(poId, {
        include: [{ model: PurchaseOrderLineItem, as: 'lineItems' }],
    });
    if (!po) return null;
    if (po.status !== 'Completed') throw new Error('Purchase order must be Completed to convert to GRN');
    if (po.isGrnCreated) throw new Error('This purchase order has already been converted to GRN');
    if (!po.lineItems || po.lineItems.length === 0) {
        throw new Error('Purchase order has no line items. Add OPC/PCC/PSC quantities first.');
    }

    const grnNumber = await getNextSequence('grn_number', 'GRN-');
    const grn = await GRN.create({
        grnNumber,
        purchaseOrderId: po.id,
        warehouseId: po.warehouseId,
        status: 'Pending',
        grnDate: new Date().toISOString().slice(0, 10),
    });
    for (const line of po.lineItems || []) {
        const product = await Product.findByPk(line.productId, { attributes: ['mrp', 'costing', 'selling'] });
        const costing = parseDecimal(line.unitPrice ?? product?.costing);
        const mrp = product ? parseDecimal(product.mrp) : null;
        const selling = product ? parseDecimal(product.selling) : null;
        await GRNLineItem.create({
            grnId: grn.id,
            productId: line.productId,
            orderedQuantity: line.orderedQuantity,
            receivedQuantity: line.orderedQuantity,
            unitPrice: costing,
            mrp: mrp || null,
            costing: costing || null,
            selling: selling || null,
        });
    }
    await po.update({ isGrnCreated: true });
    const { GRN: GRNModel } = require('../models');
    return GRNModel.findByPk(grn.id, {
        include: [
            { model: Warehouse, as: 'warehouse', attributes: ['id', 'code', 'name'] },
            { model: GRNLineItem, as: 'lineItems', include: [{ model: Product, as: 'product', attributes: ['id', 'code', 'name'] }] },
        ],
    });
}

async function updatePOLines(id, lineItems) {
    const po = await PurchaseOrder.findByPk(id);
    if (!po) return null;
    if (po.status !== 'Pending') throw new Error('Can only update lines on a Pending purchase order');
    await PurchaseOrderLineItem.destroy({ where: { purchaseOrderId: id } });
    for (const line of lineItems || []) {
        if (!line.productId) continue;
        const product = await Product.findByPk(line.productId, { attributes: ['costing'] });
        const unitPrice = product ? parseDecimal(product.costing) : 0;
        await PurchaseOrderLineItem.create({
            purchaseOrderId: id,
            productId: line.productId,
            orderedQuantity: parseDecimal(line.orderedQuantity),
            unitPrice,
        });
    }
    return getPOById(id);
}

async function deletePO(id) {
    const po = await PurchaseOrder.findByPk(id);
    if (!po) return null;
    if (po.isGrnCreated) throw new Error('Cannot delete a purchase order that has been converted to GRN');
    await po.destroy();
    return { id: po.id };
}

async function revokePO(id) {
    return deletePO(id);
}

async function getPrintHtml(id) {
    const po = await getPOById(id);
    if (!po) return null;
    return buildLanwaPOPrintHtml(po);
}

async function purgeExpiredPurchaseOrders() {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);

    const expired = await PurchaseOrder.findAll({
        where: {
            isGrnCreated: false,
            createdAt: { [Op.lt]: cutoff },
        },
    });

    let purged = 0;
    for (const po of expired) {
        await po.destroy();
        purged++;
    }

    if (purged > 0) {
        console.log(`[PO purge] Removed ${purged} purchase order(s) older than 30 days without GRN`);
    }
    return { purged };
}

async function getSummary() {
    const [pending, completed] = await Promise.all([
        PurchaseOrder.count({ where: { status: 'Pending' } }),
        PurchaseOrder.count({ where: { status: 'Completed' } }),
    ]);
    return { pendingPOs: pending, completedPOs: completed };
}

module.exports = {
    listPOs,
    getPOById,
    createPO,
    updatePO,
    updatePOStatus,
    updatePOLines,
    deletePO,
    revokePO,
    convertToGRN,
    getPrintHtml,
    purgeExpiredPurchaseOrders,
    getSummary,
    getDefaultWarehouseId,
};
