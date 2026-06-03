const { Op } = require('sequelize');
const { Product, Category } = require('../models');
const COMPANY = require('../config/company');

const GRADES = [
    { code: 'CEM-OPC', name: 'Lanwa Cement OPC', field: 'qtyOpc' },
    { code: 'CEM-PCC', name: 'Lanwa Cement PCC', field: 'qtyPcc' },
    { code: 'CEM-PSC', name: 'Lanwa Cement PSC', field: 'qtyPsc' },
];

let _gradeCache = null;

async function ensureCementGradeProducts() {
    if (_gradeCache) return _gradeCache;

    let [category] = await Category.findOrCreate({
        where: { name: 'Cement' },
        defaults: { name: 'Cement', code: 'CEM', parentId: null },
    });

    const map = {};
    for (const g of GRADES) {
        let product = await Product.findOne({ where: { code: g.code } });
        if (!product) {
            product = await Product.create({
                code: g.code,
                name: g.name,
                description: `${g.name} — LANWA cement grade`,
                categoryId: category.id,
                mrp: 0,
                costing: 0,
                selling: 0,
            });
        }
        map[g.code] = product;
    }

    _gradeCache = map;
    return map;
}

function resetGradeCache() {
    _gradeCache = null;
}

function getGradeQuantities(po) {
    return {
        'CEM-OPC': parseDecimal(po.qtyOpc),
        'CEM-PCC': parseDecimal(po.qtyPcc),
        'CEM-PSC': parseDecimal(po.qtyPsc),
    };
}

function parseDecimal(v) {
    if (v === undefined || v === null) return 0;
    const n = parseFloat(v);
    return Number.isNaN(n) ? 0 : n;
}

module.exports = {
    GRADES,
    ensureCementGradeProducts,
    resetGradeCache,
    getGradeQuantities,
};
