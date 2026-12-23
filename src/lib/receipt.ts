import type { MaintenanceBill } from '../types';
import { formatCurrency } from './utils';

/**
 * Open a clean, printable/PDF Maintenance Payment Receipt (0 server cost — works on iPhone, Android & Desktop).
 */
export function openPrintableReceipt(params: {
  bill: MaintenanceBill;
  societyName: string;
  residentName?: string;
}): void {
  const { bill, societyName, residentName } = params;
  const paidDate = bill.paidAt
    ? new Date(bill.paidAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
    : new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const receiptNo = `DS-${bill.flatNumber}-${bill.id.slice(-6).toUpperCase()}`;

  const rowsHtml = bill.breakdown
    .map(
      (item) =>
        `<tr>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#334155;">${item.label}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600;color:#0f172a;">${formatCurrency(item.amount)}</td>
        </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt ${receiptNo} — ${societyName}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f8fafc; margin:0; padding:24px; color:#0f172a; }
    .card { max-width:640px; margin:0 auto; background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:32px; box-shadow:0 8px 30px -12px rgba(15,23,42,.12); }
    .head { display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #0f766e; padding-bottom:16px; margin-bottom:20px; }
    .badge { background:#d1fae5; color:#065f46; font-weight:800; font-size:12px; padding:6px 12px; border-radius:999px; letter-spacing:.05em; }
    .meta { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:20px; font-size:13px; }
    .label { color:#64748b; font-size:11px; text-transform:uppercase; font-weight:700; margin-bottom:2px; }
    table { width:100%; border-collapse:collapse; font-size:14px; margin-top:8px; }
    .total { display:flex; justify-content:space-between; padding:14px 12px; background:#f0fdfa; border-radius:10px; margin-top:12px; font-size:18px; font-weight:800; color:#0f766e; }
    .foot { margin-top:24px; font-size:11px; color:#64748b; display:flex; justify-content:space-between; border-top:1px dashed #cbd5e1; padding-top:14px; }
    .print-btn { display:block; margin:20px auto 0; background:#0f766e; color:#fff; border:none; padding:12px 24px; border-radius:10px; font-size:14px; font-weight:700; cursor:pointer; }
    @media print { body { background:#fff; padding:0; } .card { border:none; box-shadow:none; } .print-btn { display:none; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="head">
      <div>
        <div style="font-size:22px;font-weight:900;color:#0f172a;">${societyName} CHS</div>
        <div style="font-size:12px;color:#64748b;margin-top:2px;">Maintenance Payment Receipt • GateFlow</div>
      </div>
      <div class="badge">PAID</div>
    </div>

    <div class="meta">
      <div><div class="label">Receipt No.</div><strong>${receiptNo}</strong></div>
      <div><div class="label">Flat Number</div><strong>${bill.flatNumber}</strong></div>
      <div><div class="label">Resident</div><strong>${residentName || `Resident ${bill.flatNumber}`}</strong></div>
      <div><div class="label">Billing Period</div><strong>${bill.monthLabel}</strong></div>
      <div><div class="label">UTR / Reference</div><strong style="font-family:monospace;">${bill.utrNumber || 'Verified'}</strong></div>
      <div><div class="label">Date Paid</div><strong>${paidDate}</strong></div>
    </div>

    <table>
      <thead>
        <tr style="background:#f8fafc;">
          <th style="text-align:left;padding:10px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Charge</th>
          <th style="text-align:right;padding:10px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Amount</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="total">
      <span>Total Received</span>
      <span>${formatCurrency(bill.amount)}</span>
    </div>

    <div class="foot">
      <span>Verified by: ${bill.verifiedBy || 'Society Admin'}</span>
      <span>Computer-generated receipt • Zero gateway fees</span>
    </div>

    <button class="print-btn" onclick="window.print()">Download / Save as PDF</button>
  </div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=760,height=840');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  } else {
    alert('Allow pop-ups to open the printable PDF receipt.');
  }
}
