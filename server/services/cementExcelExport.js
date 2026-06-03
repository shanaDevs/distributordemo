const { buildXlsx } = require('./xlsxWriter');

/**
 * Build cement outstanding .xlsx buffer (grouped by sales rep sheet).
 */
function buildCementExcel(rows, title, filterDesc) {
    const byRep = {};
    for (const r of rows) {
        const rep = r.sales_rep || r.salesRep || 'ALL';
        if (!byRep[rep]) byRep[rep] = [];
        byRep[rep].push(r);
    }

    const sheets = Object.entries(byRep).map(([rep, repRows]) => {
        const colHeader = [
            'DATE',
            'CUSTOMER NAME',
            'BILL NO',
            'TOTAL QTY',
            'BAG PRICE',
            'TOTAL AMOUNT',
            'RECEIVED AMOUNT',
            'PAYMENT STATUS',
            'BALANCE',
        ];

        const byCustomer = {};
        for (const r of repRows) {
            const cust = r.customer_name || r.customerName;
            if (!byCustomer[cust]) byCustomer[cust] = [];
            byCustomer[cust].push(r);
        }

        const dataRows = [];
        let grandTotal = { qty: 0, amount: 0, received: 0, balance: 0 };
        for (const [cust, custRows] of Object.entries(byCustomer)) {
            let custTotal = { qty: 0, amount: 0, received: 0, balance: 0 };
            for (const r of custRows) {
                const status = r.payment_status || r.paymentStatus || '—';
                dataRows.push([
                    r.report_date || r.reportDate || '',
                    cust,
                    r.bill_no || r.billNo || '',
                    parseFloat(r.total_qty || r.totalQty) || 0,
                    parseFloat(r.bag_price || r.bagPrice) || 0,
                    parseFloat(r.total_amount || r.totalAmount) || 0,
                    parseFloat(r.received_amount || r.receivedAmount) || 0,
                    status,
                    parseFloat(r.balance) || 0,
                ]);
                custTotal.qty += parseFloat(r.total_qty || r.totalQty) || 0;
                custTotal.amount += parseFloat(r.total_amount || r.totalAmount) || 0;
                custTotal.received += parseFloat(r.received_amount || r.receivedAmount) || 0;
                custTotal.balance += parseFloat(r.balance) || 0;
            }
            dataRows.push(['', '', '', custTotal.qty, '', custTotal.amount, custTotal.received, '', custTotal.balance]);
            grandTotal.qty += custTotal.qty;
            grandTotal.amount += custTotal.amount;
            grandTotal.received += custTotal.received;
            grandTotal.balance += custTotal.balance;
        }
        dataRows.push(['TOTAL', '', '', '', '', '', '', '', grandTotal.balance]);

        const sheetRows = [
            [title],
            ...(filterDesc ? [[filterDesc]] : []),
            [],
            colHeader,
            ...dataRows,
        ];
        return { name: rep.substring(0, 31), rows: sheetRows, headerRows: 1 };
    });

    return buildXlsx(sheets);
}

module.exports = { buildCementExcel };
