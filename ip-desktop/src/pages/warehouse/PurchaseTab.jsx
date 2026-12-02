// Tab "Đề xuất mua" (RPC report_purchase_suggestion): vật tư còn thiếu so với định mức
// và lượng dư ở công trình khác có thể chuyển kho thay vì mua mới.
import { useMemo, useState } from 'react'
import { ArrowLeftRight, Download } from 'lucide-react'
import TransferDialog from '../../components/warehouse/TransferDialog'
import { ErrorBanner, ProjectSelect, TableState } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { projectLabel } from '../../utils/labels'
import { reportPurchaseSuggestion } from '../../services/warehouse'
import { csvNumber, downloadCsv, fmtMoney, fmtQty, num } from '../../utils/format'

export default function PurchaseTab({ lookups, perm, projectId, setProjectId, showToast }) {
  const report = useAsync(() => (projectId ? reportPurchaseSuggestion(projectId) : null), [projectId])
  const [transfer, setTransfer] = useState(null)

  const rows = useMemo(
    () =>
      (report.data || []).map((r) => {
        const stock = lookups.stockByPm.get(r.project_material_id)
        const sources = (r.transferable || [])
          .map((t) => ({ ...t, project: lookups.projectById.get(t.project_id) }))
          .sort((a, b) => num(b.surplus_qty) - num(a.surplus_qty))
        return { ...r, stock, sources, surplusTotal: sources.reduce((s, t) => s + num(t.surplus_qty), 0) }
      }),
    [report.data, lookups.stockByPm, lookups.projectById],
  )
  const totalValue = rows.reduce((s, r) => s + num(r.buy_value), 0)
  const project = lookups.projectById.get(projectId)

  function exportCsv() {
    downloadCsv(
      `de-xuat-mua_${project?.code || project?.name || ''}`,
      ['Vật tư', 'ĐVT', 'Định mức', 'Đã nhập', 'Cần mua thêm', 'Có thể chuyển từ công trình khác', 'Giá trị mua dự kiến'],
      rows.map((r) => [
        r.material_name,
        r.unit,
        csvNumber(r.stock?.plan_qty),
        csvNumber(r.stock?.receipt_qty),
        csvNumber(r.need_qty),
        r.sources.map((s) => `${s.project?.name || '?'}: ${s.surplus_qty}`).join(' | '),
        csvNumber(r.buy_value),
      ]),
    )
  }

  return (
    <section className="panel">
      <div className="ui-toolbar">
        <ProjectSelect projects={lookups.projects} value={projectId} onChange={setProjectId} />
        <span className="muted ui-toolbar-hint">Cần mua thêm = định mức − đã nhập. Lượng dư = tồn − phần định mức còn phải dùng.</span>
        <div className="ui-toolbar-right">
          {perm.can('export') && (
            <button type="button" className="ui-btn ghost" onClick={exportCsv} disabled={!rows.length}>
              <Download size={15} /> CSV
            </button>
          )}
        </div>
      </div>

      <ErrorBanner message={report.error} onRetry={report.reload} />

      {!projectId ? (
        <div className="ui-empty">Chọn một công trình để xem đề xuất mua vật tư.</div>
      ) : (
        <>
          <div className="ui-summary">
            <span>
              <b>{rows.length}</b> vật tư còn thiếu so với định mức
            </span>
            <span>
              Giá trị mua dự kiến <b>{fmtMoney(totalValue)} đ</b>
            </span>
            <span className="muted">theo đơn giá dự toán</span>
          </div>
          <div className="table-scroll">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Vật tư</th>
                  <th className="num">Định mức</th>
                  <th className="num">Đã nhập</th>
                  <th className="num">Tồn kho</th>
                  <th className="num">Cần mua thêm</th>
                  <th>Có thể chuyển từ</th>
                  <th className="num">Giá trị mua dự kiến</th>
                </tr>
              </thead>
              <tbody>
                <TableState colSpan={7} loading={report.loading} empty={!report.loading && rows.length === 0}>
                  Công trình đã nhập đủ vật tư theo định mức.
                </TableState>
                {!report.loading &&
                  rows.map((r) => (
                    <tr key={r.project_material_id}>
                      <td>
                        <strong>{r.material_name}</strong>
                        <span className="sub">{r.unit}</span>
                      </td>
                      <td className="num">{fmtQty(r.stock?.plan_qty)}</td>
                      <td className="num">{fmtQty(r.stock?.receipt_qty)}</td>
                      <td className="num">{fmtQty(r.stock?.stock_qty)}</td>
                      <td className="num strong text-danger">{fmtQty(r.need_qty)}</td>
                      <td>
                        {r.sources.length === 0 ? (
                          <span className="muted">—</span>
                        ) : (
                          <div className="wh-chips">
                            {r.sources.map((s) => (
                              <button
                                key={s.project_material_id}
                                type="button"
                                className="wh-chip"
                                disabled={!perm.can('insert')}
                                title={perm.can('insert') ? 'Tạo chứng từ chuyển kho' : projectLabel(s.project)}
                                onClick={() =>
                                  setTransfer({
                                    fromProjectId: s.project_id,
                                    fromPmId: s.project_material_id,
                                    toProjectId: projectId,
                                    quantity: Math.min(num(s.surplus_qty), num(r.need_qty)),
                                  })
                                }
                              >
                                <ArrowLeftRight size={12} />
                                {s.project?.name || 'Công trình khác'}: dư {fmtQty(s.surplus_qty)}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="num strong">{fmtMoney(r.buy_value)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {transfer && (
        <TransferDialog
          lookups={lookups}
          initial={transfer}
          onClose={() => setTransfer(null)}
          onSaved={() => {
            setTransfer(null)
            report.reload()
            lookups.reloadStock()
            showToast('Đã ghi chứng từ chuyển kho.')
          }}
        />
      )}
    </section>
  )
}
