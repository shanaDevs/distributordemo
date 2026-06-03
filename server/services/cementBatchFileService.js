const fs = require('fs');
const path = require('path');
const { buildCementExcel } = require('./cementExcelExport');

const BATCH_DIR = path.join(__dirname, '..', 'uploads', 'cement-batches');

function normalizeBatchName(name) {
    if (!name) return 'import';
    return String(name).replace(/\.[^.]+$/i, '').trim();
}

function isSystemBatch(batchName) {
    return !batchName || String(batchName).startsWith('(System');
}

function safeFileSlug(batchName) {
    return normalizeBatchName(batchName).replace(/[^a-zA-Z0-9-_]/g, '_').substring(0, 120) || 'import';
}

function getBatchFilePath(batchName) {
    return path.join(BATCH_DIR, `${safeFileSlug(batchName)}.xlsx`);
}

function saveUploadedBatchFile(batchName, buffer) {
    const normalized = normalizeBatchName(batchName);
    fs.mkdirSync(BATCH_DIR, { recursive: true });
    const filePath = getBatchFilePath(normalized);
    fs.writeFileSync(filePath, buffer);
    return filePath;
}

/**
 * Rewrite the on-disk Excel for this import batch from live sales invoice data.
 */
async function regenerateBatchExcelFile(batchName) {
    const normalized = normalizeBatchName(batchName);
    if (isSystemBatch(normalized)) return null;

    const { buildCementOrderWhere } = require('./cementSummaryService');
    const rows = await buildCementOrderWhere({ importBatch: normalized });
    if (!rows.length) return null;

    const title = `${normalized} DAILY OUTSTANDING REPORT`;
    const filterDesc = `Live sync · ${new Date().toLocaleString('en-LK')}`;
    const buffer = buildCementExcel(rows, title, filterDesc);

    fs.mkdirSync(BATCH_DIR, { recursive: true });
    const filePath = getBatchFilePath(normalized);
    fs.writeFileSync(filePath, buffer);
    return filePath;
}

function readBatchFileIfExists(batchName) {
    const filePath = getBatchFilePath(batchName);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath);
}

module.exports = {
    normalizeBatchName,
    isSystemBatch,
    getBatchFilePath,
    saveUploadedBatchFile,
    regenerateBatchExcelFile,
    readBatchFileIfExists,
    BATCH_DIR,
};
